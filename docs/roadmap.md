# Roadmap

Agreed order, 4 Dec 2026. Each phase needs Manish's approval before it starts. No real message is sent before Phase 8, and then only to Manish's own test numbers (Manish, 4 Dec: no early test send). Status words: **done** (built and tested), **partly**, **not started**.

| # | Phase | Status |
|---|---|---|
| 1 | Existing Telegram bot | done (prototype on n8n Cloud) |
| 2 | Local infrastructure (Docker + n8n) | partly (steps 0–4 done 4 Dec; tunnel and bot move left) |
| 3 | Real Excel integration | done (4 Dec) |
| 4 | Prospect processing | done for P1 (4 Dec): 36 eligible |
| 5 | Message personalisation | done for P1 (4 Dec): 36 previews ready |
| 6 | Outreach simulation | done (6 Dec): 36 simulated, nothing sent |
| 7 | Inbound conversation integration | done (6 Dec): WhatsApp replies built and logged, nothing sent |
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

## 3. Real Excel integration: done
Done 4 Dec 2026 (details in `outreach.md`):
- **How n8n gets the file:** Manish chose the local folder. `data/` is mounted **read-only** at `/files/brokers` and n8n file nodes may only use that folder (`N8N_RESTRICT_FILE_ACCESS_TO`). A test write from inside the container was refused.
- The outreach workflow reads `Filter Data.xlsx`, sheet `Brokers`: **453 items**, all 9 columns unchanged.
- Field checks add `_valid`, `_issues`, `_notes` without changing the source: Broker Name, Name, Number required; number must be an Indian mobile. Result: 452 valid, 1 flagged (row 421, number missing); 2 emails without `@` (note only, not blocking).
- The same counts were checked independently on the file outside n8n.
- Note: `data/Filter Data.xlsx` is a working copy that was reduced to one tab on 26 Nov at Manish's request; Manish keeps the original 3-tab file separately. The source file is only read.

## 4. Prospect processing: done for P1
Done 4 Dec 2026. **Scope: only the 37 rows marked `P1`** (Manish, 4 Dec; 33 written `P1`, 4 `p1`). Details in `outreach.md`.
- Numbers turned into `+91XXXXXXXXXX` in the prospect table; the source file is unchanged.
- Repeated numbers merged: 37 P1 rows give **36 prospects** (1 number appears twice; its extra Excel row is kept in `duplicate_rows`).
- Prospect store: n8n Data table `kk_prospects` (local), one row per phone: name, broker, city, scope, source row, consent, opt-out, eligibility, outreach status.
- **Consent:** Manish confirmed on 4 Dec 2026 that every broker in `Filter Data.xlsx` gave consent. Recorded per prospect as `consent_status = yes`, `consent_source`, `consent_recorded_on`. All 36 are now `eligible`.
- Eligibility rules: `excluded` for opt-out or consent `no`; `eligible` when consent is `yes`; a later `no` or opt-out always wins over the file-level yes.
- Re-running is safe: rows are updated by phone, never added twice (tested: 36 before and after), and consent, opt-out and outreach status are kept from earlier runs.
- Cities: Ranchi 16, Bokaro 10, Dhanbad 10.

Open: keep the proof of how and when each broker agreed (Meta can ask for it; Phase 10), STOP / START from a prospect now sets `opted_out` in `kk_prospects` (Phase 7). Rows that leave P1 later are not removed automatically.

## 5. Message personalisation: done for P1
Done 4 Dec 2026. **Rule (Manish, 4 Dec): only the name is personalised; nothing else in the message changes.**
- Template: `knowledge/opening_message.md`, Version A, still **DRAFT** until Kaushal and compliance sign off. The workflow holds an exact copy (`template_version = A-draft-2026-11-19`); `scripts/test_template_sync.js` fails if the copy and the file ever differ.
- `{{1}}` = first name: first word of `Name`, titles (Mr, Shri, Dr…) dropped, ALL-CAPS written normally (RAJESH → Rajesh).
- **No fallback wording.** If there is no usable first name (missing, or only initials like "R.K."), there is no preview: `preview_status = needs_review`. A person types the right name into `first_name_override` in `kk_prospects`; it is used exactly as typed and kept between runs.
- Checks on every preview: the text equals the template apart from the name, no `{{` left, at most 1024 characters (WhatsApp template limit), disclaimer and STOP line present.
- Result (run 7): **36 ready, 0 needs review**, longest 961 characters; all 36 saved in `kk_prospects` (`first_name`, `message_preview`, `preview_status`).
- No sending.

## 6. Outreach simulation: done
Done 6 Dec 2026. Separate workflow "KK - Outreach Send (Simulation)" (local `fMqGBw6fSohE2SlW`, source `workflows/outreach-send-sim.sdk.ts`), manual click only. **Nothing is sent**: no WhatsApp, no network call. Details in `outreach.md`.
- Picks at most **10 per run**: eligible, consent `yes`, not opted out, preview `ready`.
- **No duplicate sends:** key `simulation|phone|template_version`; once accepted/sent/delivered/read, never picked again. Simulation keys never block real sends (Phase 8 uses its own mode).
- **Retries:** temporary failure (rate limited) retried on later runs, max **3 tries**; permanent failure (not on WhatsApp) never retried.
- Simulated send mimics the WhatsApp Cloud API: accepted with a message id, then sent → delivered → read, or failed (about 5% permanent, 10% temporary).
- **History:** every event in Data table `kk_outreach_log`; each prospect gets `sim_status`, `sim_message_id`, `sim_attempts`, `sim_last_error`, `sim_last_event_at`.
- Result (runs 8–13): 10 + 10 + 10 + 9 + 3 picked, then 0. **32 accepted, 3 stopped after 3 tries, 1 permanent failure** = all 36. No one picked after acceptance, no attempt above 3. Re-running the preparation workflow keeps the `sim_*` columns.
- Real limits to respect in Phase 8: a new WhatsApp number starts at 250 business-initiated conversations per 24 h.

## 7. Inbound conversation integration: done
Done 6 Dec 2026. Local workflow "KK - WhatsApp Inbound (Test)" (`TiZnDKMGEvc2dCT3`, source `workflows/whatsapp-inbound.sdk.ts`). **Nothing is sent**: replies are built as WhatsApp Cloud API messages and stored in `kk_chat_log`. Details in `whatsapp-inbound.md`.
- Same logic as the Telegram bot (`kk_faqs`, STOP, booking, hand-off), ported to WhatsApp: `workflows/wa-normalize.js` (channel-neutral message) and `workflows/wa-route.js`; contacts keyed by phone number.
- The 6 Telegram buttons become one WhatsApp list (WhatsApp allows only 3 reply buttons).
- **New partnership / commission route:** FAQ `PARTNER` (DRAFT wording) and an alert to Kaushal.
- STOP / START from a broker prospect also updates `kk_prospects`, so outreach skips them.
- Alerts and bookings are queued in `kk_alerts` / `kk_bookings`; sending alerts comes with Phase 8.
- Tests: `scripts/test_wa_route.js` 27/27; in n8n 10 sample messages from fake numbers (opening, duplicate, partnership, fees, booking, STOP → silent → START, status event), all as expected.

## 8. WhatsApp test integration: not started
Meta developer app, test Phone Number ID and token (in n8n credentials only), webhook verification, template test, inbound and status events. Needs the public HTTPS webhook from Phase 2. Then publish the inbound workflow, answer the Meta verification request, send `wa_payload`, mark `sent`, and send the queued alerts.

## 9. End-to-end testing: not started
Excel → processing → personalised test template → reply → FAQ → booking → human alert, with authorised test numbers only.

## 10. Production readiness: not started
WhatsApp opt-in records, SEBI advertising / disclosure review of all messages, approved templates, rate limits, error handling, logging and monitoring, backups (including the n8n encryption key), credential security, always-on hosting decision. Production only after approval.

## Parked, separate
`docs/hedge-roll-algo.md`: Kaushal's 2× stop-and-roll for short option legs. Requirement only.
