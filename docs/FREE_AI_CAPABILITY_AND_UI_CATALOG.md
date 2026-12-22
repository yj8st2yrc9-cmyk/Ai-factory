# Free AI Capability & UI Library Catalog

Updated: 2026-12-22  
Status: owner-supplied discovery list; all entries unverified and disabled.

## Objective: maximum capability at zero recurring software spend

Effectory should reproduce useful *capabilities* of premium products through legal free tiers, open-source software, local models and self-hosted workers where feasible. It cannot legitimately unlock paid-only features, bypass quotas, or turn a consumer subscription into API access. “Free” does not mean unlimited: quotas, trial credits, watermarks, resolution limits, queues, commercial-use restrictions and regional availability must be checked.

A zero-software-subscription target is possible for a subset of workflows, but compute, storage, bandwidth, domains, electricity and hardware may still have costs. Local models require suitable hardware; hosted free tiers may sleep, throttle or change. No paid fallback is permitted by default.

## 1. AI services supplied by the owner

| Service | Capability | Brain | Verification note |
|---|---|---|---|
| [raphael-ai](https://raphael.ai) | image-generation | creative | Free unlimited generation claim unverified |
| [krea-ai](https://krea.ai) | real-time-image-generation | creative | Free quota/model access must be verified |
| [magnific](https://magnific.ai) | image-upscaling | creative | Premium service; no free unlimited assumption |
| [clipdrop](https://clipdrop.co) | image-editing | creative | Free quota and feature limits must be verified |
| [elevenlabs](https://elevenlabs.io) | voice-generation | creative | Voice cloning requires consent and likeness rights; free limits apply |
| [suno](https://suno.com) | music-generation | creative | Free plan and commercial-use rights must be verified |
| [runway](https://runwayml.com) | video-generation | creative | Trial/credits are limited; not free unlimited |
| [kling-ai](https://klingai.kuaishou.com) | video-generation | creative | Regional availability and free credits must be verified |
| [d-id](https://www.d-id.com) | talking-avatar | creative | Trial and usage limits must be verified; consent required |
| [sadtalker](https://sadtalker.ai) | talking-head-open-source | creative | Self-hosting may require GPU; inspect project/license |
| [cursor](https://cursor.com) | ai-code-editor | code | Free quota and model limits; desktop workflow |
| [bolt-new](https://bolt.new) | app-generation | code | Free token/usage limits; deployment may incur costs |
| [v0](https://v0.app) | frontend-generation | code | Free quota and export/deploy conditions must be verified |
| [replit](https://replit.com) | cloud-ide-agent | code | Free compute/agent limits; deployment may be paid |
| [napkin-ai](https://napkin.ai) | infographic-generation | creative | Free plan limits must be verified |
| [gamma](https://gamma.app) | presentation-generation | creative | Free credits/export limits must be verified |
| [notion-ai](https://www.notion.com/product/ai) | writing-knowledge | research | AI features may require paid plan; not assume free |
| [uizard](https://uizard.io) | ui-prototyping | creative | Free project/AI limits must be verified |
| [perplexity](https://www.perplexity.ai) | research-search | research | Free query/model limits; cite and independently verify |
| [phind](https://www.phind.com) | developer-research | code | Availability and free model limits must be verified |
| [otter](https://otter.ai) | meeting-transcription | research | Free monthly transcription cap; consent/privacy requirements |
| [opus](https://opus.pro) | video-clipping | creative | Free export/watermark limits must be verified |
| [poe](https://poe.com) | multi-model-hub | research | Bot/model access quotas; consumer access is not API entitlement |
| [huggingface-spaces](https://huggingface.co/spaces) | open-model-playground | research | Space availability, license and compute sleep/limits vary |
| [remove-bg](https://www.remove.bg) | background-removal | creative | Free preview/export limits; distinguish API pricing |
| [cleanup-pictures](https://cleanup.pictures) | image-inpainting | creative | Resolution/export limits must be verified |
| [deepswap](https://www.deepswap.ai) | face-swap | creative | Consent and identity rights required; do not enable impersonation |
| [musiio](https://musiio.com) | music-tagging | data | Commercial/API access and pricing must be verified |
| [jasper](https://www.jasper.ai) | writing | creative | Free plan claim likely stale; verify current pricing |

## 2. UI libraries and discovery directories supplied by the owner

| Resource | Role | Brain | Verification note |
|---|---|---|---|
| [horizonx](https://horizonx.so) | ui-library | creative | Inspect actual library, license, components and maintenance |
| [affectui](https://affectui.com) | ui-library | creative | Inspect actual library, license, components and maintenance |
| [libraries-dev](https://libraries.dev) | ui-discovery | creative | Directory/discovery source, not necessarily component library |
| [bencho](https://bencho.dev) | ui-library | creative | Inspect actual library, license, components and maintenance |
| [boardui](https://boardui.com) | ui-library | creative | Inspect actual library, license, components and maintenance |
| [beui](https://beui.dev) | ui-library | creative | Inspect actual library, license, components and maintenance |
| [transitions-dev](https://transitions.dev) | motion-ui-library | creative | Inspect package source, license and dependencies |
| [uiarc](https://uiarc.dev) | ui-discovery | creative | Inspect actual library, license, components and maintenance |
| [kobra-systems](https://kobra.systems) | ui-library | creative | Inspect actual library, license, components and maintenance |
| [evilcharts](https://evilcharts.com) | chart-ui-library | creative | Inspect package source, license and dependencies |

## 3. Brain routing

- **Research Brain:** Perplexity, Phind, Hugging Face Spaces, Notion AI (where entitled), Otter (meeting notes only with consent), plus Firecrawl/Exa/Consensus already cataloged.
- **Analyst Brain:** evaluates source quality, output accuracy, quota/cost, commercial rights, and compares outputs; it does not trust a provider's marketing claims.
- **Creative Brain:** Raphael, Krea, Magnific, Clipdrop, ElevenLabs, Suno, Runway, Kling, D-ID, SadTalker, Napkin, Gamma, Uizard, Opus, Remove.bg, Cleanup, Deepswap (restricted to consent-based use), Jasper; UI library discovery and visual regression.
- **Code Brain:** Cursor, Bolt, v0, Replit, Phind, UI package integration, code generation, tests and deployment preparation.
- **Data Brain:** Musiio metadata/tagging and analytics where accessible through a documented API or export.
- **Meta Brain:** dispatches only after capability, policy, budget and adapter preflight. It may ask several eligible tools to generate independent candidates in parallel, then Analyst compares and validates.

## 4. UI design quality workflow

1. Creative Brain researches the ten UI resources and selects patterns that fit the product brief.
2. Analyst checks accessibility, responsiveness, performance, license, maintainability and whether the resource is a real reusable library or only a directory/showcase.
3. Code Brain ports approved patterns into the existing design system; do not paste untrusted scripts or install packages blindly.
4. Visual QA compares screenshots at mobile/tablet/desktop breakpoints and checks keyboard navigation, reduced motion and contrast.
5. Meta Brain accepts only tested artifacts; keep original source attribution and license notices.

## 5. Zero-cost capability strategy

- Prefer permissively licensed open-source tools with local inference when hardware is adequate.
- Prefer official free tiers only after verifying current limits and terms.
- Cache results, batch work, deduplicate requests, route small tasks to small local models, and reserve larger models for tasks that need them.
- Use provider-neutral adapters so one unavailable free tier can be replaced by another *free and authorized* route.
- Maintain a live capability ledger: provider, exact feature, quota, reset period, watermark, commercial rights, API/export availability, data retention, region, last verified date.
- If a task cannot be completed within free quotas, report the limitation or queue it; never silently start a paid trial or charge a card.

## 6. Important legal and safety boundaries

- No bypassing subscriptions, paywalls, API quotas, rate limits, access controls or trial restrictions.
- No voice cloning or talking-avatar generation without permission from the person whose likeness/voice is used.
- No non-consensual face swaps or deceptive impersonation.
- Respect copyright, model licenses, commercial-use terms and platform rules, especially for music and video.
- Do not upload confidential or personal data to third-party services without authorization and a data-handling review.

## 7. Implementation state

Every item is recorded as `discovered_unverified`, `executionState=disabled`, `pricingStatus=unverified`. This is a catalog, not an installed stack. Next implementation step is a capability/adapter preflight and free-tier verification workflow; only then should we implement selected adapters. Full list is machine-readable in `integrations/free-ai-capability-catalog.json`.
