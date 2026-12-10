import * as THREE from 'three';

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
    cache.set(key, m);
  }
  return m;
}

export function disposeMaterialCache(): void {
  for (const m of cache.values()) m.dispose();
  cache.clear();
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
};
