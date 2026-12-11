import * as THREE from 'three';
import type { HeightField } from './heightfield';
import { litMat, mat, PALETTE } from './materials';
import { box, cylinder } from './parts';
import { Polyline } from './path';
import type { Piste } from './piste';
import { mergeStatic } from './merge';

export type GroomerKind = 'standard' | 'compact' | 'winch';

/** Groomer model, merged into a few draw calls (it moves as one piece). */
function buildGroomerModel(kind: GroomerKind = 'standard'): THREE.Group {
  return mergeStatic(groomerParts(kind));
}

function groomerParts(kind: GroomerKind = 'standard'): THREE.Group {
  if (kind === 'compact') {
    const c = groomerParts('standard');
    c.scale.setScalar(0.78);
    return c;
  }
  const g = new THREE.Group();
  if (kind === 'winch') {
    // winch groomer: heavier body, winch drum and boom on the back
    g.add(box(0.6, 0.6, 3.0, '#22272e', -1.0, 0.3, 0));
    g.add(box(0.6, 0.6, 3.0, '#22272e', 1.0, 0.3, 0));
    g.add(box(1.8, 0.7, 2.7, PALETTE.gold, 0, 0.9, -0.05));
    g.add(box(1.4, 0.8, 1.2, PALETTE.gold, 0, 1.6, 0.45));
    g.add(box(1.3, 0.5, 0.06, '#9fd6f5', 0, 1.65, 1.06, { roughness: 0.15, metalness: 0.4 }));
    g.add(box(2.6, 0.6, 0.2, PALETTE.steel, 0, 0.5, 1.8));
    g.add(box(2.3, 0.4, 0.7, PALETTE.steelDark, 0, 0.4, -1.85));
    const drum = cylinder(0.45, 0.45, 1.1, PALETTE.steelDark, 10);
    drum.rotation.z = Math.PI / 2;
    drum.position.set(0, 1.6, -0.9);
    g.add(drum);
    const boom = box(0.18, 0.18, 2.6, PALETTE.red, 0, 2.5, -0.6);
    boom.rotation.x = -0.6;
    g.add(boom);
    const head = litMat('#fff6d8', '#fff1c4', 0.8, 3.5);
    for (const x of [-0.5, 0.5]) {
      const l = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.14, 0.06), head);
      l.position.set(x, 2.05, 1.06);
      g.add(l);
    }
    const beacon = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.14, 0.18), litMat('#ffb000', '#ff9a00', 1.2, 3.5));
    beacon.position.set(0, 2.05, 0.3);
    g.add(beacon);
    return g;
  }
  g.add(box(0.5, 0.55, 2.6, '#22272e', -0.85, 0.28, 0));
  g.add(box(0.5, 0.55, 2.6, '#22272e', 0.85, 0.28, 0));
  g.add(box(1.6, 0.6, 2.3, PALETTE.red, 0, 0.8, -0.05));
  g.add(box(1.3, 0.75, 1.1, PALETTE.red, 0, 1.45, 0.25));
  g.add(box(1.2, 0.5, 0.06, '#9fd6f5', 0, 1.5, 0.82, { roughness: 0.15, metalness: 0.4 }));
  g.add(box(2.3, 0.55, 0.18, PALETTE.steel, 0, 0.45, 1.55, { metalness: 0.4 }));
  g.add(box(2.1, 0.35, 0.6, PALETTE.steelDark, 0, 0.35, -1.6));
  const head = litMat('#fff6d8', '#fff1c4', 0.8, 3.5);
  for (const x of [-0.45, 0.45]) {
    const l = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.14, 0.06), head);
    l.position.set(x, 1.9, 0.82);
    g.add(l);
  }
  const beacon = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.14, 0.18), litMat('#ffb000', '#ff9a00', 1.2, 3.5));
  beacon.position.set(0, 1.9, 0.1);
  g.add(beacon);
  return g;
}

interface Groomer {
  obj: THREE.Group;
  kind: GroomerKind;
  piste: Piste;
  d: number;
  dir: 1 | -1;
  lane: number;
}

/**
 * Piste groomers working along the pistes in lanes (they reverse at the ends
 * and switch lanes). Count grows with the grooming level and the blue piste.
 */
export class GroomerFleet {
  readonly group = new THREE.Group();
  private groomers: Groomer[] = [];
  private tmp = new THREE.Vector3();
  private ahead = new THREE.Vector3();
  private n = new THREE.Vector2();

  constructor(private hf: HeightField) {}

  get count(): number {
    return this.groomers.length;
  }

  /** Assigns groomers to pistes (one entry per vehicle). */
  configure(plan: { piste: Piste; kind: GroomerKind }[]): void {
    while (this.groomers.length > plan.length) {
      const g = this.groomers.pop();
      if (g) this.group.remove(g.obj);
    }
    plan.forEach(({ piste, kind }, i) => {
      let g = this.groomers[i];
      if (g && g.kind !== kind) {
        this.group.remove(g.obj);
        g.obj = buildGroomerModel(kind);
        g.kind = kind;
        this.group.add(g.obj);
      }
      if (!g) {
        const obj = buildGroomerModel(kind);
        this.group.add(obj);
        g = { obj, kind, piste, d: piste.center.length * ((0.3 + i * 0.25) % 0.9), dir: i % 2 ? 1 : -1, lane: i % 2 ? 1.6 : -1.6 };
        this.groomers.push(g);
      }
      if (g.piste !== piste) {
        g.piste = piste;
        g.d = Math.min(Math.max(3, g.d), piste.center.length - 4);
      }
    });
  }

  update(dt: number, night: number): void {
    // at night the groomers work faster (main shift)
    const speed = 1.0 + night * 0.8;
    for (const g of this.groomers) {
      const len = g.piste.center.length;
      g.d += g.dir * speed * (g.kind === 'winch' ? 0.8 : g.kind === 'compact' ? 1.15 : 1) * dt;
      if (g.d > len - 3) {
        g.d = len - 3;
        g.dir = -1;
        g.lane = -g.lane;
      } else if (g.d < 3) {
        g.d = 3;
        g.dir = 1;
        g.lane = -g.lane;
      }
      const lane = g.lane * Math.min(1, g.piste.halfWidthAt(g.d) / 3);
      g.piste.center.at(g.d, this.tmp);
      g.piste.normalAt(g.d, this.n);
      this.tmp.x += this.n.x * lane;
      this.tmp.z += this.n.y * lane;
      g.piste.center.at(g.d + g.dir * 1.5, this.ahead);
      this.ahead.x += this.n.x * lane;
      this.ahead.z += this.n.y * lane;
      const y = this.hf.heightAt(this.tmp.x, this.tmp.z);
      const yAhead = this.hf.heightAt(this.ahead.x, this.ahead.z);
      g.obj.position.set(this.tmp.x, y + 0.05, this.tmp.z);
      g.obj.rotation.set(0, 0, 0);
      g.obj.rotation.y = Math.atan2(this.ahead.x - this.tmp.x, this.ahead.z - this.tmp.z);
      g.obj.rotateX(-Math.atan2(yAhead - y, 1.5));
    }
  }

  /** First groomer position (camera focus / picking). */
  positions(): THREE.Vector3[] {
    return this.groomers.map((g) => g.obj.position);
  }
}

export interface CannonNozzle {
  position: THREE.Vector3;
  direction: THREE.Vector3;
}

interface Cannon {
  head: THREE.Group;
  baseYaw: number;
  phase: number;
  nozzle: CannonNozzle;
  top: THREE.Vector3;
}

/** Snow cannons at the piste edges; they slowly sweep across the piste. */
export class SnowCannons {
  readonly group = new THREE.Group();
  readonly nozzles: CannonNozzle[] = [];
  private cannons: Cannon[] = [];
  private time = 0;

  constructor(hf: HeightField, pistes: Piste[], level: number) {
    const count = Math.min(8, level);
    // masts and bases of all cannons share one merged mesh; only the heads turn
    const statics = new THREE.Group();
    const n = new THREE.Vector2();
    const p = new THREE.Vector3();
    for (let i = 0; i < count; i++) {
      // alternate between pistes once the blue piste exists
      const piste = pistes[i % pistes.length];
      const k = Math.floor(i / pistes.length);
      const perPiste = Math.ceil(count / pistes.length);
      const t = 0.12 + ((k + 0.5) / Math.max(perPiste, 3)) * 0.78;
      const d = piste.center.length * Math.min(0.92, t);
      const side = (i + k) % 2 === 0 ? 1 : -1;
      piste.center.at(d, p);
      piste.normalAt(d, n);
      const off = piste.halfWidthAt(d) + 1.3;
      const x = p.x + n.x * side * off;
      const z = p.z + n.y * side * off;
      const y = hf.heightAt(x, z);
      const cannon = new THREE.Group();
      const mast = cylinder(0.08, 0.1, 2.4, PALETTE.steel, 6);
      mast.position.set(x, y + 1.2, z);
      statics.add(mast);
      statics.add(box(0.6, 0.3, 0.6, PALETTE.steelDark, x, y + 0.15, z));
      const head = new THREE.Group();
      const barrel = cylinder(0.32, 0.22, 0.9, '#f2b234', 10);
      barrel.rotation.x = Math.PI / 2.6;
      barrel.position.set(0, 0, 0.2);
      head.add(barrel);
      head.position.y = 2.45;
      cannon.add(head);
      cannon.position.set(x, y, z);
      this.group.add(cannon);
      const aim = Math.atan2(-n.x * side, -n.y * side);
      const nozzle = { position: new THREE.Vector3(), direction: new THREE.Vector3() };
      this.nozzles.push(nozzle);
      this.cannons.push({ head, baseYaw: aim, phase: i * 1.7, nozzle, top: new THREE.Vector3(x, y + 2.6, z) });
    }
    if (count > 0) this.group.add(mergeStatic(statics));
    this.update(0);
  }

  update(dt: number): void {
    this.time += dt;
    for (const c of this.cannons) {
      const yaw = c.baseYaw + Math.sin(this.time * 0.35 + c.phase) * 0.45;
      c.head.rotation.y = yaw;
      c.nozzle.direction.set(Math.sin(yaw), 0.55, Math.cos(yaw)).normalize();
      c.nozzle.position.copy(c.top).addScaledVector(c.nozzle.direction, 0.6);
    }
  }
}

/** Visitor cars driving along the valley road. */
export class Traffic {
  readonly mesh: THREE.InstancedMesh;
  private road: Polyline;
  private cars: { d: number; dir: 1 | -1; speed: number; color: THREE.Color }[] = [];
  private m = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private p = new THREE.Vector3();
  private ahead = new THREE.Vector3();
  private one = new THREE.Vector3(1, 1, 1);

  constructor(private hf: HeightField, roadPoints: THREE.Vector3[], carGeometry: THREE.BufferGeometry, private max = 10) {
    this.road = new Polyline(roadPoints.map((p) => new THREE.Vector3(p.x, 0, p.z)));
    this.mesh = new THREE.InstancedMesh(carGeometry, mat('#ffffff', { roughness: 0.5, metalness: 0.2 }), max);
    this.mesh.castShadow = true;
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
  }

  setCount(n: number, colors: string[]): void {
    const target = Math.min(this.max, Math.max(0, Math.round(n)));
    while (this.cars.length < target) {
      const i = this.cars.length;
      this.cars.push({
        d: (i * 0.37 * this.road.length) % this.road.length,
        dir: i % 2 ? 1 : -1,
        speed: 7 + (i % 3) * 1.5,
        color: new THREE.Color(colors[(i * 3) % colors.length]),
      });
    }
    this.cars.length = target;
  }

  update(dt: number): void {
    const len = this.road.length;
    for (let i = 0; i < this.cars.length; i++) {
      const c = this.cars[i];
      c.d = (c.d + c.dir * c.speed * dt + len) % len;
      this.road.at(c.d, this.p);
      this.road.at(Math.min(len, Math.max(0, c.d + c.dir * 2)), this.ahead);
      const dx = this.ahead.x - this.p.x;
      const dz = this.ahead.z - this.p.z;
      const l = Math.hypot(dx, dz) || 1;
      // drive on the right-hand lane
      this.p.x += (-dz / l) * 1.5 * -1;
      this.p.z += (dx / l) * 1.5 * -1;
      this.p.y = this.hf.heightAt(this.p.x, this.p.z) + 0.1;
      this.q.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, Math.atan2(dx, dz));
      this.m.compose(this.p, this.q, this.one);
      this.mesh.setMatrixAt(i, this.m);
      this.mesh.setColorAt(i, c.color);
    }
    this.mesh.count = this.cars.length;
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }
}

function buildSnowmobile(): THREE.Group {
  const g = new THREE.Group();
  g.add(box(0.7, 0.35, 2.0, PALETTE.red, 0, 0.45, 0));
  g.add(box(0.5, 0.3, 0.8, '#22272e', 0, 0.75, -0.2));
  g.add(box(0.6, 0.35, 0.5, PALETTE.red, 0, 0.75, 0.6));
  g.add(box(0.12, 0.05, 1.2, PALETTE.steelDark, -0.35, 0.08, 0.5));
  g.add(box(0.12, 0.05, 1.2, PALETTE.steelDark, 0.35, 0.08, 0.5));
  g.add(box(0.6, 0.3, 1.2, '#22272e', 0, 0.2, -0.4));
  // rider in the patrol jacket
  g.add(box(0.42, 0.55, 0.3, PALETTE.red, 0, 1.25, -0.2));
  g.add(box(0.3, 0.3, 0.3, PALETTE.snow, 0, 1.7, -0.2));
  const l = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.12, 0.05), litMat('#fff6d8', '#fff1c4', 0.8, 3.5));
  l.position.set(0, 0.8, 0.88);
  g.add(l);
  return g;
}

function buildPickup(): THREE.Group {
  const g = new THREE.Group();
  g.add(box(1.8, 0.7, 4.4, PALETTE.snow, 0, 0.75, 0));
  g.add(box(1.7, 0.7, 1.8, PALETTE.snow, 0, 1.45, 0.5));
  g.add(box(1.6, 0.5, 0.06, '#9fd6f5', 0, 1.5, 1.42, { roughness: 0.15, metalness: 0.4 }));
  g.add(box(1.82, 0.16, 4.42, PALETTE.orange, 0, 0.95, 0));
  for (const x of [-0.85, 0.85]) {
    for (const z of [-1.4, 1.4]) {
      const wheel = cylinder(0.38, 0.38, 0.3, '#22272e', 8);
      wheel.rotation.z = Math.PI / 2;
      wheel.position.set(x, 0.38, z);
      g.add(wheel);
    }
  }
  const beacon = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.14, 0.2), litMat('#ffb000', '#ff9a00', 1.2, 3.5));
  beacon.position.set(0, 1.9, 0.5);
  g.add(beacon);
  g.add(box(1.6, 0.4, 1.8, PALETTE.steelDark, 0, 1.3, -1.2));
  return g;
}

interface Sled {
  obj: THREE.Group;
  piste: Piste;
  d: number;
  dir: 1 | -1;
  side: number;
}

/**
 * Snowmobiles of the piste patrol: they run up and down along the piste
 * edges (never across buildings), at a brisk pace.
 */
export class SnowmobileFleet {
  readonly group = new THREE.Group();
  private sleds: Sled[] = [];
  private p = new THREE.Vector3();
  private ahead = new THREE.Vector3();
  private n = new THREE.Vector2();

  constructor(private hf: HeightField) {}

  get count(): number {
    return this.sleds.length;
  }

  configure(pistes: Piste[], count: number): void {
    while (this.sleds.length > count) {
      const s = this.sleds.pop();
      if (s) this.group.remove(s.obj);
    }
    for (let i = 0; i < count; i++) {
      const piste = pistes[i % Math.max(1, pistes.length)];
      if (!piste) break;
      let s = this.sleds[i];
      if (!s) {
        const obj = mergeStatic(buildSnowmobile());
        this.group.add(obj);
        s = { obj, piste, d: piste.center.length * (0.2 + 0.3 * i) % piste.center.length, dir: i % 2 ? 1 : -1, side: i % 2 ? 1 : -1 };
        this.sleds.push(s);
      }
      if (s.piste !== piste) {
        s.piste = piste;
        s.d = Math.min(s.d, piste.center.length - 2);
      }
    }
  }

  update(dt: number): void {
    for (const s of this.sleds) {
      const len = s.piste.center.length;
      s.d += s.dir * (s.dir > 0 ? 7 : 5) * dt;
      if (s.d > len - 2) {
        s.d = len - 2;
        s.dir = -1;
      } else if (s.d < 2) {
        s.d = 2;
        s.dir = 1;
      }
      const off = s.side * (s.piste.halfWidthAt(s.d) - 0.8);
      s.piste.center.at(s.d, this.p);
      s.piste.normalAt(s.d, this.n);
      this.p.x += this.n.x * off;
      this.p.z += this.n.y * off;
      s.piste.center.at(Math.min(len, Math.max(0, s.d + s.dir * 1.5)), this.ahead);
      this.ahead.x += this.n.x * off;
      this.ahead.z += this.n.y * off;
      const y = this.hf.heightAt(this.p.x, this.p.z);
      const ya = this.hf.heightAt(this.ahead.x, this.ahead.z);
      s.obj.position.set(this.p.x, y + 0.05, this.p.z);
      s.obj.rotation.set(0, 0, 0);
      s.obj.rotation.y = Math.atan2(this.ahead.x - this.p.x, this.ahead.z - this.p.z);
      s.obj.rotateX(-Math.atan2(ya - y, 1.5));
    }
  }
}

interface Pickup {
  obj: THREE.Group;
  d: number;
  dir: 1 | -1;
  pause: number;
}

/**
 * Service vehicles of the workshop: they shuttle between the workshop and
 * the valley stations on the roads and pause at both ends.
 */
export class ServiceVehicles {
  readonly group = new THREE.Group();
  private route: Polyline;
  private cars: Pickup[] = [];
  private p = new THREE.Vector3();
  private ahead = new THREE.Vector3();

  constructor(private hf: HeightField, route: [number, number][]) {
    this.route = new Polyline(route.map(([x, z]) => new THREE.Vector3(x, 0, z)));
  }

  get count(): number {
    return this.cars.length;
  }

  configure(count: number): void {
    while (this.cars.length > count) {
      const c = this.cars.pop();
      if (c) this.group.remove(c.obj);
    }
    while (this.cars.length < count) {
      const i = this.cars.length;
      const obj = mergeStatic(buildPickup());
      this.group.add(obj);
      this.cars.push({ obj, d: (this.route.length * (0.15 + i * 0.35)) % this.route.length, dir: i % 2 ? -1 : 1, pause: 0 });
    }
  }

  update(dt: number): void {
    const len = this.route.length;
    for (const c of this.cars) {
      if (c.pause > 0) {
        c.pause -= dt;
      } else {
        c.d += c.dir * 6 * dt;
        if (c.d >= len) {
          c.d = len;
          c.dir = -1;
          c.pause = 8;
        } else if (c.d <= 0) {
          c.d = 0;
          c.dir = 1;
          c.pause = 10;
        }
      }
      this.route.at(c.d, this.p);
      this.route.at(Math.min(len, Math.max(0, c.d + c.dir * 2)), this.ahead);
      const dx = this.ahead.x - this.p.x;
      const dz = this.ahead.z - this.p.z;
      const l = Math.hypot(dx, dz);
      if (l > 1e-3) {
        // keep to the right-hand side of the road
        this.p.x += (dz / l) * 1.4;
        this.p.z += (-dx / l) * 1.4;
        c.obj.rotation.y = Math.atan2(dx, dz);
      }
      c.obj.position.set(this.p.x, this.hf.heightAt(this.p.x, this.p.z) + 0.05, this.p.z);
    }
  }
}
