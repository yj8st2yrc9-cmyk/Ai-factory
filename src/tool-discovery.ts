export interface ToolRequirement {
  capability: string;
  reason: string;
}
const requirementRules: Array<{ capability: string; terms: string[]; reason: string }> = [
  { capability: "image-generation", terms: ["crea un'immagine", "crea immagini", "genera un'immagine", "genera immagini", "image generation", "generate image", "picture generation", "photo generation", "concept art"], reason: "Il task richiede generazione o modifica di immagini." },
  { capability: "3d-generation", terms: ["modello 3d", "modelli 3d", "3d model", "3d models", "mesh", "three.js", "threejs", "modello tridimensionale"], reason: "Il task richiede asset o scene 3D." },
  { capability: "video-generation", terms: ["video", "filmato", "clip video"], reason: "Il task richiede produzione o modifica video." },
  { capability: "audio-generation", terms: ["audio", "voce", "musica", "sound effect", "effetto sonoro"], reason: "Il task richiede produzione o modifica audio." },
  { capability: "web-search", terms: ["ricerca web", "cerca online", "search the web", "web research", "fonti online"], reason: "Il task richiede ricerca web tramite uno strumento dedicato." },
  { capability: "web-scrape", terms: ["scrape", "scraping", "estrai pagina", "estrai il contenuto della pagina", "extract page"], reason: "Il task richiede estrazione del contenuto da una pagina HTTPS specifica." },
  { capability: "code-execution", terms: ["esegui codice", "run code", "esegui i test", "run tests", "compila il progetto"], reason: "Il task richiede esecuzione o test di codice." },
  { capability: "osint-research", terms: ["osint", "open source intelligence", "open-source intelligence", "intelligence da fonti aperte"], reason: "Il task richiede ricerca OSINT da fonti pubbliche o legittimamente accessibili." },
  { capability: "surface-web-osint", terms: ["surface web", "web superficiale", "fonti web pubbliche"], reason: "Il task richiede raccolta e verifica di fonti web pubbliche." },
  { capability: "deep-web-osint", terms: ["deep web", "web profondo", "archivi non indicizzati"], reason: "Il task richiede consultazione di archivi o fonti non indicizzate legittimamente accessibili." },
  { capability: "dark-web-threat-intel", terms: ["dark web", "darknet", "monitoraggio dark web"], reason: "Il task richiede threat intelligence difensiva basata su report o fonti lecite; nessuna interazione con mercati illeciti." },
  { capability: "cyber-threat-intel", terms: ["threat intelligence", "cyber threat", "indicatori di compromissione", "ioc", "ransomware intelligence"], reason: "Il task richiede analisi difensiva di minacce e indicatori di compromissione." },
  { capability: "image-verification", terms: ["verifica immagini", "reverse image", "verifica foto", "image verification"], reason: "Il task richiede verifica e contestualizzazione di immagini." },
  { capability: "geolocation-analysis", terms: ["geolocalizzazione", "geolocalizza", "geolocation", "analisi geografica di immagini"], reason: "Il task richiede analisi geografica di contenuti o immagini." },
  { capability: "domain-infrastructure-analysis", terms: ["analisi dominio", "analisi domini", "infrastruttura ip", "domain intelligence", "whois", "dns intelligence"], reason: "Il task richiede analisi di domini o infrastrutture digitali." },
  { capability: "social-public-source-analysis", terms: ["social pubblici", "profili pubblici", "analisi social", "public social sources"], reason: "Il task richiede analisi di contenuti pubblicamente accessibili, nel rispetto della privacy e dei termini delle piattaforme." }
];
function hasTerm(text: string, term: string): boolean {
  if (term.length <= 3) return text.split(/[^a-z0-9]+/i).includes(term);
  return text.includes(term);
}
/** Discovers explicit tool needs; it does not claim that a matching provider exists. */
export function discoverToolRequirements(request: string): ToolRequirement[] {
  const normalized = request.toLocaleLowerCase("it-IT");
  return requirementRules.filter(rule => rule.terms.some(term => hasTerm(normalized, term)))
    .map(rule => ({ capability: rule.capability, reason: rule.reason }));
}


/** Builds only explicit, bounded Firecrawl request shapes from the user's request. */
export function createToolInvocationContext(capabilities: string[], request: string): Record<string, unknown> | undefined {
  if (capabilities.includes("osint-research") || capabilities.includes("surface-web-osint")) {\n    const query = request.trim();\n    return query ? { operation: "search", query: "Public-source OSINT research: " + query, limit: 5 } : undefined;\n  }\n  if (capabilities.includes("web-search")) {
    const query = request.trim();
    return query ? { operation: "search", query } : undefined;
  }
  if (capabilities.includes("web-scrape")) {
    const match = request.match(/https:\/\/[^\s<>"']+/i);
    if (!match) return undefined;
    const url = match[0].replace(/[),.;!?]+$/, "");
    return { operation: "scrape", url };
  }
  return { requiredCapabilities: [...capabilities] };
}
