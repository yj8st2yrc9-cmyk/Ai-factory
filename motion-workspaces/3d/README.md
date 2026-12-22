# Effectory 3D Asset workspace

An isolated browser workspace using Three.js 0.188.0 (MIT). It supports local GLB/GLTF import, touch/orbit controls, automatic framing, live material editing and local PNG screenshot export.

## Start

From repository root:

```sh
npm run motion:3d:install
npm run motion:3d:studio
```

Open the loopback address printed by Vite (default `http://127.0.0.1:5173`). Choose one `.glb` or `.gltf` file. For a glTF with external resources, select its referenced local `.bin` and texture files in the same file picker. Only selected local companion files are mapped; remote, absolute and unselected external resource URLs are blocked.

## Asset limits

- Exactly one GLB/GLTF model per import.
- Maximum 32 selected files and 50 MiB total.
- Allowed companions: BIN, PNG, JPG/JPEG, WebP and KTX2.
- Maximum 1,000 meshes and 2,000,000 vertices after parsing.
- Duplicate filenames and unsupported extensions are rejected.

These limits reduce accidental memory spikes; they do not make untrusted 3D files risk-free. Import only files you trust.

## Material Studio

The controls update color, metalness and roughness for all compatible MeshStandardMaterial/MeshPhysicalMaterial materials in the imported scene. This changes the in-memory preview only; it does not rewrite or save the original GLB/GLTF asset.

## Build

```sh
npm run motion:3d:build
```

## Privacy and runtime

- Parsing and rendering happen locally in the browser.
- No server upload, external model URL, remote texture, hosted API, cloud compute, GPU rental or paid service is configured.
- The workspace uses Three.js GLTFLoader and OrbitControls; it does not advertise this UI as a background render worker.
- WebGL is required. Device pixel ratio is capped at 1.5 and rendering at 45 FPS.
- Reduced-motion preference disables automatic rotation.

## LUME evaluation

LUME's checked-in package manifest currently identifies `lume@0.3.0-alpha.7` and depends on Three.js `^0.124.0`. It remains deferred until a separate compatibility test can confirm support with the current Three.js workspace.
