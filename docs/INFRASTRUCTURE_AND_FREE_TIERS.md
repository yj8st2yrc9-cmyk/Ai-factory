# Effectory infrastructure and free-tier options

Last reviewed: 2026-12-22
Primary discovery source: https://github.com/ripienaar/free-for-dev

## Purpose

Use the free-for-dev catalog to discover infrastructure options for Effectory/MAHI: compute, persistent storage, object storage, databases, networking, monitoring, CI and deployment. This is a discovery index, not a guarantee that every listed offer is still available or suitable.

The upstream project describes itself as a curated list of SaaS/PaaS/IaaS services with a free tier (not merely a short free trial); it is not a list of self-hosted applications and is not exclusively a VPS directory. Provider limits, eligibility, region availability, identity checks, credit-card requirements, idle reclamation, bandwidth, and pricing must be verified against current official provider terms before account creation or provisioning.

## Candidate infrastructure shortlist from the source

| Candidate | Listed free allowance / capability | Best fit | Important limitation / validation |
|---|---|---|---|
| Oracle Cloud Always Free | 2 AMD VMs (1/8 OCPU and 1 GB RAM each) or Ampere A1 allocation of 2 OCPUs and 12 GB RAM; up to 200 GB block volume total; 10 GB object storage | Potential persistent VM + block storage | Capacity/region availability, ARM64 compatibility, idle-instance reclamation and account eligibility must be checked. |
| Google Cloud Compute Engine | One non-preemptible e2-micro, 30 GB HDD, 5 GB snapshots in eligible regions | Tiny control-plane / test node | Very small RAM/CPU; restricted regions and network egress. Not the main multi-agent runtime. |
| InstaBox | One 4 vCPU / 8 GiB machine, 20 GiB disk, 5 snapshots, 100 GiB egress/month | Temporary build/test or coding-agent sandbox | Not a persistent VPS: pauses after 30 minutes idle and max 8 hours/session. Do not store durable state here. |
| Backblaze B2 | 10 GB S3-compatible object storage | Backups, artifacts, object storage | Object storage, not a compute server; verify request/egress costs and current free allowance. |
| Cloudflare R2 | 10 GB object storage in the listed free tier | Assets, backups and generated media | Object storage, not a VPS; verify operation and egress pricing. |
| Filebase | 5 GB S3-compatible object storage | Small object-storage experiments | Not compute; verify service model, supported regions and limits. |
| 4EVERLAND | 6 GB IPFS storage and 300 MB Arweave storage listed | Distributed/public content experiments | Not private persistent VPS storage; assess permanence, privacy and retrieval semantics. |
| Cloudflare Workers / Pages / D1 / KV | Serverless compute, static/full-stack hosting and small managed data quotas are listed | Edge functions, frontend and small metadata workloads | Not a general-purpose Linux VPS; per-product limits and terms apply. |
| Koyeb / Runsite / Staxa / Uppcoder / velixir | Small PaaS/container/app-hosting free allocations are listed | Small services and prototypes | Sleeping, low RAM/CPU, database TTL and storage quotas vary; verify before relying on them. |

## Architecture recommendation

1. **Persistent compute first:** select one VM/PaaS with enough CPU/RAM and durable disk for the Node.js 22 Effectory API and worker processes. Prefer a persistent x86_64 or ARM64 host only after checking every native dependency and container image for architecture support.
2. **Persistent state:** use a private durable volume for task/event data and database state. Do not treat GitHub as runtime storage or a database.
3. **Object storage:** use an S3-compatible provider for generated assets, backups and large evidence artifacts; keep secrets and sensitive case data out of public buckets.
4. **Database:** add PostgreSQL only when the chosen host and backup/restore path are established. Keep Redis/queues optional until a real concurrency need exists.
5. **Observability:** add health checks, bounded logs, uptime checks, disk/RAM alerts, backup verification and cost/usage limits before long-running workers.
6. **Networking/security:** TLS, least-privilege service credentials, firewall, private admin endpoints, secret rotation and restore tests are release gates.
7. **No silent billing:** free-tier expiry, overages, paid add-ons and usage-based charges must be disabled or explicitly approved. Never assume "free" means no billing risk.

## Current repository facts

- The application declares Node.js >=22 and has npm scripts for dev, build, typecheck, test and autonomous runner.
- The root repository currently has no Dockerfile or docker-compose.yml.
- README says the server binds to 127.0.0.1 by default; remote hosting requires an intentional HOST=0.0.0.0 configuration.
- Task history is memory-only by default. Persistent JSONL history requires EFFECTORY_TASK_STORE_PATH on a private persistent volume; this is single-process storage, not encrypted multi-user production storage.
- No VPS credentials, cloud account, persistent remote volume or server connection have been supplied through this repository review. Therefore no remote machine has been provisioned and no software has been installed on a VPS by this documentation change.

## Installation sequence (real deployment)

1. Obtain the exact provider/account and region; verify free-tier eligibility, billing safeguards, compute architecture, RAM, disk, egress and persistence.
2. Obtain a secure SSH route or provider deployment authorization. Never commit SSH private keys, API tokens, passwords or .env files to GitHub.
3. Provision a non-production development host with a private durable disk and firewall.
4. Install Node.js 22, npm, Git and the minimum runtime dependencies; record exact versions.
5. Clone only the authorized feature branch; install dependencies from the lockfile; run typecheck, build and tests.
6. Configure secrets through the host's secret manager/environment, generate a unique EFFECTORY_API_TOKEN, and keep the API bound privately until TLS/authentication are verified.
7. Configure durable task storage and backup/restore; verify reboot recovery and disk persistence.
8. Add health monitoring and a cost/usage ceiling. Only then enable a small set of approved workers.
9. Keep production deploys disabled unless separately authorized.

## Decision status

- free-for-dev: recorded as the infrastructure discovery source.
- Provider choice: pending owner selection / account access.
- VPS provisioning: not started; no provider credentials or server endpoint supplied.
- Runtime installation: not started; no remote shell is connected.
- Docker packaging: not present in the current repository and not created by this note.
- Deployment: not authorized by this task; do not deploy.
