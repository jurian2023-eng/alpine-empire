import * as THREE from 'three';
import type { HeightField } from './heightfield';
import { pisteCenterCurve, PISTE_WIDTH } from './layout';
import { mat } from './materials';
import { Polyline } from './path';

/** Corduroy texture for groomed snow. */
function corduroyTexture(strength: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 64;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, 128, 64);
    ctx.fillStyle = `rgba(140, 175, 215, ${0.12 + strength * 0.25})`;
    for (let i = 0; i < 64; i += 4) ctx.fillRect(6, i, 116, 2);
    // soft edges where groomed snow meets powder
    ctx.fillStyle = 'rgba(120, 155, 200, 0.35)';
    ctx.fillRect(0, 0, 4, 64);
    ctx.fillRect(124, 0, 4, 64);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * The beginner piste: a ribbon that follows the terrain, edge markers and
 * an arc-length parametrised centre line that skiers and the groomer follow.
 */
export class Piste {
  readonly group = new THREE.Group();
  readonly center: Polyline; // ground-level centre line, top → bottom
  private material: THREE.MeshStandardMaterial;
  private texture: THREE.CanvasTexture;
  private normals: THREE.Vector2[] = [];

  constructor(private hf: HeightField) {
    const curve = pisteCenterCurve();
    const samples = 140;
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

    this.texture = corduroyTexture(0);
    this.material = new THREE.MeshStandardMaterial({
      map: this.texture,
      roughness: 0.6,
      emissive: new THREE.Color('#ffffff'),
      emissiveIntensity: 0.08,
      flatShading: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -4,
    });
    const mesh = new THREE.Mesh(this.buildRibbon(pts), this.material);
    mesh.receiveShadow = true;
    this.group.add(mesh);
    this.group.add(this.buildMarkers(pts));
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
      // slightly wider at the bottom where beginners gather
      const width = PISTE_WIDTH * (1 + 0.25 * Math.max(0, (i / pts.length - 0.75) * 4));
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
    const geo = new THREE.CylinderGeometry(0.06, 0.06, 1.4, 5);
    geo.translate(0, 0.7, 0);
    const mesh = new THREE.InstancedMesh(geo, mat('#2f6fd6'), 80);
    const m = new THREE.Matrix4();
    let n = 0;
    for (let i = 4; i < pts.length - 4 && n < 78; i += 7) {
      for (const side of [-1, 1]) {
        const nn = this.normals[i];
        const o = side * (PISTE_WIDTH / 2 + 0.5);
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

  /** Lateral normal (x,z) at a distance along the centre line. */
  normalAt(d: number, out: THREE.Vector2): THREE.Vector2 {
    const t = Math.min(1, Math.max(0, d / this.center.length));
    const i = Math.round(t * (this.normals.length - 1));
    return out.copy(this.normals[i]);
  }

  /** Grooming level changes the corduroy contrast. */
  setGrooming(level: number): void {
    const old = this.texture;
    this.texture = corduroyTexture(Math.min(1, level / 4));
    this.material.map = this.texture;
    this.material.needsUpdate = true;
    old.dispose();
  }

  dispose(): void {
    this.texture.dispose();
    this.material.dispose();
  }
}
