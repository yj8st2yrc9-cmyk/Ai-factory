# wall-street-city/

Nuova directory isolata (spec §8): contiene solo il nuovo codice UI, nessun file esistente del
repository `Ai-factory` è stato toccato o sovrascritto.

- `ui/` — console finanziaria 3D MEHY. Vedi `ui/README.md` per avvio, dipendenze, stato e limiti.

## Stato dell'accesso GitHub da questa sessione

Aggiornamento rispetto alla prima consegna (quando questo pacchetto arrivava solo come ZIP):
il connettore GitHub di questa sessione ha poi ottenuto accesso **in lettura/clone** al
repository privato `yj8st2yrc9-cmyk/ai-factory` — questa copia di `wall-street-city/` è stata
infatti scritta direttamente in un clone locale del repository, sul branch dedicato
`claude/wallstreet-3d-ui`, nessun altro file del repo è stato toccato.

**Il push resta rifiutato**: il tool di accesso repository di questa sessione risponde
esplicitamente `push_check: "refused"` — "Claude doesn't have GitHub access to
yj8st2yrc9-cmyk/ai-factory for your organization". Non è una questione di impostazioni utente
come nei tentativi precedenti: serve che un admin dell'organizzazione installi la GitHub App di
Claude sul repository (https://github.com/apps/claude/installations/select_target) oppure
ricolleghi GitHub da claude.ai (Impostazioni → Connettori) in modo che l'installazione esistente
includa il permesso di scrittura su questo repository.

Finché il push resta rifiutato, il modo per integrare questa cartella è lo stesso di prima —
copiarla a mano nel tuo clone locale e fare push tu stesso:

```bash
# dalla root del tuo clone locale di Ai-factory
git checkout -b claude/wallstreet-3d-ui
cp -r /percorso/allo/zip-estratto/wall-street-city ./wall-street-city
git add wall-street-city
git commit -m "Add MEHY Wall Street Empire 3D console UI (wall-street-city/ui)"
git push -u origin claude/wallstreet-3d-ui
```

Il branch `claude/wallstreet-3d-ui` con questo commit esiste già, pronto, nel clone locale di
questa sessione — non è stato pushato da qui perché il push è stato rifiutato, non perché non
sia stato tentato.
