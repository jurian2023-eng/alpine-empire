import * as THREE from 'three';
import type { HeightField } from './heightfield';
import type { BuildSite, SiteId } from './layout';
import { mat, PALETTE } from './materials';
import { mergeStatic } from './merge';
import { mulberry32 } from './noise';
import { box, cylinder, glassMaterial, lampMaterial, signBoard, signTexture, snowyRoof, windowMaterial, windowPane } from './parts';

/**
 * Phase 04 buildings on their build sites. Every facility has its own
 * procedural model that grows with its level; a site shows one of three
 * states: free/locked plot → construction site with progress → finished
 * building with lights and guests. Purely visual – the economy lives in
 * src/game.
 */

// --------------------------------------------------------------- crowds

const JACKETS = ['#d93a32', '#2f6fd6', '#f2b234', '#2aa38a', '#8a4fd1', '#ef6f2e', '#1d2f4f', '#e8e8ea', '#d6427d', '#4cb3e6'];

let personGeometry: THREE.BufferGeometry | null = null;
function person(): THREE.BufferGeometry {
  if (!personGeometry) {
    const parts = [new THREE.BoxGeometry(0.44, 0.62, 0.3).translate(0, 0.98, 0), new THREE.BoxGeometry(0.36, 0.68, 0.26).translate(0, 0.34, 0), new THREE.BoxGeometry(0.3, 0.3, 0.3).translate(0, 1.45, 0)];
    const positions: number[] = [];
    const normals: number[] = [];
    for (const g of parts) {
      const ng = g.toNonIndexed();
      positions.push(...(ng.getAttribute('position').array as Float32Array));
      normals.push(...(ng.getAttribute('normal').array as Float32Array));
    }
    personGeometry = new THREE.BufferGeometry();
    personGeometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    personGeometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  }
  return personGeometry;
}

/**
 * Guests at a building (terrace, entrance, practice area). The visible share
 * follows the utilisation the simulation reports for the facility.
 */
export class Crowd {
  readonly mesh: THREE.InstancedMesh;
  private spots: number;
  private shown = -1;

  constructor(spots: THREE.Vector3[], seed: number) {
    this.spots = spots.length;
    const material = new THREE.MeshStandardMaterial({ flatShading: true, roughness: 0.75 });
    material.userData.owned = true;
    this.mesh = new THREE.InstancedMesh(person().clone(), material, Math.max(1, spots.length));
    const rand = mulberry32(seed);
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const s = new THREE.Vector3(1.05, 1.05, 1.05);
    const c = new THREE.Color();
    // shuffle so partial crowds are spread over the whole area
    const order = spots.map((p) => ({ p, k: rand() })).sort((a, b) => a.k - b.k);
    order.forEach(({ p }, i) => {
      q.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, rand() * Math.PI * 2);
      m.compose(p, q, s);
      this.mesh.setMatrixAt(i, m);
      this.mesh.setColorAt(i, c.set(JACKETS[Math.floor(rand() * JACKETS.length)]));
    });
    this.mesh.castShadow = true;
    this.mesh.count = 0;
  }

  /** 0 … 1 utilisation → share of visible guests (at least one when open). */
  setActivity(share: number): void {
    const n = share <= 0 || this.spots === 0 ? 0 : Math.max(1, Math.min(this.spots, Math.round(this.spots * Math.min(1, share))));
    if (n === this.shown) return;
    this.shown = n;
    this.mesh.count = n;
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}

/** Grid of standing spots inside a rectangle (local coordinates). */
function spotsIn(x0: number, z0: number, x1: number, z1: number, step: number, y = 0): THREE.Vector3[] {
  const out: THREE.Vector3[] = [];
  for (let x = x0; x <= x1 + 1e-6; x += step) for (let z = z0; z <= z1 + 1e-6; z += step) out.push(new THREE.Vector3(x, y, z));
  return out;
}

// --------------------------------------------------------------- pieces

function table(g: THREE.Group, x: number, z: number, y = 0, umbrella: string | null = null): void {
  g.add(box(1.0, 0.08, 1.0, PALETTE.woodDark, x, y + 0.75, z));
  g.add(box(0.12, 0.75, 0.12, PALETTE.woodDark, x, y + 0.37, z));
  g.add(box(1.4, 0.08, 0.3, PALETTE.woodLight, x, y + 0.45, z + 0.8));
  g.add(box(1.4, 0.08, 0.3, PALETTE.woodLight, x, y + 0.45, z - 0.8));
  if (umbrella) {
    const pole = cylinder(0.05, 0.05, 2.2, PALETTE.steelDark, 5);
    pole.position.set(x, y + 1.1, z);
    g.add(pole);
    const top = new THREE.Mesh(new THREE.ConeGeometry(1.3, 0.6, 8), mat(umbrella));
    top.position.set(x, y + 2.25, z);
    top.castShadow = true;
    g.add(top);
  }
}

function deck(g: THREE.Group, w: number, d: number, x: number, z: number, y = 0, rail = true): void {
  g.add(box(w, 0.3, d, PALETTE.woodLight, x, y + 0.15, z));
  if (!rail) return;
  g.add(box(w, 0.08, 0.08, PALETTE.woodDark, x, y + 1.15, z + d / 2 - 0.05));
  for (let i = 0; i <= Math.round(w / 1.2); i++) g.add(box(0.1, 0.9, 0.1, PALETTE.woodDark, x - w / 2 + (i * w) / Math.round(w / 1.2), y + 0.7, z + d / 2 - 0.05));
  for (const sx of [-1, 1]) g.add(box(0.08, 0.08, d, PALETTE.woodDark, x + (sx * w) / 2, y + 1.15, z));
}

function windowRow(g: THREE.Group, w: number, y: number, z: number, count: number, size: [number, number], x = 0, lit = 0.85): void {
  const rand = mulberry32(Math.round(w * 13 + y * 7 + z));
  for (let i = 0; i < count; i++) {
    const wx = x - w / 2 + (w / count) * (i + 0.5);
    const p = windowPane(size[0], size[1], rand() < lit);
    p.position.set(wx, y, z);
    g.add(p);
  }
}

function sideWindows(g: THREE.Group, w: number, d: number, y: number, count: number): void {
  for (const sx of [-1, 1]) {
    for (let i = 0; i < count; i++) {
      const p = windowPane(0.8, 0.9);
      p.rotation.y = Math.PI / 2;
      p.position.set((sx * w) / 2 + sx * 0.03, y, -d / 2 + (d / count) * (i + 0.5));
      g.add(p);
    }
  }
}

function chimney(g: THREE.Group, x: number, y: number, z: number): void {
  g.add(box(0.6, 1.8, 0.6, PALETTE.stoneDark, x, y + 0.9, z));
  g.add(box(0.75, 0.2, 0.75, PALETTE.snow, x, y + 1.85, z));
}

function lampPost(g: THREE.Group, x: number, z: number, h = 3.6): void {
  g.add(box(0.12, h, 0.12, PALETTE.steelDark, x, h / 2, z));
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.24, 0.34), lampMaterial());
  head.position.set(x, h, z);
  g.add(head);
}

/** Timber chalet body with stone base: floors × floor height, windows on all sides. */
function chaletBody(g: THREE.Group, w: number, d: number, floors: number, opts: { plasterGround?: boolean; balcony?: boolean; x?: number; z?: number } = {}): number {
  const x = opts.x ?? 0;
  const z = opts.z ?? 0;
  const base = 1.0;
  const fh = 2.6;
  g.add(box(w + 0.3, base, d + 0.3, PALETTE.stone, x, base / 2, z));
  for (let f = 0; f < floors; f++) {
    const y = base + f * fh + fh / 2;
    const plaster = f === 0 && opts.plasterGround;
    g.add(box(w, fh, d, plaster ? PALETTE.plaster : f % 2 ? PALETTE.woodDark : PALETTE.wood, x, y, z));
    windowRow(g, w, y + 0.1, z + d / 2 + 0.03, Math.max(2, Math.round(w / 2.1)), [0.9, 1.0], x);
    const back = new THREE.Group();
    windowRow(back, w, y + 0.1, -d / 2 - 0.03, Math.max(2, Math.round(w / 3)), [0.8, 0.9], x, 0.5);
    g.add(back);
    for (let i = 0; i < 2; i++) {
      for (const sx of [-1, 1]) {
        const p = windowPane(0.8, 0.9, i === 0);
        p.rotation.y = Math.PI / 2;
        p.position.set(x + (sx * w) / 2 + sx * 0.03, y + 0.1, z - d / 4 + (i * d) / 2);
        g.add(p);
      }
    }
    if (opts.balcony && f > 0) {
      g.add(box(w * 0.92, 0.14, 1.0, PALETTE.woodDark, x, base + f * fh + 0.05, z + d / 2 + 0.5));
      g.add(box(w * 0.92, 0.7, 0.08, PALETTE.woodLight, x, base + f * fh + 0.45, z + d / 2 + 0.98));
    }
  }
  return base + floors * fh;
}

function door(g: THREE.Group, x: number, z: number, w = 1.2, h = 2.1, color: string = PALETTE.woodDark): void {
  g.add(box(w, h, 0.1, color, x, h / 2 + 0.6, z));
}

// --------------------------------------------------------------- models

interface Model {
  statics: THREE.Group;
  crowd: THREE.Vector3[];
  signs: { text: string; w: number; h: number; pos: [number, number, number]; opts?: Parameters<typeof signTexture>[1] }[];
}

function restaurant(level: number): Model {
  const g = new THREE.Group();
  const w = 9 + (level >= 3 ? 1 : 0);
  const top = chaletBody(g, w, 4.6, level >= 5 ? 2 : 1, { plasterGround: true, z: -1.1 });
  const roof = snowyRoof(w + 1.4, 6.2, 2.0);
  roof.position.set(0, top, -1.1);
  g.add(roof);
  chimney(g, w * 0.28, top + 0.4, -1.8);
  // large lit dining windows on the terrace side
  const glow = new THREE.Mesh(new THREE.BoxGeometry(w * 0.7, 1.4, 0.1), glassMaterial());
  glow.position.set(0, 2.1, 1.22);
  g.add(glow);
  deck(g, w + 1, 3.2, 0, 2.9);
  const tables = Math.min(8, 2 + level);
  const colors = [PALETTE.red, PALETTE.snow];
  for (let i = 0; i < tables; i++) table(g, -w / 2 + 1.4 + (i % 4) * ((w - 2) / 3), 2.6 + Math.floor(i / 4) * 0.2, 0.3, i < 4 ? colors[i % 2] : null);
  if (level >= 3) {
    // winter garden wing
    g.add(box(3.2, 2.6, 4.0, PALETTE.steel, w / 2 + 1.7, 1.3, -0.8, { metalness: 0.3 }));
    const wg = new THREE.Mesh(new THREE.BoxGeometry(3.0, 2.0, 3.8), glassMaterial());
    wg.position.set(w / 2 + 1.7, 1.5, -0.8);
    g.add(wg);
    g.add(box(3.4, 0.2, 4.2, PALETTE.snow, w / 2 + 1.7, 2.7, -0.8));
  }
  lampPost(g, -w / 2 - 0.8, 3.6);
  return {
    statics: g,
    crowd: spotsIn(-w / 2 + 0.8, 1.8, w / 2 - 0.8, 4.0, 1.1, 0.3),
    signs: [{ text: 'RESTAURANT', w: 4.2, h: 0.7, pos: [0, top + 0.5, 1.3] }],
  };
}

function mountainHut(level: number): Model {
  const g = new THREE.Group();
  const w = 7 + Math.min(2, level - 1) * 0.6;
  g.add(box(w + 0.4, 2.4, 5.4, PALETTE.stone, 0, 1.2, -1));
  windowRow(g, w, 1.5, 1.73, 3, [0.8, 0.8]);
  g.add(box(w, 2.4, 5.0, PALETTE.woodDark, 0, 3.6, -1));
  windowRow(g, w, 3.7, 1.53, 3, [0.8, 0.9]);
  sideWindows(g, w, 5, 3.7, 2);
  const roof = snowyRoof(w + 1.6, 6.8, 2.8);
  roof.position.set(0, 4.8, -1);
  g.add(roof);
  chimney(g, -w * 0.25, 5.4, -1.6);
  deck(g, w + 2, 3.0, 0, 3.0, 0, true);
  for (let i = 0; i < Math.min(6, 1 + level); i++) table(g, -w / 2 + 0.6 + (i % 3) * (w / 2.6), 2.8 + Math.floor(i / 3) * 0.5, 0.3, i % 2 ? PALETTE.red : null);
  // ski racks
  for (let i = 0; i < 6; i++) g.add(box(0.08, 1.6, 0.1, JACKETS[i % JACKETS.length], w / 2 + 1.2, 0.8, -2.5 + i * 0.4));
  g.add(box(0.12, 0.1, 2.6, PALETTE.woodDark, w / 2 + 1.2, 1.3, -1.5));
  if (level >= 3) {
    g.add(box(3, 2.2, 3.2, PALETTE.wood, -w / 2 - 1.6, 1.1, -1.6));
    const r = snowyRoof(3.4, 3.8, 1.1);
    r.position.set(-w / 2 - 1.6, 2.2, -1.6);
    g.add(r);
  }
  return {
    statics: g,
    crowd: [...spotsIn(-w / 2, 2.0, w / 2, 4.0, 1.0, 0.3), ...spotsIn(w / 2 + 2, -2.8, w / 2 + 3, 1, 1.3)],
    signs: [{ text: 'BERGHÜTTE', w: 3.4, h: 0.65, pos: [0, 5.3, 1.55] }],
  };
}

function panorama(level: number): Model {
  const g = new THREE.Group();
  const w = 11;
  const d = 6.5;
  g.add(box(w, 1.6, d, PALETTE.stoneDark, 0, 0.8, -1));
  const glass = new THREE.Mesh(new THREE.BoxGeometry(w - 0.4, 2.8, d - 0.4), glassMaterial());
  glass.position.set(0, 3.0, -1);
  g.add(glass);
  for (let i = 0; i <= 6; i++) g.add(box(0.2, 2.9, 0.2, PALETTE.steelDark, -w / 2 + 0.2 + (i * (w - 0.4)) / 6, 3.0, -1 + d / 2 - 0.15));
  g.add(box(w + 1.2, 0.4, d + 1.2, PALETTE.steel, 0, 4.6, -1, { metalness: 0.3 }));
  g.add(box(w + 1.0, 0.25, d + 1.0, PALETTE.snow, 0, 4.9, -1));
  g.add(box(w + 1.3, 0.12, d + 1.3, PALETTE.gold, 0, 4.42, -1));
  let top = 5.0;
  if (level >= 3) {
    const upper = new THREE.Mesh(new THREE.BoxGeometry(w * 0.6, 2.2, d * 0.7), glassMaterial());
    upper.position.set(-w * 0.15, 6.1, -1.4);
    g.add(upper);
    g.add(box(w * 0.62 + 0.8, 0.35, d * 0.7 + 0.8, PALETTE.steel, -w * 0.15, 7.3, -1.4, { metalness: 0.3 }));
    g.add(box(w * 0.62 + 0.6, 0.2, d * 0.7 + 0.6, PALETTE.snow, -w * 0.15, 7.55, -1.4));
    top = 7.6;
  }
  // viewing terrace with railing and telescope
  deck(g, w + 1.5, 3.4, 0, 3.6, 0.2);
  for (let i = 0; i < Math.min(8, 2 + level); i++) table(g, -w / 2 + 1.2 + (i % 4) * ((w - 2.4) / 3), 3.2 + Math.floor(i / 4) * 0.4, 0.5, i < 4 ? PALETTE.navy : null);
  g.add(cylinder(0.08, 0.1, 1.2, PALETTE.steelDark, 6).translateX(w / 2 + 0.2).translateY(0.95).translateZ(4.6));
  g.add(box(0.2, 0.2, 0.6, PALETTE.gold, w / 2 + 0.2, 1.6, 4.6));
  // flag mast
  g.add(cylinder(0.06, 0.08, 6, PALETTE.steel, 6).translateX(-w / 2 - 0.8).translateY(3).translateZ(4.6));
  g.add(box(1.2, 0.8, 0.04, PALETTE.red, -w / 2 - 0.2, 5.6, 4.6));
  g.add(box(0.5, 0.14, 0.05, PALETTE.snow, -w / 2 - 0.2, 5.6, 4.63));
  g.add(box(0.14, 0.5, 0.05, PALETTE.snow, -w / 2 - 0.2, 5.6, 4.64));
  return {
    statics: g,
    crowd: spotsIn(-w / 2 + 0.8, 2.6, w / 2 - 0.8, 4.8, 1.1, 0.5),
    signs: [{ text: 'PANORAMA-RESTAURANT', w: 6.4, h: 0.75, pos: [0, top + 0.6, -1 + d / 2 + 0.7] }],
  };
}

function guesthouse(level: number): Model {
  const g = new THREE.Group();
  const floors = 1 + Math.min(3, level);
  const top = chaletBody(g, 8.5, 6, floors, { plasterGround: true, balcony: true, z: -0.5 });
  const roof = snowyRoof(10, 8, 2.4);
  roof.position.set(0, top, -0.5);
  g.add(roof);
  chimney(g, 2.2, top + 0.5, -1.4);
  door(g, -2.6, 2.56);
  g.add(box(2.2, 0.12, 1.4, PALETTE.woodDark, -2.6, 2.95, 3.1));
  lampPost(g, 4.6, 3.2);
  return {
    statics: g,
    crowd: spotsIn(-4, 3.2, 2, 3.4, 1.2),
    signs: [{ text: 'GÄSTEHAUS ARVENBLICK', w: 4.8, h: 0.6, pos: [0, 1.75, 2.62] }],
  };
}

function hotel(level: number): Model {
  const g = new THREE.Group();
  const floors = 2 + Math.min(3, level);
  const w = 13;
  const d = 7;
  g.add(box(w + 0.4, 1.0, d + 0.4, PALETTE.stone, 0, 0.5, -1.5));
  const fh = 2.7;
  for (let f = 0; f < floors; f++) {
    const y = 1.0 + f * fh + fh / 2;
    g.add(box(w, fh, d, f < 2 ? PALETTE.plaster : PALETTE.wood, 0, y, -1.5));
    windowRow(g, w, y + 0.1, -1.5 + d / 2 + 0.03, 7, [1.0, 1.1]);
    if (f > 0) {
      g.add(box(w * 0.94, 0.14, 1.1, PALETTE.woodDark, 0, 1.0 + f * fh + 0.05, -1.5 + d / 2 + 0.55));
      g.add(box(w * 0.94, 0.7, 0.08, PALETTE.woodLight, 0, 1.0 + f * fh + 0.45, -1.5 + d / 2 + 1.08));
    }
    for (const sx of [-1, 1]) {
      for (let i = 0; i < 3; i++) {
        const p = windowPane(0.9, 1.0, (i + f) % 3 !== 0);
        p.rotation.y = Math.PI / 2;
        p.position.set((sx * w) / 2 + sx * 0.03, y + 0.1, -1.5 - d / 3 + (i * d) / 3);
        g.add(p);
      }
    }
  }
  const top = 1.0 + floors * fh;
  const roof = snowyRoof(w + 1.8, d + 2, 3.0);
  roof.position.set(0, top, -1.5);
  g.add(roof);
  chimney(g, -3.5, top + 0.6, -2.5);
  chimney(g, 3.5, top + 0.6, -2.5);
  // entrance canopy
  g.add(box(4.4, 0.25, 2.4, PALETTE.navy, 0, 3.3, 3.2));
  g.add(box(4.5, 0.08, 2.5, PALETTE.gold, 0, 3.15, 3.2));
  for (const x of [-2, 2]) g.add(box(0.18, 3.2, 0.18, PALETTE.steelDark, x, 1.6, 4.2));
  const glow = new THREE.Mesh(new THREE.BoxGeometry(2.6, 2.0, 0.1), windowMaterial());
  glow.position.set(0, 2.0, 2.04);
  g.add(glow);
  // flags
  for (let i = 0; i < 3; i++) {
    g.add(cylinder(0.05, 0.07, 6, PALETTE.steel, 6).translateX(-5.6 + i * 1.3).translateY(3).translateZ(4.8));
    g.add(box(1.0, 0.7, 0.04, [PALETTE.red, PALETTE.navy, PALETTE.gold][i], -5.1 + i * 1.3, 5.6, 4.8));
  }
  if (level >= 4) {
    // wellness wing with lit pool hall
    g.add(box(4.5, 3.2, 6, PALETTE.plaster, w / 2 + 2.4, 1.6, -2));
    const pool = new THREE.Mesh(new THREE.BoxGeometry(4.3, 2.2, 0.1), windowMaterial());
    pool.position.set(w / 2 + 2.4, 1.8, 1.04);
    g.add(pool);
    g.add(box(5, 0.3, 6.5, PALETTE.snow, w / 2 + 2.4, 3.35, -2));
  }
  lampPost(g, 3.4, 5.0);
  lampPost(g, -3.4, 5.0);
  return {
    statics: g,
    crowd: spotsIn(-3, 4.4, 4, 5.4, 1.0),
    signs: [{ text: 'HOTEL EDELWEISS', w: 5.6, h: 0.9, pos: [0, top - 0.75, -1.5 + d / 2 + 1.15] }],
  };
}

function rental(level: number): Model {
  const g = new THREE.Group();
  const w = 6.5 + (level >= 4 ? 1.5 : 0);
  g.add(box(w, 3.0, 4.4, PALETTE.wood, 0, 1.5, -0.8));
  const front = new THREE.Mesh(new THREE.BoxGeometry(w * 0.75, 1.8, 0.1), glassMaterial());
  front.position.set(-0.4, 1.4, 1.45);
  g.add(front);
  door(g, w / 2 - 0.9, 1.46, 1.1, 2.0, PALETTE.navy);
  const roof = snowyRoof(w + 1, 5.6, 1.4);
  roof.position.set(0, 3.0, -0.8);
  g.add(roof);
  // ski racks with colourful skis
  const racks = Math.min(5, 1 + level);
  for (let r = 0; r < racks; r++) {
    const rx = -w / 2 + 0.6 + r * 1.4;
    g.add(box(1.2, 0.1, 0.1, PALETTE.steelDark, rx, 1.2, 2.6));
    for (let k = 0; k < 4; k++) g.add(box(0.09, 1.7, 0.05, JACKETS[(r * 4 + k) % JACKETS.length], rx - 0.45 + k * 0.3, 0.85, 2.5));
  }
  return {
    statics: g,
    crowd: spotsIn(-w / 2 + 0.6, 3.4, w / 2 - 0.6, 3.6, 1.1),
    signs: [{ text: 'SKIVERLEIH', w: 3.6, h: 0.65, pos: [0, 3.55, 1.6] }],
  };
}

function skiSchool(level: number): Model {
  const g = new THREE.Group();
  g.add(box(5, 2.6, 3.6, PALETTE.wood, -1.2, 1.3, -1.2));
  windowRow(g, 5, 1.5, 0.63, 2, [0.9, 0.9], -1.2);
  door(g, 0.5, 0.63, 1.0, 2.0, PALETTE.red);
  const roof = snowyRoof(5.8, 4.6, 1.3);
  roof.position.set(-1.2, 2.6, -1.2);
  g.add(roof);
  // practice garden: cones, slalom poles and a small magic carpet
  g.add(box(1.0, 0.12, 6, '#3a4a5c', 3.4, 0.06, 0));
  for (let i = 0; i < 4 + level; i++) {
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.5, 6), mat(PALETTE.orange));
    cone.position.set(-3 + (i % 4) * 1.6, 0.25, 1.6 + Math.floor(i / 4) * 1.2);
    g.add(cone);
  }
  for (let i = 0; i < 3; i++) g.add(box(0.06, 1.4, 0.06, i % 2 ? PALETTE.red : PALETTE.navy, -2.6 + i * 2, 0.7, 2.9));
  return {
    statics: g,
    crowd: spotsIn(-3.4, 1.2, 2.2, 3.0, 0.9),
    signs: [{ text: 'SKISCHULE', w: 3.0, h: 0.6, pos: [-1.2, 3.1, 0.7] }],
  };
}

function souvenir(level: number): Model {
  const g = new THREE.Group();
  const w = 5 + (level >= 3 ? 1.2 : 0);
  g.add(box(w, 2.6, 3.6, PALETTE.plaster, 0, 1.3, -0.5));
  const shop = new THREE.Mesh(new THREE.BoxGeometry(w * 0.6, 1.3, 0.1), windowMaterial());
  shop.position.set(-0.5, 1.3, 1.32);
  g.add(shop);
  door(g, w / 2 - 0.8, 1.33, 0.9, 1.9, PALETTE.green);
  g.add(box(w + 0.2, 0.4, 1.0, PALETTE.red, 0, 2.5, 1.7));
  g.add(box(w + 0.2, 0.06, 1.0, PALETTE.snow, 0, 2.73, 1.7));
  const roof = snowyRoof(w + 0.8, 4.6, 1.4);
  roof.position.set(0, 2.6, -0.5);
  g.add(roof);
  return {
    statics: g,
    crowd: spotsIn(-w / 2 + 0.5, 2.6, w / 2 - 0.5, 2.6, 1.0),
    signs: [{ text: 'SOUVENIRS', w: 2.6, h: 0.5, pos: [0, 3.2, 1.25] }],
  };
}

function workshop(level: number): Model {
  const g = new THREE.Group();
  const w = 8.5;
  g.add(box(w, 4.2, 6, PALETTE.steel, 0, 2.1, -0.6, { metalness: 0.25, roughness: 0.6 }));
  for (let i = 0; i < 7; i++) g.add(box(0.08, 4.2, 0.08, PALETTE.steelDark, -w / 2 + 0.3 + i * ((w - 0.6) / 6), 2.1, 2.44));
  g.add(box(3.6, 3.2, 0.12, '#3c4652', -1.6, 1.6, 2.45));
  for (let i = 0; i < 7; i++) g.add(box(3.6, 0.05, 0.14, PALETTE.steelDark, -1.6, 0.3 + i * 0.45, 2.48));
  const wins = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.8, 0.1), windowMaterial());
  wins.position.set(2.4, 2.9, 2.46);
  g.add(wins);
  g.add(box(w + 0.6, 0.3, 6.6, PALETTE.snow, 0, 4.35, -0.6));
  // workbench, tyres, oil drums
  g.add(box(2, 0.9, 0.8, PALETTE.woodDark, 2.6, 0.45, 3.4));
  for (let i = 0; i < Math.min(4, 1 + level); i++) g.add(cylinder(0.32, 0.32, 0.9, i % 2 ? PALETTE.red : PALETTE.navy, 8).translateX(-w / 2 - 0.6).translateY(0.45).translateZ(-2 + i * 0.8));
  lampPost(g, w / 2 + 0.6, 2.8, 4.2);
  return {
    statics: g,
    crowd: spotsIn(1.6, 3.2, 3.6, 4.0, 1.0),
    signs: [{ text: 'WERKSTATT', w: 3.4, h: 0.6, pos: [0, 4.0, 2.52] }],
  };
}

function vehicleHall(level: number): Model {
  const g = new THREE.Group();
  const doors = 1 + Math.min(3, level);
  const w = 12.5;
  g.add(box(w, 5.4, 7.6, '#6f7c8b', 0, 2.7, -0.4, { metalness: 0.15, roughness: 0.7 }));
  const dw = (w - 1) / doors;
  for (let i = 0; i < doors; i++) {
    const x = -w / 2 + 0.5 + dw * (i + 0.5);
    g.add(box(dw - 0.6, 4.0, 0.12, i % 2 ? '#c9a24f' : PALETTE.gold, x, 2.0, 3.42));
    for (let k = 0; k < 8; k++) g.add(box(dw - 0.6, 0.04, 0.16, PALETTE.steelDark, x, 0.3 + k * 0.48, 3.45));
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.16, 0.3), lampMaterial());
    head.position.set(x, 4.5, 3.55);
    g.add(head);
  }
  g.add(box(w + 0.8, 0.35, 8.4, PALETTE.snow, 0, 5.55, -0.4));
  g.add(box(w + 0.8, 0.2, 8.4, PALETTE.steelDark, 0, 5.35, -0.4));
  const office = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.0, 4), windowMaterial());
  office.position.set(w / 2 + 0.03, 3.6, -0.4);
  g.add(office);
  return {
    statics: g,
    crowd: spotsIn(-w / 2 + 1, 4.4, w / 2 - 1, 4.4, 2.2),
    signs: [{ text: 'FAHRZEUGHALLE', w: 4.4, h: 0.7, pos: [0, 4.95, 3.5] }],
  };
}

function parkingGarage(level: number): Model {
  const g = new THREE.Group();
  const decks = 1 + Math.min(2, level);
  const w = 12;
  const d = 9.5;
  for (let k = 0; k <= decks; k++) {
    const y = k * 2.8;
    g.add(box(w, 0.35, d, '#9ba3ac', 0, y + 0.18, -0.4));
    if (k > 0) g.add(box(w, 0.8, 0.25, '#b9c0c8', 0, y + 0.6, -0.4 + d / 2));
  }
  g.add(box(w + 0.2, 0.25, d + 0.2, PALETTE.snow, 0, decks * 2.8 + 0.45, -0.4));
  for (const x of [-w / 2 + 0.3, 0, w / 2 - 0.3]) for (const z of [-0.4 - d / 2 + 0.3, -0.4 + d / 2 - 0.3]) g.add(box(0.4, decks * 2.8, 0.4, '#a7aeb6', x, (decks * 2.8) / 2, z));
  // ramp and stair tower
  const ramp = box(3, 0.3, 8, '#8a929b', w / 2 + 1.0, 1.4, -0.4);
  ramp.rotation.x = 0.33;
  g.add(ramp);
  g.add(box(2.2, decks * 2.8 + 1.4, 2.2, PALETTE.navy, -w / 2 - 1.0, (decks * 2.8 + 1.4) / 2, 2.4));
  // parked cars on the decks
  const colors = ['#c8352e', '#e8e8ea', '#1d2f4f', '#4c5a6b', '#2f6fd6', '#d6ae5b'];
  for (let k = 0; k <= decks; k++) {
    for (let i = 0; i < 4; i++) {
      if ((i + k) % 3 === 2) continue;
      g.add(box(1.7, 1.0, 3.6, colors[(i + k * 2) % colors.length], -w / 2 + 1.6 + i * 2.9, k * 2.8 + 0.85, -2.2));
    }
  }
  lampPost(g, w / 2 + 0.4, 4.8, 4);
  return {
    statics: g,
    crowd: spotsIn(-w / 2, 4.6, -w / 2 + 3, 4.6, 1.2),
    signs: [{ text: 'P  PARKHAUS', w: 3.8, h: 0.75, pos: [-w / 2 - 1.0, decks * 2.8 + 0.6, 3.52], opts: { bg: '#1e4fa3', fg: '#ffffff' } }],
  };
}


// ------------------------------------------------ Phase 06: summer & safety

const TRAIL_YELLOW = '#e9b824';
const EARTH = '#7b6247';

/** Hiking trailhead: yellow signpost, info board, benches; later a shelter. */
function hikingTrails(level: number): Model {
  const g = new THREE.Group();
  g.add(box(0.16, 2.6, 0.16, PALETTE.steelDark, -1.6, 1.3, 0.4));
  for (let i = 0; i < Math.min(4, 1 + level); i++) {
    const arm = box(1.4, 0.3, 0.06, TRAIL_YELLOW, -1.6 + (i % 2 ? -0.6 : 0.6), 2.3 - i * 0.38, 0.4);
    arm.rotation.y = (i % 2 ? -1 : 1) * 0.25;
    g.add(arm);
  }
  g.add(box(1.8, 1.2, 0.12, PALETTE.woodDark, 1.2, 1.5, -0.8));
  g.add(box(1.6, 1.0, 0.04, '#e6dcc4', 1.2, 1.5, -0.72));
  g.add(box(0.12, 1.0, 0.12, PALETTE.woodDark, 0.5, 0.5, -0.85));
  g.add(box(0.12, 1.0, 0.12, PALETTE.woodDark, 1.9, 0.5, -0.85));
  g.add(box(1.6, 0.1, 0.4, PALETTE.woodLight, 0.6, 0.45, 1.4));
  // stone cairn
  for (let i = 0; i < 4; i++) g.add(box(0.7 - i * 0.14, 0.26, 0.6 - i * 0.12, i % 2 ? PALETTE.stone : PALETTE.stoneDark, 2.3, 0.13 + i * 0.26, 1.2));
  if (level >= 3) {
    g.add(box(2.6, 0.12, 1.8, PALETTE.wood, -0.3, 2.4, -1.2));
    for (const x of [-1.5, 0.9]) g.add(box(0.14, 2.3, 0.14, PALETTE.woodDark, x, 1.15, -1.2));
  }
  return { statics: g, crowd: spotsIn(-2.2, 1.0, 2.2, 1.8, 1.1), signs: [{ text: 'WANDERWEGE', w: 2.4, h: 0.45, pos: [1.2, 2.35, -0.72] }] };
}

/** Bike park start: timber start ramp, berms and a pump track that grows. */
function bikeTrails(level: number): Model {
  const g = new THREE.Group();
  const ramp = box(1.6, 0.2, 4.0, PALETTE.woodLight, -2.0, 1.1, 0);
  ramp.rotation.x = -0.45;
  g.add(ramp);
  g.add(box(1.8, 0.2, 1.4, PALETTE.woodLight, -2.0, 2.0, -2.2));
  for (const x of [-2.8, -1.2]) for (const z of [-2.8, -1.6]) g.add(box(0.14, 2.0, 0.14, PALETTE.woodDark, x, 1.0, z));
  // start arch
  for (const x of [-2.9, -1.1]) g.add(box(0.16, 3.6, 0.16, PALETTE.steelDark, x, 2.1, -2.9));
  g.add(box(2.2, 0.5, 0.1, PALETTE.orange, -2.0, 3.8, -2.9));
  for (let i = 0; i < Math.min(5, 1 + level); i++) {
    const berm = box(1.6, 0.55, 1.0, EARTH, 0.4 + (i % 3) * 1.4, 0.27, -1.8 + i * 1.0);
    berm.rotation.y = 0.5 * (i % 2 ? 1 : -1);
    g.add(berm);
  }
  return { statics: g, crowd: spotsIn(0.5, 1.8, 3.0, 2.4, 1.2), signs: [{ text: 'BIKE PARK', w: 2.0, h: 0.45, pos: [-2.0, 3.8, -2.84] }] };
}

/** Bike rental chalet with racks of bikes in front. */
function bikeRental(level: number): Model {
  const g = new THREE.Group();
  const w = 6.2;
  const top = chaletBody(g, w, 3.8, 1, { plasterGround: true, z: -0.9 });
  const roof = snowyRoof(w + 1.0, 4.8, 1.4);
  roof.position.set(0, top, -0.9);
  g.add(roof);
  door(g, -w / 2 + 1.0, 1.03, 1.1, 2.0, PALETTE.green);
  const bikes = Math.min(10, 3 + level * 2);
  g.add(box(w, 0.1, 0.1, PALETTE.steelDark, 0, 0.6, 2.2));
  for (let i = 0; i < bikes; i++) {
    const x = -w / 2 + 0.4 + (i * (w - 0.8)) / Math.max(1, bikes - 1);
    const col = [PALETTE.red, PALETTE.navy, PALETTE.orange, '#2aa38a'][i % 4];
    g.add(box(0.06, 0.55, 1.4, col, x, 0.55, 2.2));
    g.add(box(0.05, 0.6, 0.6, '#1d1f22', x, 0.3, 1.65));
    g.add(box(0.05, 0.6, 0.6, '#1d1f22', x, 0.3, 2.75));
  }
  return { statics: g, crowd: spotsIn(-w / 2 + 0.6, 3.2, w / 2 - 0.6, 3.2, 1.0), signs: [{ text: 'BIKE-VERLEIH', w: 3.0, h: 0.55, pos: [0.6, 2.7, 1.03] }] };
}

/** Cantilevered viewing deck with glass parapet; telescopes and a roof later. */
function viewingPlatform(level: number): Model {
  const g = new THREE.Group();
  const w = 7;
  g.add(box(w, 0.35, 4.2, PALETTE.steelDark, 0, 1.6, 0.8, { metalness: 0.3, roughness: 0.5 }));
  for (const x of [-w / 2 + 0.4, w / 2 - 0.4]) g.add(box(0.3, 1.6, 0.3, PALETTE.steelDark, x, 0.8, -0.9));
  const strut = box(0.25, 0.25, 3.4, PALETTE.steel, 0, 0.9, 1.4);
  strut.rotation.x = 0.45;
  g.add(strut);
  const glass = new THREE.Mesh(new THREE.BoxGeometry(w, 1.0, 0.06), glassMaterial());
  glass.position.set(0, 2.3, 2.88);
  g.add(glass);
  for (const sx of [-1, 1]) {
    const side = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.0, 4.2), glassMaterial());
    side.position.set((sx * w) / 2, 2.3, 0.8);
    g.add(side);
  }
  g.add(box(w, 0.08, 0.1, PALETTE.steel, 0, 2.82, 2.88));
  for (let i = 0; i < Math.min(3, level); i++) {
    g.add(cylinder(0.06, 0.06, 1.1, PALETTE.steelDark, 6).translateX(-2 + i * 2).translateY(2.3).translateZ(2.2));
    g.add(box(0.2, 0.2, 0.6, PALETTE.navy, -2 + i * 2, 2.95, 2.2));
  }
  if (level >= 4) g.add(box(w * 0.6, 0.15, 2.2, PALETTE.wood, 0, 4.4, -0.3));
  return { statics: g, crowd: spotsIn(-w / 2 + 0.7, 0, w / 2 - 0.7, 2.0, 1.1, 1.8), signs: [{ text: 'AUSSICHTSPLATTFORM', w: 3.6, h: 0.5, pos: [0, 1.25, 2.95] }] };
}

/** Summer toboggan run: start hut and a winding steel track on posts. */
function summerToboggan(level: number): Model {
  const g = new THREE.Group();
  const top = chaletBody(g, 3.6, 3.0, 1, { x: -5, z: -2 });
  const roof = snowyRoof(4.4, 3.8, 1.1);
  roof.position.set(-5, top, -2);
  g.add(roof);
  const loops = 2 + Math.min(3, level);
  let px = -3;
  let pz = -1;
  for (let i = 0; i < loops * 6; i++) {
    const t = i / 6;
    const nx = -3 + (i / (loops * 6)) * 9;
    const nz = Math.sin(t * Math.PI) * 2.4;
    const len = Math.hypot(nx - px, nz - pz);
    const seg = box(0.7, 0.12, len + 0.1, '#c7ccd1', (px + nx) / 2, 0.75, (pz + nz) / 2, { metalness: 0.4, roughness: 0.4 });
    seg.rotation.y = Math.atan2(nx - px, nz - pz);
    g.add(seg);
    if (i % 2 === 0) g.add(box(0.1, 0.7, 0.1, PALETTE.steelDark, nx, 0.35, nz));
    px = nx;
    pz = nz;
  }
  return { statics: g, crowd: spotsIn(-6.5, 0.4, -3.5, 1.4, 1.0), signs: [{ text: 'RODELBAHN', w: 2.6, h: 0.5, pos: [-5, 2.7, -0.47] }] };
}

/** Weather station: mast with anemometer, instrument hut and solar panel; radar dome later. */
function weatherStation(level: number): Model {
  const g = new THREE.Group();
  g.add(box(0.12, 6, 0.12, PALETTE.steel, 0, 3, 0));
  g.add(box(1.2, 0.06, 0.06, PALETTE.steelDark, 0, 5.8, 0));
  for (const x of [-0.6, 0.6]) g.add(cylinder(0.12, 0.12, 0.12, PALETTE.red, 6).translateX(x).translateY(5.9));
  g.add(box(0.06, 0.06, 1.0, PALETTE.steelDark, 0, 5.2, 0.3));
  g.add(box(0.9, 1.0, 0.9, '#d6dde3', 1.4, 1.3, 0.8));
  for (const x of [1.0, 1.8]) g.add(box(0.08, 0.8, 0.08, PALETTE.steelDark, x, 0.4, 0.8));
  const panel = box(1.4, 0.06, 0.9, PALETTE.navy, -1.3, 1.4, 0.8, { metalness: 0.4, roughness: 0.3 });
  panel.rotation.x = -0.6;
  g.add(panel);
  if (level >= 3) {
    g.add(box(1.6, 1.4, 1.6, PALETTE.steel, -1.2, 0.7, -1.3));
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.9, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), mat('#d6dde3'));
    dome.position.set(-1.2, 1.4, -1.3);
    g.add(dome);
  }
  return { statics: g, crowd: spotsIn(0.6, 1.8, 1.6, 1.8, 1.0), signs: [{ text: 'WETTERSTATION', w: 2.2, h: 0.4, pos: [1.4, 2.05, 1.27] }] };
}

/** Storage pond for snowmaking with earth dam and pump house. */
function waterReservoir(level: number): Model {
  const g = new THREE.Group();
  const w = 9 + Math.min(4, level);
  const d = 6 + Math.min(2, level * 0.5);
  g.add(box(w + 1.6, 0.9, d + 1.6, EARTH, 0, 0.45, 0));
  const water = box(w, 0.2, d, '#3d6f8e', 0, 0.85, 0, { roughness: 0.15, metalness: 0.2 });
  g.add(water);
  const house = 2.6;
  g.add(box(house, 2.4, 2.2, PALETTE.stone, w / 2 + 2.0, 1.2, d / 2 - 1.2));
  g.add(box(house + 0.4, 0.3, 2.6, PALETTE.snow, w / 2 + 2.0, 2.55, d / 2 - 1.2));
  g.add(box(0.5, 0.5, w * 0.6, PALETTE.steelDark, w / 2 + 2.0, 0.25, -0.5).rotateY(Math.PI / 2));
  return { statics: g, crowd: spotsIn(w / 2 + 1.2, d / 2 + 0.6, w / 2 + 2.6, d / 2 + 0.6, 1.0), signs: [{ text: 'SPEICHERSEE', w: 2.4, h: 0.45, pos: [w / 2 + 2.0, 1.8, d / 2 - 0.07] }] };
}

/** Wind fence: posts with slatted panels; each level adds a section. */
function windProtection(level: number): Model {
  const g = new THREE.Group();
  const sections = 2 + Math.min(4, level);
  const len = 8;
  for (let i = 0; i <= sections; i++) g.add(box(0.18, 3.2, 0.18, PALETTE.woodDark, -len / 2 + (i * len) / sections, 1.6, 0));
  for (let k = 0; k < 6; k++) g.add(box(len, 0.22, 0.06, k % 2 ? PALETTE.wood : PALETTE.woodLight, 0, 0.6 + k * 0.45, 0.1));
  for (const x of [-len / 2, len / 2]) {
    const brace = box(0.12, 2.6, 0.12, PALETTE.woodDark, x, 1.2, -0.9);
    brace.rotation.x = 0.55;
    g.add(brace);
  }
  return { statics: g, crowd: [], signs: [{ text: 'WINDSCHUTZ', w: 2.0, h: 0.4, pos: [0, 3.4, 0.2] }] };
}

/** Steel snow bridges (avalanche barriers) in staggered rows. */
function avalancheProtection(level: number): Model {
  const g = new THREE.Group();
  const rows = 1 + Math.min(4, level);
  for (let r = 0; r < rows; r++) {
    const z = 2 - r * 1.6;
    const off = r % 2 ? 1.2 : 0;
    for (let k = 0; k < 3; k++) {
      const x = -4 + k * 4 + off;
      const grid = new THREE.Group();
      for (let b = 0; b < 4; b++) grid.add(box(3.2, 0.1, 0.1, PALETTE.steelDark, 0, 0.4 + b * 0.5, 0));
      for (const sx of [-1.4, 1.4]) grid.add(box(0.14, 2.2, 0.14, PALETTE.steelDark, sx, 1.1, 0));
      grid.rotation.x = -0.35;
      grid.position.set(x, 0, z);
      g.add(grid);
      for (const sx of [-1.4, 1.4]) {
        const strut = box(0.1, 0.1, 1.8, PALETTE.steel, x + sx, 0.7, z - 0.7);
        strut.rotation.x = -0.7;
        g.add(strut);
      }
    }
  }
  return { statics: g, crowd: [], signs: [] };
}

/** Mountain rescue station: red-and-white building, garage, helipad later. */
function rescueStation(level: number): Model {
  const g = new THREE.Group();
  const w = 6;
  g.add(box(w, 3.0, 4.4, PALETTE.plaster, 0, 1.5, -0.8));
  g.add(box(w + 0.1, 0.6, 4.5, PALETTE.red, 0, 2.7, -0.8));
  g.add(box(w + 0.6, 0.3, 5.0, PALETTE.snow, 0, 3.15, -0.8));
  g.add(box(2.4, 2.2, 0.1, PALETTE.red, -1.4, 1.1, 1.43));
  const win = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.9, 0.1), windowMaterial());
  win.position.set(1.5, 1.6, 1.43);
  g.add(win);
  // white cross on red field
  g.add(box(0.9, 0.9, 0.05, PALETTE.red, 1.5, 2.65, 1.5));
  g.add(box(0.6, 0.18, 0.06, '#f2f2f0', 1.5, 2.65, 1.53));
  g.add(box(0.18, 0.6, 0.06, '#f2f2f0', 1.5, 2.65, 1.53));
  if (level >= 3) {
    g.add(box(3.6, 0.1, 3.6, PALETTE.asphalt, 0, 0.05, 3.6));
    g.add(box(0.3, 0.12, 1.8, PALETTE.gold, -0.6, 0.06, 3.6));
    g.add(box(0.3, 0.12, 1.8, PALETTE.gold, 0.6, 0.06, 3.6));
    g.add(box(1.5, 0.12, 0.3, PALETTE.gold, 0, 0.06, 3.6));
  }
  lampPost(g, w / 2 + 0.5, 1.6, 3.6);
  return { statics: g, crowd: spotsIn(-2.2, 1.8, -0.6, 1.8, 0.8), signs: [{ text: 'RETTUNG', w: 2.0, h: 0.45, pos: [-1.4, 2.65, 1.5] }] };
}

const MODELS: Record<SiteId, (level: number) => Model> = {
  restaurant,
  mountain_hut: mountainHut,
  panorama_restaurant: panorama,
  guesthouse,
  hotel,
  rental,
  ski_school: skiSchool,
  souvenir_shop: souvenir,
  workshop,
  vehicle_hall: vehicleHall,
  parking_garage: parkingGarage,
  hiking_trails: hikingTrails,
  bike_trails: bikeTrails,
  bike_rental: bikeRental,
  viewing_platform: viewingPlatform,
  summer_toboggan: summerToboggan,
  weather_station: weatherStation,
  water_reservoir: waterReservoir,
  wind_protection: windProtection,
  avalanche_protection: avalancheProtection,
  rescue_station: rescueStation,
};

export interface FacilityModel {
  group: THREE.Group;
  crowd: Crowd;
  lamps: THREE.Vector3[];
}

/** Finished facility on its site at the given level. */
export function buildFacility(hf: HeightField, site: BuildSite, level: number): FacilityModel {
  const model = MODELS[site.id](Math.max(1, level));
  const root = new THREE.Group();
  root.add(model.statics);
  root.position.set(site.x, hf.heightAt(site.x, site.z) - 0.15, site.z);
  root.rotation.y = site.rot;
  root.updateMatrixWorld(true);
  const lamps: THREE.Vector3[] = [];
  const lamp = lampMaterial();
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (mesh.isMesh && mesh.material === lamp) lamps.push(new THREE.Vector3().setFromMatrixPosition(mesh.matrixWorld));
  });
  const group = mergeStatic(root);
  for (const s of model.signs) {
    const sign = signBoard(s.text, s.w, s.h, s.opts);
    sign.position.set(...s.pos);
    group.add(sign);
  }
  const crowd = new Crowd(model.crowd, site.x * 31 + site.z);
  group.add(crowd.mesh);
  return { group, crowd, lamps };
}

// --------------------------------------------------------- plots & sites

const PLOT_SIGN = { bg: '#20324d', fg: '#f3cf7a' };
const LOCKED_SIGN = { bg: '#4a525c', fg: '#d9dee4' };

function signPost(g: THREE.Group, text: string, x: number, z: number, locked: boolean): THREE.Mesh {
  const sign = signBoard(text, 4.4, 0.9, locked ? LOCKED_SIGN : PLOT_SIGN);
  sign.position.set(x, 2.3, z);
  g.add(box(0.14, 2.0, 0.14, PALETTE.woodDark, x - 1.6, 1.0, z - 0.08));
  g.add(box(0.14, 2.0, 0.14, PALETTE.woodDark, x + 1.6, 1.0, z - 0.08));
  return sign;
}

/** Free or locked plot: corner stakes with tape and a sign. */
export function buildPlot(hf: HeightField, site: { x: number; z: number; rot: number; w: number; d: number }, label: string, locked: boolean): THREE.Group {
  const g = new THREE.Group();
  const tape = locked ? PALETTE.steel : PALETTE.orange;
  const hw = site.w / 2;
  const hd = site.d / 2;
  for (const [x, z] of [
    [-hw, -hd],
    [hw, -hd],
    [hw, hd],
    [-hw, hd],
  ]) {
    g.add(box(0.12, 1.0, 0.12, PALETTE.woodLight, x, 0.5, z));
    g.add(box(0.16, 0.22, 0.16, tape, x, 1.0, z));
  }
  for (const z of [-hd, hd]) g.add(box(site.w, 0.05, 0.04, tape, 0, 0.8, z));
  for (const x of [-hw, hw]) g.add(box(0.04, 0.05, site.d, tape, x, 0.8, 0));
  const sign = signPost(g, label, 0, hd + 0.6, locked);
  g.position.set(site.x, hf.heightAt(site.x, site.z), site.z);
  g.rotation.y = site.rot;
  const out = mergeStatic(g);
  sign.position.set(0, 2.3, hd + 0.6);
  out.add(sign);
  return out;
}

/**
 * Active construction: fence, foundation, scaffold that rises with the
 * progress, a turning crane for larger projects and a progress sign.
 */
export class ConstructionSite {
  readonly group = new THREE.Group();
  private scaffold: THREE.Group;
  private crane: THREE.Group | null = null;
  private sign: THREE.Mesh;
  private label: string;
  private shownPct = -1;
  private time = Math.random() * 10;
  private height: number;

  constructor(hf: HeightField, site: { x: number; z: number; rot: number; w: number; d: number }, label: string, opts: { crane?: boolean; height?: number; fence?: boolean; minimal?: boolean } = {}) {
    this.label = label;
    this.height = opts.height ?? 6;
    const statics = new THREE.Group();
    const hw = site.w / 2 + 0.8;
    const hd = site.d / 2 + 0.8;
    if (opts.fence !== false) {
      const n = Math.max(3, Math.round(site.w / 1.6));
      const m = Math.max(3, Math.round(site.d / 1.6));
      for (let i = 0; i <= n; i++) for (const z of [-hd, hd]) statics.add(box(0.1, 1.0, 0.1, PALETTE.orange, -hw + (i * hw * 2) / n, 0.5, z));
      for (let i = 0; i <= m; i++) for (const x of [-hw, hw]) statics.add(box(0.1, 1.0, 0.1, PALETTE.orange, x, 0.5, -hd + (i * hd * 2) / m));
      for (const z of [-hd, hd]) statics.add(box(hw * 2, 0.1, 0.06, PALETTE.snow, 0, 0.82, z));
      for (const x of [-hw, hw]) statics.add(box(0.06, 0.1, hd * 2, PALETTE.snow, x, 0.82, 0));
    }
    if (!opts.minimal) {
      statics.add(box(site.w, 0.4, site.d, '#a9b0b8', 0, 0.2, 0));
      // material piles and site trailer
      statics.add(box(1.4, 0.7, 2.6, PALETTE.woodLight, hw - 1.2, 0.35, -hd + 1.8));
      statics.add(box(1.2, 0.6, 1.2, PALETTE.stone, -hw + 1.0, 0.3, hd - 1.2));
      statics.add(box(2.6, 2.2, 2.0, '#e8ad2c', -hw - 1.8, 1.1, -hd + 1.4));
      const win = windowPane(0.8, 0.6);
      win.position.set(-hw - 1.8, 1.4, -hd + 2.42);
      statics.add(win);
    } else {
      statics.add(box(1.4, 0.7, 2.0, PALETTE.woodLight, 0, 0.35, 0));
    }
    this.group.add(mergeStatic(statics));

    // scaffold: unit-height frame scaled with progress
    const scaf = new THREE.Group();
    const steel = PALETTE.steel;
    const cols = Math.max(2, Math.round(site.w / 2.2));
    for (let i = 0; i <= cols; i++) {
      const x = -site.w / 2 + (i * site.w) / cols;
      for (const z of [-site.d / 2, site.d / 2]) scaf.add(box(0.1, 1, 0.1, steel, x, 0.5, z));
    }
    for (const y of [0.33, 0.66, 1]) {
      for (const z of [-site.d / 2, site.d / 2]) scaf.add(box(site.w, 0.03, 0.06, PALETTE.orange, 0, y, z));
      for (const x of [-site.w / 2, site.w / 2]) scaf.add(box(0.06, 0.03, site.d, PALETTE.orange, x, y, 0));
    }
    // rising walls inside the scaffold
    scaf.add(box(site.w - 0.8, 1, site.d - 0.8, PALETTE.stone, 0, 0.5, 0));
    this.scaffold = mergeStatic(scaf);
    this.scaffold.position.y = 0.4;
    this.scaffold.visible = !opts.minimal;
    this.group.add(this.scaffold);

    if (opts.crane) {
      const crane = new THREE.Group();
      const h = this.height + 8;
      const mast = new THREE.Group();
      mast.add(box(0.8, h, 0.8, PALETTE.gold, 0, h / 2, 0));
      for (let y = 1.5; y < h; y += 1.5) mast.add(box(0.85, 0.06, 0.85, PALETTE.orange, 0, y, 0));
      crane.add(mergeStatic(mast));
      const jib = new THREE.Group();
      jib.add(box(14, 0.5, 0.5, PALETTE.gold, 4, 0, 0));
      jib.add(box(2, 1.2, 1.2, PALETTE.stoneDark, -2.6, -0.4, 0));
      jib.add(box(0.05, 4, 0.05, PALETTE.steelDark, 8, -2.2, 0));
      jib.add(box(0.8, 0.5, 0.8, PALETTE.steelDark, 8, -4.3, 0));
      jib.add(box(1.4, 1.1, 1.0, PALETTE.navy, 0, -0.9, 0.9));
      const mergedJib = mergeStatic(jib);
      mergedJib.position.y = h;
      crane.add(mergedJib);
      crane.position.set(opts.minimal ? 0 : site.w / 2 + 2.5, 0, opts.minimal ? -1.5 : -site.d / 2);
      this.crane = crane;
      this.group.add(crane);
    }

    this.sign = signBoard(label, 4.6, 0.9, PLOT_SIGN);
    this.sign.position.set(0, 2.4, hd + 0.8);
    this.group.add(this.sign);
    this.group.add(box(0.14, 2.1, 0.14, PALETTE.woodDark, -1.7, 1.05, hd + 0.7), box(0.14, 2.1, 0.14, PALETTE.woodDark, 1.7, 1.05, hd + 0.7));
    this.group.position.set(site.x, hf.heightAt(site.x, site.z), site.z);
    this.group.rotation.y = site.rot;
    this.setProgress(0);
  }

  /** Progress 0 … 1: scaffold height and the percentage on the sign. */
  setProgress(p: number): void {
    const k = Math.min(1, Math.max(0, p));
    this.scaffold.scale.y = Math.max(0.15, k * this.height);
    const pct = Math.floor(k * 20) * 5;
    if (pct === this.shownPct) return;
    this.shownPct = pct;
    const material = this.sign.material as THREE.MeshStandardMaterial;
    material.map?.dispose();
    const tex = signTexture(`${this.label} · ${pct} %`, PLOT_SIGN);
    material.map = tex;
    material.emissiveMap = tex;
    material.needsUpdate = true;
  }

  update(dt: number): void {
    if (!this.crane) return;
    this.time += dt;
    const jib = this.crane.children[this.crane.children.length - 1];
    if (jib) jib.rotation.y = Math.sin(this.time * 0.15) * 1.4;
  }
}
