# Qwen3 locale con Ollama

Il componente è facoltativo e disattivato all'avvio. Effectory e Ollama devono condividere lo stesso indirizzo di loopback. L'iPad può fare da client di Effectory attraverso una connessione privata. Questo codice non crea una VPS e non pubblica alcun servizio.

## Preparazione sul server

1. Verifica che il computer abbia risorse sufficienti e che il suo utilizzo rientri nel budget. Il modello occupa circa 1,4 GB su disco. La memoria di lavoro dipende anche dalla lunghezza del contesto.
2. Installa Ollama da [ollama.com](https://ollama.com/download). Imposta `OLLAMA_NO_CLOUD=1` **nel processo del server Ollama** e riavvialo. Lascia il servizio in ascolto solo su `127.0.0.1:11434`.
3. Scarica una volta i pesi con `ollama pull qwen3:1.7b`. Verifica con `ollama list` che l'ID inizi con `8f68893c685c`. Se in futuro la versione cambia, controlla il nuovo manifest prima di aggiornare codice e test. L'ID breve aiuta a rilevare sostituzioni accidentali. Il servizio locale deve essere affidabile.
4. Nella radice di Effectory installa le dipendenze con `npm install` ed esegui `npm run build`.

## Configurazione solo locale

Imposta nel file privato `.env` le seguenti voci, una sola volta per chiave. Mantieni il token API privato e lascia disabilitati i provider esterni.

```dotenv
EFFECTORY_OLLAMA_ENABLED=true
EFFECTORY_ZERO_COST_AGENT_IDS=ollama
EFFECTORY_OPERATION_GRANTS=ollama:generate,review,improve
```

Per consentire la sola generazione usa `ollama:generate`. Esegui `npm run ollama:check` per provare un messaggio fisso in locale. Il comando esce con errore se mancano permessi, servizio, modello previsto o una risposta completa. Non avvia il server web e non scrive nella cronologia.

Per usare la chat imposta anche un `EFFECTORY_API_TOKEN` lungo e casuale sul server, avvia `npm start` e invia a `POST /api/chat` una richiesta autenticata con il consueto token Bearer.

```json
{"message":"Sviluppa una funzione TypeScript che calcoli il totale in centesimi.","agents":["ollama"]}
```

Con un solo modello Effectory salta la revisione tra pari. Il campo `agents` sceglie i modelli. Per escludere anche gli strumenti remoti lascia solo `ollama` nella lista dei costi autorizzati. La configurazione non attiva alcun servizio esterno. Energia, rete e hosting dipendono dalla macchina scelta.

## Controlli

- L'adattatore controlla [l'elenco dei modelli](https://docs.ollama.com/api/tags) prima di inviare ogni prompt alla [chat locale](https://docs.ollama.com/api/chat). Non segue reindirizzamenti e non scarica modelli.
- La selezione richiede il tag [qwen3:1.7b](https://ollama.com/library/qwen3:1.7b), il prefisso del manifest previsto e il formato GGUF. Sono esclusi i riferimenti dichiarati remoti.
- Il limite di tempo di ciascuna fase è `AGENT_TIMEOUT_MS` (45 secondi iniziali). Una macchina lenta potrebbe richiedere più tempo per caricare il modello. La presenza dei pesi da sola non garantisce una generazione riuscita.
- [Istruzioni Ollama per disabilitare il cloud](https://docs.ollama.com/faq#how-do-i-disable-ollamas-cloud-features). Questo vincolo va applicato sul servizio Ollama. Effectory non può leggere la configurazione interna del demone.
