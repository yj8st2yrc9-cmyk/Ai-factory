import test from "node:test";
import assert from "node:assert/strict";
import { createKrakenFetchState, fetchKrakenPublicJson } from "./kraken-fetch.js";
import { recordKrakenPublicWindow } from "./kraken-tape.js";

test("retries a rate-limited public Kraken call and never sends a key", async () => {
  let calls = 0;
  const urls: string[] = [];
  const payload = await fetchKrakenPublicJson<{ error: string[]; result: { ok: boolean } }>(
    "https://api.kraken.com/0/public/Time",
    createKrakenFetchState(),
    {
      minGapMs: 0,
      retries: 2,
      sleep: async () => undefined,
      fetchImpl: async input => {
        calls += 1;
        urls.push(String(input));
        if (calls === 1) {
          return new Response(JSON.stringify({ error: ["EAPI:Rate limit exceeded"] }), { status: 200 });
        }
        return new Response(JSON.stringify({ error: [], result: { ok: true } }), { status: 200 });
      }
    }
  );
  assert.equal(payload.result.ok, true);
  assert.equal(calls, 2);
  assert.equal(urls.every(url => url.startsWith("https://api.kraken.com/0/public/")), true);
});

test("refuses a non-public Kraken URL", async () => {
  await assert.rejects(
    () => fetchKrakenPublicJson("https://api.kraken.com/0/private/AddOrder", createKrakenFetchState(), {
      fetchImpl: async () => new Response("{}", { status: 200 })
    }),
    /public Kraken/
  );
});

test("window recorder records a gap instead of inventing a book", async () => {
  const recording = await recordKrakenPublicWindow({
    instrumentIds: ["BTC-USD"],
    maxSnapshots: 1,
    durationMs: 1,
    snapshotIntervalMs: 0,
    minGapMs: 0,
    retries: 0,
    sleep: async () => undefined,
    now: () => "2026-12-31T18:10:00.000Z",
    fetchImpl: async input => {
      const url = String(input);
      if (url.includes("/Depth")) {
        return new Response(JSON.stringify({ error: ["EGeneral:Temporary failure"], result: {} }), { status: 200 });
      }
      return new Response(JSON.stringify({
        error: [],
        result: {
          last: "1",
          XXBTZUSD: [["49000.0", "0.01", 1798740600.0, "b", "l", "", 1]]
        }
      }), { status: 200 });
    }
  });
  assert.equal(recording.execution, "none");
  assert.equal(recording.instruments[0]?.tape, null);
  assert.equal(recording.instruments[0]?.gaps.some(gap => gap.kind === "depth"), true);
});
