# Effectory Motion Canvas workspace

A separate TypeScript workspace for vector-first motion graphics and explainers. It does not add Motion Canvas dependencies to Effectory's Node orchestration core.

## Start the editor

From the repository root:

```sh
npm run motion:canvas:install
npm run motion:canvas:studio
```

Open the local address printed by Vite (default: http://127.0.0.1:5173). The editor provides timeline preview and the Video Settings panel.

## Export a video

The workspace includes the official `@motion-canvas/ffmpeg` exporter. In the editor, open Video Settings, choose the Video (FFmpeg) exporter, configure frame rate and resolution, then press RENDER. Output is written to the workspace output directory.

This is a local interactive export workflow. The Effectory background worker does not yet automate Motion Canvas editor rendering or claim Motion Canvas jobs.

## Build check

```sh
npm run motion:canvas:build
```

## Current scope

- First sample scene: animated Effectory title card, vector panel, orbit, subtitle and accent line.
- TypeScript + Motion Canvas 3.17.2 packages, pinned rather than floating.
- FFmpeg exporter 1.1.1, installed in this workspace only.
- No hosted rendering, no cloud upload, no API credentials and no paid fallback.
- Automated worker integration is deferred until a supported headless rendering path is implemented and tested end to end.

## Licensing

Motion Canvas core and 2D packages are MIT licensed. The official FFmpeg exporter is MIT licensed. FFmpeg itself has separate build and codec licensing considerations; verify the specific binary/build and intended distribution before shipping generated media commercially.

Official references:
- https://github.com/motion-canvas/motion-canvas
- https://motion-canvas.io/docs/rendering
- https://motion-canvas.io/docs/rendering/video
- https://github.com/motion-canvas/exporters
