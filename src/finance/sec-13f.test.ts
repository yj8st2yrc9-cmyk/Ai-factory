import test from "node:test";
import assert from "node:assert/strict";
import { runMehyBrain } from "./brain.js";
import { decisionAfter } from "./clock.js";
import {
  diffHoldings,
  parseInformationTable,
  readInstitutionalSignal,
  type Filing13F
} from "./sec-13f.js";
import { buildSyntheticTape } from "./synthetic-tape.js";

const xml = (rows: Array<{ cusip: string; issuer: string; shares: number; value: number }>) =>
  `<informationTable>${rows.map(row => `<infoTable><nameOfIssuer>${row.issuer}</nameOfIssuer><cusip>${row.cusip}</cusip><value>${row.value}</value><shrsOrPrnAmt><sshPrnamt>${row.shares}</sshPrnamt></shrsOrPrnAmt></infoTable>`).join("")}</informationTable>`;

test("13F quarter-over-quarter diff marks new, added, trimmed and exited positions", () => {
  const previous = parseInformationTable(xml([
    { cusip: "AAA", issuer: "Alpha", shares: 10, value: 100 },
    { cusip: "AAA", issuer: "Alpha", shares: 5, value: 50 },
    { cusip: "BBB", issuer: "Beta", shares: 20, value: 200 },
    { cusip: "CCC", issuer: "Gamma", shares: 8, value: 80 }
  ]));
  const current = parseInformationTable(xml([
    { cusip: "AAA", issuer: "Alpha", shares: 20, value: 200 },
    { cusip: "BBB", issuer: "Beta", shares: 10, value: 100 },
    { cusip: "DDD", issuer: "Delta", shares: 4, value: 40 }
  ]));
  assert.equal(previous.find(item => item.cusip === "AAA")?.shares, 15);
  const diff = diffHoldings(previous, current);
  assert.equal(diff.find(item => item.cusip === "AAA")?.change, "added");
  assert.equal(diff.find(item => item.cusip === "BBB")?.change, "trimmed");
  assert.equal(diff.find(item => item.cusip === "CCC")?.change, "exited");
  assert.equal(diff.find(item => item.cusip === "DDD")?.change, "new");
  assert.equal(diff.find(item => item.cusip === "AAA")?.weight, "0.588235");
});

test("13F signal is labeled lagging and missing filings have no effect", () => {
  const filing = (filer: string, cik: string, shares: number, filedAt: string): Filing13F => ({
    filer,
    cik,
    reportDate: "2026-09-30",
    filedAt,
    holdings: [{ cusip: "037833100", issuer: "APPLE INC", shares, valueUsd: shares * 10 }]
  });
  const ready = readInstitutionalSignal({
    instrumentId: "AAPL",
    cusip: "037833100",
    asOfUtc: "2026-12-01T00:00:00.000Z",
    current: [filing("Berkshire Hathaway", "1", 20, "2026-11-16"), filing("Baupost Group", "2", 12, "2026-11-13")],
    previous: [filing("Berkshire Hathaway", "1", 10, "2026-08-14"), filing("Baupost Group", "2", 8, "2026-08-13")]
  });
  assert.equal(ready.status, "ready");
  assert.equal(ready.confidence, "raises");
  assert.match(ready.lagLabel, /45 giorni/);
  const missing = readInstitutionalSignal({
    instrumentId: "AAPL",
    cusip: "037833100",
    asOfUtc: "2026-12-01T00:00:00.000Z",
    current: [],
    previous: []
  });
  assert.equal(missing.status, "non disponibile");
  assert.equal(missing.confidence, "non disponibile");

  const tape = buildSyntheticTape();
  const asOfUtc = decisionAfter(tape.events[40].timestampUtc);
  const plain = runMehyBrain({ tape, asOfUtc });
  const advised = runMehyBrain({ tape, asOfUtc, institutional: ready });
  const absent = runMehyBrain({ tape, asOfUtc, institutional: missing });
  assert.equal(advised.action, plain.action);
  assert.equal(advised.riskVeto, plain.riskVeto);
  assert.equal(absent.action, plain.action);
  assert.equal(absent.riskVeto, plain.riskVeto);
  assert.match(advised.opinions.find(item => item.specialist === "FUNDAMENTAL")?.statement ?? "", /45 giorni/);
});
