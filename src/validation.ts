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
  phase: ArtifactRecord["phase"];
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

/** Deterministic integrity and lineage checks; does not establish factual truth. */
export function validateArtifactSet(artifacts: ArtifactRecord[]): ArtifactSetValidation {
  const counts = new Map<string, number>();
  for (const artifact of artifacts) counts.set(artifact.id, (counts.get(artifact.id) ?? 0) + 1);
  const byId = new Map(artifacts.map(artifact => [artifact.id, artifact]));

  const results = artifacts.map(artifact => {
    const contentHash = createHash("sha256").update(artifact.content, "utf8").digest("hex");
    const expectedId = createHash("sha256")
      .update([artifact.agent, artifact.phase, artifact.parentId ?? "root", artifact.sha256].join(":"))
      .digest("hex").slice(0, 24);
    const parent = artifact.parentId ? byId.get(artifact.parentId) : undefined;
    const checks: ValidationCheck[] = [
      {
        id: "content_hash",
        passed: contentHash === artifact.sha256,
        detail: contentHash === artifact.sha256 ? "SHA-256 del contenuto coerente." : "Il contenuto non corrisponde allo SHA-256 registrato."
      },
      {
        id: "artifact_identity",
        passed: expectedId === artifact.id,
        detail: expectedId === artifact.id ? "Identità deterministica coerente." : "ID artefatto non coerente con provenienza e hash."
      },
      {
        id: "unique_identity",
        passed: counts.get(artifact.id) === 1,
        detail: counts.get(artifact.id) === 1 ? "ID univoco nel set." : "ID duplicato nel set di artefatti."
      },
      {
        id: "parent_lineage",
        passed: artifact.phase === "generation"
          ? artifact.parentId === undefined
          : Boolean(parent && parent.agent === artifact.agent && parent.phase === "generation"),
        detail: artifact.phase === "generation"
          ? artifact.parentId === undefined ? "Artefatto originale senza parent." : "Un artefatto originale non deve avere un parent."
          : parent && parent.agent === artifact.agent && parent.phase === "generation"
            ? "Miglioramento collegato alla proposta originale dello stesso agente."
            : "Parent mancante o non appartenente alla proposta originale dello stesso agente."
      },
      {
        id: "non_empty_content",
        passed: typeof artifact.content === "string" && artifact.content.trim().length > 0,
        detail: artifact.content.trim().length ? "Contenuto presente." : "Contenuto vuoto."
      }
    ];
    return {
      artifactId: artifact.id,
      agent: artifact.agent,
      phase: artifact.phase,
      passed: checks.every(check => check.passed),
      checks
    };
  });

  const valid = results.filter(result => result.passed).length;
  return { passed: valid === artifacts.length, total: artifacts.length, valid, invalid: artifacts.length - valid, results };
}
