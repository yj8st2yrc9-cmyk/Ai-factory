import { execFileSync } from "node:child_process";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

const required = ["OPENAI_API_KEY", "ANTHROPIC_API_KEY", "GITHUB_TOKEN"];
for (const name of required) {
  if (!process.env[name]) throw new Error(`Missing required secret: ${name}`);
}
const owner = process.env.GITHUB_REPOSITORY_OWNER;
const repo = process.env.GITHUB_REPOSITORY?.split("/")[1];
const base = process.env.EFFECTORY_BASE_BRANCH || "feature/neural-core-v1";
if (!owner || !repo) throw new Error("GITHUB_REPOSITORY is unavailable");

function git(args) {
  return execFileSync("git", args, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
}
function collectFiles(dir, out = []) {
  for (const name of readdirSync(dir)) {
    if (["node_modules", ".git", "dist"].includes(name)) continue;
    const path = join(dir, name);
    const stat = statSync(path);
    if (stat.isDirectory()) collectFiles(path, out);
    else if (/\.(ts|json|md|yml|yaml|mjs)$/.test(name) && stat.size < 80_000) {
      out.push(`\\n--- FILE: ${path} ---\\n${readFileSync(path, "utf8")}`);
    }
  }
  return out;
}
async function openAI(prompt) {
  const response = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: { authorization: `Bearer ${process.env.OPENAI_API_KEY}`, "content-type": "application/json" },
    body: JSON.stringify({
      model: process.env.OPENAI_MODEL || "gpt-4.1",
      temperature: 0.15,
      messages: [
        { role: "system", content: "You are the lead autonomous software engineer for Effectory. Make one small, production-minded improvement per run. Output ONLY a unified git diff, with no markdown fences or commentary. Never modify secrets, credentials, workflow permissions, or production deployment settings. Do not remove existing functionality." },
        { role: "user", content: prompt }
      ]
    })
  });
  const data = await response.json();
  if (!response.ok) throw new Error(`OpenAI API ${response.status}: ${JSON.stringify(data.error || data).slice(0, 1000)}`);
  return data.choices?.[0]?.message?.content || "";
}
async function claude(prompt) {
  const response = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "x-api-key": process.env.ANTHROPIC_API_KEY,
      "anthropic-version": "2023-06-01",
      "content-type": "application/json"
    },
    body: JSON.stringify({
      model: process.env.ANTHROPIC_MODEL || "claude-sonnet-4-20250514",
      max_tokens: 7000,
      temperature: 0.1,
      system: "You are Claude, a co-developer in Effectory. You and the OpenAI engineer are peers. Inspect the proposed diff for correctness, security, maintainability and alignment with the task. Improve the implementation where needed. Output ONLY the final unified git diff. If the proposed change is unsafe or fundamentally wrong, output exactly NO_SAFE_PATCH and explain nothing.",
      messages: [{ role: "user", content: prompt }]
    })
  });
  const data = await response.json();
  if (!response.ok) throw new Error(`Anthropic API ${response.status}: ${JSON.stringify(data.error || data).slice(0, 1000)}`);
  return (data.content || []).filter(x => x.type === "text").map(x => x.text).join("\\n");
}
function validatePatch(patch) {
  if (!patch.startsWith("diff --git ")) throw new Error("Model did not return a unified git diff.");
  const paths = [...patch.matchAll(/^diff --git a\/(.*?) b\/(.*?)$/gm)];
  if (!paths.length || paths.length > 8) throw new Error("Patch has no files or exceeds the 8-file safety limit.");
  for (const match of paths) {
    const path = match[2];
    if (!(path.startsWith("src/") || path.startsWith("tests/") || path === "README.md")) {
      throw new Error(`Blocked path outside the allowed code scope: ${path}`);
    }
    if (path.includes("..")) throw new Error("Path traversal is not allowed.");
  }
  if (patch.length > 100_000) throw new Error("Patch exceeds the 100 KB limit.");
}
async function createPullRequest(head, title, body) {
  const response = await fetch(`https://api.github.com/repos/${owner}/${repo}/pulls`, {
    method: "POST",
    headers: {
      authorization: `Bearer ${process.env.GITHUB_TOKEN}`,
      accept: "application/vnd.github+json",
      "x-github-api-version": "2022-11-28",
      "content-type": "application/json"
    },
    body: JSON.stringify({ title, head, base, body, draft: true })
  });
  const data = await response.json();
  if (!response.ok) throw new Error(`GitHub PR API ${response.status}: ${JSON.stringify(data).slice(0, 1000)}`);
  return data.html_url;
}

git(["config", "user.name", "Effectory Autonomous Engineer"]);
git(["config", "user.email", "effectory-bot@users.noreply.github.com"]);
git(["fetch", "origin", base]);
git(["checkout", "-B", base, `origin/${base}`]);

const files = collectFiles("src").concat(
  ["package.json", "README.md", "AUTONOMY.md"].map(path => {
    try { return `\\n--- FILE: ${path} ---\\n${readFileSync(path, "utf8")}`; } catch { return ""; }
  })
).join("\\n");
const goal = readFileSync("AUTONOMY.md", "utf8");
const task = process.env.TASK_DESCRIPTION || "Inspect the current repository and AUTONOMY.md. Choose the single highest-priority, small, safe next implementation step toward the stated goal. Do not repeat completed work.";
const prompt = `LONG-TERM GOAL:\\n${goal}\\n\\nCURRENT TASK:\\n${task}\\n\\nCURRENT REPOSITORY:\\n${files}\\n\\nReturn one small, coherent unified git diff. No more than 8 files. Do not change dependencies unless essential.`;
const initialDiff = await openAI(prompt);
validatePatch(initialDiff);
const finalDiff = await claude(`Task: ${task}\\n\\nRepository goal: ${goal}\\n\\nOpenAI co-developer's proposed diff:\\n${initialDiff}\\n\\nReview and improve it. Return the final unified diff only.`);
if (finalDiff.includes("NO_SAFE_PATCH")) throw new Error("Claude blocked the proposed patch; no files were changed.");
validatePatch(finalDiff);
execFileSync("git", ["apply", "--check", "-"], { input: finalDiff, encoding: "utf8" });
execFileSync("git", ["apply", "-"], { input: finalDiff, encoding: "utf8" });

execFileSync("npm", ["install", "--no-audit", "--no-fund"], { stdio: "inherit" });
execFileSync("npm", ["run", "typecheck"], { stdio: "inherit" });
execFileSync("npm", ["run", "build"], { stdio: "inherit" });

const stamp = new Date().toISOString().replace(/[-:.TZ]/g, "").slice(0, 12);
const head = `effectory/auto-${stamp}`;
git(["checkout", "-b", head]);
git(["add", "src", "tests", "README.md"]);
if (git(["status", "--porcelain"]).trim() === "") throw new Error("No changes to commit.");
git(["commit", "-m", "feat: autonomous collaborative development step"]);
git(["push", "origin", head]);
const url = await createPullRequest(head, "Effectory: autonomous collaborative development", [
  "## Collaborative agent run",
  "",
  "- OpenAI generated the initial implementation.",
  "- Claude reviewed and refined the proposed patch as a peer co-developer.",
  "- TypeScript typecheck and production build passed.",
  "- This is a draft PR; it does not merge or deploy to production.",
  "",
  `Base branch: ${base}`,
  `Task: ${task}`
].join("\\n"));
console.log(`Created draft PR: ${url}`);
