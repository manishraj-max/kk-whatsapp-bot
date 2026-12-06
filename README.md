# KK Stock Trading automation

Private. Automation for **KK Stock Trading Research** (Kaushal Kumar, SEBI Registered Research Analyst, INH000031587):
- a chatbot that answers FAQs with **pre-approved text only**, books calls with Kaushal and hands everything else to a human;
- an outbound workflow that introduces the research service to individual brokers from an Excel database, **as individual traders and potential customers**.

Built with n8n. Claude builds and changes the workflows through the n8n MCP; there is no LLM inside the running bot.

Status (4 Dec 2026): **Telegram prototype done** on n8n Cloud (trial); **outbound workflow at milestone 1** (synthetic data, not active); **local Docker n8n not installed yet**; **no WhatsApp yet**. Nothing talks to real leads. All answers and the intro message are DRAFT until Kaushal and compliance approve.

## Rules
- The bot picks approved answers; it never writes investment advice, names stocks as recommendations, promises returns or personalises advice. Unsupported questions go to a human.
- Partnership, commission or distribution questions are never handled by automation: they go to Kaushal. The purpose of outreach is never disguised.
- Official WhatsApp Cloud API only. No production outreach without WhatsApp opt-in, approved templates and compliance review.
- No tokens, broker data, phone numbers, chat logs or dashboard links in this repo. Real data lives in n8n and in the git-ignored `data/` folder; the broker Excel is only read, never written.
- Synthetic data for development. Every n8n change is made through the MCP and the same code is kept in `workflows/`.

## Docs
| File | What |
|---|---|
| `docs/architecture.md` | current setup, target Docker setup, channels, constraints |
| `docs/roadmap.md` | the 10 phases and their status |
| `docs/local-n8n.md` | local n8n in Docker: start/stop, secrets, MCP |
| `docs/outreach.md` | outbound broker workflow |
| `docs/whatsapp-inbound.md` | WhatsApp replies through the bot logic (Phase 7) |
| `docs/t1-setup.md`, `t2-setup.md`, `t3-setup.md`, `dashboard.md` | how each part of the bot works and was tested |
| `docs/hedge-roll-algo.md` | separate parked requirement (option stop-and-roll) |

## Layout
| Folder | Holds |
|---|---|
| `workflows/` | n8n workflow code: SDK sources, exports, change sets, Route/dashboard code |
| `knowledge/` | opening message and FAQ answers (source of `kk_faqs`) |
| `scripts/` | T1 builder and local tests (`node scripts/test_t3_route.js` etc.) |
| `docs/` | see above |
| `guardrail/`, `prompts/` | placeholders, empty until needed |
| `data/` | git-ignored, real broker Excel (local only) |

## Status by phase (detail in `docs/roadmap.md`)
| Phase | Status |
|---|---|
| 1 Telegram bot: start + buttons, keywords, refusal, STOP, hand-off, booking, chat log, dashboard | ✅ done and tested 23–26 Nov (n8n `pcJZgD9Phn5ipV0T`, dashboard `Ccx6KX9AX1qExr01`) |
| 2 Local Docker n8n + MCP | partly: n8n 3.4.4 running, MCP connected, outreach re-run OK (4 Dec); tunnel + bot move left |
| 3 Real Excel | ✅ done 4 Dec: 453 brokers read from `data/` (read-only), 452 valid, 1 missing number |
| 4 Prospect processing (numbers, duplicates, consent, eligibility) | ✅ done for P1 4 Dec: 36 prospects in `kk_prospects`, consent confirmed by Manish, all eligible |
| 5 Personalised intro previews | ✅ done for P1 4 Dec: 36 name-only previews ready (intro still DRAFT) |
| 6 Outreach simulation | ✅ done 6 Dec: 36 simulated (32 through, 3 retry limit, 1 permanent), no repeats, nothing sent |
| 7 Inbound replies through the bot logic | ✅ done 6 Dec: WhatsApp replies built + logged (`TiZnDKMGEvc2dCT3`), partnership → Kaushal, STOP syncs prospects, nothing sent |
| 8 WhatsApp test integration | not started |
| 9 End-to-end test | not started |
| 10 Production readiness | not started |
| Separate: hedge stop-and-roll algo | parked 26 Nov |

Knowledge: `knowledge/opening_message.md` (Version A, finalised 19 Nov, DRAFT) · `knowledge/faqs.csv` (10 FAQs + hand-off + partnership).
