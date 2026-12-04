# Roadmap

Agreed order, 4 Dec 2026. Each phase needs Manish's approval before it starts. Status words: **done** (built and tested), **partly**, **not started**.

| # | Phase | Status |
|---|---|---|
| 1 | Existing Telegram bot | done (prototype on n8n Cloud) |
| 2 | Local infrastructure (Docker + n8n) | partly (steps 0–4 done 4 Dec; tunnel and bot move left) |
| 3 | Real Excel integration | partly |
| 4 | Prospect processing | not started |
| 5 | Message personalisation | not started |
| 6 | Outreach simulation | not started |
| 7 | Inbound conversation integration | not started (logic exists, Telegram only) |
| 8 | WhatsApp test integration | not started |
| 9 | End-to-end testing | not started |
| 10 | Production readiness | not started |

## 1. Existing Telegram bot: done
Built 23–26 Nov, all tested by Manish in Telegram (details in `t1-setup.md`, `t2-setup.md`, `t3-setup.md`, `dashboard.md`):
- `/start` opening message (Version A) + 6 buttons; 10 FAQ answers + hand-off, all **DRAFT** until Kaushal and compliance approve.
- Keyword matching for typed text (incl. Hinglish and misspellings), advice refusal, guarantee answer.
- STOP remembered until `/start`; STOP words count only as the whole message.
- Hand-off and booking alerts to Manish's Telegram.
- Demo call slots → `kk_bookings`; every message → `kk_chat_log`.
- Dashboard with confirm / cancel / done / reply / handled buttons.
- Local tests: `scripts/test_t2_route.js`, `test_t3_route.js`, `test_dashboard.js`.

Open items: typed "I want to book a call" not re-tested on 26 Nov; demo to Kaushal (old T4) and the `[ ]` gap in F05 (fees); a stale test booking (row 2, `requested`) in `kk_bookings`; slots are demo times; same slot can be double-booked; Telegram can deliver an update twice.

## 2. Local infrastructure: partly
Steps 0–4 done 4 Dec 2026 (setup and checks in `local-n8n.md`). Step 5 is left.

0. Done. **Before the Cloud trial ends:** save a full export of the live bot and dashboard workflows into `workflows/` (secret dashboard path replaced), so they can be re-created locally. Today only T1 + change sets exist for them (see `architecture.md`).
1. Done. `docker-compose.yml` for n8n Community Edition: named volume, port on `127.0.0.1` only, timezone Asia/Kolkata, encryption key from `.env`.
2. Done (n8n 3.4.4, container `kk-n8n`). Start it, create the owner account, open `http://localhost:5678`.
3. Done (MCP server `n8n-local`, instance-level MCP works on self-hosted). Connect Claude Code to the local n8n through MCP; verify by creating and running a test workflow.
4. Done. Re-create the outreach workflow locally and re-run its test (3 items): local workflow `MDUSHvS0i6TL4HKy`, execution 1, 3 items, rows 2–4.
5. **Not started.** Later in the phase or when the bot moves: tunnel for webhooks (`WEBHOOK_URL`), re-enter the Telegram credential, rebuild `kk_faqs` from `knowledge/faqs.csv`, switch the cloud bot off.
PostgreSQL: not in this phase unless needed.

## 3. Real Excel integration: partly
Done: xlsx reader proven on a generated test file (3 rows → 3 items, columns kept). The broker file has been inspected (counts only): 453 brokers, columns `Broker Name, Name, Address, City, State, pin code, Number, Emails, Status`.
Remaining:
- Decide how n8n gets the file. With local n8n the simplest is mounting the local `data/` folder read-only into the container; Google Drive was the plan for n8n Cloud. **Manish decides.**
- Point the reader at the right sheet (`Brokers`), validate required fields (Name, Number), flag missing / invalid values without changing the source.
- Note: `data/Filter Data.xlsx` is a working copy that was reduced to one tab on 26 Nov at Manish's request; Manish keeps the original 3-tab file separately. From now on the source file is only read.

## 4. Prospect processing: not started
- Normalise numbers to `+91XXXXXXXXXX` in new fields (source stays as is); flag the 1 empty number and non-10-digit values.
- Mark duplicates (30 repeated numbers in the current file) so each number is contacted once.
- Prospect store (n8n Data table first, PostgreSQL if needed): one row per number with prospect status, **consent status**, STOP status, source row.
- Exclude ineligible contacts: no consent record, opted out, invalid number, duplicate.
- Decide who is in scope (all, by city, the 37 `P1` rows).

## 5. Message personalisation: not started
- Store the approved introduction message as the template (today: `knowledge/opening_message.md`, Version A, DRAFT, variable `{{1}}` = first name).
- Fill `{{1}}` from `Name`, with a safe fallback when missing; no other wording changes without approval.
- Generate previews per prospect; check length, variables filled, disclaimer and STOP line present.
- No sending.

## 6. Outreach simulation: not started
- Fake send step returning synthetic message ids; simulated sent / delivered / read / failed.
- Retry rules, no duplicate sends (idempotency key per prospect + template), full history per prospect.

## 7. Inbound conversation integration: not started
Reuse the bot: Route logic, `kk_faqs`, STOP, booking, hand-off, chat log, dashboard. New work: a channel-neutral message shape, a WhatsApp adapter, keying contacts by phone number, and a **partnership / commission route to Kaushal** (no such route exists today; those questions currently fall to the general hand-off, which alerts Manish).

## 8. WhatsApp test integration: not started
Meta developer app, test Phone Number ID and token (in n8n credentials only), webhook verification, template test, inbound and status events. Needs the public HTTPS webhook from Phase 2.

## 9. End-to-end testing: not started
Excel → processing → personalised test template → reply → FAQ → booking → human alert, with authorised test numbers only.

## 10. Production readiness: not started
WhatsApp opt-in records, SEBI advertising / disclosure review of all messages, approved templates, rate limits, error handling, logging and monitoring, backups (including the n8n encryption key), credential security, always-on hosting decision. Production only after approval.

## Parked, separate
`docs/hedge-roll-algo.md`: Kaushal's 2× stop-and-roll for short option legs. Requirement only.
