import { BALANCE } from './config/balance';
import { cloneHistory, emptyHistory } from './history';
import { cloneManagement, emptyManagement } from './management';
import { UPGRADE_IDS, type GameState, type UpgradeLevels } from './types';
import { DAY_SECONDS } from './config/world';
import { calendarStartDay, cloneWorld, createWorld, effectiveSnow, seedFrom } from './world';

/** Save schema version – see save/migrations.ts for the history. */
export const SAVE_VERSION = 6;

export function emptyUpgrades(): UpgradeLevels {
  const levels = {} as UpgradeLevels;
  for (const id of UPGRADE_IDS) levels[id] = 0;
  return levels;
}

export function createInitialState(now: number): GameState {
  // Phase 06: a new resort starts in the main season of year 1 (first calm day
  // from 16 December) with its own weather seed.
  const seed = seedFrom(now);
  const world = createWorld(seed, -calendarStartDay(seed) * DAY_SECONDS);
  return {
    version: SAVE_VERSION,
    createdAt: now,
    lastTickAt: now,
    simTime: 0,
    money: BALANCE.startMoney,
    reputation: BALANCE.startReputation,
    snowDepth: effectiveSnow(world.snow),
    upgrades: emptyUpgrades(),
    pricing: { ticketFactor: BALANCE.pricing.defaultFactor },
    stats: {
      totalVisitors: 0,
      totalRevenue: 0,
      totalCosts: 0,
      upgradesBought: 0,
      onlineSeconds: 0,
      offlineSeconds: 0,
    },
    history: emptyHistory(),
    tutorial: { introSeen: false, firstUpgradeDone: false },
    construction: { projects: [] },
    milestones: {},
    management: emptyManagement(),
    world,
  };
}

export function cloneState(state: GameState): GameState {
  return {
    ...state,
    upgrades: { ...state.upgrades },
    pricing: { ...state.pricing },
    stats: { ...state.stats },
    history: cloneHistory(state.history),
    tutorial: { ...state.tutorial },
    construction: { projects: state.construction.projects.map((p) => ({ ...p })) },
    milestones: { ...state.milestones },
    management: cloneManagement(state.management),
    world: cloneWorld(state.world),
  };
}
