import { execFileSync } from "node:child_process";
import { readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { config } from "./config.js";
import { listAgentProfiles } from "./registry.js";
import { selectParticipants } from "./collaboration.js";
import { orchestrate } from "./orchestrator.js";
import type { AgentResult } from "./types.js";

interface BacklogTask {
  id: string;
  title: string;
  line: string;
}

const BRANCH = process.env.EFFECTORY_BASE_BRANCH || "feature/universal-collaboration-architecture";
const BACKLOG = "AUTONOMOUS_BACKLOG.md";
function boundedNumber(value: string | undefined, fallback: number, min: number, max: number): number {
  const parsed = Number(value ?? fallback);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.min(max, Math.max(min, Math.floor(parsed)));
}
const MAX_RUNTIME_MINUTES = boundedNumber(process.env.EFFECTORY_AUTONOMY_MAX_MINUTES, 60, 5, 60);
const MAX_ITERATIONS = boundedNumber(process.env.EFFECTORY_AUTONOMY_MAX_ITERATIONS, 10, 1, 12);
const deadline = Date.now() + MAX_RUNTIME_MINUTES * 60_000;

function git(args: string[], options: { input?: string } = {}) {
  return execFileSync("git", args, { encoding: "utf8", stdio: options.input === undefined ? ["ignore", "pipe", "pipe"] : ["pipe", "pipe", "pipe"], ...options });
}
function validationEnvironment(): NodeJS.ProcessEnv {
  const env = { ...process.env };
  for (const name of [
    "OPENAI_API_KEY", "ANTHROPIC_API_KEY", "GOOGLE_API_KEY", "XAI_API_KEY",
    "EFFECTORY_GITHUB_TOKEN", "GITHUB_TOKEN", "CLOUDFLARE_API_TOKEN"
  ]) delete env[name];
  return env;
}
function run(command: string, args: string[]) {
  const remaining = Math.max(10_000, deadline - Date.now());
  execFileSync(command, args, { stdio: "inherit", timeout: remaining, env: validationEnvironment() });
}
function pushBranch(): void {
  const token = process.env.EFFECTORY_GITHUB_TOKEN;
  if (!token) throw new Error("Missing short-lived GitHub Actions token; refusing to push.");
  const authorization = "AUTHORIZATION: basic " + Buffer.from("x-access-token:" + token).toString("base64");
  execFileSync("git", ["push", "origin", BRANCH], {
    stdio: "inherit",
    env: {
      ...process.env,
      GIT_CONFIG_COUNT: "1",
      GIT_CONFIG_KEY_0: "http.https://github.com/.extraheader",
      GIT_CONFIG_VALUE_0: authorization
    }
  });
}
function pendingTasks(): BacklogTask[] {
  const text = readFileSync(BACKLOG, "utf8");
  return text.split(/\r?\n/).flatMap(line => {
    const match = line.match(/^- \[ \] (MB-\d+) :: (.+)$/);
    return match ? [{ id: match[1], title: match[2], line }] : [];
  });
}
function markComplete(task: BacklogTask) {
  const current = readFileSync(BACKLOG, "utf8");
  const next = current.replace(task.line, task.line.replace("- [ ]", "- [x]"));
  if (next === current) throw new Error("Could not mark backlog item complete: " + task.id);
  writeFileSync(BACKLOG, next, "utf8");
}
function collectContext(maxChars: number = 15_000): string {
  const preferred = [
    "src/orchestrator.ts", "src/collaboration.ts", "src/registry.ts", "src/universal-registry.ts",
    "src/task-store.ts", "src/server.ts", "src/task-contract.ts", "src/meta-decision.ts",
    "src/validation.ts", "src/config.ts", "src/providers.ts"
  ];
  const additional: string[] = [];
  function walk(dir: string): void {
    for (const name of readdirSync(dir).sort()) {
      if (["node_modules", "dist", ".git", "finance"].includes(name)) continue;
      const path = join(dir, name);
      const stat = statSync(path);
      if (stat.isDirectory()) walk(path);
      else if (/\.(ts|md)$/.test(name) && stat.size <= 35_000) additional.push(path);
    }
  }
  walk("src");
  const paths = [...new Set([...preferred, ...additional, "AUTONOMY.md", "META_BRAIN_ROADMAP.md", "TASK_STORE.md", "README.md"])];
  let output = "";
  for (const path of paths) {
    let content;
    try { content = readFileSync(path, "utf8"); } catch { continue; }
    const block = "\n\n--- FILE: " + path + " ---\n" + content;
    if (output.length + block.length > maxChars) {
      const remaining = maxChars - output.length;
      if (remaining > 500) output += block.slice(0, remaining);
      break;
    }
    output += block;
  }
  return output;
}
function extractPatch(content: string): string {
  const fence = String.fromCharCode(96).repeat(3);
  const pieces = content.split(fence);
  for (let index = 1; index < pieces.length; index += 2) {
    const candidate = pieces[index].replace(/^(diff)?\s*\r?\n/, "").trim();
    if (candidate.startsWith("diff --git ")) return candidate + "\n";
  }
  throw new Error("Meta's recommended artifact did not contain a fenced unified git diff.");
}
function validatePatch(patch: string): void {
  if (!patch.startsWith("diff --git ")) throw new Error("Patch is not a unified git diff.");
  if (patch.length > 70_000) throw new Error("Patch exceeds the 70 KB limit.");
  const files = [...patch.matchAll(/^diff --git a\/(.*?) b\/(.*?)$/gm)];
  if (!files.length || files.length > 6) throw new Error("Patch must change between 1 and 6 files.");
  for (const match of files) {
    const path = match[2];
    const allowed = path.startsWith("src/") || path.startsWith("tests/")
      || ["README.md", "TASK_STORE.md", "META_BRAIN_ROADMAP.md"].includes(path);
    if (!allowed || path.includes("..") || path.startsWith("/") || path.startsWith("src/finance/")) {
      throw new Error("Patch path blocked by autonomous worker policy: " + path);
    }
  }
  if (/GIT binary patch|new file mode 120000|old mode |new mode /.test(patch)) {
    throw new Error("Binary, symlink or permission-mode changes are not allowed.");
  }
}
function assertOnlyAllowedChanges() {
  const paths = git(["diff", "--name-only"]).trim().split(/\r?\n/).filter(Boolean);
  for (const path of paths) {
    const allowed = path.startsWith("src/") || path.startsWith("tests/")
      || ["README.md", "TASK_STORE.md", "META_BRAIN_ROADMAP.md", BACKLOG].includes(path);
    if (!allowed || path.startsWith("src/finance/")) throw new Error("Unexpected changed path: " + path);
  }
}
function successful(items: AgentResult[]): AgentResult[] {
  return items.filter(item => item && item.status === "ok" && typeof item.content === "string" && item.content.trim());
}

async function main() {
  if (process.env.GITHUB_REF_NAME && process.env.GITHUB_REF_NAME !== BRANCH) {
    throw new Error("Refusing to work outside the authorized development branch.");
  }
  if (git(["branch", "--show-current"]).trim() !== BRANCH) {
    throw new Error("Checked-out branch is not the authorized development branch.");
  }
  if (git(["status", "--porcelain"]).trim()) throw new Error("Working tree must be clean before autonomous execution.");
  if (!config.zeroCostAgentIds.length) throw new Error("No EFFECTORY_ZERO_COST_AGENT_IDS allowlist is configured. Stopping without provider calls.");

  const configured = listAgentProfiles().filter(profile =>
    profile.status === "configured" && config.zeroCostAgentIds.includes(profile.id)
  );
  if (configured.length < 2) {
    throw new Error("At least two real, configured, explicitly zero-cost-authorized model adapters are required for symbiotic execution.");
  }

  console.log("Effectory bounded autonomous run started.");
  console.log("Authorized branch: " + BRANCH);
  console.log("Configured allowlisted model adapters: " + configured.map(item => item.id).join(", "));
  console.log("Runtime budget: up to " + MAX_RUNTIME_MINUTES + " minutes; iteration cap: " + MAX_ITERATIONS + ".");
  console.log("Paid fallback is disabled. Quota exhaustion never triggers paid routing.");

  let completed = 0;
  while (completed < MAX_ITERATIONS && Date.now() < deadline) {
    const task = pendingTasks()[0];
    if (!task) {
      console.log("Backlog empty. Stopping instead of inventing work or consuming more quota.");
      break;
    }
    if (Date.now() + 120_000 >= deadline) {
      console.log("Insufficient time remains for a complete validated iteration. Stopping safely.");
      break;
    }

    console.log("Starting " + task.id + ": " + task.title);
    const repositoryContext = collectContext();
    const prompt = [
      "EFFECTORY AUTONOMOUS ENGINEERING TASK",
      "Implement exactly this backlog item: " + task.id + " — " + task.title,
      "Operate as a collaborative software engineering team. Every relevant, configured, explicitly zero-cost-allowlisted agent must participate concurrently in independent generation, then peer review, cross-improvement and post-improvement verification. Do not claim an agent participated unless its operation succeeded.",
      "Use only the supplied repository context. Do not invent files, tests, provider access or execution results.",
      "Return one small, complete unified git diff inside a fenced diff code block. Change at most 6 files. Do not change workflows, package dependencies, secrets, credentials, billing, deployment, branch protection, Streetize or src/finance.",
      "After the diff, include headings exactly: Evidence, Assumptions, Risks, Validation. Evidence must identify the repository paths used and explicitly state that source references were not independently verified outside this checkout. Do not claim tests were run; the runner will run them.",
      "The patch must be minimal, reversible, type-safe and covered by tests where applicable. If the task cannot be completed safely, explain why and do not fabricate a patch.",
      "Repository context follows:",
      repositoryContext
    ].join("\n\n");

    const planned = selectParticipants(prompt).participants;
    const plannedIds = planned.filter(item => item.decision === "selected").map(item => item.agentId);
    if (plannedIds.length < 2) throw new Error("Fewer than two relevant agents passed selection: " + JSON.stringify(planned));

    const result = await orchestrate(prompt, undefined, true);
    const actualGeneration = successful(result.results);
    const actualReviews = successful(result.reviews);
    const actualImprovements = successful(result.improvements);
    const actualFinalReviews = successful(result.finalReviews);
    console.log("Actual generation participants: " + actualGeneration.map(item => item.agent).join(", "));
    console.log("Successful peer reviews: " + actualReviews.length + "; cross-improvements: " + actualImprovements.length + "; post-improvement reviews: " + actualFinalReviews.length);
    if (actualGeneration.length < 2 || actualReviews.length < 2 || actualImprovements.length < 2 || actualFinalReviews.length < 2) {
      throw new Error("Symbiotic collaboration was incomplete. No patch will be applied or committed.");
    }
    if (result.metaStatus !== "evidence_gated_recommendation" || !result.metaDecision.recommendedArtifactId) {
      throw new Error("Meta returned NO_DECISION. No patch will be applied or committed.");
    }
    const chosen = result.artifacts.find(item => item.id === result.metaDecision.recommendedArtifactId);
    if (!chosen) throw new Error("Meta recommendation does not resolve to a preserved artifact.");
    const patch = extractPatch(chosen.content);
    validatePatch(patch);
    git(["apply", "--check", "-"], { input: patch });
    git(["apply", "-"], { input: patch });

    try {
      assertOnlyAllowedChanges();
      run("npm", ["test"]);
      run("npm", ["run", "typecheck"]);
      run("npm", ["run", "build"]);
      assertOnlyAllowedChanges();
      markComplete(task);
      git(["add", "-A"]);
      const staged = git(["diff", "--cached", "--name-only"]).trim().split(/\r?\n/).filter(Boolean);
      for (const path of staged) {
        const allowed = path.startsWith("src/") || path.startsWith("tests/")
          || ["README.md", "TASK_STORE.md", "META_BRAIN_ROADMAP.md", BACKLOG].includes(path);
        if (!allowed || path.startsWith("src/finance/")) throw new Error("Blocked staged path: " + path);
      }
      git(["commit", "-m", "Effectory: complete " + task.id + " through collaborative Meta Brain"]);
      pushBranch();
      completed++;
      console.log("Completed, validated and pushed " + task.id + ". Successful iterations: " + completed + ".");
    } catch (error) {
      git(["reset", "--hard", "HEAD"]);
      throw error;
    }
  }

  console.log("Autonomous run ended. Validated iterations: " + completed + ". Remaining backlog items: " + pendingTasks().length + ".");
}
main().catch(error => {
  console.error("Effectory autonomous run stopped safely:", error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
