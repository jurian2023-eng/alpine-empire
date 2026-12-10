import * as THREE from 'three';
import { Polyline } from './path';

/** A carrier (T-bar, chair, later gondola cabin) clamped to the rope. */
export interface Carrier {
  id: number;
  /** Distance along the rope loop, 0 = boarding point at the valley station. */
  s: number;
  riders: number;
}

/**
 * Generic rope loop shared by all lift types: uphill line, top bull wheel,
 * downhill line, bottom bull wheel. Carriers are objects with a loop position;
 * riders hold a reference to their carrier, so they always move exactly with
 * it – even when speed or carrier count change after an upgrade.
 */
export class RopeLoop {
  readonly up: Polyline;
  readonly down: Polyline;
  readonly loopLength: number;
  readonly wheelRadius: number;
  readonly carriers: Carrier[] = [];
  speed = 1.5;
  private nextId = 1;
  private targetCount = 10;
  private topCenter: THREE.Vector3;
  private bottomCenter: THREE.Vector3;
  private yaw: number;

  constructor(upPoints: THREE.Vector3[], downPoints: THREE.Vector3[], wheelRadius: number) {
    this.up = new Polyline(upPoints);
    this.down = new Polyline(downPoints);
    this.wheelRadius = wheelRadius;
    this.loopLength = this.up.length + this.down.length + 2 * Math.PI * wheelRadius;
    this.topCenter = upPoints[upPoints.length - 1].clone().lerp(downPoints[0], 0.5);
    this.bottomCenter = upPoints[0].clone().lerp(downPoints[downPoints.length - 1], 0.5);
    const dir = new THREE.Vector3().subVectors(upPoints[upPoints.length - 1], upPoints[0]);
    this.yaw = Math.atan2(dir.x, dir.z);
  }

  get uphillYaw(): number {
    return this.yaw;
  }

  get count(): number {
    return this.carriers.length;
  }

  /** Is loop distance s on the uphill line? */
  isUphill(s: number): boolean {
    return s <= this.up.length;
  }

  /** Position on the rope for loop distance s. Returns travel yaw. */
  positionAt(s: number, out: THREE.Vector3): number {
    const L = this.loopLength;
    let d = ((s % L) + L) % L;
    const half = Math.PI * this.wheelRadius;
    if (d <= this.up.length) {
      this.up.at(d, out);
      return this.yaw;
    }
    d -= this.up.length;
    if (d <= half) {
      const a = d / this.wheelRadius; // 0 … π around the top wheel
      this.wheel(this.topCenter, a, 1, out);
      return this.yaw + a;
    }
    d -= half;
    if (d <= this.down.length) {
      this.down.at(d, out);
      return this.yaw + Math.PI;
    }
    d -= this.down.length;
    const a = d / this.wheelRadius;
    this.wheel(this.bottomCenter, a, -1, out);
    return this.yaw + Math.PI + a;
  }

  private wheel(center: THREE.Vector3, a: number, side: 1 | -1, out: THREE.Vector3): void {
    // perpendicular (to the right of the uphill direction)
    const px = Math.cos(this.yaw);
    const pz = -Math.sin(this.yaw);
    const fx = Math.sin(this.yaw);
    const fz = Math.cos(this.yaw);
    const ang = side === 1 ? a : a + Math.PI;
    // start at the uphill side (left of centre seen uphill) and turn round
    const lx = -Math.cos(ang) * this.wheelRadius;
    const ly = Math.sin(ang) * this.wheelRadius;
    out.set(center.x + px * lx + fx * ly, center.y, center.z + pz * lx + fz * ly);
  }

  /** Desired number of carriers. Changes are applied gradually and only to empty carriers. */
  setTargetCount(n: number): void {
    this.targetCount = Math.max(4, Math.round(n));
    if (this.carriers.length === 0) {
      for (let i = 0; i < this.targetCount; i++) {
        this.carriers.push({ id: this.nextId++, s: (i / this.targetCount) * this.loopLength, riders: 0 });
      }
    }
  }

  /**
   * Advances the rope by dt. Returns carriers that passed the boarding point
   * (s crossing 0) during this step.
   */
  update(dt: number): Carrier[] {
    const L = this.loopLength;
    const crossed: Carrier[] = [];
    const ds = this.speed * dt;
    for (const c of this.carriers) {
      const before = c.s;
      c.s += ds;
      if (c.s >= L) {
        c.s -= L;
      }
      if (before > c.s || (before < 0.0001 && c.s > 0)) crossed.push(c);
    }
    this.adjustCount();
    this.relax(dt);
    return crossed;
  }

  /** Adds or garages one empty carrier on the return side per call. */
  private adjustCount(): void {
    const n = this.carriers.length;
    if (n === this.targetCount) return;
    const returnStart = this.up.length + Math.PI * this.wheelRadius;
    if (n < this.targetCount) {
      // insert into the largest gap on the return side
      const sorted = [...this.carriers].sort((a, b) => a.s - b.s);
      let best = -1;
      let bestGap = 0;
      for (let i = 0; i < sorted.length; i++) {
        const a = sorted[i];
        const b = sorted[(i + 1) % sorted.length];
        const gap = (b.s - a.s + this.loopLength) % this.loopLength || this.loopLength;
        if (a.s > returnStart && gap > bestGap) {
          bestGap = gap;
          best = i;
        }
      }
      if (best >= 0) {
        const s = (sorted[best].s + bestGap / 2) % this.loopLength;
        if (s > returnStart) this.carriers.push({ id: this.nextId++, s, riders: 0 });
      }
    } else {
      const idx = this.carriers.findIndex((c) => c.riders === 0 && c.s > returnStart && c.s < this.loopLength - 2);
      if (idx >= 0) this.carriers.splice(idx, 1);
    }
  }

  /** Empty carriers on the return side drift towards even spacing (garaging). */
  private relax(dt: number): void {
    const n = this.carriers.length;
    if (n < 3) return;
    const sorted = [...this.carriers].sort((a, b) => a.s - b.s);
    const returnStart = this.up.length + Math.PI * this.wheelRadius;
    const L = this.loopLength;
    for (let i = 0; i < n; i++) {
      const c = sorted[i];
      if (c.riders > 0 || c.s < returnStart || c.s > L - 3) continue;
      const prev = sorted[(i - 1 + n) % n];
      const next = sorted[(i + 1) % n];
      const gapPrev = (c.s - prev.s + L) % L;
      const gapNext = (next.s - c.s + L) % L;
      const shift = THREE.MathUtils.clamp((gapNext - gapPrev) * 0.5, -1, 1) * Math.min(1, dt * 0.8) * this.speed;
      c.s = Math.min(L - 3, Math.max(returnStart, c.s + shift));
    }
  }

  spacing(): number {
    return this.loopLength / Math.max(1, this.carriers.length);
  }
}
