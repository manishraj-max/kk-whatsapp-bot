# WhatsApp inbound (Phase 7)

Local n8n workflow **"KK - WhatsApp Inbound (Test)"** (`TiZnDKMGEvc2dCT3`, source `workflows/whatsapp-inbound.sdk.ts`), built 6 Dec 2026.
It answers incoming WhatsApp messages with the same logic as the Telegram bot. **Nothing is sent**: each reply is built exactly as the WhatsApp Cloud API needs it and stored in `kk_chat_log` with `sent = false`. Phase 8 connects WhatsApp and sends it. The workflow is not published, so its webhook only runs when started by hand or through MCP with a sample payload.

## Flow
| Node | What it does |
|---|---|
| WhatsApp webhook | POST `/kk-wa`, the Meta webhook body (`entry[].changes[].value`) |
| Normalize | `workflows/wa-normalize.js`: one channel-neutral message (`contact_id` = `+` + wa_id, profile name, text or tapped option id, message id, time). Delivery statuses and other non-message events stop here (handled in Phase 8). |
| Get contact / Get prospect / Check duplicate / Load answers | read `kk_wa_contacts`, `kk_prospects` (by phone), `kk_chat_log` (by message id), `kk_faqs` |
| Route | `workflows/wa-route.js`, the WhatsApp port of `t3-route.js`: decides one reply and builds `wa_payload` |
| Contact row → Save contact | upsert `kk_wa_contacts`: opt-out state, last message time (for the 24-hour window) |
| Chat log row → Save chat log | one row per message, with the reply text and `wa_payload`, `sent = false` |
| Booking? → Save booking | only for a picked time slot: `kk_bookings`, status `requested` |
| Alert? → Queue alert | hand-off and booking → Manish, partnership → Kaushal: `kk_alerts`, status `pending` (not sent yet) |
| Prospect opt-out? → Update prospect | STOP / START from a broker prospect also sets `opted_out` and `eligibility` in `kk_prospects`, so outreach skips them |

## Rules (same as Telegram unless noted)
- Answers come only from `kk_faqs` (12 rows, from `knowledge/faqs.csv`). DRAFT answers carry `_[DRAFT answer, not yet approved]_`.
- Greeting or START → the opening message, with the prospect's first name (from `kk_prospects`) or the WhatsApp profile first name.
- **Menu:** WhatsApp allows only 3 reply buttons, so the 6 Telegram buttons become one list ("Options"): How it works, Plans & fees, SEBI registered?, Book a call, Talk to a person, STOP. Titles ≤ 24 characters; list body ≤ 1024 characters, otherwise plain text.
- **Booking:** "book a call" → list of the next 4 demo slots (no Sundays) + Talk to a person; a tap saves the booking and alerts Manish. Times are DEMO until Kaushal sets real ones.
- **STOP** only as the whole message ("my stop loss…" is not an opt-out). After STOP: no reply to anything except START.
- **New: partnership route.** Partnership, commission, referral, sub-broker, tie-up and similar → FAQ `PARTNER` (DRAFT wording) and an alert to **Kaushal**.
- Photos, voice notes etc. → "I can only read text for now…".
- Unknown question → hand-off reply and an alert to Manish.
- The same message delivered twice (same WhatsApp message id) is handled once.

## New Data tables (local project)
| Table | Id | Columns |
|---|---|---|
| `kk_faqs` | `kqNkwhAT2EY89H1J` | faq_id, priority, source, topic, button_label, keywords, answer, needs_compliance, status |
| `kk_wa_contacts` | `q4UMeHowkY6VtBHe` | contact_id, name, is_prospect, opted_out, opted_out_at, last_inbound_at |
| `kk_chat_log` | `QQNttB3U9ldepbBP` | at, channel, contact_id, name, in_message_id, said, matched, reply_type, reply_text, wa_payload, sent, send_note |
| `kk_bookings` | `rkt8aKXup3qyg3ZC` | channel, contact_id, name, slot_key, slot_label, status, requested_at |
| `kk_alerts` | `50vbkgpjmHlu2IdQ` | created_at, to_person, kind, channel, contact_id, name, text, status |

## Tests
- `node scripts/test_wa_route.js`: 27 cases on Normalize + Route with the real FAQ file (all pass). `scripts/test_t3_route.js` still passes 36/36.
- In n8n, 6 Dec, executions 15–24 with sample webhook bodies from fake numbers `+91900000000x` (not prospects):

| Sent | Result |
|---|---|
| "Hi" | opening as a list with the 6 options, nothing sent |
| same message again | stopped at Route, no second row |
| "I am a sub broker, can we do a partnership?" | PARTNER answer, alert to Kaushal |
| "kitna fees hai?" | Plans & fees answer |
| "I want to book a call" → tap Mon 7 Dec 11:00 | slot list (Sunday skipped), booking `requested`, alert to Manish |
| "STOP" → "fees?" → "START" | opted out; no reply (`SILENT`); back in with the opening |
| delivery status event | ignored |

Checked in the tables: 2 alerts (Kaushal partner, Manish booking), 1 booking, 4 contacts (none opted out at the end), 0 chat-log rows with `sent = true`, 0 test numbers in `kk_prospects`.

The prospect opt-out sync was tested only in `test_wa_route.js` logic and by code review: testing it in n8n would put a fake row in `kk_prospects`, and the MCP cannot delete rows.

To clear the test rows: delete them in the n8n Data tables screen (`kk_chat_log`, `kk_wa_contacts`, `kk_bookings`, `kk_alerts`).

## Open
- Partnership reply wording is DRAFT (Kaushal to approve).
- A greeting from someone who already got the intro gets the long opening again (same as Telegram).
- Alerts are queued in `kk_alerts`; sending them to Manish / Kaushal (Telegram or WhatsApp) comes with Phase 8.
- Phase 8: publish the webhook behind the tunnel, Meta verification (GET challenge), send `wa_payload`, mark `sent`, handle status events.
