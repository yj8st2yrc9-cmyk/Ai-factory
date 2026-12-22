# Effectory — local Remotion worker

Status: first Remotion adapter implementation; installation and a real video render must be performed on an owner-controlled machine.

## What is included

- An isolated Remotion workspace under `motion-workspaces/remotion`; it does not add React or Remotion dependencies to the Effectory orchestration core.
- A sample `EffectoryIntro` composition (animated title, subtitle and progress accent).
- A worker adapter that invokes the locally installed Remotion CLI without a shell command string, passes bounded dimensions/FPS/frame count, caps concurrency at 2, renews its job lease, and verifies the local output file and byte limit.
- MP4 (H.264) and WebM (VP8) output. GIF and image-sequence output are not enabled by this adapter yet.
- A fixed composition ID; no user-supplied shell commands, entry points or output paths are accepted.

## Install on the render machine

From the repository root, run:

```sh
npm run motion:remotion:install
```

This installs the pinned Remotion workspace dependencies. The first render may also require Remotion's supported browser runtime to be downloaded locally. Neither installation nor browser download happens automatically from Effectory or CI.

Start the Effectory API with `EFFECTORY_API_TOKEN` configured, then start the worker in another terminal:

```sh
EFFECTORY_API_TOKEN='your-local-token' npm run motion:worker
```

Optional environment variables:

- `MOTION_API_URL` — defaults to `http://127.0.0.1:3000`.
- `MOTION_WORKER_ID` — defaults to a process-specific local ID.
- `MOTION_OUTPUT_DIR` — defaults to `./motion-output`.
- `MOTION_POLL_INTERVAL_MS` — defaults to 3000 ms.
- `MOTION_REMOTION_WORKSPACE` — defaults to `./motion-workspaces/remotion`.

Create a job with `engine: "remotion"` and `outputFormat: "mp4"` or `"webm"`. The first composition renders the static sample title card. Project IDs are metadata only; the worker does not yet load arbitrary project assets or generate compositions from prompts.

## Cost and licensing boundary

Rendering is local; this adapter calls no hosted rendering service and does not add an Effectory API credit or cloud GPU. The Remotion source is source-available under Remotion's proprietary license, not OSI open source. Remotion currently says individuals and teams of up to three people qualify for its Free License, including automated local renders; other organizations may require a paid Company License. Confirm eligibility before production or team expansion. Official license FAQ: https://www.remotion.dev/docs/license/faq

No paid license, account, cloud rendering, or remote artifact upload is configured by this change.

## Current limitations

- The Effectory job ledger is still in-memory. Restarting the API loses queued jobs.
- Output files remain on the worker's local disk; the API stores metadata only.
- Rendering is bounded by the job contract (up to 3840px, 60 FPS, 300 seconds, 18,000 frames and 500 MiB output), an 8-minute worker render timeout, and two CLI render threads.
- The worker currently renders one built-in composition, not arbitrary uploaded projects.
- Windows command-launch behavior and a real host render still require platform-level verification. CI validates command construction and routing, not actual browser/FFmpeg rendering.

## Official Remotion references

- CLI render: https://www.remotion.dev/docs/cli/render
- Entry point: https://www.remotion.dev/docs/terminology/entry-point
- License FAQ: https://www.remotion.dev/docs/license/faq
