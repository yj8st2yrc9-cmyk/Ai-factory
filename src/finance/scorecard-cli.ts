import { loadShadowLog, resolveShadowLogPath } from "./shadow-log.js";
import { buildShadowScorecard, formatShadowScorecardItalian } from "./shadow-scorecard.js";

function arg(name: string): string | undefined {
  const prefix = `--${name}=`;
  return process.argv.find(argument => argument.startsWith(prefix))?.slice(prefix.length);
}

const from = arg("da");
const to = arg("a");
if (!from || !to) {
  process.stderr.write("Uso: npm run finance:scorecard -- --da=YYYY-MM-DD --a=YYYY-MM-DD [--log=percorso]\n");
  process.exit(1);
}

const logPath = resolveShadowLogPath(arg("log"));
const records = loadShadowLog(logPath);
const scorecard = buildShadowScorecard({ records, from, to, logPath });
process.stdout.write(formatShadowScorecardItalian(scorecard));
process.stdout.write(`${JSON.stringify(scorecard, null, 2)}\n`);
