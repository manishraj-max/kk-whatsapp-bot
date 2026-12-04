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

## Next for this workflow (needs approval)
1. Decide how the file reaches n8n: with local n8n (Phase 2) a read-only mount of `data/` is simplest; Google Drive was the n8n Cloud plan (Drive credential never created).
2. Replace the two `TEST:` nodes with the real source; keep the binary field `data` and sheet `Brokers`.
3. Run once and confirm 453 items with columns unchanged.
Then Phase 4 (eligibility) per `docs/roadmap.md`.

Broker data contains names, phone numbers and emails, so it stays in n8n and `data/` and never goes into this repo.
