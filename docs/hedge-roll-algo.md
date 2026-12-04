# Hedge leg: 2× stop and roll (requirement, PARKED)

Captured 26 Nov 2026 from a quick call with Kaushal (he shared his Opstra strategy screen). **Not built. Separate project from the WhatsApp bot and the broker outreach.** Nothing here places orders yet.

## What Kaushal asked for
For each **short (sold) option leg** in a strategy, when its price reaches **2× its entry price**:
1. **Exit** that leg (buy it back).
2. **Roll**: on the same side (CE or PE), same expiry, find the strike, further out of the money, whose current price is closest to the original entry price, and take the same position there.

The bought (+) hedge legs are not touched.

His words (Hindi, translated): "Say this 26300 is at ₹104. As soon as it becomes ₹204, ₹208, my algo will cut this position, and wherever it finds a ₹104 option on that side, it will go there and buy again. Say instead of 26300 it's available at 26500, 26600, then…" (the sentence was cut off there).

An earlier note from the same call asked only for a pop-up / notification when a short leg's price doubles (e.g. 176 ≈ 180 → alert at 360).

## Worked example (his screen, Nifty, expiry 1 Dec 2026)
| Short leg | Entry (price to double) | Trigger at 2× |
|---|---|---|
| −2x 26100 CE | 176.35 | ~352.7 |
| −3x 26300 CE | 104.90 | ~209.8 |
| −2x 25500 PE | 81.75 | ~163.5 |
| −2x 25300 PE | 49.25 | ~98.5 |

The starting price is the **Entry Price** column (his "176 → 360" example is the 26100 CE leg, rounded).

## Open questions for Kaushal
1. **Broker**: which broker holds the positions (Opstra only displays them), and is API access on?
2. **Sell or buy** at the new strike? He said "buy", but keeping the same position means **selling** the new strike, same quantity, same expiry.
3. **The cut-off sentence** ("…26500, 26600, then…"): which strike if two are near the entry price; what if none is close?
4. **Doubles again**: roll every time, or only once?
5. **Rounding**: exactly 2× entry, or round entry to the nearest 10 first (176 → 180 → 360)?
6. **Automation level**: alert only, confirm-tap before each order, or fully automatic?
7. Market hours only? Alerts to Telegram or somewhere else?

## Feasibility
Yes, doable. Needs:
- The broker's API (positions, live option prices, orders). Opstra has no order API.
- The broker's requirements under SEBI's 2025 retail-algo rules for API orders (fixed IP, algo tagging/approval); Kaushal to confirm with the broker.
- Paper testing before real money. Exact fills at 2× can't be guaranteed in a fast market; a broker stop-loss order placed at 2× entry reduces this.
- n8n checks at most once a minute, so the exit is better done by a broker stop-loss order; n8n handles the alert and the roll.

## Planned stages (safest first)
| Stage | What | Needs |
|---|---|---|
| 1 | One-page rule sheet, confirmed by Kaushal (answers the questions above) | nothing |
| 2 | Paper version in its own n8n workflow: positions table + option-chain prices (sample data) → decide exit + new strike → Telegram message. Test on the example above | nothing |
| 3 | Live alerts: broker API read-only, every minute in market hours, no orders | broker + API access |
| 4 | Confirm-tap orders: alert has a Confirm button; Kaushal taps, exit + new sell go to the broker | broker algo approval |
| 5 | Fully automatic, only after stage 4 runs well and if Kaushal wants it | his decision |

Rules when we build it: separate workflow, never touch the bot or outreach workflows; Claude never places or tests real orders; Kaushal switches anything live.
