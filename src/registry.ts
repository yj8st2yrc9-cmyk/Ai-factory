import { agents } from "./providers.js";
import type { AgentId } from "./types.js";

export type BrainId =
  | "meta" | "research" | "code" | "business" | "creative"
  | "data" | "automation" | "security" | "analyst";

export interface BrainProfile {
  id: BrainId;
  name: string;
  mission: string;
}

export interface AgentProfile {
  id: AgentId;
  provider: string;
  brain: Exclude<BrainId, "meta">;
  role: string;
  capabilities: string[];
  status: "configured" | "not_configured";
}

export const brains: BrainProfile[] = [
  { id: "meta", name: "Meta Brain", mission: "Pianifica, coordina, assegna e sintetizza il lavoro degli altri cervelli." },
  { id: "research", name: "Research Brain", mission: "Ricerca web, social, documentazione, fonti e trend." },
  { id: "code", name: "Code Brain", mission: "Progetta, scrive, revisiona e corregge software." },
  { id: "business", name: "Business Brain", mission: "Strategia, modelli di business, operazioni e finanza." },
  { id: "creative", name: "Creative Brain", mission: "Concept, UX/UI, branding e contenuti creativi." },
  { id: "data", name: "Data Brain", mission: "Struttura dati, memoria, archivi, ricerca e deduplicazione." },
  { id: "automation", name: "Automation Brain", mission: "Workflow, browser, API e automazioni autorizzate." },
  { id: "security", name: "Security Brain", mission: "Permessi, segreti, protezione e valutazione dei rischi." },
  { id: "analyst", name: "Analyst Brain", mission: "Verifica, confronto delle risposte, test e controllo qualità." }
];

// Capabilities describe supported task classes, not exclusive job titles.
// Every callable model can reason; provider-specific modalities remain explicit.
const profiles: Omit<AgentProfile, "status">[] = [
  { id: "openai", provider: "OpenAI", brain: "analyst", role: "General-purpose reasoning model", capabilities: ["reasoning", "analysis", "coding", "review", "planning", "synthesis", "creative", "business", "data", "automation", "security"] },
  { id: "claude", provider: "Anthropic", brain: "code", role: "General-purpose reasoning and software model", capabilities: ["reasoning", "analysis", "coding", "review", "documentation", "creative", "business", "data", "automation", "security"] },
  { id: "gemini", provider: "Google", brain: "research", role: "General-purpose and multimodal reasoning model", capabilities: ["reasoning", "analysis", "coding", "review", "research", "multimodal", "creative", "business", "data", "automation", "security"] },
  { id: "grok", provider: "xAI", brain: "research", role: "General-purpose reasoning and research model", capabilities: ["reasoning", "analysis", "coding", "review", "research", "trend-analysis", "creative", "business", "data", "automation", "security"] },
  { id: "muse", provider: "Muse", brain: "creative", role: "Creative provider adapter (pending integration)", capabilities: ["creative", "design"] }
];

export function listAgentProfiles(): AgentProfile[] {
  return profiles.map(profile => ({
    ...profile,
    status: agents.find(agent => agent.id === profile.id)?.isConfigured() ? "configured" : "not_configured"
  }));
}
