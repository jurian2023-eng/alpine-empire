import * as THREE from 'three';
import { seasonize } from './season';

/** Shared flat-shaded materials – one instance per colour keeps draw state small. */
const cache = new Map<string, THREE.MeshStandardMaterial>();

export function mat(color: string, opts: { emissive?: string; emissiveIntensity?: number; roughness?: number; metalness?: number } = {}): THREE.MeshStandardMaterial {
  const key = `${color}|${opts.emissive ?? ''}|${opts.emissiveIntensity ?? ''}|${opts.roughness ?? ''}|${opts.metalness ?? ''}`;
  let m = cache.get(key);
  if (!m) {
    m = new THREE.MeshStandardMaterial({
      color,
      flatShading: true,
      roughness: opts.roughness ?? 0.85,
      metalness: opts.metalness ?? 0,
    });
    if (opts.emissive) {
      m.emissive = new THREE.Color(opts.emissive);
      m.emissiveIntensity = opts.emissiveIntensity ?? 1;
    }
    if (color === PALETTE.snow) seasonize(m, 'snow');
    cache.set(key, m);
  }
  return m;
}

/** Shared vertex-coloured material for merged static geometry (merge.ts). */
export function vertexColorMat(roughness: number, metalness: number, flatShading: boolean): THREE.MeshStandardMaterial {
  const key = `vc|${roughness.toFixed(2)}|${metalness.toFixed(2)}|${flatShading ? 1 : 0}`;
  let m = cache.get(key);
  if (!m) {
    m = seasonize(new THREE.MeshStandardMaterial({ vertexColors: true, flatShading, roughness, metalness }), 'object');
    cache.set(key, m);
  }
  return m;
}

/**
 * Materials that glow at night (windows, lamps, headlights). The daylight
 * controller scales their emissive intensity between day and night values.
 */
interface NightLit {
  material: THREE.MeshStandardMaterial;
  day: number;
  night: number;
}
const nightLit = new Map<string, NightLit>();

export function litMat(color: string, emissive: string, day: number, night: number): THREE.MeshStandardMaterial {
  const key = `lit|${color}|${emissive}|${day}|${night}`;
  let entry = nightLit.get(key);
  if (!entry) {
    const material = new THREE.MeshStandardMaterial({ color, emissive: new THREE.Color(emissive), emissiveIntensity: day, flatShading: true, roughness: 0.6 });
    material.userData.lit = true;
    entry = { material, day, night };
    nightLit.set(key, entry);
  }
  return entry.material;
}

/** 0 = full daylight, 1 = night. */
export function setNightLevel(level: number): void {
  for (const e of nightLit.values()) e.material.emissiveIntensity = e.day + (e.night - e.day) * level;
}

export function disposeMaterialCache(): void {
  for (const m of cache.values()) m.dispose();
  cache.clear();
  for (const e of nightLit.values()) e.material.dispose();
  nightLit.clear();
}

export const PALETTE = {
  wood: '#7a4c2a',
  woodDark: '#553420',
  woodLight: '#a26c3d',
  stone: '#8d9198',
  stoneDark: '#6c7178',
  roof: '#3a2c25',
  snow: '#f4f8fc',
  steel: '#8e99a6',
  steelDark: '#56606c',
  windowWarm: '#ffc96b',
  navy: '#13294b',
  gold: '#d6ae5b',
  ice: '#9fd6f5',
  red: '#c8352e',
  asphalt: '#59606a',
  plaster: '#e9e2d3',
  green: '#2f5d46',
  orange: '#e8742c',
};
