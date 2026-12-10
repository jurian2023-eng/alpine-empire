import * as THREE from 'three';

/** Polyline with arc-length parametrisation (3D). */
export class Polyline {
  readonly points: THREE.Vector3[];
  readonly cumulative: number[];
  readonly length: number;

  constructor(points: THREE.Vector3[]) {
    this.points = points;
    this.cumulative = [0];
    for (let i = 1; i < points.length; i++) {
      this.cumulative.push(this.cumulative[i - 1] + points[i].distanceTo(points[i - 1]));
    }
    this.length = this.cumulative[this.cumulative.length - 1];
  }

  /** Position at distance d (clamped) written into out. Returns segment index. */
  at(d: number, out: THREE.Vector3): number {
    const dd = Math.min(this.length, Math.max(0, d));
    let lo = 0;
    let hi = this.cumulative.length - 1;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (this.cumulative[mid] <= dd) lo = mid;
      else hi = mid;
    }
    const segLen = this.cumulative[hi] - this.cumulative[lo] || 1;
    const t = (dd - this.cumulative[lo]) / segLen;
    out.lerpVectors(this.points[lo], this.points[hi], t);
    return lo;
  }

  direction(segment: number, out: THREE.Vector3): THREE.Vector3 {
    const i = Math.min(this.points.length - 2, Math.max(0, segment));
    return out.subVectors(this.points[i + 1], this.points[i]).normalize();
  }
}
