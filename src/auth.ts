import { timingSafeEqual } from "node:crypto";

export type ApiAuthorization = "authorized" | "unauthorized" | "not_configured";

/** Fail closed when no server token is configured; never accept an empty bearer token. */
export function checkApiAuthorization(header: string | undefined, expectedToken: string): ApiAuthorization {
  if (!expectedToken) return "not_configured";
  if (!header?.startsWith("Bearer ")) return "unauthorized";
  const supplied = Buffer.from(header.slice("Bearer ".length), "utf8");
  const expected = Buffer.from(expectedToken, "utf8");
  if (supplied.length !== expected.length) return "unauthorized";
  return timingSafeEqual(supplied, expected) ? "authorized" : "unauthorized";
}
