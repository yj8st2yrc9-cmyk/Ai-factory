import { execFileSync } from "node:child_process";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

const required = ["GEMINI_API_KEY", "CLOUDFLARE_API_TOKEN", "CLOUDFLARE_ACCOUNT_ID", "GITHUB_TOKEN"];
for (const name of required) {
  if (!process.env[name]) throw new Error(`Missing required free-tier secret/config: ${name}`);
}
const repo = process.env.GITHUB_REPOSITORY;
const base = process.env.EFFECTORY_BASE_BRANCH || "feature/neural-core-v1";
if (!repo) throw new Error("GITHUB_REPOSITORY is unavailable");

function git(args, options = {}) {
  const stdio = options.input !== undefined ? ["pipe", "pipe", "pipe"] : ["ignore", "pipe", "pipe"];
  return execFileSync("git", args, { encoding: "utf8", stdio, ...options });
}
function collectFiles(dir, out = []) {
  for (const name of readdirSync(dir)) {
    if (["node_modules", ".git", "dist"].includes(name)) continue;
    const path = join(dir, name);
    const stat = statSync(path);
    if (stat.isDirectory()) collectFiles(path, out);
    else if (/\.(ts|json|md|yml|yaml|mjs)$/.test(name) && stat.size < 80_000) {
      out.push(`\n--- FILE: ${path} ---\n${readFileSync(path, "utf8")}`);
    }
  }
  return out;
}
function extractText(data) {
  return (data.candidates?.[0]?.content?.parts ?? []).map(part => part.text ?? "").join("\n");
}
async function gemini(prompt) {
  const model = process.env.GEMINI_MODEL || "gemini-2.5-flash-lite";
  const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(process.env.GEMINI_API_KEY)}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: "You are Effectory's autonomous lead software engineer. Follow the repository mandate. Output only the requested artifact. Never modify secrets, credentials, CI permissions, or production deployment settings." }] },
      contents: [{ role: "user", parts: [{ text: prompt }] }],
      generationConfig: { temperature: 0.15, maxOutputTokens: 7000 }
    })
  });
  const data = await response.json();
  if (!response.ok) throw new Error(`Gemini free-tier API ${response.status}: ${JSON.stringify(data.error || data).slice(0, 1000)}`);
  return extractText(data);
}
async function cloudflareReview(prompt) {
  const account = process.env.CLOUDFLARE_ACCOUNT_ID;
  const model = process.env.CLOUDFLARE_REVIEW_MODEL || "@cf/meta/llama-3.1-8b-instruct";
  const modelPath = model.split("/").map(encodeURIComponent).join("/");
  const response = await fetch(`https://api.cloudflare.com/client/v4/accounts/${account}/ai/run/${modelPath}`, {
    method: "POST",
    headers: {
      authorization: `Bearer ${process.env.CLOUDFLARE_API_TOKEN}`,
      "content-type": "application/json"
    },
    body: JSON.stringify({ prompt, max_tokens: 3000, temperature: 0.1 })
  });
  const data = await response.json();
  if (!response.ok || data.success === false) {
    throw new Error(`Cloudflare Workers AI free quota/provider error ${response.status}: ${JSON.stringify(data.errors || data).slice(0, 1000)}`);
  }
  const result = data.result;
  return typeof result === "string" ? result : result?.response ?? JSON.stringify(result);
}
function cleanDiff(value) {
  return value.trim().replace(/^\`\`\`(?:diff)?\s*/i, "").replace(/\`\`\`\s*$/, "").trim();
}
function validatePatch(patch) {
  if (!patch.startsWith("diff --git ")) throw new Error("Model did not return a unified git diff.");
  const paths = [...patch.matchAll(/^diff --git a\/(.*?) b\/(.*?)$/gm)];
  if (!paths.length || paths.length > 6) throw new Error("Patch has no files or exceeds the 6-file safety limit.");
  for (const match of paths) {
    const path = match[2];
    if (!(path.startsWith("src/") || path.startsWith("tests/") || path === "README.md" || path === "AUTONOMY.md")) {
      throw new Error(`Blocked path outside the allowed code scope: ${path}`);
    }
    if (path.includes("..")) throw new Error("Path traversal is not allowed.");
  }
  if (patch.length > 70_000) throw new Error("Patch exceeds the 70 KB limit.");
  if (/\.env|secret|token|credential|workflow/i.test(patch)) {
    throw new Error("Patch contains a sensitive filename or security-related change and was blocked.");
  }
}

git(["config", "user.name", "Effectory Free Autonomous Worker"]);
git(["config", "user.email", "effectory-bot@users.noreply.github.com"]);
git(["fetch", "origin", base]);
git(["checkout", "-B", base, `origin/${base}`]);

const mandate = readFileSync("AUTONOMY.md", "utf8");
const files = collectFiles("src").concat(
  ["package.json", "README.md", "AUTONOMY.md"].map(path => {
    try { return `\n--- FILE: ${path} ---\n${readFileSync(path, "utf8")}`; } catch { return ""; }
  })
).join("\n");
const task = process.env.TASK_DESCRIPTION || "Inspect the current repository and mandate. Choose the highest-priority small, safe, not-yet-completed implementation step. Avoid repeating existing functionality.";
const context = `LONG-TERM MISSION:\n${mandate}\n\nCURRENT TASK:\n${task}\n\nCURRENT REPOSITORY:\n${files}`;
const firstDiff = cleanDiff(await gemini(`${context}\n\nReturn one small unified git diff only. Maximum 6 files. Do not modify workflow files, dependencies, secrets, or billing settings.`));
validatePatch(firstDiff);

const review = await cloudflareReview([
  "You are Effectory's independent peer developer and code reviewer. You are not the lead model.",
  "Review this proposed patch against the task and repository mission.",
  "Look for bugs, unsafe changes, type errors, regressions and missing edge cases.",
  "Return concise actionable findings. If the patch is sound, return exactly: APPROVE.",
  "",
  `TASK AND MISSION:\n${context.slice(0, 12000)}`,
  `PROPOSED PATCH:\n${firstDiff}`
].join("\n\n"));

if (!review.trim()) throw new Error("Independent reviewer returned an empty result; stopping without committing.");
const finalDiff = cleanDiff(await gemini([
  "You are the lead engineer. A second independent AI reviewed your patch.",
  "Apply its findings where valid. If a finding is incorrect, preserve correctness rather than blindly following it.",
  "Return the final unified git diff only. Do not modify workflows, secrets, dependencies or billing settings.",
  `TASK AND MISSION:\n${context.slice(0, 12000)}`,
  `YOUR FIRST PATCH:\n${firstDiff}`,
  `INDEPENDENT REVIEW:\n${review}`
].join("\n\n")));
validatePatch(finalDiff);
git(["apply", "--check", "-"], { input: finalDiff });
git(["apply", "-"], { input: finalDiff });

execFileSync("npm", ["install", "--no-audit", "--no-fund"], { stdio: "inherit" });
execFileSync("npm", ["run", "typecheck"], { stdio: "inherit" });
execFileSync("npm", ["run", "build"], { stdio: "inherit" });

git(["add", "-A"]);
if (!git(["status", "--porcelain"]).trim()) {
  console.log("No repository changes after validation; nothing to commit.");
  process.exit(0);
}
git(["commit", "-m", "chore: autonomous free-tier development iteration"]);
git(["push", "origin", base]);
console.log("Validated collaborative iteration pushed to the protected development branch.");
