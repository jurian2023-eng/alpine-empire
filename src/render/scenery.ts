import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { HeightField } from './heightfield';
import { distanceToLift, distanceToPiste, PISTE_WIDTH, SPOTS, WORLD_SIZE } from './layout';
import { mulberry32, fbm } from './noise';

export const SKY_TOP = new THREE.Color('#2a5590');
export const SKY_HORIZON = new THREE.Color('#cfe2f1');
export const FOG_COLOR = new THREE.Color('#c4d8ea');

export function buildSky(): THREE.Mesh {
  const geo = new THREE.SphereGeometry(600, 32, 16);
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      top: { value: SKY_TOP },
      horizon: { value: SKY_HORIZON },
    },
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
      varying vec3 vDir;
      void main() {
        float h = clamp(vDir.y, 0.0, 1.0);
        vec3 col = mix(horizon, top, pow(h, 0.55));
        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
      }
    `,
  });
  const mesh = new THREE.Mesh(geo, material);
  mesh.renderOrder = -1;
  return mesh;
}

/** Ring of low-poly background peaks fading into the haze. */
export function buildDistantPeaks(count: number): THREE.Mesh {
  const rand = mulberry32(42);
  const geos: THREE.BufferGeometry[] = [];
  const rock = new THREE.Color('#8494a8');
  const snow = new THREE.Color('#f1f5fa');
  for (let i = 0; i < count; i++) {
    const angle = (i / count) * Math.PI * 2 + rand() * 0.15;
    const radius = 190 + rand() * 110;
    const height = 55 + rand() * 85;
    const r = 34 + rand() * 34;
    const g = new THREE.ConeGeometry(r, height, 6 + Math.floor(rand() * 3), 4).toNonIndexed();
    const pos = g.getAttribute('position');
    const colors = new Float32Array(pos.count * 3);
    for (let v = 0; v < pos.count; v++) {
      const y = pos.getY(v);
      const t = (y + height / 2) / height;
      if (t > 0.05 && t < 0.98) {
        pos.setX(v, pos.getX(v) * (0.85 + rand() * 0.3));
        pos.setZ(v, pos.getZ(v) * (0.85 + rand() * 0.3));
      }
    }
    // colour per face by height
    for (let f = 0; f < pos.count; f += 3) {
      const avg = (pos.getY(f) + pos.getY(f + 1) + pos.getY(f + 2)) / 3;
      const t = (avg + height / 2) / height;
      const c = t > 0.5 - rand() * 0.15 ? snow : rock;
      for (let k = 0; k < 3; k++) colors.set([c.r, c.g, c.b], (f + k) * 3);
    }
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    g.computeVertexNormals();
    g.translate(Math.cos(angle) * radius, height / 2 - 8, Math.sin(angle) * radius - 30);
    geos.push(g);
  }
  const merged = mergeGeometries(geos);
  geos.forEach((g) => g.dispose());
  const mesh = new THREE.Mesh(merged, new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 1 }));
  return mesh;
}

/** Fir tree geometry with snow-dusted tiers (vertex coloured). */
function firGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const green = new THREE.Color('#2d4b3c');
  const greenDark = new THREE.Color('#223a2f');
  const snow = new THREE.Color('#e9f1f7');
  const trunkColor = new THREE.Color('#4a3424');
  const paint = (g: THREE.BufferGeometry, fn: (y: number) => THREE.Color) => {
    const ng = g.toNonIndexed();
    const pos = ng.getAttribute('position');
    const colors = new Float32Array(pos.count * 3);
    for (let f = 0; f < pos.count; f += 3) {
      const y = (pos.getY(f) + pos.getY(f + 1) + pos.getY(f + 2)) / 3;
      const c = fn(y);
      for (let k = 0; k < 3; k++) colors.set([c.r, c.g, c.b], (f + k) * 3);
    }
    ng.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    g.dispose();
    return ng;
  };
  const trunk = new THREE.CylinderGeometry(0.12, 0.16, 0.8, 5);
  trunk.translate(0, 0.4, 0);
  parts.push(paint(trunk, () => trunkColor));
  const tiers = [
    { r: 1.05, h: 1.5, y: 1.25 },
    { r: 0.8, h: 1.3, y: 2.0 },
    { r: 0.52, h: 1.1, y: 2.7 },
  ];
  tiers.forEach((t, i) => {
    const cone = new THREE.ConeGeometry(t.r, t.h, 7);
    cone.translate(0, t.y, 0);
    const top = t.y + t.h / 2;
    parts.push(paint(cone, (y) => (y > top - t.h * 0.32 ? snow : i % 2 ? greenDark : green)));
  });
  const merged = mergeGeometries(parts);
  parts.forEach((p) => p.dispose());
  merged.computeVertexNormals();
  return merged;
}

/** Instanced forest that avoids piste, lift line, buildings and rocks. */
export function buildForest(hf: HeightField, maxTrees: number): THREE.InstancedMesh {
  const geo = firGeometry();
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.95 });
  const mesh = new THREE.InstancedMesh(geo, material, maxTrees);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  const rand = mulberry32(7);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const s = new THREE.Vector3();
  const p = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);
  const keepOut = [
    { x: SPOTS.talstation.x, z: SPOTS.talstation.y, r: 10 },
    { x: SPOTS.kiosk.x, z: SPOTS.kiosk.y + 2, r: 8 },
    { x: SPOTS.ticket.x, z: SPOTS.ticket.y, r: 5 },
    { x: SPOTS.flags.x + 6, z: SPOTS.flags.y, r: 8 },
  ];
  const half = WORLD_SIZE / 2 - 4;
  let placed = 0;
  let attempts = 0;
  while (placed < maxTrees && attempts < maxTrees * 30) {
    attempts++;
    const x = (rand() * 2 - 1) * half;
    const z = (rand() * 2 - 1) * half;
    const y = hf.heightAt(x, z);
    if (y > 17 || y < -2) continue;
    if (z > 44) continue; // keep the foreground open
    const cluster = fbm(x * 0.045, z * 0.045, 3, 11);
    if (cluster < 0.04 + (y > 14 ? 0.2 : 0)) continue;
    if (hf.flatness(x, z) < 0.68) continue;
    if (distanceToPiste(x, z) < PISTE_WIDTH / 2 + 2.4) continue;
    if (distanceToLift(x, z) < 4) continue;
    if (keepOut.some((k) => (x - k.x) ** 2 + (z - k.z) ** 2 < k.r * k.r)) continue;
    // parking lot and road corridor
    if (x > 10 && x < 46 && z > 14 && z < 38) continue;
    if (x > 40 && z > 18 && z < 30) continue;
    if (x > -30 && x < -6 && z > 12 && z < 24) continue;
    // valley floor near the stations stays open
    if (z > 11 && x > -24 && x < 24) continue;
    const scale = 0.75 + rand() * 0.75 + (y < 8 ? 0.2 : 0);
    p.set(x, y - 0.1, z);
    q.setFromAxisAngle(up, rand() * Math.PI * 2);
    s.set(scale, scale * (0.9 + rand() * 0.35), scale);
    m.compose(p, q, s);
    mesh.setMatrixAt(placed++, m);
  }
  mesh.count = placed;
  mesh.instanceMatrix.needsUpdate = true;
  mesh.computeBoundingSphere();
  return mesh;
}
