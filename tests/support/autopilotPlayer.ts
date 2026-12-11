import { baseLevels, missingPartner, steadyFor } from '../../src/game/analysis';
import { upgradeManaged, withAutopilotSettings } from '../../src/game/autopilot';
import { AUTOPILOT_PERMISSION_IDS, MANAGERS, type AutopilotStrategyId, type ManagerId } from '../../src/game/config/staff';
import { UPGRADE_ORDER, UPGRADES } from '../../src/game/config/upgrades';
import { economyOf, forecastModifiers, headcount, hireManager, managerUnlocked, payroll } from '../../src/game/management';
import { computeOfflineProgress } from '../../src/game/offline';
import { advance } from '../../src/game/simulation';
import { createInitialState } from '../../src/game/state';
import type { GameState, ProgressReport, UpgradeId } from '../../src/game/types';
import { getUpgradeInfo, purchaseUpgrade, upgradeCost } from '../../src/game/upgrades';

/**
 * Phase 05 long-term players. Everything runs through the real game code:
 * online sessions via advance(…, 'online'), absences via
 * computeOfflineProgress() (24 h cap, offline autopilot), purchases via
 * purchaseUpgrade() and hireManager().
 *
 * - manual: buys the best investment on every visit (Phase 04 play, no management).
 * - autopilot: plays manually at first, hires every unlocked manager of its
 *   set as soon as it has twice the price, the CEO at 1.5 × the price; with
 *   the CEO it switches the autopilot on (strategy, offline, all
 *   permissions, the player's daily limit) and from then on only buys what
 *   no manager of its set looks after.
 */
export interface Player {
  id: string;
  label: string;
  /** Seconds between two visits. */
  checkInEvery: number;
  /** Seconds online per visit. */
  sessionSeconds: number;
  strategy: AutopilotStrategyId | null;
  /** Managers the player hires (CEO included for the autopilot). */
  managers: readonly ManagerId[];
  /** Autopilot daily spending limit the player chose. */
  dailyLimit: number;
}

export const ALL_MANAGERS: readonly ManagerId[] = [
  'lift_manager', 'piste_manager', 'marketing_lead', 'tech_lead', 'gastro_lead', 'construction_lead', 'finance_manager', 'hotel_manager', 'ceo',
];

export const CHECK_INS = {
  '8h': 8 * 3600,
  daily: 24 * 3600,
  rare: 3 * 24 * 3600,
} as const;

export interface PlayerSnapshot {
  t: number;
  money: number;
  levels: number;
  netPerHour: number;
  grossPerHour: number;
  visitorsPerHour: number;
  satisfaction: number;
  reputation: number;
  /** Everything ever invested (upgrades, managers, staff, training – manual and automatic). */
  invested: number;
  autoInvested: number;
  extraStaff: number;
  managers: number;
  payrollPerHour: number;
  ceoAt: number;
}

export interface PlayerRun {
  player: Player;
  state: GameState;
  snapshots: PlayerSnapshot[];
  minNet: number;
  completedAt: number;
  ceoAt: number;
  /** Autopilot investments after the full build (CHF). */
  spentAfterFull: number;
  autoActions: number;
}

const T0 = 1_700_000_000_000;
const MAX_LEVELS = UPGRADE_ORDER.reduce((s, id) => s + UPGRADES[id].maxLevel, 0);

function levelsOf(state: GameState): number {
  let n = 0;
  for (const id of UPGRADE_ORDER) n += state.upgrades[id];
  return n;
}

/** Best upgrade by payback among those the player still decides himself. */
function bestOwnUpgrade(state: GameState, own: (id: UpgradeId) => boolean): UpgradeId | null {
  const factor = state.pricing.ticketFactor;
  const mods = forecastModifiers(state);
  const levels = baseLevels(state);
  const base = steadyFor(levels, factor, mods).netPerHour;
  let best: UpgradeId | null = null;
  let bestScore = -Infinity;
  let cheapest: UpgradeId | null = null;
  let cheapestCost = Infinity;
  for (const id of UPGRADE_ORDER) {
    if (!own(id)) continue;
    const info = getUpgradeInfo(state, id);
    if ((info.status !== 'available' && info.status !== 'insufficient_funds') || info.cost === null) continue;
    if (info.cost < cheapestCost) {
      cheapestCost = info.cost;
      cheapest = id;
    }
    const partner = missingPartner(levels, id);
    const target = { ...levels, [id]: levels[id] + 1 };
    if (partner) target[partner] = Math.max(target[partner], 1);
    const cost = info.cost + (partner ? upgradeCost(partner, 0) : 0);
    const gain = steadyFor(target, factor, mods).netPerHour - base + (levels[id] === 0 ? 400 : 0);
    if (gain > 0 && gain / cost > bestScore) {
      bestScore = gain / cost;
      best = id;
    }
  }
  return best ?? cheapest;
}

export function runPlayer(player: Player, totalSeconds: number, checkpoints: number[], onlineStep = 10): PlayerRun {
  let state = createInitialState(T0);
  const run: PlayerRun = { player, state, snapshots: [], minNet: Infinity, completedAt: Infinity, ceoAt: Infinity, spentAfterFull: 0, autoActions: 0 };
  let invested = 0;
  let autoInvested = 0;
  let t = 0;
  const pending = [...checkpoints].sort((a, b) => a - b);

  const snap = (at: GameState, extraAuto = 0) => {
    const eco = economyOf(at);
    const hc = headcount(at.upgrades, at.management);
    run.snapshots.push({
      t,
      money: at.money,
      levels: levelsOf(at),
      netPerHour: eco.netPerHour,
      grossPerHour: eco.grossPerHour,
      visitorsPerHour: eco.visitorsPerHour,
      satisfaction: eco.satisfaction,
      reputation: at.reputation,
      invested: invested + extraAuto,
      autoInvested: autoInvested + extraAuto,
      extraStaff: hc.extra,
      managers: hc.managers,
      payrollPerHour: payroll(at.management),
      ceoAt: run.ceoAt,
    });
  };
  const credit = (report: ProgressReport) => {
    const spent = report.management.invested;
    if (spent > 0 && levelsOf(state) >= MAX_LEVELS) run.spentAfterFull += spent;
    invested += spent;
    autoInvested += spent;
    run.autoActions += report.management.actionCount;
  };
  const track = () => {
    run.minNet = Math.min(run.minNet, economyOf(state).netPerHour);
    if (run.completedAt === Infinity && levelsOf(state) >= MAX_LEVELS) run.completedAt = t;
  };

  const act = () => {
    // Managers first (they enable the autopilot), then the player's own purchases.
    for (const id of player.managers) {
      if (state.management.managers[id] > 0 || !managerUnlocked(state, id)) continue;
      const factor = id === 'ceo' ? 1.5 : 2;
      if (state.money < factor * MANAGERS[id].hireCost) continue;
      const r = hireManager(state, id);
      if (!r.ok) continue;
      state = r.state;
      invested += r.cost;
      if (id === 'ceo' && player.strategy) {
        run.ceoAt = t;
        const permissions = Object.fromEntries(AUTOPILOT_PERMISSION_IDS.map((p) => [p, true])) as Record<(typeof AUTOPILOT_PERMISSION_IDS)[number], boolean>;
        state = withAutopilotSettings(state, { enabled: true, offline: true, strategy: player.strategy, permissions, dailyLimit: player.dailyLimit });
      }
    }
    const auto = state.management.autopilot.enabled && state.management.managers.ceo > 0;
    const own = (id: UpgradeId) => !auto || !upgradeManaged(state, id);
    for (let guard = 0; guard < 200; guard++) {
      const id = bestOwnUpgrade(state, own);
      if (!id || getUpgradeInfo(state, id).status !== 'available') break;
      const r = purchaseUpgrade(state, id);
      if (!r.ok) break;
      state = r.state;
      invested += r.cost;
    }
  };

  while (t < totalSeconds) {
    // Online visit.
    let left = Math.min(player.sessionSeconds, totalSeconds - t);
    while (left > 0) {
      act();
      const dt = Math.min(onlineStep, left);
      const r = advance(state, dt, dt, 'online');
      state = r.state;
      credit(r.report);
      state.lastTickAt += dt * 1000;
      state.stats.onlineSeconds += dt;
      t += dt;
      left -= dt;
      track();
      while (pending.length && t >= pending[0]) {
        pending.shift();
        snap(state);
      }
    }
    act();
    // Absence until the next visit (one offline calculation, 24 h cap).
    const away = Math.min(player.checkInEvery - player.sessionSeconds, totalSeconds - t);
    if (away <= 0) continue;
    const start = state;
    const tStart = t;
    while (pending.length && pending[0] <= tStart + away) {
      const cp = pending.shift()!;
      t = cp;
      const r = computeOfflineProgress(start, start.lastTickAt + (cp - tStart) * 1000);
      snap(r.state, r.report.management.invested);
    }
    const r = computeOfflineProgress(start, start.lastTickAt + away * 1000);
    state = r.state;
    t = tStart + away;
    credit(r.report);
    track();
  }
  run.state = state;
  return run;
}

export interface PlayerOptions {
  /** Managers to hire (default: all with a strategy, none without). */
  managers?: readonly ManagerId[];
  /** Label/id suffix. */
  suffix?: string;
  /** Autopilot daily spending limit (default: the highest option). */
  dailyLimit?: number;
}

export function player(strategy: AutopilotStrategyId | null, checkIn: keyof typeof CHECK_INS, options: PlayerOptions = {}): Player {
  const labels: Record<AutopilotStrategyId, string> = { growth: 'Wachstum', profit: 'Nettogewinn', satisfaction: 'Zufriedenheit', balanced: 'Ausgewogen', full_build: 'Gebietsausbau' };
  const visits: Record<keyof typeof CHECK_INS, string> = { '8h': 'alle 8 h', daily: 'täglich', rare: 'alle 3 Tage' };
  const suffix = options.suffix ?? '';
  return {
    id: `${strategy ?? 'manual'}-${checkIn}${suffix ? '-' + suffix : ''}`,
    label: `${strategy ? 'Autopilot ' + labels[strategy] : 'Manuell'}, ${visits[checkIn]}${suffix ? ', ' + suffix : ''}`,
    checkInEvery: CHECK_INS[checkIn],
    sessionSeconds: 600,
    strategy,
    managers: options.managers ?? (strategy ? ALL_MANAGERS : []),
    dailyLimit: options.dailyLimit ?? 1_000_000_000,
  };
}
