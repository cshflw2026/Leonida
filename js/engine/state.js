// Save state schema, creation, migration, and JSON import validation (zero DOM dependencies)

import { STARTING_CASH_CENTS } from './money.js';
import { createMarketState, advanceMarketTicks } from './market.js';

export const SAVE_SCHEMA_VERSION = 3;
export const APP_VERSION = '2.0.0';
export const WARMUP_TICKS = 1200; // ~5 hours of 15s ticks so 1H/1D charts start rich

/**
 * Creates a clean initial save state with a deterministic market warmup.
 */
export function createInitialState(seed, nowMs = Date.now()) {
  const safeSeed = (seed >>> 0) || 133742069;
  const marketStartMs = nowMs - WARMUP_TICKS * 15_000;
  const market = createMarketState(safeSeed, marketStartMs);
  advanceMarketTicks(market, WARMUP_TICKS, 0);

  return {
    schemaVersion: SAVE_SCHEMA_VERSION,
    saveSeed: safeSeed,
    createdAt: nowMs,
    alias: 'Jason Duval',
    onboarding: {
      completed: false,
      starterPath: null,
      completedAt: null,
    },
    cashCents: STARTING_CASH_CENTS,
    dirtyCashCents: 0,
    heat: 0,
    prestigeCount: 0,
    highestRankIdx: 0,
    nextTxId: 1,
    holdings: {},
    shortPositions: {},
    ownedItems: {},
    equipped: {},
    vehicleTuning: {},
    watchlist: ['VPD', 'JOH', 'BTP'],
    limitOrders: [],
    activeOps: [],
    lastDividendCycle: Math.floor(WARMUP_TICKS / 16),
    burner: {
      messages: [],
      rep: { lucia: 15, cal: 10, boobie: 5, drequan: 5, raul: 0, brian: 5 },
      lastCycle: Math.floor(WARMUP_TICKS / 10),
      lastPingTick: {},
      story: {
        chapterIdx: 0,
        choices: {},
        completed: false,
      },
    },
    darkMarket: {
      prices: { VICE: 1200, GATOR: 240, BLOW: 18500 },
      history: { VICE: [1200], GATOR: [240], BLOW: [18500] },
      holdings: {},
      pumpBoosts: {},
      lastPumpTick: {},
      pumpStreak: {},
      lastRugTick: {},
      lastTick: WARMUP_TICKS,
    },
    hustle: {
      cycleIdx: -1,
      baseline: { trades: 0, claims: 0, buys: 0 },
      claimedIds: {},
    },
    contracts: {
      claimedIds: {},
    },
    bleeterFeed: [],
    turfCooldowns: {},
    turfRaid: null,
    lastTurfRaidCheckTick: WARMUP_TICKS,
    verifiedRumors: {},
    darkDropsClaimed: {},
    achievements: {},
    claimedAchievements: {},
    syndicateStreak: {
      count: 0,
      lastCycleIdx: -1,
    },
    stats: {
      totalTrades: 0,
      bestTradeProfitCents: 0,
      claimsCount: 0,
      opsWon: 0,
      burnerDeals: 0,
      heistsWon: 0,
      racesWon: 0,
      escapesWon: 0,
    },
    ledger: [],
    netWorthHistory: [{ ts: nowMs, value: STARTING_CASH_CENTS }],
    market,
    heist3d: {
      hiredCrew: {},
      completedContracts: {},
      contractCooldowns: {},
      repeatCounts: {},
      unlockedRewards: {},
      bestScore: 0,
      longestCombo: 0,
      ghostRuns: 0,
      heists3dCompleted: 0,
      apcDefeated: 0,
      dailyCleared: 0,
      totalRagdolls: 0,
    },
    settings: {
      lang: 'hr',
      sound: false,
      haptics: false,
      aimAssist: true,
      visualEffects: 'full', // 'full' | 'reduced'
      graphicsTier: 'auto', // 'auto' | 'low' | 'medium' | 'high'
      bloodMode: 'full', // 'off' | 'reduced' | 'full'
      theme: 'neon-sunset',
      wallpaper: 'default',
      ringtone: 'default',
    },
  };
}

/**
 * Migrates older save schemas forward to SAVE_SCHEMA_VERSION.
 */
export function migrateSaveState(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new Error('Invalid save object');
  }

  const version = Number(raw.schemaVersion ?? 0);
  if (!Number.isFinite(version) || version < 1 || version > SAVE_SCHEMA_VERSION) {
    throw new Error('Unsupported schema version');
  }

  const state = structuredClone(raw);
  state.schemaVersion = SAVE_SCHEMA_VERSION;

  // Ensure integer cents & safe defaults
  state.cashCents = Math.max(0, Math.round(Number(state.cashCents ?? 0)));
  state.dirtyCashCents = Math.max(0, Math.round(Number(state.dirtyCashCents ?? 0)));
  state.heat = Math.max(0, Math.min(100, Math.round(Number(state.heat ?? 0))));
  state.prestigeCount = Math.max(0, Math.round(Number(state.prestigeCount ?? 0)));
  state.highestRankIdx = Math.max(0, Math.round(Number(state.highestRankIdx ?? 0)));
  state.nextTxId = Math.max(1, Math.round(Number(state.nextTxId ?? 1)));
  state.alias = typeof state.alias === 'string' && state.alias.trim() ? state.alias.trim().slice(0, 20) : 'Jason Duval';

  state.holdings = state.holdings && typeof state.holdings === 'object' ? state.holdings : {};
  state.shortPositions = state.shortPositions && typeof state.shortPositions === 'object' ? state.shortPositions : {};
  state.ownedItems = state.ownedItems && typeof state.ownedItems === 'object' ? state.ownedItems : {};
  state.equipped = state.equipped && typeof state.equipped === 'object' ? state.equipped : {};
  state.vehicleTuning = state.vehicleTuning && typeof state.vehicleTuning === 'object' ? state.vehicleTuning : {};
  state.watchlist = Array.isArray(state.watchlist) ? state.watchlist : [];
  state.limitOrders = Array.isArray(state.limitOrders)
    ? state.limitOrders.filter(
        (o) =>
          o &&
          typeof o.ticker === 'string' &&
          (o.side === 'buy' || o.side === 'sell') &&
          Number.isInteger(o.shares) &&
          o.shares > 0 &&
          Number.isInteger(o.targetPriceCents) &&
          o.targetPriceCents > 0
      )
    : [];
  state.activeOps = Array.isArray(state.activeOps)
    ? state.activeOps.filter(
        (op) =>
          op &&
          typeof op.opId === 'string' &&
          Number.isInteger(op.endTick) &&
          Number.isInteger(op.payoutCents)
      )
    : [];
  state.lastDividendCycle = Number.isInteger(state.lastDividendCycle)
    ? state.lastDividendCycle
    : Math.floor((state.market?.tickIndex || 0) / 16);

  const rawBurner = state.burner && typeof state.burner === 'object' ? state.burner : {};
  const rawStory = rawBurner.story && typeof rawBurner.story === 'object' ? rawBurner.story : {};
  state.burner = {
    messages: Array.isArray(rawBurner.messages) ? rawBurner.messages.slice(0, 24) : [],
    rep: {
      lucia: Math.max(0, Math.min(100, Math.round(Number(rawBurner.rep?.lucia ?? 15)))),
      cal: Math.max(0, Math.min(100, Math.round(Number(rawBurner.rep?.cal ?? 10)))),
      boobie: Math.max(0, Math.min(100, Math.round(Number(rawBurner.rep?.boobie ?? 5)))),
      drequan: Math.max(0, Math.min(100, Math.round(Number(rawBurner.rep?.drequan ?? 5)))),
      raul: Math.max(0, Math.min(100, Math.round(Number(rawBurner.rep?.raul ?? 0)))),
      brian: Math.max(0, Math.min(100, Math.round(Number(rawBurner.rep?.brian ?? 5)))),
    },
    lastCycle: Number.isInteger(rawBurner.lastCycle)
      ? rawBurner.lastCycle
      : Math.floor((state.market?.tickIndex || 0) / 10),
    lastPingTick: rawBurner.lastPingTick && typeof rawBurner.lastPingTick === 'object' ? rawBurner.lastPingTick : {},
    story: {
      chapterIdx: Math.max(0, Math.round(Number(rawStory.chapterIdx ?? 0))),
      choices: rawStory.choices && typeof rawStory.choices === 'object' ? rawStory.choices : {},
      completed: Boolean(rawStory.completed),
    },
  };

  const rawDark = state.darkMarket && typeof state.darkMarket === 'object' ? state.darkMarket : {};
  state.darkMarket = {
    prices: {
      VICE: Math.max(20, Math.round(Number(rawDark.prices?.VICE ?? 1200))),
      GATOR: Math.max(10, Math.round(Number(rawDark.prices?.GATOR ?? 240))),
      BLOW: Math.max(100, Math.round(Number(rawDark.prices?.BLOW ?? 18500))),
    },
    history: {
      VICE: Array.isArray(rawDark.history?.VICE) ? rawDark.history.VICE.slice(-40) : [1200],
      GATOR: Array.isArray(rawDark.history?.GATOR) ? rawDark.history.GATOR.slice(-40) : [240],
      BLOW: Array.isArray(rawDark.history?.BLOW) ? rawDark.history.BLOW.slice(-40) : [18500],
    },
    holdings: rawDark.holdings && typeof rawDark.holdings === 'object' ? rawDark.holdings : {},
    pumpBoosts: rawDark.pumpBoosts && typeof rawDark.pumpBoosts === 'object' ? rawDark.pumpBoosts : {},
    lastPumpTick: rawDark.lastPumpTick && typeof rawDark.lastPumpTick === 'object' ? rawDark.lastPumpTick : {},
    pumpStreak: rawDark.pumpStreak && typeof rawDark.pumpStreak === 'object' ? rawDark.pumpStreak : {},
    lastRugTick: rawDark.lastRugTick && typeof rawDark.lastRugTick === 'object' ? rawDark.lastRugTick : {},
    lastTick: Number.isInteger(rawDark.lastTick) ? rawDark.lastTick : state.market?.tickIndex || 0,
  };

  state.hustle =
    state.hustle && typeof state.hustle === 'object'
      ? {
          cycleIdx: Number.isInteger(state.hustle.cycleIdx) ? state.hustle.cycleIdx : -1,
          baseline: {
            trades: Math.max(0, Math.round(Number(state.hustle.baseline?.trades ?? 0))),
            claims: Math.max(0, Math.round(Number(state.hustle.baseline?.claims ?? 0))),
            buys: Math.max(0, Math.round(Number(state.hustle.baseline?.buys ?? 0))),
          },
          claimedIds:
            state.hustle.claimedIds && typeof state.hustle.claimedIds === 'object'
              ? state.hustle.claimedIds
              : {},
        }
      : { cycleIdx: -1, baseline: { trades: 0, claims: 0, buys: 0 }, claimedIds: {} };

  state.contracts =
    state.contracts && typeof state.contracts === 'object'
      ? {
          claimedIds:
            state.contracts.claimedIds && typeof state.contracts.claimedIds === 'object'
              ? state.contracts.claimedIds
              : {},
        }
      : { claimedIds: {} };

  state.bleeterFeed = Array.isArray(state.bleeterFeed) ? state.bleeterFeed.slice(0, 24) : [];
  state.turfCooldowns = state.turfCooldowns && typeof state.turfCooldowns === 'object' ? state.turfCooldowns : {};
  state.turfRaid = state.turfRaid && typeof state.turfRaid === 'object' ? state.turfRaid : null;
  state.lastTurfRaidCheckTick = Number.isInteger(state.lastTurfRaidCheckTick)
    ? state.lastTurfRaidCheckTick
    : state.market?.tickIndex || 0;
  state.verifiedRumors = state.verifiedRumors && typeof state.verifiedRumors === 'object' ? state.verifiedRumors : {};
  state.darkDropsClaimed = state.darkDropsClaimed && typeof state.darkDropsClaimed === 'object' ? state.darkDropsClaimed : {};
  state.achievements = state.achievements && typeof state.achievements === 'object' ? state.achievements : {};
  state.claimedAchievements = state.claimedAchievements && typeof state.claimedAchievements === 'object' ? state.claimedAchievements : {};
  const rawStreak = state.syndicateStreak && typeof state.syndicateStreak === 'object' ? state.syndicateStreak : {};
  state.syndicateStreak = {
    count: Math.max(0, Math.min(7, Math.round(Number(rawStreak.count ?? 0)))),
    lastCycleIdx: Number.isInteger(rawStreak.lastCycleIdx) ? rawStreak.lastCycleIdx : -1,
  };
  state.stats = state.stats && typeof state.stats === 'object' ? state.stats : { totalTrades: 0, bestTradeProfitCents: 0, claimsCount: 0 };
  state.stats.racesWon = Math.max(0, Math.round(Number(state.stats.racesWon ?? 0)));
  state.stats.escapesWon = Math.max(0, Math.round(Number(state.stats.escapesWon ?? 0)));
  state.ledger = Array.isArray(state.ledger) ? state.ledger : [];
  state.netWorthHistory = Array.isArray(state.netWorthHistory) ? state.netWorthHistory : [{ ts: Date.now(), value: state.cashCents }];

  // Migrate legacy pre-rebrand tickers if present in an older save
  const LEGACY_TICKER_MAP = {
    VLT: 'VPD',
    SLR: 'ARW',
    CRG: 'ALM',
    PLX: 'WHZ',
    BIO: 'BTP',
    AEG: 'GRP',
    MRN: 'A1A',
    PLM: 'JOH',
    LPU: 'LWP',
    SKY: 'BCK',
    VOX: 'ORR',
    ORX: 'RON',
    LEX: 'BAWSAQ',
  };
  const mapTicker = (t) => LEGACY_TICKER_MAP[t] || t;

  if (state.holdings) {
    const remapped = {};
    for (const [k, v] of Object.entries(state.holdings)) {
      remapped[mapTicker(k)] = v;
    }
    state.holdings = remapped;
  }

  state.watchlist = [...new Set(state.watchlist.map(mapTicker))];
  state.limitOrders = state.limitOrders.map((o) => ({ ...o, ticker: mapTicker(o.ticker) }));

  for (const entry of state.ledger) {
    if (entry && entry.ticker) entry.ticker = mapTicker(entry.ticker);
  }

  if (state.market && typeof state.market === 'object') {
    for (const dictKey of ['prices', 'prevDayPrices', 'history1H', 'history1D', 'history1M']) {
      if (state.market[dictKey] && typeof state.market[dictKey] === 'object') {
        const nextDict = {};
        for (const [k, v] of Object.entries(state.market[dictKey])) {
          nextDict[mapTicker(k)] = v;
        }
        state.market[dictKey] = nextDict;
      }
    }
    if (Array.isArray(state.market.news)) {
      for (const item of state.market.news) {
        if (!item) continue;
        if (item.targetTicker) item.targetTicker = mapTicker(item.targetTicker);
        if (Array.isArray(item.affectedTickers)) {
          item.affectedTickers = item.affectedTickers.map(mapTicker);
        }
      }
    }
  }

  const legacyActive =
    (Array.isArray(raw.ledger) && raw.ledger.length > 0) ||
    Number(raw.stats?.totalTrades || 0) > 0 ||
    Object.keys(state.ownedItems || {}).length > 0;
  const rawOnb = raw.onboarding && typeof raw.onboarding === 'object' ? raw.onboarding : null;
  state.onboarding = rawOnb
    ? {
        completed: Boolean(rawOnb.completed),
        starterPath: typeof rawOnb.starterPath === 'string' ? rawOnb.starterPath : null,
        completedAt: Number.isFinite(Number(rawOnb.completedAt)) ? Number(rawOnb.completedAt) : null,
      }
    : {
        completed: legacyActive,
        starterPath: null,
        completedAt: null,
      };

  const rawH3 = raw.heist3d && typeof raw.heist3d === 'object' ? raw.heist3d : {};
  state.heist3d = {
    hiredCrew: rawH3.hiredCrew && typeof rawH3.hiredCrew === 'object' ? { ...rawH3.hiredCrew } : {},
    completedContracts:
      rawH3.completedContracts && typeof rawH3.completedContracts === 'object'
        ? { ...rawH3.completedContracts }
        : {},
    contractCooldowns:
      rawH3.contractCooldowns && typeof rawH3.contractCooldowns === 'object'
        ? { ...rawH3.contractCooldowns }
        : {},
    repeatCounts:
      rawH3.repeatCounts && typeof rawH3.repeatCounts === 'object' ? { ...rawH3.repeatCounts } : {},
    unlockedRewards:
      rawH3.unlockedRewards && typeof rawH3.unlockedRewards === 'object'
        ? { ...rawH3.unlockedRewards }
        : {},
    bestScore: Math.max(0, Math.round(Number(rawH3.bestScore ?? 0))),
    longestCombo: Math.max(0, Math.round(Number(rawH3.longestCombo ?? 0))),
    ghostRuns: Math.max(0, Math.round(Number(rawH3.ghostRuns ?? 0))),
    heists3dCompleted: Math.max(0, Math.round(Number(rawH3.heists3dCompleted ?? 0))),
    apcDefeated: Math.max(0, Math.round(Number(rawH3.apcDefeated ?? 0))),
    dailyCleared: Math.max(0, Math.round(Number(rawH3.dailyCleared ?? 0))),
    totalRagdolls: Math.max(0, Math.round(Number(rawH3.totalRagdolls ?? 0))),
  };

  const rawTier = state.settings?.graphicsTier;
  const rawBlood = state.settings?.bloodMode;
  state.settings = {
    lang: state.settings?.lang === 'en' ? 'en' : 'hr',
    sound: Boolean(state.settings?.sound),
    haptics: Boolean(state.settings?.haptics),
    aimAssist: state.settings?.aimAssist === undefined ? true : Boolean(state.settings.aimAssist),
    visualEffects: state.settings?.visualEffects === 'reduced' ? 'reduced' : 'full',
    graphicsTier: rawTier === 'low' || rawTier === 'medium' || rawTier === 'high' ? rawTier : 'auto',
    bloodMode: rawBlood === 'off' || rawBlood === 'reduced' ? rawBlood : 'full',
    theme: typeof state.settings?.theme === 'string' ? state.settings.theme : 'neon-sunset',
    wallpaper: typeof state.settings?.wallpaper === 'string' ? state.settings.wallpaper : 'default',
    ringtone: typeof state.settings?.ringtone === 'string' ? state.settings.ringtone : 'default',
  };

  return state;
}

/**
 * Validates and parses an imported JSON save string.
 * Rejects malformed JSON or structurally invalid saves.
 */
export function parseAndValidateSaveJson(jsonText) {
  if (typeof jsonText !== 'string' || jsonText.trim().length === 0) {
    return { ok: false, error: 'empty_input' };
  }

  let parsed;
  try {
    parsed = JSON.parse(jsonText);
  } catch {
    return { ok: false, error: 'malformed_json' };
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { ok: false, error: 'invalid_root' };
  }

  if (!Number.isInteger(parsed.saveSeed) || parsed.saveSeed <= 0) {
    return { ok: false, error: 'invalid_seed' };
  }

  if (!Number.isInteger(parsed.cashCents) || parsed.cashCents < 0) {
    return { ok: false, error: 'invalid_cash' };
  }

  if (!parsed.market || typeof parsed.market !== 'object' || !parsed.market.prices || !Number.isInteger(parsed.market.tickIndex)) {
    return { ok: false, error: 'invalid_market' };
  }

  // Validate holdings integers
  if (parsed.holdings && typeof parsed.holdings === 'object') {
    for (const pos of Object.values(parsed.holdings)) {
      if (!pos || !Number.isInteger(pos.shares) || pos.shares < 0 || !Number.isInteger(pos.totalCostCents) || pos.totalCostCents < 0) {
        return { ok: false, error: 'invalid_holdings' };
      }
    }
  }

  // Validate heist3d integers if present
  if (parsed.heist3d !== undefined) {
    if (!parsed.heist3d || typeof parsed.heist3d !== 'object' || Array.isArray(parsed.heist3d)) {
      return { ok: false, error: 'invalid_heist3d' };
    }
    for (const numKey of ['bestScore', 'longestCombo', 'ghostRuns', 'heists3dCompleted', 'totalRagdolls']) {
      const v = parsed.heist3d[numKey];
      if (v !== undefined && (!Number.isInteger(v) || v < 0)) {
        return { ok: false, error: 'invalid_heist3d_stats' };
      }
    }
  }

  try {
    const migrated = migrateSaveState(parsed);
    return { ok: true, state: migrated };
  } catch {
    return { ok: false, error: 'migration_failed' };
  }
}
