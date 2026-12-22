# Effectory 3D Motion workspace

An isolated browser workspace built on Three.js 0.188.0 (MIT). It contains a parametric 3D hero object, physically based materials, lighting, orbit controls, touch/pinch navigation, reduced-motion handling and local PNG screenshot export.

## Start

From repository root:

```sh
npm run motion:3d:install
npm run motion:3d:studio
```

Open the loopback address printed by Vite (default `http://127.0.0.1:5173`). Drag to rotate, pinch/scroll to zoom, reset the camera, toggle auto-rotation or save a PNG locally.

## Build

```sh
npm run motion:3d:build
```

## Performance and safety

- WebGL is required; the page does not silently fall back to a hosted renderer.
- Device pixel ratio is capped at 1.5 and the animation loop is capped at 45 FPS.
- Orbit controls constrain zoom and polar angle; pan is disabled.
- Reduced-motion preference disables automatic rotation.
- Geometry/materials and renderer are disposed when the page unloads.
- No model URLs, remote textures, external API calls, server upload, GPU rental or cloud rendering are configured.

## LUME evaluation

The requested `lume/lume` repository describes a rich CSS3D/WebGL HTML-element toolkit and is MIT licensed. Its checked-in package manifest currently identifies `lume@0.3.0-alpha.7` and depends on an older Three.js line (`^0.124.0`). To avoid introducing a legacy alpha stack into the new workspace, this first 3D slice uses current Three.js directly. LUME remains a candidate for a separate compatibility spike after its package/runtime support is validated; it is not installed here.

## Current limitations

This is a local interactive 3D scene, not yet a product-model viewer or a background render worker. GLTF/GLB import, material configurator, asset pipeline, model optimization and worker transport remain future tasks.
