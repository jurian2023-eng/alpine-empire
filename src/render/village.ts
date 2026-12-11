import * as THREE from 'three';
import { seasonize } from './season';
import type { HeightField } from './heightfield';
import { pisteCurve, ROAD, ROAD_SPURS, SPOTS, VILLAGE_HOUSES, type PisteLayout } from './layout';
import { mat, PALETTE } from './materials';
import { mergeStatic } from './merge';
import { box, gableRoof, lampMaterial, signBoard, snowyRoof, windowPane } from './parts';
import { mulberry32 } from './noise';

/**
 * Decorative valley village: chalets, church, road, street lamps, fences and
 * signposts. Nothing here is economically active – the active facilities
 * (valley station, ticket office, kiosk, parking …) live in structures.ts.
 */
export interface Village {
  group: THREE.Group;
  lamps: THREE.Vector3[];
}

function chalet(rand: () => number, size: number, floors: number): THREE.Group {
  const g = new THREE.Group();
  const w = 7 * size;
  const d = 5.6 * size;
  const baseH = 1.4;
  const floorH = 2.4;
  const plaster = rand() > 0.5;
  g.add(box(w + 0.3, baseH, d + 0.3, PALETTE.stone, 0, baseH / 2, 0));
  for (let f = 0; f < floors; f++) {
    const y = baseH + f * floorH + floorH / 2;
    const ground = f === 0 && plaster;
    g.add(box(w, floorH, d, ground ? PALETTE.plaster : f % 2 ? PALETTE.woodDark : PALETTE.wood, 0, y, 0));
    const wins = Math.max(2, Math.round(w / 2.2));
    for (let i = 0; i < wins; i++) {
      const wx = -w / 2 + (w / wins) * (i + 0.5);
      const pane = windowPane(0.8, 0.9, rand() > 0.15);
      pane.position.set(wx, y + 0.1, d / 2 + 0.03);
      g.add(pane);
      if (!ground) {
        g.add(box(0.28, 0.95, 0.05, i % 2 ? PALETTE.green : PALETTE.red, wx - 0.56, y + 0.1, d / 2 + 0.05));
        g.add(box(0.28, 0.95, 0.05, i % 2 ? PALETTE.green : PALETTE.red, wx + 0.56, y + 0.1, d / 2 + 0.05));
      }
    }
    for (const sx of [-1, 1]) {
      const side = windowPane(0.8, 0.8, rand() > 0.3);
      side.rotation.y = Math.PI / 2;
      side.position.set((sx * w) / 2 + sx * 0.03, y + 0.1, 0);
      g.add(side);
    }
  }
  const top = baseH + floors * floorH;
  if (floors > 1) {
    // balcony on the upper floor
    g.add(box(w * 0.9, 0.16, 1.0, PALETTE.woodDark, 0, baseH + floorH + 0.05, d / 2 + 0.5));
    g.add(box(w * 0.9, 0.7, 0.08, PALETTE.woodLight, 0, baseH + floorH + 0.45, d / 2 + 0.98));
  }
  const roof = snowyRoof(w + 1.6, d + 1.4, 2.2 * size);
  roof.position.y = top;
  g.add(roof);
  if (rand() > 0.35) {
    g.add(box(0.6, 1.8, 0.6, PALETTE.stoneDark, w * 0.25, top + 1.4, -d * 0.2));
    g.add(box(0.75, 0.2, 0.75, PALETTE.snow, w * 0.25, top + 2.35, -d * 0.2));
  }
  // door
  g.add(box(1.0, 1.9, 0.08, PALETTE.woodDark, -w * 0.3, baseH + 0.95 - (plaster ? 0 : 0), d / 2 + 0.05));
  return g;
}

function church(): THREE.Group {
  const g = new THREE.Group();
  g.add(box(6, 5.5, 11, PALETTE.plaster, 0, 2.75, 0));
  const roof = new THREE.Group();
  const r1 = gableRoof(11.8, 7.2, 3.2, PALETTE.roof);
  r1.rotation.y = Math.PI / 2;
  const r2 = gableRoof(11.4, 7.3, 3.25, PALETTE.snow);
  r2.rotation.y = Math.PI / 2;
  r2.position.y = 0.18;
  roof.add(r1, r2);
  roof.position.y = 5.5;
  g.add(roof);
  for (const z of [-3, 0, 3]) {
    for (const sx of [-1, 1]) {
      const w = windowPane(0.7, 1.8);
      w.rotation.y = Math.PI / 2;
      w.position.set(sx * 3.03, 3.2, z);
      g.add(w);
    }
  }
  // tower with pointed spire
  g.add(box(3, 13, 3, PALETTE.plaster, 0, 6.5, 6.6));
  g.add(box(3.1, 0.3, 3.1, PALETTE.stone, 0, 13, 6.6));
  const spire = new THREE.Mesh(new THREE.ConeGeometry(2.3, 6.5, 4), mat(PALETTE.roof));
  spire.rotation.y = Math.PI / 4;
  spire.position.set(0, 16.4, 6.6);
  g.add(spire);
  const clock = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.7, 0.1, 16), mat(PALETTE.gold));
  clock.rotation.x = Math.PI / 2;
  clock.position.set(0, 10.6, 8.12);
  g.add(clock);
  const belfry = windowPane(1, 1.2);
  belfry.position.set(0, 12, 8.12);
  g.add(belfry);
  g.add(box(1.6, 2.6, 0.08, PALETTE.woodDark, 0, 1.3, 8.1));
  return g;
}

function garage(): THREE.Group {
  const g = new THREE.Group();
  g.add(box(9, 4, 6, PALETTE.woodDark, 0, 2, 0));
  g.add(box(3.4, 3, 0.1, PALETTE.steel, -2.1, 1.5, 3.02));
  g.add(box(3.4, 3, 0.1, PALETTE.steel, 2.1, 1.5, 3.02));
  const roof = snowyRoof(10, 7, 1.6);
  roof.position.y = 4;
  g.add(roof);
  return g;
}

function streetLamp(): { group: THREE.Group; head: THREE.Vector3 } {
  const g = new THREE.Group();
  g.add(box(0.12, 4, 0.12, '#2b3138', 0, 2, 0));
  g.add(box(0.7, 0.1, 0.1, '#2b3138', 0.3, 4, 0));
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.26, 0.34), lampMaterial());
  head.position.set(0.6, 3.85, 0);
  g.add(head);
  return { group: g, head: new THREE.Vector3(0.6, 3.85, 0) };
}

/** Terrain-draped strip along a polyline (road, cat track). */
export function ribbon(hf: HeightField, points: THREE.Vector3[], width: number, lift: number): THREE.BufferGeometry {
  const positions: number[] = [];
  const indices: number[] = [];
  const across = 4;
  for (let i = 0; i < points.length; i++) {
    const a = points[Math.max(0, i - 1)];
    const b = points[Math.min(points.length - 1, i + 1)];
    const tx = b.x - a.x;
    const tz = b.z - a.z;
    const len = Math.hypot(tx, tz) || 1;
    const nx = -tz / len;
    const nz = tx / len;
    for (let j = 0; j <= across; j++) {
      const o = (j / across - 0.5) * width;
      const x = points[i].x + nx * o;
      const z = points[i].z + nz * o;
      positions.push(x, hf.heightAt(x, z) + lift, z);
    }
  }
  const row = across + 1;
  for (let i = 0; i < points.length - 1; i++) {
    for (let j = 0; j < across; j++) {
      const a = i * row + j;
      indices.push(a, a + 1, a + row, a + row, a + 1, a + row + 1);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function curvePoints(points: [number, number][], spacing: number): THREE.Vector3[] {
  const curve = new THREE.CatmullRomCurve3(points.map(([x, z]) => new THREE.Vector3(x, 0, z)), false, 'centripetal');
  return curve.getSpacedPoints(Math.max(2, Math.round(curve.getLength() / spacing)));
}

/** Road network as one draped mesh (asphalt, cleared of snow). */
export function buildRoads(hf: HeightField): THREE.Mesh {
  const geos = [ribbon(hf, curvePoints(ROAD, 2), 6, 0.08), ...ROAD_SPURS.map((s) => ribbon(hf, curvePoints(s, 1.5), 5, 0.08))];
  const positions: number[] = [];
  const indices: number[] = [];
  let offset = 0;
  for (const g of geos) {
    const p = g.getAttribute('position').array as Float32Array;
    positions.push(...p);
    const idx = g.getIndex()?.array ?? [];
    for (let i = 0; i < idx.length; i++) indices.push(idx[i] + offset);
    offset += p.length / 3;
    g.dispose();
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  const material = new THREE.MeshStandardMaterial({ color: PALETTE.asphalt, roughness: 0.85, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 });
  material.userData.owned = true;
  const mesh = new THREE.Mesh(geo, material);
  mesh.receiveShadow = true;
  return mesh;
}

/** Groomed connection track from a lift top to a piste (cat track). */
export function buildTrack(hf: HeightField, points: [number, number][], width: number): THREE.Mesh {
  const material = new THREE.MeshStandardMaterial({ color: '#f7fbff', roughness: 0.7, emissive: new THREE.Color('#ffffff'), emissiveIntensity: 0.06, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -3 });
  material.userData.owned = true;
  seasonize(material, 'ground');
  const mesh = new THREE.Mesh(ribbon(hf, curvePoints(points, 1.2), width, 0.1), material);
  mesh.receiveShadow = true;
  return mesh;
}

export function roadPolyline(): THREE.Vector3[] {
  return curvePoints(ROAD, 2);
}

export function buildVillage(hf: HeightField): Village {
  const statics = new THREE.Group();
  const lamps: THREE.Vector3[] = [];
  const rand = mulberry32(2024);
  for (const h of VILLAGE_HOUSES) {
    const c = chalet(rand, h.size, h.floors);
    c.position.set(h.x, hf.heightAt(h.x, h.z) - 0.3, h.z);
    c.rotation.y = h.rot;
    statics.add(c);
  }
  const ch = church();
  ch.position.set(SPOTS.church.x, hf.heightAt(SPOTS.church.x, SPOTS.church.y) - 0.3, SPOTS.church.y);
  ch.rotation.y = 0.15;
  statics.add(ch);

  const gar = garage();
  gar.position.set(SPOTS.garage.x, hf.heightAt(SPOTS.garage.x, SPOTS.garage.y) - 0.2, SPOTS.garage.y);
  gar.rotation.y = 0.35;
  statics.add(gar);

  // street lamps along the village part of the road
  const road = curvePoints(ROAD, 2);
  let side = 1;
  let last = -Infinity;
  for (let i = 0; i < road.length - 1; i++) {
    const p = road[i];
    if (p.x < -112 || p.x > 64) continue;
    if (p.x - last < 16) continue;
    last = p.x;
    const q = road[i + 1];
    const tx = q.x - p.x;
    const tz = q.z - p.z;
    const len = Math.hypot(tx, tz) || 1;
    const nx = -tz / len;
    const nz = tx / len;
    const x = p.x + nx * 4.2 * side;
    const z = p.z + nz * 4.2 * side;
    const lamp = streetLamp();
    lamp.group.position.set(x, hf.heightAt(x, z), z);
    lamp.group.rotation.y = side > 0 ? Math.PI : 0;
    statics.add(lamp.group);
    lamp.group.updateMatrixWorld(true);
    lamps.push(lamp.head.clone().applyMatrix4(lamp.group.matrixWorld));
    side = -side;
  }
  // lamps at the valley station plaza and path
  for (const [x, z] of [
    [-12, 31],
    [8, 29],
    [18, 30],
    [-26, 36],
  ] as [number, number][]) {
    const lamp = streetLamp();
    lamp.group.position.set(x, hf.heightAt(x, z), z);
    statics.add(lamp.group);
    lamp.group.updateMatrixWorld(true);
    lamps.push(lamp.head.clone().applyMatrix4(lamp.group.matrixWorld));
  }
  // wooden fences along the road near the village
  for (let i = 0; i < road.length - 1; i += 2) {
    const p = road[i];
    if (p.x < -100 || p.x > -24) continue;
    const q = road[i + 1];
    const yaw = Math.atan2(q.x - p.x, q.z - p.z);
    const x = p.x;
    const z = p.z + 5.6;
    const post = box(0.12, 1, 0.12, PALETTE.woodDark, x, hf.heightAt(x, z) + 0.5, z);
    statics.add(post);
    const rail = box(0.08, 0.08, 4, PALETTE.woodLight, x, hf.heightAt(x, z) + 0.8, z);
    rail.rotation.y = yaw;
    statics.add(rail);
  }
  const group = mergeStatic(statics);

  // Swiss style yellow signposts (own design, text only)
  const sign = signBoard('Talstation · 3 min', 2.4, 0.5, { bg: '#f2c230', fg: '#1b1b1b' });
  const sx = -24;
  const sz = 38;
  const sy = hf.heightAt(sx, sz);
  sign.position.set(sx, sy + 2.1, sz);
  sign.rotation.y = -0.4;
  group.add(sign, box(0.1, 2.3, 0.1, PALETTE.steel, sx, sy + 1.15, sz - 0.05));
  const sign2 = signBoard('Dorf Arvenalp', 2.4, 0.5, { bg: '#f2c230', fg: '#1b1b1b' });
  sign2.position.set(sx, sy + 1.5, sz);
  sign2.rotation.y = -0.4;
  group.add(sign2);
  const welcome = signBoard('ARVENALP', 4.6, 1.1);
  const wx = 60;
  const wz = 69;
  const wy = hf.heightAt(wx, wz);
  welcome.position.set(wx, wy + 2.6, wz);
  welcome.rotation.y = -0.2;
  group.add(welcome, box(0.14, 2.2, 0.14, PALETTE.woodDark, wx - 2, wy + 1.1, wz - 0.1), box(0.14, 2.2, 0.14, PALETTE.woodDark, wx + 2, wy + 1.1, wz - 0.1));
  return { group, lamps };
}

/** Lamp heads of the valley station area – used by the night glow. */
export function pisteEndPoint(p: PisteLayout): THREE.Vector3 {
  const pts = pisteCurve(p).getSpacedPoints(10);
  return pts[pts.length - 1];
}
