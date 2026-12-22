export interface ToolRequirement {
  capability: string;
  reason: string;
}
const requirementRules: Array<{ capability: string; terms: string[]; reason: string }> = [
  { capability: "image-generation", terms: ["immagine", "immagini", "image", "picture", "photo", "foto", "concept art"], reason: "Il task richiede generazione o modifica di immagini." },
  { capability: "3d-generation", terms: ["modello 3d", "modelli 3d", "3d model", "3d models", "mesh", "three.js", "threejs", "modello tridimensionale"], reason: "Il task richiede asset o scene 3D." },
  { capability: "video-generation", terms: ["video", "filmato", "clip video"], reason: "Il task richiede produzione o modifica video." },
  { capability: "audio-generation", terms: ["audio", "voce", "musica", "sound effect", "effetto sonoro"], reason: "Il task richiede produzione o modifica audio." },
  { capability: "web-research", terms: ["ricerca web", "cerca online", "search the web", "web research", "fonti online"], reason: "Il task richiede ricerca web tramite uno strumento dedicato." },
  { capability: "code-execution", terms: ["esegui codice", "run code", "esegui i test", "run tests", "compila il progetto"], reason: "Il task richiede esecuzione o test di codice." }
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
