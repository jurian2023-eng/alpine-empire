import { describe, expect, it } from 'vitest';
import {
  BUILD_SITES,
  CHAIRLIFT,
  distanceToLift,
  distanceToPath,
  distanceToPiste,
  distanceToRoad,
  distanceToSite,
  EXPRESS_LIFT,
  GONDOLA,
  LARCH_LIFT,
  LIFTS,
  PISTES,
  SERVICE_ROUTE,
  SPOTS,
  TBAR,
  terrainHeight,
  TRAVERSE,
  VILLAGE_HOUSES,
  type BuildSite,
} from '../../src/render/layout';

/** Sample points inside a site footprint (corners, edges, centre). */
function footprint(s: BuildSite): [number, number][] {
  const out: [number, number][] = [];
  const c = Math.cos(s.rot);
  const sn = Math.sin(s.rot);
  for (let i = 0; i <= 4; i++) {
    for (let j = 0; j <= 4; j++) {
      const lx = (i / 4 - 0.5) * s.w;
      const lz = (j / 4 - 0.5) * s.d;
      out.push([s.x + lx * c + lz * sn, s.z - lx * sn + lz * c]);
    }
  }
  return out;
}

const sites = Object.values(BUILD_SITES);
const NEW_LIFTS = [LARCH_LIFT, EXPRESS_LIFT, GONDOLA];

describe('resort map (Phase 04 layout)', () => {
  it('footprint helper and distanceToSite agree', () => {
    for (const s of sites) for (const [x, z] of footprint(s)) expect(distanceToSite(x, z, s)).toBeLessThan(0.01);
  });

  it('build sites keep clear of pistes, lift lines, roads and paths', () => {
    for (const s of sites) {
      for (const [x, z] of footprint(s)) {
        for (const p of PISTES) expect(distanceToPiste(x, z, p.id) - p.width / 2, `${s.id} vs piste ${p.id}`).toBeGreaterThan(2);
        for (const l of LIFTS) expect(distanceToLift(x, z, l) - l.corridor, `${s.id} vs lift ${l.id}`).toBeGreaterThan(2);
        expect(distanceToRoad(x, z), `${s.id} vs road`).toBeGreaterThan(4);
        expect(distanceToPath(x, z), `${s.id} vs path`).toBeGreaterThan(1.5);
      }
    }
  });

  it('build sites do not overlap each other, village houses or existing facilities', () => {
    for (const a of sites) {
      for (const b of sites) {
        if (a === b) continue;
        for (const [x, z] of footprint(a)) expect(distanceToSite(x, z, b), `${a.id} vs ${b.id}`).toBeGreaterThan(1.5);
      }
      for (const [x, z] of footprint(a)) {
        for (const h of VILLAGE_HOUSES) expect(Math.hypot(x - h.x, z - h.z), `${a.id} vs house`).toBeGreaterThan(5 * h.size);
        for (const spot of [SPOTS.talstation, SPOTS.kiosk, SPOTS.ticket, SPOTS.garage, SPOTS.church, SPOTS.billboard]) {
          expect(Math.hypot(x - spot.x, z - spot.y), `${a.id} vs spot`).toBeGreaterThan(5);
        }
        // parking lot of the existing car park (grows towards the road)
        expect(x > 28 && x < 52 && z > 29 && z < 61, `${a.id} vs parking lot`).toBe(false);
      }
    }
  });

  it('new lift towers do not stand on pistes (line between 12 % and 88 %)', () => {
    for (const l of NEW_LIFTS) {
      for (let t = 0.12; t <= 0.88; t += 0.02) {
        const x = l.bottom.x + (l.top.x - l.bottom.x) * t;
        const z = l.bottom.y + (l.top.y - l.bottom.y) * t;
        for (const p of PISTES) expect(distanceToPiste(x, z, p.id) - p.width / 2, `${l.id} over ${p.id} at ${t.toFixed(2)}`).toBeGreaterThan(1);
        for (const other of LIFTS) if (other !== l) expect(distanceToLift(x, z, other), `${l.id} vs ${other.id}`).toBeGreaterThan(other.corridor + l.corridor);
      }
    }
    // existing lifts stay clear of the new pistes
    for (const l of [TBAR, CHAIRLIFT]) {
      for (let t = 0.1; t <= 0.9; t += 0.02) {
        const x = l.bottom.x + (l.top.x - l.bottom.x) * t;
        const z = l.bottom.y + (l.top.y - l.bottom.y) * t;
        for (const p of PISTES.slice(2)) expect(distanceToPiste(x, z, p.id) - p.width / 2).toBeGreaterThan(1);
      }
    }
  });

  it('new pistes do not cross each other or the old pistes', () => {
    const fresh = PISTES.slice(2);
    for (const p of fresh) {
      const pts = p.points;
      for (let k = 0; k < pts.length - 1; k++) {
        for (let t = 0; t < 1; t += 0.1) {
          const x = pts[k][0] + (pts[k + 1][0] - pts[k][0]) * t;
          const z = pts[k][1] + (pts[k + 1][1] - pts[k][1]) * t;
          for (const q of PISTES) if (q !== p) expect(distanceToPiste(x, z, q.id), `${p.id} vs ${q.id}`).toBeGreaterThan((p.width + q.width) / 2);
        }
      }
    }
  });

  it('pistes run downhill and lifts uphill', () => {
    for (const p of PISTES) {
      const h = p.points.map(([x, z]) => terrainHeight(x, z));
      expect(h[0] - h[h.length - 1], p.id).toBeGreaterThan(18);
      for (let i = 1; i < h.length; i++) expect(h[i], `${p.id} point ${i}`).toBeLessThan(h[i - 1] + 3);
    }
    for (const l of LIFTS) expect(terrainHeight(l.top.x, l.top.y) - terrainHeight(l.bottom.x, l.bottom.y), l.id).toBeGreaterThan(20);
  });

  it('every new lift reaches the start of its piste, the traverse links gondola and red piste', () => {
    const near = (a: [number, number], x: number, z: number, d: number) => Math.hypot(a[0] - x, a[1] - z) < d;
    expect(near(PISTES.find((p) => p.id === 'larch_blue')!.points[0], LARCH_LIFT.top.x, LARCH_LIFT.top.y, 12)).toBe(true);
    expect(near(PISTES.find((p) => p.id === 'red')!.points[0], EXPRESS_LIFT.top.x, EXPRESS_LIFT.top.y, 12)).toBe(true);
    expect(near(PISTES.find((p) => p.id === 'black')!.points[0], GONDOLA.top.x, GONDOLA.top.y, 14)).toBe(true);
    expect(near(TRAVERSE[0], GONDOLA.top.x, GONDOLA.top.y, 10)).toBe(true);
    expect(near(TRAVERSE[TRAVERSE.length - 1], PISTES.find((p) => p.id === 'red')!.points[0][0], PISTES.find((p) => p.id === 'red')!.points[0][1], 6)).toBe(true);
  });

  it('service vehicles stay on roads between the workshop and the valley station', () => {
    for (let k = 1; k < SERVICE_ROUTE.length - 1; k++) {
      const [x, z] = SERVICE_ROUTE[k];
      if (k >= 3) expect(distanceToRoad(x, z), `route point ${k}`).toBeLessThan(4);
      for (const s of sites) expect(distanceToSite(x, z, s), `route point ${k} vs ${s.id}`).toBeGreaterThan(1.5);
    }
  });
});
