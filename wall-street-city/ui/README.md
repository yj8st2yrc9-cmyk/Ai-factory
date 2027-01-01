# MEHY — Wall Street Empire · console 3D (wall-street-city/ui)

Console finanziaria 3D isometrica, letta in sola lettura dal contratto `market-city.v1` (spec §5).
Non implementa agenti, permessi, broker, wallet o funzioni di esecuzione: è esclusivamente
l'interfaccia che visualizza uno snapshot già prodotto da un adattatore dati esterno.

Stack: **TypeScript + Vite + three.js vanilla**, stessa convenzione già usata in
`motion-workspaces/3d/` di questo repository (nessuna dipendenza React/R3F/drei aggiunta,
come richiesto dalla spec quando il frontend esistente non è React).

## Avvio locale

```bash
cd wall-street-city/ui
npm install
npm run dev      # http://127.0.0.1:5173, demo scenario "positivo" di default
npm test         # esegue i test del contratto dati (nessuna dipendenza da three.js)
npm run build    # typecheck + build di produzione in dist/
```

Non serve alcuna chiave API, credenziale o accesso di rete per usare la demo: i dati sono
generati da una fixture locale deterministica (`src/contract/fixture.ts`).

### Passare a dati reali

`src/main.ts` istanzia `MarketCityAdapter` in modalità `"demo"`. Per collegarlo a uno snapshot
reale pubblicato dall'adattatore dati di Grok, basta cambiare l'istanza in:

```ts
new MarketCityAdapter({ mode: "live", liveUrl: "https://.../market-city-snapshot.json" })
```

L'adapter valida ogni risposta contro lo schema `market-city.v1` (`src/contract/validate.ts`)
prima di passarla alla scena: uno snapshot malformato, una rete assente o una sessione scaduta
producono uno stato esplicito (`invalid` / `offline` / `session_closed`), mai un valore inventato.
**Questo file non modifica né dipende da come Grok produce i dati** — consuma solo l'URL che gli
viene indicato.

## Struttura

```
src/
  contract/   schema.ts, validate.ts, fixture.ts, adapter.ts   — market-city.v1, lato UI
  state/      store.ts                                          — stato UI (sezione attiva, selezione, pausa, ecc.)
  scene/      city-scene.ts, mehy-tower.ts, sector-district.ts,
              cashflow.ts, trading-floor.ts, camera-controller.ts, label-sprite.ts
  ui/         console.ts, panels.ts, accessible-values.ts, fallback-2d.ts
  theme.ts    palette MEHY condivisa tra 3D (hex) e CSS
tests/
  contract.test.ts   — unico file eseguito realmente in questa consegna (vedi "Stato")
```

## Dipendenze e licenze

| Pacchetto | Versione | Licenza | Uso |
|---|---|---|---|
| three | 0.188.0 | MIT | motore 3D (già usato altrove nel repo, stessa versione) |
| vite | 6.1.0 | MIT | dev server / build |
| typescript | 5.7.3 | Apache-2.0 | typecheck |
| tsx | 4.19.3 | MIT | esecuzione test senza build step |

Nessuna dipendenza da React, R3F, drei, motion o lucide: il frontend esistente del repository
è vanilla TypeScript, quindi — come richiesto dalla spec — non è stata introdotta una
migrazione a React solo per usare quelle librerie. Icone e transizioni sono CSS/SVG inline.

## Scenari demo (spec §8: positiva / negativa / mercato chiuso)

Selezionabili dal pannello **Impostazioni → Scenario demo** a runtime, oppure direttamente:

```ts
import { buildDemoSnapshot } from "./src/contract/fixture";
buildDemoSnapshot("positive", tick); // equity in crescita, RISK "ready"
buildDemoSnapshot("negative", tick); // equity in calo, RISK "blocked" → veto visibile in Sala Rischio
buildDemoSnapshot("closed", tick);   // marketStatus "closed", nessun nuovo flow
```

Ogni combinazione (variante, tick) è deterministica: stesso input, stesso output byte-per-byte
(verificato in `tests/contract.test.ts`).

## Stato di questa consegna — onestà prima di tutto

Questo pacchetto è stato scritto e consegnato **senza accesso al repository GitHub reale**
(il connettore GitHub di questa sessione non ha mai ottenuto i permessi sul repository privato,
nonostante più tentativi): il contenuto del repo è stato fornito come ZIP dall'utente, e questo
pacchetto viene restituito come ZIP da inserire manualmente — vedi istruzioni nel README alla
radice dello ZIP consegnato.

**Verificato realmente in questa sessione:**
- `npm test` → 7/7 test passati (schema, validazione, fixture deterministica, formattazione
  valuta). Eseguito con `tsx`, zero dipendenza da three.js.
- `tsc --noEmit` sui moduli applicativi, con uno stub `three` provvisorio tipizzato `any` (non
  incluso nella consegna): nessun errore. Questo verifica la correttezza di tipi, null-safety e
  firme di funzione dell'intero codice **tranne** l'uso corretto delle API reali di three.js,
  che lo stub non può controllare.

**NON verificato — richiede `npm install` con rete attiva, non disponibile in questo sandbox:**
- Build Vite reale (`npm run build`), bundle, dimensione del bundle.
- Esecuzione a runtime della scena 3D in un browser reale.
- Frame rate su iPad reale o in qualunque browser (nessun target di 30 FPS dichiarato: non
  misurato).
- Screenshot della città in landscape/portrait (non prodotti: nessun browser headless con
  three.js disponibile in questo ambiente).
- Pinch-to-zoom e rotazione reali (il codice usa `OrbitControls` di three, che supporta pinch
  touch nativamente, ma il comportamento non è stato provato su un dispositivo).

**Semplificazioni esplicite rispetto alla spec, dichiarate come tali:**
- "Pausa animazioni" ferma le particelle di cashflow e i pulsanti di stato pulsanti della
  Trading Floor; non ferma l'interpolazione di smorzamento dell'altezza degli edifici verso il
  valore reale più recente (quella non è "animazione di show", è il modo in cui il dato stesso
  viene rappresentato).
- `marketStatus` è trattato come stringa libera con normalizzazione a `"unknown"` per valori non
  riconosciuti: la spec non ne elenca i valori ammessi.
- Il pannello titolo non mostra un grafico/motivazione analitica reali: lo snapshot
  `market-city.v1` definito in spec non include questi campi: quando l'adattatore dati li esporrà,
  vanno aggiunti qui (`src/ui/panels.ts`, `renderBuildingPanel`).
- Capacità massima di 96 edifici e 48 particelle di cashflow contemporanee (costanti in
  `sector-district.ts` / `cashflow.ts`): oltre questo limite i dati non vengono scartati dal
  resto della console (restano nelle tabelle/Journal), solo non istanziati come mesh 3D
  aggiuntiva; `getTruncatedCount()` espone quanti sono stati tagliati, da mostrare in UI se serve.

Nessun numero di performance, nessuno screenshot e nessun "funziona" sono stati dichiarati senza
averli verificati qui.
