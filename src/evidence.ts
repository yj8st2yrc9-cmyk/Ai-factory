// TypeScript, file: src/evidence.ts, runtime: Node.js 22+, target: Effectory Meta Brain
import { createHash } from "node:crypto";
import { isIP } from "node:net";

export type EvidenceStatus = "unverified" | "supports_claim" | "contradicts_claim" | "inconclusive" | "unavailable";

export interface EvidenceReference {
  id: string;
  url: string;
  host: string;
  occurrences: number;
  status: EvidenceStatus;
  matchedClaim?: string;
  evidenceSummary?: string;
  checkedAt?: string;
  verifier?: string;
  reason: string;
}

export interface EvidenceVerification {
  referenceId: string;
  sourceUrl: string;
  status: Exclude<EvidenceStatus, "unverified">;
  matchedClaim?: string;
  evidenceSummary?: string;
  checkedAt: string;
}

export interface EvidenceVerifier {
  id: string;
  verify(reference: Readonly<EvidenceReference>, signal?: AbortSignal): Promise<EvidenceVerification>;
}

const MAX_REFERENCES = 20;
const MAX_URL_LENGTH = 2_048;
const MAX_TEXT_LENGTH = 100_000;

function isPublicWebUrl(raw: string): URL | undefined {
  if (!raw || raw.length > MAX_URL_LENGTH) return undefined;
  try {
    const url = new URL(raw);
    if (url.protocol !== "https:" && url.protocol !== "http:") return undefined;
    if (url.username || url.password) return undefined;
    const host = url.hostname.toLowerCase().replace(/\.$/, "");
    if (!host || host === "localhost" || host.endsWith(".localhost")
      || host.endsWith(".local") || host.endsWith(".internal")
      || host.endsWith(".lan") || host.endsWith(".home")
      || host.endsWith(".test") || host.endsWith(".invalid")) return undefined;
    // Reject IP literals entirely. A future network adapter must additionally resolve DNS,
    // reject private/loopback/link-local answers, and re-check every redirect to prevent SSRF.
    const ipHost = host.replace(/^\\[|\\]$/g, "");
    if (isIP(ipHost)) return undefined;
    url.hash = "";
    return url;
  } catch {
    return undefined;
  }
}

function trimUrlCandidate(value: string): string {
  return value.replace(/[.,;:!?]+$/g, "").replace(/[)\]}]+$/g, "");
}

/** Extract and normalize references without making network requests. */
export function extractEvidenceReferences(content: string): EvidenceReference[] {
  const bounded = content.slice(0, MAX_TEXT_LENGTH);
  const candidates: string[] = [];
  const markdown = /\]\(\s*(https?:\/\/[^)\s]+)\s*\)/gi;
  const bare = /https?:\/\/[^\s<>"']+/gi;
  for (const match of bounded.matchAll(markdown)) candidates.push(trimUrlCandidate(match[1]));
  for (const match of bounded.matchAll(bare)) candidates.push(trimUrlCandidate(match[0]));

  const references = new Map<string, EvidenceReference>();
  for (const candidate of candidates) {
    const parsed = isPublicWebUrl(candidate);
    if (!parsed) continue;
    const normalized = parsed.toString();
    const existing = references.get(normalized);
    if (existing) {
      existing.occurrences++;
      continue;
    }
    const id = createHash("sha256").update(normalized).digest("hex").slice(0, 20);
    references.set(normalized, {
      id,
      url: normalized,
      host: parsed.hostname.toLowerCase(),
      occurrences: 1,
      status: "unverified",
      reason: "Riferimento estratto e normalizzato; nessuna richiesta di rete o verifica della fonte è stata eseguita."
    });
    if (references.size >= MAX_REFERENCES) break;
  }
  return [...references.values()];
}

function validVerifierResult(reference: EvidenceReference, result: EvidenceVerification): boolean {
  if (result.referenceId !== reference.id) return false;
  if (!["supports_claim", "contradicts_claim", "inconclusive", "unavailable"].includes(result.status)) return false;
  if (!Number.isFinite(Date.parse(result.checkedAt))) return false;
  const source = isPublicWebUrl(result.sourceUrl);
  if (!source || source.hostname.toLowerCase() !== reference.host) return false;
  if ((result.status === "supports_claim" || result.status === "contradicts_claim")
    && (!result.matchedClaim?.trim() || !result.evidenceSummary?.trim())) return false;
  return true;
}

/**
 * Calls only an explicitly supplied verifier. A malformed, mismatched or failed
 * response is downgraded to unverified; no adapter is ever assumed to exist.
 */
export async function verifyEvidenceReferences(
  content: string,
  verifier?: EvidenceVerifier,
  signal?: AbortSignal
): Promise<EvidenceReference[]> {
  const references = extractEvidenceReferences(content);
  if (!verifier) return references;
  return Promise.all(references.map(async reference => {
    try {
      const result = await verifier.verify(Object.freeze({ ...reference }), signal);
      if (!validVerifierResult(reference, result)) {
        return { ...reference, reason: "Risposta del verificatore non valida o non associata in modo sicuro al riferimento; resta non verificato." };
      }
      return {
        ...reference,
        status: result.status,
        matchedClaim: result.matchedClaim?.slice(0, 1_000),
        evidenceSummary: result.evidenceSummary?.slice(0, 1_500),
        checkedAt: result.checkedAt,
        verifier: verifier.id,
        reason: "Valutazione restituita dal verificatore " + verifier.id + "; controllare claim, estratto e data."
      };
    } catch {
      return { ...reference, reason: "Verifica fallita o non disponibile; il riferimento resta non verificato." };
    }
  }));
}
