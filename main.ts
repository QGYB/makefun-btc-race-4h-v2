import { runBars } from './vendor/makefun-bars.ts';

const SYMBOL = 'CBBTC';
const TARGET_FILLS = 26;
const FILL_INTERVAL = 20;
const TREND_SPAN = 6;
const TREND_TRIGGER_BPS = 22;
const TREND_TRAIL_BPS = 275;
const CORE_PERCENT = 89n;
const REBOUND_DIP_BPS = 35;
const SCALP_TARGET_BPS = 24;
const SCALP_STOP_BPS = 22;
const SCALP_MAX_BARS = 4;
const ADD_TARGET_BPS = 30;
const MAX_SLIPPAGE_BPS = 250;

type Intent = 'trend' | 'scalp' | 'add' | 'trim' | 'close';

interface Position {
  mode: 'trend' | 'scalp';
  opened: number;
  open: number;
  peak: number;
  addOpen?: number;
  closing: boolean;
}

const closes: number[] = [];
let fills = 0;
let lastFill = -20;
let requested: Intent | undefined;
let position: Position | undefined;

function changeBps(price: number, reference: number): number {
  return 10_000 * (price / reference - 1);
}

await runBars({
  onBatch(state, batch) {
    const index = batch.seq - state.warmupBars;
    if (index < 0) return;
    const bar = batch.bars.find(item => item.symbol === SYMBOL);
    for (const fill of batch.fills) {
      if (fill.symbol !== SYMBOL || fill.status !== 'filled' || fill.client_id.startsWith('_')) continue;
      lastFill = index;
      fills++;
      const open = Number(bar?.o ?? fill.price);
      if (requested === 'trend' || requested === 'scalp') {
        position = { mode: requested, opened: index, open, peak: open, closing: false };
      } else if (requested === 'close') {
        position = undefined;
      } else if (position) {
        position.addOpen = requested === 'add' ? open : undefined;
      }
    }
    if (!bar) return;

    const close = Number(bar.c);
    const previous = closes.at(-1) ?? Number(bar.o);
    const reference = closes.at(-TREND_SPAN);
    const momentum = reference === undefined ? 0 : changeBps(close, reference);
    const recentHigh = closes.length ? Math.max(...closes) : close;
    const rebound = close >= previous && -changeBps(close, recentHigh) >= REBOUND_DIP_BPS;
    closes.push(close);
    if (closes.length > 12) closes.shift();

    const idle = index - lastFill;
    // Tighten the cadence until the opening 240-bar window has 26 fills.
    // A successful catch-up order advances its deadline by one bar.
    const due = idle >= FILL_INTERVAL || (fills < TARGET_FILLS && index >= 12 + 8 * fills);
    const urgent = fills < TARGET_FILLS && index >= 187 + fills;
    const held = state.positions.get(SYMBOL);
    const minimum = BigInt(state.hello.fees.min_notional_quote_units);

    function buy(intent: Intent, amount: bigint) {
      requested = intent;
      return [{ side: 'buy' as const, symbol: SYMBOL, notional_quote_units: amount, max_slippage_bps: MAX_SLIPPAGE_BPS }];
    }

    function sell(intent: Intent, qty: bigint) {
      requested = intent;
      return [{ side: 'sell' as const, symbol: SYMBOL, qty, max_slippage_bps: MAX_SLIPPAGE_BPS }];
    }

    if (position && held) {
      if (position.mode === 'trend') {
        position.peak = Math.max(position.peak, close);
        position.closing ||= close <= position.peak * (1 - TREND_TRAIL_BPS / 10_000);
        if (position.closing) return sell('close', held.qty);

        if (position.addOpen !== undefined) {
          if (close >= position.addOpen * (1 + ADD_TARGET_BPS / 10_000) || due || urgent) {
            // Size the trim by its value at the decision close. A small buffer
            // keeps the integer quantity safely above the sell minimum.
            const trimValue = minimum * 103n / 100n;
            const heldValue = state.value(SYMBOL, held.qty);
            const qty = heldValue > trimValue ? held.qty * trimValue / heldValue : held.qty;
            return qty < held.qty ? sell('trim', qty) : sell('close', held.qty);
          }
        } else if (state.cash >= minimum && (due || urgent || (idle >= 3 && rebound))) {
          return buy('add', minimum);
        }
      } else {
        const move = changeBps(close, position.open);
        position.closing ||= index - position.opened >= SCALP_MAX_BARS
          || move >= SCALP_TARGET_BPS || move <= -SCALP_STOP_BPS || urgent;
        if (position.closing) return sell('close', held.qty);
      }
      return;
    }
    if (held || state.cash < minimum) return;

    const trend = momentum >= TREND_TRIGGER_BPS && close <= previous;
    const fraction = state.cash * CORE_PERCENT / 100n;
    const reserve = minimum * 105n / 100n;
    const core = fraction < state.cash - reserve ? fraction : state.cash - reserve;
    if (trend && core >= 3n * minimum) return buy('trend', core);
    if (due || urgent || rebound) return buy('scalp', minimum);
  },
});
