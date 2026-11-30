// Pure economy, trading, Bazaar, property income, ranks, achievements, and prestige engine

import { CATALOG_MAP } from '../data/catalog.js';
import { COMPANIES } from '../data/companies.js';
import { DISTRICTS, PROPERTY_TO_DISTRICT } from '../data/districts.js';
import { BURNER_CONTACT_MAP, BURNER_SCENARIOS, BURNER_SCENARIO_MAP } from '../data/burner.js';
import { RANKS, ACHIEVEMENTS } from '../data/ranks.js';
import { calcFeeCents, calcResaleCents, STARTING_CASH_CENTS } from './money.js';

export const DAY_MS = 24 * 60 * 60 * 1000;
export const PRESTIGE_THRESHOLD_CENTS = 10_000_000_000; // $100,000,000
export const MAX_LEDGER_ENTRIES = 200;
export const MAX_NET_WORTH_POINTS = 240;

export const MAX_LIMIT_ORDERS = 12;
export const HUSTLE_CYCLE_TICKS = 120; // New deterministic hustle cycle every ~30 minutes of ticks
export const MAX_PROPERTY_LEVEL = 5;
export const DIVIDEND_INTERVAL_TICKS = 16; // Every ~4 minutes of 15s ticks
export const BOARD_SEAT_THRESHOLD_CENTS = 5_000_000; // $50,000 stake unlocks Board Seat (+50% dividend)
export const MAX_ACTIVE_OPS = 2;
export const BURNER_INTERVAL_TICKS = 10;
export const BURNER_PING_COOLDOWN_TICKS = 6;
export const MAX_BURNER_MESSAGES = 20;

export const VICE_OPS = [
  {
    id: 'op_keys_run',
    stakeCents: 150_000, // $1,500
    payoutCents: 290_000, // $2,900
    durationTicks: 3,
    baseChancePct: 72,
    bonusPct: 14,
    bonusType: 'vehicle',
  },
  {
    id: 'op_club_promo',
    stakeCents: 1_200_000, // $12,000
    payoutCents: 2_450_000, // $24,500
    durationTicks: 4,
    baseChancePct: 68,
    bonusPct: 15,
    bonusType: 'drip',
  },
  {
    id: 'op_port_cargo',
    stakeCents: 7_500_000, // $75,000
    payoutCents: 15_600_000, // $156,000
    durationTicks: 6,
    baseChancePct: 64,
    bonusPct: 16,
    bonusType: 'property',
  },
  {
    id: 'op_rialto_convoy',
    stakeCents: 45_000_000, // $450,000
    payoutCents: 96_000_000, // $960,000
    durationTicks: 8,
    baseChancePct: 60,
    bonusPct: 18,
    bonusType: 'fleet',
  },
  {
    id: 'op_vcia_heist',
    stakeCents: 250_000_000, // $2,500,000
    payoutCents: 560_000_000, // $5,600,000
    durationTicks: 12,
    baseChancePct: 58,
    bonusPct: 22,
    bonusType: 'empire',
  },
];
export const VICE_OP_MAP = Object.fromEntries(VICE_OPS.map((o) => [o.id, o]));

/**
 * Computes passive collection set bonuses from equipped gear, vehicles, and properties.
 */
export function getSetBonuses(state) {
  const eq = state.equipped || {};
  const ownedKeys = Object.keys(state.ownedItems || {});
  const vehicleCount = ownedKeys.filter((id) => CATALOG_MAP[id]?.category === 'vehicles').length;
  const propertyCount = ownedKeys.filter((id) => CATALOG_MAP[id]?.category === 'properties').length;

  const dripActive = Boolean(eq.outfit && eq.watch && eq.jewelry);
  const garageActive = vehicleCount >= 4;
  const baronActive = propertyCount >= 4;

  return {
    dripActive,
    garageActive,
    baronActive,
    vehicleCount,
    propertyCount,
    equippedSlots: [eq.outfit, eq.watch, eq.jewelry].filter(Boolean).length,
    feeReductionBps: dripActive ? 5 : 0,
    incomeBonusPct: (dripActive ? 5 : 0) + (garageActive ? 5 : 0),
    upkeepDiscountPct: (garageActive ? 10 : 0) + (baronActive ? 15 : 0),
  };
}

/**
 * Computes current broker fee in basis points based on owned licenses, prestige, and set bonuses.
 * Base: 50 bps (0.50%). Silver: 25 bps. Gold: 10 bps. Platinum: 0 bps.
 * Prestige reduces fee by 5 bps (0.05%) per level; Full Drip set reduces by 5 bps, down to floor 0.
 */
export function getBrokerFeeBps(state) {
  const owned = state.ownedItems || {};
  let baseBps = 50;
  if (owned['broker-platinum']) baseBps = 0;
  else if (owned['broker-gold']) baseBps = 10;
  else if (owned['broker-silver']) baseBps = 25;

  const prestigeDiscount = (state.prestigeCount || 0) * 5;
  const setDiscount = getSetBonuses(state).feeReductionBps;
  return Math.max(0, baseBps - prestigeDiscount - setDiscount);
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
 * Computes Turf Control (Influence & Monopolies) across the 5 districts of Leonida.
 * Each owned property grants `level` (1..5) influence; owning a district Landmark adds +3.
 * Reaching requiredInfluence (3+) grants +25% gross rent in that district and +2% global Op odds.
 */
export function getDistrictStatus(state) {
  const owned = state.ownedItems || {};
  const list = DISTRICTS.map((d) => {
    let influence = 0;
    let ownedPropCount = 0;
    for (const pid of d.properties) {
      if (owned[pid]) {
        ownedPropCount++;
        influence += Math.max(1, owned[pid].level || 1);
      }
    }
    for (const lid of d.landmarks || []) {
      if (owned[lid]) influence += 3;
    }
    const controlled = influence >= d.requiredInfluence;
    return {
      ...d,
      influence,
      ownedPropCount,
      totalPropCount: d.properties.length,
      controlled,
    };
  });
  const controlledCount = list.filter((d) => d.controlled).length;
  return { districts: list, controlledCount };
}

/**
 * Computes unrealized/margin equity across all active Short positions in integer cents.
 */
export function getShortEquityCents(state) {
  let total = 0;
  for (const [ticker, pos] of Object.entries(state.shortPositions || {})) {
    if (pos && pos.shares > 0) {
      const curPrice = state.market.prices[ticker] || 0;
      const pnl = (pos.entryPriceCents - curPrice) * pos.shares;
      total += Math.max(0, (pos.collateralCents || 0) + pnl);
    }
  }
  return total;
}

/**
 * Computes total stock portfolio market value (Long + Short equity) in integer cents.
 */
export function getPortfolioValueCents(state) {
  let total = 0;
  for (const [ticker, pos] of Object.entries(state.holdings || {})) {
    if (pos && pos.shares > 0) {
      const price = state.market.prices[ticker] || 0;
      total += pos.shares * price;
    }
  }
  return total + getShortEquityCents(state);
}

/**
 * Computes total 60% resale value of all resellable owned items (including property upgrades) in integer cents.
 */
export function getAssetsResaleValueCents(state) {
  let total = 0;
  for (const [itemId, owned] of Object.entries(state.ownedItems || {})) {
    const item = CATALOG_MAP[itemId];
    if (item && item.resellable) {
      const invested = item.priceCents + (owned?.upgradeInvestedCents || 0);
      total += calcResaleCents(invested);
    }
  }
  return total;
}

/**
 * Computes total DarkWeb ViceCoin holdings market value in integer cents.
 */
export function getDarkPortfolioValueCents(state) {
  let total = 0;
  const prices = state.darkMarket?.prices || {};
  for (const [sym, pos] of Object.entries(state.darkMarket?.holdings || {})) {
    if (pos && pos.qty > 0) {
      total += pos.qty * (prices[sym] || 0);
    }
  }
  return total;
}

/**
 * Computes total net worth in integer cents (clean cash + stocks + dark coins + asset resale value).
 */
export function getNetWorthCents(state) {
  return (
    state.cashCents +
    getPortfolioValueCents(state) +
    getDarkPortfolioValueCents(state) +
    getAssetsResaleValueCents(state)
  );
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
 * Opens or adds to a BAWSAQ Short position using 100% margin collateral locked from cash.
 */
export function openShortPosition(state, ticker, shares, nowMs) {
  const qty = Math.floor(shares);
  if (!Number.isInteger(qty) || qty <= 0) return { ok: false, error: 'invalid_qty' };
  const priceCents = state.market.prices[ticker];
  if (!priceCents || priceCents <= 0) return { ok: false, error: 'invalid_ticker' };

  const marginCents = qty * priceCents;
  const feeBps = getBrokerFeeBps(state);
  const feeCents = calcFeeCents(marginCents, feeBps);
  const totalLockCents = marginCents + feeCents;

  if (state.cashCents < totalLockCents) {
    return { ok: false, error: 'insufficient_funds', neededCents: totalLockCents - state.cashCents };
  }

  state.cashCents -= totalLockCents;
  state.shortPositions = state.shortPositions || {};
  const existing = state.shortPositions[ticker] || { shares: 0, collateralCents: 0, entryPriceCents: 0 };
  const newShares = existing.shares + qty;
  const weightedEntry = Math.round(
    (existing.entryPriceCents * existing.shares + qty * priceCents) / newShares
  );

  state.shortPositions[ticker] = {
    shares: newShares,
    collateralCents: existing.collateralCents + marginCents,
    entryPriceCents: weightedEntry,
    openedAt: existing.openedAt || nowMs,
  };
  state.stats.totalTrades = (state.stats.totalTrades || 0) + 1;

  appendLedger(state, {
    ts: nowMs,
    type: 'short_open',
    amountCents: -totalLockCents,
    detail: `SHORT ${qty}× ${ticker} @ ${priceCents}`,
  });

  recordNetWorthSnapshot(state, nowMs);
  const unlocked = evaluateProgression(state);
  return { ok: true, ticker, shares: qty, priceCents, feeCents, totalLockCents, ...unlocked };
}

/**
 * Closes (covers) part or all of a BAWSAQ Short position, releasing collateral + profit/loss.
 */
export function closeShortPosition(state, ticker, shares, nowMs) {
  const qty = Math.floor(shares);
  if (!Number.isInteger(qty) || qty <= 0) return { ok: false, error: 'invalid_qty' };
  const existing = (state.shortPositions || {})[ticker];
  if (!existing || existing.shares < qty) return { ok: false, error: 'insufficient_shares' };
  const priceCents = state.market.prices[ticker];
  if (!priceCents || priceCents <= 0) return { ok: false, error: 'invalid_ticker' };

  const collateralReleased =
    qty === existing.shares
      ? existing.collateralCents
      : Math.round((existing.collateralCents * qty) / existing.shares);
  const pnlBeforeFee = qty * existing.entryPriceCents - qty * priceCents;
  const grossReturn = Math.max(0, collateralReleased + pnlBeforeFee);
  const feeBps = getBrokerFeeBps(state);
  const feeCents = Math.min(grossReturn, calcFeeCents(qty * priceCents, feeBps));
  const proceedsCents = Math.max(0, grossReturn - feeCents);
  const realizedProfitCents = proceedsCents - collateralReleased;

  existing.shares -= qty;
  existing.collateralCents = Math.max(0, existing.collateralCents - collateralReleased);
  if (existing.shares === 0) {
    delete state.shortPositions[ticker];
  } else {
    state.shortPositions[ticker] = existing;
  }

  state.cashCents += proceedsCents;
  state.stats.totalTrades = (state.stats.totalTrades || 0) + 1;
  if (realizedProfitCents > (state.stats.bestTradeProfitCents || 0)) {
    state.stats.bestTradeProfitCents = realizedProfitCents;
  }

  appendLedger(state, {
    ts: nowMs,
    type: 'short_close',
    amountCents: proceedsCents,
    detail: `COVER ${qty}× ${ticker} @ ${priceCents}`,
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

  state.stats.totalBazaarBuys = (state.stats.totalBazaarBuys || 0) + 1;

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
  const owned = state.ownedItems[itemId];
  if (!owned) return { ok: false, error: 'not_owned' };

  const invested = item.priceCents + (owned.upgradeInvestedCents || 0);
  const resaleCents = calcResaleCents(invested);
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
 * Returns the cash cost in integer cents to upgrade an owned property to level + 1 (or 0 if maxed).
 */
export function getPropertyUpgradeCostCents(itemId, currentLevel = 1) {
  const item = CATALOG_MAP[itemId];
  if (!item || item.category !== 'properties') return 0;
  const lvl = Math.max(1, Math.round(currentLevel));
  if (lvl >= MAX_PROPERTY_LEVEL) return 0;
  return Math.round(item.priceCents * 0.55 * lvl);
}

/**
 * Upgrades an owned property from Lv.1 up to Lv.5 (+35% daily yield per level).
 */
export function upgradeProperty(state, itemId, nowMs) {
  const item = CATALOG_MAP[itemId];
  const owned = state.ownedItems?.[itemId];
  if (!item || item.category !== 'properties' || !owned) {
    return { ok: false, error: 'not_owned' };
  }
  const curLevel = Math.max(1, owned.level || 1);
  if (curLevel >= MAX_PROPERTY_LEVEL) {
    return { ok: false, error: 'max_level' };
  }
  const costCents = getPropertyUpgradeCostCents(itemId, curLevel);
  if (state.cashCents < costCents) {
    return { ok: false, error: 'insufficient_funds', neededCents: costCents - state.cashCents };
  }

  state.cashCents -= costCents;
  owned.level = curLevel + 1;
  owned.upgradeInvestedCents = (owned.upgradeInvestedCents || 0) + costCents;

  appendLedger(state, {
    ts: nowMs,
    type: 'upgrade_property',
    amountCents: -costCents,
    detail: `${itemId} Lv.${owned.level}`,
  });

  recordNetWorthSnapshot(state, nowMs);
  const unlocked = evaluateProgression(state);
  return { ok: true, item, level: owned.level, costCents, ...unlocked };
}

/**
 * Computes accrued property gross income, upkeep, and net claimable cents (capped at 24h).
 * Negative clock deltas are clamped to 0.
 */
export function getPropertyAccrual(state, itemId, nowMs) {
  const item = CATALOG_MAP[itemId];
  const owned = state.ownedItems[itemId];
  if (!item || item.category !== 'properties' || !owned) {
    return { grossCents: 0, upkeepCents: 0, netCents: 0, capReached: false, progress: 0, level: 1 };
  }

  const level = Math.max(1, owned.level || 1);
  const lvlGrossMult = 1 + (level - 1) * 0.35;
  const lvlUpkeepMult = 1 + (level - 1) * 0.15;

  const districtId = PROPERTY_TO_DISTRICT[itemId];
  let turfControlled = false;
  if (districtId) {
    const status = getDistrictStatus(state).districts.find((d) => d.id === districtId);
    turfControlled = Boolean(status?.controlled);
  }

  const lastClaim = owned.lastClaimAt ?? owned.purchasedAt ?? nowMs;
  const elapsedMs = Math.max(0, Math.min(DAY_MS, nowMs - lastClaim));
  const bonuses = getSetBonuses(state);
  const prestigeMult =
    (1 + (state.prestigeCount || 0) * 0.1) *
    (1 + bonuses.incomeBonusPct / 100) *
    (turfControlled ? 1.25 : 1);
  const upkeepMult = Math.max(0.5, 1 - bonuses.upkeepDiscountPct / 100);

  const grossCents = Math.round((item.dailyGrossCents * lvlGrossMult * prestigeMult * elapsedMs) / DAY_MS);
  const upkeepCents = Math.round((item.dailyUpkeepCents * lvlUpkeepMult * upkeepMult * elapsedMs) / DAY_MS);
  const netCents = Math.max(0, grossCents - upkeepCents);

  return {
    grossCents,
    upkeepCents,
    netCents,
    capReached: elapsedMs >= DAY_MS,
    progress: elapsedMs / DAY_MS,
    level,
    turfControlled,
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
  state.dirtyCashCents = 0;
  state.heat = 0;
  state.holdings = {};
  state.shortPositions = {};
  if (state.darkMarket) {
    state.darkMarket.holdings = {};
    state.darkMarket.pumpBoosts = {};
  }
  state.ownedItems = {};
  state.equipped = {};
  state.limitOrders = [];
  state.activeOps = [];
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

/**
 * Computes Vice Operation success chance (%) boosted by owned vehicles, style, properties & turf monopolies.
 */
export function getOpSuccessChancePct(state, op) {
  const bonuses = getSetBonuses(state);
  const ownedIds = Object.keys(state.ownedItems || {});
  let bonusActive = false;

  if (op.bonusType === 'vehicle') bonusActive = bonuses.vehicleCount >= 1;
  else if (op.bonusType === 'drip') bonusActive = bonuses.equippedSlots >= 1;
  else if (op.bonusType === 'property') bonusActive = bonuses.propertyCount >= 1;
  else if (op.bonusType === 'fleet') {
    bonusActive =
      bonuses.garageActive ||
      ownedIds.some((id) => {
        const it = CATALOG_MAP[id];
        return it?.category === 'vehicles' && (it.rarity === 'epic' || it.rarity === 'legendary');
      });
  } else if (op.bonusType === 'empire') {
    bonusActive =
      bonuses.baronActive ||
      ownedIds.some((id) => {
        const it = CATALOG_MAP[id];
        return it?.category === 'legacy' || id === 'veh-skylift-v9' || id === 'veh-zenith-jet' || id === 'veh-maris-catamaran';
      });
  }

  const turfBonus = getDistrictStatus(state).controlledCount * 2;
  const prestigeBonus = Math.min(8, (state.prestigeCount || 0) * 2);
  const total = op.baseChancePct + (bonusActive ? op.bonusPct : 0) + prestigeBonus + turfBonus;
  return {
    chancePct: Math.min(95, total),
    bonusActive,
    turfBonus,
  };
}

/**
 * Launches a timed Syndicate Vice Operation using upfront cash stake.
 */
export function startViceOp(state, opId, nowMs) {
  const op = VICE_OP_MAP[opId];
  if (!op) return { ok: false, error: 'invalid_op' };
  state.activeOps = state.activeOps || [];
  if (state.activeOps.length >= MAX_ACTIVE_OPS) {
    return { ok: false, error: 'ops_full', max: MAX_ACTIVE_OPS };
  }
  if (state.cashCents < op.stakeCents) {
    return { ok: false, error: 'insufficient_funds', neededCents: op.stakeCents - state.cashCents };
  }

  const { chancePct } = getOpSuccessChancePct(state, op);
  const startTick = state.market?.tickIndex || 0;
  state.cashCents -= op.stakeCents;

  const entry = {
    uid: `op-${state.nextTxId++}`,
    opId: op.id,
    startTick,
    endTick: startTick + op.durationTicks,
    stakeCents: op.stakeCents,
    payoutCents: op.payoutCents,
    chancePct,
    startedAt: nowMs,
  };
  state.activeOps.push(entry);

  appendLedger(state, {
    ts: nowMs,
    type: 'op_stake',
    amountCents: -op.stakeCents,
    detail: op.id,
  });

  recordNetWorthSnapshot(state, nowMs);
  return { ok: true, entry };
}

/**
 * Resolves and claims a completed Vice Operation deterministically from saveSeed & startTick.
 */
export function claimViceOp(state, uid, nowMs) {
  state.activeOps = state.activeOps || [];
  const idx = state.activeOps.findIndex((o) => o.uid === uid);
  if (idx < 0) return { ok: false, error: 'not_found' };

  const entry = state.activeOps[idx];
  const curTick = state.market?.tickIndex || 0;
  if (curTick < entry.endTick) {
    return { ok: false, error: 'in_progress', ticksLeft: entry.endTick - curTick };
  }

  state.activeOps.splice(idx, 1);

  // Deterministic 32-bit mix from saveSeed + startTick + op character sum
  let h = (state.saveSeed ^ Math.imul(entry.startTick + 1, 2654435761)) >>> 0;
  for (let i = 0; i < entry.opId.length; i++) {
    h = (Math.imul(h ^ entry.opId.charCodeAt(i), 2246822519) + 3266489917) >>> 0;
  }
  h ^= h >>> 15;
  h = Math.imul(h, 2246822519) >>> 0;
  const roll = h % 100;
  const won = roll < entry.chancePct;

  let streetCutCents = 0;
  if (won) {
    streetCutCents = Math.round(entry.payoutCents * 0.2);
    state.cashCents += entry.payoutCents;
    state.dirtyCashCents = (state.dirtyCashCents || 0) + streetCutCents;
    state.heat = Math.min(100, (state.heat || 0) + 12);
    state.stats.opsWon = (state.stats.opsWon || 0) + 1;
    appendLedger(state, {
      ts: nowMs,
      type: 'op_win',
      amountCents: entry.payoutCents,
      detail: entry.opId,
    });
  }

  recordNetWorthSnapshot(state, nowMs);
  const unlocked = evaluateProgression(state);
  return {
    ok: true,
    won,
    payoutCents: won ? entry.payoutCents : 0,
    streetCutCents: won ? streetCutCents : 0,
    stakeCents: entry.stakeCents,
    opId: entry.opId,
    ...unlocked,
  };
}

/**
 * Pays periodic BAWSAQ cash dividends when tickIndex crosses multiples of 16 ticks.
 * Companies where player holds >= $50,000 get Board Seat (+50% dividend rate).
 */
export function processDividends(state, nowMs) {
  const curCycle = Math.floor((state.market?.tickIndex || 0) / DIVIDEND_INTERVAL_TICKS);
  const prevCycle = state.lastDividendCycle ?? curCycle;
  if (curCycle <= prevCycle) return { totalCents: 0, cycles: 0 };

  const cycles = Math.min(96, curCycle - prevCycle); // Cap catch-up payout cycles safely
  state.lastDividendCycle = curCycle;

  let perCycleCents = 0;
  for (const [ticker, pos] of Object.entries(state.holdings || {})) {
    if (!pos || pos.shares < 10) continue;
    const price = state.market.prices[ticker] || 0;
    const posVal = pos.shares * price;
    if (posVal <= 0) continue;
    const isBoard = posVal >= BOARD_SEAT_THRESHOLD_CENTS;
    const rateBps = isBoard ? 27 : 18; // 0.18% or 0.27% per 4-min cycle
    perCycleCents += Math.round((posVal * rateBps) / 10000);
  }

  const totalCents = perCycleCents * cycles;
  if (totalCents <= 0) return { totalCents: 0, cycles };

  state.cashCents += totalCents;
  appendLedger(state, {
    ts: nowMs,
    type: 'dividend',
    amountCents: totalCents,
    detail: `×${cycles}`,
  });

  recordNetWorthSnapshot(state, nowMs);
  const unlocked = evaluateProgression(state);
  return { totalCents, cycles, ...unlocked };
}

/**
 * Places a Limit Buy, Take-Profit Sell, or Stop-Loss Sell order in integer cents.
 */
export function createLimitOrder(state, { ticker, side, shares, targetPriceCents, condition }, nowMs) {
  const qty = Math.floor(shares);
  const target = Math.round(targetPriceCents);
  if (!Number.isInteger(qty) || qty <= 0) return { ok: false, error: 'invalid_qty' };
  if (!Number.isInteger(target) || target <= 0) return { ok: false, error: 'invalid_price' };
  if (side !== 'buy' && side !== 'sell') return { ok: false, error: 'invalid_side' };
  if (!state.market.prices[ticker]) return { ok: false, error: 'invalid_ticker' };

  state.limitOrders = state.limitOrders || [];
  if (state.limitOrders.length >= MAX_LIMIT_ORDERS) {
    return { ok: false, error: 'orders_full', max: MAX_LIMIT_ORDERS };
  }

  const cond = condition === 'gte' || condition === 'lte' ? condition : side === 'buy' ? 'lte' : 'gte';
  const order = {
    id: `ord-${state.nextTxId++}`,
    ticker,
    side,
    shares: qty,
    targetPriceCents: target,
    condition: cond,
    createdAt: nowMs,
  };
  state.limitOrders.push(order);
  return { ok: true, order };
}

export function cancelLimitOrder(state, orderId) {
  const arr = state.limitOrders || [];
  const idx = arr.findIndex((o) => o.id === orderId);
  if (idx < 0) return { ok: false, error: 'not_found' };
  const [removed] = arr.splice(idx, 1);
  return { ok: true, removed };
}

/**
 * Evaluates and executes any triggered limit orders against current market prices.
 */
export function processLimitOrders(state, nowMs) {
  const arr = state.limitOrders || [];
  if (arr.length === 0) return { executed: [], skipped: [] };

  const remaining = [];
  const executed = [];
  const skipped = [];
  let rankedUpTo = null;
  const newlyUnlockedAchievements = [];

  for (const order of arr) {
    const curPrice = state.market.prices[order.ticker];
    if (!curPrice) {
      remaining.push(order);
      continue;
    }

    const hit =
      order.condition === 'gte'
        ? curPrice >= order.targetPriceCents
        : curPrice <= order.targetPriceCents;

    if (!hit) {
      remaining.push(order);
      continue;
    }

    const res =
      order.side === 'buy'
        ? buyStock(state, order.ticker, order.shares, nowMs)
        : sellStock(state, order.ticker, order.shares, nowMs);

    if (res.ok) {
      executed.push({ order, result: res });
      if (res.rankedUpTo) rankedUpTo = res.rankedUpTo;
      if (res.newlyUnlockedAchievements?.length) {
        newlyUnlockedAchievements.push(...res.newlyUnlockedAchievements);
      }
    } else {
      skipped.push({ order, error: res.error });
    }
  }

  state.limitOrders = remaining;
  return { executed, skipped, rankedUpTo, newlyUnlockedAchievements };
}

/**
 * Ensures the deterministic Daily Hustle mission cycle matches the current tick index.
 */
export function syncHustleCycle(state) {
  const curCycle = Math.floor((state.market?.tickIndex || 0) / HUSTLE_CYCLE_TICKS);
  if (!state.hustle || state.hustle.cycleIdx !== curCycle) {
    state.hustle = {
      cycleIdx: curCycle,
      baseline: {
        trades: state.stats?.totalTrades || 0,
        claims: state.stats?.claimsCount || 0,
        buys: state.stats?.totalBazaarBuys || 0,
      },
      claimedIds: {},
    };
  }
  return state.hustle;
}

/**
 * Returns the 3 active deterministic Hustle missions for the current cycle.
 */
export function getHustleMissions(state) {
  const h = syncHustleCycle(state);
  const rankIdx = getRankForNetWorth(getNetWorthCents(state));
  const scaleMult = Math.max(1, 1 + rankIdx + (state.prestigeCount || 0) * 2);

  const dTrades = Math.max(0, (state.stats?.totalTrades || 0) - (h.baseline?.trades || 0));
  const dClaims = Math.max(0, (state.stats?.claimsCount || 0) - (h.baseline?.claims || 0));
  const dBuys = Math.max(0, (state.stats?.totalBazaarBuys || 0) - (h.baseline?.buys || 0));
  const activeHoldings = Object.values(state.holdings || {}).filter((p) => p && p.shares > 0).length;
  const propCount = Object.keys(state.ownedItems || {}).filter((id) => CATALOG_MAP[id]?.category === 'properties').length;

  const thirdMission =
    propCount > 0
      ? {
          id: `c${h.cycleIdx}_claim`,
          key: 'claim_cycle',
          progress: Math.min(1, dClaims),
          target: 1,
          completed: dClaims >= 1,
          claimed: Boolean(h.claimedIds[`c${h.cycleIdx}_claim`]),
          rewardCents: 200_000 * scaleMult, // $2,000+
        }
      : {
          id: `c${h.cycleIdx}_bazaar`,
          key: 'bazaar_cycle',
          progress: Math.min(1, dBuys),
          target: 1,
          completed: dBuys >= 1,
          claimed: Boolean(h.claimedIds[`c${h.cycleIdx}_bazaar`]),
          rewardCents: 200_000 * scaleMult,
        };

  return [
    {
      id: `c${h.cycleIdx}_trades`,
      key: 'trades_cycle',
      progress: Math.min(3, dTrades),
      target: 3,
      completed: dTrades >= 3,
      claimed: Boolean(h.claimedIds[`c${h.cycleIdx}_trades`]),
      rewardCents: 250_000 * scaleMult,
    },
    {
      id: `c${h.cycleIdx}_diversify`,
      key: 'diversify',
      progress: Math.min(3, activeHoldings),
      target: 3,
      completed: activeHoldings >= 3,
      claimed: Boolean(h.claimedIds[`c${h.cycleIdx}_diversify`]),
      rewardCents: 300_000 * scaleMult,
    },
    thirdMission,
  ];
}

export function claimHustleReward(state, missionId, nowMs) {
  const missions = getHustleMissions(state);
  const m = missions.find((x) => x.id === missionId);
  if (!m) return { ok: false, error: 'not_found' };
  if (!m.completed) return { ok: false, error: 'not_completed' };
  if (m.claimed) return { ok: false, error: 'already_claimed' };

  state.hustle.claimedIds[missionId] = true;
  state.cashCents += m.rewardCents;

  appendLedger(state, {
    ts: nowMs,
    type: 'hustle_reward',
    amountCents: m.rewardCents,
    detail: m.key,
  });

  recordNetWorthSnapshot(state, nowMs);
  const unlocked = evaluateProgression(state);
  return { ok: true, mission: m, rewardCents: m.rewardCents, ...unlocked };
}

// =========================================================
// BURNER INTERACTIVE MESSAGING SYSTEM
// =========================================================

function hashMix32(seed, saltA, saltB = 0) {
  let h = (seed ^ Math.imul((saltA | 0) + 1, 2654435761)) >>> 0;
  h = (Math.imul(h ^ ((saltB | 0) + 17), 2246822519) + 3266489917) >>> 0;
  h ^= h >>> 15;
  return Math.imul(h, 2246822519) >>> 0;
}

function createBurnerMessageFromScenario(state, scenario, tickIndex, nowMs) {
  const rankIdx = getRankForNetWorth(getNetWorthCents(state));
  const scaleMult = Math.max(1, 1 + Math.floor(rankIdx / 2));
  const contact = BURNER_CONTACT_MAP[scenario.contactId];
  const rep = state.burner?.rep?.[scenario.contactId] || 0;

  return {
    uid: `msg-${state.nextTxId++}`,
    scenarioId: scenario.id,
    contactId: scenario.contactId,
    tickerRef: scenario.tickerRef,
    createdTick: tickIndex,
    createdAt: nowMs,
    read: false,
    resolved: false,
    outcome: null,
    choices: scenario.choices.map((ch) => ({
      id: ch.id,
      stakeCents: ch.stakeCents * scaleMult,
      payoutCents: ch.payoutCents * scaleMult,
      winPct: Math.min(95, ch.baseWinPct + (ch.baseWinPct < 100 ? Math.floor(rep / 10) : 0)),
      repDelta: ch.repDelta,
    })),
    contactName: contact?.name || scenario.contactId,
  };
}

export function getUnreadBurnerCount(state) {
  const msgs = state.burner?.messages || [];
  return msgs.filter((m) => !m.resolved).length;
}

export function markAllBurnerRead(state) {
  for (const m of state.burner?.messages || []) {
    m.read = true;
  }
}

/**
 * Periodically spawns deterministic Burner messages from Leonida contacts every 10 ticks.
 */
export function syncBurnerMessages(state, nowMs) {
  if (!state.burner) {
    state.burner = {
      messages: [],
      rep: { cal: 10, boobie: 5, drequan: 5, raul: 0, brian: 5 },
      lastCycle: Math.floor((state.market?.tickIndex || 0) / BURNER_INTERVAL_TICKS),
      lastPingTick: {},
    };
  }

  const tick = state.market?.tickIndex || 0;
  const curCycle = Math.floor(tick / BURNER_INTERVAL_TICKS);
  const created = [];

  // Guarantee an opening message on fresh save so the Burner inbox feels alive immediately
  if (state.burner.messages.length === 0) {
    const first = BURNER_SCENARIOS[0];
    const msg = createBurnerMessageFromScenario(state, first, tick, nowMs);
    state.burner.messages.unshift(msg);
    state.burner.lastCycle = curCycle;
    created.push(msg);
    return { created };
  }

  if (curCycle > (state.burner.lastCycle ?? curCycle)) {
    state.burner.lastCycle = curCycle;
    const pendingCount = state.burner.messages.filter((m) => !m.resolved).length;
    if (pendingCount < 5) {
      const idx = hashMix32(state.saveSeed, curCycle, tick) % BURNER_SCENARIOS.length;
      const scenario = BURNER_SCENARIOS[idx];
      const msg = createBurnerMessageFromScenario(state, scenario, tick, nowMs);
      state.burner.messages.unshift(msg);
      if (state.burner.messages.length > MAX_BURNER_MESSAGES) {
        state.burner.messages.length = MAX_BURNER_MESSAGES;
      }
      created.push(msg);
    }
  }

  return { created };
}

/**
 * Lets the player ping a contact directly (subject to short 6-tick cooldown) to request a new Burner job.
 */
export function pingBurnerContact(state, contactId, nowMs) {
  if (!BURNER_CONTACT_MAP[contactId]) return { ok: false, error: 'invalid_contact' };
  syncBurnerMessages(state, nowMs);

  const tick = state.market?.tickIndex || 0;
  const lastPing = state.burner.lastPingTick?.[contactId] ?? -999;
  const ticksLeft = lastPing + BURNER_PING_COOLDOWN_TICKS - tick;
  if (ticksLeft > 0) {
    return { ok: false, error: 'cooldown', ticksLeft };
  }

  const matching = BURNER_SCENARIOS.filter((s) => s.contactId === contactId);
  const pickIdx = hashMix32(state.saveSeed, tick, contactId.charCodeAt(0)) % matching.length;
  const msg = createBurnerMessageFromScenario(state, matching[pickIdx], tick, nowMs);
  state.burner.messages.unshift(msg);
  if (state.burner.messages.length > MAX_BURNER_MESSAGES) {
    state.burner.messages.length = MAX_BURNER_MESSAGES;
  }
  state.burner.lastPingTick[contactId] = tick;
  return { ok: true, message: msg };
}

/**
 * Resolves a player's reply choice on a pending Burner message atomically & deterministically.
 */
export function resolveBurnerChoice(state, messageUid, choiceId, nowMs) {
  const msg = (state.burner?.messages || []).find((m) => m.uid === messageUid);
  if (!msg) return { ok: false, error: 'not_found' };
  if (msg.resolved) return { ok: false, error: 'already_resolved' };

  const choice = msg.choices.find((c) => c.id === choiceId);
  if (!choice) return { ok: false, error: 'invalid_choice' };

  if (choice.stakeCents > 0 && state.cashCents < choice.stakeCents) {
    return { ok: false, error: 'insufficient_funds', neededCents: choice.stakeCents - state.cashCents };
  }

  if (choice.stakeCents > 0) {
    state.cashCents -= choice.stakeCents;
  }

  const roll = hashMix32(state.saveSeed, msg.createdTick, msg.uid.length + choiceId.charCodeAt(0)) % 100;
  const won = choice.winPct >= 100 || roll < choice.winPct;
  const payoutCents = won ? choice.payoutCents : 0;

  if (payoutCents > 0) {
    state.cashCents += payoutCents;
  }

  const prevRep = state.burner.rep[msg.contactId] || 0;
  state.burner.rep[msg.contactId] = Math.max(0, Math.min(100, prevRep + (choice.repDelta || 0)));

  msg.read = true;
  msg.resolved = true;
  msg.outcome = {
    choiceId,
    won,
    stakeCents: choice.stakeCents,
    payoutCents,
    netCents: payoutCents - choice.stakeCents,
    resolvedAt: nowMs,
  };

  state.stats.burnerDeals = (state.stats.burnerDeals || 0) + 1;
  const netDelta = payoutCents - choice.stakeCents;
  if (netDelta !== 0) {
    appendLedger(state, {
      ts: nowMs,
      type: 'burner_deal',
      amountCents: netDelta,
      detail: `${msg.contactName} (${msg.scenarioId})`,
    });
  }

  recordNetWorthSnapshot(state, nowMs);
  const unlocked = evaluateProgression(state);
  return {
    ok: true,
    won,
    payoutCents,
    stakeCents: choice.stakeCents,
    netCents: netDelta,
    rep: state.burner.rep[msg.contactId],
    scenario: BURNER_SCENARIO_MAP[msg.scenarioId],
    ...unlocked,
  };
}

// =========================================================
// WANTED HEAT, DIRTY CASH LAUNDERING & VCPD BRIBE
// =========================================================

export function getWantedStars(state) {
  return Math.min(5, Math.floor(Math.max(0, state.heat || 0) / 20));
}

export function getBribeCostCents(state) {
  const heat = Math.max(0, state.heat || 0);
  if (heat <= 0) return 0;
  return Math.max(100_000, Math.round(heat * 50_000));
}

export function bribeAuthorities(state, nowMs) {
  const heat = Math.max(0, state.heat || 0);
  if (heat <= 0) return { ok: false, error: 'no_heat' };
  const costCents = getBribeCostCents(state);
  if (state.cashCents < costCents) {
    return { ok: false, error: 'insufficient_funds', neededCents: costCents - state.cashCents };
  }

  state.cashCents -= costCents;
  state.heat = 0;

  appendLedger(state, {
    ts: nowMs,
    type: 'bribe',
    amountCents: -costCents,
    detail: 'VCPD',
  });

  recordNetWorthSnapshot(state, nowMs);
  const unlocked = evaluateProgression(state);
  return { ok: true, costCents, ...unlocked };
}

export function getLaunderFeePct(state) {
  const hasProperty = Object.keys(state.ownedItems || {}).some(
    (id) => CATALOG_MAP[id]?.category === 'properties'
  );
  return hasProperty ? 0 : 15;
}

export function launderDirtyCash(state, amountCents, nowMs) {
  const available = Math.max(0, Math.round(state.dirtyCashCents || 0));
  const target = amountCents == null ? available : Math.floor(amountCents);
  if (!Number.isInteger(target) || target <= 0 || available < target) {
    return { ok: false, error: 'insufficient_dirty_cash' };
  }

  const feePct = getLaunderFeePct(state);
  const feeCents = Math.round((target * feePct) / 100);
  const cleanCents = Math.max(0, target - feeCents);

  state.dirtyCashCents = available - target;
  state.cashCents += cleanCents;

  appendLedger(state, {
    ts: nowMs,
    type: 'launder',
    amountCents: cleanCents,
    detail: feePct === 0 ? '0% Property Wash' : '15% Street Cut',
  });

  recordNetWorthSnapshot(state, nowMs);
  const unlocked = evaluateProgression(state);
  return { ok: true, grossDirtyCents: target, feePct, feeCents, cleanCents, ...unlocked };
}

export function decayHeatTick(state, ticks = 1) {
  const cur = Math.max(0, state.heat || 0);
  if (cur <= 0 || ticks <= 0) return 0;
  const propCount = Object.keys(state.ownedItems || {}).filter(
    (id) => CATALOG_MAP[id]?.category === 'properties'
  ).length;
  const rate = propCount >= 2 ? 2 : 1;
  state.heat = Math.max(0, cur - rate * ticks);
  return state.heat;
}

// =========================================================
// 3-STAGE HEIST PLANNER (Target -> Vehicle -> Gear)
// =========================================================

export const HEISTS = [
  {
    id: 'heist_keys_vault',
    stakeCents: 1_500_000, // $15,000
    haulCents: 8_500_000, // $85,000 dirty
    baseChancePct: 52,
    heatGain: 35,
  },
  {
    id: 'heist_starfish_yacht',
    stakeCents: 12_000_000, // $120,000
    haulCents: 58_000_000, // $580,000 dirty
    baseChancePct: 46,
    heatGain: 45,
  },
  {
    id: 'heist_vcia_gold',
    stakeCents: 85_000_000, // $850,000
    haulCents: 420_000_000, // $4,200,000 dirty
    baseChancePct: 40,
    heatGain: 55,
  },
];
export const HEIST_MAP = Object.fromEntries(HEISTS.map((h) => [h.id, h]));

const VEHICLE_RARITY_BONUS = { common: 8, rare: 12, epic: 16, legendary: 22 };
const GEAR_RARITY_BONUS = { common: 6, rare: 9, epic: 12, legendary: 15 };

export function getHeistOdds(state, heistId, vehicleId = null, wardrobeId = null) {
  const heist = HEIST_MAP[heistId];
  if (!heist) return { chancePct: 0, vehicleBonus: 0, gearBonus: 0, turfBonus: 0 };

  let vehicleBonus = 0;
  if (vehicleId && state.ownedItems?.[vehicleId]) {
    const vItem = CATALOG_MAP[vehicleId];
    if (vItem?.category === 'vehicles') {
      vehicleBonus = VEHICLE_RARITY_BONUS[vItem.rarity] || 8;
    }
  }

  let gearBonus = 0;
  if (wardrobeId && state.ownedItems?.[wardrobeId]) {
    const wItem = CATALOG_MAP[wardrobeId];
    if (wItem?.category === 'wardrobe') {
      gearBonus = GEAR_RARITY_BONUS[wItem.rarity] || 6;
    }
  }

  const turfBonus = getDistrictStatus(state).controlledCount * 2;
  const prestigeBonus = Math.min(8, (state.prestigeCount || 0) * 2);
  const chancePct = Math.min(96, heist.baseChancePct + vehicleBonus + gearBonus + turfBonus + prestigeBonus);
  return { chancePct, vehicleBonus, gearBonus, turfBonus };
}

export function executeHeist(state, { heistId, vehicleId = null, wardrobeId = null }, nowMs) {
  const heist = HEIST_MAP[heistId];
  if (!heist) return { ok: false, error: 'invalid_heist' };
  if ((state.heat || 0) >= 90) return { ok: false, error: 'heat_too_high' };

  if (vehicleId) {
    const v = CATALOG_MAP[vehicleId];
    if (!v || v.category !== 'vehicles' || !state.ownedItems?.[vehicleId]) {
      return { ok: false, error: 'invalid_vehicle' };
    }
  }
  if (wardrobeId) {
    const w = CATALOG_MAP[wardrobeId];
    if (!w || w.category !== 'wardrobe' || !state.ownedItems?.[wardrobeId]) {
      return { ok: false, error: 'invalid_wardrobe' };
    }
  }

  if (state.cashCents < heist.stakeCents) {
    return { ok: false, error: 'insufficient_funds', neededCents: heist.stakeCents - state.cashCents };
  }

  const { chancePct } = getHeistOdds(state, heistId, vehicleId, wardrobeId);
  state.cashCents -= heist.stakeCents;

  appendLedger(state, {
    ts: nowMs,
    type: 'heist_stake',
    amountCents: -heist.stakeCents,
    detail: heist.id,
  });

  const tick = state.market?.tickIndex || 0;
  const salt = (heist.id.length * 17) ^ ((vehicleId?.length || 0) * 31) ^ (wardrobeId?.length || 0);
  const roll = hashMix32(state.saveSeed, tick + (state.nextTxId || 1), salt) % 100;
  const won = roll < chancePct;

  state.heat = Math.min(100, (state.heat || 0) + heist.heatGain);

  if (won) {
    state.dirtyCashCents = (state.dirtyCashCents || 0) + heist.haulCents;
    state.stats.heistsWon = (state.stats.heistsWon || 0) + 1;
    appendLedger(state, {
      ts: nowMs,
      type: 'heist_win',
      amountCents: heist.haulCents,
      detail: heist.id,
    });
  }

  recordNetWorthSnapshot(state, nowMs);
  const unlocked = evaluateProgression(state);
  return {
    ok: true,
    won,
    chancePct,
    haulCents: won ? heist.haulCents : 0,
    heatGain: heist.heatGain,
    heat: state.heat,
    ...unlocked,
  };
}

// =========================================================
// DARKWEB · VICECOIN PUMP & DUMP MARKET
// =========================================================

export const DARK_COINS = [
  {
    symbol: 'VICE',
    name: 'ViceCoin',
    basePriceCents: 1200, // $12.00
    minCents: 150,
    maxCents: 25_000,
    volBps: 950,
    pumpCostCents: 500_000, // $5,000
  },
  {
    symbol: 'GATOR',
    name: 'GatorMeme',
    basePriceCents: 240, // $2.40
    minCents: 30,
    maxCents: 12_000,
    volBps: 1450,
    pumpCostCents: 250_000, // $2,500
  },
  {
    symbol: 'BLOW',
    name: 'BlowfishX',
    basePriceCents: 18_500, // $185.00
    minCents: 2_500,
    maxCents: 250_000,
    volBps: 750,
    pumpCostCents: 2_500_000, // $25,000
  },
];
export const DARK_COIN_MAP = Object.fromEntries(DARK_COINS.map((c) => [c.symbol, c]));

export function syncDarkMarketTick(state) {
  if (!state.darkMarket) {
    state.darkMarket = {
      prices: { VICE: 1200, GATOR: 240, BLOW: 18500 },
      history: { VICE: [1200], GATOR: [240], BLOW: [18500] },
      holdings: {},
      pumpBoosts: {},
      lastTick: state.market?.tickIndex || 0,
    };
  }
  const dm = state.darkMarket;
  const targetTick = state.market?.tickIndex || 0;
  const lastTick = dm.lastTick ?? targetTick;
  if (targetTick <= lastTick) return 0;

  const steps = Math.min(120, targetTick - lastTick);
  const startTick = targetTick - steps;
  for (let t = startTick + 1; t <= targetTick; t++) {
    for (const coin of DARK_COINS) {
      const prev = dm.prices[coin.symbol] || coin.basePriceCents;
      const h = hashMix32(state.saveSeed, t, coin.symbol.charCodeAt(0) * 13);
      const unit = (h % 2001) / 1000 - 1; // [-1, +1]
      const boostTicks = dm.pumpBoosts?.[coin.symbol] || 0;
      const pumpDriftBps = boostTicks > 0 ? 850 : 0;
      if (boostTicks > 0) dm.pumpBoosts[coin.symbol] = boostTicks - 1;

      const revertBps = Math.round(((coin.basePriceCents - prev) / Math.max(1, prev)) * 450);
      const deltaBps = Math.round(unit * coin.volBps) + pumpDriftBps + revertBps;
      const next = Math.max(
        coin.minCents,
        Math.min(coin.maxCents, Math.round((prev * (10_000 + deltaBps)) / 10_000))
      );
      dm.prices[coin.symbol] = next;
      dm.history[coin.symbol] = dm.history[coin.symbol] || [];
      dm.history[coin.symbol].push(next);
      if (dm.history[coin.symbol].length > 40) dm.history[coin.symbol].shift();
    }
  }
  dm.lastTick = targetTick;
  return steps;
}

export function buyDarkCoin(state, symbol, qty, nowMs) {
  const coin = DARK_COIN_MAP[symbol];
  const q = Math.floor(qty);
  if (!coin) return { ok: false, error: 'invalid_coin' };
  if (!Number.isInteger(q) || q <= 0) return { ok: false, error: 'invalid_qty' };

  const priceCents = state.darkMarket?.prices?.[symbol] || coin.basePriceCents;
  const totalCostCents = q * priceCents;
  if (state.cashCents < totalCostCents) {
    return { ok: false, error: 'insufficient_funds', neededCents: totalCostCents - state.cashCents };
  }

  state.cashCents -= totalCostCents;
  state.darkMarket.holdings = state.darkMarket.holdings || {};
  const existing = state.darkMarket.holdings[symbol] || { qty: 0, totalCostCents: 0 };
  existing.qty += q;
  existing.totalCostCents += totalCostCents;
  state.darkMarket.holdings[symbol] = existing;

  appendLedger(state, {
    ts: nowMs,
    type: 'dark_buy',
    amountCents: -totalCostCents,
    detail: `${q}× ${symbol}`,
  });

  recordNetWorthSnapshot(state, nowMs);
  const unlocked = evaluateProgression(state);
  return { ok: true, symbol, qty: q, priceCents, totalCostCents, ...unlocked };
}

export function sellDarkCoin(state, symbol, qty, nowMs) {
  const coin = DARK_COIN_MAP[symbol];
  const q = Math.floor(qty);
  if (!coin) return { ok: false, error: 'invalid_coin' };
  if (!Number.isInteger(q) || q <= 0) return { ok: false, error: 'invalid_qty' };

  const existing = state.darkMarket?.holdings?.[symbol];
  if (!existing || existing.qty < q) return { ok: false, error: 'insufficient_shares' };

  const priceCents = state.darkMarket?.prices?.[symbol] || coin.basePriceCents;
  const proceedsCents = q * priceCents;
  const costSold =
    q === existing.qty ? existing.totalCostCents : Math.round((existing.totalCostCents * q) / existing.qty);
  const profitCents = proceedsCents - costSold;

  existing.qty -= q;
  existing.totalCostCents = Math.max(0, existing.totalCostCents - costSold);
  if (existing.qty === 0) delete state.darkMarket.holdings[symbol];
  else state.darkMarket.holdings[symbol] = existing;

  state.cashCents += proceedsCents;
  if (profitCents > (state.stats.bestTradeProfitCents || 0)) {
    state.stats.bestTradeProfitCents = profitCents;
  }

  appendLedger(state, {
    ts: nowMs,
    type: 'dark_sell',
    amountCents: proceedsCents,
    detail: `${q}× ${symbol}`,
  });

  recordNetWorthSnapshot(state, nowMs);
  const unlocked = evaluateProgression(state);
  return { ok: true, symbol, qty: q, priceCents, proceedsCents, profitCents, ...unlocked };
}

export function pumpDarkCoin(state, symbol, nowMs) {
  const coin = DARK_COIN_MAP[symbol];
  if (!coin) return { ok: false, error: 'invalid_coin' };
  if (state.cashCents < coin.pumpCostCents) {
    return { ok: false, error: 'insufficient_funds', neededCents: coin.pumpCostCents - state.cashCents };
  }

  state.cashCents -= coin.pumpCostCents;
  state.darkMarket.pumpBoosts = state.darkMarket.pumpBoosts || {};
  state.darkMarket.pumpBoosts[symbol] = (state.darkMarket.pumpBoosts[symbol] || 0) + 4;

  const cur = state.darkMarket.prices[symbol] || coin.basePriceCents;
  const spiked = Math.min(coin.maxCents, Math.round(cur * 1.08));
  state.darkMarket.prices[symbol] = spiked;
  state.darkMarket.history[symbol] = state.darkMarket.history[symbol] || [cur];
  state.darkMarket.history[symbol].push(spiked);
  if (state.darkMarket.history[symbol].length > 40) state.darkMarket.history[symbol].shift();

  state.heat = Math.min(100, (state.heat || 0) + 8);

  appendLedger(state, {
    ts: nowMs,
    type: 'dark_pump',
    amountCents: -coin.pumpCostCents,
    detail: `${symbol} BOT PUMP`,
  });

  recordNetWorthSnapshot(state, nowMs);
  const unlocked = evaluateProgression(state);
  return { ok: true, symbol, priceCents: spiked, boostTicks: state.darkMarket.pumpBoosts[symbol], ...unlocked };
}

// =========================================================
// FIRST-RUN ONBOARDING & STARTER BUILDS
// =========================================================

export const ONBOARDING_PATHS = {
  trader: {
    id: 'trader',
    cashBonusCents: 500_000, // +$5,000
    grantItemId: 'watchlist-plus-1',
    repBoost: {},
  },
  hustler: {
    id: 'hustler',
    cashBonusCents: 200_000, // +$2,000
    grantItemId: 'veh-kuro-compact',
    repBoost: { cal: 10, boobie: 10 },
  },
  baron: {
    id: 'baron',
    cashBonusCents: 1_000_000, // +$10,000
    grantItemId: 'outfit-linen-suit',
    repBoost: {},
  },
};

/**
 * Completes onboarding, applying alias, preferences, and one-time starter path rewards idempotently.
 */
export function completeOnboarding(state, options = {}, nowMs = Date.now()) {
  const { alias, lang, sound, haptics, starterPath = 'trader' } = options;

  if (typeof alias === 'string' && alias.trim().length > 0) {
    state.alias = alias.trim().slice(0, 20);
  }
  if (lang === 'hr' || lang === 'en') {
    state.settings.lang = lang;
  }
  if (typeof sound === 'boolean') {
    state.settings.sound = sound;
  }
  if (typeof haptics === 'boolean') {
    state.settings.haptics = haptics;
  }

  const alreadyCompleted = Boolean(state.onboarding?.completed);
  const pathKey = ONBOARDING_PATHS[starterPath] ? starterPath : 'trader';
  const pathDef = ONBOARDING_PATHS[pathKey];

  if (alreadyCompleted) {
    return { ok: true, grantedBonus: false, starterPath: state.onboarding.starterPath || pathKey };
  }

  if (pathDef.cashBonusCents > 0) {
    state.cashCents += pathDef.cashBonusCents;
    appendLedger(state, {
      ts: nowMs,
      type: 'onboarding_bonus',
      amountCents: pathDef.cashBonusCents,
      detail: pathKey,
    });
  }

  if (pathDef.grantItemId && CATALOG_MAP[pathDef.grantItemId]) {
    const item = CATALOG_MAP[pathDef.grantItemId];
    if (!state.ownedItems[item.id]) {
      state.ownedItems[item.id] = {
        boughtAt: nowMs,
        level: 1,
        upgradeInvestedCents: 0,
      };
    }
    if (item.slot) {
      state.equipped = state.equipped || {};
      state.equipped[item.slot] = item.id;
    }
  }

  if (pathDef.repBoost && state.burner?.rep) {
    for (const [contactId, delta] of Object.entries(pathDef.repBoost)) {
      state.burner.rep[contactId] = Math.max(0, Math.min(100, (state.burner.rep[contactId] || 0) + delta));
    }
  }

  state.onboarding = {
    completed: true,
    starterPath: pathKey,
    completedAt: nowMs,
  };

  recordNetWorthSnapshot(state, nowMs);
  const unlocked = evaluateProgression(state);
  return {
    ok: true,
    grantedBonus: true,
    starterPath: pathKey,
    cashBonusCents: pathDef.cashBonusCents,
    grantItemId: pathDef.grantItemId,
    ...unlocked,
  };
}

// =========================================================
// GARAGE STREET ESCAPE / RACING MINI-GAME ECONOMY
// =========================================================

export const STREET_RACE_TRACKS = [
  {
    id: 'ocean_drive',
    stakeCents: 0,
    baseRewardCents: 140_000, // $1,400
    cashPickupUnitCents: 25_000, // $250
    heatGain: 1,
    minSpeed: 0,
    durationSec: 18,
    trafficSpeed: 1.0,
  },
  {
    id: 'grassrivers_run',
    stakeCents: 250_000, // $2,500
    baseRewardCents: 620_000, // $6,200
    cashPickupUnitCents: 75_000, // $750
    heatGain: 4,
    minSpeed: 210,
    durationSec: 20,
    trafficSpeed: 1.24,
  },
  {
    id: 'starfish_blitz',
    stakeCents: 1_500_000, // $15,000
    baseRewardCents: 3_800_000, // $38,000
    cashPickupUnitCents: 250_000, // $2,500
    heatGain: 8,
    minSpeed: 280,
    durationSec: 22,
    trafficSpeed: 1.48,
  },
];

export const STREET_RACE_TRACK_MAP = Object.fromEntries(STREET_RACE_TRACKS.map((tr) => [tr.id, tr]));

export function getVehicleRaceProfile(item = null) {
  if (!item || item.category !== 'vehicles') {
    return {
      isRental: true,
      id: null,
      speed: 165,
      power: 120,
      payoutMult: 1.0,
      maxShield: 2,
      handling: 1.0,
      colors: ['#38bdf8', '#0ea5e9'],
    };
  }
  const speed = Math.max(120, Number(item.specs?.speed || 200));
  const power = Math.max(100, Number(item.specs?.power || 240));
  const rawMult = 1 + Math.max(0, speed - 155) / 215;
  const payoutMult = Number(Math.min(3.25, rawMult).toFixed(2));
  const maxShield = item.rarity === 'legendary' || item.id === 'veh-aegis-monolith' ? 3 : 2;
  const handling = Number(Math.min(1.8, 1.0 + (speed / 440) * 0.55).toFixed(2));
  return {
    isRental: false,
    id: item.id,
    speed,
    power,
    payoutMult,
    maxShield,
    handling,
    colors: item.art?.colors || ['#ff4d8d', '#00e5c3'],
  };
}

export function startStreetRunStake(state, trackId, vehicleId = null, nowMs = Date.now()) {
  const track = STREET_RACE_TRACK_MAP[trackId];
  if (!track) return { ok: false, error: 'unknown_track' };

  let item = null;
  if (vehicleId) {
    if (!state.ownedItems?.[vehicleId]) return { ok: false, error: 'vehicle_not_owned' };
    item = CATALOG_MAP[vehicleId];
    if (!item || item.category !== 'vehicles') return { ok: false, error: 'invalid_vehicle' };
  }

  const profile = getVehicleRaceProfile(item);
  if (profile.speed < track.minSpeed) {
    return { ok: false, error: 'vehicle_too_slow', minSpeed: track.minSpeed };
  }
  if (state.cashCents < track.stakeCents) {
    return { ok: false, error: 'insufficient_cash' };
  }

  if (track.stakeCents > 0) {
    state.cashCents -= track.stakeCents;
    appendLedger(state, {
      ts: nowMs,
      type: 'street_race',
      amountCents: -track.stakeCents,
      detail: `${trackId} · ENTRY`,
    });
  }

  return { ok: true, track, profile };
}

export function resolveStreetRun(
  state,
  { trackId, vehicleId = null, won = false, cashPickedCents = 0, nearMisses = 0 },
  nowMs = Date.now()
) {
  const track = STREET_RACE_TRACK_MAP[trackId];
  if (!track) return { ok: false, error: 'unknown_track' };

  const item = vehicleId && state.ownedItems?.[vehicleId] ? CATALOG_MAP[vehicleId] : null;
  const profile = getVehicleRaceProfile(item);

  const safePicked = Math.max(0, Math.round(Number(cashPickedCents) || 0));
  const safeNearMiss = Math.max(0, Math.round(Number(nearMisses) || 0));

  let payoutCents = 0;
  if (won) {
    const nearMissBonus = Math.round(safeNearMiss * (track.cashPickupUnitCents * 0.6));
    payoutCents = Math.round((track.baseRewardCents + safePicked + nearMissBonus) * profile.payoutMult);
    state.stats = state.stats || {};
    state.stats.racesWon = (state.stats.racesWon || 0) + 1;
  } else {
    payoutCents = Math.round(safePicked * 0.35);
  }

  if (payoutCents > 0) {
    state.cashCents += payoutCents;
    appendLedger(state, {
      ts: nowMs,
      type: 'street_race',
      amountCents: payoutCents,
      detail: `${trackId} · ${won ? 'WIN' : 'ESCAPE'}`,
    });
  }

  const heatGain = won ? track.heatGain : Math.ceil(track.heatGain / 2) + 2;
  state.heat = Math.min(100, (state.heat || 0) + heatGain);

  recordNetWorthSnapshot(state, nowMs);
  const unlocked = evaluateProgression(state);
  return {
    ok: true,
    won: Boolean(won),
    payoutCents,
    heatGain,
    payoutMult: profile.payoutMult,
    ...unlocked,
  };
}

// =========================================================
// PHASE 2: TURF TRIBUTE, WEAZEL FACT-CHECK, DARK DROPS & TAPE
// =========================================================

export const TURF_TRIBUTE_COOLDOWN_TICKS = 16;

export function getDistrictTributeStatus(state, districtId) {
  const { districts } = getDistrictStatus(state);
  const dist = districts.find((d) => d.id === districtId);
  if (!dist) return null;

  const curTick = state.market?.tickIndex || 0;
  const lastTick = state.turfCooldowns?.[districtId] ?? -999;
  const ticksLeft = Math.max(0, lastTick + TURF_TRIBUTE_COOLDOWN_TICKS - curTick);
  const rankIdx = getRankForNetWorth(getNetWorthCents(state));
  const payoutCents = dist.controlled
    ? 150_000 * dist.influence + 50_000 * (rankIdx + 1)
    : 0;

  return {
    districtId,
    controlled: dist.controlled,
    influence: dist.influence,
    ticksLeft,
    ready: dist.controlled && ticksLeft === 0,
    payoutCents,
  };
}

export function collectDistrictTribute(state, districtId, nowMs = Date.now()) {
  const status = getDistrictTributeStatus(state, districtId);
  if (!status) return { ok: false, error: 'unknown_district' };
  if (!status.controlled) return { ok: false, error: 'not_controlled' };
  if (status.ticksLeft > 0) return { ok: false, error: 'cooldown', ticksLeft: status.ticksLeft };

  const curTick = state.market?.tickIndex || 0;
  state.turfCooldowns = state.turfCooldowns || {};
  state.turfCooldowns[districtId] = curTick;

  state.cashCents += status.payoutCents;
  state.heat = Math.min(100, (state.heat || 0) + 2);

  appendLedger(state, {
    ts: nowMs,
    type: 'turf_tribute',
    amountCents: status.payoutCents,
    detail: districtId,
  });

  recordNetWorthSnapshot(state, nowMs);
  const unlocked = evaluateProgression(state);
  return { ok: true, districtId, payoutCents: status.payoutCents, heatGain: 2, ...unlocked };
}

export const WEAZEL_FACTCHECK_COST_CENTS = 75_000; // $750 (Free at Weazel Wire Pro II+)

export function verifyWeazelRumor(state, eventId, nowMs = Date.now()) {
  const entry = (state.market?.news || []).find((n) => n.id === eventId);
  if (!entry) return { ok: false, error: 'not_found' };

  const curTick = state.market?.tickIndex || 0;
  if (curTick >= entry.impactStartTick) {
    return { ok: false, error: 'already_live' };
  }

  state.verifiedRumors = state.verifiedRumors || {};
  if (state.verifiedRumors[eventId]) {
    return {
      ok: true,
      alreadyVerified: true,
      costCents: 0,
      actualDirection: entry.actualDirection,
      magnitudeBps: entry.magnitudeBps,
    };
  }

  const wireLvl = getNewsWireLevel(state);
  const costCents = wireLvl >= 2 ? 0 : WEAZEL_FACTCHECK_COST_CENTS;
  if (state.cashCents < costCents) {
    return { ok: false, error: 'insufficient_funds', neededCents: costCents - state.cashCents };
  }

  if (costCents > 0) {
    state.cashCents -= costCents;
    appendLedger(state, {
      ts: nowMs,
      type: 'weazel_intel',
      amountCents: -costCents,
      detail: entry.targetTicker || 'BAWSAQ',
    });
  }

  state.verifiedRumors[eventId] = true;
  recordNetWorthSnapshot(state, nowMs);
  const unlocked = evaluateProgression(state);
  return {
    ok: true,
    alreadyVerified: false,
    costCents,
    actualDirection: entry.actualDirection,
    magnitudeBps: entry.magnitudeBps,
    ...unlocked,
  };
}

export const DARK_DROP_CYCLE_TICKS = 12;

export const DARK_DROPS = [
  {
    id: 'drop_jammer',
    costCents: 200_000, // $2,000
    winPct: 78,
    heatDeltaWin: -30,
    heatDeltaFail: 5,
    rewardCents: 320_000, // $3,200
  },
  {
    id: 'drop_wash_pass',
    costCents: 350_000, // $3,500
    winPct: 74,
    heatDeltaWin: -5,
    heatDeltaFail: 6,
    rewardCents: 650_000, // $6,500 (plus launders up to $15k dirty cash at +15% bonus!)
  },
  {
    id: 'drop_whale_key',
    costCents: 800_000, // $8,000
    winPct: 70,
    heatDeltaWin: 4,
    heatDeltaFail: 8,
    rewardCents: 1_850_000, // $18,500 + +8 Cal Rep
  },
];

export function getDarkDropsStatus(state) {
  const curTick = state.market?.tickIndex || 0;
  const cycleIdx = Math.floor(curTick / DARK_DROP_CYCLE_TICKS);
  const ticksUntilRotation = DARK_DROP_CYCLE_TICKS - (curTick % DARK_DROP_CYCLE_TICKS);
  const claimed = state.darkDropsClaimed || {};

  return {
    cycleIdx,
    ticksUntilRotation,
    drops: DARK_DROPS.map((d, idx) => ({
      ...d,
      idx,
      key: `${cycleIdx}:${d.id}`,
      done: Boolean(claimed[`${cycleIdx}:${d.id}`]),
    })),
  };
}

export function executeDarkDrop(state, dropId, nowMs = Date.now()) {
  const dropIdx = DARK_DROPS.findIndex((d) => d.id === dropId);
  if (dropIdx < 0) return { ok: false, error: 'unknown_drop' };
  const drop = DARK_DROPS[dropIdx];

  const curTick = state.market?.tickIndex || 0;
  const cycleIdx = Math.floor(curTick / DARK_DROP_CYCLE_TICKS);
  const key = `${cycleIdx}:${drop.id}`;

  state.darkDropsClaimed = state.darkDropsClaimed || {};
  if (state.darkDropsClaimed[key]) {
    return { ok: false, error: 'already_claimed' };
  }
  if (state.cashCents < drop.costCents) {
    return { ok: false, error: 'insufficient_funds', neededCents: drop.costCents - state.cashCents };
  }

  state.cashCents -= drop.costCents;
  state.darkDropsClaimed[key] = true;

  const roll = hashMix32(state.saveSeed || 1337, cycleIdx + 31, dropIdx + 7) % 100;
  const won = roll < drop.winPct;

  let payoutCents = 0;
  let washedBonusCents = 0;
  if (won) {
    payoutCents = drop.rewardCents;
    if (drop.id === 'drop_wash_pass' && (state.dirtyCashCents || 0) > 0) {
      const washAmt = Math.min(state.dirtyCashCents, 1_500_000);
      state.dirtyCashCents -= washAmt;
      washedBonusCents = Math.round(washAmt * 1.15);
      payoutCents = washedBonusCents;
    }
    state.cashCents += payoutCents;
    state.heat = Math.max(0, Math.min(100, (state.heat || 0) + drop.heatDeltaWin));
    if (drop.id === 'drop_whale_key' && state.burner?.rep) {
      state.burner.rep.cal = Math.min(100, (state.burner.rep.cal || 0) + 8);
    }
    appendLedger(state, {
      ts: nowMs,
      type: 'dark_drop',
      amountCents: payoutCents - drop.costCents,
      detail: drop.id,
    });
  } else {
    state.heat = Math.min(100, (state.heat || 0) + drop.heatDeltaFail);
    appendLedger(state, {
      ts: nowMs,
      type: 'dark_drop',
      amountCents: -drop.costCents,
      detail: `${drop.id} · BUST`,
    });
  }

  recordNetWorthSnapshot(state, nowMs);
  const unlocked = evaluateProgression(state);
  return {
    ok: true,
    won,
    dropId: drop.id,
    payoutCents,
    washedBonusCents,
    heatDelta: won ? drop.heatDeltaWin : drop.heatDeltaFail,
    ...unlocked,
  };
}

const TAPE_HANDLES = ['BOOBIE.I', 'RAUL.B', 'STARFISH', 'CAL.H', 'DRE.RAW', 'BRIAN.K', 'JACK.VIP', 'VICE.ALG'];

export function getStockOrderTape(state, ticker) {
  const curTick = state.market?.tickIndex || 0;
  const basePrice = state.market?.prices?.[ticker] || 1000;
  let tkHash = 0;
  for (let i = 0; i < ticker.length; i++) tkHash = tkHash * 31 + ticker.charCodeAt(i);

  const hist = state.market?.history1H?.[ticker] || [basePrice];
  const prev = hist.length >= 2 ? hist[hist.length - 2] : basePrice;
  const bullBias = basePrice >= prev ? 62 : 38;

  const prints = [];
  for (let i = 0; i < 4; i++) {
    const h = hashMix32(state.saveSeed || 1337, curTick - i, tkHash + i * 19);
    const isBuy = (h % 100) < bullBias;
    const shares = 25 + (h % 24) * 15;
    const spread = ((h % 7) - 3) * Math.max(1, Math.round(basePrice * 0.0015));
    const execPrice = Math.max(10, basePrice + spread);
    const handle = TAPE_HANDLES[(h >>> 4) % TAPE_HANDLES.length];
    prints.push({
      id: `${curTick}-${i}`,
      side: isBuy ? 'BUY' : 'SELL',
      shares,
      priceCents: execPrice,
      handle,
    });
  }
  return prints;
}

// =========================================================
// PHASE 3: ACHIEVEMENT BOUNTIES, STREAK CHECK-IN & CASHFLOW
// =========================================================

export const ACHIEVEMENT_BOUNTIES_CENTS = {
  common: 150_000, // $1,500
  rare: 750_000, // $7,500
  epic: 3_500_000, // $35,000
  legendary: 15_000_000, // $150,000
};

const ACHIEVEMENT_MAP = Object.fromEntries(ACHIEVEMENTS.map((a) => [a.id, a]));

export function getAchievementBountyCents(state, achId) {
  const def = ACHIEVEMENT_MAP[achId];
  if (!def) return 0;
  const base = ACHIEVEMENT_BOUNTIES_CENTS[def.tier] || ACHIEVEMENT_BOUNTIES_CENTS.common;
  return base * (1 + Math.max(0, state.prestigeCount || 0));
}

export function getAchievementBountyStatus(state) {
  const unlocked = state.achievements || {};
  const claimed = state.claimedAchievements || {};
  const claimableIds = [];
  let totalClaimableCents = 0;

  for (const a of ACHIEVEMENTS) {
    if (unlocked[a.id] && !claimed[a.id]) {
      claimableIds.push(a.id);
      totalClaimableCents += getAchievementBountyCents(state, a.id);
    }
  }

  return {
    claimableIds,
    totalClaimableCents,
    claimedCount: Object.keys(claimed).length,
  };
}

export function claimAllAchievementBounties(state, nowMs = Date.now()) {
  const status = getAchievementBountyStatus(state);
  if (status.claimableIds.length === 0 || status.totalClaimableCents <= 0) {
    return { ok: false, error: 'nothing_to_claim' };
  }

  state.claimedAchievements = state.claimedAchievements || {};
  for (const id of status.claimableIds) {
    state.claimedAchievements[id] = nowMs;
  }

  state.cashCents += status.totalClaimableCents;
  appendLedger(state, {
    ts: nowMs,
    type: 'achievement_bounty',
    amountCents: status.totalClaimableCents,
    detail: `×${status.claimableIds.length}`,
  });

  recordNetWorthSnapshot(state, nowMs);
  const unlocked = evaluateProgression(state);
  return {
    ok: true,
    claimedIds: status.claimableIds,
    payoutCents: status.totalClaimableCents,
    ...unlocked,
  };
}

export const SYNDICATE_CHECKIN_TICKS = 24;

export function getSyndicateCheckInStatus(state) {
  const curTick = state.market?.tickIndex || 0;
  const cycleIdx = Math.floor(curTick / SYNDICATE_CHECKIN_TICKS);
  const streakObj = state.syndicateStreak || { count: 0, lastCycleIdx: -1 };
  const lastIdx = Number.isInteger(streakObj.lastCycleIdx) ? streakObj.lastCycleIdx : -1;
  const ready = lastIdx < cycleIdx;
  const ticksLeft = ready ? 0 : SYNDICATE_CHECKIN_TICKS - (curTick % SYNDICATE_CHECKIN_TICKS);

  const curCount = Math.max(0, Math.min(7, streakObj.count || 0));
  let nextStreak = curCount || 1;
  if (ready) {
    nextStreak = lastIdx === cycleIdx - 1 ? Math.min(7, curCount + 1) : 1;
  }

  const rankIdx = getRankForNetWorth(getNetWorthCents(state));
  const rankMult = 1 + Math.floor(rankIdx / 2);
  const prestigeMult = 1 + Math.max(0, state.prestigeCount || 0);
  const rewardCents = 150_000 * nextStreak * rankMult * prestigeMult;

  return {
    cycleIdx,
    streakCount: curCount,
    nextStreak,
    ready,
    ticksLeft,
    rewardCents,
  };
}

export function claimSyndicateCheckIn(state, nowMs = Date.now()) {
  const status = getSyndicateCheckInStatus(state);
  if (!status.ready) {
    return { ok: false, error: 'cooldown', ticksLeft: status.ticksLeft };
  }

  state.syndicateStreak = {
    count: status.nextStreak,
    lastCycleIdx: status.cycleIdx,
  };

  state.cashCents += status.rewardCents;
  appendLedger(state, {
    ts: nowMs,
    type: 'syndicate_checkin',
    amountCents: status.rewardCents,
    detail: `DAY ${status.nextStreak}/7`,
  });

  recordNetWorthSnapshot(state, nowMs);
  const unlocked = evaluateProgression(state);
  return {
    ok: true,
    streakCount: status.nextStreak,
    payoutCents: status.rewardCents,
    ...unlocked,
  };
}

export function getEmpireCashflowSummary(state) {
  let dailyPropertyGrossCents = 0;
  let dailyPropertyUpkeepCents = 0;
  let dailyPropertyNetCents = 0;
  let propertyCount = 0;

  for (const [itemId, owned] of Object.entries(state.ownedItems || {})) {
    const item = CATALOG_MAP[itemId];
    if (!item || item.category !== 'properties' || !owned) continue;
    propertyCount++;
    const baseTs = owned.lastClaimAt ?? owned.purchasedAt ?? 0;
    const acc = getPropertyAccrual(state, itemId, baseTs + DAY_MS);
    dailyPropertyGrossCents += acc.grossCents;
    dailyPropertyUpkeepCents += acc.upkeepCents;
    dailyPropertyNetCents += acc.netCents;
  }

  let dividendCycleCents = 0;
  let boardSeatCount = 0;
  let eligibleHoldingsCount = 0;
  for (const [ticker, pos] of Object.entries(state.holdings || {})) {
    if (!pos || pos.shares < 10) continue;
    const price = state.market?.prices?.[ticker] || 0;
    const posVal = pos.shares * price;
    if (posVal <= 0) continue;
    eligibleHoldingsCount++;
    const isBoard = posVal >= BOARD_SEAT_THRESHOLD_CENTS;
    if (isBoard) boardSeatCount++;
    const rateBps = isBoard ? 27 : 18;
    dividendCycleCents += Math.round((posVal * rateBps) / 10000);
  }

  const curTick = state.market?.tickIndex || 0;
  const ticksToNextDividend = DIVIDEND_INTERVAL_TICKS - (curTick % DIVIDEND_INTERVAL_TICKS);

  return {
    dailyPropertyGrossCents,
    dailyPropertyUpkeepCents,
    dailyPropertyNetCents,
    propertyCount,
    dividendCycleCents,
    ticksToNextDividend,
    boardSeatCount,
    eligibleHoldingsCount,
  };
}






