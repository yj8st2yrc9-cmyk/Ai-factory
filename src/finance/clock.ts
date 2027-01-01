import { isUtcTimestamp } from "./market-tape.js";

/** Decision timestamps sit 1 ms after the last usable event, so that event is strictly before the decision. */
export function decisionAfter(timestampUtc: string): string {
  if (!isUtcTimestamp(timestampUtc)) throw new Error("decision timestamp must be UTC");
  return new Date(Date.parse(timestampUtc) + 1).toISOString();
}

export function isStrictlyBefore(eventUtc: string, decisionUtc: string): boolean {
  return Date.parse(eventUtc) < Date.parse(decisionUtc);
}
