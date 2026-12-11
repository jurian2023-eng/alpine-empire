import { create } from 'zustand';
import { economyOf } from '../game/management';
import type { OfflineResult } from '../game/offline';
import { createInitialState } from '../game/state';
import type { FacilityId } from '../game/facilities';
import type { Economy, GameState } from '../game/types';
import type { Settings } from './settings';
import { defaultSettings } from './settings';

export type AppPhase = 'loading' | 'title' | 'intro' | 'playing' | 'error';
/** 'construct' = Bauen (build sites, projects, fleet, goals), 'build' = Ausbau (upgrades). */
export type PanelId = 'resort' | 'construct' | 'build' | 'management' | 'finance' | 'settings';
/** Sections of «Betrieb» (Phase 05). */
export type ManagementTab = 'staff' | 'departments' | 'managers' | 'training' | 'autopilot' | 'reports';
export type ConstructTab = 'sites' | 'projects' | 'fleet' | 'goals';
/** Category filter of the build sites (BuildGroup or all). */
export type ConstructGroup = 'all' | 'lift' | 'piste' | 'gastronomy' | 'lodging' | 'service' | 'technical' | 'summer' | 'safety';

/** Something that happened while playing (completed project, milestone) – session only. */
export interface GameEvent {
  kind: 'completed' | 'milestone';
  id: string;
  level: number;
  at: number;
}
export type RenderMode = '3d' | '2d';
export type CameraView = 'overview' | 'village' | 'lift' | 'chairlift' | 'glacier' | 'larch';

export interface Toast {
  id: number;
  kind: 'success' | 'info' | 'warning' | 'error';
  text: string;
}

export interface AppState {
  phase: AppPhase;
  game: GameState;
  economy: Economy;
  settings: Settings;
  panel: PanelId;
  offlineReport: OfflineResult | null;
  /** Another tab/window took over the save – this one is paused. */
  suspended: boolean;
  fatalError: string | null;
  hasExistingSave: boolean;
  renderMode: RenderMode;
  renderError: string | null;
  lastSavedAt: number | null;
  saveError: string | null;
  toasts: Toast[];
  /** Increments on every purchase – lets the renderer play feedback effects. */
  purchaseFx: { id: string; n: number } | null;
  /** Facility whose info sheet is open (tapped in the world or opened from a menu). */
  selectedFacility: FacilityId | null;
  /** Active preset camera view; null after the player moved the camera freely. */
  cameraView: CameraView | null;
  /** Bumps when the UI requests a camera move (renderer follows). */
  cameraRequest: { view: CameraView; n: number } | null;
  /** Bumps when the UI wants the camera to frame a facility. */
  focusRequest: { id: FacilityId; n: number } | null;
  /** A new app version is waiting (service worker) – offer a reload. */
  updateAvailable: boolean;
  /** Phones: management panel at full height instead of the compact half. */
  panelExpanded: boolean;
  constructTab: ConstructTab;
  constructGroup: ConstructGroup;
  managementTab: ManagementTab;
  /** Latest completions and milestones (newest first). */
  events: GameEvent[];
}

const initialGame = createInitialState(Date.now());

export const useAppStore = create<AppState>(() => ({
  phase: 'loading',
  game: initialGame,
  economy: economyOf(initialGame),
  settings: defaultSettings(),
  panel: 'resort',
  offlineReport: null,
  suspended: false,
  fatalError: null,
  hasExistingSave: false,
  renderMode: '3d',
  renderError: null,
  lastSavedAt: null,
  saveError: null,
  toasts: [],
  purchaseFx: null,
  selectedFacility: null,
  cameraView: 'overview',
  cameraRequest: null,
  focusRequest: null,
  updateAvailable: false,
  panelExpanded: false,
  constructTab: 'sites',
  constructGroup: 'all',
  managementTab: 'staff',
  events: [],
}));

let toastId = 0;
export function pushToast(kind: Toast['kind'], text: string, ttl = 3200): void {
  const id = ++toastId;
  useAppStore.setState((s) => ({ toasts: [...s.toasts.slice(-3), { id, kind, text }] }));
  window.setTimeout(() => {
    useAppStore.setState((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) }));
  }, ttl);
}
