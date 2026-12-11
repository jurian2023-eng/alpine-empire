import { describe, expect, it } from 'vitest';
import { formatDuration } from '../../src/game/format';
import type { ManagerId } from '../../src/game/config/staff';
import { ALL_MANAGERS, player, runPlayer, type Player, type PlayerRun } from '../support/autopilotPlayer';

/**
 * Phase 05 long-term balance: manual play against the Alpine Autopilot,
 * everything through the real game code (tests/support/autopilotPlayer.ts).
 *
 * - Always: manual vs. «Ausgewogen», daily visits, 14 days.
 * - LONGTERM_REPORT=1: the full matrix (manual and the four strategies ×
 *   visits every 8 h / daily / every 3 days, 126 days = 3 game years) and the manager sets
 *   (30 days). Output as Markdown tables for docs/AUTOPILOT.md.
 */
const H = 3600;
const D = 24 * H;
const fmt = (n: number) => Math.round(n).toLocaleString('de-CH');
const mio = (n: number) => (n / 1e6).toLocaleString('de-CH', { maximumFractionDigits: 1, minimumFractionDigits: 1 });

/** Everything ever earned and kept: money plus all investments. */
const worth = (run: PlayerRun, t: number) => {
  const s = run.snapshots.find((x) => x.t === t)!;
  return s.money + s.invested;
};
const at = (run: PlayerRun, t: number) => run.snapshots.find((x) => x.t === t)!;

describe('long-term: manual vs. autopilot (14 days, daily visits)', () => {
  const CPS = [D, 7 * D, 14 * D];
  const manual = runPlayer(player(null, 'daily'), 14 * D, CPS);
  const balanced = runPlayer(player('balanced', 'daily'), 14 * D, CPS);

  it('the autopilot keeps up with a manual player: income and value within 10 % or better', () => {
    for (const t of [7 * D, 14 * D]) {
      expect(at(balanced, t).netPerHour).toBeGreaterThan(0.9 * at(manual, t).netPerHour);
      expect(worth(balanced, t)).toBeGreaterThan(0.9 * worth(manual, t));
    }
  });

  it('… but does not run away from him (no dominant automation)', () => {
    for (const t of [7 * D, 14 * D]) {
      expect(at(balanced, t).netPerHour).toBeLessThan(1.5 * at(manual, t).netPerHour);
      expect(worth(balanced, t)).toBeLessThan(2 * worth(manual, t));
    }
  });

  it('the CEO arrives after the first day, the autopilot then acts on its own', () => {
    expect(balanced.ceoAt).toBeGreaterThan(D);
    expect(balanced.ceoAt).toBeLessThan(5 * D);
    expect(balanced.autoActions).toBeGreaterThan(20);
    expect(at(balanced, 14 * D).autoInvested).toBeGreaterThan(0);
  });

  it('never a loss, never below the reserve logic: money stays positive and finite', () => {
    for (const run of [manual, balanced]) {
      expect(run.minNet).toBeGreaterThan(0);
      for (const s of run.snapshots) {
        expect(Number.isFinite(s.money)).toBe(true);
        expect(s.money).toBeGreaterThanOrEqual(0);
      }
    }
  });
});

describe.runIf(!!process.env.LONGTERM_REPORT)('long-term report (126 days = 3 game years)', () => {
  const HORIZON = 126 * D;
  const CPS = [D, 7 * D, 14 * D, 30 * D, 60 * D, 90 * D, HORIZON];
  const REPORT_TIMEOUT = 1_200_000;
  const players: Player[] = [];
  for (const checkIn of ['8h', 'daily', 'rare'] as const) {
    players.push(player(null, checkIn));
    for (const strategy of ['balanced', 'growth', 'profit', 'satisfaction', 'full_build'] as const) players.push(player(strategy, checkIn));
  }

  it('prints the matrix', () => {
    const runs = players.map((p) => {
      const t0 = performance.now();
      const run = runPlayer(p, HORIZON, CPS);
      return { run, ms: performance.now() - t0 };
    });
    const lines = ['| Spieler | Zeit | Stufen | Kontostand (Mio.) | investiert (Mio.) | davon Autopilot | Netto/h | Gäste/h | Zufr. | Ruf | Zusatzpersonal | Manager |', '|---|---|---|---|---|---|---|---|---|---|---|---|'];
    for (const { run } of runs) {
      for (const s of run.snapshots) {
        lines.push(`| ${run.player.label} | ${formatDuration(s.t)} | ${s.levels} | ${mio(s.money)} | ${mio(s.invested)} | ${mio(s.autoInvested)} | ${fmt(s.netPerHour)} | ${fmt(s.visitorsPerHour)} | ${(s.satisfaction * 100).toFixed(1)} % | ${s.reputation.toFixed(0)} | ${s.extraStaff} | ${s.managers} |`);
      }
    }
    console.log(lines.join('\n'));
    const summary = ['| Spieler | CEO nach | voll ausgebaut nach | Autopilot-Aktionen | nach Vollausbau investiert | Rechenzeit |', '|---|---|---|---|---|---|'];
    for (const { run, ms } of runs) {
      summary.push(`| ${run.player.label} | ${Number.isFinite(run.ceoAt) ? formatDuration(run.ceoAt) : '–'} | ${Number.isFinite(run.completedAt) ? formatDuration(run.completedAt) : 'nicht in 126 Tagen'} | ${run.autoActions} | ${mio(run.spentAfterFull)} Mio. | ${(ms / 1000).toFixed(1)} s |`);
    }
    console.log(summary.join('\n'));
    const end = (r: PlayerRun) => r.snapshots[r.snapshots.length - 1];
    console.log('Stufen am Ende', runs.map(({ run }) => `${run.player.id}: ${end(run).levels}`).join(', '));
  }, REPORT_TIMEOUT);

  it('prints the manager sets (balanced, daily, 30 days)', () => {
    const sets: [string, readonly ManagerId[], boolean][] = [
      ['alle Manager', ALL_MANAGERS, true],
      ['Betrieb (Lift, Piste, Technik)', ['lift_manager', 'piste_manager', 'tech_lead', 'ceo'], true],
      ['Gäste (Gastro, Hotel, Marketing)', ['gastro_lead', 'hotel_manager', 'marketing_lead', 'ceo'], true],
      ['Geld (Finanzen, Bau, Marketing)', ['finance_manager', 'construction_lead', 'marketing_lead', 'ceo'], true],
      ['alle Manager, ohne Autopilot', ALL_MANAGERS, false],
    ];
    const lines = ['| Manager-Set | Zeit | Stufen | Kontostand + investiert (Mio.) | Netto/h | Gäste/h | Zufr. | Löhne/h |', '|---|---|---|---|---|---|---|---|'];
    const cps = [7 * D, 14 * D, 30 * D];
    for (const [name, managers, auto] of sets) {
      const run = runPlayer(player(auto ? 'balanced' : null, 'daily', { managers, suffix: name }), 30 * D, cps);
      for (const s of run.snapshots) {
        lines.push(`| ${name} | ${formatDuration(s.t)} | ${s.levels} | ${mio(s.money + s.invested)} | ${fmt(s.netPerHour)} | ${fmt(s.visitorsPerHour)} | ${(s.satisfaction * 100).toFixed(1)} % | ${fmt(s.payrollPerHour)} |`);
      }
    }
    console.log(lines.join('\n'));
  }, REPORT_TIMEOUT);
});
