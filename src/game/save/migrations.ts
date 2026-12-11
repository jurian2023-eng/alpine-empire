import { SAVE_VERSION } from '../state';

/**
 * Save migrations. Each entry upgrades raw save data from version N to N+1.
 * Data is treated as unknown JSON – normalizeState() validates the result.
 *
 * Version history:
 *  0 – pre-release prototype format (money/levels at top level, no stats)
 *  1 – Phase 01 format (GameState in envelope, 7 upgrades)
 *  2 – Phase 02: new facilities `chairlift` and `blue_piste` (start unbuilt)
 *  3 – Phase 03 (0.3.0-alpha): ticket pricing and bounded finance history.
 *      Existing resorts keep every level, money and statistic; the price
 *      starts at the reference price (factor 1) and the history starts empty.
 *  4 – Phase 04 (0.4.0-alpha): construction projects, new facilities and
 *      vehicles (all start unbuilt, levels are filled in by normalizeState),
 *      milestones. Milestones the resort already met are recorded silently.
 *  5 – Phase 05 (0.5.0-alpha): staff, managers, training, maintenance and the
 *      Alpine Autopilot. normalizeState() initialises them: no additional
 *      staff, no managers, standard maintenance, autopilot off – no extra
 *      costs for an existing resort, no automatic investments.
 *  6 – Phase 06 (0.6.0-alpha): calendar, weather, snow zones, events, summer
 *      offers and safety facilities (start unbuilt). normalizeState() creates
 *      the world: the calendar starts on 1 December at the resort's current
 *      simTime (it continues in winter), the weather seed comes from the
 *      creation time, the snow depth is spread over the three zones. New
 *      autopilot permissions start switched off.
 */
type RawState = Record<string, unknown>;

export const MIGRATIONS: Record<number, (raw: RawState) => RawState> = {
  0: (raw) => {
    // Prototype stored `levels` instead of `upgrades` and had no snow/stats.
    const { levels, ...rest } = raw;
    return {
      ...rest,
      upgrades: (raw.upgrades as unknown) ?? levels ?? {},
      version: 1,
    };
  },
  1: (raw) => {
    // Phase 02 adds two facilities. Existing resorts start without them; all
    // Phase 01 levels, money and statistics are kept unchanged.
    const upgrades = raw.upgrades && typeof raw.upgrades === 'object' ? (raw.upgrades as Record<string, unknown>) : {};
    return {
      ...raw,
      upgrades: { ...upgrades, chairlift: 0, blue_piste: 0 },
      version: 2,
    };
  },
  2: (raw) => ({
    ...raw,
    pricing: { ticketFactor: 1 },
    history: null, // normalizeState() creates an empty history
    version: 3,
  }),
  3: (raw) => ({
    ...raw,
    construction: { projects: [] },
    milestones: null, // normalizeState() records the milestones already met
    version: 4,
  }),
  4: (raw) => ({
    ...raw,
    management: null, // normalizeState() creates the default management
    version: 5,
  }),
  5: (raw) => ({
    ...raw,
    world: null, // normalizeState() creates the world (see normalizeWorld)
    version: 6,
  }),
};

export class SaveVersionError extends Error {
  constructor(public readonly found: number) {
    super(`Spielstand-Version ${found} ist neuer als diese Spielversion (${SAVE_VERSION}).`);
  }
}

export function migrateRawState(raw: RawState): RawState {
  let version = typeof raw.version === 'number' && Number.isInteger(raw.version) ? raw.version : 0;
  if (version > SAVE_VERSION) throw new SaveVersionError(version);
  let data = raw;
  while (version < SAVE_VERSION) {
    const migrate = MIGRATIONS[version];
    if (!migrate) throw new Error(`Keine Migration für Version ${version} vorhanden.`);
    data = migrate(data);
    version += 1;
    data.version = version;
  }
  return data;
}
