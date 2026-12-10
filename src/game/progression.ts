import { formatNumber as fmt } from './format';
import { STAGES, type StageDefinition, type StageGoal } from './config/progression';
import { UPGRADES, UPGRADE_ORDER } from './config/upgrades';
import type { GameState } from './types';

export interface GoalStatus {
  goal: StageGoal;
  label: string;
  /** 0 … 1 */
  progress: number;
  done: boolean;
}

export interface ProgressionStatus {
  /** Index into STAGES of the highest stage reached. */
  index: number;
  current: StageDefinition;
  next: StageDefinition | null;
  goals: GoalStatus[];
}


export function goalStatus(state: GameState, goal: StageGoal): GoalStatus {
  switch (goal.kind) {
    case 'level': {
      const lvl = state.upgrades[goal.id];
      return { goal, label: `${UPGRADES[goal.id].name}: Stufe ${goal.level}`, progress: Math.min(1, lvl / goal.level), done: lvl >= goal.level };
    }
    case 'reputation':
      return { goal, label: `Ruf ${goal.value} %`, progress: Math.min(1, state.reputation / goal.value), done: state.reputation >= goal.value };
    case 'visitors':
      return {
        goal,
        label: `${fmt(goal.value)} Gäste insgesamt`,
        progress: Math.min(1, state.stats.totalVisitors / goal.value),
        done: state.stats.totalVisitors >= goal.value,
      };
    case 'allLevels': {
      const have = UPGRADE_ORDER.reduce((s, id) => s + state.upgrades[id], 0);
      const max = UPGRADE_ORDER.reduce((s, id) => s + UPGRADES[id].maxLevel, 0);
      return { goal, label: 'Alle Anlagen voll ausgebaut', progress: have / max, done: have >= max };
    }
  }
}

/** Highest stage whose goals (and those of all earlier stages) are met. */
export function progressionStatus(state: GameState): ProgressionStatus {
  let index = 0;
  for (let i = 1; i < STAGES.length; i++) {
    const stage = STAGES[i];
    if (stage.planned) break;
    if (!stage.goals.every((g) => goalStatus(state, g).done)) break;
    index = i;
  }
  const next = STAGES[index + 1] ?? null;
  return {
    index,
    current: STAGES[index],
    next,
    goals: next && !next.planned ? next.goals.map((g) => goalStatus(state, g)) : [],
  };
}
