# DeepSeek provider evaluation

Status: **documented / catalog-only**. No DeepSeek adapter is registered, no API key is configured, and no provider request was made.

## Current API surface reviewed (2026-12-22)

Official documentation:
- [Models and pricing](https://api-docs.deepseek.com/quick_start/pricing/)
- [Responses API](https://api-docs.deepseek.com/api/create-response/)
- [Chat Completions API](https://api-docs.deepseek.com/api/create-chat-completion/)
- [JSON Output](https://api-docs.deepseek.com/guides/json_mode/)
- [Model safety](https://api-docs.deepseek.com/guides/safety/)
- [Change log](https://api-docs.deepseek.com/updates/)

The current docs identify `deepseek-flash` (V4.1 Flash 1214) and `deepseek-v4-pro`. They document OpenAI-format and Anthropic-format API endpoints, function/tool calls, JSON output, a Responses API, and server-side web search/read-URL features subject to model/protocol support.

## Potential Effectory roles

- Research Brain: synthesis and source comparison.
- Code Brain: code generation and review.
- Data Brain: structured extraction and JSON-schema outputs.
- Meta Brain: optional specialist participant, never a privileged coordinator by default.

## Integration requirements

- Add a dedicated provider adapter and configuration fields only after the user chooses the API model and supplies a key through a secret manager or local environment.
- Validate tool-call arguments against Effectory schemas; model-generated arguments are untrusted.
- Preserve tool-call IDs and provider-specific response blocks correctly for multi-turn Responses API sessions.
- Keep web search and URL reading behind the existing tool permission and cost gates.
- Enable the provider's high safety-check option where suitable, but retain Effectory's own validation and moderation.
- Record token usage, request IDs, latency, failures, retention/data-region assumptions and model version.
- Never put a DeepSeek API key in Git, logs, task history or prompt text.

## Cost and privacy

- The API is token-priced. Do not mark DeepSeek as zero-cost or add it to `EFFECTORY_ZERO_COST_AGENT_IDS` without an explicit, evidence-backed cost policy.
- Provider-side data location, retention and contractual terms must be reviewed before sending Effectory prompts, user files, secrets or business data.
- Start with non-sensitive test prompts and read-only tasks. No financial or destructive tools should be exposed to the model by default.

## Current state

- Documented as a future optional provider.
- Not installed or connected.
- Not added to the runtime agent profile yet.
- No API key, external request, paid usage, deployment or CI secret added.
