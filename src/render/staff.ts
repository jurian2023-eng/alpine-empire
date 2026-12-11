import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { UpgradeId, UpgradeLevels } from '../game/types';
import type { HeightField } from './heightfield';
import { BUILD_SITES, SPOTS, TBAR, type SiteId } from './layout';
import { LIFT_ENTRIES, type ProjectSnapshot } from './expansion';
import { vertexColorMat } from './materials';
import { mulberry32 } from './noise';

/**
 * Phase 05 – visible staff. A handful of workers per role stand and walk
 * around where they work: lift attendants at the stations, technicians at
 * the workshop, service staff in front of restaurants and lodgings, ski
 * instructors at the school, construction crews on sites, the patrol at the
 * top stations. The number follows the staff of the resort (square-root
 * scaled, capped per quality) – it shows activity, not a head count.
 *
 * Two instanced meshes for all workers (clothes with instance colour,
 * fixed details), so the cost is two draw calls whatever the number.
 * Reads snapshots only.
 */

export type StaffRole = 'lift' | 'technician' | 'service' | 'instructor' | 'construction' | 'rescue';

export interface StaffSnapshot {
  /** People per role (basic staffing + additional staff). */
  counts: Partial<Record<StaffRole, number>>;
}

const ROLE_COLOR: Record<StaffRole, string> = {
  lift: '#c8352e',
  technician: '#ef7d22',
  service: '#f2efe8',
  instructor: '#2f6fd6',
  construction: '#f2c230',
  rescue: '#1f8a5b',
};

interface Spot {
  at: THREE.Vector2;
  /** Direction the worker paces along (unit). */
  dir: THREE.Vector2;
  range: number;
}

interface Worker {
  spot: Spot;
  color: THREE.Color;
  phase: number;
  speed: number;
  side: number;
}

const strip = (g: THREE.BufferGeometry) => {
  const ng = g.index ? g.toNonIndexed() : g;
  ng.deleteAttribute('uv');
  return ng;
};

function paint(g: THREE.BufferGeometry, color: string): THREE.BufferGeometry {
  const ng = strip(g);
  const c = new THREE.Color(color);
  const count = ng.getAttribute('position').count;
  const colors = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) colors.set([c.r, c.g, c.b], i * 3);
  ng.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return ng;
}

/** Worker figure (origin at the feet, facing +z): jacket and cap take the role colour. */
function workerGeometry(): { clothes: THREE.BufferGeometry; detail: THREE.BufferGeometry } {
  const torso = new THREE.BoxGeometry(0.46, 0.55, 0.3).translate(0, 1.0, 0);
  const armL = new THREE.BoxGeometry(0.12, 0.5, 0.14).translate(-0.29, 0.96, 0);
  const armR = new THREE.BoxGeometry(0.12, 0.5, 0.14).translate(0.29, 0.96, 0);
  const cap = new THREE.CylinderGeometry(0.17, 0.18, 0.12, 7).translate(0, 1.55, 0);
  const clothes = mergeGeometries([torso, armL, armR, cap].map(strip));
  const legs = paint(new THREE.BoxGeometry(0.38, 0.72, 0.26).translate(0, 0.36, 0), '#26303c');
  const head = paint(new THREE.IcosahedronGeometry(0.17, 0).translate(0, 1.42, 0), '#e9c3a0');
  const band = paint(new THREE.BoxGeometry(0.48, 0.06, 0.32).translate(0, 0.88, 0), '#e6eef5');
  const boots = paint(new THREE.BoxGeometry(0.4, 0.1, 0.34).translate(0, 0.05, 0.03), '#1a1d22');
  return { clothes, detail: mergeGeometries([legs, head, band, boots]) };
}

const v2 = (x: number, z: number) => new THREE.Vector2(x, z);

function siteFront(id: SiteId, out = 1.6): Spot {
  const s = BUILD_SITES[id];
  // the building faces +z in its local frame; staff stands in front of it
  const front = v2(Math.sin(s.rot), Math.cos(s.rot));
  const side = v2(Math.cos(s.rot), -Math.sin(s.rot));
  return { at: v2(s.x, s.z).addScaledVector(front, s.d / 2 + out), dir: side, range: Math.min(3, s.w / 3) };
}

function stationSpots(bottom: THREE.Vector2, top: THREE.Vector2, corridor: number, atTop: boolean): Spot {
  const along = top.clone().sub(bottom).normalize();
  const side = v2(-along.y, along.x);
  const base = atTop ? top.clone().addScaledVector(along, 2.5) : bottom.clone().addScaledVector(along, -3);
  return { at: base.addScaledVector(side, corridor + 2.2), dir: along, range: 1.4 };
}

const SERVICE_SITES: SiteId[] = ['restaurant', 'mountain_hut', 'panorama_restaurant', 'guesthouse', 'hotel', 'rental', 'souvenir_shop'];

/** Where each role works with the current levels and projects. */
export function staffSpots(u: UpgradeLevels, projects: ProjectSnapshot[], anchorOf: (id: UpgradeId) => THREE.Vector2 | null): Record<StaffRole, Spot[]> {
  const lifts: Spot[] = [stationSpots(TBAR.bottom, TBAR.top, TBAR.corridor, false)];
  const tops: Spot[] = [];
  for (const e of LIFT_ENTRIES) {
    if (u[e.upgrade] <= 0) continue;
    lifts.push(stationSpots(e.layout.bottom, e.layout.top, e.layout.corridor, false));
    lifts.push(stationSpots(e.layout.bottom, e.layout.top, e.layout.corridor, true));
    tops.push({ ...stationSpots(e.layout.bottom, e.layout.top, e.layout.corridor + 3, true), range: 2.5 });
  }
  if (tops.length === 0) tops.push({ ...stationSpots(TBAR.bottom, TBAR.top, TBAR.corridor + 2, true), range: 2 });

  const technicians: Spot[] = [{ at: SPOTS.garage.clone().add(v2(5.5, 4.5)), dir: v2(1, 0), range: 2.5 }];
  if (u.workshop > 0) technicians.push(siteFront('workshop', 2));
  if (u.vehicle_hall > 0) technicians.push(siteFront('vehicle_hall', 2));

  const service: Spot[] = [{ at: SPOTS.kiosk.clone().add(v2(0, 4.2)), dir: v2(1, 0), range: 1.6 }];
  for (const id of SERVICE_SITES) if (u[id] > 0) service.push(siteFront(id));

  const instructors: Spot[] = u.ski_school > 0 ? [siteFront('ski_school', 4), { ...siteFront('ski_school', 7), range: 4 }] : [];

  const construction: Spot[] = [];
  for (const p of projects) {
    if (!p.active) continue;
    const at = anchorOf(p.id);
    if (!at) continue;
    construction.push({ at: at.clone().add(v2(2.5, 3)), dir: v2(1, 0.3).normalize(), range: 2.5 });
    construction.push({ at: at.clone().add(v2(-2.5, 2)), dir: v2(0.2, 1).normalize(), range: 2 });
  }
  return { lift: lifts, technician: technicians, service, instructor: instructors, construction, rescue: tops };
}

/** Visible workers of a role: grows with the square root of the staff, at least one per spot. */
export function visibleCount(people: number, spots: number, cap: number): number {
  if (spots === 0 || people <= 0) return 0;
  return Math.min(cap, Math.max(spots, Math.round(Math.sqrt(people) * 1.6)));
}

export class StaffCrowd {
  readonly group = new THREE.Group();
  private clothes: THREE.InstancedMesh;
  private detail: THREE.InstancedMesh;
  private workers: Worker[] = [];
  private key = '';
  private m = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private p = new THREE.Vector3();
  private s = new THREE.Vector3(1, 1, 1);
  private up = new THREE.Vector3(0, 1, 0);

  constructor(
    private hf: HeightField,
    private max: number,
  ) {
    const geo = workerGeometry();
    const mat = vertexColorMat(0.85, 0, true);
    const clothesMat = new THREE.MeshStandardMaterial({ roughness: 0.85, flatShading: true });
    this.clothes = new THREE.InstancedMesh(geo.clothes, clothesMat, Math.max(1, max));
    this.detail = new THREE.InstancedMesh(geo.detail, mat, Math.max(1, max));
    for (const mesh of [this.clothes, this.detail]) {
      mesh.castShadow = true;
      mesh.frustumCulled = false;
      mesh.count = 0;
      this.group.add(mesh);
    }
    this.group.name = 'staff';
  }

  get count(): number {
    return this.workers.length;
  }

  /** Rebuilds the worker list when spots or counts change (cheap, deterministic). */
  configure(spots: Record<StaffRole, Spot[]>, counts: Partial<Record<StaffRole, number>>): void {
    const roles = Object.keys(ROLE_COLOR) as StaffRole[];
    const key = roles.map((r) => `${r}:${counts[r] ?? 0}:${spots[r].map((s) => `${s.at.x.toFixed(1)},${s.at.y.toFixed(1)}`).join(';')}`).join('|');
    if (key === this.key) return;
    this.key = key;
    const rand = mulberry32(5_051);
    const workers: Worker[] = [];
    const perRoleCap = Math.max(2, Math.round(this.max / 4));
    for (const role of roles) {
      const list = spots[role];
      const n = visibleCount(counts[role] ?? 0, list.length, perRoleCap);
      const color = new THREE.Color(ROLE_COLOR[role]);
      for (let i = 0; i < n && workers.length < this.max; i++) {
        workers.push({ spot: list[i % list.length], color, phase: rand() * Math.PI * 2, speed: 0.25 + rand() * 0.2, side: (rand() - 0.5) * 1.6 });
      }
    }
    this.workers = workers;
    for (let i = 0; i < workers.length; i++) this.clothes.setColorAt(i, workers[i].color);
    if (this.clothes.instanceColor) this.clothes.instanceColor.needsUpdate = true;
    this.clothes.count = this.detail.count = workers.length;
    this.update(0, 0);
  }

  /** Pacing back and forth with short stops (smooth sine with a flat top). */
  update(_dt: number, elapsed: number): void {
    const w = this.workers;
    for (let i = 0; i < w.length; i++) {
      const k = w[i];
      const t = elapsed * k.speed + k.phase;
      const wave = Math.sin(t);
      const offset = Math.max(-1, Math.min(1, wave * 1.4)) * k.spot.range;
      const moving = Math.cos(t);
      const x = k.spot.at.x + k.spot.dir.x * offset - k.spot.dir.y * k.side;
      const z = k.spot.at.y + k.spot.dir.y * offset + k.spot.dir.x * k.side;
      this.p.set(x, this.hf.heightAt(x, z), z);
      // face the walking direction; standing still: face the work
      const facing = Math.abs(wave) > 0.7 ? Math.atan2(k.spot.dir.y, -k.spot.dir.x) : Math.atan2(k.spot.dir.x * Math.sign(moving), k.spot.dir.y * Math.sign(moving));
      this.q.setFromAxisAngle(this.up, facing);
      this.m.compose(this.p, this.q, this.s);
      this.clothes.setMatrixAt(i, this.m);
      this.detail.setMatrixAt(i, this.m);
    }
    if (w.length > 0) {
      this.clothes.instanceMatrix.needsUpdate = true;
      this.detail.instanceMatrix.needsUpdate = true;
    }
  }

  dispose(): void {
    this.clothes.geometry.dispose();
    this.detail.geometry.dispose();
    (this.clothes.material as THREE.Material).dispose();
    this.clothes.dispose();
    this.detail.dispose();
  }
}
