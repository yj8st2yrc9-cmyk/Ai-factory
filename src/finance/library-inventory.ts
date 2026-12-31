export type LibraryDecision = "reject_install" | "study_only" | "not_this_module";

export interface LibraryRecord {
  url: string;
  license: string;
  decision: LibraryDecision;
  reason: string;
}

/** Licenses are the SPDX id returned by the GitHub API on 2026-12-31, or unverified. Nothing here is installed. */
export const LIBRARY_INVENTORY: readonly LibraryRecord[] = [
  { url: "https://github.com/openai/openai-agents-python", license: "MIT", decision: "not_this_module", reason: "Agent orchestration, not a market-data adapter." },
  { url: "https://github.com/anthropics/financial-services", license: "Apache-2.0", decision: "study_only", reason: "Financial workflows to read later. Not imported." },
  { url: "https://github.com/HKUDS/Vibe-Trading", license: "MIT", decision: "reject_install", reason: "Personal trading agent. It is not a read-only tape." },
  { url: "https://github.com/AI4Finance-Foundation/FinRobot", license: "Apache-2.0", decision: "study_only", reason: "Research platform. Not required for the first public tape." },
  { url: "https://github.com/AI4Finance-Foundation/FinGPT", license: "MIT", decision: "study_only", reason: "Model research. No labelled set is attached, so it is not wired." },
  { url: "https://github.com/google-research/timesfm", license: "Apache-2.0", decision: "study_only", reason: "Forecasting model. Not used as evidence in this change." },
  { url: "https://github.com/AI4Finance-Foundation/FinRL", license: "MIT", decision: "reject_install", reason: "Reinforcement-learning trading. Not needed for a read-only radar." },
  { url: "https://github.com/tensortrade-org/tensortrade", license: "Apache-2.0", decision: "reject_install", reason: "Training and execution framework. Not installed." },
  { url: "https://github.com/alpacahq/alpaca-mcp-server", license: "MIT", decision: "reject_install", reason: "Official description includes trading stocks, ETFs, crypto and options. No key is configured." },
  { url: "https://github.com/krakenfx/kraken-cli", license: "MIT", decision: "reject_install", reason: "Terminal trading client. Public REST is called directly instead, without credentials." },
  { url: "https://github.com/coinbase/agentkit", license: "unverified", decision: "reject_install", reason: "Wallet toolkit. No wallet is created." },
  { url: "https://github.com/hummingbot/hummingbot", license: "Apache-2.0", decision: "reject_install", reason: "High-frequency trading engine. Not installed." },
  { url: "https://github.com/jesse-ai/jesse", license: "MIT", decision: "reject_install", reason: "Trading bot. Not installed." },
  { url: "https://github.com/vnpy/vnpy", license: "MIT", decision: "reject_install", reason: "Live quantitative trading framework. Not installed." },
  { url: "https://github.com/mementum/backtrader", license: "GPL-3.0", decision: "reject_install", reason: "GPL-3.0. Not vendored into this repository." },
  { url: "https://github.com/TA-Lib/ta-lib-python", license: "BSD-2-Clause", decision: "study_only", reason: "Indicator wrapper. No indicator is treated as a signal in this change." },
  { url: "https://github.com/JerBouma/FinanceToolkit", license: "MIT", decision: "study_only", reason: "Fundamental metrics. No filing feed is attached yet." },
  { url: "https://github.com/lballabio/QuantLib", license: "unverified", decision: "study_only", reason: "Pricing library. GitHub did not return an SPDX id. Not compiled." },
  { url: "https://github.com/goldmansachs/gs-quant", license: "Apache-2.0", decision: "study_only", reason: "Quant toolkit. Not required to read a public ticker." },
  { url: "https://github.com/man-group/ArcticDB", license: "unverified", decision: "reject_install", reason: "Database with an unverified license. Not added as a dependency." },
  { url: "https://github.com/anthropics/claude-code", license: "unverified", decision: "not_this_module", reason: "Coding tool. Outside the market radar." },
  { url: "https://github.com/anthropics/claude-agent-sdk-python", license: "MIT", decision: "not_this_module", reason: "Agent SDK. Outside the market radar." },
  { url: "https://github.com/anthropics/claude-agent-sdk-typescript", license: "unverified", decision: "not_this_module", reason: "Agent SDK. GitHub returned no SPDX id." },
  { url: "https://github.com/anthropics/claude-code-action", license: "MIT", decision: "not_this_module", reason: "GitHub Action. Outside the market radar." },
  { url: "https://github.com/anthropics/claude-code-security-review", license: "MIT", decision: "not_this_module", reason: "Code review action. Outside the market radar." },
  { url: "https://github.com/anthropics/claude-cookbooks", license: "MIT", decision: "not_this_module", reason: "Examples. Not a data source." },
  { url: "https://github.com/modelcontextprotocol/servers", license: "unverified", decision: "not_this_module", reason: "Reference servers. Not installed." },
  { url: "https://github.com/NVIDIA/garak", license: "Apache-2.0", decision: "not_this_module", reason: "LLM security scanner. Not a market feed." },
  { url: "https://github.com/NVIDIA/SkillSpector", license: "Apache-2.0", decision: "not_this_module", reason: "Skill scanner. Not a market feed." },
  { url: "https://github.com/NVIDIA/cosmos", license: "unverified", decision: "not_this_module", reason: "World-model platform. Not a market feed." },
  { url: "https://github.com/NVIDIA/NemoClaw", license: "Apache-2.0", decision: "not_this_module", reason: "Not a market feed." },
  { url: "https://github.com/NVIDIA/TensorRT-LLM", license: "unverified", decision: "not_this_module", reason: "Inference engine. Not a market feed." },
  { url: "https://github.com/NVIDIA/cutlass", license: "unverified", decision: "not_this_module", reason: "GPU linear algebra. Not a market feed." },
  { url: "https://github.com/NVIDIA/open-gpu-kernel-modules", license: "unverified", decision: "reject_install", reason: "Kernel modules are unrelated and are not built." },
  { url: "https://github.com/MengTo/Skills", license: "MIT", decision: "not_this_module", reason: "Design skills. Not a market feed." },
  { url: "https://github.com/jivoi/awesome-osint", license: "unverified", decision: "not_this_module", reason: "Link catalog. Not installed and not used to collect personal data." },
  { url: "https://github.com/ripienaar/free-for-dev", license: "unverified", decision: "not_this_module", reason: "Hosting catalog. Not a market feed." }
];

export function installedLibraries(): LibraryRecord[] {
  return LIBRARY_INVENTORY.filter(record => record.decision === ("installed" as LibraryDecision));
}
