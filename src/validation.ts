import { createHash } from "node:crypto";
import type { ArtifactRecord } from "./meta-decision.js";

export interface ValidationCheck {
  id: string;
  passed: boolean;
  detail: string;
}
export interface ArtifactValidationResult {
  artifactId: string;
  agent: string;
  phase: ArtifactRecord["phase"] | "invalid";
  passed: boolean;
  checks: ValidationCheck[];
}
export interface ArtifactSetValidation {
  passed: boolean;
  total: number;
  valid: number;
  invalid: number;
  results: ArtifactValidationResult[];
}

function digest(content: string): string {
  return createHash("sha256").update(content, "utf8").digest("hex");
}
function expectedArtifactId(agent: string, phase: string, parentId: string | undefined, sha256: string): string {
  return createHash("sha256")
    .update([agent, phase, parentId ?? "root", sha256].join(":"))
    .digest("hex").slice(0, 24);
}
function isValidGenerationParent(
  parent: ArtifactRecord | undefined,
  parentCount: number
): boolean {
  if (!parent || parentCount !== 1) return false;
  if (typeof parent.id !== "string" || typeof parent.agent !== "string" || !parent.agent.trim()) return false;
  if (parent.phase !== "generation" || parent.parentId !== undefined) return false;
  if (typeof parent.content !== "string" || !parent.content.trim() || typeof parent.sha256 !== "string") return false;
  return digest(parent.content) === parent.sha256
    && expectedArtifactId(parent.agent, "generation", undefined, parent.sha256) === parent.id;
}

/** Deterministic integrity and lineage checks; does not establish factual truth. */
export function validateArtifactSet(artifacts: ArtifactRecord[]): ArtifactSetValidation {
  const counts = new Map<string, number>();
  const byId = new Map<string, ArtifactRecord[]>();
  for (const artifact of artifacts) {
    if (!artifact || typeof artifact !== "object" || typeof artifact.id !== "string") continue;
    counts.set(artifact.id, (counts.get(artifact.id) ?? 0) + 1);
    const matches = byId.get(artifact.id) ?? [];
    matches.push(artifact);
    byId.set(artifact.id, matches);
  }

  const results = artifacts.map(rawArtifact => {
    const artifact = rawArtifact as ArtifactRecord | null;
    const isObject = Boolean(artifact && typeof artifact === "object" && !Array.isArray(artifact));
    const id = isObject && typeof artifact!.id === "string" ? artifact!.id : "";
    const agent = isObject && typeof artifact!.agent === "string" ? artifact!.agent : "";
    const phase: ArtifactValidationResult["phase"] = isObject && (artifact!.phase === "generation" || artifact!.phase === "improvement")
      ? artifact!.phase : "invalid";
    const content = isObject && typeof artifact!.content === "string" ? artifact!.content : undefined;
    const sha256 = isObject && typeof artifact!.sha256 === "string" ? artifact!.sha256 : "";
    const parentIdValid = isObject && (artifact!.parentId === undefined || typeof artifact!.parentId === "string");
    const parentId = parentIdValid && typeof artifact!.parentId === "string" ? artifact!.parentId : undefined;
    const shapeValid = isObject && id.trim().length > 0 && agent.trim().length > 0
      && phase !== "invalid" && content !== undefined && sha256.length === 64 && parentIdValid;
    const contentHash = content === undefined ? "" : digest(content);
    const expectedId = phase === "invalid" || !agent || !sha256 || !parentIdValid
      ? "" : expectedArtifactId(agent, phase, parentId, sha256);
    const parentCandidates = parentId ? byId.get(parentId) ?? [] : [];
    const parentValid = isValidGenerationParent(parentCandidates[0], parentCandidates.length);

    const checks: ValidationCheck[] = [
      {
        id: "valid_shape",
        passed: shapeValid,
        detail: shapeValid ? "Campi obbligatori e tipi coerenti." : "Campi obbligatori mancanti o con tipo/formato non valido."
      },
      {
        id: "content_hash",
        passed: content !== undefined && contentHash === sha256,
        detail: content !== undefined && contentHash === sha256 ? "SHA-256 del contenuto coerente." : "Il contenuto non corrisponde allo SHA-256 registrato."
      },
      {
        id: "artifact_identity",
        passed: Boolean(id && expectedId && expectedId === id),
        detail: id && expectedId && expectedId === id ? "Identità deterministica coerente." : "ID artefatto non coerente con provenienza e hash."
      },
      {
        id: "unique_identity",
        passed: Boolean(id && counts.get(id) === 1),
        detail: id && counts.get(id) === 1 ? "ID univoco nel set." : "ID mancante o duplicato nel set di artefatti."
      },
      {
        id: "parent_lineage",
        passed: phase === "generation"
          ? isObject && artifact!.parentId === undefined
          : phase === "improvement" && parentValid && parentCandidates[0].agent === agent,
        detail: phase === "generation"
          ? isObject && artifact!.parentId === undefined ? "Artefatto originale senza parent." : "Un artefatto originale non deve avere un parent."
          : phase === "improvement" && parentValid && parentCandidates[0].agent === agent
            ? "Miglioramento collegato a un originale integro e univoco dello stesso agente."
            : "Parent mancante, duplicato, alterato o non appartenente a un originale integro dello stesso agente."
      },
      {
        id: "non_empty_content",
        passed: content !== undefined && content.trim().length > 0,
        detail: content !== undefined && content.trim().length > 0 ? "Contenuto presente." : "Contenuto vuoto o non testuale."
      }
    ];
    return {
      artifactId: id,
      agent,
      phase,
      passed: checks.every(check => check.passed),
      checks
    };
  });

  const valid = results.filter(result => result.passed).length;
  return { passed: valid === artifacts.length, total: artifacts.length, valid, invalid: artifacts.length - valid, results };
}


/** Selects only artifacts whose matching positional validation result passed. */
export function selectValidArtifacts<T extends ArtifactRecord>(
  artifacts: T[],
  validation: ArtifactSetValidation
): T[] {
  return artifacts.filter((_artifact, index) => validation.results[index]?.passed === true);
}
