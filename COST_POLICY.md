# Effectory zero-cost policy

Effectory must not create charges, subscriptions, paid API usage, or automatic upgrades.

## Allowed free services
- GitHub Free private repository and included GitHub Actions minutes.
- Gemini Developer API only on its no-cost tier and only while its free quota is available.
- Cloudflare Workers AI only on the Workers Free allocation (currently 10,000 Neurons/day).
- Free/open-source software and local deterministic logic.

## Hard rules
- Never configure paid billing or automatic top-ups.
- Never fall back to a paid model or paid provider.
- If a free quota is exhausted, stop and wait for its reset; do not retry aggressively.
- Keep Actions runs bounded and infrequent to stay within the GitHub Free monthly allowance.
- Do not use paid OpenAI or Anthropic API calls in the autonomous runtime.
- ChatGPT and Claude consumer subscriptions are not API credentials and must not be automated as a workaround.
- Keep the repository private. Do not make it public to obtain free CI minutes.
- If a provider changes its free tier, disable it until the zero-cost status is re-verified.

## Current autonomous design
- Gemini free API: primary implementation agent.
- Cloudflare Workers AI free allocation: independent peer reviewer.
- GitHub Actions: scheduled ephemeral runner; four runs per day, 10-minute maximum per run.
- Git branch: all autonomous changes go only to `feature/neural-core-v1-synced`; never merge to `main`.
- Tests: typecheck and build must pass before a commit is pushed.
