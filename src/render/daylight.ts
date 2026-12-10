import * as THREE from 'three';

/**
 * Time-of-day model (purely visual – the economy keeps running around the
 * clock). Keyframed atmosphere states are blended by hour of day.
 */
export interface Atmosphere {
  skyTop: THREE.Color;
  skyHorizon: THREE.Color;
  fog: THREE.Color;
  sun: THREE.Color;
  sunIntensity: number;
  hemiSky: THREE.Color;
  hemiGround: THREE.Color;
  hemiIntensity: number;
  exposure: number;
  /** 0 = day, 1 = full night lighting (windows, lamps, floodlights). */
  night: number;
  /** Visibility of stars. */
  stars: number;
}

interface Key {
  h: number;
  skyTop: string;
  skyHorizon: string;
  fog: string;
  sun: string;
  sunIntensity: number;
  hemiSky: string;
  hemiGround: string;
  hemiIntensity: number;
  exposure: number;
  night: number;
  stars: number;
}

const NIGHT: Omit<Key, 'h'> = {
  skyTop: '#060d22',
  skyHorizon: '#1d2c4f',
  fog: '#1a2640',
  sun: '#a9c0f0',
  sunIntensity: 0.7,
  hemiSky: '#425a92',
  hemiGround: '#141a28',
  hemiIntensity: 0.75,
  exposure: 1.15,
  night: 1,
  stars: 1,
};
const DAWN: Omit<Key, 'h'> = {
  skyTop: '#2c4677',
  skyHorizon: '#f3b98f',
  fog: '#cdb3aa',
  sun: '#ffb27a',
  sunIntensity: 1.5,
  hemiSky: '#b7c3e2',
  hemiGround: '#5b5662',
  hemiIntensity: 0.95,
  exposure: 1.05,
  night: 0.55,
  stars: 0.15,
};
const DAY: Omit<Key, 'h'> = {
  skyTop: '#2a5590',
  skyHorizon: '#cfe2f1',
  fog: '#c4d8ea',
  sun: '#fff0da',
  sunIntensity: 2.6,
  hemiSky: '#cfe3ff',
  hemiGround: '#5d6b7c',
  hemiIntensity: 1.25,
  exposure: 1.05,
  night: 0,
  stars: 0,
};
const GOLDEN: Omit<Key, 'h'> = {
  skyTop: '#365a93',
  skyHorizon: '#ffd09a',
  fog: '#e6c9a8',
  sun: '#ffbe73',
  sunIntensity: 2.4,
  hemiSky: '#d8d3de',
  hemiGround: '#6a5c55',
  hemiIntensity: 1.05,
  exposure: 1.08,
  night: 0.15,
  stars: 0,
};
const DUSK: Omit<Key, 'h'> = {
  skyTop: '#1b2a57',
  skyHorizon: '#e48a6c',
  fog: '#6f6c88',
  sun: '#ff8d5e',
  sunIntensity: 1.0,
  hemiSky: '#7480b0',
  hemiGround: '#2b2b3a',
  hemiIntensity: 0.85,
  exposure: 1.12,
  night: 0.85,
  stars: 0.35,
};

const KEYS: Key[] = [
  { h: 0, ...NIGHT },
  { h: 5.7, ...NIGHT },
  { h: 7.0, ...DAWN },
  { h: 8.6, ...DAY },
  { h: 15.6, ...DAY },
  { h: 17.0, ...GOLDEN },
  { h: 18.2, ...DUSK },
  { h: 19.4, ...NIGHT },
  { h: 24, ...NIGHT },
];

const tmpA = new THREE.Color();
const tmpB = new THREE.Color();

export function createAtmosphere(): Atmosphere {
  return {
    skyTop: new THREE.Color(),
    skyHorizon: new THREE.Color(),
    fog: new THREE.Color(),
    sun: new THREE.Color(),
    sunIntensity: 0,
    hemiSky: new THREE.Color(),
    hemiGround: new THREE.Color(),
    hemiIntensity: 0,
    exposure: 1,
    night: 0,
    stars: 0,
  };
}

/** Writes the blended atmosphere for an hour (0 … 24) into `out`. */
export function atmosphereAt(hour: number, out: Atmosphere): Atmosphere {
  const h = ((hour % 24) + 24) % 24;
  let i = 0;
  while (i < KEYS.length - 2 && KEYS[i + 1].h <= h) i++;
  const a = KEYS[i];
  const b = KEYS[i + 1];
  const t0 = (h - a.h) / Math.max(1e-6, b.h - a.h);
  const t = t0 * t0 * (3 - 2 * t0);
  const mix = (ca: string, cb: string, target: THREE.Color) => target.copy(tmpA.set(ca)).lerp(tmpB.set(cb), t);
  mix(a.skyTop, b.skyTop, out.skyTop);
  mix(a.skyHorizon, b.skyHorizon, out.skyHorizon);
  mix(a.fog, b.fog, out.fog);
  mix(a.sun, b.sun, out.sun);
  mix(a.hemiSky, b.hemiSky, out.hemiSky);
  mix(a.hemiGround, b.hemiGround, out.hemiGround);
  out.sunIntensity = a.sunIntensity + (b.sunIntensity - a.sunIntensity) * t;
  out.hemiIntensity = a.hemiIntensity + (b.hemiIntensity - a.hemiIntensity) * t;
  out.exposure = a.exposure + (b.exposure - a.exposure) * t;
  out.night = a.night + (b.night - a.night) * t;
  out.stars = a.stars + (b.stars - a.stars) * t;
  return out;
}

const MOON_DIR = new THREE.Vector3(0.35, 0.82, 0.45).normalize();

/**
 * Direction towards the light source: the low winter sun travels from the
 * east (+x) over the south (+z, behind the default camera) to the west.
 * At night the (moon) light comes from a fixed high direction.
 */
export function lightDirection(hour: number, out: THREE.Vector3): THREE.Vector3 {
  const h = ((hour % 24) + 24) % 24;
  const azimuth = ((h - 12.6) / 6.4) * (Math.PI / 2);
  const elevation = THREE.MathUtils.degToRad(38) * Math.cos(((h - 12.6) / 6.6) * (Math.PI / 2));
  const e = Math.max(THREE.MathUtils.degToRad(7), elevation);
  out.set(-Math.sin(azimuth) * Math.cos(e), Math.sin(e), Math.cos(azimuth) * Math.cos(e)).normalize();
  // blend to the moon direction while the sun is below the horizon
  const k = THREE.MathUtils.smoothstep(-elevation, -0.05, 0.2);
  return out.lerp(MOON_DIR, k).normalize();
}

