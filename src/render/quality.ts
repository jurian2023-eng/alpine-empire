import type { GraphicsQuality } from '../app/settings';

export interface QualityPreset {
  terrainSegments: number;
  trees: number;
  maxSkiers: number;
  shadows: boolean;
  shadowMapSize: number;
  maxPixelRatio: number;
  antialias: boolean;
  snowflakes: number;
  sprayParticles: number;
  distantPeaks: number;
}

export const QUALITY_PRESETS: Record<GraphicsQuality, QualityPreset> = {
  low: {
    terrainSegments: 84,
    trees: 260,
    maxSkiers: 36,
    shadows: false,
    shadowMapSize: 512,
    maxPixelRatio: 1,
    antialias: false,
    snowflakes: 350,
    sprayParticles: 120,
    distantPeaks: 16,
  },
  medium: {
    terrainSegments: 104,
    trees: 560,
    maxSkiers: 80,
    shadows: true,
    shadowMapSize: 1024,
    maxPixelRatio: 1.5,
    antialias: true,
    snowflakes: 900,
    sprayParticles: 260,
    distantPeaks: 24,
  },
  high: {
    terrainSegments: 124,
    trees: 900,
    maxSkiers: 150,
    shadows: true,
    shadowMapSize: 2048,
    maxPixelRatio: 2,
    antialias: true,
    snowflakes: 1800,
    sprayParticles: 480,
    distantPeaks: 32,
  },
};
