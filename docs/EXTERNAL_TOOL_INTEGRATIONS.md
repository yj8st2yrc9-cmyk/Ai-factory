# External tool integrations

This repository is the TypeScript orchestration core for Effectory. Third-party projects listed in `integrations/external-tools.json` are **catalogued, not installed or executed**.

## Why this is the current integration boundary

The core requires Node.js 22 or newer and is intentionally lightweight. Several requested projects are Python applications, GPU/CUDA SDKs, host kernel drivers, deployment CLIs, or standalone security tools. Copying their source into this repository or adding their dependencies to the core would create incompatible runtimes and unnecessary attack surface.

A project may move from catalog to integration only after all of the following:

1. Pin an exact upstream release or commit.
2. Review the project license and all bundled/dependency licenses.
3. Review maintenance, security advisories, dependency provenance and data handling.
4. Define a narrow adapter contract with timeouts, resource limits and explicit permissions.
5. Keep execution disabled by default until the adapter and its tests pass.
6. Run it in an isolated worker or sandbox where required; never in the main API process.

## Requested repositories

| Project | Intended role | Current disposition |
|---|---|---|
| NVIDIA/SkillSpector | Pre-install static scanning of skills and MCP assets | First candidate for a separate Python security worker; scan before copying or enabling skills |
| NVIDIA/garak | LLM robustness and red-team evaluation | Separate Python assessment worker; only against owned or authorized model endpoints |
| NVIDIA/NemoClaw | Agent sandbox and deployment policy | External control plane; evaluate Agent Configs v1, not the legacy installer branch |
| NVIDIA/cosmos | Physical-AI models and simulation | Separate research workload; model license and compute requirements must be reviewed |
| NVIDIA/TensorRT-LLM | NVIDIA GPU inference | Optional backend only when supported NVIDIA hardware and CUDA are available |
| NVIDIA/cutlass | CUDA kernel development | GPU engineering dependency, not an orchestration runtime dependency |
| NVIDIA/open-gpu-kernel-modules | Linux GPU driver modules | Host administration only; never install from the application pipeline |
| HKUDS/Vibe-Trading | AI market research and trading experiments | Separate service; paper-trading/read-only integration only unless separately authorized |
| openhackai/OpenHack | Source scanning and authorized web-app pentesting | Separate security CLI; pentest scope must be explicit and Docker-isolated; AGPL-3.0 review required |
| openhackai/pentestbench | Vulnerability-discovery benchmark fixtures | Test-only, isolated; never expose intentionally vulnerable fixtures |
| MengTo/Skills | Design and development agent skills | Candidate library; select individual skills, scan, review license, then pin and approve |

## Security boundaries

- OSINT work is limited to public or lawfully accessible sources and defensive threat intelligence.
- No stolen credentials, illicit-market transactions, malware interaction, unauthorized access, or personal-data exposure.
- Security scanning and penetration testing are limited to repositories, systems and targets the operator owns or is explicitly authorized to test.
- Trading integration is non-executing by default. No live orders or brokerage credentials are part of this catalog.
- GPU driver and kernel changes are never performed by Effectory.

## Current status

The catalog does not claim that any external project has been downloaded, installed, configured, or run. The next implementation step is a separate SkillSpector worker, followed by a minimal adapter and CI tests. Other tools remain blocked until their runtime and infrastructure prerequisites are met.
