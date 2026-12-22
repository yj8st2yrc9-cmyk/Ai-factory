# Effectory Motion Design — distributed zero-cost architecture

Date: 2026-12-22
Status: architecture proposal; no cloud resources created.

## Objective

Split Motion Design into independent, replaceable services by responsibility while keeping mandatory recurring spend at **€0**. "Free" means staying inside explicitly free quotas or using compute owned by the user. It does not mean unlimited rendering, always-on uptime, free AI inference, or unlimited storage.

## Proposed service topology

```text
                    User / browser
                          |
                 Motion Studio (static UI)
                    Cloudflare Pages
                          |
                 Edge Gateway / API
                   Cloudflare Worker
                    /             \
             Job metadata       Asset metadata
                D1                  D1
                 |
          Effectory Meta Brain
       Node/Fastify coordinator
       on an owner-controlled device
                 |
             Job manifest
                 |
       Local / owner-controlled
          render worker pool
        /         |          \
   Remotion   Motion Canvas   Manim
   + FFmpeg   + Canvas/SVG    Python
        \         |          /
          Rendered artifacts
                 |
     Local storage first; optional
       Cloudflare R2 free allowance
```

This is a logical service split, not a requirement to create a separate paid VM for every component. Several lightweight services can share the same Cloudflare account; heavy rendering stays off the edge runtime.

## Service map

| Service | Responsibility | Free-first placement | Work it must NOT do |
|---|---|---|---|
| Motion Studio | Project UI, timeline, preview, user controls | Cloudflare Pages static assets | Render long videos on the edge |
| Edge Gateway | Auth checks, request validation, job routing, quota/rate limits | Cloudflare Workers Free | Heavy CPU work, FFmpeg, Python rendering |
| Job ledger | Job state, manifests, status, audit metadata | Cloudflare D1 Free | Store video binaries or huge frame arrays |
| Meta Brain | Agent selection, approvals, orchestration, scoring | Existing Effectory Node/Fastify process on an owner-controlled machine | Assume Cloudflare Worker runtime can run the existing server unchanged |
| Render workers | Render jobs and export formats | Local/owner-owned computer(s), started on demand | Depend on a paid GPU or a permanently running free VM |
| Asset store | Completed exports, thumbnails and reusable assets | Local disk first; R2 only after quota/billing guard review | Upload every intermediate frame or keep unbounded assets |
| CI / validation | Typecheck, tests, build, lint and small fixture renders | Existing GitHub Actions workflow; keep renders short and bounded | Run long batch video renders on every commit |

## Current free-plan constraints checked against official documentation

### Cloudflare Workers Free
- 100,000 requests per day across Worker scripts.
- 10 ms CPU time per HTTP request and 128 MB memory.
- 50 subrequests per invocation.
- Suitable for gateway logic, validation, metadata routing and short status operations — not video rendering.
- Official limits: https://developers.cloudflare.com/workers/platform/limits/

### Cloudflare Pages
- Static asset requests are free; Pages Functions consume Workers request/CPU quota.
- Serve the Studio as static files; use the Worker only for dynamic endpoints.
- Official pricing: https://developers.cloudflare.com/pages/functions/pricing/

### Cloudflare D1 Free
- 5 million rows read/day, 100,000 rows written/day, 5 GB total account storage.
- Free account database limits also apply (10 databases and 500 MB per database according to the limits page).
- If daily free query limits are exceeded, queries stop until reset; the service does not silently become unlimited.
- Suitable for job records, event metadata and small manifests.
- Official pricing: https://developers.cloudflare.com/d1/platform/pricing/
- Official limits: https://developers.cloudflare.com/d1/platform/limits/

### Cloudflare R2
- Free monthly Standard allowance: 10 GB-month storage, 1 million Class A operations, 10 million Class B operations; internet egress is free.
- Usage above the free allowance can be billed. R2 is therefore optional and must not be enabled until the account's billing/spending protections and quota monitoring are reviewed.
- Start with local disk and small thumbnails; add R2 only when explicitly approved.
- Official pricing: https://developers.cloudflare.com/r2/pricing/

### Vercel Hobby
- Free allowance exists, but account access was not authorized/available in the previous inspection.
- Keep it optional for static previews, not a dependency of the architecture. Do not create a project or deploy without a separate explicit authorization.
- Official plan: https://vercel.com/docs/plans/hobby

### GitHub Actions
- Keep the existing private-repository CI focused on tests/build. Private-repo hosted minutes are plan-limited; self-hosted runners avoid hosted-runner minute charges but consume the owner's device resources.
- Official billing: https://docs.github.com/en/actions/concepts/billing-and-usage

## Zero-cost rules

1. No paid plans, GPU rentals, API credits, hosted model inference, premium domains, or external render services.
2. No auto-upgrade or pay-as-you-go activation.
3. No new cloud resources or deployments without explicit user approval.
4. Every service must declare its free quota, usage metric, reset period, and failure behavior.
5. On quota exhaustion: stop or queue the job and report the limit. Never switch to a paid provider.
6. Render on local/owner-controlled hardware by default. If no render worker is online, queue the job and show "waiting for render worker".
7. Keep original source projects and manifests separate from generated output. Apply retention and size limits to rendered files.
8. Keep model inference separate from animation rendering. Open-source animation libraries do not make AI inference free; use only local models or explicitly available zero-cost inference allowances.
9. Require explicit opt-in before storing user prompts or rendered media in remote persistence.
10. No credentials in source control; secrets are local environment variables or protected provider secrets.

## Render job contract (initial proposal)

A render job should be a portable JSON manifest with:
- `jobId`, `projectId`, `createdAt`, `requestedBy`
- `compositionType`: `remotion` | `motion-canvas` | `manim` | `browser-canvas`
- `inputRefs`: validated local or authorized asset references
- `outputFormat`: `mp4` | `webm` | `gif` | `png-sequence`
- `qualityProfile`: `preview` | `standard` | `high`
- `resourceEstimate`: duration, dimensions, fps, estimated frames and disk budget
- `status`: `queued` | `claimed` | `rendering` | `completed` | `failed` | `cancelled`
- `workerId`, `startedAt`, `finishedAt`, `errorCode`
- `costClass`: `zero_cost_local` only for this first version

Worker protocol:
1. Worker polls for a queued job and claims it with a lease.
2. Worker validates the manifest and allowed composition engine.
3. Worker renders locally into a bounded temporary directory.
4. Worker reports progress and output metadata.
5. Artifact remains local by default; optional remote upload is a separate approved operation.
6. Failed or expired leases return jobs to the queue safely; do not duplicate active renders.

## Phased implementation

### Phase 1 — local-first foundation
- Define the render job schema and lifecycle.
- Add a local render-worker process with capability advertisement and heartbeat.
- Add a small fixture render for CI; no cloud storage or long render.
- Keep Meta Brain as the coordinator; it selects a compatible online worker.

### Phase 2 — free edge control plane
- Add Cloudflare Worker gateway and Pages Studio only after account access and explicit approval.
- Add D1 metadata adapter with bounded reads/writes and a local SQLite/in-memory fallback.
- Do not move the existing Fastify server wholesale into Workers.

### Phase 3 — specialized render engines
- Add isolated worker adapters for Remotion, Motion Canvas, Manim and browser canvas.
- Install only the dependencies needed by each worker.
- Add engine-specific resource limits, cancellation and artifact validation.

### Phase 4 — optional remote asset storage
- Evaluate R2 only after measuring artifact sizes and projected operations.
- Set hard storage retention and alerting; remain local-only if zero-overage protection cannot be guaranteed.

## Explicit non-goals

- No claim of 24/7 availability on a free plan.
- No free unlimited GPU or AI inference promise.
- No separate paid server per animation library.
- No public deployment, account authorization, resource creation or billing change in this documentation-only phase.

## Acceptance criteria

- The core orchestrator can run without Cloudflare credentials.
- No cloud provider is called in local tests.
- A render job can be queued without a render worker online.
- An authorized local worker can claim, render and complete a bounded fixture job.
- Unsupported engines, invalid manifests, expired leases and quota exhaustion fail closed.
- The system never invokes a paid fallback.
