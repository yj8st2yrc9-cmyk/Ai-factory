# Effectory task history storage

Effectory records a tamper-evident event trail for each task: canonical brief, participant/tool selection, independent model outputs, peer reviews, cross-improvements, validation and the Meta decision.

## Modes

- Default: in-memory history. It is lost when the process restarts.
- Opt-in file mode: set `EFFECTORY_TASK_STORE_PATH` to an absolute path on a private persistent volume. Events are appended as JSONL.
- Authenticated HTTP access is available through the server's bearer-token-protected endpoints:
  - `GET /api/tasks` returns task summaries.
  - `GET /api/tasks/:taskId/events?limit=50` returns the most recent events for one task.
  - The optional `limit` must be an integer from 1 to 200; the default is 50.
  - Unknown task IDs return HTTP 404.
  - Both endpoints set `Cache-Control: no-store`.
  - If `EFFECTORY_API_TOKEN` is missing, protected endpoints fail closed with HTTP 503; an incorrect or missing bearer token receives HTTP 401.

## Integrity and privacy

- Every event contains a SHA-256 hash linked to the preceding event, making accidental or partial modifications detectable during replay.
- This is tamper-evident, not a digital signature or protection against an attacker who can rewrite the entire file.
- Secret-like field names and common API-key/Bearer patterns are redacted before persistence.
- Files are created with owner-only permissions (0600); newly created directories request 0700.
- The JSONL file is not encrypted. Protect the volume, backups and host access.
- Events are limited to 1 MB each.
- The JSONL adapter is intended for a single application writer. Multi-process coordination, retention/expiry, encryption-at-rest and external blob storage are not implemented.

## Configuration

Set this environment variable to enable persistence:

    EFFECTORY_TASK_STORE_PATH=/private/persistent-volume/effectory/tasks.jsonl

If the variable is empty, the service uses memory-only history. Do not point it at a public web root, repository directory or shared untrusted folder.


## Task lifecycle and restart recovery

- A run begins with `task_created` and ends with a terminal event: `task_completed`, `task_failed` or `task_interrupted`.
- At server startup, Effectory scans persisted task histories. Any task whose last event is not terminal receives one `task_interrupted` event.
- Recovery is idempotent: a task already marked terminal is not marked again.
- Recovery does **not** replay provider calls or automatically resume interrupted work. Existing partial outputs and phase events remain available for inspection.
- Restart recovery requires JSONL persistence through `EFFECTORY_TASK_STORE_PATH`. Memory-only history is lost when the process exits.
