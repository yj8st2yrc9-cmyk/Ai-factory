import test from "node:test";
import assert from "node:assert/strict";
import { checkApiAuthorization } from "./auth.js";

test("API fails closed when no server token is configured", () => {
  assert.equal(checkApiAuthorization("Bearer anything", ""), "not_configured");
});

test("missing, malformed and incorrect bearer tokens are rejected", () => {
  assert.equal(checkApiAuthorization(undefined, "correct-token"), "unauthorized");
  assert.equal(checkApiAuthorization("correct-token", "correct-token"), "unauthorized");
  assert.equal(checkApiAuthorization("Bearer wrong-token", "correct-token"), "unauthorized");
});

test("the exact configured bearer token is accepted", () => {
  assert.equal(checkApiAuthorization("Bearer correct-token", "correct-token"), "authorized");
});
