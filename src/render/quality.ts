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
  powerPreference: 'low-power' | 'default' | 'high-performance';
  horizonSteps: number;
  horizonStride: number;
  stars: number;
  treeSegments: number;
  rocks: number;
  traffic: number;
  /** Visible workers (Phase 05). */
  maxStaff: number;
}

export const QUALITY_PRESETS: Record<GraphicsQuality, QualityPreset> = {
  low: {
    terrainSegments: 120,
    trees: 1500,
    maxSkiers: 36,
    shadows: false,
    shadowMapSize: 512,
    maxPixelRatio: 1,
    antialias: false,
    snowflakes: 350,
    sprayParticles: 120,
    distantPeaks: 16,
    powerPreference: 'low-power',
    horizonSteps: 7,
    horizonStride: 4,
    stars: 260,
    treeSegments: 5,
    rocks: 24,
    traffic: 3,
    maxStaff: 18,
  },
  medium: {
    terrainSegments: 160,
    trees: 2800,
    maxSkiers: 80,
    shadows: true,
    shadowMapSize: 1024,
    maxPixelRatio: 1.5,
    antialias: true,
    snowflakes: 900,
    sprayParticles: 260,
    distantPeaks: 24,
    powerPreference: 'default',
    horizonSteps: 9,
    horizonStride: 2,
    stars: 500,
    treeSegments: 6,
    rocks: 45,
    traffic: 6,
    maxStaff: 36,
  },
  high: {
    terrainSegments: 200,
    trees: 4200,
    maxSkiers: 150,
    shadows: true,
    shadowMapSize: 2048,
    maxPixelRatio: 2,
    antialias: true,
    snowflakes: 1800,
    sprayParticles: 480,
    distantPeaks: 32,
    powerPreference: 'high-performance',
    horizonSteps: 12,
    horizonStride: 1,
    stars: 800,
    treeSegments: 7,
    rocks: 70,
    traffic: 9,
    maxStaff: 54,
  },
};
