import * as THREE from 'three';
import { fbm, ridged } from './noise';

/**
 * World layout of the Arvenalp resort ("resort map"). Coordinates in metres
 * of the stylised world: x to the right, y up, z towards the default camera.
 * The valley with village and road runs along x in the front (z ≈ 15 … 75),
 * the mountains rise behind it (negative z).
 *
 * Everything that later phases may build on (lift corridors, building sites,
 * development areas) is defined here as data, so new lifts can be added
 * without touching the terrain code.
 */

export const WORLD_SIZE = 320;
/** Outer radius of the far mountain ring around the playable square. */
export const HORIZON_RADIUS = 720;

// ------------------------------------------------------------------ pistes

export interface PisteLayout {
  id: 'beginner' | 'blue';
  /** Centre line from top to bottom (x, z). */
  points: [number, number][];
  width: number;
  /** Marker colour (Swiss signalling: blue = easy). */
  marker: string;
}

export const PISTE_BEGINNER: PisteLayout = {
  id: 'beginner',
  points: [
    [-3, -27],
    [-9, -17],
    [-5, -7],
    [-11, 3],
    [-6, 12],
    [-4, 19],
  ],
  width: 6,
  marker: '#2f9e5b',
};

export const PISTE_BLUE: PisteLayout = {
  id: 'blue',
  points: [
    [56, -51],
    [66, -39],
    [60, -26],
    [71, -12],
    [63, 0],
    [47, 9],
    [33, 18],
  ],
  width: 7.5,
  marker: '#2f6fd6',
};

// ------------------------------------------------------------------- lifts

export interface LiftLayout {
  id: 'tbar' | 'chairlift';
  bottom: THREE.Vector2;
  top: THREE.Vector2;
}

export const TBAR: LiftLayout = { id: 'tbar', bottom: new THREE.Vector2(7, 20.5), top: new THREE.Vector2(5, -28) };
export const CHAIRLIFT: LiftLayout = { id: 'chairlift', bottom: new THREE.Vector2(24, 13), top: new THREE.Vector2(50, -57) };

/** Backwards compatible names used by older modules. */
export const LIFT_BOTTOM = TBAR.bottom;
export const LIFT_TOP = TBAR.top;

/** Cat track from the chairlift top station to the start of the beginner piste. */
export const CAT_TRACK: [number, number][] = [
  [46, -58],
  [34, -50],
  [20, -40],
  [8, -32],
  [-1, -28.5],
];

// ------------------------------------------------------------------- spots

export const SPOTS = {
  talstation: new THREE.Vector2(-3, 27),
  ticket: new THREE.Vector2(3.6, 24.5),
  kiosk: new THREE.Vector2(-13.5, 24),
  parking: new THREE.Vector2(40, 33),
  flags: new THREE.Vector2(-26, 17),
  billboard: new THREE.Vector2(74, 56),
  garage: new THREE.Vector2(-30, 6),
  church: new THREE.Vector2(-62, 40),
  queueDir: new THREE.Vector2(0.15, 1).normalize(),
};

/** Main valley road (x, z), left → right. */
export const ROAD: [number, number][] = [
  [-170, 70],
  [-110, 64],
  [-70, 58],
  [-40, 55],
  [-5, 57],
  [30, 61],
  [70, 63],
  [110, 60],
  [170, 66],
];
/** Access from the main road to the parking lot and village square. */
export const ROAD_SPURS: [number, number][][] = [
  [
    [54, 63],
    [54, 44],
  ],
  [
    [-18, 56],
    [-14, 38],
    [-6, 34],
  ],
];
/** Foot paths (trampled snow). */
export const PATHS: [number, number][][] = [
  // parking → ticket office → valley station
  [
    [30, 34],
    [18, 30],
    [8, 27],
    [3, 25.5],
  ],
  // village square → valley station
  [
    [-40, 42],
    [-26, 36],
    [-12, 31],
    [-4, 30],
  ],
  // valley station → chairlift
  [
    [6, 26],
    [14, 22],
    [22, 18],
  ],
  // church path
  [
    [-62, 46],
    [-56, 52],
  ],
];

/** Decorative village chalets (not economically active). */
export const VILLAGE_HOUSES: { x: number; z: number; rot: number; size: number; floors: number }[] = [
  { x: -36, z: 47, rot: 0.1, size: 1, floors: 2 },
  { x: -48, z: 43, rot: -0.15, size: 1.15, floors: 2 },
  { x: -50, z: 66, rot: 3.1, size: 1, floors: 2 },
  { x: -73, z: 46, rot: 0.25, size: 0.9, floors: 1 },
  { x: -84, z: 54, rot: 0.05, size: 1.2, floors: 2 },
  { x: -30, z: 67, rot: 3.0, size: 0.95, floors: 1 },
  { x: -68, z: 69, rot: 3.2, size: 1.1, floors: 2 },
  { x: -96, z: 44, rot: 0.4, size: 0.85, floors: 1 },
  { x: -22, z: 44, rot: -0.3, size: 0.8, floors: 1 },
  { x: -104, z: 62, rot: 0.1, size: 1, floors: 2 },
  { x: 92, z: 50, rot: -0.2, size: 0.9, floors: 1 },
  { x: 100, z: 72, rot: 3.0, size: 1.05, floors: 2 },
];

// ------------------------------------------------------------- resort map

export type ZoneStatus = 'active' | 'site' | 'future';

/** Areas of the resort map. 'future' zones are reserved for later phases. */
export interface ResortZone {
  id: string;
  name: string;
  status: ZoneStatus;
  center: THREE.Vector2;
  radius: number;
  description: string;
}

export const RESORT_ZONES: ResortZone[] = [
  { id: 'village', name: 'Dorf Arvenalp', status: 'active', center: new THREE.Vector2(-50, 50), radius: 40, description: 'Taldorf mit Talstation, Kasse und Kiosk.' },
  { id: 'arvenhang', name: 'Arvenhang', status: 'active', center: new THREE.Vector2(0, -5), radius: 30, description: 'Übungsgelände mit Schlepplift.' },
  { id: 'schwarzgrat', name: 'Schwarzgrat', status: 'site', center: new THREE.Vector2(50, -20), radius: 40, description: 'Bauplatz Sesselbahn und blaue Piste.' },
  {
    id: 'gletscherhorn',
    name: 'Gletscherhorn',
    status: 'future',
    center: new THREE.Vector2(-90, -70),
    radius: 45,
    description: 'Erschliessungsgebiet für eine spätere Ausbauphase (Gondelbahn ab Dorf).',
  },
  {
    id: 'arvenhorn',
    name: 'Arvenhorn',
    status: 'future',
    center: new THREE.Vector2(-5, -95),
    radius: 35,
    description: 'Gipfelbereich – spätere Verbindung Schwarzgrat–Arvenhorn vorgesehen.',
  },
];

/** Reserved corridors for future lifts (kept free of forest). */
export const FUTURE_CORRIDORS: { id: string; from: THREE.Vector2; to: THREE.Vector2 }[] = [
  { id: 'gondola-gletscherhorn', from: new THREE.Vector2(-58, 30), to: new THREE.Vector2(-88, -62) },
  { id: 'link-schwarzgrat-arvenhorn', from: new THREE.Vector2(48, -62), to: new THREE.Vector2(4, -84) },
];

// --------------------------------------------------------------- geometry

const smoothstep = (e0: number, e1: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
};

/** Distance from point to a 2D segment. */
export function segDist(px: number, pz: number, ax: number, az: number, bx: number, bz: number): number {
  const dx = bx - ax;
  const dz = bz - az;
  const len2 = dx * dx + dz * dz;
  const t = len2 > 0 ? Math.min(1, Math.max(0, ((px - ax) * dx + (pz - az) * dz) / len2)) : 0;
  const qx = ax + dx * t - px;
  const qz = az + dz * t - pz;
  return Math.sqrt(qx * qx + qz * qz);
}

function curveOf(points: [number, number][]): THREE.CatmullRomCurve3 {
  return new THREE.CatmullRomCurve3(
    points.map(([x, z]) => new THREE.Vector3(x, 0, z)),
    false,
    'centripetal',
  );
}

const curveCache = new Map<string, THREE.CatmullRomCurve3>();
export function pisteCurve(p: PisteLayout): THREE.CatmullRomCurve3 {
  let c = curveCache.get(p.id);
  if (!c) {
    c = curveOf(p.points);
    curveCache.set(p.id, c);
  }
  return c;
}

interface Samples {
  pts: Float32Array;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

/** Densely sampled polylines (x,z pairs) for fast distance queries. */
function samples(points: [number, number][], n: number): Samples {
  const pts = curveOf(points).getSpacedPoints(n);
  const out = new Float32Array(pts.length * 2);
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  pts.forEach((p, i) => {
    out[i * 2] = p.x;
    out[i * 2 + 1] = p.z;
    minX = Math.min(minX, p.x);
    maxX = Math.max(maxX, p.x);
    minZ = Math.min(minZ, p.z);
    maxZ = Math.max(maxZ, p.z);
  });
  return { pts: out, minX, maxX, minZ, maxZ };
}

/** Distance to a sampled polyline; far points return a cheap lower bound. */
function polyDist(x: number, z: number, smp: Samples): number {
  const bx = Math.max(smp.minX - x, 0, x - smp.maxX);
  const bz = Math.max(smp.minZ - z, 0, z - smp.maxZ);
  const bound = Math.hypot(bx, bz);
  if (bound > 25) return bound;
  const s = smp.pts;
  let best = Infinity;
  for (let i = 0; i < s.length - 2; i += 2) {
    const d = segDist(x, z, s[i], s[i + 1], s[i + 2], s[i + 3]);
    if (d < best) best = d;
  }
  return best;
}

function rawPolyDist(x: number, z: number, pts: [number, number][]): number {
  let best = Infinity;
  for (let i = 0; i < pts.length - 1; i++) {
    const d = segDist(x, z, pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1]);
    if (d < best) best = d;
  }
  return best;
}

const BEGINNER_SAMPLES = samples(PISTE_BEGINNER.points, 80);
const BLUE_SAMPLES = samples(PISTE_BLUE.points, 90);
const CAT_SAMPLES = samples(CAT_TRACK, 50);
const ROAD_SAMPLES = samples(ROAD, 120);

export function distanceToPiste(x: number, z: number, id: PisteLayout['id'] = 'beginner'): number {
  return polyDist(x, z, id === 'beginner' ? BEGINNER_SAMPLES : BLUE_SAMPLES);
}

export function distanceToAnyPiste(x: number, z: number): number {
  return Math.min(polyDist(x, z, BEGINNER_SAMPLES), polyDist(x, z, BLUE_SAMPLES));
}

export function distanceToLift(x: number, z: number, lift: LiftLayout = TBAR): number {
  return segDist(x, z, lift.bottom.x, lift.bottom.y, lift.top.x, lift.top.y);
}

export function distanceToCatTrack(x: number, z: number): number {
  return polyDist(x, z, CAT_SAMPLES);
}

export function distanceToRoad(x: number, z: number): number {
  let d = polyDist(x, z, ROAD_SAMPLES);
  for (const spur of ROAD_SPURS) d = Math.min(d, rawPolyDist(x, z, spur));
  return d;
}

export function distanceToPath(x: number, z: number): number {
  let d = Infinity;
  for (const p of PATHS) d = Math.min(d, rawPolyDist(x, z, p));
  return d;
}

// ----------------------------------------------------------------- terrain

interface Peak {
  x: number;
  z: number;
  h: number;
  r: number;
}

/** Named summits: Gletscherhorn (left), Arvenhorn (centre), Schwarzgrat (right). */
export const PEAKS: Peak[] = [
  { x: -96, z: -98, h: 100, r: 100 }, // Gletscherhorn
  { x: -6, z: -104, h: 86, r: 88 }, // Arvenhorn
  { x: 88, z: -96, h: 80, r: 84 }, // Schwarzgrat
  { x: 160, z: -40, h: 60, r: 70 },
  { x: -168, z: -30, h: 66, r: 72 },
  { x: 40, z: -165, h: 112, r: 90 },
  { x: -50, z: -170, h: 122, r: 95 },
];

/** Ridges between peaks: [peakA, peakB, saddle depth]. */
const RIDGES: [number, number, number][] = [
  [0, 1, 34],
  [1, 2, 30],
  [2, 3, 24],
  [0, 4, 30],
  [1, 6, 20],
  [2, 5, 22],
];

/** Building pads: terrain is flattened to the pad height inside the radius. */
const PADS: { x: number; z: number; r: number; h: number }[] = [
  { x: -3, z: 27, r: 12, h: 0.2 },
  { x: 40, z: 44, r: 24, h: 0.3 },
  { x: 24, z: 13, r: 7, h: 0.6 },
  { x: -30, z: 6, r: 6, h: 2.2 },
  { x: -50, z: 50, r: 34, h: 0.5 },
];

/** Polynomial smooth maximum: equals max(a, b) unless both are within k. */
function smax(a: number, b: number, k: number): number {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.max(a, b) + h * h * k * 0.25;
}

/**
 * Summit with three arêtes: the footprint radius is stretched along three
 * directions (rotated per peak), which carves faces and ridges instead of
 * a round cone. The profile is concave, like eroded alpine pyramids.
 */
function peakShape(x: number, z: number, p: Peak): number {
  const dx = x - p.x;
  const dz = z - p.z;
  const dist = Math.hypot(dx, dz);
  if (dist >= p.r * 1.12) return 0;
  const phase = (p.x * 0.37 + p.z * 0.11) % (Math.PI * 2);
  const ang = Math.atan2(dz, dx) + phase;
  const arete = Math.pow(Math.abs(Math.cos(1.5 * ang)), 4);
  const d0 = dist / (p.r * (0.86 + 0.24 * arete));
  if (d0 >= 1) return 0;
  // massive summit: a concave foot blended with a rounded shoulder profile,
  // and a softened distance near the centre so the top is a rounded dome –
  // no needle tip (iPhone finding: peaks looked too pointy and artificial)
  const k = 0.22;
  const d = (Math.sqrt(d0 * d0 + k * k) - k) / (Math.sqrt(1 + k * k) - k);
  const t = 1 - d;
  const foot = Math.pow(t, 1.45);
  const shoulder = 1 - d * d;
  return p.h * (0.55 * foot + 0.45 * shoulder * shoulder);
}

function ridgeShape(x: number, z: number, a: Peak, b: Peak, saddle: number): number {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const len2 = dx * dx + dz * dz;
  const t = Math.min(1, Math.max(0, ((x - a.x) * dx + (z - a.z) * dz) / len2));
  const px = a.x + dx * t;
  const pz = a.z + dz * t;
  const crest = a.h + (b.h - a.h) * t - saddle * Math.sin(Math.PI * t);
  const w = 26 + 10 * Math.sin(Math.PI * t);
  const d = Math.hypot(x - px, z - pz) / w;
  if (d >= 1) return 0;
  return crest * Math.pow(1 - d, 1.8) * 0.82;
}

/**
 * Natural height of the landscape (no corridors). Valid everywhere, also for
 * the far horizon ring.
 */
export function naturalHeight(x: number, z: number): number {
  // gentle domain warp so nothing is perfectly round
  const wx = x + fbm(x * 0.012, z * 0.012, 2, 31) * 14;
  const wz = z + fbm(x * 0.012 + 7.3, z * 0.012, 2, 37) * 14;

  // valley floor and the main mountain flank behind it
  const back = smoothstep(16, -64, wz);
  let y = 47 * Math.pow(back, 1.15);
  // opposite valley side (behind the default camera)
  y += 26 * smoothstep(84, 150, wz);
  // valley slowly closes at the far left/right
  y += 22 * smoothstep(120, 180, Math.abs(wx)) * (1 - back);

  let massif = 0;
  for (const p of PEAKS) massif = smax(massif, peakShape(wx, wz, p), 6);
  for (const [a, b, s] of RIDGES) massif = smax(massif, ridgeShape(wx, wz, PEAKS[a], PEAKS[b], s), 6);
  y = smax(y, massif, 10);

  // distant ranges in all directions
  const r = Math.hypot(x, z);
  if (r > 200) {
    const far = smoothstep(200, 420, r);
    const n = ridged(x * 0.006, z * 0.006, 4, 5);
    y += far * (40 + 150 * n * n);
  }

  // rugged detail grows with altitude: ridged noise forms crests and gullies
  const alt = smoothstep(18, 70, y);
  // stronger warp up high: summits lean and crests wander instead of straight pyramid edges
  const hx = wx + fbm(wx * 0.03, wz * 0.03, 2, 41) * 16 * alt;
  const hz = wz + fbm(wx * 0.03 + 3.1, wz * 0.03, 2, 43) * 16 * alt;
  y += ridged(hx * 0.032, hz * 0.032, 4, 13) * 15 * alt;
  y -= ridged(hx * 0.07 + 5.0, hz * 0.07, 2, 29) * 6 * alt * alt;
  y += fbm(wx * 0.06, wz * 0.06, 3, 17) * (1.2 + 4 * alt);
  return y;
}

/** How much a point is protected from noise (pistes, lifts, pads). 0 … 1 */
function corridorMask(x: number, z: number): number {
  const piste = Math.min(distanceToPiste(x, z, 'beginner') - PISTE_BEGINNER.width / 2, distanceToPiste(x, z, 'blue') - PISTE_BLUE.width / 2);
  const lift = Math.min(distanceToLift(x, z, TBAR) - 1.5, distanceToLift(x, z, CHAIRLIFT) - 2.5, distanceToCatTrack(x, z) - 2);
  const c = Math.min(piste, lift);
  return smoothstep(0, 10, c);
}

/** Smooth "groomed" flank used inside corridors (no small-scale noise). */
function smoothFlank(x: number, z: number): number {
  const wx = x + fbm(x * 0.012, z * 0.012, 2, 31) * 14;
  const wz = z + fbm(x * 0.012 + 7.3, z * 0.012, 2, 37) * 14;
  const back = smoothstep(16, -64, wz);
  let y = 47 * Math.pow(back, 1.15);
  let massif = 0;
  for (const p of PEAKS) massif = smax(massif, peakShape(wx, wz, p), 6);
  for (const [a, b, s] of RIDGES) massif = smax(massif, ridgeShape(wx, wz, PEAKS[a], PEAKS[b], s), 6);
  y = smax(y, massif, 10);
  const alt = smoothstep(18, 70, y);
  return y + fbm(wx * 0.03, wz * 0.03, 2, 19) * (0.8 + 2 * alt);
}

/** Terrain height at world position (playable area incl. corridors/pads). */
export function terrainHeight(x: number, z: number): number {
  const natural = naturalHeight(x, z);
  const mask = corridorMask(x, z);
  let y = mask >= 1 ? natural : natural * mask + smoothFlank(x, z) * (1 - mask);
  for (const p of PADS) {
    const d = Math.hypot(x - p.x, z - p.z);
    if (d < p.r * 1.8) {
      const k = 1 - smoothstep(p.r * 0.75, p.r * 1.8, d);
      y = y + (p.h - y) * k * (y > p.h + 6 ? 0.5 : 1);
    }
  }
  // flatten roads
  const road = distanceToRoad(x, z);
  if (road < 8) {
    const k = 1 - smoothstep(3, 8, road);
    y = y * (1 - k * 0.6);
  }
  return y;
}

/** Back-compat helper for older code paths. */
export function pisteCenterCurve(): THREE.CatmullRomCurve3 {
  return pisteCurve(PISTE_BEGINNER);
}
