import type { BrainId } from "./registry.js";

export type ChatGptIntegrationCategory =
  | "research" | "development" | "creative" | "business" | "commerce_travel"
  | "security_privacy" | "automation_memory" | "chatgpt_utility";

export interface ChatGptIntegrationCatalogEntry {
  id: string;
  namespace: string;
  category: ChatGptIntegrationCategory;
  recommendedBrains: BrainId[];
  discoverySource: "chatgpt_session_tool_namespace";
  discoveryStatus: "discovered_in_chatgpt";
  effectoryStatus: "catalog_only";
  executionEnabled: false;
  permissionsInherited: false;
  note: string;
}

const entries: ChatGptIntegrationCatalogEntry[] = [
  ["aws-core","AWS_Core","development",["code","automation","security"],"Cloud infrastructure integration; no Effectory credentials or execution are inherited."],
  ["appdeploy","AppDeploy","development",["code","automation"],"Application deployment tooling; deployment remains explicitly approval-gated."],
  ["automations","Automations","automation_memory",["automation","meta"],"Workflow scheduling and conditional automation; no schedule is created by catalog registration."],
  ["base44","Base44","development",["code","creative"],"Application and website builder integration."],
  ["booking-com","Booking_com","commerce_travel",["business","research"],"Travel accommodation and activity discovery."],
  ["browser","Browser","chatgpt_utility",["research","automation"],"ChatGPT-native browser utility; not an external provider adapter."],
  ["consensus","Consensus","research",["research","analyst"],"Academic paper discovery and synthesis."],
  ["data","Data","research",["data","analyst","business"],"Business and product data analysis."],
  ["daybreak-defense-factory","Daybreak_Defense_Factory","security_privacy",["security","code"],"Defensive security workflows; scanning requires an explicitly authorized scope."],
  ["destiny-ai-astrology","Destiny_AI_Astrology","creative",["creative"],"Astrology and horoscope service; route only when the task explicitly requests it."],
  ["engram","Engram","automation_memory",["data","meta"],"External memory service; data access and retention require separate review."],
  ["exa","Exa","research",["research","analyst"],"Search and research provider."],
  ["figma","Figma","creative",["creative","code"],"Design files, collaboration and implementation handoff."],
  ["firecrawl","Firecrawl","research",["research","data"],"Web search, crawling and extraction; obey site access rules and provider quota."],
  ["github","GitHub","development",["code","security","automation"],"Repository and issue workflows; all write operations remain approval-gated."],
  ["hatchable","Hatchable","development",["code","automation"],"Full-stack application hosting and backend provisioning."],
  ["heygen","HeyGen","creative",["creative","business"],"AI video, avatar and voice workflows; generation may incur cost."],
  ["higgsfield","Higgsfield","creative",["creative"],"Image, video and branded-content generation; generation may incur cost."],
  ["kleinanzeigen","Kleinanzeigen","commerce_travel",["business","research"],"Classified listing discovery."],
  ["linkedin","LinkedIn","business",["business","research"],"Professional profile and company/contact research."],
  ["lovable","Lovable","development",["code","creative"],"Full-stack app generation and editing."],
  ["magnific","Magnific","creative",["creative"],"Image, video and audio generation; generation may incur cost."],
  ["malwarebytes","Malwarebytes","security_privacy",["security"],"Link, domain, email and phone reputation checks."],
  ["privacyhawk","PrivacyHawk","security_privacy",["security","business"],"Personal-data exposure and privacy workflows."],
  ["plugin-management","Plugin_Management","chatgpt_utility",["meta","automation"],"ChatGPT-native plugin discovery and connection management; never use as an Effectory runtime connector."],
  ["render","Render","development",["code","automation"],"Application hosting, logs and deployment management."],
  ["replit","Replit","development",["code","creative"],"Application development and hosting."],
  ["shop","Shop","commerce_travel",["business","research"],"Physical product discovery and shopping."],
  ["skyscanner","Skyscanner","commerce_travel",["business","research"],"Flight search and comparison."],
  ["supabase","Supabase","development",["code","data"],"Database, authentication, storage and backend services; writes require approval."],
  ["tavily","Tavily","research",["research","analyst"],"Web search, extraction and research infrastructure."],
  ["tinyfish","TinyFish","research",["research","automation"],"Browser-based web research and user-directed workflows."],
  ["trip-com","Trip_com","commerce_travel",["business","research"],"Travel search and booking workflows."],
  ["vercel","Vercel","development",["code","automation"],"Web application and agent deployment; deployment requires explicit approval."],
  ["vidiq","vidIQ","creative",["creative","business"],"YouTube channel research and creator optimization."],
  ["wikiloc","Wikiloc","commerce_travel",["business","research"],"Outdoor route and activity discovery."],
  ["zoom-revenue-accelerator","Zoom_Revenue_Accelerator","business",["business","data"],"Sales conversation, pipeline and coaching intelligence."],
  ["files","files","chatgpt_utility",["data","meta"],"ChatGPT-native conversation and Library file access."],
  ["skills","skills","chatgpt_utility",["meta","code"],"ChatGPT-native installed skill discovery and instruction retrieval."],
  ["user-settings","user_settings","chatgpt_utility",["meta"],"ChatGPT-native user settings; not an external integration."],
] as const;

const catalog: ChatGptIntegrationCatalogEntry[] = entries.map(
  ([id, namespace, category, recommendedBrains, note]) => ({
    id, namespace, category,
    recommendedBrains: [...recommendedBrains],
    discoverySource: "chatgpt_session_tool_namespace",
    discoveryStatus: "discovered_in_chatgpt",
    effectoryStatus: "catalog_only",
    executionEnabled: false,
    permissionsInherited: false,
    note
  })
);

export function listChatGptIntegrationCatalog(): ChatGptIntegrationCatalogEntry[] {
  return catalog.map(entry => ({ ...entry, recommendedBrains: [...entry.recommendedBrains] }));
}

export function getChatGptIntegration(id: string): ChatGptIntegrationCatalogEntry | undefined {
  const entry = catalog.find(item => item.id === id || item.namespace === id);
  return entry ? { ...entry, recommendedBrains: [...entry.recommendedBrains] } : undefined;
}

export function listIntegrationsForBrain(brain: BrainId): ChatGptIntegrationCatalogEntry[] {
  return catalog.filter(entry => entry.recommendedBrains.includes(brain))
    .map(entry => ({ ...entry, recommendedBrains: [...entry.recommendedBrains] }));
}
