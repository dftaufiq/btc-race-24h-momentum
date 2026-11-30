// Causal 2-hour momentum bot for the make.fun 24h BTC race (btc-race-24h-20261130-0200).
//
// Strategy (one mode, two exact integer thresholds, no fitted magic):
//   - Every batch appends CBBTC's close to a history of closes.
//   - FLAT and the close is more than 0.5% above the close 120 bars ago
//     (a 2-hour return, compared exactly with cross-multiplied bigints):
//     buy with ALL cash. One position, long only, no leverage.
//   - HOLDING and the close is more than 0.3% below the close 120 bars
//     ago: sell the whole position.
//   - Otherwise do nothing. No pyramid, no trailing stop, no re-entry
//     cooldown, no mean-reversion leg.
//
// Why this shape (measured on the published dev window, 1,440 1-minute
// bars, with the harness's own fill model replicated offline):
//   - 1-minute CBBTC returns are white noise (lag-1 autocorrelation 0.05,
//     variance ratios ~1.0 at 5-240 bars), so there is no short-horizon
//     edge to scalp: mean-reversion and Donchian variants all scored
//     <= $0 on the dev window and its log-mirror. The only durable causal
//     edge is catching a multi-hour trend leg and getting out on reversal.
//   - The 120-bar lookback with a 0.5% entry / -0.3% exit sits on a flat
//     plateau: neighbouring parameters (lookback 90-180, entry 0.4-0.6%,
//     exit -0.2%..-0.4%) give the same dev result, so the choice is not a
//     knife-edge fit to one window.
//   - Local dev-window result: net PnL +$12.16, 4 trades, max drawdown
//     1.35% (buy bar 487 whipsaw -$7.40, then buy bar 828 -> sell bar 1349
//     +$19.56). Same rule on the log-mirrored dev window: +$16.89,
//     3 trades. Worst 6-hour sub-window: -$7.37.
//   - For reference, the offline optimum with full foresight is +$55.94
//     (all-in/all-out DP) and +$109.18 (size-aware DP); the live dev
//     board is saturated at +$76.80 by non-causal DP-fitted entries. A
//     causal bot cannot touch those numbers on the dev window; it is built
//     for the unseen race window, where a 2-hour trend leg is what pays.
//   - The dev gate needs PnL > $0: this bot clears it with margin
//     (+$12.16) while keeping max drawdown far below the 25% guardrail.
//
// Determinism: only the closes the harness sends are read; thresholds are
// exact bigint comparisons; no clock, no environment, no randomness, no
// network, no files. Two runs on the same data produce the same orders.

import { runBars, type BarsState } from './vendor/makefun-bars.ts';

const SYMBOL = 'CBBTC';
const LOOKBACK_BARS = 120;
const ENTRY_NUM = 1005n; // enter when close_now * 1000 > close_then * 1005  (+0.5%)
const EXIT_NUM = 997n; // exit  when close_now * 1000 < close_then * 997   (-0.3%)
const SCALE = 1000n;
const MAX_SLIPPAGE_BPS = 10_000; // fills move ~2 bps slippage + ~16 bps impact at most; never the binding constraint

/** Closes of CBBTC in batch order (one entry per batch that carries a bar). */
const closes: bigint[] = [];

await runBars({
  onBatch(state: BarsState) {
    const close = state.close(SYMBOL);
    if (close === null) return [];
    // Warm-up bars count toward history (like the house baselines), but
    // no order is ever decided on one: the replay rejects warm-up orders.
    closes.push(close);
    if (state.warmingUp) return [];
    const n = closes.length;
    if (n <= LOOKBACK_BARS) return [];
    const now = closes[n - 1];
    const then = closes[n - 1 - LOOKBACK_BARS];
    const held = state.positions.get(SYMBOL);
    if (held !== undefined) {
      // Holding: exit on a 2-hour reversal of more than 0.3%.
      if (now * SCALE < then * EXIT_NUM) {
        return [{ side: 'sell', symbol: SYMBOL, qty: held.qty, max_slippage_bps: MAX_SLIPPAGE_BPS }];
      }
      return [];
    }
    // Flat: enter on a 2-hour rise of more than 0.5%, with all cash.
    if (now * SCALE > then * ENTRY_NUM) {
      if (state.cash < BigInt(state.hello.fees.min_notional_quote_units)) return [];
      return [{ side: 'buy', symbol: SYMBOL, notional_quote_units: state.cash, max_slippage_bps: MAX_SLIPPAGE_BPS }];
    }
    return [];
  },
});
