# Architecture

Last updated 4 Dec 2026. Describes what exists today and the target. Anything marked **planned** is not built.

## Business rules the system must keep
- Client: Kaushal Kumar, SEBI Registered Research Analyst, KK Stock Trading Research (INH000031587).
- Brokers from the Excel database are approached **as individual traders / potential customers**: introduce the research service, answer general FAQs, gauge interest, book a call with Kaushal, escalate anything else.
- **No automated talk about partnerships, commissions or distribution.** Any such question goes to Kaushal. The purpose of the outreach is never disguised.
- The bot **only sends pre-approved text**. It never writes investment advice, names stocks as recommendations, promises returns or personalises advice. Unsupported questions go to a human.
- Real broker data, chat logs, tokens and dashboard links never go into Git (`.gitignore` covers `data/`, `exports/`, `*.csv` except `knowledge/`, `.env`).

## Today (n8n Cloud trial, `candlesticks.app.n8n.cloud`)
```
Telegram user ──► Telegram Trigger ──► [1 Read]  kk_contacts (opt-out), kk_faqs (answers)
                                       [2 Route] t3-route.js: button / greeting / keyword match / STOP / hand-off / slots
                                        ├─► Telegram reply (menu, slot buttons or plain)
                                        ├─► kk_contacts  (STOP on/off)
                                        ├─► Alert Manish (Telegram: hand-off 🔔, booking 📅)
                                        ├─► kk_bookings  (call requests)
                                        └─► kk_chat_log  (every message)

Browser ──► Dashboard webhook (secret link) ──► reads the 4 tables ──► HTML control room
        ──► Action webhook ──► confirm / cancel / done / reply / handled ──► table update + Telegram message to the lead

Manual click ──► Outreach (dev): TEST brokers → .xlsx → Read xlsx → one item per broker   (not active, sends nothing)
```

| n8n workflow | id | State |
|---|---|---|
| KK bot T3 - Booking + chat log (DRAFT answers) | `pcJZgD9Phn5ipV0T` | active (the live bot; T1→T2→T3 grew in this one workflow) |
| KK bot dashboard (control room) | `Ccx6KX9AX1qExr01` | active |
| KK - Outbound Broker Outreach (Development) | `tWEhZAVweZsQYiSU` | inactive, manual only |
| Slice 0 - Telegram echo | `ywMfJfBnRvwouBIq` | inactive |

| n8n Data table | Holds | In Git? |
|---|---|---|
| `kk_faqs` | 10 answers + hand-off, keywords, priority, DRAFT/APPROVED | source is `knowledge/faqs.csv` |
| `kk_contacts` | chat_id → opted_out | no (personal data) |
| `kk_bookings` | call requests and their status | no |
| `kk_chat_log` | every message, matched answer, handled, team_reply | no |

Where Claude fits: Claude **builds and changes** the workflows through the n8n MCP. There is **no LLM in the running bot**; replies are chosen by buttons and keyword matching. (The original plan's "Claude for intent labels only" is still a later option, not built.)

### What the repo holds for each workflow
| Workflow | In `workflows/` | Gap |
|---|---|---|
| Bot | `t1-start-and-buttons.json` + `.sdk.ts` (T1), then `t2-update-ops.json`, `t3-update-ops.json` (changes applied on top), `t2-route.js`, `t3-route.js` (current Route code) | **no single full export of the current T3 workflow** |
| Dashboard | `dashboard.sdk.ts` (v1), `dashboard-v2-ops.json` (v2 changes), `dashboard-page.js`, `dashboard-action.js` | **no single full export of v2** |
| Outreach | `outreach-m1.sdk.ts` (full, matches n8n) | none |

Full exports of the live bot and dashboard were saved on 4 Dec as `bot-t3-live.json` and `dashboard-live.json` (secret dashboard path replaced), so both can be re-created locally.

## Self-hosted n8n on Windows (running since 4 Dec; tunnel planned)
```
Windows 11
 └─ Docker Desktop (WSL 2 backend, context desktop-linux)
     └─ docker compose project "kk"
         ├─ n8n Community Edition   port bound to 127.0.0.1:5678 only
         │    └─ volume n8n_data     (workflows, credentials, Data tables, executions)
         │    └─ ./data mounted read-only at /files/brokers (broker Excel)
         └─ PostgreSQL              only when needed (see below)
 └─ Claude Code ──MCP──► local n8n (http://localhost:5678)
 └─ Tunnel (planned) ──► public HTTPS for webhook paths only (Telegram, WhatsApp, dashboard)
```

Decisions and constraints:
- **Storage:** start with n8n's default SQLite inside the `n8n_data` named volume; it survives restarts and `docker compose down`. Move to PostgreSQL when prospect/outreach data grows or needs proper querying and backups (Phase 4–6), not before.
- **Secrets:** `N8N_ENCRYPTION_KEY` and any DB password in a local `.env` (already git-ignored). Losing the key makes saved credentials unreadable, so back it up outside the repo. API tokens (Telegram, Meta) live only in n8n credentials.
- **Access:** editor reachable only on `localhost`; owner account with a strong password created on first start. Nothing published to the internet except webhook paths through the tunnel.
- **Webhooks need a public HTTPS address.** Telegram, the Meta WhatsApp webhook and the dashboard links cannot reach `localhost`. A tunnel (e.g. Cloudflare Tunnel or ngrok) plus n8n's `WEBHOOK_URL` setting solves this. Until then the local bot can only be tested with manual runs and pinned data.
- **The PC must be on.** Self-hosted on a laptop means the bot and webhooks are down whenever it sleeps or is off. Fine for development; production needs an always-on machine or a small server (decide in Phase 10).
- **MCP:** Claude must keep managing n8n through MCP. Verified 4 Dec: n8n 3.4.4 self-hosted offers instance-level MCP; Claude Code connects as `n8n-local` (`scripts/add-local-n8n-mcp.ps1`).
- **Moving from Cloud:** workflows are re-created locally from the repo; credentials (Telegram token) are re-entered by Manish; `kk_faqs` is rebuilt from `knowledge/faqs.csv`. Test rows in the other tables are not migrated.
- **Telegram:** only one place can receive a bot's updates. Before the local bot goes live, the cloud bot workflow must be switched off (or a second test bot used).

## Target: channels (planned)
```
OUTBOUND  Excel → read → one item per broker → eligibility (consent, duplicates, STOP, invalid numbers)
          → personalise approved template → [simulate | WhatsApp Cloud API] → outreach status per prospect

INBOUND   WhatsApp → Meta webhook → n8n → normalise to a common message shape
          → same Route logic as the Telegram bot (FAQ, STOP, booking, hand-off, partnership → Kaushal)
          → reply via WhatsApp → same tables and dashboard
```
- Outbound and inbound stay separate workflows; they share the prospect/contact store.
- The Route code is reused by feeding it a channel-neutral message (`channel, user_id, name, text, button_id`) instead of a raw Telegram update; only the trigger and the "send" nodes differ per channel.
- Official WhatsApp Cloud API only, no WhatsApp Web automation. First-contact messages must be approved Marketing templates; free-form replies only inside the 24-hour window after the person writes.

See `docs/roadmap.md` for the phase plan and `docs/outreach.md` for the outbound workflow.
