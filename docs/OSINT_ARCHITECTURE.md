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

## Local records and reports

All routes under `/api/osint` require the server bearer token and send `Cache-Control: no-store`. The audit actor is the shared token identity. Use this service with a single trusted operator.

By default records live only in memory. Set `EFFECTORY_OSINT_STORE_PATH=.effectory/cases.jsonl` on a private persistent volume for restart recovery. Use a separate path from `EFFECTORY_TASK_STORE_PATH`. Open only one writing process per file. File permissions are 0600 on creation and append. The journal stores **plaintext** case details, approval history, URLs and public excerpts. Omit secrets, signed URLs and personal data. Protect backups too.

| Route relative to `/api/osint` | Purpose |
| --- | --- |
| `POST /cases` | Submit a draft including its ID, purpose, scope, authorization reference and expiry. |
| `GET /cases` or `GET /cases/:caseId` | List cases or read a case and its audit history. |
| `POST /cases/:caseId/approve` | Explicitly approve an unexpired draft. |
| `POST /cases/:caseId/collection-check` | Check method and domain scope without contacting a source. |
| `POST /cases/:caseId/evidence` | Add one public record from an approved HTTPS domain or its subdomains. |
| `GET /cases/:caseId/evidence` | Read previously submitted evidence. |
| `GET /cases/:caseId/report` | Build a cited JSON report with a timeline and source limitations. |
| `POST /cases/:caseId/revoke` | Supply a reason to block new entries. Older evidence remains readable. |

For a case approved for `passive_public_web` and `example.org`, submit a record like this example to the evidence route.

```json
{
  "claim": "A maintenance notice was published",
  "sourceName": "Service status",
  "sourceUrl": "https://status.example.org/notice",
  "sourceType": "official",
  "observedAt": "2026-12-22T09:00:00Z",
  "retrievedAt": "2026-12-22T09:05:00Z",
  "excerpt": "Planned maintenance on Monday.",
  "sensitivity": "public"
}
```

The path determines the case. The server derives the host, hash and evidence ID. A repeated canonical record yields HTTP 409. An out-of-scope source yields HTTP 403. The caller supplies the source and timestamps. Effectory makes no network call and cannot verify that the excerpt is accurate.

On reload, the service checks the SHA-256 chain and replays the transitions into temporary state before exposing any records. A corrupt or incomplete journal blocks reads and writes with HTTP 503. Stop the writer, keep the original file and restore a verified backup before retrying. Hash chaining cannot detect replacement of the entire journal or loss of a valid suffix without an external checkpoint. The journal is intended for bounded datasets and loads into memory.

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
- No individual identities or separate approver roles. The authenticated operator can both submit and approve a draft.
- No scheduler or source-specific live adapters.
- No live source retrieval, source freshness monitoring, screenshot/archive capture, or automated evidence preservation.
- No robust independence analysis: distinct hostnames may syndicate the same original report.
- No entity resolution, graph database, geolocation/image verification pipeline, or analyst review UI.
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

1. Add distinct identities for submitters and approvers, plus retention controls.
2. Passive domain adapter with a strict authorized-domain allowlist.
3. Expand public-source search through the existing Firecrawl connector, subject to API key, grants, cost policy and provider terms; add per-case source capture and citation validation.
4. Local ExifTool integration in a sandboxed worker, after license and runtime review.
5. Blockscout read-only adapter for explicitly selected chains, with per-instance quotas and no wallet identity claims.
6. Analyst review of timelines and report exports with independent source checks.

The case and evidence routes only process data supplied by the authenticated operator. No catalog tool, paid API or deployment is activated by these routes.


## Data Intelligence expansion — owner-supplied reference set

The owner supplied a 100-tool landscape grouped into ten categories. It is registered in `src/osint/data-tools.ts` and surfaced through the universal registry as `human_resource` / `human_ui` entries. These are discovery references only, not active connectors.

### data-analytics
1. Google Analytics; 2. Mixpanel; 3. Amplitude; 4. PostHog; 5. Heap; 6. Pendo; 7. Matomo; 8. Plausible; 9. Fathom Analytics; 10. Microsoft Clarity

### business-intelligence
1. Tableau; 2. Power BI; 3. Looker; 4. Metabase; 5. Apache Superset; 6. Redash; 7. Qlik Sense; 8. Sigma Computing; 9. Mode; 10. ThoughtSpot

### data-warehousing
1. Snowflake; 2. BigQuery; 3. Amazon Redshift; 4. Databricks; 5. ClickHouse; 6. MotherDuck; 7. DuckDB; 8. Firebolt; 9. Teradata; 10. Vertica

### data-engineering
1. Apache Airflow; 2. Dagster; 3. Prefect; 4. dbt; 5. Airbyte; 6. Fivetran; 7. Meltano; 8. Estuary; 9. Estuary Flow; 10. Apache NiFi

### data-processing
1. Apache Spark; 2. Apache Flink; 3. Apache Kafka; 4. Apache Beam; 5. Polars; 6. Pandas; 7. Dask; 8. Ray; 9. Vaex; 10. DuckDB

### data-visualization
1. Observable; 2. Plotly; 3. Grafana; 4. Vega-Lite; 5. Apache ECharts; 6. D3.js; 7. Chart.js; 8. Datawrapper; 9. Flourish; 10. RAWGraphs

### data-science-ml
1. Jupyter; 2. Google Colab; 3. Kaggle; 4. MLflow; 5. Weights & Biases; 6. Comet; 7. H2O.ai; 8. Dataiku; 9. KNIME; 10. Orange

### web-data-research
1. Oxylabs; 2. Bright Data; 3. Apify; 4. Diffbot; 5. Firecrawl; 6. Exa; 7. Tavily; 8. SerpApi; 9. ScrapingBee; 10. DataForSEO

### databases
1. PostgreSQL; 2. MySQL; 3. MongoDB; 4. Redis; 5. Elasticsearch; 6. OpenSearch; 7. MariaDB; 8. CockroachDB; 9. Supabase; 10. Neon

### data-quality-governance
1. Great Expectations; 2. Soda; 3. Monte Carlo; 4. Elementary; 5. OpenMetadata; 6. DataHub; 7. Atlan; 8. Collibra; 9. Informatica; 10. Bigeye

### Design research resources
- [sceneai.art](https://sceneai.art) — AI prompt library.
- [land-book.com](https://land-book.com) — landing-page inspiration.
- [60fps.design](https://60fps.design) — UI animation references.
- [recent.design](https://recent.design) — web design gallery.
- [landdding.com](https://landdding.com) — landing-page inspiration.

### Integration and evidence policy
- Use Firecrawl as the existing connector candidate for public-web search/scraping, subject to configured credentials, explicit grants, cost policy and provider terms.
- Exa, Tavily, Bright Data, Oxylabs, Apify and the other listed services remain unconnected until individually reviewed and implemented behind narrow adapters.
- Analytics, BI and database products may process personal or sensitive data; only use data with a lawful basis, purpose limitation, minimization, retention controls and appropriate access rights.
- Catalog registration never grants permission to crawl a domain, access an account, process personal data, or invoke a paid API.
- Treat vendor pricing, quotas, availability, regions and retention as unknown until verified from current official documentation.
- The image reference is documented as an owner-provided source asset; the binary image will be committed separately if the repository upload path supports it.

## Registry wiring and operating model — 2026-12-22

- The 100-item Data Intelligence catalog is registered in the universal registry as `human_resource` / `human_ui` entries. Every entry remains explicitly unconfigured, disabled, read-only and non-executable until a separate provider adapter passes review and tests.
- OSINT discovery and evidence handling remain distinct from analytics infrastructure: Firecrawl is the existing narrow search/scrape adapter candidate; Exa, Tavily, Oxylabs, Bright Data, Apify, Diffbot, SerpApi, ScrapingBee and DataForSEO are catalog references only.
- Analytics, BI, warehouse, processing, visualization, ML, database and governance products are optional downstream capabilities. Do not send OSINT case data to them without a documented purpose, lawful basis, minimization, retention policy and operator authorization.
- Suggested pipeline: scoped public-source discovery -> source capture and provenance -> normalization/deduplication -> independent corroboration -> analyst review -> optional analytics/visualization -> cited report.
- Never infer identity from a matching username, domain, image, device identifier, wallet cluster or correlated dataset. Record uncertainty and source independence limitations.

### Owner-provided image reference

- Source filename: `IMG_0347(1).webp`
- Format: WebP; 151,754 bytes; owner-supplied visual reference for the 100-tool landscape.
- Intended repository asset path: `docs/assets/data-analytics-tools-reference.webp`.
- The source binary is not yet committed. This note preserves its provenance and target path; it must not be represented as an uploaded repository asset until the binary commit is verified.



## Evidence report and timeline builder — 2026-12-23

- Added `src/osint/report.ts`, a deterministic report builder over already captured evidence records.
- Reports are scoped to one case, deduplicate identical content hashes while retaining the original evidence count, group exact claim text with evidence references, preserve source URLs/hashes and source types, and build a chronological timeline with separate observed/retrieved events.
- The report lists source hosts and explicit limitations. Hostname diversity remains a weak independence heuristic; contradictory statements remain separate claims for analyst review.
- This module performs no network access, source collection, entity resolution, identity attribution, geolocation verification or automated truth determination. It does not claim that OSINT is complete.
- Added tests for case isolation, deduplication, source traceability, timeline ordering, contradictory-claim preservation and input validation.
