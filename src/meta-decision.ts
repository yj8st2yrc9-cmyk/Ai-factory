import { createHash } from "node:crypto";
import type { AgentResult } from "./types.js";

export interface ArtifactRecord {
  id: string;
  agent: string;
  phase: "generation" | "improvement";
  parentId?: string;
  content: string;
  sha256: string;
}

export interface CandidateAssessment {
  artifactId: string;
  agent: string;
  phase: "generation" | "improvement";
  score: number;
  dimensions: {
    structure: number;
    actionability: number;
    riskAwareness: number;
    verifiability: number;
    evidence: number;
  };
  limitations: string[];
}

export interface MetaDecision {
  status: "recommended" | "no_valid_candidate";
  recommendedArtifactId?: string;
  alternatives: string[];
  assessments: CandidateAssessment[];
  policy: string;
  caveat: string;
}

export function createArtifact(
  result: AgentResult & { content: string },
  phase: ArtifactRecord["phase"],
  parentId?: string
): ArtifactRecord {
  const sha256 = createHash("sha256").update(result.content, "utf8").digest("hex");
  const id = createHash("sha256")
    .update([result.agent, phase, parentId ?? "root", sha256].join(":"))
    .digest("hex").slice(0, 24);
  return Object.freeze({
    id,
    agent: result.agent,
    phase,
    ...(parentId ? { parentId } : {}),
    content: result.content,
    sha256
  });
}

function countMatches(text: string, patterns: RegExp[]): number {
  return patterns.reduce((count, pattern) => count + (pattern.test(text) ? 1 : 0), 0);
}

/**
 * Transparent, deterministic triage. This is not a truth detector:
 * it ranks observable quality signals and keeps every candidate visible.
 */
export function assessArtifact(artifact: ArtifactRecord): CandidateAssessment {
  const text = artifact.content;
  const lower = text.toLocaleLowerCase();
  const structure = Math.min(3, countMatches(text, [/^#{1,4}\s/m, /^\s*[-*]\s/m, /^\s*\d+[.)]\s/m]));
  const actionability = Math.min(3, countMatches(lower, [/\b(step|passo|implement|create|crea|use|usa|run|esegui)\b/, /\b(should|must|deve|bisogna|occorre)\b/, /\b(\d+\s*(day|giorni|hour|ore|€|%|ms))\b/]));
  const riskAwareness = Math.min(2, countMatches(lower, [/risk|rischi|limitation|limite|uncertain|incertezz/, /assumption|assunzion|trade-off|controindicaz/]));
  const verifiability = Math.min(2, countMatches(lower, [/test|verifica|validate|valida|build|typecheck|benchmark/, /acceptance criteria|criteri di accettazione|expected result|risultato atteso/]));
  const evidence = Math.min(2, countMatches(lower, [/https?:\/\//, /source|fonte|citation|citazione|evidence|evidenza/]));
  const limitations: string[] = [];
  if (!riskAwareness) limitations.push("Non esplicita rischi o incertezze.");
  if (!verifiability) limitations.push("Non indica verifiche o criteri di test.");
  if (!evidence) limitations.push("Non presenta fonti o evidenze identificabili.");
  if (text.trim().length < 180) limitations.push("Proposta molto breve: potrebbe mancare dettaglio.");
  return {
    artifactId: artifact.id,
    agent: artifact.agent,
    phase: artifact.phase,
    score: structure + actionability + riskAwareness + verifiability + evidence,
    dimensions: { structure, actionability, riskAwareness, verifiability, evidence },
    limitations
  };
}

export function decideMeta(artifacts: ArtifactRecord[]): MetaDecision {
  const assessments = artifacts.map(assessArtifact).sort((a, b) => b.score - a.score);
  if (!assessments.length) {
    return {
      status: "no_valid_candidate",
      alternatives: [],
      assessments: [],
      policy: "Nessun candidato disponibile.",
      caveat: "Meta non inventa una soluzione quando nessun agente ha prodotto un artefatto."
    };
  }
  return {
    status: "recommended",
    recommendedArtifactId: assessments[0].artifactId,
    alternatives: assessments.slice(1).map(item => item.artifactId),
    assessments,
    policy: "Ordinamento deterministico per segnali osservabili di struttura, operatività, consapevolezza dei rischi, verificabilità ed evidenze. Nessuna votazione per maggioranza o preferenza di provider.",
    caveat: "Il punteggio è un filtro euristico, non una verifica della verità o della correttezza. Le proposte originali, le revisioni e i dissensi restano consultabili."
  };
}
