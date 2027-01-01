# Architettura del cervello Mehy

Questo documento descrive come il cervello finanziario Mehy funziona in questo repository. Non autorizza trading reale, broker, wallet o chiavi.

## Scopo

Mehy è il piano di ricerca Wall Street dentro Effectory. Legge dati di mercato, fa parlare gli specialisti, fa decidere CHIEF, fa controllare RISK, scrive il JOURNAL e mostra il risultato sul Radar. L'unica modalità ammessa è paper/simulazione. Meta Brain di Effectory resta l'autorità di portafoglio; nessuno specialista invia ordini live.

## Flusso

```
input di mercato
  -> specialisti di contesto (SCOUT, FUNDAMENTAL, MACRO, SHILL, WHALE, RUG)
  -> CHIEF (proposta di decisione)
  -> SIGNAL / SNIPER / EXIT (direzione, timing paper, uscita paper)
  -> RISK (veto e size)
  -> JOURNAL
  -> Radar
```

`runMehyBrain()` è l'unica pipeline. Floor, assessment, replay e Radar la chiamano.

Regole fisse:

- Ogni prezzo ha strumento, venue, timestamp e provenienza.
- Dato mancante o stantio blocca la decisione. Non si inventa una quota.
- CHIEF non può scavalcare RISK.
- SNIPER non crea un ordine. Dice se il book paper è pronto.
- EXIT non chiude una posizione reale. Propone un'uscita paper.
- JOURNAL conserva proposta, dissenso, veto e motivo in `mehy.journal.v1`.
- Radar legge il payload. Non esegue.
- Il ledger paper può registrare solo `mehy.paper.decision.v1`. Il percorso live resta impossibile.

## Input

| Input | Contratto | Stato |
|---|---|---|
| Nastro trade + quote con profondità | `mehy.tape.v1` | Implementato. |
| Finestra multi-strumento | `mehy.tape.window.v1` | Implementato. |
| Ticker pubblico Kraken | osservazione parziale | Implementato. Senza timestamp evento e profondità eseguibile. |
| Trade e book pubblici Kraken | `mehy.tape.v1` | Implementato. In modalità live il Radar e `runMehyBrain()` usano trade e profondità pubblici per BTC, ETH, SOL, DOGE, PEPE, BONK e WIF. |
| Trading 212 | adapter | Non disponibile. Serve chiave e può inviare ordini. |
| Azioni / Alpaca | adapter | Non disponibile. Manca un nastro azionario senza chiave. |
| Bilanci, macro, social, chain | feed esterni | Adapter pubblici senza chiave. Default dei test: stub o fixture offline. `--live-feeds` carica le fonti vere. |

## Specialisti

Un solo elenco di 12 moduli, condiviso da floor, assessment e brain:

1. SCOUT — timestamp, spread, profondità.
2. FUNDAMENTAL — liquidità e volume del nastro; per un ticker USA legge SEC EDGAR companyfacts (ricavi, utili, form, data).
3. MACRO — Treasury T-bill, tasso BCE, cambio USD/EUR, CPI BLS. Se manca o è stantio, si astiene.
4. SHILL — GDELT DOC 2.0 quando la fonte risponde; altrimenti si astiene. I print non dimostrano una campagna.
5. WHALE — print grandi rispetto alla mediana. Nessuna identità di wallet.
6. RUG — squilibrio del book; DefiLlama dà prezzo/provenance. LP lock, quota developer e cluster restano sconosciuti se nessuna fonte pubblica li dà.
7. CHIEF — propone dopo i moduli di contesto. Non scavalca RISK.
8. SIGNAL — `signal.momentum.v4` e squilibrio buy/sell.
9. SNIPER — timing paper. Nessun ordine.
10. EXIT — uscita paper se la tesi si rompe.
11. RISK — unica autorità di veto e size, contratto `mehy.risk.v1`.
12. JOURNAL — registro unico `mehy.journal.v1`.

## Contratti

| Contratto | Uso |
|---|---|
| `mehy.tape.v1` | Nastro di uno strumento |
| `mehy.tape.window.v1` | Finestra multi-strumento |
| `mehy.brain.v1` | Pipeline unica |
| `mehy.assessment.v1` | Vista assessment della pipeline |
| `mehy.risk.v1` | Veto e size |
| `mehy.journal.v1` | Registro condiviso |
| `mehy.paper.decision.v1` | Decisione Meta solo paper |
| `mehy.replay.v1` | Replay paper |
| `mehy.floor.v1` | Piano di ricerca, nessun ordine live |
| `mehy.belt.v1` | Vista lead che chiama RISK |
| `mehy.radar.v1` | Payload Radar, mostrato anche da `GET /radar` |

## Collegamenti interni

- Floor, assessment e Radar passano da `runMehyBrain()`.
- Belt non ripete una seconda autorità: `judgeLead()` chiama `evaluateRisk()`.
- `leadFactsFromTape()` lascia LP, developer, cluster e social a `null` se i feed mancano.
- I feed si iniettano in `runMehyBrain({ feeds })`. Senza iniezione restano gli stub `unavailable`.
- L'orchestratore Effectory, per una richiesta finanziaria, chiama `runMehyFinanceRequest()` sul nastro sintetico.
- Il cervello produce una decisione paper Meta. `recordPaperDecision()` la scrive solo sul ledger paper.

## Radar live

`GET /radar`, `GET /radar/data` e `GET /api/finance/radar` passano dallo stesso `readRadarTab()` e quindi da `runMehyBrain()`. In modalità live il nastro arriva da `recordKrakenPublicTape()` sugli endpoint pubblici Depth e Trades. Il ticker resta un'osservazione parziale e non alimenta le decisioni del Radar.

## Fonti pubbliche collegate

- SEC EDGAR companyfacts e company tickers: funzionano con User-Agent descrittivo, senza chiave.
- US Treasury Fiscal Data, ECB Data Portal, BLS public API v1: funzionano senza chiave.
- DefiLlama coins: funziona senza chiave. Non fornisce LP lock né holder cluster.
- GDELT DOC 2.0: adapter pronto, ma da questo ambiente la connessione fallisce. SHILL resta in astensione live finché la fonte non risponde.

Ogni valore porta fonte, URL, timestamp osservato e timestamp di lettura. Un valore stantio viene scartato.

## Buchi rimasti, solo esterni

- LP lock, quota developer e concentrazione holder: nessuna fonte pubblica senza chiave è stata trovata. Restano `null`.
- GDELT non è raggiungibile da questo ambiente.
- Trading 212 e Alpaca: servono chiavi; Trading 212 può inviare ordini. Restano spenti.
- La UI Radar è `GET /radar` dopo `npm run dev`. Resta in sola lettura e in simulazione.
- Senza `MEHY_LIVE_FEEDS` le schede strumento usano nastri sintetici paper.
- Con `MEHY_LIVE_FEEDS=true` il Radar e `runMehyBrain()` leggono trade e book pubblici Kraken per ogni strumento supportato. La schermata mostra fonte e timestamp del dato in italiano.
- Se il nastro live manca, è stantio o la fonte non risponde, prezzo, book e metriche di mercato restano `non disponibile`. Non si sostituisce un nastro sintetico.
- Le chiamate pubbliche Kraken sono in cache breve e rispettano il distanziamento già usato dagli adapter. Nessuna chiave API.
- Nessun ordine reale, nessuna chiave, nessun wallet.
