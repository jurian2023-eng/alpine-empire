import * as THREE from 'three';
import type { CannonNozzle } from './vehicles';
import { mulberry32 } from './noise';

function flakeTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 32;
  c.height = 32;
  const ctx = c.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(16, 16, 0, 16, 16, 16);
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(0.5, 'rgba(255,255,255,0.7)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 32, 32);
  }
  return new THREE.CanvasTexture(c);
}

/** Gentle falling snow around the camera target. */
export class Snowfall {
  readonly points: THREE.Points;
  private velocities: Float32Array;
  private rand = mulberry32(5);
  private readonly size = new THREE.Vector3(110, 60, 110);
  private texture = flakeTexture();

  constructor(count: number) {
    const pos = new Float32Array(count * 3);
    this.velocities = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      pos[i * 3] = (this.rand() - 0.5) * this.size.x;
      pos[i * 3 + 1] = this.rand() * this.size.y;
      pos[i * 3 + 2] = (this.rand() - 0.5) * this.size.z;
      this.velocities[i] = 1.2 + this.rand() * 1.6;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const material = new THREE.PointsMaterial({
      size: 0.35,
      map: this.texture,
      transparent: true,
      depthWrite: false,
      opacity: 0.9,
      sizeAttenuation: true,
    });
    this.points = new THREE.Points(geo, material);
    this.points.frustumCulled = false;
  }

  /** Snow drifts slowly; rain falls fast as thin bluish streaks (Phase 06). */
  setPrecip(kind: 'snow' | 'rain', wind: number): void {
    const m = this.points.material as THREE.PointsMaterial;
    this.rain = kind === 'rain';
    this.wind = wind;
    m.size = this.rain ? 0.3 : 0.6;
    m.opacity = this.rain ? 0.6 : 0.95;
    m.color.set(this.rain ? '#8ea3b6' : '#ffffff');
  }

  private rain = false;
  private wind = 0;

  update(dt: number, time: number, intensity: number): void {
    const attr = this.points.geometry.getAttribute('position') as THREE.BufferAttribute;
    const arr = attr.array as Float32Array;
    const n = this.velocities.length;
    const active = Math.floor(n * Math.min(1, Math.max(0, intensity)));
    this.points.geometry.setDrawRange(0, active);
    for (let i = 0; i < active; i++) {
      const k = i * 3;
      arr[k + 1] -= this.velocities[i] * (this.rain ? 9 : 1) * dt;
      arr[k] += Math.sin(time * 0.7 + i) * 0.4 * dt + (0.35 + this.wind * (this.rain ? 6 : 9)) * dt;
      if (arr[k + 1] < -2) {
        arr[k + 1] = this.size.y;
        arr[k] = (this.rand() - 0.5) * this.size.x;
        arr[k + 2] = (this.rand() - 0.5) * this.size.z;
      }
      if (arr[k] > this.size.x / 2) arr[k] -= this.size.x;
    }
    attr.needsUpdate = true;
  }

  dispose(): void {
    this.points.geometry.dispose();
    (this.points.material as THREE.Material).dispose();
    this.texture.dispose();
  }
}

/** Particle spray of the snow cannons. */
export class CannonSpray {
  readonly points: THREE.Points;
  private nozzles: CannonNozzle[] = [];
  private vel: Float32Array;
  private life: Float32Array;
  private rand = mulberry32(17);
  private texture = flakeTexture();

  constructor(private count: number) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3), 3));
    this.vel = new Float32Array(count * 3);
    this.life = new Float32Array(count);
    const material = new THREE.PointsMaterial({
      size: 0.42,
      map: this.texture,
      transparent: true,
      depthWrite: false,
      opacity: 0.85,
      color: '#ffffff',
    });
    this.points = new THREE.Points(geo, material);
    this.points.frustumCulled = false;
    this.points.geometry.setDrawRange(0, 0);
  }

  setNozzles(nozzles: CannonNozzle[]): void {
    this.nozzles = nozzles;
    this.life.fill(0);
  }

  /** Phase 06: the cannons only spray while the simulation runs the machines. */
  active = true;

  update(dt: number): void {
    if (this.nozzles.length === 0 || !this.active) {
      this.points.geometry.setDrawRange(0, 0);
      return;
    }
    const attr = this.points.geometry.getAttribute('position') as THREE.BufferAttribute;
    const arr = attr.array as Float32Array;
    for (let i = 0; i < this.count; i++) {
      const k = i * 3;
      this.life[i] -= dt;
      if (this.life[i] <= 0) {
        const nz = this.nozzles[i % this.nozzles.length];
        arr[k] = nz.position.x;
        arr[k + 1] = nz.position.y;
        arr[k + 2] = nz.position.z;
        const spread = 0.35;
        this.vel[k] = (nz.direction.x + (this.rand() - 0.5) * spread) * 6;
        this.vel[k + 1] = (nz.direction.y + (this.rand() - 0.5) * spread) * 6;
        this.vel[k + 2] = (nz.direction.z + (this.rand() - 0.5) * spread) * 6;
        this.life[i] = 0.8 + this.rand() * 1.0;
        continue;
      }
      this.vel[k + 1] -= 4.5 * dt;
      this.vel[k] *= 1 - 0.8 * dt;
      this.vel[k + 2] *= 1 - 0.8 * dt;
      arr[k] += this.vel[k] * dt;
      arr[k + 1] += this.vel[k + 1] * dt;
      arr[k + 2] += this.vel[k + 2] * dt;
    }
    this.points.geometry.setDrawRange(0, this.count);
    attr.needsUpdate = true;
  }

  dispose(): void {
    this.points.geometry.dispose();
    (this.points.material as THREE.Material).dispose();
    this.texture.dispose();
  }
}

/** Soft additive halos around lamps, visible at dusk and night. One draw call. */
export class GlowLayer {
  readonly points: THREE.Points;
  private material: THREE.PointsMaterial;
  private texture = flakeTexture();

  constructor(positions: THREE.Vector3[]) {
    const pos = new Float32Array(Math.max(1, positions.length) * 3);
    positions.forEach((p, i) => pos.set([p.x, p.y, p.z], i * 3));
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setDrawRange(0, positions.length);
    this.material = new THREE.PointsMaterial({
      size: 3.2,
      map: this.texture,
      color: '#ffcf86',
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      sizeAttenuation: true,
      fog: false,
    });
    this.points = new THREE.Points(geo, this.material);
    this.points.frustumCulled = false;
    this.points.visible = false;
  }

  setNight(night: number): void {
    this.material.opacity = Math.max(0, night - 0.15) * 0.85;
    this.points.visible = night > 0.2;
  }

  dispose(): void {
    this.points.geometry.dispose();
    this.material.dispose();
    this.texture.dispose();
  }
}
