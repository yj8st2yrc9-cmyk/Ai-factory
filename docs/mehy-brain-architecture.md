# Architettura del cervello Mehy

Questo documento descrive come il cervello finanziario Mehy è pensato per funzionare, cosa fa oggi ogni pezzo in questo repository, e quali buchi restano. Non autorizza trading reale, broker, wallet o chiavi.

## Scopo

Mehy è il piano di ricerca Wall Street dentro Effectory. Legge dati di mercato, fa parlare gli specialisti, fa decidere CHIEF, fa controllare RISK, scrive il JOURNAL e mostra il risultato sul Radar. L'unica modalità ammessa è paper/simulazione. Meta Brain di Effectory resta l'autorità di portafoglio; nessuno specialista invia ordini.

## Flusso previsto, da capo a fondo

```
input di mercato
  -> specialisti di contesto (SCOUT, FUNDAMENTAL, MACRO, SHILL, WHALE, RUG)
  -> CHIEF (proposta di decisione)
  -> SIGNAL / SNIPER / EXIT (direzione, timing paper, uscita paper)
  -> RISK (veto e size)
  -> JOURNAL
  -> Radar
```

Regole fisse:

- Ogni prezzo ha strumento, venue, timestamp e provenienza.
- Dato mancante o stantio blocca la decisione. Non si inventa una quota.
- CHIEF non può scavalcare RISK.
- SNIPER non crea un ordine. Al massimo dice se il book paper è pronto.
- EXIT non chiude una posizione reale. Al massimo propone un'uscita paper.
- JOURNAL conserva proposta, dissenso, veto e motivo.
- Radar legge il payload. Non esegue.

## Input

| Input | Contratto | Stato oggi |
|---|---|---|
| Nastro trade + quote con profondità | `mehy.tape.v1` | Implementato. Loader JSON/CSV, nastro sintetico, registratore pubblico Kraken. |
| Finestra multi-strumento | `mehy.tape.window.v1` | Implementato nel codice. Nessuna nuova raccolta dati in questo passo. |
| Ticker pubblico Kraken | osservazione parziale | Implementato. Manca timestamp evento e profondità eseguibile. |
| Trading 212 | adapter | Non disponibile. Serve chiave e può inviare ordini. Nessuna chiave è letta. |
| Azioni / Alpaca | adapter | Non disponibile. Manca un nastro azionario senza chiave. |
| Bilanci, calendario macro, social, dati chain | feed esterni | Non collegati. |

Il nastro è l'input principale. Un ticker senza profondità resta un'osservazione parziale, non un mercato.

## Specialisti: ruolo previsto e stato attuale

### SCOUT
Ruolo: trovare se esiste un mercato osservabile, con tempo e profondità.
Oggi: nell'assessment legge timestamp, spread e profondità del nastro. Nel floor ripete solo se il nastro è stato dichiarato. Non confronta più venue.

### FUNDAMENTAL
Ruolo: qualità economica dello strumento.
Oggi: si astiene perché non c'è un feed di bilanci. Per lo spot crypto può comunque misurare liquidità e volume dal nastro. Manca l'interfaccia del feed.

### MACRO
Ruolo: contesto di tassi, calendario e shock.
Oggi: si astiene. Non c'è un feed macro. La volatilità del nastro non è un dato macro e non va spacciata per tale.

### SHILL
Ruolo: campagne social e news coordinate.
Oggi: si astiene. Non c'è un corpus social. Non deve inferire una campagna dai print.

### WHALE
Ruolo: flusso anomalo e concentrazione.
Oggi: vede l'ultimo print e dichiara che la size non è un'identità di wallet. Non misura ancora i print grandi rispetto al flusso del nastro. Non deve inventare wallet.

### RUG
Ruolo: integrità dello strumento, soprattutto meme e pool.
Oggi: sui meme dichiara LP, quota developer e cluster sconosciuti. Sul tape liquido resta idle. Può già leggere squilibrio del book, spread e profondità. I dati chain restano un feed esterno.

### SIGNAL
Ruolo: direzione misurabile sul nastro.
Oggi: `signal.momentum.v4` calcola il momentum sugli ultimi trade con timestamp, senza vedere il futuro. Non usa ancora lo squilibrio buy/sell come conferma.

### SNIPER
Ruolo: timing paper. Il book è abbastanza stretto e profondo adesso?
Oggi: si astiene sempre. Non crea ordini, ma non contribuisce nemmeno al timing.

### EXIT
Ruolo: uscita paper se la tesi si rompe.
Oggi: descrive se una posizione paper è aperta. Il replay può chiudere sul momentum inverso. EXIT non è un modulo separato con una proposta propria.

### RISK
Ruolo: veto, size, liquidità, universo.
Oggi: veta nastro assente, timestamp, profondità, spread, quote stantia, meme, momentum incompleto, size sotto minimo. Riduce la size paper in base alla profondità. Resta l'autorità sul no.

### CHIEF
Ruolo: sintetizzare gli specialisti in una proposta.
Oggi: dichiara solo che RISK non si scavalca. Non legge i voti degli altri moduli.

### JOURNAL
Ruolo: memoria della decisione.
Oggi: l'assessment scrive un `journalId` e una frase. Il replay scrive fill paper, cash e slippage. Non esiste un giornale unico del cervello.

## Contratti

| Contratto | Uso |
|---|---|
| `mehy.tape.v1` | Nastro di un strumento |
| `mehy.tape.window.v1` | Finestra multi-strumento |
| `mehy.assessment.v1` | Assessment di un nastro |
| `mehy.replay.v1` | Replay paper di un nastro |
| `mehy.replay.window.v1` | Replay paper di una finestra |
| `mehy.floor.v1` | Piano di ricerca, sempre senza ordine |
| `mehy.belt.v1` | Controlli chiusi su un lead |
| `mehy.radar.v1` | Payload del Radar |
| `mehy.brain.v1` | Implementato. `runMehyBrain()` è la pipeline unica. L'assessment e il Radar la chiamano. |

## Radar

`readRadarTab()` / `GET /api/finance/radar` / `npm run finance:radar` restituiscono snapshot del nastro, assessment, belt e metriche di replay. L'API di default usa il nastro sintetico. Non c'è una UI con scheda Radar in questo repository: il payload è ciò che quella scheda dovrà leggere.

Il floor `runMehyFloor()` e l'assessment `assessTape()` non sono lo stesso pipeline. Il floor resta sempre in veto. L'assessment può proporre un candidato paper. Il Radar chiama l'assessment, non il floor.

## Orchestrazione Effectory

Meta Brain, brain-system, orchestrator e meta-decision coordinano i provider di linguaggio. Non chiamano gli specialisti Mehy. Il Business Brain ha un market-analyst generico, non SCOUT/SIGNAL/RISK. I rami `feature/neural-core-v1` non contengono codice Mehy. Il paper ledger accetta solo ordini con autorità `meta`, e il floor non può produrre quell'ordine.

## Elenco dei buchi

### Stub o astensioni dove il nastro basterebbe
- WHALE non misura i print grandi sul nastro.
- RUG non misura squilibrio, spread e profondità del book.
- FUNDAMENTAL non misura liquidità e volume del nastro.
- SNIPER non valuta il timing paper.
- EXIT non emette una proposta di uscita.
- SIGNAL non conferma il momentum con lo squilibrio dei trade.
- CHIEF non sintetizza i voti.

### Feed esterni davvero mancanti
- Bilanci e filing: serve `FundamentalFeed`.
- Calendario macro e tassi: serve `MacroFeed`.
- Social e news: serve `SocialFeed`.
- LP lock, developer share, holder cluster: serve `ChainIntegrityFeed`.
- Trading 212 e Alpaca restano non disponibili senza chiave e senza permesso.

### Incoerenze
- Due elenchi di specialisti: il floor ne ha 10, l'assessment 12.
- Due pipeline: floor sempre in veto, assessment a volte candidato paper.
- Radar non mostra il floor e non mostra un cervello unico.
- Belt e RISK ripetono controlli simili con contratti diversi.
- `leadFactsFromTape` marca LP e social come noti sul liquido/verifica, mentre RUG e SHILL dicono che quei feed mancano.
- Il paper ledger esiste, ma il cervello non produce una decisione Meta paper. Giusto per gli ordini live; incompleto come struttura paper.

### Non collegato
- Meta Brain Effectory non orchestra Mehy.
- Nessun adapter di feed è iniettato nell'assessment.
- JOURNAL del replay e JOURNAL dell'assessment non sono lo stesso registro.

## Cosa è stato completato

1. Contratto `mehy.brain.v1` e `runMehyBrain()`.
2. Ogni specialista produce un parere con stance, stato e fatti.
3. SCOUT, FUNDAMENTAL, WHALE, RUG, SIGNAL, SNIPER ed EXIT misurano il nastro.
4. MACRO, SHILL e i filing restano stub di feed, senza dati inventati.
5. CHIEF propone, RISK veta e dimensiona, JOURNAL registra, Radar legge `brain`.
6. Il floor resta senza ordine live e ora allega anche la decisione del cervello.

## Cosa resta, e perché

- Feed reali di bilanci, macro, social e chain: servono fonti esterne. Gli adapter sono definiti e restano `unavailable`.
- Trading 212 e Alpaca: servono chiavi e, nel caso Trading 212, possono inviare ordini. Restano spenti.
- Meta Brain di Effectory non orchestra ancora Mehy. È un collegamento di piattaforma, non un pezzo del nastro.
- Il paper ledger non riceve ordini dal cervello. È voluto finché l'unica autorità paper non è cablata in modo esplicito.
- Nessuna UI Radar in questo repository.
- Nessun ordine reale, nessuna chiave, nessun wallet.
