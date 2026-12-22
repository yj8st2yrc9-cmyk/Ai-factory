# Effectory 2D Motion workspace

An isolated browser workspace combining Anime.js 5 for timed motion, Konva 10 for interactive 2D canvas scenes, and gifenc 1.0.3 for local GIF encoding. These dependencies are not added to Effectory's orchestration core.

## Start

From repository root:

```sh
npm run motion:2d:install
npm run motion:2d:studio
```

Open the loopback address printed by Vite (default `http://127.0.0.1:5173`). Replay the preview or export a small GIF from the browser. The GIF is encoded locally and downloaded by the browser; it is not uploaded.

## GIF safety limits

- 640 × 640 maximum dimensions
- 60 frames maximum
- 20–2000 ms frame delay
- 128 colors by default (up to 256)
- 8 MiB maximum output
- Browser memory and CPU remain bounded by these constraints

gifenc is a low-level GIF encoder and is best suited to flat/vector-style art. The demo uses a deliberately limited palette; photographic/video GIF conversion needs a different quality pipeline.

## Build

```sh
npm run motion:2d:build
```

## Boundaries

- This is a browser-local authoring/export workspace, not a remote renderer.
- The current Effectory background worker does not claim Anime/Konva/GIF jobs.
- No server upload, hosted API, cloud compute, GPU, paid service or automatic install is configured.
- The demo uses a deterministic frame renderer for GIF output; Anime.js drives the interactive live preview.
- Respect reduced-motion preferences when integrating these patterns into production UI.

## Licenses

Anime.js, Konva and gifenc are MIT licensed in their upstream repositories. Pin and review package versions before production updates.
