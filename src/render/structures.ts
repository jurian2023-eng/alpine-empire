import * as THREE from 'three';
import type { HeightField } from './heightfield';
import { SPOTS } from './layout';
import { mergeStatic } from './merge';
import { mat, PALETTE } from './materials';
import { box, cylinder, lampMaterial, signBoard, snowyRoof, windowPane } from './parts';

/** Swiss chalet style valley station with warm lit windows. */
export function buildTalstation(hf: HeightField): THREE.Group {
  const g = new THREE.Group();
  const { x, y: z } = SPOTS.talstation;
  g.position.set(x, hf.heightAt(x, z) - 0.2, z);
  g.rotation.y = 0.12;

  g.add(box(10, 1.6, 6.6, PALETTE.stone, 0, 0.8, 0));
  g.add(box(9.4, 3.4, 6.0, PALETTE.wood, 0, 3.3, 0));
  // horizontal timber lines
  for (let i = 0; i < 4; i++) g.add(box(9.5, 0.08, 6.1, PALETTE.woodDark, 0, 1.9 + i * 0.85, 0));
  const roof = snowyRoof(11.4, 8.0, 3.0);
  roof.position.y = 5.0;
  g.add(roof);
  // balcony
  g.add(box(8.6, 0.18, 1.2, PALETTE.woodDark, 0, 2.6, 3.55));
  for (let i = 0; i < 12; i++) g.add(box(0.1, 0.9, 0.1, PALETTE.woodLight, -4.1 + i * 0.745, 3.1, 4.1));
  g.add(box(8.6, 0.12, 0.14, PALETTE.woodLight, 0, 3.55, 4.1));
  // windows front + sides
  for (const wx of [-3.2, -1.1, 1.1, 3.2]) {
    const w = windowPane(1.0, 1.1);
    w.position.set(wx, 4.0, 3.02);
    g.add(w);
    const shutterL = box(0.32, 1.15, 0.06, PALETTE.red, wx - 0.68, 4.0, 3.04);
    const shutterR = box(0.32, 1.15, 0.06, PALETTE.red, wx + 0.68, 4.0, 3.04);
    g.add(shutterL, shutterR);
  }
  for (const wz of [-1.6, 1.4]) {
    for (const side of [-1, 1]) {
      const w = windowPane(1.0, 1.0);
      w.rotation.y = Math.PI / 2;
      w.position.set(side * 4.72, 3.6, wz);
      g.add(w);
    }
  }
  // ground floor entrance + glass
  g.add(box(2.2, 1.3, 0.1, '#2b3b52', 0, 0.85, 3.32));
  const glow = windowPane(1.9, 1.05);
  glow.position.set(0, 0.85, 3.36);
  g.add(glow);
  // sign
  const sign = signBoard('TALSTATION', 4.2, 0.75);
  sign.position.set(0, 5.15, 4.08);
  g.add(sign);
  // chimney
  g.add(box(0.7, 2.2, 0.7, PALETTE.stoneDark, 2.6, 7.0, -1.2));
  g.add(box(0.85, 0.22, 0.85, PALETTE.snow, 2.6, 8.15, -1.2));
  return mergeStatic(g);
}

/** Ticket office – grows visibly with its upgrade level. */
export function buildTicketOffice(hf: HeightField, level: number): THREE.Group {
  const g = new THREE.Group();
  const { x, y: z } = SPOTS.ticket;
  g.position.set(x, hf.heightAt(x, z) - 0.1, z);
  g.rotation.y = -0.2;
  const big = level >= 3;
  const w = big ? 3.6 : 2.2;
  g.add(box(w, 2.2, 1.9, PALETTE.woodLight, 0, 1.1, 0));
  const win = windowPane(w * 0.6, 0.7);
  win.position.set(0, 1.45, 0.97);
  g.add(win);
  g.add(box(w * 0.7, 0.12, 0.5, PALETTE.woodDark, 0, 1.0, 1.15));
  const roof = snowyRoof(w + 0.6, 2.6, 0.9);
  roof.position.y = 2.2;
  g.add(roof);
  const sign = signBoard('TICKETS', Math.min(2.4, w * 0.9), 0.5);
  sign.position.set(0, 2.55, 1.32);
  g.add(sign);
  if (level >= 6) {
    // glass canopy with gold trim for the premium ticket centre
    g.add(box(w + 1.6, 0.12, 2.2, PALETTE.ice, 0, 2.15, 2.1, { roughness: 0.2, metalness: 0.3 }));
    g.add(box(0.12, 2.1, 0.12, PALETTE.gold, -(w + 1.4) / 2, 1.05, 3.1));
    g.add(box(0.12, 2.1, 0.12, PALETTE.gold, (w + 1.4) / 2, 1.05, 3.1));
  }
  if (level >= 1) {
    // turnstiles
    const n = Math.min(4, 1 + Math.floor(level / 3));
    for (let i = 0; i < n; i++) g.add(box(0.2, 0.9, 0.7, PALETTE.steel, -w / 2 - 0.6 - i * 0.7, 0.45, 1.6));
  }
  return mergeStatic(g);
}

/** Kiosk with umbrellas and tables – appears from level 1. */
export function buildKiosk(hf: HeightField, level: number): THREE.Group {
  const g = new THREE.Group();
  if (level <= 0) return g;
  const { x, y: z } = SPOTS.kiosk;
  g.position.set(x, hf.heightAt(x, z) - 0.1, z);
  g.rotation.y = 0.35;
  const w = level >= 5 ? 4.4 : 3.0;
  g.add(box(w, 2.3, 2.4, PALETTE.wood, 0, 1.15, 0));
  g.add(box(w * 0.8, 0.9, 0.12, PALETTE.windowWarm, 0, 1.4, 1.22, { emissive: '#ffb347', emissiveIntensity: 0.8 }));
  g.add(box(w, 0.14, 0.7, PALETTE.woodDark, 0, 0.95, 1.45));
  const roof = snowyRoof(w + 0.6, 3.0, 1.0);
  roof.position.y = 2.3;
  g.add(roof);
  const sign = signBoard('KIOSK', 1.8, 0.45);
  sign.position.set(0, 2.7, 1.52);
  g.add(sign);
  if (level >= 5) g.add(box(7, 0.25, 4.2, PALETTE.woodLight, 0, 0.12, 3.4));
  const umbrellas = Math.min(6, level);
  for (let i = 0; i < umbrellas; i++) {
    const ux = -3 + (i % 3) * 3;
    const uz = 3 + Math.floor(i / 3) * 2.6;
    const pole = cylinder(0.05, 0.05, 2.1, PALETTE.steelDark, 5);
    pole.position.set(ux, 1.05, uz);
    g.add(pole);
    const top = new THREE.Mesh(new THREE.ConeGeometry(1.2, 0.6, 8), mat(i % 2 ? PALETTE.red : PALETTE.snow));
    top.position.set(ux, 2.2, uz);
    top.castShadow = true;
    g.add(top);
    g.add(box(0.9, 0.08, 0.9, PALETTE.woodDark, ux, 0.75, uz));
    g.add(box(0.12, 0.75, 0.12, PALETTE.woodDark, ux, 0.37, uz));
  }
  return mergeStatic(g);
}

/** Marketing: brand flags and a billboard. Returns banners for waving animation. */
export function buildMarketing(hf: HeightField, level: number): { group: THREE.Group; banners: THREE.Mesh[] } {
  const g = new THREE.Group();
  const banners: THREE.Mesh[] = [];
  if (level <= 0) return { group: g, banners };
  const count = Math.min(8, level + 1);
  const colors = [PALETTE.navy, PALETTE.gold, PALETTE.ice, PALETTE.red];
  for (let i = 0; i < count; i++) {
    const fx = SPOTS.flags.x + i * 2.0;
    const fz = SPOTS.flags.y - i * 0.5 + Math.sin(i) * 0.3;
    const base = hf.heightAt(fx, fz);
    const pole = cylinder(0.06, 0.08, 5.2, PALETTE.steel, 6);
    pole.position.set(fx, base + 2.6, fz);
    g.add(pole);
    const geo = new THREE.PlaneGeometry(1.4, 0.9, 6, 1);
    geo.translate(0.7, 0, 0);
    const bannerMat = new THREE.MeshStandardMaterial({ color: colors[i % colors.length], side: THREE.DoubleSide, roughness: 0.9 });
    bannerMat.userData.keep = true;
    bannerMat.userData.owned = true;
    const banner = new THREE.Mesh(geo, bannerMat);
    banner.position.set(fx + 0.06, base + 4.6, fz);
    banner.castShadow = true;
    g.add(banner);
    banners.push(banner);
  }
  if (level >= 4) {
    const bx = SPOTS.billboard.x;
    const bz = SPOTS.billboard.y;
    const by = hf.heightAt(bx, bz);
    g.add(box(0.3, 3.5, 0.3, PALETTE.steelDark, bx - 2.6, by + 1.75, bz));
    g.add(box(0.3, 3.5, 0.3, PALETTE.steelDark, bx + 2.6, by + 1.75, bz));
    const board = signBoard('ALPINE EMPIRE', 6.6, 2.0, { width: 1024, height: 310 });
    board.position.set(bx, by + 3.9, bz + 0.2);
    board.rotation.y = -0.15;
    g.add(board);
  }
  return { group: mergeStatic(g), banners };
}

/** Parking lot whose size depends on the parking level. */
export function buildParking(hf: HeightField, level: number): { group: THREE.Group; slots: THREE.Vector3[] } {
  const g = new THREE.Group();
  const rows = 1 + Math.floor(level / 2);
  const cols = 9;
  const { x, y: z } = SPOTS.parking;
  const lotW = cols * 2.2 + 2;
  const lotD = rows * 4.6 + 1.5;
  const baseY = hf.heightAt(x, z);
  const lot = new THREE.Mesh(new THREE.BoxGeometry(lotW, 0.3, lotD), mat('#8f979f'));
  lot.position.set(x, baseY + 0.02, z + lotD / 2 - 2.5);
  lot.receiveShadow = true;
  g.add(lot);
  const slots: THREE.Vector3[] = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const sx = x - lotW / 2 + 1.8 + c * 2.2;
      const sz = z - 1.2 + r * 4.6;
      slots.push(new THREE.Vector3(sx, baseY + 0.2, sz));
      g.add(box(0.06, 0.02, 2.2, '#e8edf2', sx + 1.1, baseY + 0.19, sz));
    }
  }
  // lighting masts
  for (const lx of [x - lotW / 2 + 1, x + lotW / 2 - 1]) {
    g.add(box(0.14, 5, 0.14, PALETTE.steelDark, lx, baseY + 2.5, z + lotD - 3));
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.2, 0.4), lampMaterial());
    head.position.set(lx, baseY + 5, z + lotD - 3);
    g.add(head);
  }
  return { group: mergeStatic(g), slots };
}

export function buildCars(maxCars: number): THREE.InstancedMesh {
  const body = new THREE.BoxGeometry(1.1, 0.55, 2.0);
  body.translate(0, 0.35, 0);
  const cabin = new THREE.BoxGeometry(0.95, 0.42, 1.1);
  cabin.translate(0, 0.82, -0.1);
  const merged = mergeBoxes([body, cabin]);
  const mesh = new THREE.InstancedMesh(merged, mat('#ffffff', { roughness: 0.5, metalness: 0.2 }), Math.max(1, maxCars));
  mesh.castShadow = true;
  mesh.count = 0;
  return mesh;
}

function mergeBoxes(geos: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  for (const g of geos) {
    const ng = g.toNonIndexed();
    positions.push(...(ng.getAttribute('position').array as Float32Array));
    normals.push(...(ng.getAttribute('normal').array as Float32Array));
    ng.dispose();
    g.dispose();
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  return out;
}

export { mergeBoxes };
