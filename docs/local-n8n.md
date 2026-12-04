# Local n8n (Docker)

Phase 2 of `roadmap.md`. n8n Community Edition runs in Docker Desktop on Manish's PC. Set up 4 Dec 2026.

## What runs
- Container `kk-n8n`, image `docker.n8n.io/n8nio/n8n:3.4.4` (pinned with `N8N_VERSION` in `.env`).
- Editor: http://localhost:5678, bound to `127.0.0.1` only.
- Data: named volume `kk_n8n_data` (workflows, credentials, Data tables, executions). Survives `docker compose down`.
- Broker Excel: `data/` mounted **read-only** at `/files/brokers`; file nodes are restricted to that folder (Phase 3).
- Timezone Asia/Kolkata; telemetry off; Code nodes cannot read environment variables.

## Start / stop
```
docker compose up -d
docker compose down
docker compose logs -f n8n
```

## Secrets
- `.env` (git-ignored) holds `N8N_ENCRYPTION_KEY` and `N8N_VERSION`. Template: `.env.example`.
- **Back up the encryption key outside the repo** (password manager). Without it, saved credentials cannot be read.
- Telegram and Meta tokens go into n8n credentials only.

## Claude Code over MCP
In n8n: Settings > Instance level MCP > Connect, copy URL and token, then run:
```
powershell -ExecutionPolicy Bypass -File scripts\add-local-n8n-mcp.ps1
```
The server appears in Claude Code as `n8n-local`. Checked 4 Dec: Claude created the outreach workflow (`MDUSHvS0i6TL4HKy`) and ran it (execution 1, 3 items).

## Upgrading n8n
Change `N8N_VERSION` in `.env`, then `docker compose pull` and `docker compose up -d`. Back up the volume first.

## Not done yet (roadmap Phase 2, step 5)
- Tunnel + `WEBHOOK_URL` so Telegram / WhatsApp / dashboard can reach n8n.
- Telegram credential, `kk_faqs` rebuilt from `knowledge/faqs.csv`, bot and dashboard imported from `workflows/*-live.json`.
- Switch the cloud bot off before the local one receives Telegram updates.
