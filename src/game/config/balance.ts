/**
 * Central balancing constants. All rates are per real-time hour unless noted.
 * Tweak values here – tests/unit/balance.test.ts checks pacing targets.
 */
export const BALANCE = {
  startMoney: 600,
  startReputation: 40,
  startSnowDepth: 52,

  /** Base visitor demand per hour at reputation factor 1. */
  baseDemand: 600,
  /** demandFactor = repBase + reputation/100 * repScale */
  reputationDemandBase: 0.55,
  reputationDemandScale: 0.9,

  liftBaseCapacity: 420,
  /** Capacity of the chairlift once built (level 1); expansions add effectPerLevel. */
  chairliftBaseCapacity: 1100,
  chairlift: {
    /** A modern chairlift makes the resort more attractive (once built). */
    demandBonus: 0.12,
    /** Comfort: seated ride instead of a T-bar (once built). */
    satisfaction: 0.03,
  },
  bluePiste: {
    /** Satisfaction bonus per level – less crowding, more variety. */
    satisfactionPerLevel: 0.035,
    /** Ticket price bonus per level (larger ski area). */
    ticketPerLevel: 3,
  },
  parkingBaseCapacity: 700,

  ticketBasePrice: 28,
  /** revenue per visitor × (spendBase + spendScale × satisfaction) */
  spendBase: 0.83,
  spendScale: 0.35,

  /** Average time a visitor spends in the resort (hours) – visual estimate. */
  averageStayHours: 0.15,

  satisfaction: {
    base: 0.45,
    snowWeight: 0.2,
    congestionSlope: 0.6,
    congestionMax: 0.35,
    min: 0.05,
    max: 1,
  },

  snow: {
    /** Natural snow cycle: mean + two sine waves (cm), periods in seconds. */
    naturalMean: 50,
    wave1Amplitude: 22,
    wave1Period: 45 * 60,
    wave2Amplitude: 8,
    wave2Period: 17 * 60,
    qualityLow: 15,
    qualityRange: 55,
    qualityMin: 0.15,
    demandBase: 0.55,
    demandScale: 0.45,
    /** Relaxation time constant (s) of the actual snow depth. */
    tau: 300,
  },

  /** Relaxation time constant (s) of reputation towards its target. */
  reputationTau: 600,

  costs: {
    staffBase: 700,
    staffPerLevel: 60,
    liftEnergyBase: 180,
    maintenanceBase: 250,
  },

  offline: {
    /** Configurable offline limit – 24 h as requested by the design brief. */
    maxSeconds: 24 * 60 * 60,
    /** Fraction of the offline simulation that is credited (1 = no penalty). */
    efficiency: 1,
    /** Gaps shorter than this are silently simulated without a report (s). */
    reportThresholdSeconds: 60,
  },

  /** Fixed simulation step (s) used online and as minimum offline step. */
  simStep: 1,
  /** Upper bound of simulation steps for one offline calculation. */
  maxOfflineSteps: 20_000,
} as const;
