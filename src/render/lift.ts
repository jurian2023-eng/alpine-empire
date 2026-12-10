import * as THREE from 'three';
import type { HeightField } from './heightfield';
import { LIFT_BOTTOM, LIFT_TOP } from './layout';
import { mat, PALETTE } from './materials';
import { Polyline } from './path';
import { box } from './parts';

const CABLE_HEIGHT = 4.3;
const SIDE_OFFSET = 0.75;
const TOWER_FRACTIONS = [0.13, 0.3, 0.47, 0.64, 0.81];

/**
 * Surface T-bar lift: towers, haul rope loop and moving bars. The lift runs
 * continuously; skiers board when a bar passes the valley station.
 */
export class LiftSystem {
  readonly group = new THREE.Group();
  readonly up: Polyline; // cable, valley → mountain (uphill side)
  readonly down: Polyline; // cable, mountain → valley
  readonly loopLength: number;
  readonly perp: THREE.Vector3;
  speed = 1.5;
  barCount = 20;
  spacing = 1;
  offset = 0;
  private poles: THREE.InstancedMesh;
  private bars: THREE.InstancedMesh;
  private occupied = new Set<number>();
  private readonly maxBars = 96;
  private tmp = new THREE.Vector3();
  private m = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private s = new THREE.Vector3();
  private yaw: number;

  constructor(private hf: HeightField) {
    const b = new THREE.Vector3(LIFT_BOTTOM.x, 0, LIFT_BOTTOM.y);
    const t = new THREE.Vector3(LIFT_TOP.x, 0, LIFT_TOP.y);
    const dir = new THREE.Vector3().subVectors(t, b).setY(0).normalize();
    this.perp = new THREE.Vector3(-dir.z, 0, dir.x);
    this.yaw = Math.atan2(dir.x, dir.z);

    const anchors: THREE.Vector3[] = [];
    const ground = (p: THREE.Vector3) => hf.heightAt(p.x, p.z);
    anchors.push(new THREE.Vector3(b.x, ground(b) + 3.95, b.z));
    for (const f of TOWER_FRACTIONS) {
      const p = new THREE.Vector3().lerpVectors(b, t, f);
      p.y = ground(p) + CABLE_HEIGHT;
      anchors.push(p);
      this.group.add(this.buildTower(p, ground(p)));
    }
    anchors.push(new THREE.Vector3(t.x, ground(t) + 3.95, t.z));

    const offsetLine = (sign: number) =>
      anchors.map((a) => a.clone().addScaledVector(this.perp, sign * SIDE_OFFSET));
    this.up = new Polyline(offsetLine(1));
    this.down = new Polyline(offsetLine(-1).reverse());
    this.loopLength = this.up.length + this.down.length + Math.PI * SIDE_OFFSET * 2;

    this.group.add(this.buildCable(this.up.points));
    this.group.add(this.buildCable(this.down.points));

    const poleGeo = new THREE.CylinderGeometry(0.04, 0.04, 1, 4);
    poleGeo.translate(0, -0.5, 0);
    this.poles = new THREE.InstancedMesh(poleGeo, mat(PALETTE.steelDark), this.maxBars);
    const barGeo = new THREE.BoxGeometry(0.9, 0.08, 0.08);
    this.bars = new THREE.InstancedMesh(barGeo, mat(PALETTE.gold, { metalness: 0.3, roughness: 0.5 }), this.maxBars);
    this.poles.castShadow = true;
    this.bars.castShadow = true;
    this.group.add(this.poles, this.bars);
    this.configure(0, 0.6);
  }

  private buildTower(top: THREE.Vector3, groundY: number): THREE.Group {
    const g = new THREE.Group();
    const h = top.y - groundY + 0.25;
    g.add(box(0.32, h, 0.32, PALETTE.steel, 0, h / 2, 0, { metalness: 0.3, roughness: 0.6 }));
    g.add(box(SIDE_OFFSET * 2 + 0.6, 0.2, 0.26, PALETTE.steelDark, 0, h, 0));
    g.add(box(0.7, 0.18, 0.7, PALETTE.stoneDark, 0, 0.09, 0));
    g.position.set(top.x, groundY, top.z);
    g.rotation.y = this.yaw + Math.PI / 2;
    return g;
  }

  private buildCable(points: THREE.Vector3[]): THREE.Group {
    const g = new THREE.Group();
    const material = mat('#2b3138');
    const up = new THREE.Vector3(0, 1, 0);
    for (let i = 0; i < points.length - 1; i++) {
      const a = points[i];
      const b = points[i + 1];
      const len = a.distanceTo(b);
      const geo = new THREE.CylinderGeometry(0.035, 0.035, len, 4);
      const mesh = new THREE.Mesh(geo, material);
      mesh.position.copy(a).add(b).multiplyScalar(0.5);
      mesh.quaternion.setFromUnitVectors(up, new THREE.Vector3().subVectors(b, a).normalize());
      g.add(mesh);
    }
    return g;
  }

  /**
   * Adjusts rope speed and bar spacing. boardingRate = desired people per
   * second at the valley station (each bar carries up to two skiers).
   */
  configure(level: number, boardingRate: number): void {
    this.speed = 1.45 + 0.12 * level;
    const desiredSpacing = (2 * this.speed) / Math.max(0.05, boardingRate);
    const count = Math.round(this.loopLength / desiredSpacing);
    const next = Math.min(this.maxBars, Math.max(10, count));
    if (next !== this.barCount) {
      this.barCount = next;
      this.occupied.clear();
    }
    this.spacing = this.loopLength / this.barCount;
  }

  /** Position of loop distance d on the cable. Returns true on the uphill side. */
  private loopPos(d: number, out: THREE.Vector3): boolean {
    const dd = ((d % this.loopLength) + this.loopLength) % this.loopLength;
    if (dd <= this.up.length) {
      this.up.at(dd, out);
      return true;
    }
    const dDown = dd - this.up.length - Math.PI * SIDE_OFFSET;
    this.down.at(Math.max(0, dDown), out);
    return false;
  }

  /**
   * Advances the rope. Returns the indices of bars that passed the boarding
   * point during this step.
   */
  update(dt: number): number[] {
    const before = this.offset;
    this.offset += this.speed * dt;
    const crossings: number[] = [];
    const k0 = Math.floor(before / this.spacing);
    const k1 = Math.floor(this.offset / this.spacing);
    for (let k = k0 + 1; k <= k1 && crossings.length < 4; k++) {
      crossings.push((((-k) % this.barCount) + this.barCount) % this.barCount);
    }
    if (this.offset > this.loopLength * 1000) this.offset -= this.loopLength * 1000;
    this.renderBars();
    return crossings;
  }

  /** Distance along the loop of bar i. */
  barDistance(i: number): number {
    const d = i * this.spacing + this.offset;
    return ((d % this.loopLength) + this.loopLength) % this.loopLength;
  }

  setOccupied(i: number, occupied: boolean): void {
    if (occupied) this.occupied.add(i);
    else this.occupied.delete(i);
  }

  /** Ground position of a rider on the uphill track at distance d. */
  riderPosition(d: number, lateral: number, out: THREE.Vector3): THREE.Vector3 {
    this.up.at(d, out);
    out.addScaledVector(this.perp, lateral);
    out.y = this.hf.heightAt(out.x, out.z);
    return out;
  }

  get uphillYaw(): number {
    return this.yaw;
  }

  private renderBars(): void {
    for (let i = 0; i < this.barCount; i++) {
      const d = this.barDistance(i);
      const uphill = this.loopPos(d, this.tmp);
      const cableY = this.tmp.y;
      const ground = this.hf.heightAt(this.tmp.x, this.tmp.z);
      const pulling = uphill && this.occupied.has(i);
      const length = pulling ? Math.max(0.6, cableY - ground - 0.95) : 1.15;
      this.q.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, this.yaw + Math.PI / 2);
      this.s.set(1, length, 1);
      this.m.compose(this.tmp, this.q, this.s);
      this.poles.setMatrixAt(i, this.m);
      this.tmp.y = cableY - length;
      this.s.set(pulling ? 1 : 0.6, 1, 1);
      this.m.compose(this.tmp, this.q, this.s);
      this.bars.setMatrixAt(i, this.m);
    }
    this.poles.count = this.barCount;
    this.bars.count = this.barCount;
    this.poles.instanceMatrix.needsUpdate = true;
    this.bars.instanceMatrix.needsUpdate = true;
  }
}
