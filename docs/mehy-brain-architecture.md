# Architettura del cervello Mehy

Questo documento descrive come il cervello finanziario Mehy funziona in questo repository. Non autorizza trading reale, broker, wallet o chiavi.

## Scopo

Mehy è il piano di ricerca Wall Street dentro Effectory. Legge dati di mercato, fa parlare gli specialisti, fa decidere CHIEF, fa controllare RISK, scrive il JOURNAL e mostra il risultato sul Radar. L'unica modalità ammessa è paper/simulazione. Meta Brain di Effectory resta l'autorità di portafoglio; nessuno specialista invia ordini live.

## Motore in tempo reale

`npm run finance:realtime -- --strumenti=BTC-USD,ETH-USD --intervallo-ms=5000` rivaluta gli strumenti quando arriva un nastro nuovo. Salta dati mancanti o stantii, non ripete lo stesso evento e registra timestamp, snapshot e versione `mehy.brain.v1`. Il percorso predefinito è il filler paper.

Ogni decisione paper, anche un HOLD o un NO_TRADE, viene appesa al log durevole `data/mehy/shadow-decisions.jsonl`. Il file sta nel working tree, non in `dist/` né in una cartella di cache. Si può cambiare con `--log=` o `MEHY_SHADOW_LOG`. Ogni riga JSONL porta timestamp, strumento, prezzo dello snapshot, decisione, motivi, RISK e versione del modello. Un fill paper registra lato, size, VWAP e fee. Il log si rilegge all'avvio: lo stesso evento non viene rivalutato e le posizioni paper restano quelle già osservate.

`npm run finance:scorecard -- --da=2026-12-01 --a=2026-12-31` legge quel log e produce, per strumento e in totale, PnL e rendimento paper contro stare fermi e contro hold BTC a pari esposizione, più Sharpe, Sortino, Calmar, drawdown, win rate, profit factor ed esposizione. L'output è un riassunto italiano e un JSON. Se i trade chiusi sono meno di 5, i rapporti restano `non disponibile` e il testo dice che il campione è insufficiente. Prezzo BTC mancante: hold BTC `non disponibile`. Lo scorecard osserva soltanto: non cambia RISK, stop, tetti, freschezza o no-peeking.

L'adapter live è spento. Serve `MEHY_LIVE_EXECUTION=true` e le credenziali `MEHY_BROKER_API_KEY` e `MEHY_BROKER_API_SECRET`, che non stanno nel repository. Anche con flag e credenziali l'adapter rifiuta: l'invio di ordini reali non è implementato. Passare al live sarebbe una scelta deliberata del proprietario, con conto broker, chiavi e flag, e comporta rischio reale di perdita. Questo repository non lo abilita.

## Flusso

```
input di mercato
  -> specialisti di contesto (SCOUT, FUNDAMENTAL, MACRO, SHILL, WHALE, RUG)
  -> pareri indipendenti sigillati
  -> peer review (nessuno rivede se stesso; i rilievi sono segnali, non un voto)
  -> una revisione limitata per specialista
  -> CHIEF (proposta di decisione)
  -> RISK (veto assoluto, size, freno di drawdown, costi)
  -> SKEPTIC (t-stat, luck bar, promozione)
  -> JOURNAL (dissenso e lezioni)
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
- La peer review non è una maggioranza. Una revisione può solo restringere un parere favorevole. RISK resta l'unico veto.
- Una lezione del JOURNAL diventa attiva solo dopo almeno 3 ricorrenze sullo stesso strumento, e solo se il trade si è chiuso prima della decisione. Ogni chiusura si confronta con stare fermi e con tenere lo strumento nello stesso intervallo, a parità di esposizione. La lezione è attiva solo se batte entrambi di almeno 0,1%. Se ha solo seguito il mercato, resta marcata così e non cambia la confidenza. Benchmark mancante: `non disponibile`, lezione inattiva. Non aggira RISK, stop, dati stantii o il divieto di peeking.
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

Un solo elenco di 13 moduli, condiviso da floor, assessment e brain:

1. SCOUT — timestamp, spread, profondità.
2. FUNDAMENTAL — liquidità e volume del nastro; per un ticker USA legge SEC EDGAR companyfacts (ricavi, utili, attività, passività, cassa, form, data). Le lenti valore, crescita, tecnica e sentiment restano `non disponibile` se il dato manca.
3. MACRO — Treasury T-bill, tasso BCE, cambio USD/EUR, CPI BLS. Se manca o è stantio, si astiene.
4. SHILL — GDELT DOC 2.0 quando la fonte risponde; altrimenti si astiene. I print non dimostrano una campagna.
5. WHALE — print grandi rispetto alla mediana. Nessuna identità di wallet.
6. RUG — squilibrio del book; DefiLlama dà prezzo/provenance. LP lock, quota developer e cluster restano sconosciuti se nessuna fonte pubblica li dà.
7. CHIEF — pesa il dibattito BULL vs BEAR e propone. Non scavalca RISK.
8. SIGNAL — `signal.momentum.v4`, microprice e indicatori nativi RSI, MACD, Bollinger, ATR, EMA/SMA, VWAP.
9. SNIPER — timing paper. Nessun ordine.
10. EXIT — uscita paper se la tesi si rompe.
11. RISK — unica autorità di veto e size, contratto `mehy.risk.v1`. Size paper = (conto × 0,5% × freno) / (ingresso − stop + costi di andata e ritorno). Lo stop è 2×ATR, mai sotto il −15% di perdita massima, e resta quello per tutta la vita della posizione. Freno: size ×1, ×1/2, ×1/4, ×0 quando il drawdown supera 5%, 10%, 15%.
12. SKEPTIC — tredicesimo specialista, sola lettura. Calcola t-stat = media / deviazione × √barre e la confronta con la luck bar, cioè il t massimo atteso di N idee senza edge. Promuove solo se t > luck bar, miglioramento sul champion con t > 2 e drawdown ≤ 1,2× il champion. Ogni idea o modifica entra nel registro prove.
13. JOURNAL — registro unico `mehy.journal.v1`. Ogni trade paper annota fill atteso e osservato, slippage, punto peggiore in R, contesto, rispetto della regola e una lezione.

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
- L'orchestratore Effectory, per una richiesta finanziaria, chiama `runMehyFinanceRequest()`. La richiesta nomina lo strumento (BTC, ETH, SOL, DOGE, PEPE, BONK, WIF, nomi italiani e inglesi, ticker). Con feed live spenti resta il nastro sintetico, dichiarato tale. Con feed live accesi usa lo stesso nastro Kraken pubblico e gli stessi feed del Radar. Dato mancante, stantio o strumento non supportato blocca la decisione. Il riassunto italiano dice strumento, fonte, timestamp, decisione, motivi e RISK.
- Il cervello produce una decisione paper Meta. `recordPaperDecision()` la scrive solo sul ledger paper.

## Radar live

`GET /radar`, `GET /radar/data`, `GET /api/finance/radar` e la richiesta finanziaria dell'orchestratore passano dallo stesso nastro live e da `runMehyBrain()`. La CLI `finance:radar --live` usa lo stesso caricamento e non sostituisce un nastro sintetico. In modalità live il nastro arriva da `recordKrakenPublicTape()` sugli endpoint pubblici Depth e Trades. Il ticker resta un'osservazione parziale e non alimenta le decisioni del Radar.

## Fonti pubbliche collegate

- SEC EDGAR companyfacts e company tickers: funzionano con User-Agent descrittivo, senza chiave.
- US Treasury Fiscal Data, ECB Data Portal, BLS public API v1: funzionano senza chiave.
- DefiLlama coins: funziona senza chiave. Non fornisce LP lock né holder cluster.
- GDELT DOC 2.0: adapter pronto, ma da questo ambiente la connessione fallisce. SHILL resta in astensione live finché la fonte non risponde.
- Jupiter Quote API `GET https://api.jup.ag/swap/v2/order` senza `taker`: quote e route in sola lettura, cache e timeout. Nessuno swap.
- Helius: solo stub. Serve una chiave; holder, LP e mint restano non collegati e quindi sconosciuti.
- Kraken Futures pubblico: `relativeFundingRate`, storico funding e open interest. L'open interest si registra nel tempo perché lo storico OI non è un feed pubblico completo. Funding estremo: percentile ≥ 95% o z ≥ 2 sulla propria storia, minimo 20 osservazioni, età massima 2 ore. Long affollati bloccano un nuovo ingresso. Short affollati si annotano e non allentano i limiti. Dato mancante: `non disponibile`, nessun allentamento. Riferimento: BIS working paper 1087.
- Tetto di rischio aperto: 1,5% del conto sul totale e 0,75% sul gruppo meme DOGE, PEPE, BONK, WIF. Se la correlazione media a 24 ore da OHLC Kraken supera 0,70 i tetti si stringono, fino a metà a 0,90. Correlazione mancante non allarga i tetti.
- SEC 13F-HR, senza chiave: Berkshire Hathaway, Baupost, Duquesne e Dalal Street. Si legge la INFORMATION TABLE e si confronta il trimestre precedente: nuova, aumentata, ridotta, uscita, peso. È un parere lento per FUNDAMENTAL, non un comando. Il 13F arriva fino a 45 giorni dopo il trimestre, mostra solo long USA quotati, niente short e niente trade infra-trimestrali. I pesi non si copiano: Berkshire può avere circa il 25% in un solo nome. Filing mancante o più vecchio di 140 giorni: `non disponibile`, nessun effetto. RISK, stop, tetti e freschezza restano invariati.
- GoPlus Solana e RugCheck pubblici, senza chiave, per BONK e WIF: mint, freeze, holder e quota LP bloccata. Le due fonti devono concordare. Holder di exchange o pool si distinguono, ma la soglia 25% non si allenta se l'etichetta manca. Dato mancante o più vecchio di 15 minuti resta rifiuto.

## Regole aggiunte al cervello

- Costi paper: fee, spread, slippage minimo 0,1% per lato, impatto ≈ volatilità × √(size / volume osservato). Costo incompleto blocca.
- SIGNAL e SNIPER leggono il microprice del book.
- Nessun peeking: segnale e assessment usano solo eventi con timestamp strettamente precedente alla decisione. Il replay lo asserisce.
- Memecoin: LP bloccata e mint revocata obbligatorie; sconosciuto = rifiuto. Top-10 holder < 25%. Volume ≥ 3× la media dei 30 minuti precedenti. Feed ignoto resta `non disponibile` e rifiuta.
- Stop paper unico per tutta la vita della posizione: 2×ATR, mai sotto il −15% di perdita massima. Size, EXIT e JOURNAL usano quello stop. La size tiene la perdita allo stop, costi di andata e ritorno inclusi, dentro lo 0,5% del conto moltiplicato per il freno di drawdown.
- Una posizione paper aperta può chiudersi quando EXIT lo chiede, anche se RISK vieta un nuovo ingresso. Servono un prezzo fresco e liquidità in vendita. Se l'uscita non può avvenire, il JOURNAL scrive il motivo. Prezzi inventati o stantii non chiudono nulla.
- Walk-forward: i parametri si scelgono sulla finestra in-sample e si misurano sulla finestra out-of-sample successiva. I trade che attraversano il confine non entrano nel punteggio. Il punteggio è lo Sharpe deflazionato, corretto per numero di prove, skew e curtosi. In-sample e out-of-sample restano separati, così l'overfitting si vede.
- Regime BTC giornaliero: bull, range, bear-or-turbulent, da trend e volatilità. Servono due barre concordi per cambiare regime. In bear-or-turbulent RISK blocca un nuovo ingresso. Sui meme DOGE, PEPE, BONK e WIF blocca anche il range. Dato insufficiente: neutrale, nessun effetto.
- Fill paper realistico, configurabile: latenza tra decisione e fill, e fill parziale se il book non copre la size. Il modello di costi resta quello esistente.
- Lo sweep registra le nove combinazioni una sola volta. Ripetere la stessa valutazione non alza la luck bar. Una combinazione nuova conta come prova nuova.
- Dibattito BULL vs BEAR prima di CHIEF, registrato nel JOURNAL e sul Radar.
- Size RISK: stop unico 2×ATR, con pavimento −15%. La perdita a quello stop, più i costi, resta nel budget di rischio.
- Replay: tear sheet con Sharpe, Sortino, Calmar, drawdown, win rate, profit factor, esposizione. Uno sweep compatto di lookback e soglia momentum registra ogni combinazione una sola volta; ripetere la valutazione non alza di nuovo la luck bar.
- CCXT: solo ticker, book e trade pubblici di Binance, Coinbase e Kraken, come controllo incrociato. Credenziali, `createOrder` e `cancelOrder` non sono disponibili.

## Cosa non è stato integrato

- `warp-id/solana-trading-bot`, Banana Gun e ogni codice di acquisto, vendita o wallet automatico: eseguono ordini. Mehy resta paper.
- elizaOS: non serve. La pipeline `mehy.brain.v1` è già l'unico cervello; un secondo runtime di agenti duplicherebbe CHIEF, RISK e JOURNAL.
- FinGPT, FinRobot, dexter, Vibe-Trading, OpenBB, timesfm e machine-learning-for-trading: stack Python/LLM pesanti. Restano idee di riferimento, non dipendenze.
- yfinance: scraping non ufficiale di Yahoo, con rischio sui termini d'uso. Non è collegato.
- freqtrade, nautilus_trader e hyperliquid-python-sdk: eseguono ordini. Contrari alla regola paper-only.
- Banana Gun: bot del thread con referral ed esecuzione. Non entra in Mehy.
- TradingAgents, ai-hedge-fund, ta-lib, backtesting.py, vectorbt, quantstats, qlib, ccxt ed edgartools: solo le idee utili, riscritte in TypeScript dentro `mehy.brain.v1`. I progetti Python non sono vendorizzati.

Ogni valore porta fonte, URL, timestamp osservato e timestamp di lettura. Un valore stantio viene scartato.

## Buchi rimasti, solo esterni

- LP lock, mint authority, quota developer e concentrazione holder: DefiLlama non li dà e Helius non è collegato. Restano `null` e, sui meme, il rifiuto è obbligatorio.
- GDELT non è raggiungibile da questo ambiente.
- Trading 212 e Alpaca: servono chiavi; Trading 212 può inviare ordini. Restano spenti.
- La UI Radar è `GET /radar` dopo `npm run dev`. Resta in sola lettura e in simulazione.
- Senza `MEHY_LIVE_FEEDS` le schede strumento usano nastri sintetici paper.
- Con `MEHY_LIVE_FEEDS=true` il Radar e `runMehyBrain()` leggono trade e book pubblici Kraken per ogni strumento supportato. La schermata mostra fonte e timestamp del dato in italiano.
- Se il nastro live manca, è stantio o la fonte non risponde, prezzo, book e metriche di mercato restano `non disponibile`. Non si sostituisce un nastro sintetico.
- Le chiamate pubbliche Kraken sono in cache breve e rispettano il distanziamento già usato dagli adapter. Nessuna chiave API.
- Nessun ordine reale, nessuna chiave, nessun wallet.
