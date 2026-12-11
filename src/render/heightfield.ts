import * as THREE from 'three';
import { seasonize } from './season';
import {
  distanceToAnyLift,
  distanceToAnyPiste,
  distanceToAnySite,
  distanceToCatTrack,
  distanceToLift,
  distanceToPath,
  distanceToRoad,
  CHAIRLIFT,
  HORIZON_RADIUS,
  naturalHeight,
  terrainHeight,
  TBAR,
  WORLD_SIZE,
} from './layout';
import { fbm } from './noise';

/**
 * Sampled terrain grid. The terrain mesh is built from exactly this grid and
 * heightAt() interpolates with the same triangle split, so objects placed on
 * the ground sit exactly on the rendered surface.
 */
export class HeightField {
  readonly heights: Float32Array;
  readonly n: number;
  readonly cell: number;
  readonly half = WORLD_SIZE / 2;

  constructor(readonly segments: number) {
    this.n = segments + 1;
    this.cell = WORLD_SIZE / segments;
    this.heights = new Float32Array(this.n * this.n);
    for (let iz = 0; iz < this.n; iz++) {
      for (let ix = 0; ix < this.n; ix++) {
        const x = ix * this.cell - this.half;
        const z = iz * this.cell - this.half;
        this.heights[iz * this.n + ix] = terrainHeight(x, z);
      }
    }
  }

  private h(ix: number, iz: number): number {
    const cx = Math.min(this.n - 1, Math.max(0, ix));
    const cz = Math.min(this.n - 1, Math.max(0, iz));
    return this.heights[cz * this.n + cx];
  }

  heightAt(x: number, z: number): number {
    const fx = (x + this.half) / this.cell;
    const fz = (z + this.half) / this.cell;
    const ix = Math.floor(fx);
    const iz = Math.floor(fz);
    const u = fx - ix;
    const v = fz - iz;
    const ha = this.h(ix, iz);
    const hb = this.h(ix, iz + 1);
    const hc = this.h(ix + 1, iz + 1);
    const hd = this.h(ix + 1, iz);
    if (u + v <= 1) return ha + (hd - ha) * u + (hb - ha) * v;
    return hc + (hb - hc) * (1 - u) + (hd - hc) * (1 - v);
  }

  /** Approximate surface normal y component (1 = flat). */
  flatness(x: number, z: number, e = this.cell): number {
    const dx = (this.heightAt(x + e, z) - this.heightAt(x - e, z)) / (2 * e);
    const dz = (this.heightAt(x, z + e) - this.heightAt(x, z - e)) / (2 * e);
    return 1 / Math.sqrt(1 + dx * dx + dz * dz);
  }

  /**
   * Indexed, smooth-shaded terrain. Vertex colours carry the snow tint, the
   * attribute `rockAllow` tells the shader where bare rock may show (never on
   * pistes, roads or building pads).
   */
  buildGeometry(): THREE.BufferGeometry {
    const n = this.n;
    const pos = new Float32Array(n * n * 3);
    const col = new Float32Array(n * n * 3);
    const rock = new Float32Array(n * n);
    const c = new THREE.Color();
    for (let iz = 0; iz < n; iz++) {
      for (let ix = 0; ix < n; ix++) {
        const i = iz * n + ix;
        const x = ix * this.cell - this.half;
        const z = iz * this.cell - this.half;
        const y = this.heights[i];
        pos[i * 3] = x;
        pos[i * 3 + 1] = y;
        pos[i * 3 + 2] = z;
        snowTint(x, y, z, c);
        // trampled paths and cleared roads are slightly darker / greyer
        const path = distanceToPath(x, z);
        if (path < 2.2) c.lerp(PATH_COLOR, 0.55 * (1 - path / 2.2));
        const road = distanceToRoad(x, z);
        if (road < 5) c.lerp(VERGE_COLOR, 0.5 * (1 - road / 5));
        col[i * 3] = c.r;
        col[i * 3 + 1] = c.g;
        col[i * 3 + 2] = c.b;
        rock[i] = rockAllowance(x, z, y);
      }
    }
    const index: number[] = [];
    const seg = this.segments;
    for (let iz = 0; iz < seg; iz++) {
      for (let ix = 0; ix < seg; ix++) {
        const a = iz * n + ix;
        const b = (iz + 1) * n + ix;
        const cc = (iz + 1) * n + ix + 1;
        const d = iz * n + ix + 1;
        index.push(a, b, d, b, cc, d);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    geo.setAttribute('rockAllow', new THREE.BufferAttribute(rock, 1));
    geo.setIndex(index);
    geo.computeVertexNormals();
    geo.computeBoundingSphere();
    return geo;
  }

  /**
   * Horizon ring: starts exactly at the boundary vertices of the playable
   * square (no cracks) and extends to HORIZON_RADIUS with growing steps.
   */
  buildHorizonGeometry(radialSteps: number, stride = 1): THREE.BufferGeometry {
    const seg = this.segments;
    const boundary: [number, number, number][] = []; // x, z, y
    const push = (ix: number, iz: number) => boundary.push([ix * this.cell - this.half, iz * this.cell - this.half, this.h(ix, iz)]);
    // counter-clockwise walk around the square (seen from above)
    for (let ix = 0; ix < seg; ix += stride) push(ix, 0);
    for (let iz = 0; iz < seg; iz += stride) push(seg, iz);
    for (let ix = seg; ix > 0; ix -= stride) push(ix, seg);
    for (let iz = seg; iz > 0; iz -= stride) push(0, iz);
    const count = boundary.length;
    const rows = radialSteps + 1;
    const pos = new Float32Array(count * rows * 3);
    const col = new Float32Array(count * rows * 3);
    const rock = new Float32Array(count * rows);
    const c = new THREE.Color();
    for (let i = 0; i < count; i++) {
      const [bx, bz, by] = boundary[i];
      const angle = Math.atan2(bz, bx);
      const r0 = Math.hypot(bx, bz);
      for (let j = 0; j < rows; j++) {
        const k = (i * rows + j) * 3;
        let x = bx;
        let z = bz;
        let y = by;
        if (j > 0) {
          const t = Math.pow(j / radialSteps, 1.7);
          const r = r0 + (HORIZON_RADIUS - r0) * t;
          x = Math.cos(angle) * r;
          z = Math.sin(angle) * r;
          y = naturalHeight(x, z) - 0.4 * j;
        }
        pos[k] = x;
        pos[k + 1] = y;
        pos[k + 2] = z;
        snowTint(x, y, z, c);
        col[k] = c.r;
        col[k + 1] = c.g;
        col[k + 2] = c.b;
        rock[i * rows + j] = 1;
      }
    }
    const index: number[] = [];
    for (let i = 0; i < count; i++) {
      const i2 = (i + 1) % count;
      for (let j = 0; j < radialSteps; j++) {
        const a = i * rows + j;
        const b = i2 * rows + j;
        const cc = i2 * rows + j + 1;
        const d = i * rows + j + 1;
        index.push(a, d, b, b, d, cc);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    geo.setAttribute('rockAllow', new THREE.BufferAttribute(rock, 1));
    geo.setIndex(index);
    geo.computeVertexNormals();
    // make sure the faces point up
    const normals = geo.getAttribute('normal');
    let up = 0;
    for (let i = 0; i < normals.count; i += 97) up += normals.getY(i);
    if (up < 0) {
      for (let i = 0; i < index.length; i += 3) {
        const t = index[i + 1];
        index[i + 1] = index[i + 2];
        index[i + 2] = t;
      }
      geo.setIndex(index);
      geo.computeVertexNormals();
    }
    geo.computeBoundingSphere();
    return geo;
  }
}

const SNOW = new THREE.Color('#eef3f9');
const SNOW_WIND = new THREE.Color('#dde7f2');
const SNOW_WARM = new THREE.Color('#f6f4ef');
const GLACIER = new THREE.Color('#cfe4f3');
const FOREST_FLOOR = new THREE.Color('#c9d3dd');
const PATH_COLOR = new THREE.Color('#d2d4d4');
const VERGE_COLOR = new THREE.Color('#c3c8cc');

/** Base snow colour: wind-blown patches, warm valley snow, glacier ice. */
function snowTint(x: number, y: number, z: number, out: THREE.Color): THREE.Color {
  const n = fbm(x * 0.03, z * 0.03, 3, 51) * 0.5 + 0.5;
  out.copy(SNOW).lerp(SNOW_WIND, Math.max(0, n - 0.45) * 0.9);
  if (y < 6) out.lerp(SNOW_WARM, (1 - y / 6) * 0.6);
  // shaded forest belt (between valley and tree line) reads darker
  const belt = Math.max(0, 1 - Math.abs(y - 18) / 14);
  const forest = Math.max(0, fbm(x * 0.045, z * 0.045, 3, 11));
  out.lerp(FOREST_FLOOR, belt * forest * 0.55);
  // Gletscherhorn glacier
  const g = Math.max(0, 1 - Math.hypot(x + 92, z + 92) / 55) * Math.min(1, Math.max(0, (y - 62) / 20));
  out.lerp(GLACIER, g * 0.8);
  return out;
}

/** Where may bare rock appear? 0 on pistes, corridors, pads, roads; 1 in the wild. */
function rockAllowance(x: number, z: number, y: number): number {
  if (y < 3) return 0;
  const piste = distanceToAnyPiste(x, z) - 4;
  const lift = Math.min(distanceToLift(x, z, TBAR), distanceToLift(x, z, CHAIRLIFT), distanceToCatTrack(x, z)) - 2;
  const d = Math.min(piste, lift, distanceToAnyLift(x, z) - 1, distanceToAnySite(x, z) - 2);
  return Math.min(1, Math.max(0, d / 8));
}

/**
 * Terrain material: smooth-shaded vertex colours; bare rock is blended in per
 * pixel from the slope of the interpolated normal, with noise-broken edges and
 * strata bands. This removes the blocky "pixel" look of per-face colouring.
 */
export function createTerrainMaterial(): THREE.MeshStandardMaterial {
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.93, metalness: 0 });
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        attribute float rockAllow;
        varying float vRockAllow;
        varying vec3 vAeWorld;
        varying vec3 vAeNormal;`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vRockAllow = rockAllow;
        vAeWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;
        vAeNormal = normalize(mat3(modelMatrix) * objectNormal);`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying float vRockAllow;
        varying vec3 vAeWorld;
        varying vec3 vAeNormal;
        float aeHash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
        float aeNoise(vec2 p) {
          vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);
          float a = aeHash(i); float b = aeHash(i + vec2(1.0, 0.0));
          float c = aeHash(i + vec2(0.0, 1.0)); float d = aeHash(i + vec2(1.0, 1.0));
          return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
        }`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        {
          float slope = 1.0 - clamp(normalize(vAeNormal).y, 0.0, 1.0);
          float n = aeNoise(vAeWorld.xz * 0.07) * 0.5 + aeNoise(vAeWorld.xz * 0.23 + 7.0) * 0.3 + aeNoise(vAeWorld.xz * 0.9) * 0.2;
          // only the steepest faces shed their snow
          float start = 0.33 + (n - 0.5) * 0.18;
          float rockMask = smoothstep(start, start + 0.07, slope) * vRockAllow;
          rockMask *= smoothstep(3.0, 12.0, vAeWorld.y);
          // snow clings to ledges and gullies: bright streaks break up the rock
          float streak = aeNoise(vec2(vAeWorld.x * 0.5, vAeWorld.y * 1.6 + vAeWorld.z * 0.5));
          rockMask *= 1.0 - smoothstep(0.62, 0.8, n * 0.6 + streak * 0.4) * 0.8;
          float band = sin(vAeWorld.y * 0.42 + n * 6.0) * 0.5 + 0.5;
          vec3 rockCol = mix(vec3(0.19, 0.2, 0.23), vec3(0.34, 0.34, 0.36), band * 0.25 + n * 0.75);
          diffuseColor.rgb = mix(diffuseColor.rgb, rockCol, rockMask);
        }`,
      );
  };
  material.customProgramCacheKey = () => 'ae-terrain-v2';
  return seasonize(material, 'terrain');
}
