import * as THREE from 'three';
import type { HeightField } from './heightfield';
import { litMat, mat, PALETTE } from './materials';
import { box, cylinder } from './parts';
import { Polyline } from './path';
import type { Piste } from './piste';

function buildGroomerModel(): THREE.Group {
  const g = new THREE.Group();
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

  /** Assigns groomers to pistes. */
  configure(level: number, beginner: Piste, blue: Piste | null): void {
    const plan: Piste[] = [];
    if (level > 0) plan.push(beginner);
    if (level >= 3 && blue) plan.push(blue);
    if (level >= 6) plan.push(blue ?? beginner);
    while (this.groomers.length > plan.length) {
      const g = this.groomers.pop();
      if (g) this.group.remove(g.obj);
    }
    plan.forEach((piste, i) => {
      let g = this.groomers[i];
      if (!g) {
        const obj = buildGroomerModel();
        this.group.add(obj);
        g = { obj, piste, d: piste.center.length * (0.3 + i * 0.25), dir: i % 2 ? 1 : -1, lane: i % 2 ? 1.6 : -1.6 };
        this.groomers.push(g);
      }
      if (g.piste !== piste) {
        g.piste = piste;
        g.d = Math.min(g.d, piste.center.length - 4);
      }
    });
  }

  update(dt: number, night: number): void {
    // at night the groomers work faster (main shift)
    const speed = 1.0 + night * 0.8;
    for (const g of this.groomers) {
      const len = g.piste.center.length;
      g.d += g.dir * speed * dt;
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
      mast.position.y = 1.2;
      cannon.add(mast);
      cannon.add(box(0.6, 0.3, 0.6, PALETTE.steelDark, 0, 0.15, 0));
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
