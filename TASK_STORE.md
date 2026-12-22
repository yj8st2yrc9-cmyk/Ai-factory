# Effectory task history storage

Effectory records a task event trail: canonical task brief, participant/tool selection, independent model outputs, tool outputs, peer reviews, cross-improvements and the final Meta decision.

## Modes

- Default: in-memory history. It is lost when the process restarts.
- Opt-in file mode: set EFFECTORY_TASK_STORE_PATH to an absolute path on a private persistent volume. Events are appended as JSONL.
- No task-history HTTP endpoint is exposed by this slice. The store is an internal service until authentication and access controls are implemented.

## Integrity and privacy

- Every event contains a SHA-256 hash linked to the preceding event, making accidental or partial modifications detectable during replay.
- This is tamper-evident, not a digital signature or protection against an attacker who can rewrite the entire file.
- Secret-like field names and common API-key/Bearer patterns are redacted before persistence.
- Files are created with owner-only permissions (0600); newly created directories request 0700.
- The file is not encrypted. Protect the volume, backups and host access.
- Events are limited to 1 MB each.
- The current JSONL adapter is intended for a single application writer. Multi-process coordination, retention/expiry, encryption-at-rest and authenticated history access are not implemented yet.

## Configuration

Set this environment variable to enable persistence:

    EFFECTORY_TASK_STORE_PATH=/private/persistent-volume/effectory/tasks.jsonl

If the variable is empty, the service uses memory-only history. Do not point it at a public web root, repository directory or shared untrusted folder.
