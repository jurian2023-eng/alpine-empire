import * as THREE from 'three';
import { terrainHeight, WORLD_SIZE } from './layout';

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
  flatness(x: number, z: number): number {
    const e = this.cell;
    const dx = (this.heightAt(x + e, z) - this.heightAt(x - e, z)) / (2 * e);
    const dz = (this.heightAt(x, z + e) - this.heightAt(x, z - e)) / (2 * e);
    return 1 / Math.sqrt(1 + dx * dx + dz * dz);
  }

  /** Slope over a wider footprint (≈3 cells) for colour classification. */
  private smoothFlatness(x: number, z: number): number {
    const e = this.cell * 1.6;
    const dx = (this.heightAt(x + e, z) - this.heightAt(x - e, z)) / (2 * e);
    const dz = (this.heightAt(x, z + e) - this.heightAt(x, z - e)) / (2 * e);
    return 1 / Math.sqrt(1 + dx * dx + dz * dz);
  }

  /** Non-indexed, flat-shaded low-poly terrain with per-face colours. */
  buildGeometry(): THREE.BufferGeometry {
    const seg = this.segments;
    const tris = seg * seg * 2;
    const pos = new Float32Array(tris * 9);
    const col = new Float32Array(tris * 9);
    const snow = new THREE.Color('#e8eff7');
    const snowShade = new THREE.Color('#d3dfec');
    const valleySnow = new THREE.Color('#edf2f7');
    const rock = new THREE.Color('#646d79');
    const darkRock = new THREE.Color('#4a515b');
    const tmp = new THREE.Color();
    const a = new THREE.Vector3();
    const b = new THREE.Vector3();
    const c = new THREE.Vector3();
    const ab = new THREE.Vector3();
    const ac = new THREE.Vector3();
    let p = 0;

    const pushTri = (ax: number, az: number, bx: number, bz: number, cx: number, cz: number, ha: number, hb: number, hc: number) => {
      a.set(ax, ha, az);
      b.set(bx, hb, bz);
      c.set(cx, hc, cz);
      ab.subVectors(b, a);
      ac.subVectors(c, a);
      const normal = ac.cross(ab).normalize();
      if (normal.y < 0) normal.negate();
      const height = (ha + hb + hc) / 3;
      const mx = (ax + bx + cx) / 3;
      const mz = (az + bz + cz) / 3;
      // classify by the smoothed slope so colours form coherent patches
      const ny = Math.min(normal.y, this.smoothFlatness(mx, mz) + 0.04);
      const jitter = 0.5 + 0.5 * Math.sin(mx * 0.37 + Math.cos(mz * 0.29) * 2.1);
      if (ny < 0.5 && height > 9) tmp.copy(darkRock).lerp(rock, Math.abs(jitter) * 0.6);
      else if (ny < 0.62 && height > 12) tmp.copy(rock).lerp(snowShade, 0.3 + Math.abs(jitter) * 0.3);
      else if (height < 1.6) tmp.copy(valleySnow);
      else tmp.copy(snow).lerp(snowShade, Math.min(0.85, (1 - ny) * 1.6) + Math.abs(jitter) * 0.04);
      for (const v of [a, b, c]) {
        pos[p] = v.x;
        pos[p + 1] = v.y;
        pos[p + 2] = v.z;
        col[p] = tmp.r;
        col[p + 1] = tmp.g;
        col[p + 2] = tmp.b;
        p += 3;
      }
    };

    for (let iz = 0; iz < seg; iz++) {
      for (let ix = 0; ix < seg; ix++) {
        const x0 = ix * this.cell - this.half;
        const z0 = iz * this.cell - this.half;
        const x1 = x0 + this.cell;
        const z1 = z0 + this.cell;
        const ha = this.h(ix, iz);
        const hb = this.h(ix, iz + 1);
        const hc = this.h(ix + 1, iz + 1);
        const hd = this.h(ix + 1, iz);
        pushTri(x0, z0, x0, z1, x1, z0, ha, hb, hd);
        pushTri(x0, z1, x1, z1, x1, z0, hb, hc, hd);
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    geo.computeVertexNormals();
    return geo;
  }
}
