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
    /** Comfort: seated ride instead of a T-bar (× segment comfort weight).
     *  The demand effect is defined per guest group in config/guests.ts. */
    satisfaction: 0.03,
  },
  bluePiste: {
    /** Satisfaction bonus per level – less crowding, more variety. */
    satisfactionPerLevel: 0.035,
    /** Ticket price bonus per level (larger ski area). */
    ticketPerLevel: 3,
  },
  /** Guests per hour arriving by car that the basic parking lot can take. */
  parkingBaseCapacity: 520,
  /** Parking fee per car guest, charged once the parking lot was expanded. */
  parkingFeeBase: 2,
  parkingFeePerLevel: 0.25,

  /** Reference ("fair") ticket price of the basic offer; upgrades raise it. */
  ticketBasePrice: 30,
  /** Kiosk spending × (spendBase + spendScale × satisfaction) – happy guests buy more. */
  spendBase: 0.83,
  spendScale: 0.35,

  pricing: {
    /** Allowed range of the ticket price relative to the reference price. */
    minFactor: 0.7,
    maxFactor: 1.5,
    step: 0.05,
    defaultFactor: 1,
    /** Above the reference price demand falls faster: exponent × (1 + kink × (f − 1)). */
    kink: 1.2,
    /** Below the reference price discounts attract fewer extra guests: exponent × discountResponse. */
    discountResponse: 0.55,
    /** Satisfaction loss per +100 % price (× segment price sensitivity). */
    satisfactionPenalty: 0.3,
    /** Satisfaction gain per −100 % price. */
    satisfactionBonus: 0.08,
  },

  /** Expected waiting time at the lifts from lift load ρ = arriving guests / lift capacity. */
  wait: {
    minMinutes: 2,
    knee: 0.7,
    scale: 25,
    exponent: 1.3,
    maxMinutes: 60,
    /** Waits above this deter guests: demand × (1 − sens × (W − deterFrom) × deterSlope). */
    deterFrom: 5,
    deterSlope: 0.012,
    deterMin: 0.45,
    /** Satisfaction loss per minute above satisfactionFrom (× segment sensitivity). */
    satisfactionFrom: 4,
    satisfactionSlope: 0.011,
    satisfactionMax: 0.35,
  },

  /** Comfortable piste capacity (guests per hour) – more guests means crowding. */
  piste: {
    beginnerCapacity: 1200,
    blueCapacity: 900,
    bluePerLevel: 450,
    groomingBonusPerLevel: 0.04,
    crowdingSlope: 0.4,
    crowdingMax: 0.25,
  },

  satisfaction: {
    base: 0.45,
    snowWeight: 0.2,
    /** Per kiosk level (× segment kiosk factor, capped). */
    kioskPerLevel: 0.015,
    /** Per ticket office level – more upselling at the till. */
    ticketOfficePerLevel: -0.012,
    min: 0.05,
    max: 1,
    /** Above this, further improvements count with diminishing returns. */
    softKnee: 0.75,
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
    staffBase: 600,
    /** Staff per built level of any facility (operators, cashiers, mechanics). */
    staffPerLevel: 45,
    /** Variable staff costs per transported guest (cashiers, patrol, lift attendants). */
    staffPerGuest: 0.5,
    liftEnergyBase: 180,
    /** Variable electricity per transported guest (each guest rides several times). */
    energyPerGuest: 0.25,
    maintenanceBase: 250,
    /** Share of kiosk revenue spent on goods. */
    goodsShare: 0.3,
  },

  offline: {
    /** Configurable offline limit – 24 h as requested by the design brief. */
    maxSeconds: 24 * 60 * 60,
    /** Fraction of the offline simulation that is credited (1 = no penalty). */
    efficiency: 1,
    /** Gaps shorter than this are silently simulated without a report (s). */
    reportThresholdSeconds: 60,
  },

  /** Extra price growth of higher levels (see upgrades.ts → upgradeCost). */
  lateGame: {
    fromLevel: 4,
    costGrowth: 2.2,
  },

  /** Construction projects (construction.ts). */
  construction: {
    /** Projects built at the same time; further orders wait ("geplant"). */
    crews: 2,
    /** The workshop adds a crew from this level on. */
    workshopCrewLevel: 2,
    /** Default growth of the build time per level. */
    buildGrowth: 1.4,
    /** Upper bound of queued projects. */
    maxProjects: 8,
  },

  /** Bounded finance history (see history.ts). */
  history: {
    sampleSeconds: 15 * 60,
    maxSamples: 96,
    daySeconds: 24 * 60 * 60,
    maxDays: 14,
  },

  /** Fixed simulation step (s) used online and as minimum offline step. */
  simStep: 1,
  /** Upper bound of simulation steps for one offline calculation. */
  maxOfflineSteps: 20_000,
  /**
   * Phase 06 – longer steps while nothing changes (event-based): when the
   * reputation is at its target and the income changed by less than
   * `quietChange` per step, `advance` steps up to `quietStep` seconds.
   * Day changes, completions, trainings and autopilot decisions still
   * split the step exactly.
   */
  quietStep: 60,
  quietChange: 0.002,
  quietReputation: 0.05,
} as const;
