import { SAVE_VERSION } from '../state';

/**
 * Save migrations. Each entry upgrades raw save data from version N to N+1.
 * Data is treated as unknown JSON – normalizeState() validates the result.
 *
 * Version history:
 *  0 – pre-release prototype format (money/levels at top level, no stats)
 *  1 – Phase 01 format (GameState in envelope)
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
