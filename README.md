# Effectory / AI Factory

A modular multi-agent backend. The Meta Brain dispatches a user task to configured providers in parallel, collects their answers, and synthesizes a final response.

## Current providers

- OpenAI / ChatGPT
- Anthropic / Claude
- Google / Gemini
- xAI / Grok
- Muse: reserved adapter slot; provider/API still needs to be identified

A provider is active only when its API key is configured. Labels in the UI do not create live connections.

## Requirements

- Node.js 22+
- API keys for the providers you want to activate

## Run locally

```bash
npm install
cp .env.example .env
# Add provider API keys to .env
npm run dev
```

The server exposes:
- `GET /health`
- `GET /api/agents`
- `POST /api/chat` with JSON body: `{ "message": "your task" }`

## Safety and architecture

- API keys stay in server environment variables. Never put them in browser code or commit them.
- Missing provider keys are reported as inactive; they are not silently simulated.
- Agent calls run concurrently with a timeout.
- The Meta Brain synthesizes the collected responses when OpenAI is configured; otherwise it returns a structured comparison of agent outputs.
- This is an initial backend foundation, not yet a complete production deployment or persistent-memory system.

## Planned integrations

- affectui: agent activity, handoffs, traces and approvals UI
- Motion: interface transitions and interactions
- Motion Canvas: programmatic video/visual explainers

These are separate presentation tools; they do not themselves connect LLM accounts.
