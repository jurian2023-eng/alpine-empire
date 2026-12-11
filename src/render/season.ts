import * as THREE from 'three';

/**
 * Phase 06 – seasons by material colour only (no new geometry, no textures):
 * every snow-white surface below the current snow line turns into meadow
 * (terrain, pistes) or bare roofing (buildings, lift stations, tree tips).
 * One set of shared uniforms drives all materials; the renderer moves the
 * snow line smoothly. Purely visual – reads the snapshot, changes no state.
 */
export const seasonUniforms = {
  /** World height (m) below which snow has melted. */
  uSnowLine: { value: -1000 },
  /** Soft band (m) around the snow line. */
  uSnowBand: { value: 6 },
  /** Meadow colours (spring/summer) and the autumn tint 0 … 1. */
  uMeadow: { value: new THREE.Color('#6f8f4c') },
  uMeadowDry: { value: new THREE.Color('#8d9a58') },
  uAutumn: { value: 0 },
  uAutumnCol: { value: new THREE.Color('#a68545') },
  /** Snow-free roofs, tree tips and station caps. */
  uBare: { value: new THREE.Color('#4d5047') },
  uTreeGreen: { value: new THREE.Color('#2b4a33') },
};

/**
 * terrain: winter vertex colours (all but glacier ice) become meadow;
 * object: snow-white parts of merged statics become bare roofing;
 * snow: a material that is snow as a whole (snow caps, cat tracks on roofs);
 * tree: snow-laden fir tips turn green; ground: piste/track ribbons become meadow.
 */
export type SeasonMode = 'terrain' | 'object' | 'snow' | 'tree' | 'ground';

const COMMON = `
uniform float uSnowLine;
uniform float uSnowBand;
uniform vec3 uMeadow;
uniform vec3 uMeadowDry;
uniform float uAutumn;
uniform vec3 uAutumnCol;
uniform vec3 uBare;
uniform vec3 uTreeGreen;
varying vec3 vSeasonWorld;
float seasonHash(vec2 p) { p = fract(p * vec2(127.1, 311.7)); p += dot(p, p + 19.19); return fract(p.x * p.y); }
float seasonNoise(vec2 p) {
  vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(seasonHash(i), seasonHash(i + vec2(1.0, 0.0)), f.x), mix(seasonHash(i + vec2(0.0, 1.0)), seasonHash(i + vec2(1.0, 1.0)), f.x), f.y);
}
`;

function fragmentFor(mode: SeasonMode): string {
  // which pixels are snow: bright, not warm (plaster and wood stay)
  // which pixels are snow (colours are linear here): bright and not warm, so
  // plaster, wood and the blue glacier ice stay as they are
  const mask = {
    terrain: '1.0 - smoothstep(0.2, 0.25, diffuseColor.b - diffuseColor.r)',
    object: 'smoothstep(0.8, 0.86, min(min(diffuseColor.r, diffuseColor.g), diffuseColor.b)) * step(diffuseColor.r, diffuseColor.b + 0.02)',
    snow: '1.0',
    tree: 'smoothstep(0.76, 0.8, min(min(diffuseColor.r, diffuseColor.g), diffuseColor.b))',
    ground: '1.0',
  }[mode];
  const meadow = `mix(mix(uMeadow, uMeadowDry, seasonNoise(vSeasonWorld.xz * 0.05)), uAutumnCol, uAutumn * (0.55 + 0.45 * seasonNoise(vSeasonWorld.xz * 0.11 + 3.0))) * (0.82 + 0.3 * seasonNoise(vSeasonWorld.xz * 0.37))`;
  const bare = {
    // darker snow tones (forest floor, paths) stay darker as meadow
    terrain: `${meadow} * mix(0.62, 1.0, smoothstep(0.5, 0.88, dot(diffuseColor.rgb, vec3(0.3333))))`,
    object: 'uBare',
    snow: 'uBare',
    tree: 'uTreeGreen',
    ground: `${meadow} * 1.02`,
  }[mode];
  return `
  {
    float sNoise = seasonNoise(vSeasonWorld.xz * 0.06) - 0.5;
    float covered = smoothstep(uSnowLine - uSnowBand, uSnowLine + uSnowBand, vSeasonWorld.y + sNoise * uSnowBand * 2.0);
    float isSnow = ${mask};
    vec3 bareCol = ${bare};
    diffuseColor.rgb = mix(diffuseColor.rgb, bareCol, isSnow * (1.0 - covered));
  }`;
}

/**
 * Adds the season blend to a material (chained with an existing
 * onBeforeCompile, e.g. the terrain's rock shader).
 */
export function seasonize<T extends THREE.Material>(material: T, mode: SeasonMode): T {
  if (material.userData.season) return material;
  material.userData.season = mode;
  const previous = material.onBeforeCompile;
  const previousKey = material.customProgramCacheKey?.bind(material);
  material.onBeforeCompile = (shader, renderer) => {
    previous?.call(material, shader, renderer);
    Object.assign(shader.uniforms, seasonUniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vSeasonWorld;`)
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        {
          vec4 sw = vec4(transformed, 1.0);
          #ifdef USE_INSTANCING
            sw = instanceMatrix * sw;
          #endif
          vSeasonWorld = (modelMatrix * sw).xyz;
        }`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${COMMON}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n${fragmentFor(mode)}`);
  };
  material.customProgramCacheKey = () => `${previousKey ? previousKey() : ''}|season-${mode}`;
  material.needsUpdate = true;
  return material;
}

/** Heights (m) of the three snow zones in the world (valley, mountain, summit). */
export type ZoneHeights = [number, number, number];

/**
 * Snow line from the snow pack of the zones: below the first zone with a
 * closed cover the ground is bare. Above all zones = no snow at all.
 */
export function snowLineFor(snow: readonly number[], heights: ZoneHeights): number {
  const cover = snow.map((d) => Math.min(1, Math.max(0, (d - 3) / 12)));
  if (cover[0] >= 0.5) return heights[0] - 40;
  for (let z = 1; z < 3; z++) {
    if (cover[z] >= 0.5) {
      const t = (0.5 - cover[z - 1]) / Math.max(1e-6, cover[z] - cover[z - 1]);
      return heights[z - 1] + (heights[z] - heights[z - 1]) * Math.min(1, Math.max(0, t));
    }
  }
  // no snow pack: only the highest horizon peaks above the summit keep their caps
  return heights[2] + 25;
}
