import * as THREE from 'three';
import { seasonize } from './season';
import type { HeightField } from './heightfield';
import { pisteCurve, type PisteLayout } from './layout';
import { mat, PALETTE } from './materials';
import { mergeStatic } from './merge';
import { box, lampMaterial } from './parts';
import { Polyline } from './path';

/**
 * Groomed snow: a slightly cooler, denser white than the surrounding powder,
 * clear corduroy lines and a coloured edge band in the piste colour (blue,
 * green) so pistes read clearly even in the zoomed-out overview on phones.
 */
function corduroyTexture(strength: number, edge: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 64;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#e4edf7';
    ctx.fillRect(0, 0, 128, 64);
    ctx.fillStyle = `rgba(120, 160, 205, ${0.22 + strength * 0.3})`;
    for (let i = 0; i < 64; i += 4) ctx.fillRect(12, i, 104, 2);
    // coloured edge band (piste colour), fading into the snow
    for (const [x0, x1] of [
      [0, 12],
      [128, 116],
    ] as const) {
      const grad = ctx.createLinearGradient(x0, 0, x1, 0);
      grad.addColorStop(0, edge);
      grad.addColorStop(0.35, edge);
      grad.addColorStop(1, 'rgba(228,237,247,0)');
      ctx.globalAlpha = 0.85;
      ctx.fillStyle = grad;
      ctx.fillRect(Math.min(x0, x1), 0, 12, 64);
      ctx.globalAlpha = 1;
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/**
 * A piste: a ribbon that follows the terrain, coloured edge markers,
 * floodlight masts and an arc-length parametrised centre line that skiers
 * and groomers follow.
 */
export class Piste {
  readonly group = new THREE.Group();
  readonly center: Polyline; // ground-level centre line, top → bottom
  readonly width: number;
  /** Lamp head positions (for the night glow layer). */
  readonly lamps: THREE.Vector3[] = [];
  private material: THREE.MeshStandardMaterial;
  private texture: THREE.CanvasTexture;
  private normals: THREE.Vector2[] = [];
  private slopes: number[] = [];

  constructor(private hf: HeightField, readonly layout: PisteLayout, floodlights: boolean) {
    this.width = layout.width;
    const curve = pisteCurve(layout);
    const samples = Math.round(curve.getLength() / 0.9);
    const pts = curve.getSpacedPoints(samples);
    const centre: THREE.Vector3[] = [];
    for (let i = 0; i <= samples; i++) {
      const p = pts[i];
      const prev = pts[Math.max(0, i - 1)];
      const next = pts[Math.min(samples, i + 1)];
      const t = new THREE.Vector2(next.x - prev.x, next.z - prev.z).normalize();
      this.normals.push(new THREE.Vector2(-t.y, t.x));
      centre.push(new THREE.Vector3(p.x, hf.heightAt(p.x, p.z), p.z));
    }
    this.center = new Polyline(centre);
    for (let i = 0; i < centre.length; i++) {
      const a = centre[Math.max(0, i - 2)];
      const b = centre[Math.min(centre.length - 1, i + 2)];
      const run = Math.hypot(b.x - a.x, b.z - a.z) || 1;
      this.slopes.push(Math.max(0, (a.y - b.y) / run));
    }

    this.texture = corduroyTexture(0, layout.marker);
    this.material = new THREE.MeshStandardMaterial({
      map: this.texture,
      roughness: 0.6,
      emissive: new THREE.Color('#ffffff'),
      emissiveIntensity: 0.04,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -4,
    });
    this.material.userData.owned = true;
    seasonize(this.material, 'ground');
    const mesh = new THREE.Mesh(this.buildRibbon(pts), this.material);
    mesh.receiveShadow = true;
    this.group.add(mesh);
    this.group.add(this.buildMarkers(pts));
    if (floodlights) this.group.add(this.buildFloodlights(pts));
  }

  private widthAt(i: number, count: number): number {
    // beginner piste widens at the bottom where beginners gather
    const t = i / count;
    if (this.layout.id === 'beginner') return this.width * (1 + 0.25 * Math.max(0, (t - 0.75) * 4));
    return this.width * (1 + 0.15 * Math.sin(t * 9));
  }

  private buildRibbon(pts: THREE.Vector3[]): THREE.BufferGeometry {
    const across = 8;
    const positions: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];
    let along = 0;
    for (let i = 0; i < pts.length; i++) {
      if (i > 0) along += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z);
      const n = this.normals[i];
      const width = this.widthAt(i, pts.length);
      for (let j = 0; j <= across; j++) {
        const o = (j / across - 0.5) * width;
        const x = pts[i].x + n.x * o;
        const z = pts[i].z + n.y * o;
        positions.push(x, this.hf.heightAt(x, z) + 0.12, z);
        uvs.push(j / across, along / 3);
      }
    }
    const row = across + 1;
    for (let i = 0; i < pts.length - 1; i++) {
      for (let j = 0; j < across; j++) {
        const a = i * row + j;
        const b = a + row;
        indices.push(a, a + 1, b, b, a + 1, b + 1);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return geo;
  }

  private buildMarkers(pts: THREE.Vector3[]): THREE.InstancedMesh {
    // piste poles: thick enough to read in the overview on a phone
    const geo = new THREE.CylinderGeometry(0.12, 0.12, 2.2, 5);
    geo.translate(0, 1.1, 0);
    const mesh = new THREE.InstancedMesh(geo, mat(this.layout.marker), 140);
    const m = new THREE.Matrix4();
    let n = 0;
    for (let i = 4; i < pts.length - 4 && n < 138; i += 8) {
      for (const side of [-1, 1]) {
        const nn = this.normals[i];
        const o = side * (this.widthAt(i, pts.length) / 2 + 0.5);
        const x = pts[i].x + nn.x * o;
        const z = pts[i].z + nn.y * o;
        m.makeTranslation(x, this.hf.heightAt(x, z), z);
        mesh.setMatrixAt(n++, m);
      }
    }
    mesh.count = n;
    mesh.castShadow = true;
    return mesh;
  }

  /** Floodlight masts for night skiing along one side of the piste. */
  private buildFloodlights(pts: THREE.Vector3[]): THREE.Group {
    const g = new THREE.Group();
    const step = Math.round(22 / 0.9);
    for (let i = Math.round(step / 2); i < pts.length - 4; i += step) {
      const nn = this.normals[i];
      const o = (this.widthAt(i, pts.length) / 2 + 2.2) * (i % 2 ? 1 : -1);
      const x = pts[i].x + nn.x * o;
      const z = pts[i].z + nn.y * o;
      const y = this.hf.heightAt(x, z);
      g.add(box(0.18, 7, 0.18, PALETTE.steelDark, x, y + 3.5, z));
      const head = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.25, 0.4), lampMaterial());
      head.position.set(x - nn.x * Math.sign(o) * 0.3, y + 7, z - nn.y * Math.sign(o) * 0.3);
      g.add(head);
      this.lamps.push(head.position.clone());
    }
    return mergeStatic(g);
  }

  /** Lateral normal (x,z) at a distance along the centre line. */
  normalAt(d: number, out: THREE.Vector2): THREE.Vector2 {
    const t = Math.min(1, Math.max(0, d / this.center.length));
    const i = Math.round(t * (this.normals.length - 1));
    return out.copy(this.normals[i]);
  }

  /** Gradient (drop per metre) at distance d. */
  slopeAt(d: number): number {
    const t = Math.min(1, Math.max(0, d / this.center.length));
    return this.slopes[Math.round(t * (this.slopes.length - 1))];
  }

  /** Usable half width at distance d (for skier turns). */
  halfWidthAt(d: number): number {
    const t = Math.min(1, Math.max(0, d / this.center.length));
    return this.widthAt(Math.round(t * this.normals.length), this.normals.length) / 2;
  }

  /** Grooming level changes the corduroy contrast. */
  setGrooming(level: number): void {
    const old = this.texture;
    this.texture = corduroyTexture(Math.min(1, level / 4), this.layout.marker);
    this.material.map = this.texture;
    this.material.needsUpdate = true;
    old.dispose();
  }

  /** Floodlit at night: the ribbon brightens slightly. */
  setNight(night: number): void {
    this.material.emissiveIntensity = 0.04 + night * 0.17;
  }

  dispose(): void {
    this.texture.dispose();
    this.material.dispose();
  }
}
