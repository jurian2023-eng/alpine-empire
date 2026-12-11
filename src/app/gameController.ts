import { withPriceFactor } from '../game/analysis';
import { BALANCE } from '../game/config/balance';
import { UPGRADES } from '../game/config/upgrades';
import { withAutopilotSettings } from '../game/autopilot';
import { MAINTENANCE, MANAGERS, PROGRAMS, STAFF_GROUPS, type MaintenancePlanId, type ManagerId, type ProgramId, type StaffGroupId } from '../game/config/staff';
import {
  dismissManager,
  dismissStaff,
  economyOf,
  emptyManagementReport,
  hireManager,
  hireStaff,
  setMaintenancePlan,
  startTraining,
  type ManagementFailure,
  type ManagementResult,
} from '../game/management';
import { describeLogEntry } from '../game/managementText';
import { formatCHF } from '../game/format';
import { computeOfflineProgress } from '../game/offline';
import {
  clearSave,
  loadGame,
  parseSave,
  readSaveSessionId,
  SAVE_KEYS,
  saveGame,
  serializeSave,
} from '../game/save/saveSystem';
import { getBrowserStorage, MemoryStorage, type KeyValueStorage } from '../game/save/storage';
import { advance } from '../game/simulation';
import { createInitialState } from '../game/state';
import type { FacilityId } from '../game/facilities';
import { MILESTONES } from '../game/config/milestones';
import { formatDuration } from '../game/format';
import type { AutopilotSettings, GameState, ProgressReport, ReportSnapshot, UpgradeId } from '../game/types';
import { purchaseUpgrade } from '../game/upgrades';
import { EVENTS, type EventId } from '../game/config/world';
import { planEvent } from '../game/world';
import { logError, requestPersistentStorage } from './diagnostics';
import { applyUpdate } from './pwa';
import { loadSettings, saveSettings, type Settings } from './settings';
import { pushToast, useAppStore, type CameraView, type PanelId } from './store';

const TICK_MS = 250;
const AUTOSAVE_MS = 10_000;
/** Gaps longer than this while the page is open (e.g. suspended tab) get a report. */
const RESUME_REPORT_SECONDS = 5 * 60;

/**
 * An offline report that was not yet acknowledged survives an update reload
 * here (sessionStorage, this tab only). It is display-only: the credit itself
 * is already in the save, so restoring it can never pay out twice.
 */
const PENDING_REPORT_KEY = 'alpine-empire.pending-report';
const PENDING_REPORT_MAX_AGE_MS = 10 * 60 * 1000;

interface PendingReport {
  savedAt: number;
  createdAt: number;
  report: ProgressReport;
  elapsedMs: number;
  creditedSeconds: number;
  capped: boolean;
}

function sessionStore(): Storage | null {
  try {
    return typeof window !== 'undefined' ? window.sessionStorage : null;
  } catch {
    return null;
  }
}

function makeSessionId(): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `s-${Date.now().toString(36)}-${rand}`;
}

/**
 * Owns the authoritative GameState, drives the simulation clock, persists the
 * save and pushes snapshots into the React store. Rendering never mutates the
 * game state – it only reads snapshots.
 */
export class GameController {
  private storage: KeyValueStorage;
  private persistent: boolean;
  private persistRequested = false;
  private state: GameState;
  private readonly sessionId = makeSessionId();
  private tickTimer: number | null = null;
  private autosaveTimer: number | null = null;
  private started = false;

  constructor(private readonly now: () => number = () => Date.now()) {
    const browser = getBrowserStorage();
    this.persistent = browser !== null;
    this.storage = browser ?? new MemoryStorage();
    this.state = createInitialState(this.now());
  }

  init(): void {
    const settings = loadSettings(this.persistent ? this.storage : null);
    useAppStore.setState({ settings, renderMode: settings.render3d ? '3d' : '2d' });

    if (!this.persistent) {
      pushToast('warning', 'Lokaler Speicher nicht verfügbar – der Fortschritt wird nicht gespeichert.', 6000);
    }

    const now = this.now();
    const loaded = loadGame(this.storage, now);
    if (loaded.kind === 'error') {
      if (loaded.tooNew) {
        useAppStore.setState({ phase: 'error', fatalError: loaded.error });
        return;
      }
      pushToast('error', `Spielstand konnte nicht geladen werden: ${loaded.error}. Ein neues Spiel wurde gestartet.`, 8000);
      this.state = createInitialState(now);
    } else if (loaded.kind === 'loaded') {
      if (loaded.warning) pushToast('warning', loaded.warning, 7000);
      const result = computeOfflineProgress(loaded.state, now);
      this.state = result.state;
      if (result.anomaly === 'clock_backwards') {
        pushToast('warning', 'Die Geräteuhr wurde zurückgestellt – kein Offline-Fortschritt berechnet.', 6000);
      }
      if (result.creditedSeconds >= BALANCE.offline.reportThresholdSeconds) {
        useAppStore.setState({ offlineReport: result });
      } else {
        this.restorePendingReport(now);
      }
    } else {
      this.state = createInitialState(now);
    }

    try {
      sessionStore()?.removeItem(PENDING_REPORT_KEY);
    } catch {
      /* storage unavailable – nothing to clean up */
    }
    const hasExistingSave = loaded.kind === 'loaded';
    useAppStore.setState({ hasExistingSave, phase: 'title' });
    this.publish();
    // Persist immediately: lastTickAt is now anchored, so reloading cannot
    // credit the same offline interval twice.
    if (hasExistingSave) this.save();
    this.start();
  }

  private start(): void {
    if (this.started) return;
    this.started = true;
    this.tickTimer = window.setInterval(() => this.tick(), TICK_MS);
    this.autosaveTimer = window.setInterval(() => this.save(), AUTOSAVE_MS);
    document.addEventListener('visibilitychange', this.onVisibility);
    window.addEventListener('pagehide', this.onPageHide);
    window.addEventListener('storage', this.onStorage);
  }

  dispose(): void {
    if (this.tickTimer !== null) window.clearInterval(this.tickTimer);
    if (this.autosaveTimer !== null) window.clearInterval(this.autosaveTimer);
    document.removeEventListener('visibilitychange', this.onVisibility);
    window.removeEventListener('pagehide', this.onPageHide);
    window.removeEventListener('storage', this.onStorage);
    this.started = false;
  }

  private onVisibility = () => {
    if (document.visibilityState === 'hidden') {
      this.tick();
      this.save();
    } else {
      this.tick();
    }
  };

  private onPageHide = () => {
    this.tick();
    this.save();
  };

  private onStorage = (event: StorageEvent) => {
    if (event.key !== SAVE_KEYS.main || useAppStore.getState().suspended) return;
    const other = readSaveSessionId(event.newValue);
    if (!other || other === this.sessionId) return;
    // A tab still on the title screen is not playing yet: it follows the
    // active tab instead of pausing, and claims the save on "Weiterspielen".
    if (useAppStore.getState().phase === 'title') this.adoptStoredSave();
    else this.suspend();
  };

  /** Take over the save another tab just wrote (title screen only). */
  private adoptStoredSave(): void {
    const now = this.now();
    const loaded = loadGame(this.storage, now);
    if (loaded.kind !== 'loaded') return;
    this.state = computeOfflineProgress(loaded.state, now).state;
    useAppStore.setState({ hasExistingSave: true, offlineReport: null });
    this.publish();
  }

  private suspend(): void {
    this.dispose();
    useAppStore.setState({ suspended: true });
  }

  /** Advance the simulation up to the current wall-clock time. */
  tick(): void {
    if (useAppStore.getState().suspended) return;
    const now = this.now();
    const elapsed = (now - this.state.lastTickAt) / 1000;
    if (elapsed >= RESUME_REPORT_SECONDS || elapsed < 0 || !Number.isFinite(elapsed)) {
      const result = computeOfflineProgress(this.state, now);
      this.state = result.state;
      if (result.creditedSeconds >= RESUME_REPORT_SECONDS) {
        useAppStore.setState({ offlineReport: result });
        this.recordEvents(result.report, false);
      } else this.recordEvents(result.report, true);
      this.save();
    } else if (elapsed > 0) {
      const { state, report } = advance(this.state, elapsed, BALANCE.simStep, 'online');
      state.lastTickAt = now;
      state.stats.onlineSeconds += elapsed;
      this.state = state;
      const managed = report.management.actionCount > 0 || report.management.trainings.length > 0;
      if (report.completed.length > 0 || report.milestones.length > 0 || managed) {
        this.recordEvents(report, true);
        this.save();
      }
    }
    this.publish();
  }

  /**
   * Completed projects and reached milestones: listed in the build menu and,
   * while the player is watching, announced with a short notice.
   */
  private recordEvents(report: ProgressReport, announce: boolean): void {
    if (announce) {
      // The autopilot works in the background: a short notice per decision.
      for (const a of report.management.actions) pushToast('info', `Autopilot: ${describeLogEntry(a).title}`, 4500);
      for (const t of report.management.trainings) {
        const name = t.kind === 'program' ? PROGRAMS[t.id as ProgramId].name : `Führungsseminar ${MANAGERS[t.id as ManagerId].name}`;
        pushToast('success', `${name} abgeschlossen (Stufe ${t.level}).`, 4500);
      }
    }
    if (report.completed.length === 0 && report.milestones.length === 0) return;
    const at = this.now();
    const events = [
      ...report.completed.map((c) => ({ kind: 'completed' as const, id: c.id, level: c.level, at })),
      ...report.milestones.map((m) => ({ kind: 'milestone' as const, id: m, level: 0, at })),
    ];
    const store = useAppStore.getState();
    useAppStore.setState({ events: [...events.reverse(), ...store.events].slice(0, 12) });
    if (!announce) return;
    for (const c of report.completed) {
      const def = UPGRADES[c.id];
      const what = def.kind === 'vehicle' ? 'geliefert' : c.level > 1 ? `auf Stufe ${c.level} ausgebaut` : 'fertiggestellt und in Betrieb';
      pushToast('success', `${def.name} ${what}.`, 4500);
      const prev = useAppStore.getState().purchaseFx;
      useAppStore.setState({ purchaseFx: { id: c.id, n: (prev?.n ?? 0) + 1 } });
    }
    for (const m of report.milestones) {
      const def = MILESTONES.find((x) => x.id === m);
      if (def) pushToast('info', `Meilenstein erreicht: ${def.name}`, 5000);
    }
  }

  private publish(): void {
    useAppStore.setState({ game: this.state, economy: economyOf(this.state) });
  }

  /**
   * Writes the save. `claim` = an explicit player action in this tab
   * (continue, new game) that takes over the save from any other tab.
   */
  save(claim = false): boolean {
    const store = useAppStore.getState();
    if (store.suspended || store.phase === 'error' || store.phase === 'loading') return false;
    // Do not overwrite a save another tab wrote after us.
    const currentOwner = readSaveSessionId(this.storage.getItem(SAVE_KEYS.main));
    if (!claim && currentOwner && currentOwner !== this.sessionId && store.lastSavedAt !== null) {
      if (store.phase === 'title') this.adoptStoredSave();
      else this.suspend();
      return false;
    }
    const savedAt = this.now();
    const result = saveGame(this.storage, this.state, { appVersion: __APP_VERSION__, sessionId: this.sessionId, savedAt });
    if (result.ok) {
      useAppStore.setState({ lastSavedAt: savedAt, saveError: null });
      if (!this.persistRequested && this.persistent) {
        // ask once per session to protect the save from storage eviction
        this.persistRequested = true;
        void requestPersistentStorage();
      }
      return true;
    }
    if (store.saveError !== result.error) {
      logError('storage', result.error);
      pushToast('error', `Speichern fehlgeschlagen: ${result.error}`, 6000);
    }
    useAppStore.setState({ saveError: result.error });
    return false;
  }

  // ---------------------------------------------------------------- actions

  continueGame(): void {
    const next = this.state.tutorial.introSeen ? 'playing' : 'intro';
    useAppStore.setState({ phase: next });
    this.save(true);
  }

  finishIntro(): void {
    this.state = { ...this.state, tutorial: { ...this.state.tutorial, introSeen: true } };
    this.publish();
    this.save();
    useAppStore.setState({ phase: 'playing', panel: 'build' });
  }

  /** Sets the ticket price relative to the reference price (takes effect immediately). */
  setTicketFactor(factor: number): void {
    this.tick();
    const next = withPriceFactor(this.state, factor);
    if (next.pricing.ticketFactor === this.state.pricing.ticketFactor) return;
    this.state = next;
    this.publish();
    this.save();
    pushToast('success', `Tageskarte neu: ${formatCHF(economyOf(this.state).ticketPrice)}`);
  }

  // ------------------------------------------------------- management

  private applyManagement(result: ManagementResult, success: string): boolean {
    if (!result.ok) {
      pushToast(result.reason === 'insufficient_funds' ? 'warning' : 'info', MANAGEMENT_FAILURE[result.reason]);
      return false;
    }
    this.state = result.state;
    this.publish();
    this.save();
    pushToast('success', success);
    return true;
  }

  hireStaff(id: StaffGroupId, count = 1): boolean {
    this.tick();
    const result = hireStaff(this.state, id, count);
    const who = count === 1 ? STAFF_GROUPS[id].person : `${count} × ${STAFF_GROUPS[id].name}`;
    return this.applyManagement(result, `Eingestellt: ${who}${result.ok ? ` (${formatCHF(result.cost)})` : ''}.`);
  }

  dismissStaff(id: StaffGroupId, count = 1): boolean {
    this.tick();
    return this.applyManagement(dismissStaff(this.state, id, count), `${STAFF_GROUPS[id].name}: ${count} Stelle${count === 1 ? '' : 'n'} abgebaut.`);
  }

  hireManager(id: ManagerId): boolean {
    this.tick();
    const result = hireManager(this.state, id);
    return this.applyManagement(result, `${MANAGERS[id].name} eingestellt${result.ok ? ` (${formatCHF(result.cost)})` : ''}.`);
  }

  dismissManager(id: ManagerId): boolean {
    this.tick();
    return this.applyManagement(dismissManager(this.state, id), `${MANAGERS[id].name} hat das Unternehmen verlassen.`);
  }

  startTraining(kind: 'program' | 'seminar', id: ProgramId | ManagerId): boolean {
    this.tick();
    const result = startTraining(this.state, kind, id);
    const name = kind === 'program' ? PROGRAMS[id as ProgramId].name : `Führungsseminar ${MANAGERS[id as ManagerId].name}`;
    return this.applyManagement(result, `${name} gestartet${result.ok ? ` (${formatCHF(result.cost)})` : ''}.`);
  }

  setMaintenancePlan(plan: MaintenancePlanId): boolean {
    this.tick();
    return this.applyManagement(setMaintenancePlan(this.state, plan), `Wartungsplan: ${MAINTENANCE.plans[plan].name}.`);
  }

  updateAutopilot(patch: Partial<AutopilotSettings>): void {
    this.tick();
    this.state = withAutopilotSettings(this.state, patch);
    this.publish();
    this.save();
  }

  buyUpgrade(id: UpgradeId): boolean {
    this.tick();
    const result = purchaseUpgrade(this.state, id);
    if (!result.ok) {
      if (result.reason === 'insufficient_funds') pushToast('warning', 'Nicht genügend Guthaben.');
      else if (result.reason === 'locked') pushToast('info', 'Diese Erweiterung ist noch nicht freigeschaltet.');
      else if (result.reason === 'max_level') pushToast('info', 'Maximale Stufe erreicht.');
      else if (result.reason === 'in_construction') pushToast('info', 'Für diese Anlage läuft bereits ein Bauprojekt.');
      else if (result.reason === 'no_slot') pushToast('info', 'Kein freier Fahrzeugplatz – zuerst die Fahrzeughalle ausbauen.');
      else if (result.reason === 'queue_full') pushToast('info', 'Zu viele Bauprojekte geplant – warte, bis eines fertig ist.');
      return false;
    }
    this.state = result.state;
    this.publish();
    this.save();
    if (result.construction) {
      const project = this.state.construction.projects.find((p) => p.id === id);
      const kind = UPGRADES[id].kind === 'vehicle' ? 'Bestellt' : 'Bauauftrag erteilt';
      pushToast('success', `${kind}: ${UPGRADES[id].name} (${formatCHF(result.cost)}) – fertig in ca. ${formatDuration(project?.duration ?? 0)}.`, 4000);
    } else {
      const prev = useAppStore.getState().purchaseFx;
      useAppStore.setState({ purchaseFx: { id, n: (prev?.n ?? 0) + 1 } });
      pushToast('success', `${UPGRADES[id].name} – Stufe ${this.state.upgrades[id]} (${formatCHF(result.cost)})`);
    }
    return true;
  }

  /** Phase 06: the player plans an event (paid now, opens after its preparation). */
  planEvent(id: EventId): boolean {
    this.tick();
    const result = planEvent(this.state, id);
    const def = EVENTS[id];
    if (!result.ok) {
      const text: Record<typeof result.reason, string> = {
        season: 'Diese Veranstaltung passt nicht in die aktuelle Jahreszeit.',
        requires: 'Dafür fehlen noch Anlagen.',
        planned: 'Diese Veranstaltung ist bereits geplant.',
        busy: 'Es laufen bereits zwei Veranstaltungen.',
        cooldown: 'Diese Veranstaltung fand erst kürzlich statt.',
        money: 'Nicht genügend Guthaben.',
      };
      pushToast('info', text[result.reason]);
      return false;
    }
    this.state = result.state;
    this.publish();
    this.save();
    pushToast('success', `${def.name} geplant (${formatCHF(result.cost)}) – Beginn in ${def.prepDays} ${def.prepDays === 1 ? 'Spieltag' : 'Spieltagen'}.`, 4000);
    return true;
  }

  dismissOfflineReport(): void {
    useAppStore.setState({ offlineReport: null });
  }

  setPanel(panel: PanelId): void {
    useAppStore.setState(panel === 'resort' ? { panel } : { panel, selectedFacility: null });
  }

  /** Opens the info sheet of a facility (from a tap in the world or a menu). */
  selectFacility(id: FacilityId | null): void {
    useAppStore.setState({ selectedFacility: id });
  }

  /** From a management menu: close the panel, select and frame the facility. */
  showFacility(id: FacilityId): void {
    useAppStore.setState({ panel: 'resort', selectedFacility: id, focusRequest: { id, n: (useAppStore.getState().focusRequest?.n ?? 0) + 1 } });
  }

  setCameraView(view: CameraView): void {
    const n = (useAppStore.getState().cameraRequest?.n ?? 0) + 1;
    useAppStore.setState({ cameraRequest: { view, n }, cameraView: view });
  }

  updateSettings(patch: Partial<Settings>): void {
    const settings = { ...useAppStore.getState().settings, ...patch };
    saveSettings(this.persistent ? this.storage : null, settings);
    const update: Partial<ReturnType<typeof useAppStore.getState>> = { settings };
    if (patch.render3d !== undefined) {
      update.renderMode = patch.render3d ? '3d' : '2d';
      update.renderError = null;
    }
    useAppStore.setState(update);
  }

  /** Saves, then lets the waiting app version take over (page reloads). */
  installUpdate(): void {
    this.tick();
    this.save();
    this.stashPendingReport();
    if (!applyUpdate()) window.location.reload();
  }

  /** Keeps an unread offline report for the version that takes over. */
  private stashPendingReport(): void {
    const pending = useAppStore.getState().offlineReport;
    if (!pending) return;
    const data: PendingReport = {
      savedAt: this.now(),
      createdAt: this.state.createdAt,
      report: pending.report,
      elapsedMs: pending.elapsedMs,
      creditedSeconds: pending.creditedSeconds,
      capped: pending.capped,
    };
    try {
      sessionStore()?.setItem(PENDING_REPORT_KEY, JSON.stringify(data));
    } catch {
      /* best effort: without storage the report is simply not shown again */
    }
  }

  /** Shows a report stashed by stashPendingReport() – same game, recent only. */
  private restorePendingReport(now: number): void {
    let data: PendingReport | null = null;
    try {
      const raw = sessionStore()?.getItem(PENDING_REPORT_KEY);
      data = raw ? (JSON.parse(raw) as PendingReport) : null;
    } catch {
      data = null;
    }
    if (!data || !data.report || data.createdAt !== this.state.createdAt) return;
    const age = now - data.savedAt;
    if (!(age >= 0 && age <= PENDING_REPORT_MAX_AGE_MS)) return;
    const report: ProgressReport = {
      ...data.report,
      completed: Array.isArray(data.report.completed) ? data.report.completed.filter((c) => c && c.id in UPGRADES) : [],
      milestones: Array.isArray(data.report.milestones) ? data.report.milestones : [],
      management: data.report.management && Array.isArray(data.report.management.actions) ? data.report.management : emptyManagementReport(),
      start: validSnapshot(data.report.start),
      end: validSnapshot(data.report.end),
    };
    useAppStore.setState({
      offlineReport: {
        state: this.state,
        report,
        elapsedMs: data.elapsedMs,
        creditedSeconds: data.creditedSeconds,
        capped: data.capped,
        anomaly: 'none',
      },
    });
  }

  /** Called by the renderer when WebGL is unavailable or the context was lost. */
  reportRenderFailure(message: string): void {
    logError('render', message);
    useAppStore.setState({ renderMode: '2d', renderError: message });
  }

  retry3d(): void {
    useAppStore.setState({ renderMode: '3d', renderError: null });
  }

  resetGame(): void {
    clearSave(this.storage);
    this.state = createInitialState(this.now());
    this.publish();
    this.save(true);
    useAppStore.setState({ phase: 'intro', panel: 'resort', offlineReport: null, hasExistingSave: true });
    this.start();
    pushToast('info', 'Neues Skigebiet gegründet.');
  }

  exportSave(): { filename: string; text: string } {
    this.tick();
    const text = serializeSave(this.state, { appVersion: __APP_VERSION__, sessionId: this.sessionId, savedAt: this.now() });
    const d = new Date(this.now());
    const pad = (n: number) => String(n).padStart(2, '0');
    const filename = `alpine-empire-${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}_${pad(d.getHours())}${pad(d.getMinutes())}.json`;
    return { filename, text };
  }

  /** Validates an imported save; returns an error message or null on success. */
  importSave(text: string): string | null {
    const now = this.now();
    const parsed = parseSave(text, now);
    if (!parsed.ok) return parsed.error;
    // Imported saves continue from now – no offline credit for the file's age.
    this.state = { ...parsed.state, lastTickAt: now };
    this.publish();
    this.save();
    useAppStore.setState({ offlineReport: null, phase: this.state.tutorial.introSeen ? 'playing' : 'intro' });
    pushToast('success', 'Spielstand importiert.');
    return null;
  }

  getState(): GameState {
    return this.state;
  }
}

const MANAGEMENT_FAILURE: Record<ManagementFailure, string> = {
  insufficient_funds: 'Nicht genügend Guthaben.',
  locked: 'Diese Stelle ist noch nicht freigeschaltet.',
  max_reached: 'Höchststand erreicht.',
  not_hired: 'Diese Person ist nicht angestellt.',
  already_hired: 'Diese Stelle ist bereits besetzt.',
  in_training: 'Diese Weiterbildung läuft bereits.',
  no_slot: 'Es laufen bereits zwei Weiterbildungen – warte, bis eine fertig ist.',
  nothing_to_do: 'Dafür gibt es im Skigebiet noch keine Aufgabe.',
  invalid: 'Ungültige Auswahl.',
};

export const gameController = new GameController();

/** A stashed before/after snapshot is shown only if every number is valid. */
function validSnapshot(raw: unknown): ReportSnapshot | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const keys = ['money', 'reputation', 'visitorsPerHour', 'satisfaction', 'extraStaff', 'managers'] as const;
  return keys.every((k) => typeof r[k] === 'number' && Number.isFinite(r[k])) ? (r as unknown as ReportSnapshot) : null;
}
