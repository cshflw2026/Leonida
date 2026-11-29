// Save state schema, creation, migration, and JSON import validation (zero DOM dependencies)

import { STARTING_CASH_CENTS } from './money.js';
import { createMarketState, advanceMarketTicks } from './market.js';

export const SAVE_SCHEMA_VERSION = 1;
export const APP_VERSION = '1.0.0';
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
    alias: 'Vico',
    cashCents: STARTING_CASH_CENTS,
    prestigeCount: 0,
    highestRankIdx: 0,
    nextTxId: 1,
    holdings: {},
    ownedItems: {},
    equipped: {},
    watchlist: ['VLT', 'PLM', 'BIO'],
    achievements: {},
    stats: {
      totalTrades: 0,
      bestTradeProfitCents: 0,
      claimsCount: 0,
    },
    ledger: [],
    netWorthHistory: [{ ts: nowMs, value: STARTING_CASH_CENTS }],
    market,
    settings: {
      lang: 'hr',
      sound: false,
      haptics: false,
      visualEffects: 'full', // 'full' | 'reduced'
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

  // Ensure integer cents & safe defaults
  state.cashCents = Math.max(0, Math.round(Number(state.cashCents ?? 0)));
  state.prestigeCount = Math.max(0, Math.round(Number(state.prestigeCount ?? 0)));
  state.highestRankIdx = Math.max(0, Math.round(Number(state.highestRankIdx ?? 0)));
  state.nextTxId = Math.max(1, Math.round(Number(state.nextTxId ?? 1)));
  state.alias = typeof state.alias === 'string' && state.alias.trim() ? state.alias.trim().slice(0, 20) : 'Vico';

  state.holdings = state.holdings && typeof state.holdings === 'object' ? state.holdings : {};
  state.ownedItems = state.ownedItems && typeof state.ownedItems === 'object' ? state.ownedItems : {};
  state.equipped = state.equipped && typeof state.equipped === 'object' ? state.equipped : {};
  state.watchlist = Array.isArray(state.watchlist) ? state.watchlist : [];
  state.achievements = state.achievements && typeof state.achievements === 'object' ? state.achievements : {};
  state.stats = state.stats && typeof state.stats === 'object' ? state.stats : { totalTrades: 0, bestTradeProfitCents: 0, claimsCount: 0 };
  state.ledger = Array.isArray(state.ledger) ? state.ledger : [];
  state.netWorthHistory = Array.isArray(state.netWorthHistory) ? state.netWorthHistory : [{ ts: Date.now(), value: state.cashCents }];

  state.settings = {
    lang: state.settings?.lang === 'en' ? 'en' : 'hr',
    sound: Boolean(state.settings?.sound),
    haptics: Boolean(state.settings?.haptics),
    visualEffects: state.settings?.visualEffects === 'reduced' ? 'reduced' : 'full',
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

  try {
    const migrated = migrateSaveState(parsed);
    return { ok: true, state: migrated };
  } catch {
    return { ok: false, error: 'migration_failed' };
  }
}
