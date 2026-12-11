import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { HeightField } from './heightfield';
import type { LiftRig } from './lifts';
import { SPOTS } from './layout';
import { Polyline } from './path';
import type { Piste } from './piste';
import type { Carrier } from './ropeway';
import { mulberry32 } from './noise';

type Phase = 'arrive' | 'queue' | 'ride' | 'walk' | 'track' | 'wait' | 'ski' | 'leave';
type Skill = 0 | 1 | 2; // beginner, intermediate, expert

interface Agent {
  phase: Phase;
  pos: THREE.Vector3;
  heading: number;
  lean: number;
  skill: Skill;
  speed: number;
  baseSpeed: number;
  d: number;
  lateral: number;
  turnPhase: number;
  turnLength: number;
  turnAmp: number;
  lift: LiftRig | null;
  carrier: Carrier | null;
  seat: number;
  piste: Piste | null;
  /** Ski route (cat track / traverse) between lift exit and piste. */
  track: Polyline | null;
  /** Rides inside a gondola cabin (not drawn). */
  hidden: boolean;
  /** Where to go after walking (target position + next phase). */
  target: THREE.Vector3;
  next: Phase;
  nextPiste: Piste | null;
  jacket: THREE.Color;
  pants: THREE.Color;
  wantsLeave: boolean;
  exit: THREE.Vector3;
  seated: boolean;
}

const JACKETS = ['#d93a32', '#2f6fd6', '#f2b234', '#2aa38a', '#8a4fd1', '#ef6f2e', '#1d2f4f', '#e8e8ea', '#d6427d', '#4cb3e6', '#3c8d3a', '#b8322a'];
const PANTS = ['#25303d', '#15181d', '#5b6470', '#1e3a66', '#e6e2da', '#7a2a24'];

function paint(g: THREE.BufferGeometry, color: string): THREE.BufferGeometry {
  const ng = g.index ? g.toNonIndexed() : g;
  const c = new THREE.Color(color);
  const count = ng.getAttribute('position').count;
  const colors = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) colors.set([c.r, c.g, c.b], i * 3);
  ng.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  ng.deleteAttribute('uv');
  return ng;
}

const strip = (g: THREE.BufferGeometry) => {
  const ng = g.index ? g.toNonIndexed() : g;
  ng.deleteAttribute('uv');
  return ng;
};

interface Pose {
  jacket: THREE.BufferGeometry;
  pants: THREE.BufferGeometry;
  detail: THREE.BufferGeometry;
}

/** Standing skier: jacket (instance colour), pants + helmet (instance colour), fixed details. */
function standingPose(): Pose {
  const torso = new THREE.BoxGeometry(0.42, 0.5, 0.3).translate(0, 0.95, 0);
  const armL = new THREE.BoxGeometry(0.12, 0.42, 0.14).translate(-0.27, 0.92, 0.05);
  const armR = new THREE.BoxGeometry(0.12, 0.42, 0.14).translate(0.27, 0.92, 0.05);
  const jacket = mergeGeometries([torso, armL, armR].map(strip));
  const legs = new THREE.BoxGeometry(0.36, 0.55, 0.26).translate(0, 0.45, 0);
  const helmet = new THREE.SphereGeometry(0.17, 6, 4, 0, Math.PI * 2, 0, Math.PI / 2).translate(0, 1.4, 0);
  const pants = mergeGeometries([legs, helmet].map(strip));
  const head = paint(new THREE.IcosahedronGeometry(0.16, 0).translate(0, 1.36, 0), '#e9c3a0');
  const goggles = paint(new THREE.BoxGeometry(0.26, 0.07, 0.06).translate(0, 1.38, 0.14), '#d6ae5b');
  const skiL = paint(new THREE.BoxGeometry(0.09, 0.04, 1.5).translate(-0.12, 0.03, 0.1), '#c8352e');
  const skiR = paint(new THREE.BoxGeometry(0.09, 0.04, 1.5).translate(0.12, 0.03, 0.1), '#c8352e');
  const poleL = paint(new THREE.BoxGeometry(0.03, 0.9, 0.03).translate(-0.34, 0.6, 0.15), '#2b3138');
  const poleR = paint(new THREE.BoxGeometry(0.03, 0.9, 0.03).translate(0.34, 0.6, 0.15), '#2b3138');
  const detail = mergeGeometries([head, goggles, skiL, skiR, poleL, poleR]);
  return { jacket, pants, detail };
}

/** Seated rider on a chair (origin = seat surface). */
function seatedPose(): Pose {
  const torso = new THREE.BoxGeometry(0.42, 0.5, 0.28).translate(0, 0.33, -0.05);
  const armL = new THREE.BoxGeometry(0.12, 0.36, 0.14).translate(-0.27, 0.3, 0.02);
  const armR = new THREE.BoxGeometry(0.12, 0.36, 0.14).translate(0.27, 0.3, 0.02);
  const jacket = mergeGeometries([torso, armL, armR].map(strip));
  const thighs = new THREE.BoxGeometry(0.36, 0.16, 0.48).translate(0, 0.08, 0.2);
  const shins = new THREE.BoxGeometry(0.32, 0.48, 0.15).translate(0, -0.14, 0.42);
  const helmet = new THREE.SphereGeometry(0.17, 6, 4, 0, Math.PI * 2, 0, Math.PI / 2).translate(0, 0.78, -0.04);
  const pants = mergeGeometries([thighs, shins, helmet].map(strip));
  const head = paint(new THREE.IcosahedronGeometry(0.16, 0).translate(0, 0.74, -0.04), '#e9c3a0');
  const goggles = paint(new THREE.BoxGeometry(0.26, 0.07, 0.06).translate(0, 0.76, 0.1), '#d6ae5b');
  const skiL = paint(new THREE.BoxGeometry(0.09, 0.04, 1.5).translate(-0.12, -0.4, 0.62), '#c8352e');
  const skiR = paint(new THREE.BoxGeometry(0.09, 0.04, 1.5).translate(0.12, -0.4, 0.62), '#c8352e');
  const detail = mergeGeometries([head, goggles, skiL, skiR]);
  return { jacket, pants, detail };
}

class PoseMeshes {
  readonly jacket: THREE.InstancedMesh;
  readonly pants: THREE.InstancedMesh;
  readonly detail: THREE.InstancedMesh;
  count = 0;

  constructor(pose: Pose, max: number, materials: { cloth: THREE.Material; detail: THREE.Material }) {
    this.jacket = new THREE.InstancedMesh(pose.jacket, materials.cloth, max);
    this.pants = new THREE.InstancedMesh(pose.pants, materials.cloth, max);
    this.detail = new THREE.InstancedMesh(pose.detail, materials.detail, max);
    for (const m of this.meshes) {
      m.castShadow = true;
      m.frustumCulled = false;
      m.count = 0;
    }
  }

  get meshes(): THREE.InstancedMesh[] {
    return [this.jacket, this.pants, this.detail];
  }

  set(i: number, m: THREE.Matrix4, jacket: THREE.Color, pants: THREE.Color): void {
    this.jacket.setMatrixAt(i, m);
    this.pants.setMatrixAt(i, m);
    this.detail.setMatrixAt(i, m);
    this.jacket.setColorAt(i, jacket);
    this.pants.setColorAt(i, pants);
  }

  commit(n: number): void {
    this.count = n;
    for (const mesh of this.meshes) {
      mesh.count = n;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
  }

  dispose(): void {
    for (const m of this.meshes) m.geometry.dispose();
  }
}

export interface SkierParams {
  desiredAgents: number;
  /** Share of new arrivals per skill level (beginner, intermediate, expert) – from the guest groups. */
  skillMix?: [number, number, number];
  /** Share of guests arriving by car (the rest come from the village / bus stop). */
  carShare?: number;
}

/** Where a lift takes a skier: a piste, optionally reached via a ski route. */
export interface SkierRoute {
  piste: Piste;
  track?: Polyline;
  /** Skill levels that take this route (0 beginner, 1 intermediate, 2 expert). */
  skills: readonly number[];
}

export interface SkierLift {
  rig: LiftRig;
  routes: SkierRoute[];
  /** Extra "seconds" added to the lift choice per skill level (negative = preferred). */
  preference: readonly [number, number, number];
}

export interface SkierWorld {
  lifts: SkierLift[];
  /** Practice slope used for the initial population and as fallback. */
  home: Piste;
}

const SKILLS = [
  { base: 2.5, amp: 0.62, turn: 10 },
  { base: 3.7, amp: 0.5, turn: 8 },
  { base: 5.0, amp: 0.34, turn: 6 },
];

/**
 * Visual visitor agents. They arrive from the car park or the village, queue
 * at a lift, ride up, ski down in smooth carving turns and repeat or leave.
 * Purely cosmetic – the economy is computed by the simulation; the visible
 * number of guests is derived from it (scaled down for performance).
 */
export class SkierSystem {
  readonly group = new THREE.Group();
  private agents: Agent[] = [];
  private queues = new Map<LiftRig, Agent[]>();
  private standing: PoseMeshes;
  private seated: PoseMeshes;
  private rand = mulberry32(99);
  private spawnTimer = 0;
  private desired = 10;
  private skillMix: [number, number, number] = [0.4, 0.3, 0.3];
  private carShare = 0.7;
  private m = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private e = new THREE.Euler();
  private scale = new THREE.Vector3(1.25, 1.25, 1.25);
  private v2 = new THREE.Vector2();
  private tmp = new THREE.Vector3();
  private lastStart = new Map<Piste, number>();
  private world: SkierWorld;
  private parkingSpawn = new THREE.Vector3(SPOTS.parking.x - 6, 0, SPOTS.parking.y + 2);
  private villageSpawn = new THREE.Vector3(-38, 0, 44);

  constructor(private hf: HeightField, world: SkierWorld, private maxAgents: number) {
    this.world = world;
    const cloth = new THREE.MeshStandardMaterial({ flatShading: true, roughness: 0.7 });
    const detail = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.8 });
    this.standing = new PoseMeshes(standingPose(), maxAgents, { cloth, detail });
    this.seated = new PoseMeshes(seatedPose(), maxAgents, { cloth, detail });
    this.group.add(...this.standing.meshes, ...this.seated.meshes);
    for (const l of world.lifts) this.queues.set(l.rig, []);
    for (let i = 0; i < 12; i++) this.spawn(true);
  }

  /** Lifts and pistes change when facilities are built. */
  setWorld(world: SkierWorld): void {
    const rigs = new Set(world.lifts.map((l) => l.rig));
    const pistes = new Set<Piste>([world.home]);
    for (const l of world.lifts) for (const r of l.routes) pistes.add(r.piste);
    this.world = world;
    for (const rig of rigs) if (!this.queues.has(rig)) this.queues.set(rig, []);
    for (const rig of [...this.queues.keys()]) {
      if (rigs.has(rig)) continue;
      // riders of a removed lift (only on reset) simply leave
      this.queues.delete(rig);
      for (const a of this.agents) if (a.lift === rig) this.sendHome(a);
    }
    for (const a of this.agents) {
      if ((a.piste && !pistes.has(a.piste)) || (a.nextPiste && !pistes.has(a.nextPiste))) this.sendHome(a);
    }
  }

  setParams(p: SkierParams): void {
    this.desired = Math.min(this.maxAgents, Math.max(4, Math.round(p.desiredAgents)));
    if (p.skillMix) {
      const sum = p.skillMix[0] + p.skillMix[1] + p.skillMix[2];
      if (sum > 0) this.skillMix = [p.skillMix[0] / sum, p.skillMix[1] / sum, p.skillMix[2] / sum];
    }
    if (p.carShare !== undefined && Number.isFinite(p.carShare)) this.carShare = Math.min(1, Math.max(0, p.carShare));
  }

  get count(): number {
    return this.agents.length;
  }

  get queueLength(): number {
    let n = 0;
    for (const q of this.queues.values()) n += q.length;
    return n;
  }

  get ridingChair(): number {
    return this.agents.filter((a) => a.phase === 'ride' && a.lift?.id === 'chairlift').length;
  }

  /** Agents riding per lift id (diagnostics). */
  ridersByLift(): Record<string, number> {
    const out: Record<string, number> = {};
    for (const a of this.agents) if (a.phase === 'ride' && a.lift) out[a.lift.id] = (out[a.lift.id] ?? 0) + 1;
    return out;
  }

  private sendHome(a: Agent): void {
    if (a.carrier) a.carrier.riders = Math.max(0, a.carrier.riders - 1);
    for (const q of this.queues.values()) {
      const i = q.indexOf(a);
      if (i >= 0) q.splice(i, 1);
    }
    a.carrier = null;
    a.lift = null;
    a.piste = null;
    a.nextPiste = null;
    a.track = null;
    a.hidden = false;
    a.seated = false;
    a.phase = 'leave';
    a.pos.y = this.hf.heightAt(a.pos.x, a.pos.z);
  }

  private spawn(prePopulate = false): void {
    if (this.agents.length >= this.maxAgents) return;
    const r = this.rand;
    // guests by bus/train walk in from the village, car guests from the car park
    const fromVillage = r() >= this.carShare;
    const origin = fromVillage ? this.villageSpawn : this.parkingSpawn;
    const roll = r();
    const skill = (roll < this.skillMix[0] ? 0 : roll < this.skillMix[0] + this.skillMix[1] ? 1 : 2) as Skill;
    const a: Agent = {
      phase: 'arrive',
      pos: origin.clone().add(new THREE.Vector3((r() - 0.5) * 5, 0, (r() - 0.5) * 4)),
      heading: 0,
      lean: 0,
      skill,
      baseSpeed: SKILLS[skill].base * (0.85 + r() * 0.3),
      speed: 0,
      d: 0,
      lateral: 0,
      turnPhase: r() * Math.PI * 2,
      turnLength: SKILLS[skill].turn * (0.85 + r() * 0.3),
      turnAmp: SKILLS[skill].amp * (0.8 + r() * 0.4),
      lift: null,
      carrier: null,
      seat: 0,
      piste: null,
      track: null,
      hidden: false,
      target: new THREE.Vector3(),
      next: 'queue',
      nextPiste: null,
      jacket: new THREE.Color(JACKETS[Math.floor(r() * JACKETS.length)]),
      pants: new THREE.Color(PANTS[Math.floor(r() * PANTS.length)]),
      wantsLeave: false,
      exit: origin.clone(),
      seated: false,
    };
    a.pos.y = this.hf.heightAt(a.pos.x, a.pos.z);
    if (prePopulate) {
      a.phase = 'ski';
      a.piste = this.world.home;
      a.d = r() * this.world.home.center.length;
      a.speed = a.baseSpeed;
    } else {
      this.chooseLift(a);
    }
    this.agents.push(a);
  }

  /** Picks the lift with the shortest expected wait (plus walking distance and taste). */
  private chooseLift(a: Agent): void {
    let best: LiftRig | null = null;
    let bestScore = Infinity;
    for (const l of this.world.lifts) {
      if (!l.routes.some((r) => r.skills.includes(a.skill))) continue;
      const lift = l.rig;
      const queue = this.queues.get(lift) ?? [];
      const rate = (lift.seats * lift.rope.speed) / Math.max(1, lift.rope.spacing());
      const walk = Math.hypot(a.pos.x - lift.queueBase.x, a.pos.z - lift.queueBase.z) / 2.2;
      const score = queue.length / Math.max(0.05, rate) + walk + l.preference[a.skill] + this.rand() * 6;
      if (score < bestScore) {
        bestScore = score;
        best = lift;
      }
    }
    a.lift = best ?? this.world.lifts[0].rig;
    a.phase = a.phase === 'ski' ? 'arrive' : a.phase;
  }

  /** Route after the lift: one the skier's level allows, varied at random. */
  private chooseRoute(a: Agent, lift: LiftRig): SkierRoute | null {
    const entry = this.world.lifts.find((l) => l.rig === lift);
    if (!entry) return null;
    const fitting = entry.routes.filter((r) => r.skills.includes(a.skill));
    const pool = fitting.length > 0 ? fitting : entry.routes;
    if (pool.length === 0) return null;
    return pool[Math.floor(this.rand() * pool.length)];
  }

  private queueSlot(lift: LiftRig, i: number, out: THREE.Vector3): THREE.Vector3 {
    const dir = lift.queueDir;
    const row = Math.floor(i / 8);
    const col = i % 8;
    const along = 1.0 + (row % 2 === 0 ? col : 7 - col) * 0.62;
    out.set(
      lift.queueBase.x + dir.x * along + lift.rowDir.x * row * 0.9,
      0,
      lift.queueBase.z + dir.y * along + lift.rowDir.z * row * 0.9,
    );
    out.y = this.hf.heightAt(out.x, out.z);
    return out;
  }

  private walkTo(a: Agent, target: THREE.Vector3, dt: number, speed = 1.7): boolean {
    const dx = target.x - a.pos.x;
    const dz = target.z - a.pos.z;
    const dist = Math.hypot(dx, dz);
    if (dist < 0.08) return true;
    const step = Math.min(dist, speed * dt);
    a.pos.x += (dx / dist) * step;
    a.pos.z += (dz / dist) * step;
    a.heading = turnTowards(a.heading, Math.atan2(dx, dz), dt * 8);
    a.pos.y = this.hf.heightAt(a.pos.x, a.pos.z);
    return dist - step < 0.08;
  }

  /** After skiing (or arriving): next lift or go home. */
  private afterRun(a: Agent): void {
    if (a.wantsLeave) {
      a.phase = 'leave';
      return;
    }
    this.chooseLift(a);
    a.phase = 'arrive';
  }

  private startPiste(a: Agent, piste: Piste): void {
    a.piste = piste;
    a.phase = 'wait';
    a.d = 0;
    a.lateral = (this.rand() - 0.5) * piste.halfWidthAt(0);
    a.speed = 0.5;
  }

  update(dt: number, time: number): void {
    const w = this.world;
    // population follows the simulation
    this.spawnTimer -= dt;
    if (this.agents.length < this.desired && this.spawnTimer <= 0) {
      this.spawn();
      this.spawnTimer = 0.3 + this.rand() * 0.35;
    }
    let surplus = this.agents.length - this.desired;
    for (const a of this.agents) {
      if (surplus <= 0) break;
      if (!a.wantsLeave && (a.phase === 'ski' || a.phase === 'arrive')) {
        a.wantsLeave = true;
        surplus--;
      }
    }

    // boarding at the valley stations
    for (const { rig: lift } of w.lifts) {
      const queue = this.queues.get(lift);
      if (!queue) continue;
      const crossed = lift.update(dt);
      for (const carrier of crossed) {
        let seat = 0;
        while (seat < lift.seats && queue.length > 0) {
          const a = queue[0];
          this.queueSlot(lift, 0, this.tmp);
          if (Math.hypot(a.pos.x - this.tmp.x, a.pos.z - this.tmp.z) > 1.4) break;
          queue.shift();
          a.phase = 'ride';
          a.carrier = carrier;
          a.seat = seat;
          a.seated = lift.riderPose === 'seated';
          a.hidden = lift.riderPose === 'hidden';
          carrier.riders++;
          seat++;
        }
      }
    }

    for (let i = this.agents.length - 1; i >= 0; i--) {
      const a = this.agents[i];
      switch (a.phase) {
        case 'arrive': {
          if (a.wantsLeave) {
            a.phase = 'leave';
            break;
          }
          const lift = a.lift ?? w.lifts[0].rig;
          const queue = this.queues.get(lift);
          if (!queue) {
            this.chooseLift(a);
            break;
          }
          const slot = this.queueSlot(lift, queue.length, this.tmp);
          if (this.walkTo(a, slot, dt, 2.2)) {
            a.phase = 'queue';
            queue.push(a);
          }
          a.lean = 0;
          break;
        }
        case 'queue': {
          const lift = a.lift ?? w.lifts[0].rig;
          const queue = this.queues.get(lift) ?? [];
          const idx = queue.indexOf(a);
          this.walkTo(a, this.queueSlot(lift, Math.max(0, idx), this.tmp), dt, 1.2);
          a.heading = turnTowards(a.heading, lift.rope.uphillYaw, dt * 6);
          break;
        }
        case 'ride': {
          const lift = a.lift;
          const carrier = a.carrier;
          if (!lift || !carrier) {
            this.sendHome(a);
            break;
          }
          a.heading = lift.riderTransform(carrier, a.seat, a.pos);
          a.lean = a.seated ? 0 : -0.12;
          if (carrier.s >= lift.rope.up.length - 0.3 && carrier.s < lift.rope.up.length + 1) {
            carrier.riders = Math.max(0, carrier.riders - 1);
            a.carrier = null;
            a.seated = false;
            a.hidden = false;
            // gondola riders step out of the cabin onto the station platform
            if (lift.riderPose === 'hidden') a.pos.copy(lift.exitPoint);
            a.pos.y = this.hf.heightAt(a.pos.x, a.pos.z);
            // where to next?
            const route = this.chooseRoute(a, lift);
            if (!route) {
              this.sendHome(a);
              break;
            }
            a.nextPiste = route.piste;
            a.track = route.track ?? null;
            if (route.track) {
              a.target.copy(route.track.points[0]);
              a.next = 'track';
            } else {
              a.target.copy(route.piste.center.points[0]);
              a.next = 'wait';
            }
            a.phase = 'walk';
          }
          break;
        }
        case 'walk': {
          if (this.walkTo(a, a.target, dt, 2.4)) {
            if (a.next === 'track') {
              a.phase = 'track';
              a.d = 0;
              a.speed = 2.5;
            } else if (a.nextPiste) {
              this.startPiste(a, a.nextPiste);
            } else this.afterRun(a);
          }
          break;
        }
        case 'track': {
          const track = a.track;
          if (!track) {
            this.startPiste(a, a.nextPiste ?? w.home);
            break;
          }
          a.speed += (3.2 - a.speed) * Math.min(1, dt);
          a.d += a.speed * dt;
          const prevX = a.pos.x;
          const prevZ = a.pos.z;
          track.at(a.d, a.pos);
          a.pos.y = this.hf.heightAt(a.pos.x, a.pos.z) + 0.1;
          a.heading = turnTowards(a.heading, Math.atan2(a.pos.x - prevX, a.pos.z - prevZ), dt * 6);
          a.lean = 0;
          if (a.d >= track.length) {
            a.track = null;
            this.startPiste(a, a.nextPiste ?? w.home);
          }
          break;
        }
        case 'wait': {
          // spacing at the start: one skier at a time sets off
          const piste = a.piste ?? w.home;
          const last = this.lastStart.get(piste) ?? -10;
          const gap = piste === w.home ? 0.9 : 0.7;
          if (time - last > gap) {
            this.lastStart.set(piste, time);
            a.phase = 'ski';
          } else {
            this.skiPosition(a, piste, 0);
          }
          break;
        }
        case 'ski': {
          const piste = a.piste ?? w.home;
          const prevX = a.pos.x;
          const prevZ = a.pos.z;
          // speed follows the gradient; the longer pistes are skied faster
          const slope = piste.slopeAt(a.d);
          const blueBoost = piste === w.home ? 1 : piste.layout.id === 'black' ? 1.35 : piste.layout.id === 'red' ? 1.28 : 1.2;
          const target = a.baseSpeed * blueBoost * THREE.MathUtils.clamp(0.6 + slope * 1.6, 0.55, 1.6);
          a.speed += (target - a.speed) * Math.min(1, dt * 0.9);
          a.d += a.speed * dt;
          // turn phase advances with distance → consistent turn shapes
          a.turnPhase += ((a.speed * dt) / a.turnLength) * Math.PI * 2;
          this.skiPosition(a, piste, dt);
          const dx = a.pos.x - prevX;
          const dz = a.pos.z - prevZ;
          if (dx * dx + dz * dz > 1e-6) a.heading = turnTowards(a.heading, Math.atan2(dx, dz), dt * 10);
          a.lean = -Math.cos(a.turnPhase) * 0.32 * Math.min(1, a.speed / 3);
          if (a.d >= piste.center.length - 0.5) {
            a.lean = 0;
            a.piste = null;
            a.pos.y = this.hf.heightAt(a.pos.x, a.pos.z);
            this.afterRun(a);
          }
          break;
        }
        case 'leave': {
          if (this.walkTo(a, a.exit, dt, 2.0)) {
            this.agents.splice(i, 1);
            continue;
          }
          break;
        }
      }
    }
    this.render(time);
  }

  /** Position on the piste: centre line + smooth lateral carving offset. */
  private skiPosition(a: Agent, piste: Piste, dt: number): void {
    piste.center.at(a.d, a.pos);
    const n = piste.normalAt(a.d, this.v2);
    const half = piste.halfWidthAt(a.d) - 0.6;
    const fade = Math.min(1, a.d / 5, (piste.center.length - a.d) / 5);
    const targetLat = Math.sin(a.turnPhase) * a.turnAmp * half * Math.max(0, fade);
    a.lateral += (targetLat - a.lateral) * Math.min(1, dt * 4 + (dt === 0 ? 0 : 0));
    const lat = THREE.MathUtils.clamp(a.lateral, -half, half);
    a.pos.x += n.x * lat;
    a.pos.z += n.y * lat;
    a.pos.y = this.hf.heightAt(a.pos.x, a.pos.z) + 0.1;
  }

  private render(time: number): void {
    const bob = Math.sin(time * 6) * 0.02;
    let ns = 0;
    let nc = 0;
    for (let i = 0; i < this.agents.length; i++) {
      const a = this.agents[i];
      this.e.set(0, a.heading, a.lean, 'YXZ');
      this.q.setFromEuler(this.e);
      this.tmp.copy(a.pos);
      if (a.phase === 'queue' || a.phase === 'arrive') this.tmp.y += bob * (i % 2);
      this.m.compose(this.tmp, this.q, this.scale);
      if (a.hidden && a.phase === 'ride') continue;
      if (a.seated && a.phase === 'ride') this.seated.set(nc++, this.m, a.jacket, a.pants);
      else this.standing.set(ns++, this.m, a.jacket, a.pants);
    }
    this.standing.commit(ns);
    this.seated.commit(nc);
  }

  dispose(): void {
    this.standing.dispose();
    this.seated.dispose();
    const mats = new Set<THREE.Material>();
    for (const m of [...this.standing.meshes, ...this.seated.meshes]) mats.add(m.material as THREE.Material);
    mats.forEach((m) => m.dispose());
  }
}

function turnTowards(current: number, target: number, rate: number): number {
  let diff = target - current;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return current + diff * Math.min(1, rate);
}
