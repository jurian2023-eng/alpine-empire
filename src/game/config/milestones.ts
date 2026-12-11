import type { UpgradeId } from '../types';

/**
 * Milestones (Phase 04): orientation for the player, no forced tasks and no
 * rewards. They are reached by the resort's own development and recorded
 * once (state.milestones).
 */
export type MilestoneCondition =
  | { kind: 'built'; id: UpgradeId; level?: number }
  | { kind: 'anyBuilt'; ids: UpgradeId[] }
  | { kind: 'visitors'; value: number }
  | { kind: 'reputation'; value: number }
  | { kind: 'vehicles'; value: number }
  | { kind: 'facilities'; value: number };

export interface MilestoneDefinition {
  id: string;
  name: string;
  description: string;
  condition: MilestoneCondition;
}

export const MILESTONES: MilestoneDefinition[] = [
  { id: 'guests_1k', name: "1'000 Gäste", description: "Die ersten 1'000 Skifahrer waren auf der Arvenalp.", condition: { kind: 'visitors', value: 1_000 } },
  { id: 'first_project', name: 'Erstes Bauprojekt', description: 'Eine neue Anlage wurde fertiggestellt.', condition: { kind: 'facilities', value: 1 } },
  { id: 'first_restaurant', name: 'Erstes Restaurant', description: 'Gäste essen im eigenen Restaurant zu Mittag.', condition: { kind: 'built', id: 'restaurant' } },
  { id: 'first_chairlift', name: 'Erste Sesselbahn', description: 'Die Sesselbahn Schwarzgrat ist in Betrieb.', condition: { kind: 'built', id: 'chairlift' } },
  { id: 'guests_100k', name: "100'000 Gäste", description: 'Die Arvenalp ist in der Region bekannt.', condition: { kind: 'visitors', value: 100_000 } },
  { id: 'reputation_80', name: 'Ruf 80 %', description: 'Die Gäste empfehlen die Arvenalp weiter.', condition: { kind: 'reputation', value: 80 } },
  { id: 'first_lodging', name: 'Erste Übernachtungsgäste', description: 'Gästehaus oder Hotel haben eröffnet.', condition: { kind: 'anyBuilt', ids: ['guesthouse', 'hotel'] } },
  { id: 'second_area', name: 'Zweites Skigebiet', description: 'Die Sesselbahn Lärchenhang erschliesst den Osthang.', condition: { kind: 'built', id: 'larch_piste' } },
  { id: 'fleet_4', name: 'Fuhrpark mit 4 Fahrzeugen', description: 'Vier zusätzliche Fahrzeuge sind im Einsatz.', condition: { kind: 'vehicles', value: 4 } },
  { id: 'red_piste', name: 'Anspruchsvolle Piste', description: 'Die rote Piste Arvenhorn ist eröffnet.', condition: { kind: 'built', id: 'red_piste' } },
  { id: 'guests_1m', name: '1 Million Gäste', description: 'Eine Million Skifahrer seit der Gründung.', condition: { kind: 'visitors', value: 1_000_000 } },
  { id: 'first_hotel', name: 'Erstes Hotel', description: 'Das Hotel Edelweiss empfängt seine ersten Gäste.', condition: { kind: 'built', id: 'hotel' } },
  { id: 'first_gondola', name: 'Erste Gondelbahn', description: 'Kabinen schweben auf das Gletscherhorn.', condition: { kind: 'built', id: 'gondola' } },
  { id: 'black_piste', name: 'Schwarze Piste', description: 'Die schwarze Piste Gletscherhorn ist offen.', condition: { kind: 'built', id: 'black_piste' } },
  { id: 'reputation_95', name: 'Ruf 95 %', description: 'Die Arvenalp gehört zu den besten Skigebieten.', condition: { kind: 'reputation', value: 95 } },
  { id: 'guests_10m', name: '10 Millionen Gäste', description: 'Eine Legende der Alpen.', condition: { kind: 'visitors', value: 10_000_000 } },
];
