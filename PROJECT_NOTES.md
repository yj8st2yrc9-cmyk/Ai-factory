# Project notes — skills and specialist capabilities

## Proposed direction: Skill Registry + 3D & Game Studio

The following resources were identified as candidates by the project owner. They are **discovery leads**, not approved dependencies or active integrations.

### Agent skills
- antigravity-awesome-skills — broad agent-skill collection, reportedly including Three.js and game-development workflows.
- Google Skills — candidate official skills for Google products.
- Antigravity Kit — candidate rules, agents and workflows for Antigravity.
- Gemini Skills — candidate skills for Gemini API development.

### 3D and game development
- Three.js — browser-based interactive 3D.
- Three.js Game Skills — candidate gameplay, UI and QA workflows.
- Image Blaster — candidate image-to-3D environment workflow.
- Model Viewer — candidate interactive 3D model and AR viewer.

### Image and concept workflows
- Nano Banana Pro Prompts — prompt collection; verify source, license and actual availability.
- Nano Banana Skills — candidate image workflows and Three.js scene workflows.

### Suggested pipeline
1. Discover the canonical repository or official product page for each resource.
2. Review provenance, license, dependencies, maintenance, security and required permissions.
3. Register it as discovered/reviewed; do not install or execute automatically.
4. Match an approved skill to a task and a compatible, explicitly enabled provider/tool.
5. Run in a sandbox with least privilege; require approval for network, filesystem, secrets or paid operations.
6. Have a separate reviewer validate output and record evidence before Meta Brain accepts it.

### Architecture rules
- A **skill** is task guidance/instructions; a **tool** performs an operation; an **agent** is the model/worker that reasons and executes.
- A collection claiming thousands of skills does not provide thousands of agents or live model connections.
- No repository URLs were supplied with the original list. Do not guess URLs or install packages until canonical sources are verified.
- Keep the zero-cost policy: no paid fallback. Unknown pricing or quota means unavailable until verified.
- Muse remains a reserved adapter slot unless a real adapter is implemented and explicitly allowlisted.
- For Streetize, the future 3D & Game Studio may support interactive scenes and game prototypes, but this note does not authorize external integrations or spending.

## Integration status
All items above are proposals awaiting source verification. No skill or provider is considered installed, connected, enabled or operational merely because it appears in this note.
