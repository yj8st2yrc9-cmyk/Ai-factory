---
name: motion-design
description: Select and apply the right motion, animation, interactive graphics, and video tools from Effectory's 14-repository toolkit. Use when an agent builds animated interfaces, canvas editors, vector scenes, GIFs, explainers, or programmatic videos.
---

# Motion Design Skill

Before writing motion code, read `docs/MOTION_DESIGN_TOOLKIT.md`. It maps the 14 approved reference repositories and their intended runtimes.

## Workflow

1. Identify the output: UI transition, designer-supplied animation playback, interactive 2D/3D scene, GIF, or rendered video.
2. Choose the smallest fitting toolset from the catalog. Do not import several overlapping animation engines by default.
3. Check the target project's framework, package manager, runtime and existing dependencies before proposing installation.
4. Install dependencies only in the frontend or rendering workspace that imports them. Never add browser-only or Python packages to Effectory's Node orchestration core.
5. Preserve accessibility: honor `prefers-reduced-motion`, maintain keyboard/touch interaction, and provide static fallbacks.
6. Keep animations interruptible and performant on mobile. Avoid excessive simultaneous effects, large blocking renders and unnecessary asset payloads.
7. For video tasks, use the official Remotion agent skills where applicable. Install them in the actual agent workspace with `npx skills add remotion-dev/skills`; do not assume they are installed just because this catalog exists.
8. Render/export only when the user explicitly requests the final output. Preview and validate the composition first.
9. Record the chosen library, reason, package version, license review, output format and anything not verified.

## Tool routing

- React agent dashboard: affectUI + Motion.
- After Effects JSON playback: Lottie Web.
- General web timeline/SVG/Canvas animation: Anime.js from the isolated `motion-workspaces/2d` workspace.
- Interactive 2D canvas, design surfaces and drag/transform: Konva from the isolated `motion-workspaces/2d` workspace.
- Lightweight flat/vector GIF export: gifenc from `motion-workspaces/2d`; enforce the workspace frame, dimension and output-size limits. Prefer another encoder for photographic/video GIFs.
- Interactive 2D canvas/editor: Konva; use Two.js when renderer portability matters.
- Rich 3D browser scene and local GLB/GLTF product preview: Three.js from `motion-workspaces/3d`. Import one model plus explicitly selected local companion assets only; respect file/mesh/vertex bounds. Material controls edit the preview, not the source file. LUME remains deferred pending compatibility validation.
- TypeScript vector explainers and timeline-based motion graphics: Motion Canvas workspace at `motion-workspaces/motion-canvas`; render through its editor Video Settings until a tested headless bridge exists.
- React-based programmatic video: Remotion + Remotion skills.
- Mathematical/scientific animation: Manim.
- GIF encoding from rendered frames: gifenc.
- Numeric interpolation: Ola or Shifty when a higher-level framework is unsuitable.
- TweenJS: compatibility or existing CreateJS projects.

## Guardrails

- Do not add all catalog packages at once.
- Do not claim a package, skill, runtime, renderer or license is installed/verified until checked in the target workspace.
- No network, provider API, paid render or deployment without explicit authorization.
