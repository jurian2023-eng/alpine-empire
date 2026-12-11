import { describe, expect, it } from 'vitest';
import { forecastUpgrade, recommendUpgrade } from '../../src/game/analysis';
import { MILESTONES } from '../../src/game/config/milestones';
import { BUILDINGS } from '../../src/game/config/resort';
import { UPGRADES, UPGRADE_ORDER } from '../../src/game/config/upgrades';
import { computeEconomy, computeSteadyEconomy, groomingOf, liftCapacities } from '../../src/game/economy';
import { milestoneViews } from '../../src/game/milestones';
import { parseSave } from '../../src/game/save/saveSystem';
import { advance } from '../../src/game/simulation';
import { createInitialState, SAVE_VERSION } from '../../src/game/state';
import type { GameState, UpgradeLevels } from '../../src/game/types';

const NOW = 1_700_000_000_000;

function resort(levels: Partial<UpgradeLevels>, extra: Partial<GameState> = {}): GameState {
  const s = createInitialState(NOW);
  return { ...s, money: 1e7, reputation: 85, upgrades: { ...s.upgrades, ...levels }, ...extra };
}

const MID: Partial<UpgradeLevels> = {
  lift_capacity: 6,
  piste_grooming: 4,
  snowmaking: 3,
  ticket_office: 5,
  kiosk: 5,
  marketing: 6,
  parking: 6,
  chairlift: 2,
  blue_piste: 2,
};
const FULL: UpgradeLevels = Object.fromEntries(UPGRADE_ORDER.map((id) => [id, UPGRADES[id].maxLevel])) as UpgradeLevels;

describe('lifts and pistes network', () => {
  it('a new lift transports guests only once its piste is open', () => {
    const lonely = liftCapacities(resort({ ...MID, larch_lift: 1 }).upgrades).find((l) => l.id === 'larch')!;
    expect(lonely.connected).toBe(false);
    expect(lonely.capacity).toBe(0);
    expect(lonely.builtCapacity).toBeGreaterThan(0);
    const linked = liftCapacities(resort({ ...MID, larch_lift: 1, larch_piste: 1 }).upgrades).find((l) => l.id === 'larch')!;
    expect(linked.connected).toBe(true);
    expect(linked.capacity).toBe(linked.builtCapacity);
  });

  it('the gondola is connected by the black piste or the traverse to the red piste', () => {
    const viaRed = liftCapacities(resort({ ...MID, express_lift: 1, red_piste: 1, gondola: 1 }).upgrades).find((l) => l.id === 'gondola')!;
    expect(viaRed.connected).toBe(true);
  });

  it('guests are counted once: lift usage adds up to the transported guests', () => {
    const eco = computeEconomy(resort(FULL));
    const usage = eco.lifts.reduce((s, l) => s + l.usage, 0);
    expect(usage).toBeCloseTo(eco.visitorsPerHour, 6);
    expect(eco.visitorsPerHour).toBeLessThanOrEqual(eco.liftCapacity + 1e-6);
    // ticket revenue = transported guests × price, independent of the number of lifts
    expect(eco.revenue.find((r) => r.id === 'tickets')!.perHour).toBeCloseTo(eco.visitorsPerHour * eco.ticketPrice, 4);
  });

  it('red and black pistes attract mainly intermediates and experts', () => {
    const base = computeSteadyEconomy(resort({ ...MID, larch_lift: 1, larch_piste: 1, express_lift: 1 }));
    const red = computeSteadyEconomy(resort({ ...MID, larch_lift: 1, larch_piste: 1, express_lift: 1, red_piste: 1 }));
    const gain = (id: string) => red.segments.find((s) => s.id === id)!.attraction - base.segments.find((s) => s.id === id)!.attraction;
    expect(gain('experts')).toBeGreaterThan(gain('beginners'));
    expect(gain('intermediate')).toBeGreaterThan(gain('families'));
    expect(red.ticketPrice).toBeGreaterThan(base.ticketPrice);
  });

  it('more pistes need more grooming power – vehicles restore full coverage', () => {
    expect(groomingOf(resort(MID).upgrades).coverage).toBe(1);
    const more = resort({ ...MID, larch_lift: 1, larch_piste: 1, express_lift: 1, red_piste: 1 });
    expect(groomingOf(more.upgrades).coverage).toBeLessThan(1);
    const fleet = resort({ ...more.upgrades, vehicle_hall: 1, groomer_compact: 2 });
    expect(groomingOf(fleet.upgrades).coverage).toBeGreaterThan(groomingOf(more.upgrades).coverage);
    // the black piste is hard to groom without a winch groomer
    const black = resort({ ...more.upgrades, gondola: 1, black_piste: 1 });
    const winch = resort({ ...black.upgrades, vehicle_hall: 1, groomer_winch: 1 });
    expect(groomingOf(black.upgrades).need).toBeGreaterThan(groomingOf(winch.upgrades).need);
  });

  it('0.3.0 resorts keep their numbers (no new facility built → same economy)', () => {
    // grooming need of beginner + Schwarzgrat blue is exactly the original groomer's power
    expect(groomingOf(resort(MID).upgrades).coverage).toBe(1);
    const eco = computeEconomy(resort(MID));
    expect(eco.buildings).toEqual([]);
    expect(eco.revenue.filter((r) => ['gastronomy', 'lodging', 'services'].includes(r.id)).every((r) => r.perHour === 0)).toBe(true);
    expect(eco.costs.find((c) => c.id === 'buildings')!.perHour).toBe(0);
    expect(eco.costs.find((c) => c.id === 'vehicles')!.perHour).toBe(0);
  });
});

describe('buildings', () => {
  it('never serve more guests than want to come or than they can hold', () => {
    for (const levels of [resort({ ...MID, restaurant: 1, guesthouse: 1, rental: 1 }), resort(FULL)]) {
      const eco = computeEconomy(levels);
      for (const b of eco.buildings) {
        expect(b.served, b.id).toBeLessThanOrEqual(b.capacity + 1e-9);
        expect(b.served, b.id).toBeLessThanOrEqual(b.demand + 1e-9);
      }
    }
  });

  it('hotels do not count every skier as an overnight guest', () => {
    const eco = computeEconomy(resort({ ...FULL }));
    const hotel = eco.buildings.find((b) => b.id === 'hotel')!;
    const guesthouse = eco.buildings.find((b) => b.id === 'guesthouse')!;
    expect(hotel.demand).toBeLessThan(eco.visitorsPerHour * 0.2);
    expect(hotel.served + guesthouse.served).toBeLessThan(eco.visitorsPerHour * 0.2);
    // the guesthouse only takes those the hotel could not house
    expect(guesthouse.demand).toBeCloseTo(Math.max(0, hotel.demand - hotel.served), 6);
  });

  it('restaurant revenue follows real demand: every guest eats at most once', () => {
    const eco = computeEconomy(resort(FULL));
    const meals = eco.buildings.filter((b) => BUILDINGS.find((d) => d.id === b.id)!.revenue === 'gastronomy').reduce((s, b) => s + b.served, 0);
    expect(meals).toBeLessThanOrEqual(eco.visitorsPerHour);
    // without guests nothing is earned
    const empty = computeEconomy({ ...resort(FULL), reputation: 0, snowDepth: 0 });
    expect(empty.grossPerHour).toBeLessThan(eco.grossPerHour);
  });

  it('the mountain hut serves mountain lift riders, the valley restaurant the rest', () => {
    const noMountain = computeEconomy(resort({ ...MID, chairlift: 0, blue_piste: 0, restaurant: 1, mountain_hut: 1 }));
    expect(noMountain.mountainShare).toBe(0);
    expect(noMountain.buildings.find((b) => b.id === 'mountain_hut')!.demand).toBe(0);
    const mountain = computeEconomy(resort({ ...MID, restaurant: 1, mountain_hut: 1 }));
    expect(mountain.mountainShare).toBeGreaterThan(0);
    expect(mountain.buildings.find((b) => b.id === 'mountain_hut')!.demand).toBeGreaterThan(0);
  });

  it('building income is bounded – even the full resort earns a finite, plausible amount', () => {
    const eco = computeSteadyEconomy(resort(FULL));
    for (const r of eco.revenue) expect(Number.isFinite(r.perHour)).toBe(true);
    const buildings = eco.revenue.filter((r) => ['gastronomy', 'lodging', 'services'].includes(r.id)).reduce((s, r) => s + r.perHour, 0);
    expect(buildings).toBeLessThan(eco.revenue.find((r) => r.id === 'tickets')!.perHour);
  });

  it('every facility shows up in the finance statistics', () => {
    const r = advance(resort({ ...MID, restaurant: 1, guesthouse: 1, rental: 1, groomer_compact: 1 }), 600, 1).report;
    expect(r.revenueBy.gastronomy).toBeGreaterThan(0);
    expect(r.revenueBy.lodging).toBeGreaterThan(0);
    expect(r.revenueBy.services).toBeGreaterThan(0);
    expect(r.costsBy.buildings).toBeGreaterThan(0);
    expect(r.costsBy.vehicles).toBeGreaterThan(0);
  });
});

describe('forecasts', () => {
  it('a lift without its piste explains that it needs the piste', () => {
    const s = resort({ ...MID, larch_lift: 0 });
    const f = forecastUpgrade(s, 'larch_lift');
    expect(f.reason).toBe('needs_partner');
    expect(f.enabler).toBe('larch_piste');
  });

  it('the recommendation judges lift and piste together and never picks a project in construction', () => {
    const s = resort({ ...MID, rental: 1, restaurant: 1 }, { money: 1e7 });
    const rec = recommendUpgrade(s);
    expect(rec).not.toBeNull();
    const withProject = { ...s, construction: { projects: [{ id: rec!, toLevel: s.upgrades[rec!] + 1, cost: 1, duration: 60, progress: 0 }] } };
    expect(recommendUpgrade(withProject)).not.toBe(rec);
  });

  it('forecasts start from the planned levels (running projects count as built)', () => {
    const s = resort({ ...MID, larch_lift: 0 });
    const planned = { ...s, construction: { projects: [{ id: 'larch_lift' as const, toLevel: 1, cost: 1, duration: 600, progress: 0 }] } };
    expect(forecastUpgrade(planned, 'larch_piste').deltaNet).toBeGreaterThan(forecastUpgrade(s, 'larch_piste').deltaNet);
  });
});

describe('milestones', () => {
  it('are recorded once with the time they were reached', () => {
    let s = createInitialState(NOW);
    s = advance(s, 4 * 3600, 2).state;
    expect(s.milestones.guests_1k).toBeDefined();
    const at = s.milestones.guests_1k;
    const later = advance(s, 3600, 1);
    expect(later.state.milestones.guests_1k).toBe(at);
    expect(later.report.milestones).not.toContain('guests_1k');
  });

  it('the list shows progress for open milestones', () => {
    const views = milestoneViews(createInitialState(NOW));
    expect(views).toHaveLength(MILESTONES.length);
    expect(views.every((v) => !v.reached)).toBe(true);
    expect(views.every((v) => v.progress >= 0 && v.progress <= 1)).toBe(true);
  });
});

describe('save migration v3 → v4', () => {
  it('a 0.3.0-alpha save keeps everything; met milestones are recorded silently', () => {
    const v3 = {
      ...createInitialState(NOW),
      version: 3,
      money: 123_456,
      reputation: 88,
      upgrades: { lift_capacity: 6, piste_grooming: 3, snowmaking: 2, ticket_office: 4, kiosk: 3, marketing: 5, parking: 4, chairlift: 2, blue_piste: 1 },
      pricing: { ticketFactor: 1.1 },
      stats: { totalVisitors: 250_000, totalRevenue: 1e6, totalCosts: 5e5, upgradesBought: 30, onlineSeconds: 9000, offlineSeconds: 50000 },
    } as Record<string, unknown>;
    delete v3.construction;
    delete v3.milestones;
    const parsed = parseSave(JSON.stringify(v3), NOW);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.migratedFrom).toBe(3);
    const s = parsed.state;
    expect(s.version).toBe(SAVE_VERSION);
    expect(s.money).toBe(123_456);
    expect(s.reputation).toBe(88);
    expect(s.pricing.ticketFactor).toBe(1.1);
    expect(s.upgrades.chairlift).toBe(2);
    expect(s.upgrades.gondola).toBe(0);
    expect(s.upgrades.restaurant).toBe(0);
    expect(s.construction.projects).toEqual([]);
    expect(Object.keys(s.milestones).sort()).toEqual(['first_chairlift', 'first_project', 'guests_100k', 'guests_1k', 'reputation_80'].sort());
    // the economy of the migrated resort is the 0.3.0 economy
    expect(computeEconomy(s).buildings).toEqual([]);
    // no milestone notice after loading
    expect(advance(s, 60, 1).report.milestones).toEqual([]);
  });
});
