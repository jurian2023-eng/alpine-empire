import { BALANCE } from './config/balance';
import { UPGRADE_IDS, type GameState, type UpgradeLevels } from './types';

/** Save schema version – see save/migrations.ts for the history. */
export const SAVE_VERSION = 2;

export function emptyUpgrades(): UpgradeLevels {
  const levels = {} as UpgradeLevels;
  for (const id of UPGRADE_IDS) levels[id] = 0;
  return levels;
}

export function createInitialState(now: number): GameState {
  return {
    version: SAVE_VERSION,
    createdAt: now,
    lastTickAt: now,
    simTime: 0,
    money: BALANCE.startMoney,
    reputation: BALANCE.startReputation,
    snowDepth: BALANCE.startSnowDepth,
    upgrades: emptyUpgrades(),
    stats: {
      totalVisitors: 0,
      totalRevenue: 0,
      totalCosts: 0,
      upgradesBought: 0,
      onlineSeconds: 0,
      offlineSeconds: 0,
    },
    tutorial: { introSeen: false, firstUpgradeDone: false },
  };
}

export function cloneState(state: GameState): GameState {
  return {
    ...state,
    upgrades: { ...state.upgrades },
    stats: { ...state.stats },
    tutorial: { ...state.tutorial },
  };
}
