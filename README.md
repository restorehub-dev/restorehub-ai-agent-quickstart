# Restore Hub: AI agent quickstart

[![CI](https://github.com/restorehub-dev/restorehub-ai-agent-quickstart/actions/workflows/ci.yml/badge.svg)](https://github.com/restorehub-dev/restorehub-ai-agent-quickstart/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

Let an AI agent manage [Restore Hub](https://restorehub.net) safely, two ways:

1. **Claude Code + MCP.** [.mcp.json](.mcp.json) points at `https://mcp.restorehub.net/mcp` with your API key.
   `export RESTOREHUB_API_KEY=rh_...` then run `claude` in this folder.
2. **Your own agent.** [src/agent.js](src/agent.js) is a Claude tool loop with one `restorehub_request` tool,
   wrapped by [src/guard.js](src/guard.js).

## Safe scopes first

Mint a key at https://restorehub.net/dashboard/api-keys with **read scopes only**, for example
`servers:read backups:read members:read analytics:read widget:read`. The agent calls `GET /api/v1/api-keys/me`
on start and warns if the key holds `*` or a destructive scope.

The guard adds a second layer on top of scopes:

- `GET` runs without asking.
- Any write asks the human in the terminal (type `yes`).
- Destructive routes are labeled with their scope (`servers:delete`, `backups:restore`, `members:pull`,
  `templates:apply`, `bots:delete`, `marketplace:payout`, `account:delete`) in the prompt.
- Paths must be relative to `/api/v1` (no absolute URLs, no `..`), so the key never leaves for another host.
- On `403` the model is told to surface `details.requiredScope`, not to route around it (see AGENTS.md refusal policy).

## Run

```bash
cp .env.example .env      # ANTHROPIC_API_KEY, RESTOREHUB_API_KEY (read-only)
npm install
npm start -- "Which of my servers has no backup in the last 7 days?"
npm test                  # guard tests, mocked fetch, no network
```

## Notes

- `@restorehub/sdk` is not published to npm yet, so the guard calls the REST API with `fetch`. Swap in the SDK when it ships; keep the guard.
- MCP mode relies on the key's scopes and Claude Code's own tool approval prompts. The local guard only covers `src/agent.js`.
- Agent playbook: https://restorehub.net/agents.md · OpenAPI: https://api.restorehub.net/api/v1/openapi.json
