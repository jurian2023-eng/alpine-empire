import { BALANCE } from './config/balance';
import {
  COST_IDS,
  REVENUE_IDS,
  type CostId,
  type Economy,
  type HistoryAccumulator,
  type HistoryDay,
  type HistorySample,
  type HistoryState,
  type RevenueId,
} from './types';

export function emptyRevenueBy(): Record<RevenueId, number> {
  const r = {} as Record<RevenueId, number>;
  for (const id of REVENUE_IDS) r[id] = 0;
  return r;
}

export function emptyCostsBy(): Record<CostId, number> {
  const r = {} as Record<CostId, number>;
  for (const id of COST_IDS) r[id] = 0;
  return r;
}

export function emptyAccumulator(): HistoryAccumulator {
  return {
    s: 0,
    visitors: 0,
    revenue: 0,
    costs: 0,
    demandSecs: 0,
    satisfactionSecs: 0,
    utilizationSecs: 0,
    revenueBy: emptyRevenueBy(),
    costsBy: emptyCostsBy(),
  };
}

export function emptyHistory(): HistoryState {
  return { samples: [], days: [], current: emptyAccumulator(), today: emptyAccumulator() };
}

export function cloneAccumulator(a: HistoryAccumulator): HistoryAccumulator {
  return { ...a, revenueBy: { ...a.revenueBy }, costsBy: { ...a.costsBy } };
}

/** Copy that can be mutated by the simulation without touching the original. */
export function cloneHistory(h: HistoryState): HistoryState {
  return {
    samples: h.samples.slice(),
    days: h.days.slice(),
    current: cloneAccumulator(h.current),
    today: cloneAccumulator(h.today),
  };
}

const round = (v: number, digits = 0) => {
  const f = 10 ** digits;
  return Math.round(v * f) / f;
};

function closeSample(a: HistoryAccumulator, endTime: number): HistorySample {
  const s = Math.max(1e-9, a.s);
  return {
    t: round(endTime),
    s: round(a.s),
    visitors: round(a.visitors, 1),
    revenue: round(a.revenue),
    costs: round(a.costs),
    demand: round(a.demandSecs / s, 1),
    satisfaction: round(a.satisfactionSecs / s, 3),
    utilization: round(a.utilizationSecs / s, 3),
  };
}

function closeDay(a: HistoryAccumulator, endTime: number): HistoryDay {
  const revenueBy = emptyRevenueBy();
  for (const id of REVENUE_IDS) revenueBy[id] = round(a.revenueBy[id]);
  const costsBy = emptyCostsBy();
  for (const id of COST_IDS) costsBy[id] = round(a.costsBy[id]);
  return { ...closeSample(a, endTime), revenueBy, costsBy };
}

function accumulate(a: HistoryAccumulator, eco: Economy, dt: number): void {
  const h = dt / 3600;
  a.s += dt;
  a.visitors += eco.visitorsPerHour * h;
  a.revenue += eco.grossPerHour * h;
  a.costs += eco.costsPerHour * h;
  a.demandSecs += eco.demand * dt;
  a.satisfactionSecs += eco.satisfaction * dt;
  a.utilizationSecs += eco.utilization * dt;
  for (const r of eco.revenue) a.revenueBy[r.id] += r.perHour * h;
  for (const c of eco.costs) a.costsBy[c.id] += c.perHour * h;
}

/**
 * Adds dt seconds of the given economy to the (mutable) history. Intervals are
 * aligned to simTime, so online play and offline catch-up produce the same
 * samples. `simTime` is the time at the *start* of the step.
 */
export function recordHistory(history: HistoryState, eco: Economy, simTime: number, dt: number): void {
  const cfg = BALANCE.history;
  let t = simTime;
  let remaining = dt;
  while (remaining > 1e-9) {
    const toSample = cfg.sampleSeconds - (t % cfg.sampleSeconds);
    const toDay = cfg.daySeconds - (t % cfg.daySeconds);
    const part = Math.min(remaining, toSample, toDay);
    accumulate(history.current, eco, part);
    accumulate(history.today, eco, part);
    t += part;
    remaining -= part;
    if (Math.abs(t % cfg.sampleSeconds) < 1e-6 || cfg.sampleSeconds - (t % cfg.sampleSeconds) < 1e-6) {
      if (history.current.s > 1e-6) {
        history.samples.push(closeSample(history.current, t));
        if (history.samples.length > cfg.maxSamples) history.samples.splice(0, history.samples.length - cfg.maxSamples);
      }
      history.current = emptyAccumulator();
    }
    if (Math.abs(t % cfg.daySeconds) < 1e-6 || cfg.daySeconds - (t % cfg.daySeconds) < 1e-6) {
      if (history.today.s > 1e-6) {
        history.days.push(closeDay(history.today, t));
        if (history.days.length > cfg.maxDays) history.days.splice(0, history.days.length - cfg.maxDays);
      }
      history.today = emptyAccumulator();
    }
  }
}
