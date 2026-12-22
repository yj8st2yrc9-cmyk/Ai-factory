import type { BrainId } from "./registry.js";

export interface SpecialistRole {
  id: string;
  brain: Exclude<BrainId, "meta">;
  title: string;
  mission: string;
  capabilities: string[];
  tools: string[];
  keywords: string[];
  outputs: string[];
}
export interface BrainDefinition {
  id: BrainId;
  name: string;
  mission: string;
  responsibilities: string[];
  roles: string[];
}
export interface BrainAssignment {
  brain: Exclude<BrainId, "meta">;
  roles: string[];
  matchedKeywords: string[];
  rationale: string;
  executionGroup: number;
  dependsOn: string[];
}
const definitions: BrainDefinition[] = [
 {id:"meta",name:"Meta Brain",mission:"Orchestrazione, priorità, policy e decisione finale.",responsibilities:["task decomposition","routing","budget and permission gates","conflict resolution","final synthesis"],roles:["task-planner","scheduler","policy-broker","decision-maker"]},
 {id:"research",name:"Research Brain",mission:"Ricerca multi-fonte, OSINT legittimo, documentazione e intelligence.",responsibilities:["web and deep research","source verification","OSINT public-source collection","trend and competitor research","evidence synthesis"],roles:["research-lead","web-researcher","osint-investigator","technical-researcher","source-verifier"]},
 {id:"analyst",name:"Analyst Brain",mission:"Analisi indipendente, confronto, verifica e controllo qualità.",responsibilities:["quantitative and qualitative analysis","fact checking","cross-model critique","risk analysis","acceptance review"],roles:["lead-analyst","fact-checker","peer-reviewer","risk-analyst","qa-auditor","decision-analyst"]},
 {id:"code",name:"Code Brain",mission:"Architettura, sviluppo, debugging, test e manutenzione software.",responsibilities:["software architecture","frontend and backend implementation","database and API work","debugging and refactoring","test and release engineering"],roles:["software-architect","frontend-engineer","backend-engineer","database-engineer","debugger","test-engineer","devops-engineer","security-engineer"]},
 {id:"creative",name:"Creative Brain",mission:"Ideazione, identità visiva, UX/UI, contenuti e produzione multimediale.",responsibilities:["creative direction","brand and visual identity","UX/UI design","image and video production","motion and 3D concepts"],roles:["creative-director","brand-designer","product-designer","ux-researcher","visual-designer","video-producer","motion-3d-artist","copywriter"]},
 {id:"business",name:"Business Brain",mission:"Strategia, mercato, prodotto, crescita, operations e business case.",responsibilities:["business strategy","market and competitor analysis","product strategy","pricing and growth","operations and partnerships"],roles:["business-strategist","market-analyst","product-manager","growth-strategist","operations-analyst","partnership-manager"]},
 {id:"data",name:"Data Brain",mission:"Dati, pipeline, database, memoria, qualità e analytics.",responsibilities:["data architecture","ETL and ingestion","data quality","analytics and dashboards","knowledge and memory management"],roles:["data-architect","data-engineer","data-analyst","database-curator","knowledge-manager","bi-analyst"]},
 {id:"automation",name:"Automation Brain",mission:"Workflow, integrazioni, browser e automazioni autorizzate.",responsibilities:["workflow orchestration","API and MCP integrations","browser automation","scheduling and event handling","reliability and retries"],roles:["automation-architect","integration-engineer","browser-operator","workflow-engineer","reliability-engineer"]},
 {id:"security",name:"Security Brain",mission:"Sicurezza applicativa, permessi, privacy, supply chain e policy.",responsibilities:["threat modeling","secret and permission controls","dependency and supply-chain review","privacy review","security incident triage"],roles:["security-lead","threat-modeler","appsec-reviewer","privacy-analyst","supply-chain-auditor"]}
];
const roles: SpecialistRole[] = [
 ["research-lead","research","Research Lead","Coordina la ricerca e produce un brief verificabile.",["research","synthesis"],["Firecrawl","Exa","Consensus"],["ricerca","research","indaga","approfondisci"],["research brief","fonti"]],
 ["web-researcher","research","Web Researcher","Cerca e raccoglie fonti web e documentazione.",["web-search","scraping"],["Firecrawl","Exa","Tavily"],["web","internet","fonti","siti","documentazione"],["fonti annotate"]],
 ["osint-investigator","research","OSINT Investigator","Raccoglie e correla informazioni da fonti pubbliche e lecite.",["osint","public-source-intelligence"],["OSINT catalog","Firecrawl"],["osint","intelligence","dominio","azienda","threat intel"],["evidence ledger"]],
 ["technical-researcher","research","Technical Researcher","Studia repository, SDK, API e compatibilità tecnica.",["technical-research","repository-analysis"],["GitHub","Consensus","Firecrawl"],["github","repo","sdk","api","libreria","plugin"],["technical assessment"]],
 ["source-verifier","research","Source Verifier","Controlla provenienza, data, affidabilità e corroborazione.",["verification","evidence"],["Firecrawl","Exa"],["verifica fonti","fact check","citazioni"],["verified evidence"]],
 ["lead-analyst","analyst","Lead Analyst","Integra risultati e formula conclusioni con incertezza esplicita.",["analysis","synthesis"],["OpenAI","Claude","Gemini","Grok","DeepSeek"],["analisi","confronta","valuta","decisione"],["analysis report"]],
 ["fact-checker","analyst","Fact Checker","Controlla affermazioni e riscontri indipendenti.",["fact-checking"],["Consensus","Firecrawl","Exa"],["fatti","accuratezza","fact-check"],["claim audit"]],
 ["peer-reviewer","analyst","Peer Reviewer","Revisiona gli artefatti degli altri agenti.",["review","critique"],["OpenAI","Claude","Gemini","Grok"],["revisione","critica","secondo parere"],["peer review"]],
 ["risk-analyst","analyst","Risk Analyst","Valuta rischi, scenari e mitigazioni.",["risk-analysis"],["OpenAI","Claude","Gemini"],["rischio","rischi","scenario","mitigazione"],["risk register"]],
 ["qa-auditor","analyst","QA Auditor","Verifica requisiti, coerenza e criteri di accettazione.",["quality-assurance"],["GitHub","CI"],["qa","qualità","test","accettazione"],["QA report"]],
 ["decision-analyst","analyst","Decision Analyst","Confronta opzioni, trade-off e raccomandazioni.",["decision-analysis"],["OpenAI","Claude","Gemini"],["scegli","priorità","opzioni","raccomanda"],["decision matrix"]],
 ["software-architect","code","Software Architect","Definisce architettura, moduli, contratti e dipendenze.",["architecture","coding"],["Claude Agent SDK TS","GitHub"],["architettura","progetta software","struttura codice"],["architecture decision record"]],
 ["frontend-engineer","code","Frontend Engineer","Implementa interfacce e componenti frontend.",["frontend","ui"],["GitHub","Vercel","Puck","Figma"],["frontend","interfaccia","ui","sito","app"],["frontend patch"]],
 ["backend-engineer","code","Backend Engineer","Implementa servizi, API, logica e integrazioni.",["backend","api"],["GitHub","Supabase","Claude Agent SDK TS"],["backend","api","server","endpoint"],["backend patch"]],
 ["database-engineer","code","Database Engineer","Progetta schema, query e migrazioni revisionate.",["database","sql"],["Supabase","drawDB","GitHub"],["database","sql","schema","migrazione"],["schema and migration"]],
 ["debugger","code","Debugger","Riproduce errori, individua cause e prepara correzioni.",["debugging"],["GitHub","Claude Code"],["bug","errore","debug","non funziona"],["reproduction and fix"]],
 ["test-engineer","code","Test Engineer","Crea test automatici, integrazione e regressione.",["testing","qa"],["GitHub","Claude Code Security Review"],["test","testing","regressione","verifica codice"],["test suite"]],
 ["devops-engineer","code","DevOps Engineer","Gestisce build, CI/CD, ambienti e deploy controllati.",["devops","deployment"],["GitHub","Vercel"],["deploy","ci","cd","build","infrastruttura"],["release plan"]],
 ["security-engineer","code","Security Engineer","Implementa controlli tecnici e correzioni di sicurezza.",["appsec","secure-coding"],["GitHub","Claude Code Security Review"],["sicurezza codice","vulnerabilità","hardening"],["security patch"]],
 ["creative-director","creative","Creative Director","Definisce concept, direzione e coerenza creativa.",["creative-direction"],["Figma","Magnific","HeyGen"],["create","creative","creativo","concept","idea visuale","campagna"],["creative brief"]],
 ["brand-designer","creative","Brand Designer","Crea identità, linguaggio visivo e linee guida.",["branding"],["Figma","Magnific"],["brand","logo","identità","branding"],["brand system"]],
 ["product-designer","creative","Product Designer","Disegna flussi, componenti e prototipi prodotto.",["product-design"],["Figma","Puck"],["design prodotto","prototipo","design system"],["product prototype"]],
 ["ux-researcher","creative","UX Researcher","Studia utenti, usabilità e journey.",["ux","research"],["Figma"],["ux","usabilità","user journey","esperienza utente"],["ux findings"]],
 ["visual-designer","creative","Visual Designer","Produce layout, asset e grafiche.",["visual-design"],["Figma","Magnific","Satori"],["grafica","immagine","visual","banner"],["visual assets"]],
 ["video-producer","creative","Video Producer","Pianifica e produce contenuti video.",["video"],["HeyGen","NarratoAI","Remotion"],["video","montaggio","avatar","voiceover"],["video brief and assets"]],
 ["motion-3d-artist","creative","Motion & 3D Artist","Progetta animazioni, motion graphics e scene 3D.",["motion","3d"],["Remotion","Motion Canvas","InvokeAI"],["animazione","motion","3d","render"],["motion assets"]],
 ["copywriter","creative","Copywriter","Scrive testi, script, messaggi e contenuti.",["copywriting"],["Claude","OpenAI"],["testo","copy","script","descrizione","contenuti"],["copy draft"]],
 ["business-strategist","business","Business Strategist","Definisce strategia, modello e vantaggio competitivo.",["strategy"],["OpenAI","Claude","Consensus"],["strategia","business model","modello di business"],["strategy memo"]],
 ["market-analyst","business","Market Analyst","Valuta mercato, competitor, segmenti e opportunità.",["market-analysis"],["Firecrawl","Exa","Consensus"],["mercato","competitor","concorrenza","dimensione mercato"],["market assessment"]],
 ["product-manager","business","Product Manager","Traduce obiettivi in roadmap, requisiti e priorità.",["product-management"],["GitHub","Figma"],["roadmap","prodotto","requisiti","priorità"],["product requirements"]],
 ["growth-strategist","business","Growth Strategist","Studia acquisizione, retention e distribuzione.",["growth"],["Firecrawl","Exa","Dub"],["growth","marketing","acquisizione","retention"],["growth plan"]],
 ["operations-analyst","business","Operations Analyst","Ottimizza processi, costi e capacità operative.",["operations"],["OpenAI","Claude"],["operations","processi","costi","efficienza"],["operations plan"]],
 ["partnership-manager","business","Partnership Manager","Valuta partner, canali e collaborazioni.",["partnerships"],["Firecrawl","Exa"],["partner","partnership","fornitore","collaborazione"],["partner shortlist"]],
 ["data-architect","data","Data Architect","Definisce modelli, flussi e governance dati.",["data-architecture"],["Supabase","drawDB"],["architettura dati","data model"],["data architecture"]],
 ["data-engineer","data","Data Engineer","Costruisce ingestione, trasformazione e pipeline.",["data-pipelines"],["Supabase","GitHub"],["pipeline","etl","ingestione","integrazione dati"],["data pipeline"]],
 ["data-analyst","data","Data Analyst","Analizza dataset, KPI, trend e anomalie.",["analytics"],["Data","Consensus"],["dataset","kpi","metriche","statistiche","trend"],["analytical findings"]],
 ["database-curator","data","Database Curator","Deduplica, normalizza e cura archivi.",["data-quality"],["Supabase"],["deduplica","pulizia dati","normalizzazione"],["clean dataset"]],
 ["knowledge-manager","data","Knowledge Manager","Gestisce memoria condivisa, provenienza e recupero conoscenza.",["memory","knowledge-management"],["Letta candidate","Effectory Task Store"],["memoria","knowledge","note progetto"],["knowledge records"]],
 ["bi-analyst","data","BI Analyst","Definisce KPI e dashboard per decisioni.",["business-intelligence"],["Data","Supabase"],["dashboard","bi","report","kpi"],["BI specification"]],
 ["automation-architect","automation","Automation Architect","Disegna workflow, eventi, code e policy.",["workflow"],["MCP Gateway","PAL MCP"],["workflow","automatizza","orchestrazione"],["workflow design"]],
 ["integration-engineer","automation","Integration Engineer","Integra API, MCP e provider tramite adapter.",["integrations"],["MCP Servers","GitHub","Firecrawl"],["integra","connector","mcp","plugin"],["integration adapter"]],
 ["browser-operator","automation","Browser Operator","Esegue navigazione web in ambiente isolato e autorizzato.",["browser-automation"],["browser-use","Chrome MCP","Nanobrowser"],["browser","naviga","compila sito"],["browser action log"]],
 ["workflow-engineer","automation","Workflow Engineer","Implementa trigger, retry, scheduling e automazioni.",["automation"],["GitHub","Automations"],["trigger","scheduler","automazione"],["automation workflow"]],
 ["reliability-engineer","automation","Reliability Engineer","Monitora errori, timeout, retry e fallback.",["reliability"],["Langfuse candidate","GitHub"],["affidabilità","monitoraggio","fallback","timeout"],["reliability report"]],
 ["security-lead","security","Security Lead","Definisce policy, threat model e priorità di sicurezza.",["security-governance"],["Daybreak Defense Factory","GitHub"],["security","sicurezza","policy"],["security plan"]],
 ["threat-modeler","security","Threat Modeler","Mappa minacce, asset, attaccanti e mitigazioni.",["threat-modeling"],["Daybreak Defense Factory"],["threat model","minacce","attacco"],["threat model"]],
 ["appsec-reviewer","security","Application Security Reviewer","Esamina codice, dipendenze e vulnerabilità.",["appsec"],["GitHub","Claude Code Security Review"],["vulnerabilità","owasp","appsec"],["appsec findings"]],
 ["privacy-analyst","security","Privacy Analyst","Valuta dati personali, retention e minimizzazione.",["privacy"],["OpenAI","Claude"],["privacy","gdpr","dati personali","retention"],["privacy assessment"]],
 ["supply-chain-auditor","security","Supply Chain Auditor","Controlla dipendenze, licenze, provenienza e rischi.",["supply-chain"],["GitHub","Claude Code Security Review"],["dipendenze","licenza","supply chain","sbom"],["dependency audit"]]
].map(([id,brain,title,mission,capabilities,tools,keywords,outputs])=>({id,brain,title,mission,capabilities,tools,keywords,outputs})) as SpecialistRole[];

export function listBrainDefinitions(): BrainDefinition[] { return definitions.map(item=>({...item,responsibilities:[...item.responsibilities],roles:[...item.roles]})); }
export function listSpecialistRoles(brain?: BrainId): SpecialistRole[] {
 return roles.filter(role=>!brain||role.brain===brain).map(role=>({...role,capabilities:[...role.capabilities],tools:[...role.tools],keywords:[...role.keywords],outputs:[...role.outputs]}));
}
export function planBrainAssignments(request: string): BrainAssignment[] {
 const normalized=request.toLocaleLowerCase("it-IT");
 const scores=new Map<Exclude<BrainId,"meta">, {hits:string[];roles:string[]}>();
 for(const role of roles){
  const hits=role.keywords.filter(keyword=>normalized.includes(keyword.toLocaleLowerCase("it-IT")));
  if(!hits.length) continue;
  const current=scores.get(role.brain)??{hits:[],roles:[]};
  current.hits.push(...hits); current.roles.push(role.id); scores.set(role.brain,current);
 }
 const universal: Exclude<BrainId,"meta">[]=["analyst","security"];
 if(!scores.has("research") && /ricerca|research|fonte|studio|analizza|confronta|verifica/i.test(request)) scores.set("research",{hits:["task-intent"],roles:["research-lead","source-verifier"]});
 for(const brain of universal) if(!scores.has(brain)) scores.set(brain,{hits:["quality-gate"],roles:brain==="analyst"?["peer-reviewer","qa-auditor"]:["security-lead"]});
 const needsResearch=scores.has("research");
 const needsCode=scores.has("code");
 const needsCreative=scores.has("creative");
 const assignments=[...scores.entries()].map(([brain,value])=>({
  brain,roles:[...new Set(value.roles)],matchedKeywords:[...new Set(value.hits)],
  rationale:value.hits.includes("quality-gate")?"Gate trasversale di qualità e rischio.":"Ruoli selezionati per corrispondenza con l'obiettivo.",
  executionGroup:brain==="research"||brain==="business"||brain==="creative"?0:brain==="data"&&needsResearch?1:brain==="code"&&needsResearch?2:3,
  dependsOn:brain==="data"&&needsResearch?["research"]:brain==="code"&&(needsResearch||needsCreative)?[...(needsResearch?["research"]:[]),...(needsCreative?["creative"]:[])]:brain==="analyst"?[...scores.keys()].filter(id=>id!=="analyst"&&id!=="security"):brain==="security"?["code"]:[],
 }));
 return assignments.sort((a,b)=>a.executionGroup-b.executionGroup||a.brain.localeCompare(b.brain));
}
