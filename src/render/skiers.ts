import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { HeightField } from './heightfield';
import { LIFT_BOTTOM, SPOTS } from './layout';
import type { LiftSystem } from './lift';
import type { Piste } from './piste';
import { mulberry32 } from './noise';

type Phase = 'arrive' | 'queue' | 'ride' | 'toPiste' | 'ski' | 'toQueue' | 'leave';

interface Agent {
  phase: Phase;
  pos: THREE.Vector3;
  heading: number;
  lean: number;
  speed: number;
  d: number; // distance on lift or piste
  bar: number;
  lateral: number;
  turnPhase: number;
  turnFreq: number;
  turnAmp: number;
  target: THREE.Vector3;
  color: THREE.Color;
  visible: boolean;
  wantsLeave: boolean;
}

const JACKETS = ['#d93a32', '#2f6fd6', '#f2b234', '#2aa38a', '#8a4fd1', '#ef6f2e', '#1d2f4f', '#e8e8ea', '#d6427d', '#4cb3e6'];

function paint(g: THREE.BufferGeometry, color: THREE.Color): THREE.BufferGeometry {
  const ng = g.index ? g.toNonIndexed() : g;
  const count = ng.getAttribute('position').count;
  const colors = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) colors.set([color.r, color.g, color.b], i * 3);
  ng.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  ng.deleteAttribute('uv');
  return ng;
}

/** Skier made of a jacket mesh (instance coloured) and a detail mesh. */
function skierGeometries(): { jacket: THREE.BufferGeometry; detail: THREE.BufferGeometry } {
  const torso = new THREE.BoxGeometry(0.42, 0.5, 0.3);
  torso.translate(0, 0.95, 0);
  const armL = new THREE.BoxGeometry(0.12, 0.42, 0.14);
  armL.translate(-0.27, 0.92, 0.05);
  const armR = armL.clone();
  armR.translate(0.54, 0, 0);
  const jacket = mergeGeometries([torso, armL, armR].map((g) => g.toNonIndexed()));

  const pants = paint(new THREE.BoxGeometry(0.36, 0.55, 0.26).translate(0, 0.45, 0), new THREE.Color('#25303d'));
  const head = paint(new THREE.IcosahedronGeometry(0.16, 0).translate(0, 1.36, 0), new THREE.Color('#e9c3a0'));
  const helmet = paint(new THREE.SphereGeometry(0.17, 6, 4, 0, Math.PI * 2, 0, Math.PI / 2).translate(0, 1.4, 0), new THREE.Color('#1b2233'));
  const goggles = paint(new THREE.BoxGeometry(0.26, 0.07, 0.06).translate(0, 1.38, 0.14), new THREE.Color('#d6ae5b'));
  const skiL = paint(new THREE.BoxGeometry(0.09, 0.04, 1.5).translate(-0.12, 0.03, 0.1), new THREE.Color('#c8352e'));
  const skiR = paint(new THREE.BoxGeometry(0.09, 0.04, 1.5).translate(0.12, 0.03, 0.1), new THREE.Color('#c8352e'));
  const detail = mergeGeometries([pants, head, helmet, goggles, skiL, skiR]);
  return { jacket, detail };
}

export interface SkierParams {
  desiredAgents: number;
}

/**
 * Visual visitor agents: arrive from the car park, queue at the T-bar, ride
 * up, ski down the piste in carving turns and repeat or leave. Purely
 * cosmetic – the economy is computed by the simulation, the agent count is
 * derived from it.
 */
export class SkierSystem {
  readonly group = new THREE.Group();
  private agents: Agent[] = [];
  private queue: Agent[] = [];
  private jackets: THREE.InstancedMesh;
  private details: THREE.InstancedMesh;
  private rand = mulberry32(99);
  private spawnTimer = 0;
  private desired = 10;
  private m = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private e = new THREE.Euler();
  private one = new THREE.Vector3(1.25, 1.25, 1.25);
  private v2 = new THREE.Vector2();
  private tmp = new THREE.Vector3();
  private queueBase: THREE.Vector3;
  private pisteStart: THREE.Vector3;
  private spawnPoint: THREE.Vector3;
  private exitPoint: THREE.Vector3;

  constructor(
    private hf: HeightField,
    private lift: LiftSystem,
    private piste: Piste,
    private maxAgents: number,
  ) {
    const { jacket, detail } = skierGeometries();
    this.jackets = new THREE.InstancedMesh(jacket, new THREE.MeshStandardMaterial({ flatShading: true, roughness: 0.7 }), maxAgents);
    this.details = new THREE.InstancedMesh(detail, new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.8 }), maxAgents);
    this.jackets.castShadow = true;
    this.details.castShadow = true;
    this.jackets.frustumCulled = false;
    this.details.frustumCulled = false;
    this.group.add(this.jackets, this.details);

    this.queueBase = new THREE.Vector3(LIFT_BOTTOM.x, 0, LIFT_BOTTOM.y).addScaledVector(lift.perp, 0.75);
    this.pisteStart = piste.center.points[0].clone();
    this.spawnPoint = new THREE.Vector3(SPOTS.parking.x - 6, 0, SPOTS.parking.y - 2);
    this.exitPoint = new THREE.Vector3(SPOTS.talstation.x, 0, SPOTS.talstation.y + 2);
    // pre-populate so the resort looks alive immediately
    for (let i = 0; i < 12; i++) this.spawn(true);
  }

  setParams(p: SkierParams): void {
    this.desired = Math.min(this.maxAgents, Math.max(4, Math.round(p.desiredAgents)));
  }

  get count(): number {
    return this.agents.length;
  }

  get queueLength(): number {
    return this.queue.length;
  }

  private spawn(prePopulate = false): void {
    if (this.agents.length >= this.maxAgents) return;
    const r = this.rand;
    const a: Agent = {
      phase: 'arrive',
      pos: this.spawnPoint.clone().add(new THREE.Vector3((r() - 0.5) * 4, 0, (r() - 0.5) * 3)),
      heading: 0,
      lean: 0,
      speed: 2.6 + r() * 1.8,
      d: 0,
      bar: -1,
      lateral: 0,
      turnPhase: r() * Math.PI * 2,
      turnFreq: 1.1 + r() * 0.9,
      turnAmp: 0.9 + r() * 1.3,
      target: new THREE.Vector3(),
      color: new THREE.Color(JACKETS[Math.floor(r() * JACKETS.length)]),
      visible: true,
      wantsLeave: false,
    };
    if (prePopulate) {
      // place some skiers directly on the piste
      a.phase = 'ski';
      a.d = r() * this.piste.center.length;
    }
    this.agents.push(a);
  }

  private queueSlot(i: number, out: THREE.Vector3): THREE.Vector3 {
    // straight line first, then a snake
    const dir = SPOTS.queueDir;
    const row = Math.floor(i / 8);
    const col = i % 8;
    const along = 1.2 + (row % 2 === 0 ? col : 7 - col) * 0.62;
    out.set(this.queueBase.x + dir.x * along + this.lift.perp.x * row * 0.9, 0, this.queueBase.z + dir.y * along + this.lift.perp.z * row * 0.9);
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
    a.heading = Math.atan2(dx, dz);
    return dist - step < 0.08;
  }

  update(dt: number, time: number): void {
    // spawning / leaving towards the desired population
    this.spawnTimer -= dt;
    if (this.agents.length < this.desired && this.spawnTimer <= 0) {
      this.spawn();
      this.spawnTimer = 0.35 + this.rand() * 0.4;
    }
    let surplus = this.agents.length - this.desired;
    for (const a of this.agents) {
      if (surplus <= 0) break;
      if (!a.wantsLeave && (a.phase === 'ski' || a.phase === 'arrive')) {
        a.wantsLeave = true;
        surplus--;
      }
    }

    // boarding at the valley station
    const crossings = this.lift.update(dt);
    for (const bar of crossings) {
      let riders = 0;
      while (riders < 2 && this.queue.length > 0) {
        const a = this.queue[0];
        this.queueSlot(0, this.tmp);
        if (Math.hypot(a.pos.x - this.tmp.x, a.pos.z - this.tmp.z) > 1.2) break;
        this.queue.shift();
        a.phase = 'ride';
        a.bar = bar;
        a.d = this.lift.barDistance(bar);
        if (a.d > this.lift.up.length) a.d = 0;
        a.lateral = riders === 0 ? -0.22 : 0.22;
        this.lift.setOccupied(bar, true);
        riders++;
      }
    }

    const liftSpeed = this.lift.speed;
    for (let i = this.agents.length - 1; i >= 0; i--) {
      const a = this.agents[i];
      switch (a.phase) {
        case 'arrive': {
          const slot = this.queueSlot(this.queue.length, this.tmp);
          if (a.wantsLeave) {
            a.phase = 'leave';
            break;
          }
          if (this.walkTo(a, slot, dt, 2.2)) {
            a.phase = 'queue';
            this.queue.push(a);
          }
          a.lean = 0;
          break;
        }
        case 'queue': {
          const idx = this.queue.indexOf(a);
          this.walkTo(a, this.queueSlot(Math.max(0, idx), this.tmp), dt, 1.2);
          a.heading = this.lift.uphillYaw;
          break;
        }
        case 'ride': {
          a.d += liftSpeed * dt;
          this.lift.riderPosition(a.d, a.lateral, a.pos);
          a.heading = this.lift.uphillYaw;
          a.lean = -0.12;
          if (a.d >= this.lift.up.length) {
            this.lift.setOccupied(a.bar, false);
            a.phase = 'toPiste';
          }
          break;
        }
        case 'toPiste': {
          if (this.walkTo(a, this.pisteStart, dt, 2.4)) {
            a.phase = 'ski';
            a.d = 0;
          }
          break;
        }
        case 'ski': {
          const prevX = a.pos.x;
          const prevZ = a.pos.z;
          // slower on the steep upper section, faster on the run-out
          a.d += a.speed * dt;
          a.turnPhase += a.turnFreq * dt * 2;
          const seg = this.piste.center.at(a.d, a.pos);
          void seg;
          const n = this.piste.normalAt(a.d, this.v2);
          const fade = Math.min(1, a.d / 6, (this.piste.center.length - a.d) / 5);
          const off = Math.sin(a.turnPhase) * a.turnAmp * Math.max(0, fade);
          a.pos.x += n.x * off;
          a.pos.z += n.y * off;
          const dx = a.pos.x - prevX;
          const dz = a.pos.z - prevZ;
          if (dx * dx + dz * dz > 1e-6) a.heading = Math.atan2(dx, dz);
          a.lean = -Math.cos(a.turnPhase) * 0.35 * fade;
          if (a.d >= this.piste.center.length) {
            a.phase = a.wantsLeave ? 'leave' : 'toQueue';
            a.lean = 0;
          }
          break;
        }
        case 'toQueue': {
          const slot = this.queueSlot(this.queue.length, this.tmp);
          if (this.walkTo(a, slot, dt, 2.0)) {
            a.phase = 'queue';
            this.queue.push(a);
          }
          break;
        }
        case 'leave': {
          if (this.walkTo(a, this.exitPoint, dt, 2.0)) {
            this.agents.splice(i, 1);
            continue;
          }
          break;
        }
      }
      if (a.phase !== 'ride' && a.phase !== 'ski') a.pos.y = this.hf.heightAt(a.pos.x, a.pos.z);
      else if (a.phase === 'ski') a.pos.y = this.hf.heightAt(a.pos.x, a.pos.z) + 0.1;
    }

    // write instances
    const bob = Math.sin(time * 6) * 0.02;
    for (let i = 0; i < this.agents.length; i++) {
      const a = this.agents[i];
      this.e.set(0, a.heading, a.lean, 'YXZ');
      this.q.setFromEuler(this.e);
      this.tmp.copy(a.pos);
      if (a.phase === 'queue' || a.phase === 'arrive') this.tmp.y += bob * (i % 2);
      this.m.compose(this.tmp, this.q, this.one);
      this.jackets.setMatrixAt(i, this.m);
      this.details.setMatrixAt(i, this.m);
      this.jackets.setColorAt(i, a.color);
    }
    this.jackets.count = this.agents.length;
    this.details.count = this.agents.length;
    this.jackets.instanceMatrix.needsUpdate = true;
    this.details.instanceMatrix.needsUpdate = true;
    if (this.jackets.instanceColor) this.jackets.instanceColor.needsUpdate = true;
  }

  /** Lift reconfiguration invalidates bar indices – riders keep moving freely. */
  onLiftReconfigured(): void {
    for (const a of this.agents) if (a.phase === 'ride') a.bar = -1;
  }

  dispose(): void {
    this.jackets.geometry.dispose();
    this.details.geometry.dispose();
    (this.jackets.material as THREE.Material).dispose();
    (this.details.material as THREE.Material).dispose();
  }
}
