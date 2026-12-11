import * as THREE from 'three';
import { seasonize } from './season';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { HeightField } from './heightfield';
import {
  CHAIRLIFT,
  distanceToAnyPiste,
  distanceToAnySite,
  EXPRESS_LIFT,
  GONDOLA,
  LARCH_LIFT,
  distanceToCatTrack,
  distanceToLift,
  distanceToPath,
  distanceToRoad,
  FUTURE_CORRIDORS,
  segDist,
  SPOTS,
  TBAR,
  VILLAGE_HOUSES,
  WORLD_SIZE,
} from './layout';
import { fbm, mulberry32 } from './noise';

export const FOG_COLOR = new THREE.Color('#c4d8ea');

/** Sky dome with gradient, sun glow and a time-of-day driven palette. */
export class Sky {
  readonly mesh: THREE.Mesh;
  readonly uniforms = {
    top: { value: new THREE.Color('#2a5590') },
    horizon: { value: new THREE.Color('#cfe2f1') },
    sunDir: { value: new THREE.Vector3(0, 1, 0) },
    sunColor: { value: new THREE.Color('#fff0da') },
    sunStrength: { value: 1 },
  };

  constructor() {
    const geo = new THREE.SphereGeometry(1500, 32, 16);
    const material = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: this.uniforms,
      vertexShader: /* glsl */ `
        varying vec3 vDir;
        void main() {
          vDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 top;
        uniform vec3 horizon;
        uniform vec3 sunDir;
        uniform vec3 sunColor;
        uniform float sunStrength;
        varying vec3 vDir;
        void main() {
          vec3 dir = normalize(vDir);
          float h = clamp(dir.y, 0.0, 1.0);
          vec3 col = mix(horizon, top, pow(h, 0.5));
          float d = max(dot(dir, normalize(sunDir)), 0.0);
          col += sunColor * (pow(d, 900.0) * 1.4 + pow(d, 12.0) * 0.22) * sunStrength;
          gl_FragColor = vec4(col, 1.0);
          #include <colorspace_fragment>
        }
      `,
    });
    this.mesh = new THREE.Mesh(geo, material);
    this.mesh.renderOrder = -2;
    this.mesh.frustumCulled = false;
  }
}

/** Star field on the upper hemisphere, faded in at night. */
export class Stars {
  readonly points: THREE.Points;
  private material: THREE.PointsMaterial;

  constructor(count = 700) {
    const rand = mulberry32(77);
    const pos = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const u = rand() * Math.PI * 2;
      const v = 0.08 + rand() * 0.92;
      const r = 1350;
      const y = Math.pow(v, 0.7);
      const rr = Math.sqrt(1 - y * y);
      pos[i * 3] = Math.cos(u) * rr * r;
      pos[i * 3 + 1] = y * r;
      pos[i * 3 + 2] = Math.sin(u) * rr * r;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.material = new THREE.PointsMaterial({ color: '#dfe8ff', size: 1.6, sizeAttenuation: false, transparent: true, opacity: 0, fog: false, depthWrite: false });
    this.points = new THREE.Points(geo, this.material);
    this.points.renderOrder = -1;
    this.points.frustumCulled = false;
  }

  setVisibility(v: number): void {
    this.material.opacity = v;
    this.points.visible = v > 0.01;
  }

  dispose(): void {
    this.points.geometry.dispose();
    this.material.dispose();
  }
}

function paintFaces(g: THREE.BufferGeometry, fn: (y: number) => THREE.Color): THREE.BufferGeometry {
  const ng = g.index ? g.toNonIndexed() : g;
  const pos = ng.getAttribute('position');
  const colors = new Float32Array(pos.count * 3);
  for (let f = 0; f < pos.count; f += 3) {
    const y = (pos.getY(f) + pos.getY(f + 1) + pos.getY(f + 2)) / 3;
    const c = fn(y);
    for (let k = 0; k < 3; k++) colors.set([c.r, c.g, c.b], (f + k) * 3);
  }
  ng.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  ng.deleteAttribute('uv');
  if (ng !== g) g.dispose();
  return ng;
}

/** Fir tree geometry with snow-dusted tiers (vertex coloured). */
function firGeometry(snowy: number, segments: number): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const green = new THREE.Color('#2d4b3c');
  const greenDark = new THREE.Color('#1f362b');
  const snow = new THREE.Color('#e9f1f7');
  const trunkColor = new THREE.Color('#4a3424');
  const trunk = new THREE.CylinderGeometry(0.12, 0.16, 0.8, 4, 1, true);
  trunk.translate(0, 0.4, 0);
  parts.push(paintFaces(trunk, () => trunkColor));
  const tiers = [
    { r: 1.05, h: 1.5, y: 1.25 },
    { r: 0.8, h: 1.3, y: 2.0 },
    { r: 0.52, h: 1.1, y: 2.7 },
  ];
  tiers.forEach((t, i) => {
    // open-ended: the cone bases are never visible from the camera
    const cone = new THREE.ConeGeometry(t.r, t.h, segments, 1, true);
    cone.translate(0, t.y, 0);
    const top = t.y + t.h / 2;
    parts.push(paintFaces(cone, (y) => (y > top - t.h * snowy ? snow : i % 2 ? greenDark : green)));
  });
  const merged = mergeGeometries(parts);
  parts.forEach((p) => p.dispose());
  merged.computeVertexNormals();
  return merged;
}

interface KeepOut {
  x: number;
  z: number;
  r: number;
}

function keepOuts(): KeepOut[] {
  const k: KeepOut[] = [
    { x: SPOTS.talstation.x, z: SPOTS.talstation.y, r: 13 },
    { x: SPOTS.kiosk.x, z: SPOTS.kiosk.y + 2, r: 9 },
    { x: SPOTS.ticket.x, z: SPOTS.ticket.y, r: 6 },
    { x: SPOTS.garage.x, z: SPOTS.garage.y, r: 8 },
    { x: SPOTS.church.x, z: SPOTS.church.y, r: 10 },
    { x: SPOTS.billboard.x, z: SPOTS.billboard.y, r: 6 },
    { x: CHAIRLIFT.bottom.x, z: CHAIRLIFT.bottom.y, r: 9 },
    { x: CHAIRLIFT.top.x, z: CHAIRLIFT.top.y, r: 10 },
    { x: TBAR.top.x + 2, z: TBAR.top.y - 1, r: 9 },
  ];
  // Phase 04 lift stations (valley and mountain)
  for (const l of [LARCH_LIFT, EXPRESS_LIFT, GONDOLA]) {
    const r = l === GONDOLA ? 13 : 10;
    k.push({ x: l.bottom.x, z: l.bottom.y, r }, { x: l.top.x, z: l.top.y, r });
  }
  for (const h of VILLAGE_HOUSES) k.push({ x: h.x, z: h.z, r: 9 * h.size });
  return k;
}

/** Can a tree / rock stand here? Shared by forest and rock placement. */
function isFree(x: number, z: number, keep: KeepOut[], margin = 0): boolean {
  if (distanceToAnyPiste(x, z) < 6.5 + margin) return false;
  if (distanceToLift(x, z, TBAR) < 4 + margin) return false;
  if (distanceToLift(x, z, CHAIRLIFT) < 5.5 + margin) return false;
  for (const l of [LARCH_LIFT, EXPRESS_LIFT, GONDOLA]) if (distanceToLift(x, z, l) < l.corridor + 3.5 + margin) return false;
  if (distanceToAnySite(x, z) < 4 + margin) return false;
  if (distanceToCatTrack(x, z) < 3.5 + margin) return false;
  if (distanceToRoad(x, z) < 6 + margin) return false;
  if (distanceToPath(x, z) < 2.5 + margin) return false;
  // parking lot (grows towards the road)
  if (x > 25 && x < 56 && z > 26 && z < 66) return false;
  // flags and marketing area
  if (x > -32 && x < -6 && z > 12 && z < 24) return false;
  for (const c of FUTURE_CORRIDORS) if (segDist(x, z, c.from.x, c.from.y, c.to.x, c.to.y) < 5) return false;
  return !keep.some((k) => (x - k.x) ** 2 + (z - k.z) ** 2 < k.r * k.r);
}

/**
 * Instanced spruce forest with varying density: dense stands in the forest
 * belt, sparse trees towards the tree line, open valley and village.
 * Two variants (lightly / heavily snow-laden) depending on altitude.
 */
export function buildForest(hf: HeightField, maxTrees: number, segments: number): THREE.Group {
  const group = new THREE.Group();
  const material = seasonize(new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.95 }), 'tree');
  const variants = [new THREE.InstancedMesh(firGeometry(0.3, segments), material, maxTrees), new THREE.InstancedMesh(firGeometry(0.55, segments), material, maxTrees)];
  const counts = [0, 0];
  const rand = mulberry32(7);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const s = new THREE.Vector3();
  const p = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);
  const keep = keepOuts();
  const half = WORLD_SIZE / 2 - 3;
  let attempts = 0;
  let placed = 0;
  while (placed < maxTrees && attempts < maxTrees * 40) {
    attempts++;
    const x = (rand() * 2 - 1) * half;
    const z = (rand() * 2 - 1) * half;
    const y = hf.heightAt(x, z);
    if (y > 44 || y < 0.4) continue;
    // forest density: large stands with clearings, thinning near the tree line
    const stands = fbm(x * 0.028, z * 0.028, 3, 11) * 0.5 + 0.5;
    const treeline = 1 - THREE.MathUtils.smoothstep(y, 30, 44);
    const valley = THREE.MathUtils.smoothstep(y, 0.4, 5);
    const density = (stands - 0.42) * 3.4 * treeline * (0.3 + 0.7 * valley);
    if (rand() > density) continue;
    if (hf.flatness(x, z, 2) < 0.66) continue;
    if (!isFree(x, z, keep)) continue;
    const variant = y > 22 + rand() * 10 ? 1 : 0;
    const scale = (0.75 + rand() * 0.8) * (y > 34 ? 0.8 : 1) + (y < 10 ? 0.25 : 0);
    p.set(x, y - 0.12, z);
    q.setFromAxisAngle(up, rand() * Math.PI * 2);
    s.set(scale, scale * (0.9 + rand() * 0.4), scale);
    m.compose(p, q, s);
    variants[variant].setMatrixAt(counts[variant]++, m);
    placed++;
  }
  variants.forEach((mesh, i) => {
    mesh.count = counts[i];
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
    group.add(mesh);
  });
  return group;
}

/** Boulders and rock outcrops on steep slopes above the forest. */
export function buildRocks(hf: HeightField, count: number): THREE.InstancedMesh {
  const geo = new THREE.IcosahedronGeometry(1, 0);
  const pos = geo.getAttribute('position');
  const r = mulberry32(3);
  for (let i = 0; i < pos.count; i++) {
    pos.setXYZ(i, pos.getX(i) * (0.8 + r() * 0.5), pos.getY(i) * (0.55 + r() * 0.3), pos.getZ(i) * (0.8 + r() * 0.5));
  }
  geo.computeVertexNormals();
  const mesh = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ color: '#59575a', flatShading: true, roughness: 0.95 }), count);
  const rand = mulberry32(19);
  const keep = keepOuts();
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const s = new THREE.Vector3();
  const e = new THREE.Euler();
  let placed = 0;
  let attempts = 0;
  const half = WORLD_SIZE / 2 - 4;
  while (placed < count && attempts < count * 60) {
    attempts++;
    const x = (rand() * 2 - 1) * half;
    const z = (rand() * 2 - 1) * half;
    const y = hf.heightAt(x, z);
    if (y < 34) continue;
    const flat = hf.flatness(x, z, 2);
    // only on steep ground, where the shader already shows bare rock
    if (flat > 0.8 || flat < 0.35) continue;
    if (!isFree(x, z, keep, 3)) continue;
    const size = 0.8 + rand() * 2.6;
    e.set(rand() * 0.4, rand() * Math.PI * 2, rand() * 0.4);
    q.setFromEuler(e);
    s.set(size * (1 + rand() * 0.6), size, size);
    m.compose(new THREE.Vector3(x, y - size * 0.2, z), q, s);
    mesh.setMatrixAt(placed++, m);
  }
  mesh.count = placed;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.instanceMatrix.needsUpdate = true;
  mesh.computeBoundingSphere();
  return mesh;
}
