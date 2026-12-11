import { describe, expect, it } from 'vitest';
import { UPGRADES, UPGRADE_ORDER } from '../../src/game/config/upgrades';
import { formatDuration } from '../../src/game/format';
import { runStrategy, STRATEGIES, type StrategyRun } from '../support/strategies';

const H = 3600;
const CHECKPOINTS = [10 * 60, H, 8 * H, 24 * H, 72 * H, 7 * 24 * H, 14 * 24 * H, 30 * 24 * H];
const MAX_LEVELS = UPGRADE_ORDER.reduce((s, id) => s + UPGRADES[id].maxLevel, 0);
const TOTAL = 30 * 24 * H;

const runs = new Map<string, StrategyRun>();
// Phase 06: the 150 % price runs into the second winter – its summer
// reputation stays below the gondola's last requirement (see below).
const LONG = 50 * 24 * H;
for (const s of STRATEGIES) runs.set(s.id, runStrategy(s, s.id === 'priceMax' ? LONG : TOTAL, CHECKPOINTS, MAX_LEVELS, s.checkInEvery === 0 ? 20 : 10));

if (process.env.BALANCE_REPORT) {
  const fmt = (n: number) => Math.round(n).toLocaleString('de-CH');
  for (const run of runs.values()) {
    console.log(`\n### ${run.strategy.label}`);
    console.log('| Zeit | Stufen | Kontostand | Netto/h | Gäste/h | Ruf | investiert |');
    for (const s of run.snapshots) {
      console.log(`| ${formatDuration(s.t)} | ${s.levels}/${MAX_LEVELS} | ${fmt(s.money)} | ${fmt(s.netPerHour)} | ${fmt(s.visitorsPerHour)} | ${s.reputation.toFixed(0)} | ${fmt(s.invested)} |`);
    }
    console.log('Stufen am Ende', JSON.stringify(run.state.upgrades));
    console.log(`komplett ausgebaut: ${Number.isFinite(run.completedAt) ? formatDuration(run.completedAt) : 'nicht innerhalb von 30 Tagen'}; min Netto/h ${fmt(run.minNet)}; max Netto/h ${fmt(run.maxNet)}; min Kontostand ${fmt(run.minMoney)}`);
    const firsts = ['chairlift', 'blue_piste', 'restaurant', 'larch_lift', 'express_lift', 'hotel', 'gondola', 'black_piste'].map((id) => `${id} @ ${run.purchases.find((p) => p.id === id) ? formatDuration(run.purchases.find((p) => p.id === id)!.t) : '–'}`);
    console.log(firsts.join(', '));
  }
}

describe('long-term progression (30 days, real offline code)', () => {
  const active = runs.get('active')!;
  const checkin = runs.get('checkin8h')!;
  const daily = runs.get('daily')!;

  it('an always-online efficient player needs several days for the full build', () => {
    expect(active.completedAt).toBeGreaterThan(3 * 24 * H);
  });

  it('players visiting every 8 hours or once a day need about a week or longer', () => {
    expect(checkin.completedAt).toBeGreaterThan(4 * 24 * H);
    expect(daily.completedAt).toBeGreaterThan(6 * 24 * H);
  });

  it('Phase 04 content extends the full build well beyond the 5–7 days of 0.3', () => {
    expect(active.completedAt).toBeGreaterThan(9 * 24 * H);
    expect(daily.completedAt).toBeGreaterThan(12 * 24 * H);
  });

  it('the big projects arrive step by step: gondola and hotel only after the first day', () => {
    const first = (id: string) => active.purchases.find((p) => p.id === id)?.t ?? Infinity;
    expect(first('chairlift')).toBeLessThan(3 * H);
    expect(first('gondola')).toBeGreaterThan(24 * H);
    expect(first('hotel')).toBeGreaterThan(24 * H);
  });

  it('the current content can be completed (no dead end) within 30 days', () => {
    for (const id of ['active', 'checkin8h', 'daily', 'priceMin']) {
      expect(runs.get(id)!.completedAt).toBeLessThan(TOTAL);
    }
  });

  it('the 150 % price completes too, but only after its reputation recovers in the second winter', () => {
    // 42 days = one game year: in summer the expensive resort lacks the
    // reputation for the last gondola level, in the next winter it gets it.
    const max = runs.get('priceMax')!;
    expect(max.completedAt).toBeGreaterThan(TOTAL);
    expect(max.completedAt).toBeLessThan(LONG);
  });

  it('income grows strongly from the first hour to the developed resort', () => {
    const at = (t: number) => active.snapshots.find((s) => s.t === t)!;
    expect(at(H).netPerHour).toBeGreaterThan(at(10 * 60).netPerHour);
    expect(at(24 * H).netPerHour).toBeGreaterThan(at(H).netPerHour * 3);
  });

  // Phase 06: off-season and closed pistes (no snow, danger) cost standby
  // costs – a resort with nothing to offer may lose a little for a while, but
  // nobody ever goes into debt and the losses stay small against its season.
  it('every strategy stays solvent – no punishment for absence', () => {
    for (const run of runs.values()) {
      expect(run.minMoney).toBeGreaterThanOrEqual(0);
      expect(run.minNet).toBeGreaterThan(-0.1 * run.maxNet);
      expect(run.snapshots.at(-1)!.money + run.snapshots.at(-1)!.invested).toBeGreaterThan(run.snapshots[0].money + run.snapshots[0].invested);
    }
  });

  it('extreme prices earn less than the default price', () => {
    const maxP = runs.get('priceMax')!;
    const minP = runs.get('priceMin')!;
    const at = (run: StrategyRun, t: number) => run.snapshots.find((s) => s.t === t)!;
    for (const t of [24 * H, 72 * H]) {
      expect(at(maxP, t).invested + at(maxP, t).money).toBeLessThan(at(active, t).invested + at(active, t).money);
      expect(at(minP, t).invested + at(minP, t).money).toBeLessThan(at(active, t).invested + at(active, t).money);
    }
  });

  it('weekly visits are capped by the 24 h offline limit (no runaway growth)', () => {
    const weekly = runs.get('weekly')!;
    const s7 = weekly.snapshots.find((s) => s.t === 7 * 24 * H)!;
    const s14 = daily.snapshots.find((s) => s.t === 7 * 24 * H)!;
    expect(s7.invested + s7.money).toBeLessThan(s14.invested + s14.money);
  });

  it('all values stay finite', () => {
    for (const run of runs.values()) {
      for (const s of run.snapshots) {
        expect(Number.isFinite(s.money)).toBe(true);
        expect(Number.isFinite(s.netPerHour)).toBe(true);
      }
    }
  });
});
