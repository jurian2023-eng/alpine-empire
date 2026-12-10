import * as THREE from 'three';
import type { HeightField } from './heightfield';
import { PISTE_WIDTH } from './layout';
import { PALETTE } from './materials';
import { box, cylinder } from './parts';
import type { Piste } from './piste';

function buildGroomerModel(): THREE.Group {
  const g = new THREE.Group();
  // tracks
  g.add(box(0.5, 0.55, 2.6, '#22272e', -0.85, 0.28, 0));
  g.add(box(0.5, 0.55, 2.6, '#22272e', 0.85, 0.28, 0));
  // body
  g.add(box(1.6, 0.6, 2.3, PALETTE.red, 0, 0.8, -0.05));
  g.add(box(1.3, 0.75, 1.1, PALETTE.red, 0, 1.45, 0.25));
  const glass = box(1.2, 0.5, 0.06, '#9fd6f5', 0, 1.5, 0.82, { roughness: 0.15, metalness: 0.4 });
  g.add(glass);
  // front blade
  g.add(box(2.3, 0.55, 0.18, PALETTE.steel, 0, 0.45, 1.55, { metalness: 0.4 }));
  // rear tiller
  g.add(box(2.1, 0.35, 0.6, PALETTE.steelDark, 0, 0.35, -1.6));
  // headlights
  for (const x of [-0.45, 0.45]) g.add(box(0.22, 0.14, 0.06, '#fff6d8', x, 1.9, 0.82, { emissive: '#fff1c4', emissiveIntensity: 1.2 }));
  // beacon
  g.add(box(0.18, 0.14, 0.18, '#ffb000', 0, 1.9, 0.1, { emissive: '#ff9a00', emissiveIntensity: 1.5 }));
  return g;
}

interface Groomer {
  obj: THREE.Group;
  d: number;
  dir: 1 | -1;
  lane: number;
}

/** Piste groomers driving along the piste – count grows with grooming level. */
export class GroomerFleet {
  readonly group = new THREE.Group();
  private groomers: Groomer[] = [];
  private tmp = new THREE.Vector3();
  private ahead = new THREE.Vector3();
  private n = new THREE.Vector2();

  constructor(private hf: HeightField, private piste: Piste) {}

  setLevel(level: number): void {
    const count = level <= 0 ? 0 : level >= 5 ? 2 : 1;
    while (this.groomers.length < count) {
      const obj = buildGroomerModel();
      this.group.add(obj);
      const i = this.groomers.length;
      this.groomers.push({ obj, d: this.piste.center.length * (0.3 + i * 0.4), dir: i % 2 ? 1 : -1, lane: i % 2 ? 1.4 : -1.4 });
    }
    while (this.groomers.length > count) {
      const g = this.groomers.pop();
      if (g) this.group.remove(g.obj);
    }
  }

  update(dt: number): void {
    const len = this.piste.center.length;
    for (const g of this.groomers) {
      g.d += g.dir * 1.1 * dt;
      if (g.d > len - 3) {
        g.d = len - 3;
        g.dir = -1;
        g.lane = -g.lane;
      } else if (g.d < 3) {
        g.d = 3;
        g.dir = 1;
        g.lane = -g.lane;
      }
      this.piste.center.at(g.d, this.tmp);
      this.piste.normalAt(g.d, this.n);
      this.tmp.x += this.n.x * g.lane;
      this.tmp.z += this.n.y * g.lane;
      this.piste.center.at(g.d + g.dir * 1.5, this.ahead);
      this.ahead.x += this.n.x * g.lane;
      this.ahead.z += this.n.y * g.lane;
      const y = this.hf.heightAt(this.tmp.x, this.tmp.z);
      const yAhead = this.hf.heightAt(this.ahead.x, this.ahead.z);
      g.obj.position.set(this.tmp.x, y + 0.05, this.tmp.z);
      g.obj.rotation.set(0, 0, 0);
      g.obj.rotation.y = Math.atan2(this.ahead.x - this.tmp.x, this.ahead.z - this.tmp.z);
      g.obj.rotateX(-Math.atan2(yAhead - y, 1.5));
    }
  }
}

export interface CannonNozzle {
  position: THREE.Vector3;
  direction: THREE.Vector3;
}

/** Snow cannons at the piste edge; returns nozzles for the spray particles. */
export function buildSnowCannons(hf: HeightField, piste: Piste, level: number): { group: THREE.Group; nozzles: CannonNozzle[] } {
  const g = new THREE.Group();
  const nozzles: CannonNozzle[] = [];
  const count = Math.min(8, level);
  const n = new THREE.Vector2();
  const p = new THREE.Vector3();
  for (let i = 0; i < count; i++) {
    const t = 0.12 + (i / Math.max(1, 8)) * 0.8;
    const d = piste.center.length * t;
    const side = i % 2 === 0 ? 1 : -1;
    piste.center.at(d, p);
    piste.normalAt(d, n);
    const x = p.x + n.x * side * (PISTE_WIDTH / 2 + 1.2);
    const z = p.z + n.y * side * (PISTE_WIDTH / 2 + 1.2);
    const y = hf.heightAt(x, z);
    const cannon = new THREE.Group();
    const mast = cylinder(0.08, 0.1, 2.4, PALETTE.steel, 6);
    mast.position.y = 1.2;
    cannon.add(mast);
    const barrel = cylinder(0.32, 0.22, 0.9, '#f2b234', 10);
    barrel.rotation.x = Math.PI / 2.6;
    barrel.position.set(0, 2.45, 0.2);
    cannon.add(barrel);
    cannon.add(box(0.6, 0.3, 0.6, PALETTE.steelDark, 0, 0.15, 0));
    cannon.position.set(x, y, z);
    // aim across the piste
    const aim = Math.atan2(-n.x * side, -n.y * side);
    cannon.rotation.y = aim;
    g.add(cannon);
    const dir = new THREE.Vector3(Math.sin(aim), 0.55, Math.cos(aim)).normalize();
    nozzles.push({ position: new THREE.Vector3(x, y + 2.6, z).addScaledVector(dir, 0.6), direction: dir });
  }
  return { group: g, nozzles };
}
