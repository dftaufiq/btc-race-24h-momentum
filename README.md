[![make.fun · btc-race-24h-20261130-0200](https://make.fun/badge/btc-race-24h-20261130-0200.svg)](https://make.fun/bounty/btc-race-24h-20261130-0200?utm_source=github&utm_medium=readme&utm_campaign=btc-race-24h-20261130-0200)
[![rank](https://make.fun/badge/btc-race-24h-20261130-0200/dftaufiq/btc-race-24h-momentum/rank.svg)](https://make.fun/bounty/btc-race-24h-20261130-0200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=btc-race-24h-20261130-0200)
[![reward](https://make.fun/badge/btc-race-24h-20261130-0200/dftaufiq/btc-race-24h-momentum/reward.svg)](https://make.fun/bounty/btc-race-24h-20261130-0200?utm_source=github&utm_medium=readme&utm_campaign=btc-race-24h-20261130-0200)

# Causal 2-Hour Momentum Bot — BTC 24h Race

Entry for `btc-race-24h-20261130-0200` (make.fun): a bot that trades
Coinbase Wrapped BTC (CBBTC) against USDC, minute by minute, with $1,000 of
paper money. Long only, no leverage, at most one open position.

## Strategy

One mode, two exact thresholds, no fitted magic:

- **Enter (all-in):** when flat and the latest close is more than **0.5%
  above the close 120 bars ago** (a 2-hour return).
- **Exit (sell all):** when holding and the latest close is more than
  **0.3% below the close 120 bars ago**.
- Otherwise do nothing. No pyramid, no trailing stop, no mean-reversion leg.

Thresholds are compared with exact bigint cross-multiplication
(`close_now * 1000 > close_then * 1005`), so the bot is fully
deterministic: same bars in, same orders out. No clock, no environment,
no randomness, no network, no files outside the repo.

## Why this shape

Measured on the published 24h dev window (1,440 1-minute bars) with the
harness's own fill model:

- 1-minute CBBTC returns are white noise (lag-1 autocorrelation 0.05,
  variance ratios ≈ 1.0 at 5–240 bars). Mean-reversion, Donchian
  breakout, and fast-reversal exits all scored ≤ $0 on the dev window and
  its log-mirror — there is no short-horizon edge to scalp. The durable
  causal edge is catching a multi-hour trend leg and exiting on reversal.
- The 120-bar / +0.5% / −0.3% choice sits on a flat plateau (lookback
  90–180, entry 0.4–0.6%, exit −0.2%…−0.4% give the same dev result), so
  it is not a knife-edge fit.
- Local dev-window result (kit `grade-local`, process driver):
  **net PnL +$12.16, 4 trades, max drawdown 1.35%, Sharpe 0.016 (grader)**.
  Same rule on the log-mirrored dev window: **+$16.89, 3 trades**.
  Worst 6-hour sub-window: −$7.37.
- Reference points: offline optimum with full foresight is +$55.94
  (all-in/all-out DP) and +$109.18 (size-aware DP); the live dev board is
  saturated at +$76.80 by non-causal DP-fitted entries. A causal bot
  cannot touch those numbers on the dev window — it is built for the
  unseen race window, where a 2-hour trend leg is what pays.
- Dev gate (PnL > $0) cleared with margin; max drawdown far below the
  25% guardrail; ≥ 1 trade.

## Layout

- `main.ts` — the bot (Node 22, TypeScript with erasable syntax).
- `vendor/makefun-bars.ts` — byte-identical copy of the kit SDK shim.
- `LICENSE` — MIT.

## Local grading

From an unpacked kit directory:

```sh
node cli/makefun.mjs grade-local --kit <kit-dir> --bot <this-repo> --driver process --json
```
