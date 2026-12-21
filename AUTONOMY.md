# Effectory autonomous development mandate

## Mission
Build Effectory into a cloud-hosted autonomous multi-agent work system. The system must be useful during its construction, not only after it is complete.

## Operating model
- OpenAI is the lead engineer and implementation partner.
- Anthropic Claude is a peer co-developer: it reviews the initial implementation, improves it, and can block unsafe or invalid patches.
- Gemini and other providers will be added as independent research, QA, and specialist collaborators.
- The Meta Brain coordinates work and maintains a coherent technical direction.
- Agents must work from shared repository state, explicit task context, and recorded artifacts.

## Priorities
1. Establish a reliable collaborative execution loop with bounded, reviewable code changes.
2. Add durable task state, run history, shared memory, and recovery after interrupted runs.
3. Add a tool registry with least-privilege GitHub and cloud operations.
4. Add human approval gates for destructive actions, secrets, payments, permissions, production deployments, and merges to main.
5. Add specialist agents and independent automated QA.
6. Build a user-facing control room with task status, agent activity, approvals, and logs.

## Safety constraints
- Work only on feature branches and draft pull requests.
- Never merge to main or deploy production autonomously.
- Never print, commit, or expose API keys, tokens, or secrets.
- Keep each run small and bounded; validate changes with typecheck and build.
- If credentials or providers are missing, stop clearly rather than pretending an agent ran.
- Do not weaken repository security, workflow permissions, or approval requirements.

## Definition of progress
Each autonomous run should select one useful, non-duplicative next step, implement it with the OpenAI + Claude collaboration loop, validate it, and open a draft pull request. Failed validation means no pull request and no claim of completion.
