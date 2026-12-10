import type { UpgradeId } from '../types';

/**
 * Development stages of the resort (early → mid → late game and beyond).
 * Stages are milestones, not timers: each is reached through the player's own
 * investments and the guests' opinion. Stages marked `planned` describe
 * content of later phases; they are shown but cannot be reached yet.
 */
export type StageGoal =
  | { kind: 'level'; id: UpgradeId; level: number }
  | { kind: 'reputation'; value: number }
  | { kind: 'visitors'; value: number }
  | { kind: 'allLevels' };

export interface StageDefinition {
  id: string;
  name: string;
  phase: 'early' | 'mid' | 'late' | 'future';
  description: string;
  goals: StageGoal[];
  planned?: boolean;
}

export const STAGES: StageDefinition[] = [
  {
    id: 'village',
    name: 'Dorflift',
    phase: 'early',
    description: 'Ein Schlepplift, eine Übungspiste und eine kleine Kasse.',
    goals: [],
  },
  {
    id: 'family',
    name: 'Familienskigebiet',
    phase: 'early',
    description: 'Gepflegte Pisten, ein Kiosk und die erste Sesselbahn.',
    goals: [
      { kind: 'level', id: 'piste_grooming', level: 2 },
      { kind: 'level', id: 'kiosk', level: 1 },
      { kind: 'level', id: 'chairlift', level: 1 },
    ],
  },
  {
    id: 'regional',
    name: 'Regionales Skigebiet',
    phase: 'mid',
    description: 'Zwei Pisten, guter Ruf und Gäste aus der ganzen Region.',
    goals: [
      { kind: 'level', id: 'blue_piste', level: 1 },
      { kind: 'reputation', value: 80 },
      { kind: 'visitors', value: 100_000 },
    ],
  },
  {
    id: 'established',
    name: 'Etabliertes Skigebiet',
    phase: 'late',
    description: 'Ausgebaute Bahnen, Schneesicherheit und eine treue Kundschaft.',
    goals: [
      { kind: 'level', id: 'chairlift', level: 3 },
      { kind: 'level', id: 'snowmaking', level: 5 },
      { kind: 'reputation', value: 90 },
      { kind: 'visitors', value: 1_000_000 },
    ],
  },
  {
    id: 'complete',
    name: 'Vollausbau Arvenalp',
    phase: 'late',
    description: 'Alle heute verfügbaren Anlagen auf höchster Stufe.',
    goals: [{ kind: 'allLevels' }, { kind: 'visitors', value: 5_000_000 }],
  },
  {
    id: 'destination',
    name: 'Ferienregion',
    phase: 'future',
    description: 'Weitere Bahnen, rote und schwarze Pisten, neue Gästegruppen – folgt in einer späteren Version.',
    goals: [],
    planned: true,
  },
];
