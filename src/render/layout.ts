import * as THREE from 'three';
import { fbm } from './noise';

/**
 * World layout of the starter resort. Coordinates: x right, y up, z towards
 * the default camera. The valley floor is at y≈0, the summit at the back.
 */

export const WORLD_SIZE = 170;

export const PISTE_POINTS: [number, number][] = [
  [-3, -27],
  [-9, -17],
  [-5, -7],
  [-11, 3],
  [-6, 12],
  [-4, 19],
];
export const PISTE_WIDTH = 6;

export const LIFT_BOTTOM = new THREE.Vector2(7, 20.5);
export const LIFT_TOP = new THREE.Vector2(5, -28);

export const SPOTS = {
  talstation: new THREE.Vector2(-3, 27),
  ticket: new THREE.Vector2(3.6, 24.5),
  kiosk: new THREE.Vector2(-13.5, 24),
  parking: new THREE.Vector2(26, 22),
  flags: new THREE.Vector2(-24, 19),
  queueDir: new THREE.Vector2(0.15, 1).normalize(),
};

const smoothstep = (e0: number, e1: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
};

const gauss = (x: number, z: number, cx: number, cz: number, h: number, r: number) =>
  h * Math.exp(-((x - cx) ** 2 + (z - cz) ** 2) / (r * r));

/** Distance from point to a 2D segment. */
function segDist(px: number, pz: number, ax: number, az: number, bx: number, bz: number): number {
  const dx = bx - ax;
  const dz = bz - az;
  const len2 = dx * dx + dz * dz;
  const t = len2 > 0 ? Math.min(1, Math.max(0, ((px - ax) * dx + (pz - az) * dz) / len2)) : 0;
  const qx = ax + dx * t - px;
  const qz = az + dz * t - pz;
  return Math.sqrt(qx * qx + qz * qz);
}

// Dense samples of the piste centre line for distance queries.
const pisteCurve = new THREE.CatmullRomCurve3(
  PISTE_POINTS.map(([x, z]) => new THREE.Vector3(x, 0, z)),
  false,
  'centripetal',
);
const PISTE_SAMPLES = pisteCurve.getSpacedPoints(80);

export function distanceToPiste(x: number, z: number): number {
  let best = Infinity;
  for (let i = 0; i < PISTE_SAMPLES.length - 1; i++) {
    const a = PISTE_SAMPLES[i];
    const b = PISTE_SAMPLES[i + 1];
    const d = segDist(x, z, a.x, a.z, b.x, b.z);
    if (d < best) best = d;
  }
  return best;
}

export function distanceToLift(x: number, z: number): number {
  return segDist(x, z, LIFT_BOTTOM.x, LIFT_BOTTOM.y, LIFT_TOP.x, LIFT_TOP.y);
}

/** Base height without corridor smoothing (used for distant scenery). */
function rawHeight(x: number, z: number): number {
  const ramp = smoothstep(17, -44, z);
  let y = Math.pow(ramp, 1.25) * 27;
  // summit block and neighbouring peaks
  y += gauss(x, z, 1, -50, 18, 17);
  y += gauss(x, z, -36, -40, 30, 21);
  y += gauss(x, z, 40, -38, 27, 20);
  y += gauss(x, z, -60, -8, 17, 17);
  y += gauss(x, z, 62, -4, 15, 17);
  y += gauss(x, z, -26, -6, 5, 12);
  // valley floor gently rising to the sides
  y += Math.max(0, Math.abs(x) - 30) * 0.18 * (1 - ramp);
  return y;
}

/** Terrain height at world position. Smoothed along piste and lift line. */
export function terrainHeight(x: number, z: number): number {
  const base = rawHeight(x, z);
  const ramp = smoothstep(17, -44, z);
  const corridor = Math.min(distanceToPiste(x, z) - PISTE_WIDTH / 2, distanceToLift(x, z) - 1.5);
  const mask = 0.15 + 0.85 * smoothstep(0, 9, corridor);
  const rock = fbm(x * 0.05, z * 0.05, 4, 7) * (0.6 + 3.2 * ramp) + Math.max(0, base - 26) * 0.12 * fbm(x * 0.12, z * 0.12, 2, 9);
  const fine = fbm(x * 0.16, z * 0.16, 2, 3) * 0.2 * ramp;
  return base + (rock + fine) * mask;
}

export function pisteCenterCurve(): THREE.CatmullRomCurve3 {
  return pisteCurve;
}
