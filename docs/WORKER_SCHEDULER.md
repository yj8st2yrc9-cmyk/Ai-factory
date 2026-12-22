# Worker Scheduler

## Purpose

The Worker Scheduler assigns a task to a compatible worker using an event-sourced lease. It is provider-neutral: it does not create credentials, call model APIs, provision compute, or authorize provider spend by itself.

## Lifecycle

1. A caller submits a task ID, required capabilities, idempotency key, lease duration, retry ceiling, and budget policy.
2. The scheduler reads task history and current leases.
3. It filters workers by enabled state, live availability, capability match, capacity, quota state, and cost policy.
4. It deterministically chooses the least-loaded eligible worker (worker ID breaks ties).
5. It appends a lease event with a unique lease ID, attempt number, and expiry.
6. The caller executes the work using an independently configured provider adapter.
7. The caller completes or fails the lease. Expired leases can be recovered and retried.
8. Retry exhaustion creates a dead-letter event; it does not silently discard the task.

## Cost policy

- `zero_cost`: only `free_verified` and `operator_attested_zero_cost` workers can be leased.
- `capped`: a paid worker is eligible only when its estimated cost is finite, non-negative, expressed in the request currency, and fits within the remaining explicit spend ceiling.
- Unknown cost, unknown currency, and missing cost estimates fail closed.
- The scheduler never raises a spend ceiling and never triggers automatic billing.
- The current estimate is a routing guard, not a final invoice. Provider-reported usage must be reconciled separately before subsequent tasks are admitted.

## Authenticated API

When a `WorkerScheduler` is injected into `createApp`:

- `POST /api/workers/lease` acquires or reports an existing lease.
- `POST /api/workers/leases/:leaseId/complete` completes an active lease.
- `POST /api/workers/leases/:leaseId/fail` records failure and schedules a bounded retry or dead letter.
- `POST /api/workers/recover-expired` recovers expired leases.

If no scheduler is configured, these routes return `503`. They require the normal API bearer token and send `Cache-Control: no-store`.

## Persistence and concurrency limits

Lease events use the configured `TaskStore`. With `EFFECTORY_TASK_STORE_PATH`, the JSONL event store persists across process restarts; without it, the default store is in-memory.

The scheduler serializes mutations within one scheduler instance. This is **not** a distributed lock: multiple server processes or replicas sharing the same file/database are not safe for concurrent leasing. Production multi-instance deployment requires a transactional database with atomic compare-and-set/row locks, unique idempotency constraints, lease heartbeats, and a distributed scheduler lock.

## Current implementation boundary

Implemented: deterministic worker filtering, capability checks, availability/quota exclusion, capacity accounting, idempotency checks, lease creation/completion/failure, bounded retries, expiry recovery, dead-letter events, zero-cost and explicitly capped-cost gates, authenticated API routes, and automated tests.

Not yet implemented: a production distributed lease backend, background polling/heartbeat daemon, provider adapter execution from the scheduler, automatic quota discovery/reset, per-provider usage reconciliation, worker registration UI, and runtime deployment. A registered worker descriptor is not proof that its external model is connected or callable.
