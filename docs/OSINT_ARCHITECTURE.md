# Effectory OSINT capability map

Status: foundation expanded; **not a complete or autonomous OSINT platform**.

## What exists now

1. A curated, reference-only resource catalog in `src/osint/catalog.ts` spanning:
   - general OSINT directories;
   - passive domain and attack-surface discovery;
   - public web collection;
   - public username-presence checks;
   - local media metadata;
   - authorized mobile-device forensics;
   - defensive threat intelligence;
   - public blockchain explorer data.
2. Registry descriptors label these as `human_resource` / `human_ui`, with unknown cost and read-only side-effect classification. This is a link catalog, not an installed connector.
3. `src/osint/evidence.ts` creates provenance-preserving evidence records, hashes their canonical content with SHA-256, rejects non-HTTPS/local/IP-literal source URLs, bounds excerpts and timestamps, and requires public-only sensitivity.
4. Evidence assessment counts distinct source hostnames and reports low/medium/high heuristic confidence. It never labels a claim fact-verified automatically.
5. Tests cover catalog categories, source URL restrictions, provenance hashing, duplicate-host handling, corroboration and privacy guardrails.

## Catalog references

| Area | Project | Status |
|---|---|---|
| Directory | [Jivoi Awesome OSINT](https://github.com/jivoi/awesome-osint) | Reference only |
| Directory | [OSINT Framework](https://osintframework.com/) | Reference only |
| Collection | [SpiderFoot](https://github.com/smicallef/spiderfoot) | Not installed |
| Domain | [theHarvester](https://github.com/laramies/theHarvester) | Not installed |
| Domain | [OWASP Amass](https://github.com/owasp-amass/amass) | Not installed |
| Domain | [ProjectDiscovery Subfinder](https://github.com/projectdiscovery/subfinder) | Not installed |
| Recon | [Recon-ng](https://github.com/lanmaster53/recon-ng) | Not installed |
| Username | [Sherlock](https://github.com/sherlock-project/sherlock) | Not installed |
| Username | [Maigret](https://github.com/soxoj/maigret) | Not installed |
| Metadata | [ExifTool](https://github.com/exiftool/exiftool) | Not installed |
| Mobile forensics | [MVT](https://github.com/mvt-project/mvt) | Not installed |
| Threat intelligence | [MISP](https://github.com/MISP/MISP) | Not installed |
| Blockchain | [Blockscout](https://github.com/blockscout/blockscout) | Not installed |

## Missing before calling OSINT "complete"

- No live OSINT connector is currently registered for these tools.
- Case/scope control now has an in-memory prototype in `src/osint/cases.ts`: draft -> explicit operator approval -> revoke, expiry, method allowlist, domain allowlist and audit events. Authenticated API routes now expose catalog, case CRUD-style reads, approve/revoke and collection preflight. It is not durable across restarts; audit actor is the shared API-token identity, not an individual user identity.\n- No scheduler or source-specific live adapters.
- No live source retrieval, source freshness monitoring, screenshot/archive capture, or automated evidence preservation.
- No robust independence analysis: distinct hostnames may syndicate the same original report.
- No entity resolution, graph database, timeline builder, geolocation/image verification pipeline, or analyst review UI.
- No blockchain graph engine or wallet-cluster attribution. Public on-chain links are not proof of common ownership.
- No production redaction, retention controls, legal review workflow, or chain-of-custody export.
- No dark-web crawler or market access. Defensive dark-web intelligence is limited to reputable reports and lawful feeds.

## Mandatory operating boundaries

- Start every case with a written purpose, target type, jurisdiction and authorized scope.
- Prefer passive collection and public sources. Active scanning requires explicit asset authorization.
- Username searches are for self-audits, consented work or legitimate public-interest investigations; no identity inference from matching handles.
- Mobile forensics only on owned or explicitly authorized devices.
- Do not acquire or process stolen credentials, private-account data, doxxing material or unlawfully obtained personal data.
- Do not interact with illicit markets, malware or criminal services.
- Keep source URL, access time, observed time, excerpt/hash, analyst notes and uncertainty attached to each claim.
- Require human review before consequential attribution or publication.

## Next implementation slices

1. Persist case/scope approvals and audit events with integrity protection and restart recovery; replace the shared-token actor label with real operator identity when authentication supports it.
2. Passive domain adapter with a strict authorized-domain allowlist.
3. Expand public-source search through the existing Firecrawl connector, subject to API key, grants, cost policy and provider terms; add per-case source capture and citation validation.
4. Local ExifTool integration in a sandboxed worker, after license and runtime review.
5. Blockscout read-only adapter for explicitly selected chains, with per-instance quotas and no wallet identity claims.
6. Evidence graph, timeline and report export after the underlying provenance controls are tested.

The case/scope API performs permission preflight only; it does not collect data or invoke tools. Case state is currently in memory and resets on process restart. No tools in this catalog were installed by this change. No external API, credential, paid service, remote scan or deployment was activated.
