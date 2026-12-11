import * as THREE from 'three';
import type { FacilityId } from '../game/facilities';
import type { Economy, UpgradeId, UpgradeLevels } from '../game/types';
import { buildFacility, buildPlot, ConstructionSite, type FacilityModel } from './buildings';
import type { HeightField } from './heightfield';
import {
  BUILD_SITES,
  CAT_TRACK,
  CHAIRLIFT,
  EXPRESS_LIFT,
  GONDOLA,
  LARCH_LIFT,
  PISTE_BLACK,
  PISTE_BLUE,
  PISTE_LARCH,
  PISTE_RED,
  pisteCurve,
  SERVICE_ROUTE,
  TRAVERSE,
  type BuildSite,
  type LiftLayout,
  type PisteLayout,
  type PisteLayoutId,
  type SiteId,
} from './layout';
import { buildConstructionSite, ROPEWAY_SPECS, RopewayLift, stakesAlong } from './lifts';
import { PALETTE } from './materials';
import { mergeStatic } from './merge';
import { box, disposeObject } from './parts';
import { Polyline } from './path';
import { Piste } from './piste';
import type { LiftRig } from './lifts';
import type { SkierLift, SkierWorld } from './skiers';
import { ServiceVehicles, SnowmobileFleet, type GroomerKind } from './vehicles';
import { buildTrack } from './village';

/** Construction state of one facility as the renderer needs it. */
export interface ProjectSnapshot {
  id: UpgradeId;
  toLevel: number;
  /** 0 … 1 */
  progress: number;
  /** A crew works on it (false = planned, waiting for a free crew). */
  active: boolean;
}

export type RopewayKey = 'chairlift' | 'larch' | 'express' | 'gondola';

interface LiftEntry {
  upgrade: UpgradeId;
  key: RopewayKey;
  layout: LiftLayout;
  facility: FacilityId;
  label: string;
}

interface PisteEntry {
  upgrade: UpgradeId;
  layout: PisteLayout;
  facility: FacilityId;
  label: string;
  floodlights: boolean;
}

export const LIFT_ENTRIES: LiftEntry[] = [
  { upgrade: 'chairlift', key: 'chairlift', layout: CHAIRLIFT, facility: 'chairlift', label: 'SESSELBAHN' },
  { upgrade: 'larch_lift', key: 'larch', layout: LARCH_LIFT, facility: 'larch_lift', label: 'SESSELBAHN LÄRCHENHANG' },
  { upgrade: 'express_lift', key: 'express', layout: EXPRESS_LIFT, facility: 'express_lift', label: '6ER-SESSELBAHN' },
  { upgrade: 'gondola', key: 'gondola', layout: GONDOLA, facility: 'gondola', label: 'GONDELBAHN' },
];

export const PISTE_ENTRIES: PisteEntry[] = [
  { upgrade: 'blue_piste', layout: PISTE_BLUE, facility: 'blue_piste', label: 'BLAUE PISTE', floodlights: true },
  { upgrade: 'larch_piste', layout: PISTE_LARCH, facility: 'larch_piste', label: 'BLAUE PISTE', floodlights: true },
  { upgrade: 'red_piste', layout: PISTE_RED, facility: 'red_piste', label: 'ROTE PISTE', floodlights: true },
  { upgrade: 'black_piste', layout: PISTE_BLACK, facility: 'black_piste', label: 'SCHWARZE PISTE', floodlights: false },
];

const SITE_LABELS: Record<SiteId, string> = {
  restaurant: 'RESTAURANT',
  mountain_hut: 'BERGHÜTTE',
  panorama_restaurant: 'PANORAMA-RESTAURANT',
  guesthouse: 'GÄSTEHAUS',
  hotel: 'HOTEL',
  rental: 'SKIVERLEIH',
  ski_school: 'SKISCHULE',
  souvenir_shop: 'SOUVENIRLADEN',
  workshop: 'WERKSTATT',
  vehicle_hall: 'FAHRZEUGHALLE',
  parking_garage: 'PARKHAUS',
  hiking_trails: 'WANDERWEGE',
  bike_trails: 'BIKE-TRAILS',
  bike_rental: 'BIKE-VERLEIH',
  viewing_platform: 'AUSSICHTSPLATTFORM',
  summer_toboggan: 'SOMMERRODELBAHN',
  weather_station: 'WETTERSTATION',
  water_reservoir: 'SPEICHERSEE',
  wind_protection: 'WINDSCHUTZ',
  avalanche_protection: 'LAWINENVERBAUUNG',
  rescue_station: 'RETTUNGSSTATION',
};

const BIG_SITES = new Set<SiteId>(['hotel', 'panorama_restaurant', 'parking_garage', 'vehicle_hall', 'water_reservoir', 'summer_toboggan']);

function liftFrame(l: LiftLayout) {
  const dir = new THREE.Vector2().subVectors(l.top, l.bottom).normalize();
  return { dir, yaw: Math.atan2(dir.x, dir.y) };
}

/** Plot / works position for a lift: downhill of the valley station (outside queue and station). */
function liftPlotSpot(l: LiftLayout): THREE.Vector2 {
  const { dir } = liftFrame(l);
  return new THREE.Vector2(l.bottom.x, l.bottom.y).addScaledVector(dir, l.id === 'chairlift' ? -6 : -7).add(new THREE.Vector2(l.id === 'chairlift' ? -1 : 0, 0));
}

/** A point on the piste centre line (fraction from the top) and its side normal. */
function pisteSpot(p: PisteLayout, t: number, side = 0): { at: THREE.Vector2; yaw: number } {
  const curve = pisteCurve(p);
  const a = curve.getPointAt(Math.max(0, t - 0.02));
  const b = curve.getPointAt(Math.min(1, t + 0.02));
  const c = curve.getPointAt(t);
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const len = Math.hypot(dx, dz) || 1;
  const nx = -dz / len;
  const nz = dx / len;
  return { at: new THREE.Vector2(c.x + nx * side, c.z + nz * side), yaw: Math.atan2(nx, nz) };
}

/** Ground anchor of a Phase 04 (or generic) facility – highlight, effects, tests. */
export function expansionAnchor(id: FacilityId): THREE.Vector2 | null {
  const lift = LIFT_ENTRIES.find((e) => e.facility === id);
  if (lift) return lift.layout.bottom.clone();
  const piste = PISTE_ENTRIES.find((e) => e.facility === id);
  if (piste) return pisteSpot(piste.layout, 0.45).at;
  const site = BUILD_SITES[id as SiteId];
  if (site) return new THREE.Vector2(site.x, site.z);
  return null;
}

export interface ExpansionSnapshot {
  upgrades: UpgradeLevels;
  economy: Economy;
  projects: ProjectSnapshot[];
  /** Ids whose requirements are met (plots shown as available rather than locked). */
  unlocked: Partial<Record<UpgradeId, boolean>>;
}

/**
 * Owns everything the resort can build in Phase 04: rope lifts, pistes,
 * buildings, their plots and construction sites, plus the patrol and service
 * vehicles. Reads snapshots only; never mutates game state.
 */
export class ResortExpansion {
  readonly group = new THREE.Group();
  readonly rigs = new Map<RopewayKey, RopewayLift>();
  readonly pistes = new Map<PisteLayoutId, Piste>();
  readonly snowmobiles: SnowmobileFleet;
  readonly service: ServiceVehicles;
  private buildings = new Map<SiteId, FacilityModel>();
  private objects = new Map<string, THREE.Object3D>();
  private works = new Map<string, ConstructionSite>();
  private states = new Map<string, string>();
  private catTrack: THREE.Mesh;
  private traverse: THREE.Mesh;
  readonly catPath: Polyline;
  readonly traversePath: Polyline;
  /** Bumped whenever lifts, pistes or buildings appear or disappear. */
  structureVersion = 0;

  constructor(private hf: HeightField, beginner: Piste) {
    this.pistes.set('beginner', beginner);
    this.catTrack = buildTrack(hf, CAT_TRACK, 3.2);
    this.catTrack.visible = false;
    this.catTrack.name = 'cat-track';
    this.traverse = buildTrack(hf, TRAVERSE, 3.4);
    this.traverse.visible = false;
    this.traverse.name = 'traverse';
    this.group.add(this.catTrack, this.traverse);
    this.catPath = new Polyline(CAT_TRACK.map(([x, z]) => new THREE.Vector3(x, hf.heightAt(x, z), z)));
    this.traversePath = new Polyline(TRAVERSE.map(([x, z]) => new THREE.Vector3(x, hf.heightAt(x, z), z)));
    this.snowmobiles = new SnowmobileFleet(hf);
    this.snowmobiles.group.userData.facility = 'grooming';
    this.snowmobiles.group.name = 'snowmobiles';
    this.service = new ServiceVehicles(hf, SERVICE_ROUTE);
    this.service.group.userData.facility = 'workshop';
    this.service.group.name = 'service-vehicles';
    this.group.add(this.snowmobiles.group, this.service.group);
  }

  private setObject(key: string, obj: THREE.Object3D | null): void {
    const old = this.objects.get(key);
    if (old) {
      this.group.remove(old);
      disposeObject(old);
      this.objects.delete(key);
    }
    this.works.delete(key);
    if (obj) {
      obj.name = obj.name || key;
      this.objects.set(key, obj);
      this.group.add(obj);
    }
  }

  private setWorks(key: string, site: ConstructionSite | null): void {
    this.setObject(key, site?.group ?? null);
    if (site) this.works.set(key, site);
  }

  /** Returns true if lifts, pistes or buildings changed (skier world, glow, picking …). */
  sync(s: ExpansionSnapshot): boolean {
    const before = this.structureVersion;
    const project = (id: UpgradeId) => s.projects.find((p) => p.id === id) ?? null;

    for (const e of LIFT_ENTRIES) this.syncLift(e, s.upgrades[e.upgrade], project(e.upgrade), !!s.unlocked[e.upgrade]);
    for (const e of PISTE_ENTRIES) this.syncPiste(e, s.upgrades[e.upgrade], project(e.upgrade), !!s.unlocked[e.upgrade]);
    for (const site of Object.values(BUILD_SITES)) this.syncSite(site, s.upgrades[site.id], project(site.id), !!s.unlocked[site.id]);

    this.catTrack.visible = this.rigs.has('chairlift');
    this.traverse.visible = this.rigs.has('gondola') && this.pistes.has('red');

    // activity at the buildings follows the simulated utilisation
    for (const [id, model] of this.buildings) {
      const b = s.economy.buildings?.find((x) => x.id === id);
      const share = b ? (b.capacity > 0 ? b.served / b.capacity : 0) : 0.45;
      model.crowd.setActivity(b ? Math.max(0.12, share) : share);
    }
    const open = this.openPistes();
    const sleds = s.upgrades.snowmobile ?? 0;
    this.snowmobiles.configure([...open].reverse(), sleds);
    this.service.configure(s.upgrades.workshop > 0 ? (s.upgrades.service_vehicle ?? 0) : 0);
    return this.structureVersion !== before;
  }

  private syncLift(e: LiftEntry, level: number, p: ProjectSnapshot | null, unlocked: boolean): void {
    const state = level > 0 ? 'built' : p ? (p.active ? 'works' : 'planned') : unlocked ? 'plot' : 'locked';
    const key = `lift:${e.key}`;
    if (this.states.get(key) !== state) {
      this.states.set(key, state);
      const rig = this.rigs.get(e.key);
      if (state === 'built') {
        if (!rig) {
          const r = new RopewayLift(this.hf, ROPEWAY_SPECS[e.key]);
          r.group.name = e.key === 'chairlift' ? 'chairlift' : `lift-${e.key}`;
          this.rigs.set(e.key, r);
          this.group.add(r.group);
          this.structureVersion++;
        }
        this.setObject(key, null);
      } else {
        if (rig) {
          this.group.remove(rig.group);
          rig.dispose();
          disposeObject(rig.group);
          this.rigs.delete(e.key);
          this.structureVersion++;
        }
        const { yaw } = liftFrame(e.layout);
        const spot = liftPlotSpot(e.layout);
        const stakes = stakesAlong(e.layout.bottom, e.layout.top, 10);
        if (state === 'works') {
          const site = new ConstructionSite(this.hf, { x: spot.x, z: spot.y, rot: yaw + Math.PI, w: 6, d: 5 }, `BAU ${e.label}`, { crane: true, height: 5 });
          // survey stakes and the first tower foundations along the line
          site.group.attach(this.stakeLine(stakes, true));
          this.setWorks(key, site);
        } else {
          const label = state === 'planned' ? `GEPLANT · ${e.label}` : `BAUPLATZ ${e.label}`;
          this.setObject(key, buildConstructionSite(this.hf, spot, stakes, label, yaw + Math.PI, state === 'locked'));
        }
      }
    }
    this.syncMarker(`lift:${e.key}`, level, p, () => {
      const spot = liftPlotSpot(e.layout);
      return { x: spot.x, z: spot.y, rot: liftFrame(e.layout).yaw + Math.PI, crane: true };
    });
    const works = this.works.get(key);
    if (works && p) works.setProgress(p.progress);
  }

  private syncPiste(e: PisteEntry, level: number, p: ProjectSnapshot | null, unlocked: boolean): void {
    const state = level > 0 ? 'built' : p ? (p.active ? 'works' : 'planned') : unlocked ? 'plot' : 'locked';
    const key = `piste:${e.layout.id}`;
    if (this.states.get(key) !== state) {
      this.states.set(key, state);
      const piste = this.pistes.get(e.layout.id);
      if (state === 'built') {
        if (!piste) {
          const pi = new Piste(this.hf, e.layout, e.floodlights);
          pi.group.name = `piste-${e.layout.id}`;
          this.pistes.set(e.layout.id, pi);
          this.group.add(pi.group);
          this.structureVersion++;
        }
        this.setObject(key, null);
      } else {
        if (piste) {
          this.group.remove(piste.group);
          piste.dispose();
          disposeObject(piste.group);
          this.pistes.delete(e.layout.id);
          this.structureVersion++;
        }
        const stakes = e.layout.points.slice(0, -1).map(([x, z]) => new THREE.Vector2(x, z));
        const { at, yaw } = pisteSpot(e.layout, 0.18);
        if (state === 'works') {
          const site = new ConstructionSite(this.hf, { x: at.x, z: at.y, rot: yaw, w: 4, d: 3 }, `BAU ${e.label}`, { height: 2 });
          site.group.attach(this.stakeLine(stakes, false));
          this.setWorks(key, site);
        } else if (state === 'plot' || state === 'planned') {
          this.setObject(key, buildConstructionSite(this.hf, at, stakes, state === 'planned' ? `GEPLANT · ${e.label}` : `${e.label} · BAUPLATZ`, yaw));
        } else {
          this.setObject(key, null);
        }
      }
    }
    this.syncMarker(key, level, p, () => {
      const { at, yaw } = pisteSpot(e.layout, 0.18, e.layout.width / 2 + 3);
      return { x: at.x, z: at.y, rot: yaw, crane: false };
    });
    const works = this.works.get(key);
    if (works && p) works.setProgress(p.progress);
  }

  private syncSite(site: BuildSite, level: number, p: ProjectSnapshot | null, unlocked: boolean): void {
    const state = level > 0 ? `built:${level}` : p ? (p.active ? 'works' : 'planned') : unlocked ? 'plot' : 'locked';
    const key = `site:${site.id}`;
    if (this.states.get(key) !== state) {
      this.states.set(key, state);
      const old = this.buildings.get(site.id);
      if (old) {
        this.group.remove(old.group);
        disposeObject(old.group);
        this.buildings.delete(site.id);
        this.structureVersion++;
      }
      if (level > 0) {
        const model = buildFacility(this.hf, site, level);
        model.group.name = `building-${site.id}`;
        this.buildings.set(site.id, model);
        this.group.add(model.group);
        this.setObject(key, null);
        this.structureVersion++;
      } else if (state === 'works') {
        this.setWorks(key, new ConstructionSite(this.hf, site, `BAU ${SITE_LABELS[site.id]}`, { crane: BIG_SITES.has(site.id), height: BIG_SITES.has(site.id) ? 9 : 5 }));
      } else {
        const label = state === 'planned' ? `GEPLANT · ${SITE_LABELS[site.id]}` : `BAUPLATZ ${SITE_LABELS[site.id]}`;
        this.setObject(key, buildPlot(this.hf, site, label, state === 'locked'));
      }
    }
    this.syncMarker(key, level, p, () => {
      const c = Math.cos(site.rot);
      const sn = Math.sin(site.rot);
      const off = site.w / 2 + 2.6;
      return { x: site.x + c * off, z: site.z - sn * off, rot: site.rot, crane: true };
    });
    const works = this.works.get(key);
    if (works && p) works.setProgress(p.progress);
  }

  /** Extension of an existing facility to the next level: small crane + progress sign. */
  private syncMarker(base: string, level: number, p: ProjectSnapshot | null, where: () => { x: number; z: number; rot: number; crane: boolean }): void {
    const key = `${base}:upgrade`;
    const want = level > 0 && p ? `L${p.toLevel}${p.active ? '' : 'q'}` : '';
    if ((this.states.get(key) ?? '') !== want) {
      this.states.set(key, want);
      if (want) {
        const w = where();
        const label = p!.active ? `AUSBAU STUFE ${p!.toLevel}` : `GEPLANT STUFE ${p!.toLevel}`;
        this.setWorks(key, new ConstructionSite(this.hf, { x: w.x, z: w.z, rot: w.rot, w: 2.4, d: 2.4 }, label, { minimal: true, fence: false, crane: w.crane && p!.active, height: 2 }));
      } else {
        this.setObject(key, null);
      }
    }
    const works = this.works.get(key);
    if (works && p) works.setProgress(p.progress);
  }

  /** Merged survey stakes (world coordinates); lifts also get concrete tower foundations. */
  private stakeLine(points: THREE.Vector2[], foundations: boolean): THREE.Group {
    const g = new THREE.Group();
    for (const p of points) {
      const y = this.hf.heightAt(p.x, p.y);
      g.add(box(0.12, 1.4, 0.12, PALETTE.woodLight, p.x, y + 0.7, p.y));
      g.add(box(0.16, 0.3, 0.16, PALETTE.orange, p.x, y + 1.45, p.y));
      if (foundations) g.add(box(1.0, 0.5, 1.0, PALETTE.stone, p.x + 1.2, y + 0.15, p.y));
    }
    return mergeStatic(g);
  }

  /** Open pistes in a stable order (beginner first). */
  openPistes(): Piste[] {
    const order: PisteLayoutId[] = ['beginner', 'blue', 'larch_blue', 'red', 'black'];
    return order.map((id) => this.pistes.get(id)).filter((p): p is Piste => !!p);
  }

  /** Lifts and their routes for the visual skiers. */
  skierWorld(tbar: LiftRig): SkierWorld {
    const beginner = this.pistes.get('beginner')!;
    const blue = this.pistes.get('blue');
    const larch = this.pistes.get('larch_blue');
    const red = this.pistes.get('red');
    const black = this.pistes.get('black');
    const lifts: SkierLift[] = [{ rig: tbar, routes: [{ piste: beginner, skills: [0, 1, 2] }], preference: [-10, 4, 15] }];
    const chair = this.rigs.get('chairlift');
    if (chair) {
      lifts.push({
        rig: chair,
        routes: blue ? [{ piste: blue, skills: [0, 1, 2] }] : [{ piste: beginner, track: this.catPath, skills: [0, 1, 2] }],
        preference: [25, 0, -8],
      });
    }
    const larchRig = this.rigs.get('larch');
    if (larchRig && larch) lifts.push({ rig: larchRig, routes: [{ piste: larch, skills: [0, 1, 2] }], preference: [30, -4, 0] });
    const express = this.rigs.get('express');
    if (express && red) lifts.push({ rig: express, routes: [{ piste: red, skills: [1, 2] }], preference: [99, -6, -10] });
    const gondola = this.rigs.get('gondola');
    if (gondola) {
      const routes = [];
      if (black) routes.push({ piste: black, skills: [2] });
      if (red) routes.push({ piste: red, track: this.traversePath, skills: [1, 2] });
      if (routes.length > 0) lifts.push({ rig: gondola, routes, preference: [99, 6, -12] });
    }
    return { lifts, home: beginner };
  }

  /** Piste groomers: base grooming upgrade + compact and winch groomers of the fleet. */
  groomerPlan(u: UpgradeLevels): { piste: Piste; kind: GroomerKind }[] {
    const open = this.openPistes();
    const easy = open.filter((p) => p.layout.id !== 'red' && p.layout.id !== 'black');
    const steep = open.filter((p) => p.layout.id === 'red' || p.layout.id === 'black');
    const plan: { piste: Piste; kind: GroomerKind }[] = [];
    const level = u.piste_grooming;
    const standard = level > 0 ? 1 + (level >= 3 ? 1 : 0) + (level >= 6 ? 1 : 0) : 0;
    for (let i = 0; i < standard; i++) plan.push({ piste: easy[Math.min(i, easy.length - 1)], kind: 'standard' });
    for (let i = 0; i < (u.groomer_compact ?? 0); i++) plan.push({ piste: easy[(i + 1) % easy.length], kind: 'compact' });
    const winchTargets = steep.length > 0 ? steep : easy;
    for (let i = 0; i < (u.groomer_winch ?? 0); i++) plan.push({ piste: winchTargets[i % winchTargets.length], kind: 'winch' });
    return plan;
  }

  /** Lamp heads of lifts, pistes and buildings (night glow). */
  lamps(): THREE.Vector3[] {
    const out: THREE.Vector3[] = [];
    for (const [id, p] of this.pistes) if (id !== 'beginner') out.push(...p.lamps);
    for (const r of this.rigs.values()) out.push(...r.lamps);
    for (const b of this.buildings.values()) out.push(...b.lamps);
    return out;
  }

  setNight(level: number): void {
    for (const [id, p] of this.pistes) if (id !== 'beginner') p.setNight(level);
  }

  setGrooming(level: number): void {
    for (const p of this.pistes.values()) p.setGrooming(level);
  }

  update(dt: number): void {
    for (const w of this.works.values()) w.update(dt);
    this.snowmobiles.update(dt);
    this.service.update(dt);
  }

  /** Counts for diagnostics and tests. */
  info() {
    return {
      lifts: [...this.rigs.keys()],
      pistes: [...this.pistes.keys()],
      buildings: [...this.buildings.keys()],
      sites: [...this.works.keys()],
      plots: [...this.objects.keys()].filter((k) => !this.works.has(k)),
      snowmobiles: this.snowmobiles.count,
      serviceVehicles: this.service.count,
    };
  }

  dispose(): void {
    for (const r of this.rigs.values()) r.dispose();
    for (const [id, p] of this.pistes) if (id !== 'beginner') p.dispose();
  }
}
