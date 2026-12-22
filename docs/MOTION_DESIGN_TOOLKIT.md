# Effectory Motion Design Toolkit

Last reviewed: 2026-12-22

This catalog makes the 14 requested repositories discoverable to Effectory's coding and creative agents. It is a selection guide, not a requirement to load every library into every project.

## Repository catalog

| # | Repository | Best use | Integration form | Recommendation |
|---:|---|---|---|---|
| 1 | [flohoeller/affectui](https://github.com/flohoeller/affectui) | React UI for agent runs, tool calls, traces, handoffs, approvals and dashboards | Copy selected shadcn registry components into a React frontend | High priority when building Effectory's operator dashboard; React 19 frontend required |
| 2 | [airbnb/lottie-web](https://github.com/airbnb/lottie-web) | Playback of designer-authored After Effects/Bodymovin JSON animations | Browser runtime dependency plus .json animation assets | Use for polished lightweight decorative/brand animations; not an animation authoring tool |
| 3 | [motion-canvas/motion-canvas](https://github.com/motion-canvas/motion-canvas) | Programmatic TypeScript explainer and vector animations with real-time preview | Separate Motion Canvas project/toolchain | Strong choice for explainers and visual demonstrations |
| 4 | [juliangarnier/anime](https://github.com/juliangarnier/anime) | Timeline-based animation across CSS, SVG, HTML, Canvas and WebGL/WebGPU objects | npm package `animejs` | Good general-purpose timeline option; avoid stacking it with several competing tween engines |
| 5 | [mattdesl/gifenc](https://github.com/mattdesl/gifenc) | Encoding frame buffers into animated GIFs | Node/browser npm package `gifenc` | Optional export utility for simple, flat/vector GIFs; not a video encoder |
| 6 | [remotion-dev/skills](https://github.com/remotion-dev/skills) | Agent instructions for creating, editing, previewing and rendering React-based videos | Install with `npx skills add remotion-dev/skills` inside a Remotion-capable agent workspace | Highest priority agent skill for video tasks; read Remotion licensing before commercial rendering |
| 7 | [konvajs/konva](https://github.com/konvajs/konva) | Interactive 2D canvas scene graphs, drag/drop, editors and diagrams | npm package `konva`; React apps may use `react-konva` | Preferred for interactive canvas editors and manipulation tools |
| 8 | [franciscop/ola](https://github.com/franciscop/ola) | Smooth interpolation of numeric values | npm package `ola` | Tiny focused utility; use for numeric smoothing, not as the main UI animation framework |
| 9 | [motiondivision/motion](https://github.com/motiondivision/motion) | React/JavaScript UI transitions, gestures, layout and spring animation | npm package `motion` | Default first choice for a React dashboard's UI motion and interaction |
| 10 | [jonobr1/two.js](https://github.com/jonobr1/two.js) | Renderer-agnostic 2D vector drawing across SVG, Canvas and WebGL | npm package `two.js` | Use when the same 2D scene should support multiple renderers |
| 11 | [lume/lume](https://github.com/lume/lume) | Rich interactive 2D/3D web experiences using HTML elements and WebGL/CSS3D | npm package `lume` and browser graphics stack | Specialized option for 3D/immersive web scenes; assess device performance first |
| 12 | [ManimCommunity/manim](https://github.com/ManimCommunity/manim) | Mathematical, scientific and algorithmic explanatory animation | Python package/toolchain, typically isolated from the Node runtime | Use for math/technical explainers; requires Python and rendering dependencies |
| 13 | [CreateJS/TweenJS](https://github.com/CreateJS/TweenJS) | Chained property tweens, waits and callbacks | Browser JavaScript library | Legacy/targeted compatibility option; do not select by default for new React UI |
| 14 | [jeremyckahn/shifty](https://github.com/jeremyckahn/shifty) | Low-level TypeScript tweening, lifecycle hooks and Promise control | npm package `shifty` | Use when a low-level tween engine is needed; otherwise prefer Motion |

## Agent selection policy

1. **Agent UI / operator dashboard:** start with affectUI components; use Motion for transitions, gestures and spring motion.
2. **Designer-provided animation asset:** use Lottie Web to play the supplied JSON asset.
3. **Interactive 2D editor / canvas:** choose Konva first. Choose Two.js only when renderer portability is a real requirement.
4. **3D / immersive browser scene:** evaluate LUME as a separate specialized frontend.
5. **Programmatic video:** use Remotion and its official agent skills for React-based compositions; use Motion Canvas for TypeScript vector explainers; use Manim for math/science-heavy visuals.
6. **GIF output:** use gifenc only after frames are rendered and GIF is the requested output format.
7. **Fine-grained numeric interpolation:** use Ola or Shifty only where the main animation framework does not fit. TweenJS is a compatibility/special-case option; Anime.js is a general timeline alternative.

## Integration rules

- Do not install all 14 as dependencies in Effectory's orchestration core. They target different runtimes (React/browser, Node, Python, video rendering) and overlap in animation responsibilities.
- Keep the orchestration core runtime lean. Install a package only inside the frontend/video worker that actually imports it.
- Treat Remotion skills as agent instructions, not as a runtime dependency. The documented CLI command is `npx skills add remotion-dev/skills`; it has not been executed in this repository.
- Do not render videos, download large assets, invoke provider APIs, deploy, or incur paid usage unless the user explicitly requests that specific operation.
- Respect `prefers-reduced-motion`, provide non-animated fallbacks, avoid animation that blocks interaction, and test touch performance on mobile.
- Before commercial use, verify the current license and any paid/commercial terms for the exact repository, package and service. Do not infer that every repository has identical terms.
- Record the package, version, runtime, license check and reason whenever a project opts into an actual dependency.

## Current installation status

- Added this catalog and the `motion-design` agent skill to the Effectory repository.
- No npm/Python dependencies were added to the orchestration core because it has no React/video frontend workspace and none of these libraries are imported by the core.
- No external repository was cloned or vendored into the project.
- Remotion's official skills CLI was documented but not run; it should be installed in the agent workspace that will actually create Remotion videos.
