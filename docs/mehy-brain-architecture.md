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
| Trading 212 | adapter | Non disponibile. Serve chiave e può inviare ordini. |
| Azioni / Alpaca | adapter | Non disponibile. Manca un nastro azionario senza chiave. |
| Bilanci, macro, social, chain | feed esterni | Interfacce iniettabili. Default `unavailable`. |

## Specialisti

Un solo elenco di 12 moduli, condiviso da floor, assessment e brain:

1. SCOUT — timestamp, spread, profondità.
2. FUNDAMENTAL — liquidità e volume del nastro; filing solo se il feed è pronto.
3. MACRO — feed macro; altrimenti si astiene. La volatilità del nastro non è macro.
4. SHILL — feed social; altrimenti si astiene. I print non dimostrano una campagna.
5. WHALE — print grandi rispetto alla mediana. Nessuna identità di wallet.
6. RUG — squilibrio del book; sui meme serve il feed chain.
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
| `mehy.radar.v1` | Payload Radar |

## Collegamenti interni

- Floor, assessment e Radar passano da `runMehyBrain()`.
- Belt non ripete una seconda autorità: `judgeLead()` chiama `evaluateRisk()`.
- `leadFactsFromTape()` lascia LP, developer, cluster e social a `null` se i feed mancano.
- I feed si iniettano in `runMehyBrain({ feeds })`. Senza iniezione restano gli stub `unavailable`.
- L'orchestratore Effectory, per una richiesta finanziaria, chiama `runMehyFinanceRequest()` sul nastro sintetico.
- Il cervello produce una decisione paper Meta. `recordPaperDecision()` la scrive solo sul ledger paper.

## Buchi rimasti, solo esterni

- Feed reali di bilanci, macro, social e chain: servono fonti esterne lecite.
- Trading 212 e Alpaca: servono chiavi; Trading 212 può inviare ordini. Restano spenti.
- Nessuna UI Radar in questo repository.
- Nessun ordine reale, nessuna chiave, nessun wallet.
