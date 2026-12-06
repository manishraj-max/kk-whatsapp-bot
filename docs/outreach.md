# Outbound broker outreach (separate workflow)

n8n workflow `tWEhZAVweZsQYiSU` "KK - Outbound Broker Outreach (Development)", on n8n Cloud. Created by Claude through the n8n MCP on 26 Nov. Re-created on local n8n on 4 Dec as `MDUSHvS0i6TL4HKy` (same source). **Not active**, manual trigger only, no WhatsApp, sends nothing. The Telegram bot workflows were not touched.

## Purpose
Introduce KK Stock Trading Research to individual brokers from the Excel database, **approached as individual traders and potential customers**: introduce the research service, answer general FAQs, gauge interest, book a call with Kaushal, escalate everything else. Partnership, commission or distribution questions are never handled by automation; they go to Kaushal. Rules: `docs/architecture.md`.

## Planned flow
```
Excel broker database → read records → one item per broker → eligibility checks
  → personalise approved intro → message simulation → outreach status per prospect
  (later: WhatsApp Cloud API instead of the simulation; replies join the bot logic)
```

| Stage | Status |
|---|---|
| Read records from .xlsx | ✅ done with synthetic data |
| One item per broker | ✅ done |
| Real Excel file | partly: file inspected, delivery method not decided |
| Eligibility checks (consent, duplicates, STOP, invalid numbers) | not started |
| Personalise intro | not started |
| Message simulation + status tracking | not started |
| WhatsApp sending, inbound replies | not started |

## Milestone 1: Excel → read records → one item per broker ✅ 26 Nov
```
Run test (manual) → TEST: 3 synthetic brokers → TEST: make .xlsx → Read broker records (xlsx) → Process each broker
```
| Node | Does |
|---|---|
| Run test (manual) | starts a run only when clicked in n8n |
| TEST: 3 synthetic brokers | 3 fake rows with the real column names (Broker Name, Name, Address, City, State, PIN Code, Number, Emails) |
| TEST: make .xlsx | turns them into a real `.xlsx` file in memory, so the reader below is tested on an actual Excel file |
| Read broker records (xlsx) | Extract from File, operation xlsx, sheet `Brokers`: one item per row, header row = column names, empty cells kept |
| Process each broker | runs once per item; keeps every column unchanged, adds `_excel_row` (row in the sheet) and `_item_index` |

Test run (execution 219): file 17.2 kB → **3 items** out of the reader → **3 items** out of Process each broker, rows 2, 3, 4. Source: `workflows/outreach-m1.sdk.ts`. Local re-run 4 Dec (execution 1): same result, 3 items, rows 2–4.

## The real broker file (not in Git)
`data/Filter Data.xlsx`, inspected 26 Nov (structure and counts only):
- One tab `Brokers`, 453 brokers. Cities: Ranchi 208, Dhanbad 136, Bokaro 81, Ramgarh 28.
- Columns: `Broker Name, Name, Address, City, State, pin code, Number, Emails, Status ` (note: lowercase `pin code`, trailing space in `Status `, which holds `P1`/`p1` on 37 rows).
- Numbers: 452 ten-digit mobiles without `+91`, 1 empty; 30 numbers appear more than once.
- Some `Emails` cells hold `-` or a phone number.
- This is a **working copy**: Manish's original had 3 tabs (Bokaro, Ranchi, Dhanbad), each holding the same 453 rows with a city filter. At Manish's request on 26 Nov it was reduced to one tab with the filter removed (cell data verified identical). Manish keeps the original. From now on the file is only read, never written.

## Phase 3: real file (4 Dec, local n8n `MDUSHvS0i6TL4HKy`)
The two `TEST:` nodes are gone. The workflow now is:

| Node | What it does |
|---|---|
| Run (manual) | starts a run only when clicked in n8n |
| Read broker file (read-only) | reads `/files/brokers/Filter Data.xlsx` (= `data/` on the PC, mounted read-only) |
| Read broker records (xlsx) | sheet `Brokers`, one item per row, header row = column names, empty cells kept |
| Check fields | keeps every column unchanged, adds `_excel_row`, `_item_index`, `_valid`, `_issues`, `_notes` |
| Summary (counts only) | one item with counts and flagged row numbers, no names or numbers |

Rules in Check fields: `Broker Name`, `Name`, `Number` required; the number must be a 10-digit Indian mobile (6–9 first, `+91` or `0` prefix allowed). Email problems are notes only. Duplicates and number formatting are Phase 4.

Run (execution 2): **453 total, 452 valid, 1 flagged** (row 421: number missing), 2 emails without `@`. Matches an independent count on the file.


## Phase 4: P1 prospects (4 Dec)
Three more steps after Check fields, then the summary:

| Node | What it does |
|---|---|
| Get existing prospects | reads `kk_prospects` once, so consent / opt-out / outreach status set earlier are kept |
| Build prospects | keeps only `Status` = P1 (any case), number to `+91XXXXXXXXXX`, one prospect per number (extra rows listed in `duplicate_rows`), sets eligibility |
| Save prospects | upsert into `kk_prospects` matched on `phone` |
| Summary (counts only) | file counts + prospect counts, no names or numbers |

`kk_prospects` (Data table `M7sQP8Lyz1rNi7vk`, local n8n): `phone, name, broker_name, city, scope, source_row, duplicate_rows, consent_status (unknown/yes/no), consent_source, consent_recorded_on, opted_out, eligibility (pending_consent/eligible/excluded), eligibility_reason, outreach_status (not_contacted)`.

Runs 3–5: 37 P1 rows → **36 prospects**, 1 duplicate row merged, 0 unusable, all `pending_consent`.

Consent (4 Dec): Manish confirmed every broker in the file gave consent. Build prospects now sets `consent_status = yes` with that source and date unless the table already holds a value (a later `no` or opt-out wins). Run 6: **36 consent yes, 36 eligible**; no row lacks the source or date. Runs 4 and 5 found 36 rows before and saved 36, so re-running adds nothing. Matches an independent count on the file.


## Phase 5: name-only previews (4 Dec)
| Node | What it does |
|---|---|
| Make previews | fills only `{{1}}` (first name) in the Version A intro (DRAFT), checks the result, sets `first_name`, `preview_status` (ready / needs_review), `preview_issue`, `message_preview`, `template_version` |

Only the name changes (Manish, 4 Dec). No first name → no preview and `needs_review`; type `first_name_override` in `kk_prospects` to fix it. Check the template copy with `node scripts/test_template_sync.js`.

Run 7: **36 ready, 0 needs review**, longest 961 / 1024 characters. To read the previews, open `kk_prospects` in n8n (Data tables) and look at `message_preview`.


## Phase 6: simulated sending (6 Dec, local `fMqGBw6fSohE2SlW`)
A separate workflow, **"KK - Outreach Send (Simulation)"**, so preparing prospects and sending stay apart. Manual click only; nothing leaves n8n.

| Node | What it does |
|---|---|
| Get prospects / Get send history | read `kk_prospects` and `kk_outreach_log` |
| Select batch | max 10: eligible, consent yes, not opted out, preview ready; skips anyone already sent (key `simulation|phone|template_version`), permanent failures and anyone at 3 tries |
| Simulate send | no network call; accepted with id `sim.wamid.…`, then sent / delivered / read, or failed (`not_on_whatsapp` permanent, `rate_limited` retried) |
| Summary (counts only) | picked, outcome, skipped reasons |
| History rows → Save history | one row per event into `kk_outreach_log` |
| Prospect updates → Update prospects | `sim_*` columns in `kk_prospects` |

`kk_outreach_log` (Data table `byuGrlml26rAloaX`): `mode, batch_id, idempotency_key, phone, template_version, attempt, event, message_id, error_code, retryable, at`.

Runs 8–13 (6 Dec): picked 10, 10, 10, 9, 3, 0. Final: 32 accepted (read / delivered / sent), 3 stopped after 3 rate-limited tries, 1 not on WhatsApp. Checked in the tables: every prospect has a `sim_status`, no attempt above 3, consent and previews untouched.

To repeat the simulation from scratch: delete the `simulation` rows in `kk_outreach_log` and clear the `sim_*` columns in `kk_prospects` (in the n8n Data tables screen).

Replies are handled by the Phase 7 inbound workflow (`whatsapp-inbound.md`). Next: Phase 8 (Meta test setup), per `docs/roadmap.md`.

Broker data contains names, phone numbers and emails, so it stays in n8n and `data/` and never goes into this repo.
