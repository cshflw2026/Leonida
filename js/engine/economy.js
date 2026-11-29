// Pure economy, trading, Bazaar, property income, ranks, achievements, and prestige engine

import { CATALOG_MAP } from '../data/catalog.js';
import { COMPANIES } from '../data/companies.js';
import { RANKS } from '../data/ranks.js';
import { calcFeeCents, calcResaleCents, STARTING_CASH_CENTS } from './money.js';

export const DAY_MS = 24 * 60 * 60 * 1000;
export const PRESTIGE_THRESHOLD_CENTS = 10_000_000_000; // $100,000,000
export const MAX_LEDGER_ENTRIES = 200;
export const MAX_NET_WORTH_POINTS = 240;

/**
 * Computes current broker fee in basis points based on owned licenses and prestige.
 * Base: 50 bps (0.50%). Silver: 25 bps. Gold: 10 bps. Platinum: 0 bps.
 * Prestige reduces fee by 5 bps (0.05%) per level, down to floor 0.
 */
export function getBrokerFeeBps(state) {
  const owned = state.ownedItems || {};
  let baseBps = 50;
  if (owned['broker-platinum']) baseBps = 0;
  else if (owned['broker-gold']) baseBps = 10;
  else if (owned['broker-silver']) baseBps = 25;

  const prestigeDiscount = (state.prestigeCount || 0) * 5;
  return Math.max(0, baseBps - prestigeDiscount);
}

/**
 * Computes News Wire Pro level (0..3).
 */
export function getNewsWireLevel(state) {
  const owned = state.ownedItems || {};
  if (owned['newswire-3']) return 3;
  if (owned['newswire-2']) return 2;
  if (owned['newswire-1']) return 1;
  return 0;
}

/**
 * Computes maximum watchlist slots (4 base, 8 with +1, 12 with +2).
 */
export function getMaxWatchlistSlots(state) {
  const owned = state.ownedItems || {};
  if (owned['watchlist-plus-2']) return 12;
  if (owned['watchlist-plus-1']) return 8;
  return 4;
}

/**
 * Computes total stock portfolio market value in integer cents.
 */
export function getPortfolioValueCents(state) {
  let total = 0;
  for (const [ticker, pos] of Object.entries(state.holdings || {})) {
    if (pos && pos.shares > 0) {
      const price = state.market.prices[ticker] || 0;
      total += pos.shares * price;
    }
  }
  return total;
}

/**
 * Computes total 60% resale value of all resellable owned items in integer cents.
 */
export function getAssetsResaleValueCents(state) {
  let total = 0;
  for (const itemId of Object.keys(state.ownedItems || {})) {
    const item = CATALOG_MAP[itemId];
    if (item && item.resellable) {
      total += calcResaleCents(item.priceCents);
    }
  }
  return total;
}

/**
 * Computes total net worth in integer cents (cash + stocks + asset resale value).
 */
export function getNetWorthCents(state) {
  return state.cashCents + getPortfolioValueCents(state) + getAssetsResaleValueCents(state);
}

/**
 * Computes current rank index (0..RANKS.length-1) from net worth.
 */
export function getRankForNetWorth(netWorthCents) {
  let idx = 0;
  for (let i = 0; i < RANKS.length; i++) {
    if (netWorthCents >= RANKS[i].thresholdCents) idx = i;
  }
  return idx;
}

function appendLedger(state, entry) {
  state.ledger.unshift({
    id: `tx-${state.nextTxId++}`,
    ts: entry.ts,
    type: entry.type,
    amountCents: entry.amountCents,
    detail: entry.detail || '',
    balanceAfterCents: state.cashCents,
  });
  if (state.ledger.length > MAX_LEDGER_ENTRIES) {
    state.ledger.length = MAX_LEDGER_ENTRIES;
  }
}

export function recordNetWorthSnapshot(state, nowMs) {
  const nw = getNetWorthCents(state);
  const arr = state.netWorthHistory;
  const last = arr[arr.length - 1];
  if (!last || nowMs - last.ts >= 15_000 || last.value !== nw) {
    arr.push({ ts: nowMs, value: nw });
    if (arr.length > MAX_NET_WORTH_POINTS) arr.shift();
  }
}

/**
 * Buys integer shares of a stock at current market price + broker fee.
 */
export function buyStock(state, ticker, shares, nowMs) {
  const qty = Math.floor(shares);
  if (!Number.isInteger(qty) || qty <= 0) {
    return { ok: false, error: 'invalid_qty' };
  }
  const priceCents = state.market.prices[ticker];
  if (!priceCents || priceCents <= 0) {
    return { ok: false, error: 'invalid_ticker' };
  }

  const grossCents = qty * priceCents;
  const feeBps = getBrokerFeeBps(state);
  const feeCents = calcFeeCents(grossCents, feeBps);
  const totalCostCents = grossCents + feeCents;

  if (state.cashCents < totalCostCents) {
    return { ok: false, error: 'insufficient_funds', neededCents: totalCostCents - state.cashCents };
  }

  state.cashCents -= totalCostCents;
  const existing = state.holdings[ticker] || { shares: 0, totalCostCents: 0 };
  existing.shares += qty;
  existing.totalCostCents += totalCostCents;
  state.holdings[ticker] = existing;
  state.stats.totalTrades = (state.stats.totalTrades || 0) + 1;

  appendLedger(state, {
    ts: nowMs,
    type: 'buy_stock',
    amountCents: -totalCostCents,
    detail: `${qty}× ${ticker} @ ${priceCents}`,
  });

  recordNetWorthSnapshot(state, nowMs);
  const unlocked = evaluateProgression(state);

  return {
    ok: true,
    ticker,
    shares: qty,
    priceCents,
    feeCents,
    totalCostCents,
    ...unlocked,
  };
}

/**
 * Sells integer shares of a stock at current market price minus broker fee.
 */
export function sellStock(state, ticker, shares, nowMs) {
  const qty = Math.floor(shares);
  if (!Number.isInteger(qty) || qty <= 0) {
    return { ok: false, error: 'invalid_qty' };
  }
  const existing = state.holdings[ticker];
  if (!existing || existing.shares < qty) {
    return { ok: false, error: 'insufficient_shares' };
  }
  const priceCents = state.market.prices[ticker];
  if (!priceCents || priceCents <= 0) {
    return { ok: false, error: 'invalid_ticker' };
  }

  const grossCents = qty * priceCents;
  const feeBps = getBrokerFeeBps(state);
  const feeCents = calcFeeCents(grossCents, feeBps);
  const proceedsCents = Math.max(0, grossCents - feeCents);

  // Proportional cost basis reduction in integer cents
  const costBasisSold =
    qty === existing.shares
      ? existing.totalCostCents
      : Math.round((existing.totalCostCents * qty) / existing.shares);

  const realizedProfitCents = proceedsCents - costBasisSold;

  existing.shares -= qty;
  existing.totalCostCents = Math.max(0, existing.totalCostCents - costBasisSold);
  if (existing.shares === 0) {
    delete state.holdings[ticker];
  } else {
    state.holdings[ticker] = existing;
  }

  state.cashCents += proceedsCents;
  state.stats.totalTrades = (state.stats.totalTrades || 0) + 1;
  if (realizedProfitCents > (state.stats.bestTradeProfitCents || 0)) {
    state.stats.bestTradeProfitCents = realizedProfitCents;
  }

  appendLedger(state, {
    ts: nowMs,
    type: 'sell_stock',
    amountCents: proceedsCents,
    detail: `${qty}× ${ticker} @ ${priceCents}`,
  });

  recordNetWorthSnapshot(state, nowMs);
  const unlocked = evaluateProgression(state);

  return {
    ok: true,
    ticker,
    shares: qty,
    priceCents,
    feeCents,
    proceedsCents,
    realizedProfitCents,
    ...unlocked,
  };
}

/**
 * Purchases an item from the Bazaar.
 */
export function buyCatalogItem(state, itemId, nowMs) {
  const item = CATALOG_MAP[itemId];
  if (!item) return { ok: false, error: 'invalid_item' };

  if (item.unique && state.ownedItems[itemId]) {
    return { ok: false, error: 'already_owned' };
  }
  if (item.requires && !state.ownedItems[item.requires]) {
    return { ok: false, error: 'missing_prerequisite', requires: item.requires };
  }
  if (state.cashCents < item.priceCents) {
    return { ok: false, error: 'insufficient_funds', neededCents: item.priceCents - state.cashCents };
  }

  state.cashCents -= item.priceCents;
  state.ownedItems[itemId] = {
    purchasedAt: nowMs,
    lastClaimAt: item.category === 'properties' ? nowMs : undefined,
  };

  // Auto-equip cosmetic/theme/wallpaper/ringtone on purchase for immediate satisfaction
  if (item.themeId) state.settings.theme = item.themeId;
  if (item.wallpaperId) state.settings.wallpaper = item.wallpaperId;
  if (item.ringtoneId) state.settings.ringtone = item.ringtoneId;
  if (item.slot) state.equipped[item.slot] = itemId;

  appendLedger(state, {
    ts: nowMs,
    type: 'buy_item',
    amountCents: -item.priceCents,
    detail: itemId,
  });

  recordNetWorthSnapshot(state, nowMs);
  const unlocked = evaluateProgression(state);

  return {
    ok: true,
    item,
    ...unlocked,
  };
}

/**
 * Sells a resellable owned item for 60% of its price.
 */
export function sellCatalogItem(state, itemId, nowMs) {
  const item = CATALOG_MAP[itemId];
  if (!item || !item.resellable) return { ok: false, error: 'not_resellable' };
  if (!state.ownedItems[itemId]) return { ok: false, error: 'not_owned' };

  const resaleCents = calcResaleCents(item.priceCents);
  delete state.ownedItems[itemId];

  // Unequip if currently equipped
  if (item.slot && state.equipped[item.slot] === itemId) {
    delete state.equipped[item.slot];
  }

  state.cashCents += resaleCents;

  appendLedger(state, {
    ts: nowMs,
    type: 'sell_item',
    amountCents: resaleCents,
    detail: itemId,
  });

  recordNetWorthSnapshot(state, nowMs);
  return { ok: true, item, resaleCents };
}

/**
 * Computes accrued property gross income, upkeep, and net claimable cents (capped at 24h).
 * Negative clock deltas are clamped to 0.
 */
export function getPropertyAccrual(state, itemId, nowMs) {
  const item = CATALOG_MAP[itemId];
  const owned = state.ownedItems[itemId];
  if (!item || item.category !== 'properties' || !owned) {
    return { grossCents: 0, upkeepCents: 0, netCents: 0, capReached: false, progress: 0 };
  }

  const lastClaim = owned.lastClaimAt ?? owned.purchasedAt ?? nowMs;
  const elapsedMs = Math.max(0, Math.min(DAY_MS, nowMs - lastClaim));
  const prestigeMult = 1 + (state.prestigeCount || 0) * 0.1;

  const grossCents = Math.round((item.dailyGrossCents * prestigeMult * elapsedMs) / DAY_MS);
  const upkeepCents = Math.round((item.dailyUpkeepCents * elapsedMs) / DAY_MS);
  const netCents = Math.max(0, grossCents - upkeepCents);

  return {
    grossCents,
    upkeepCents,
    netCents,
    capReached: elapsedMs >= DAY_MS,
    progress: elapsedMs / DAY_MS,
  };
}

/**
 * Claims accrued income from one property.
 */
export function claimPropertyIncome(state, itemId, nowMs) {
  const accrual = getPropertyAccrual(state, itemId, nowMs);
  if (accrual.netCents <= 0) {
    return { ok: false, error: 'nothing_to_claim' };
  }

  state.ownedItems[itemId].lastClaimAt = nowMs;
  state.cashCents += accrual.netCents;
  state.stats.claimsCount = (state.stats.claimsCount || 0) + 1;

  appendLedger(state, {
    ts: nowMs,
    type: 'claim_income',
    amountCents: accrual.grossCents,
    detail: itemId,
  });

  if (accrual.upkeepCents > 0) {
    appendLedger(state, {
      ts: nowMs,
      type: 'upkeep_tax',
      amountCents: -accrual.upkeepCents,
      detail: itemId,
    });
  }

  recordNetWorthSnapshot(state, nowMs);
  const unlocked = evaluateProgression(state);

  return {
    ok: true,
    ...accrual,
    ...unlocked,
  };
}

/**
 * Claims accrued income from all owned properties at once.
 */
export function claimAllProperties(state, nowMs) {
  let totalGross = 0;
  let totalUpkeep = 0;
  let totalNet = 0;
  const claimedIds = [];

  for (const itemId of Object.keys(state.ownedItems || {})) {
    const item = CATALOG_MAP[itemId];
    if (!item || item.category !== 'properties') continue;
    const acc = getPropertyAccrual(state, itemId, nowMs);
    if (acc.netCents > 0) {
      state.ownedItems[itemId].lastClaimAt = nowMs;
      totalGross += acc.grossCents;
      totalUpkeep += acc.upkeepCents;
      totalNet += acc.netCents;
      claimedIds.push(itemId);
    }
  }

  if (totalNet <= 0) {
    return { ok: false, error: 'nothing_to_claim' };
  }

  state.cashCents += totalNet;
  state.stats.claimsCount = (state.stats.claimsCount || 0) + 1;

  appendLedger(state, {
    ts: nowMs,
    type: 'claim_income',
    amountCents: totalGross,
    detail: `${claimedIds.length}×`,
  });

  if (totalUpkeep > 0) {
    appendLedger(state, {
      ts: nowMs,
      type: 'upkeep_tax',
      amountCents: -totalUpkeep,
      detail: `${claimedIds.length}×`,
    });
  }

  recordNetWorthSnapshot(state, nowMs);
  const unlocked = evaluateProgression(state);

  return {
    ok: true,
    grossCents: totalGross,
    upkeepCents: totalUpkeep,
    netCents: totalNet,
    claimedIds,
    ...unlocked,
  };
}

/**
 * Toggles a ticker in the player's watchlist respecting max slots.
 */
export function toggleWatchlist(state, ticker) {
  const idx = state.watchlist.indexOf(ticker);
  if (idx >= 0) {
    state.watchlist.splice(idx, 1);
    return { ok: true, watched: false };
  }
  const max = getMaxWatchlistSlots(state);
  if (state.watchlist.length >= max) {
    return { ok: false, error: 'watchlist_full', max };
  }
  state.watchlist.push(ticker);
  return { ok: true, watched: true };
}

/**
 * Evaluates rank-ups and achievement unlocks.
 */
export function evaluateProgression(state) {
  const nw = getNetWorthCents(state);
  const newRankIdx = getRankForNetWorth(nw);
  const prevRankIdx = state.highestRankIdx || 0;
  let rankedUpTo = null;

  if (newRankIdx > prevRankIdx) {
    state.highestRankIdx = newRankIdx;
    rankedUpTo = RANKS[newRankIdx];
  }

  const ownedKeys = Object.keys(state.ownedItems || {});
  const holdingTickers = Object.keys(state.holdings || {}).filter((t) => state.holdings[t]?.shares > 0);
  const ownedVehicles = ownedKeys.filter((id) => CATALOG_MAP[id]?.category === 'vehicles').length;
  const ownedProps = ownedKeys.filter((id) => CATALOG_MAP[id]?.category === 'properties').length;
  const ownedLegacy = ownedKeys.filter((id) => CATALOG_MAP[id]?.category === 'legacy').length;

  const checks = {
    first_trade: (state.stats.totalTrades || 0) >= 1,
    ten_trades: (state.stats.totalTrades || 0) >= 10,
    fifty_trades: (state.stats.totalTrades || 0) >= 50,
    profit_10k: (state.stats.bestTradeProfitCents || 0) >= 1_000_000,
    profit_250k: (state.stats.bestTradeProfitCents || 0) >= 25_000_000,
    profit_5m: (state.stats.bestTradeProfitCents || 0) >= 500_000_000,
    diversified_5: holdingTickers.length >= 5,
    diversified_all: holdingTickers.length >= COMPANIES.length,
    first_bazaar: ownedKeys.length >= 1,
    first_vehicle: ownedVehicles >= 1,
    five_vehicles: ownedVehicles >= 5,
    first_property: ownedProps >= 1,
    five_properties: ownedProps >= 5,
    claim_income: (state.stats.claimsCount || 0) >= 1,
    zero_fee_broker: Boolean(state.ownedItems['broker-platinum']),
    insider_club: Boolean(state.ownedItems['insider-contact']),
    nw_100k: nw >= 10_000_000,
    nw_1m: nw >= 100_000_000,
    nw_10m: nw >= 1_000_000_000,
    nw_100m: nw >= 10_000_000_000,
    legacy_owner: ownedLegacy >= 1,
    prestige_1: (state.prestigeCount || 0) >= 1,
  };

  const newlyUnlockedAchievements = [];
  for (const [achId, passed] of Object.entries(checks)) {
    if (passed && !state.achievements[achId]) {
      state.achievements[achId] = Date.now();
      newlyUnlockedAchievements.push(achId);
    }
  }

  return { rankedUpTo, newlyUnlockedAchievements };
}

/**
 * Triggers "Fresh Start" prestige if net worth >= $100M.
 * Resets cash, holdings and assets; keeps prestige count, stats/achievements, and grants permanent bonuses.
 */
export function triggerPrestige(state, nowMs) {
  const nw = getNetWorthCents(state);
  if (nw < PRESTIGE_THRESHOLD_CENTS) {
    return { ok: false, error: 'threshold_not_met' };
  }

  state.prestigeCount = (state.prestigeCount || 0) + 1;
  state.cashCents = STARTING_CASH_CENTS;
  state.holdings = {};
  state.ownedItems = {};
  state.equipped = {};
  state.highestRankIdx = 0;
  state.settings.theme = 'neon-sunset';
  state.settings.wallpaper = 'default';
  state.settings.ringtone = 'default';
  state.netWorthHistory = [{ ts: nowMs, value: STARTING_CASH_CENTS }];

  appendLedger(state, {
    ts: nowMs,
    type: 'prestige_reset',
    amountCents: STARTING_CASH_CENTS,
    detail: `P${state.prestigeCount}`,
  });

  const unlocked = evaluateProgression(state);
  return { ok: true, prestigeCount: state.prestigeCount, ...unlocked };
}
