// Pure economy, trading, Bazaar, property income, ranks, achievements, and prestige engine

import { CATALOG_MAP } from '../data/catalog.js';
import { COMPANIES } from '../data/companies.js';
import { DISTRICTS, PROPERTY_TO_DISTRICT } from '../data/districts.js';
import { BURNER_CONTACT_MAP, BURNER_SCENARIOS, BURNER_SCENARIO_MAP, STORY_CHAPTERS, BLEETER_AMBIENT_POSTS } from '../data/burner.js';
import { RANKS, ACHIEVEMENTS } from '../data/ranks.js';
import { calcFeeCents, calcResaleCents, STARTING_CASH_CENTS } from './money.js';
import {
  HEIST_SPECIALIST_MAP,
  getCalendarDayNumber,
  getContractCooldownRemainingMs,
  getContractRepeatCountToday,
} from '../heist/contracts.js';
import {
  calculateHeistEntryCostCents,
  calculateHeistPayout,
} from '../heist/payout.js';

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
  if (item.requiresHeistUnlock && !state.heist3d?.unlockedRewards?.[item.id]) {
    return { ok: false, error: 'heist_locked', heistId: item.requiresHeistUnlock };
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
  const perks = getContactPerks(state);
  const prestigeMult =
    (1 + (state.prestigeCount || 0) * 0.1) *
    (1 + (bonuses.incomeBonusPct + perks.propGrossBonusPct) / 100) *
    (turfControlled ? 1.25 : 1);
  const upkeepMult = Math.max(0.4, 1 - (bonuses.upkeepDiscountPct + perks.upkeepDiscountPct) / 100);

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

  let minedViceQty = 0;
  if (CATALOG_MAP[itemId]?.cryptoMiner && accrual.progress >= 0.25) {
    minedViceQty = Math.max(1, Math.round(accrual.level * 2 * accrual.progress));
    state.darkMarket = state.darkMarket || { prices: { VICE: 1200 }, holdings: {} };
    state.darkMarket.holdings = state.darkMarket.holdings || {};
    const curPos = state.darkMarket.holdings.VICE || { qty: 0, totalCostCents: 0 };
    curPos.qty += minedViceQty;
    state.darkMarket.holdings.VICE = curPos;
  }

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
    minedViceQty,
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
  let minedViceQty = 0;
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
      if (item.cryptoMiner && acc.progress >= 0.25) {
        const qty = Math.max(1, Math.round(acc.level * 2 * acc.progress));
        minedViceQty += qty;
        state.darkMarket = state.darkMarket || { prices: { VICE: 1200 }, holdings: {} };
        state.darkMarket.holdings = state.darkMarket.holdings || {};
        const curPos = state.darkMarket.holdings.VICE || { qty: 0, totalCostCents: 0 };
        curPos.qty += qty;
        state.darkMarket.holdings.VICE = curPos;
      }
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
    minedViceQty,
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
    heist3d_first: (state.heist3d?.heists3dCompleted || 0) >= 1,
    heist3d_ghost: (state.heist3d?.ghostRuns || 0) >= 1,
    heist3d_combo_8: (state.heist3d?.longestCombo || 0) >= 8,
    heist3d_apc: (state.heist3d?.apcDefeated || 0) >= 1,
    heist3d_daily: (state.heist3d?.dailyCleared || 0) >= 1,
    heist3d_crew_full: Object.keys(state.heist3d?.hiredCrew || {}).length >= 4,
    heist3d_apex: (state.heist3d?.completedContracts?.heist_fed_reserve || 0) >= 1,
    heist3d_ragdoll_50: (state.heist3d?.totalRagdolls || 0) >= 50,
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
  const perks = getContactPerks(state);
  const total = op.baseChancePct + (bonusActive ? op.bonusPct : 0) + prestigeBonus + turfBonus + perks.opsOddsBonusPct;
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

  const perks = getContactPerks(state);
  const divMult = 1 + (perks.dividendBonusPct || 0) / 100;
  const totalCents = Math.round(perCycleCents * cycles * divMult);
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
  const perks = getContactPerks(state);
  const hustleMult = 1 + (perks.hustleBonusPct || 0) / 100;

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
          rewardCents: Math.round(200_000 * scaleMult * hustleMult), // $2,000+
        }
      : {
          id: `c${h.cycleIdx}_bazaar`,
          key: 'bazaar_cycle',
          progress: Math.min(1, dBuys),
          target: 1,
          completed: dBuys >= 1,
          claimed: Boolean(h.claimedIds[`c${h.cycleIdx}_bazaar`]),
          rewardCents: Math.round(200_000 * scaleMult * hustleMult),
        };

  return [
    {
      id: `c${h.cycleIdx}_trades`,
      key: 'trades_cycle',
      progress: Math.min(3, dTrades),
      target: 3,
      completed: dTrades >= 3,
      claimed: Boolean(h.claimedIds[`c${h.cycleIdx}_trades`]),
      rewardCents: Math.round(250_000 * scaleMult * hustleMult),
    },
    {
      id: `c${h.cycleIdx}_diversify`,
      key: 'diversify',
      progress: Math.min(3, activeHoldings),
      target: 3,
      completed: activeHoldings >= 3,
      claimed: Boolean(h.claimedIds[`c${h.cycleIdx}_diversify`]),
      rewardCents: Math.round(300_000 * scaleMult * hustleMult),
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
export function getContactPerks(state) {
  const rep = state.burner?.rep || {};
  const lucia = rep.lucia || 0;
  const cal = rep.cal || 0;
  const boobie = rep.boobie || 0;
  const dre = rep.drequan || 0;
  const raul = rep.raul || 0;
  const brian = rep.brian || 0;

  return {
    heistOddsBonusPct: (lucia >= 25 ? 4 : 0) + (raul >= 25 ? 5 : 0),
    heistHaulBonusPct: (lucia >= 75 ? 10 : 0) + (raul >= 75 ? 12 : 0),
    heistHeatDiscountPct: lucia >= 50 ? 20 : 0,
    luciaFreeCut: lucia >= 100,
    weazelExactIntel: cal >= 25,
    pumpFeeDiscountPct: cal >= 50 ? 15 : 0,
    pumpCooldownReduction: cal >= 100 ? 2 : 0,
    bribeDiscountPct: (cal >= 75 ? 25 : 0) + (raul >= 50 ? 25 : 0),
    propGrossBonusPct: (boobie >= 25 ? 5 : 0) + (boobie >= 75 ? 10 : 0),
    streetWashDiscountPct: boobie >= 100 ? 15 : boobie >= 50 ? 5 : 0,
    racePayoutBonusPct: (dre >= 25 ? 6 : 0) + (dre >= 75 ? 12 : 0),
    hustleBonusPct: dre >= 50 ? 15 : 0,
    dividendBonusPct: dre >= 100 ? 10 : 0,
    opsOddsBonusPct: raul >= 100 ? 8 : 0,
    darkDropBonusPct: brian >= 25 ? 8 : 0,
    upkeepDiscountPct: brian >= 50 ? 10 : 0,
    tributeBonusPct: brian >= 75 ? 15 : 0,
    extraHeatDecay: brian >= 100 ? 2 : 0,
  };
}

export function syncBurnerMessages(state, nowMs) {
  if (!state.burner) {
    state.burner = {
      messages: [],
      rep: { lucia: 15, cal: 10, boobie: 5, drequan: 5, raul: 0, brian: 5 },
      lastCycle: Math.floor((state.market?.tickIndex || 0) / BURNER_INTERVAL_TICKS),
      lastPingTick: {},
      story: { chapterIdx: 0, choices: {}, completed: false },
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
// SEQUENTIAL GTA VI STORYLINE CHAPTERS & BLEETER SOCIAL FEED
// =========================================================

export function getActiveStoryChapter(state) {
  const story = state.burner?.story || { chapterIdx: 0, choices: {}, completed: false };
  if (story.completed || story.chapterIdx >= STORY_CHAPTERS.length) {
    return { completed: true, chapter: null, lockedByRank: false, progress: STORY_CHAPTERS.length, total: STORY_CHAPTERS.length };
  }
  const ch = STORY_CHAPTERS[story.chapterIdx];
  const rankIdx = getRankForNetWorth(getNetWorthCents(state));
  const lockedByRank = rankIdx < ch.minRankIdx;
  return {
    completed: false,
    chapter: ch,
    lockedByRank,
    requiredRankName: RANKS[ch.minRankIdx]?.name || '',
    progress: story.chapterIdx,
    total: STORY_CHAPTERS.length,
  };
}

export function resolveStoryChoice(state, choiceId, nowMs = Date.now()) {
  const info = getActiveStoryChapter(state);
  if (info.completed || !info.chapter) return { ok: false, error: 'story_completed' };
  if (info.lockedByRank) return { ok: false, error: 'rank_locked', requiredRankIdx: info.chapter.minRankIdx };

  const ch = info.chapter;
  const choice = ch.choices.find((c) => c.id === choiceId);
  if (!choice) return { ok: false, error: 'invalid_choice' };

  state.burner = state.burner || {};
  state.burner.story = state.burner.story || { chapterIdx: 0, choices: {}, completed: false };
  state.burner.rep = state.burner.rep || { lucia: 15, cal: 10, boobie: 5, drequan: 5, raul: 0, brian: 5 };

  if (choice.cashDeltaCents !== 0) {
    state.cashCents = Math.max(0, state.cashCents + choice.cashDeltaCents);
    appendLedger(state, {
      ts: nowMs,
      type: 'story_chapter',
      amountCents: choice.cashDeltaCents,
      detail: `${ch.id} · ${choice.id}`,
    });
  }

  state.heat = Math.max(0, Math.min(100, (state.heat || 0) + (choice.heatDelta || 0)));

  for (const [cid, delta] of Object.entries(choice.repBoosts || {})) {
    state.burner.rep[cid] = Math.max(0, Math.min(100, (state.burner.rep[cid] || 0) + delta));
  }

  state.burner.story.choices[ch.id] = choice.id;
  state.burner.story.chapterIdx += 1;
  if (state.burner.story.chapterIdx >= STORY_CHAPTERS.length) {
    state.burner.story.completed = true;
  }

  pushBleeterPost(state, {
    handle: '@LuciaC_Vice',
    name: 'Lucia Caminos',
    color: '#ff4d8d',
    hr: `${ch.title.hr} — odrađeno! Vice City nikad ne spava.`,
    en: `${ch.title.en} — done & dusted! Vice City never sleeps.`,
    ts: nowMs,
  });

  recordNetWorthSnapshot(state, nowMs);
  const unlocked = evaluateProgression(state);
  return {
    ok: true,
    chapterId: ch.id,
    choiceId: choice.id,
    cashDeltaCents: choice.cashDeltaCents,
    heatDelta: choice.heatDelta || 0,
    storyCompleted: state.burner.story.completed,
    ...unlocked,
  };
}

export function pushBleeterPost(state, post) {
  state.bleeterFeed = Array.isArray(state.bleeterFeed) ? state.bleeterFeed : [];
  const item = {
    id: `bl-${state.nextTxId++}`,
    handle: post.handle || '@LeonidaWire',
    name: post.name || 'Leonida Wire',
    color: post.color || '#00e5c3',
    hr: post.hr || post.text || '',
    en: post.en || post.text || '',
    ts: post.ts || Date.now(),
  };
  state.bleeterFeed.unshift(item);
  if (state.bleeterFeed.length > 24) state.bleeterFeed.length = 24;
  return item;
}

export function syncBleeterFeed(state, nowMs = Date.now()) {
  state.bleeterFeed = Array.isArray(state.bleeterFeed) ? state.bleeterFeed : [];
  if (state.bleeterFeed.length === 0) {
    const seedPost = BLEETER_AMBIENT_POSTS[0];
    pushBleeterPost(state, { ...seedPost, ts: nowMs - 60_000 });
    pushBleeterPost(state, { ...BLEETER_AMBIENT_POSTS[2], ts: nowMs - 15_000 });
  }
  const tick = state.market?.tickIndex || 0;
  if (tick % 12 === 0 && state.bleeterFeed.length > 0) {
    const pick = BLEETER_AMBIENT_POSTS[hashMix32(state.saveSeed || 1, tick, 91) % BLEETER_AMBIENT_POSTS.length];
    if (state.bleeterFeed[0]?.handle !== pick.handle) {
      pushBleeterPost(state, { ...pick, ts: nowMs });
    }
  }
  return state.bleeterFeed;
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
  const perks = getContactPerks(state);
  const mult = Math.max(0.4, 1 - (perks.bribeDiscountPct || 0) / 100);
  return Math.max(75_000, Math.round(heat * 50_000 * mult));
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
  if (hasProperty) return 0;
  const perks = getContactPerks(state);
  return Math.max(0, 15 - (perks.streetWashDiscountPct || 0));
}

export function launderDirtyCash(state, amountCents, nowMs) {
  const available = Math.max(0, Math.round(state.dirtyCashCents || 0));
  const target = amountCents == null ? available : Math.floor(amountCents);
  if (!Number.isInteger(target) || target <= 0 || available < target) {
    return { ok: false, error: 'insufficient_dirty_cash' };
  }

  const feePct = getLaunderFeePct(state);
  const hasCarwash = Boolean(state.ownedItems?.['prop-gellhorn-carwash']);
  const feeCents = Math.round((target * feePct) / 100);
  const bonusCents = hasCarwash ? Math.round(target * 0.1) : 0;
  const cleanCents = Math.max(0, target - feeCents + bonusCents);

  state.dirtyCashCents = available - target;
  state.cashCents += cleanCents;
  if (hasCarwash) {
    state.heat = Math.max(0, (state.heat || 0) - 4);
  }

  appendLedger(state, {
    ts: nowMs,
    type: 'launder',
    amountCents: cleanCents,
    detail: hasCarwash ? '+10% CarWash' : feePct === 0 ? '0% Property Wash' : `${feePct}% Street Cut`,
  });

  recordNetWorthSnapshot(state, nowMs);
  const unlocked = evaluateProgression(state);
  return { ok: true, grossDirtyCents: target, feePct, feeCents, bonusCents, cleanCents, ...unlocked };
}

export function decayHeatTick(state, ticks = 1) {
  const cur = Math.max(0, state.heat || 0);
  if (cur <= 0 || ticks <= 0) return 0;
  const propCount = Object.keys(state.ownedItems || {}).filter(
    (id) => CATALOG_MAP[id]?.category === 'properties'
  ).length;
  const perks = getContactPerks(state);
  const rate = (propCount >= 2 ? 2 : 1) + (perks.extraHeatDecay || 0);
  state.heat = Math.max(0, cur - rate * ticks);
  return state.heat;
}

// =========================================================
// MULTI-STAGE HEIST PLANNER (Target -> Approach -> Crew -> Gear -> Hack)
// =========================================================

export const HEISTS = [
  {
    id: 'heist_keys_vault',
    tier: 'mid',
    stakeCents: 1_500_000, // $15,000
    haulCents: 8_500_000, // $85,000 dirty
    baseChancePct: 52,
    heatGain: 35,
    marketShockTicker: 'JOH',
    marketShockBps: 750,
  },
  {
    id: 'heist_starfish_yacht',
    tier: 'high',
    stakeCents: 12_000_000, // $120,000
    haulCents: 58_000_000, // $580,000 dirty
    baseChancePct: 46,
    heatGain: 45,
    marketShockTicker: 'A1A',
    marketShockBps: 950,
  },
  {
    id: 'heist_vcia_gold',
    tier: 'apex',
    stakeCents: 85_000_000, // $850,000
    haulCents: 420_000_000, // $4,200,000 dirty
    baseChancePct: 40,
    heatGain: 55,
    marketShockTicker: 'BCK',
    marketShockBps: 1250,
  },
  {
    id: 'heist_hanks_waffles',
    tier: 'starter',
    stakeCents: 250_000, // $2,500
    haulCents: 1_850_000, // $18,500 dirty
    baseChancePct: 68,
    heatGain: 18,
    marketShockTicker: 'JOH',
    marketShockBps: 500,
  },
  {
    id: 'heist_gellhorn_pawn',
    tier: 'early',
    stakeCents: 650_000, // $6,500
    haulCents: 4_200_000, // $42,000 dirty
    baseChancePct: 60,
    heatGain: 24,
    marketShockTicker: 'GRP',
    marketShockBps: 680,
  },
  {
    id: 'heist_rialto_convoy',
    tier: 'heavy',
    stakeCents: 3_800_000, // $38,000
    haulCents: 24_000_000, // $240,000 dirty
    baseChancePct: 48,
    heatGain: 40,
    marketShockTicker: 'VPD',
    marketShockBps: 1050,
  },
];
export const HEIST_MAP = Object.fromEntries(HEISTS.map((h) => [h.id, h]));

export const HEIST_CREW = [
  { id: 'lucia', baseBonus: 6, cutPct: 8 },
  { id: 'raul', baseBonus: 8, cutPct: 14 },
  { id: 'cal', baseBonus: 5, cutPct: 9 },
  { id: 'brian', baseBonus: 4, cutPct: 7 },
];
const HEIST_CREW_MAP = Object.fromEntries(HEIST_CREW.map((c) => [c.id, c]));

const VEHICLE_RARITY_BONUS = { common: 8, rare: 12, epic: 16, legendary: 22 };
const GEAR_RARITY_BONUS = { common: 6, rare: 9, epic: 12, legendary: 15 };

function applyBawsaqStockShock(state, ticker, deltaBps) {
  if (!ticker || !state.market?.prices?.[ticker]) return 0;
  const cur = state.market.prices[ticker];
  const next = Math.max(100, Math.round((cur * (10_000 + deltaBps)) / 10_000));
  state.market.prices[ticker] = next;
  if (Array.isArray(state.market.history1H?.[ticker])) {
    state.market.history1H[ticker].push(next);
    if (state.market.history1H[ticker].length > 240) state.market.history1H[ticker].shift();
  }
  return next - cur;
}

export function getHeistOdds(state, heistId, vehicleId = null, wardrobeId = null, opts = {}) {
  const heist = HEIST_MAP[heistId];
  if (!heist) {
    return {
      chancePct: 0,
      vehicleBonus: 0,
      gearBonus: 0,
      turfBonus: 0,
      tacticalBonus: 0,
      approachBonus: 0,
      crewBonus: 0,
      hackBonusPct: 0,
      crewCutPct: 0,
      estimatedHaulCents: 0,
    };
  }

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

  let tacticalBonus = 0;
  let tacticalHaulPct = 0;
  let tacticalHeatCut = 0;
  const tacticalGearId = opts?.tacticalGearId || null;
  if (tacticalGearId && state.ownedItems?.[tacticalGearId]) {
    const tItem = CATALOG_MAP[tacticalGearId];
    if (tItem?.subcategory === 'heist_gear') {
      tacticalBonus = tItem.tacticalBonusPct || 0;
      tacticalHaulPct = tItem.haulBonusPct || 0;
      tacticalHeatCut = tItem.heatReduction || 0;
    }
  }

  const approach = opts?.approach === 'stealth' || opts?.approach === 'loud' ? opts.approach : 'standard';
  const approachBonus = approach === 'stealth' ? 6 : approach === 'loud' ? -5 : 0;
  const approachHaulPct = approach === 'stealth' ? -10 : approach === 'loud' ? 22 : 0;
  const approachHeatDelta = approach === 'stealth' ? -6 : approach === 'loud' ? 10 : 0;

  let crewBonus = 0;
  let crewCutPct = 0;
  const crewDef = opts?.crewId ? HEIST_CREW_MAP[opts.crewId] : null;
  if (crewDef) {
    const rep = state.burner?.rep?.[crewDef.id] || 0;
    crewBonus = crewDef.baseBonus + Math.floor(rep / 25) * 2;
    crewCutPct = crewDef.id === 'lucia' && getContactPerks(state).luciaFreeCut ? 0 : crewDef.cutPct;
  }

  const hackBonusPct = Math.max(0, Math.min(18, Math.round(Number(opts?.hackBonusPct || 0))));
  const turfBonus = getDistrictStatus(state).controlledCount * 2;
  const prestigeBonus = Math.min(8, (state.prestigeCount || 0) * 2);
  const repPerkBonus = getContactPerks(state).heistOddsBonusPct || 0;

  const chancePct = Math.max(
    12,
    Math.min(
      96,
      heist.baseChancePct +
        vehicleBonus +
        gearBonus +
        tacticalBonus +
        approachBonus +
        crewBonus +
        hackBonusPct +
        turfBonus +
        prestigeBonus +
        repPerkBonus
    )
  );

  const repHaulPct = getContactPerks(state).heistHaulBonusPct || 0;
  const hackHaulPct = hackBonusPct > 0 ? Math.round(hackBonusPct * 1.1) : 0;
  const grossHaul = Math.round(
    heist.haulCents * (1 + (tacticalHaulPct + approachHaulPct + repHaulPct + hackHaulPct) / 100)
  );
  const estimatedHaulCents = Math.max(0, Math.round((grossHaul * (100 - crewCutPct)) / 100));

  return {
    chancePct,
    vehicleBonus,
    gearBonus,
    turfBonus,
    tacticalBonus,
    approachBonus,
    crewBonus,
    hackBonusPct,
    crewCutPct,
    tacticalHeatCut,
    approachHeatDelta,
    estimatedHaulCents,
  };
}

export function executeHeist(
  state,
  { heistId, vehicleId = null, wardrobeId = null, approach = 'standard', crewId = null, tacticalGearId = null, hackBonusPct = 0 },
  nowMs
) {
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
  if (tacticalGearId) {
    const g = CATALOG_MAP[tacticalGearId];
    if (!g || g.subcategory !== 'heist_gear' || !state.ownedItems?.[tacticalGearId]) {
      return { ok: false, error: 'invalid_tactical_gear' };
    }
  }

  if (state.cashCents < heist.stakeCents) {
    return { ok: false, error: 'insufficient_funds', neededCents: heist.stakeCents - state.cashCents };
  }

  const oddsInfo = getHeistOdds(state, heistId, vehicleId, wardrobeId, {
    approach,
    crewId,
    tacticalGearId,
    hackBonusPct,
  });
  state.cashCents -= heist.stakeCents;

  appendLedger(state, {
    ts: nowMs,
    type: 'heist_stake',
    amountCents: -heist.stakeCents,
    detail: heist.id,
  });

  const tick = state.market?.tickIndex || 0;
  const salt =
    (heist.id.length * 17) ^
    ((vehicleId?.length || 0) * 31) ^
    (wardrobeId?.length || 0) ^
    ((tacticalGearId?.length || 0) * 7) ^
    ((crewId?.length || 0) * 13);
  const roll = hashMix32(state.saveSeed, tick + (state.nextTxId || 1), salt) % 100;
  const won = roll < oddsInfo.chancePct;

  const perks = getContactPerks(state);
  const rawHeat = Math.max(
    4,
    heist.heatGain + (oddsInfo.approachHeatDelta || 0) - (oddsInfo.tacticalHeatCut || 0)
  );
  const heatGain = Math.max(3, Math.round(rawHeat * (1 - (perks.heistHeatDiscountPct || 0) / 100)));
  state.heat = Math.min(100, (state.heat || 0) + heatGain);

  let haulCents = 0;
  let marketShock = null;
  if (won) {
    haulCents = oddsInfo.estimatedHaulCents;
    state.dirtyCashCents = (state.dirtyCashCents || 0) + haulCents;
    state.stats.heistsWon = (state.stats.heistsWon || 0) + 1;
    appendLedger(state, {
      ts: nowMs,
      type: 'heist_win',
      amountCents: haulCents,
      detail: heist.id,
    });

    if (crewId && state.burner?.rep?.[crewId] !== undefined) {
      state.burner.rep[crewId] = Math.min(100, (state.burner.rep[crewId] || 0) + 6);
    }

    if (heist.marketShockTicker && heist.marketShockBps) {
      const priceDeltaCents = applyBawsaqStockShock(state, heist.marketShockTicker, -heist.marketShockBps);
      marketShock = {
        ticker: heist.marketShockTicker,
        dropBps: heist.marketShockBps,
        priceDeltaCents,
      };
    }

    pushBleeterPost(state, {
      handle: '@WeazelLeonida',
      name: 'Weazel Breaking',
      color: '#f43f5e',
      hr: `IZVANREDNO: Pljačka mete ${heist.marketShockTicker || 'Vice City'}! Dionica u padu, VCPD blokira mostove.`,
      en: `BREAKING: Major hit linked to ${heist.marketShockTicker || 'Vice City'}! Stock slides as VCPD seals bridges.`,
      ts: nowMs,
    });
  }

  recordNetWorthSnapshot(state, nowMs);
  const unlocked = evaluateProgression(state);
  return {
    ok: true,
    won,
    chancePct: oddsInfo.chancePct,
    haulCents,
    heatGain,
    heat: state.heat,
    marketShock,
    needsEscape: approach === 'loud' && won,
    ...unlocked,
  };
}

// =========================================================
// DARKWEB · VICECOIN MARKET (ANTI-EXPLOIT: COOLDOWN, SLIPPAGE & RUG PULLS)
// =========================================================

export const DARK_PUMP_COOLDOWN_TICKS = 6;
export const DARK_PUMP_MAX_BOOST_TICKS = 6;

export const DARK_COINS = [
  {
    symbol: 'VICE',
    name: 'ViceCoin',
    basePriceCents: 1200, // $12.00
    minCents: 150,
    maxCents: 25_000,
    volBps: 950,
    pumpCostCents: 500_000, // $5,000 base
  },
  {
    symbol: 'GATOR',
    name: 'GatorMeme',
    basePriceCents: 240, // $2.40
    minCents: 30,
    maxCents: 12_000,
    volBps: 1450,
    pumpCostCents: 250_000, // $2,500 base
  },
  {
    symbol: 'BLOW',
    name: 'BlowfishX',
    basePriceCents: 18_500, // $185.00
    minCents: 2_500,
    maxCents: 250_000,
    volBps: 750,
    pumpCostCents: 2_500_000, // $25,000 base
  },
];
export const DARK_COIN_MAP = Object.fromEntries(DARK_COINS.map((c) => [c.symbol, c]));

export function getDarkPumpCostCents(state, symbol) {
  const coin = DARK_COIN_MAP[symbol];
  if (!coin) return 0;
  const streak = Math.max(0, state.darkMarket?.pumpStreak?.[symbol] || 0);
  const perks = getContactPerks(state);
  const discountMult = 1 - (perks.pumpFeeDiscountPct || 0) / 100;
  const streakMult = 1 + streak * 0.85;
  return Math.max(100_000, Math.round(coin.pumpCostCents * streakMult * discountMult));
}

export function getDarkPumpStatus(state, symbol) {
  const coin = DARK_COIN_MAP[symbol];
  if (!coin) return { canPump: false, ticksLeft: 0, fedsFrozen: false, overheated: false, costCents: 0 };
  const curTick = state.market?.tickIndex || 0;
  const perks = getContactPerks(state);
  const cooldownTicks = Math.max(2, DARK_PUMP_COOLDOWN_TICKS - (perks.pumpCooldownReduction || 0));
  const lastPump = state.darkMarket?.lastPumpTick?.[symbol] ?? -999;
  const ticksLeft = Math.max(0, lastPump + cooldownTicks - curTick);
  const fedsFrozen = (state.heat || 0) >= 85;
  const curPrice = state.darkMarket?.prices?.[symbol] || coin.basePriceCents;
  const overheated = curPrice >= coin.basePriceCents * 2.1;
  return {
    canPump: ticksLeft === 0 && !fedsFrozen,
    ticksLeft,
    fedsFrozen,
    overheated,
    streak: state.darkMarket?.pumpStreak?.[symbol] || 0,
    costCents: getDarkPumpCostCents(state, symbol),
  };
}

export function getDarkTradeQuote(state, symbol, qty, side = 'buy') {
  const coin = DARK_COIN_MAP[symbol];
  const q = Math.floor(qty);
  if (!coin || !Number.isInteger(q) || q <= 0) {
    return { ok: false, slippageBps: 0, execPriceCents: 0, totalCents: 0 };
  }
  const basePrice = state.darkMarket?.prices?.[symbol] || coin.basePriceCents;
  // Orders <= 150 units execute cleanly at spot; whale blocks incur thin-book slippage up to 18%
  const slippageBps = q <= 150 ? 0 : Math.min(1800, Math.round(((q - 150) / 100) * 65));
  const execPriceCents =
    side === 'buy'
      ? Math.round((basePrice * (10_000 + slippageBps)) / 10_000)
      : Math.max(coin.minCents, Math.round((basePrice * (10_000 - slippageBps)) / 10_000));
  return {
    ok: true,
    spotPriceCents: basePrice,
    slippageBps,
    execPriceCents,
    totalCents: q * execPriceCents,
  };
}

export function syncDarkMarketTick(state) {
  if (!state.darkMarket) {
    state.darkMarket = {
      prices: { VICE: 1200, GATOR: 240, BLOW: 18500 },
      history: { VICE: [1200], GATOR: [240], BLOW: [18500] },
      holdings: {},
      pumpBoosts: {},
      lastPumpTick: {},
      pumpStreak: {},
      lastRugTick: {},
      lastTick: state.market?.tickIndex || 0,
    };
  }
  const dm = state.darkMarket;
  dm.lastPumpTick = dm.lastPumpTick || {};
  dm.pumpStreak = dm.pumpStreak || {};
  dm.lastRugTick = dm.lastRugTick || {};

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
      const pumpDriftBps = boostTicks > 0 ? 680 : 0;
      if (boostTicks > 0) dm.pumpBoosts[coin.symbol] = boostTicks - 1;

      if (t % 8 === 0 && (dm.pumpStreak[coin.symbol] || 0) > 0 && boostTicks === 0) {
        dm.pumpStreak[coin.symbol] = Math.max(0, dm.pumpStreak[coin.symbol] - 1);
      }

      // Rug-pull bubble crash risk when overheated (>2.15x base price)
      let next;
      const overheated = prev > coin.basePriceCents * 2.15;
      const rugRoll = hashMix32(state.saveSeed, t + 77, coin.symbol.charCodeAt(0) * 29) % 100;
      if (overheated && rugRoll < 26) {
        const dropPct = 40 + (rugRoll % 18); // -40% to -57% rug pull
        next = Math.max(coin.minCents, Math.round((prev * (100 - dropPct)) / 100));
        dm.pumpBoosts[coin.symbol] = 0;
        dm.pumpStreak[coin.symbol] = 0;
        dm.lastRugTick[coin.symbol] = t;
      } else {
        const revertBps = Math.round(((coin.basePriceCents - prev) / Math.max(1, prev)) * 520);
        const deltaBps = Math.round(unit * coin.volBps) + pumpDriftBps + revertBps;
        next = Math.max(
          coin.minCents,
          Math.min(coin.maxCents, Math.round((prev * (10_000 + deltaBps)) / 10_000))
        );
      }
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

  const quote = getDarkTradeQuote(state, symbol, q, 'buy');
  const totalCostCents = quote.totalCents;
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
  return { ok: true, symbol, qty: q, priceCents: quote.execPriceCents, slippageBps: quote.slippageBps, totalCostCents, ...unlocked };
}

export function sellDarkCoin(state, symbol, qty, nowMs) {
  const coin = DARK_COIN_MAP[symbol];
  const q = Math.floor(qty);
  if (!coin) return { ok: false, error: 'invalid_coin' };
  if (!Number.isInteger(q) || q <= 0) return { ok: false, error: 'invalid_qty' };

  const existing = state.darkMarket?.holdings?.[symbol];
  if (!existing || existing.qty < q) return { ok: false, error: 'insufficient_shares' };

  const quote = getDarkTradeQuote(state, symbol, q, 'sell');
  const proceedsCents = quote.totalCents;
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
  return { ok: true, symbol, qty: q, priceCents: quote.execPriceCents, slippageBps: quote.slippageBps, proceedsCents, profitCents, ...unlocked };
}

export function pumpDarkCoin(state, symbol, nowMs) {
  const coin = DARK_COIN_MAP[symbol];
  if (!coin) return { ok: false, error: 'invalid_coin' };

  const pumpStatus = getDarkPumpStatus(state, symbol);
  if (pumpStatus.fedsFrozen) {
    return { ok: false, error: 'feds_freeze' };
  }
  if (pumpStatus.ticksLeft > 0) {
    return { ok: false, error: 'pump_cooldown', ticksLeft: pumpStatus.ticksLeft };
  }

  const costCents = pumpStatus.costCents;
  if (state.cashCents < costCents) {
    return { ok: false, error: 'insufficient_funds', neededCents: costCents - state.cashCents };
  }

  state.cashCents -= costCents;
  state.darkMarket.pumpBoosts = state.darkMarket.pumpBoosts || {};
  state.darkMarket.lastPumpTick = state.darkMarket.lastPumpTick || {};
  state.darkMarket.pumpStreak = state.darkMarket.pumpStreak || {};

  state.darkMarket.pumpBoosts[symbol] = Math.min(
    DARK_PUMP_MAX_BOOST_TICKS,
    (state.darkMarket.pumpBoosts[symbol] || 0) + 4
  );
  state.darkMarket.lastPumpTick[symbol] = state.market?.tickIndex || 0;
  state.darkMarket.pumpStreak[symbol] = (state.darkMarket.pumpStreak[symbol] || 0) + 1;

  const cur = state.darkMarket.prices[symbol] || coin.basePriceCents;
  const spiked = Math.min(coin.maxCents, Math.round(cur * 1.07));
  state.darkMarket.prices[symbol] = spiked;
  state.darkMarket.history[symbol] = state.darkMarket.history[symbol] || [cur];
  state.darkMarket.history[symbol].push(spiked);
  if (state.darkMarket.history[symbol].length > 40) state.darkMarket.history[symbol].shift();

  state.heat = Math.min(100, (state.heat || 0) + 8);

  appendLedger(state, {
    ts: nowMs,
    type: 'dark_pump',
    amountCents: -costCents,
    detail: `${symbol} BOT PUMP`,
  });

  recordNetWorthSnapshot(state, nowMs);
  const unlocked = evaluateProgression(state);
  return { ok: true, symbol, priceCents: spiked, costCents, boostTicks: state.darkMarket.pumpBoosts[symbol], ...unlocked };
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
    biome: 'vice_beach',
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
    biome: 'grassrivers',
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
    biome: 'starfish',
  },
  {
    id: 'keys_overseas',
    stakeCents: 500_000, // $5,000
    baseRewardCents: 1_450_000, // $14,500
    cashPickupUnitCents: 120_000, // $1,200
    heatGain: 6,
    minSpeed: 245,
    durationSec: 22,
    trafficSpeed: 1.32,
    biome: 'keys',
  },
  {
    id: 'gellhorn_highway',
    stakeCents: 4_000_000, // $40,000
    baseRewardCents: 11_000_000, // $110,000
    cashPickupUnitCents: 500_000, // $5,000
    heatGain: 10,
    minSpeed: 315,
    durationSec: 24,
    trafficSpeed: 1.62,
    biome: 'gellhorn',
  },
];

export const STREET_RACE_TRACK_MAP = Object.fromEntries(STREET_RACE_TRACKS.map((tr) => [tr.id, tr]));

export const VEHICLE_UPGRADE_PARTS = ['turbo', 'armor', 'nitro', 'tires'];
export const MAX_VEHICLE_UPGRADE_LEVEL = 3;
export const UNDERGLOW_COLORS = ['#ff4d8d', '#00e5c3', '#fbbf24', '#a855f7', '#38bdf8', '#34d399'];

export function getVehicleUpgradeCostCents(vehicleId, part, currentLvl = 0) {
  const item = CATALOG_MAP[vehicleId];
  if (!item || item.category !== 'vehicles' || !VEHICLE_UPGRADE_PARTS.includes(part)) return 0;
  const lvl = Math.max(0, Math.round(currentLvl));
  if (lvl >= MAX_VEHICLE_UPGRADE_LEVEL) return 0;
  return Math.max(150_000, Math.round(item.priceCents * 0.12 * (lvl + 1)));
}

export function upgradeVehiclePart(state, vehicleId, part, nowMs = Date.now()) {
  if (!state.ownedItems?.[vehicleId]) return { ok: false, error: 'not_owned' };
  const item = CATALOG_MAP[vehicleId];
  if (!item || item.category !== 'vehicles') return { ok: false, error: 'invalid_vehicle' };
  if (!VEHICLE_UPGRADE_PARTS.includes(part)) return { ok: false, error: 'invalid_part' };

  state.vehicleTuning = state.vehicleTuning || {};
  const tuning = state.vehicleTuning[vehicleId] || { turbo: 0, armor: 0, nitro: 0, tires: 0, underglow: null };
  const curLvl = tuning[part] || 0;
  if (curLvl >= MAX_VEHICLE_UPGRADE_LEVEL) return { ok: false, error: 'max_level' };

  const costCents = getVehicleUpgradeCostCents(vehicleId, part, curLvl);
  if (state.cashCents < costCents) {
    return { ok: false, error: 'insufficient_funds', neededCents: costCents - state.cashCents };
  }

  state.cashCents -= costCents;
  tuning[part] = curLvl + 1;
  state.vehicleTuning[vehicleId] = tuning;
  state.ownedItems[vehicleId].upgradeInvestedCents =
    (state.ownedItems[vehicleId].upgradeInvestedCents || 0) + costCents;

  appendLedger(state, {
    ts: nowMs,
    type: 'vehicle_tuning',
    amountCents: -costCents,
    detail: `${vehicleId} · ${part.toUpperCase()} Lv.${tuning[part]}`,
  });

  recordNetWorthSnapshot(state, nowMs);
  const unlocked = evaluateProgression(state);
  return { ok: true, vehicleId, part, level: tuning[part], costCents, tuning, ...unlocked };
}

export function setVehicleUnderglow(state, vehicleId, color, nowMs = Date.now()) {
  if (!state.ownedItems?.[vehicleId]) return { ok: false, error: 'not_owned' };
  if (color && !UNDERGLOW_COLORS.includes(color)) return { ok: false, error: 'invalid_color' };
  state.vehicleTuning = state.vehicleTuning || {};
  const tuning = state.vehicleTuning[vehicleId] || { turbo: 0, armor: 0, nitro: 0, tires: 0, underglow: null };
  const costCents = tuning.underglow ? 0 : 120_000; // $1,200 initial neon kit install, free color swaps afterwards
  if (costCents > 0 && state.cashCents < costCents) {
    return { ok: false, error: 'insufficient_funds', neededCents: costCents - state.cashCents };
  }
  if (costCents > 0) {
    state.cashCents -= costCents;
    appendLedger(state, {
      ts: nowMs,
      type: 'vehicle_tuning',
      amountCents: -costCents,
      detail: `${vehicleId} · NEON`,
    });
  }
  tuning.underglow = color || null;
  state.vehicleTuning[vehicleId] = tuning;
  return { ok: true, underglow: tuning.underglow, costCents };
}

export function getVehicleRaceProfile(item = null, tuning = null) {
  if (!item || item.category !== 'vehicles') {
    return {
      isRental: true,
      id: null,
      speed: 165,
      power: 120,
      payoutMult: 1.0,
      maxShield: 2,
      handling: 1.0,
      nitroMult: 1.0,
      turboLvl: 0,
      underglow: null,
      colors: ['#38bdf8', '#0ea5e9'],
    };
  }
  const t = tuning || {};
  const turboLvl = Math.max(0, Math.min(3, t.turbo || 0));
  const armorLvl = Math.max(0, Math.min(3, t.armor || 0));
  const nitroLvl = Math.max(0, Math.min(3, t.nitro || 0));
  const tiresLvl = Math.max(0, Math.min(3, t.tires || 0));

  const speed = Math.max(120, Number(item.specs?.speed || 200)) + turboLvl * 18;
  const power = Math.max(100, Number(item.specs?.power || 240)) + turboLvl * 65;
  const rawMult = 1 + Math.max(0, speed - 155) / 215 + nitroLvl * 0.08;
  const payoutMult = Number(Math.min(3.85, rawMult).toFixed(2));
  const baseShield = item.rarity === 'legendary' || item.id === 'veh-aegis-monolith' ? 3 : 2;
  const maxShield = Math.min(4, baseShield + (armorLvl >= 2 ? 1 : 0));
  const handling = Number(Math.min(2.15, 1.0 + (speed / 440) * 0.55 + tiresLvl * 0.14).toFixed(2));
  const nitroMult = Number((1 + nitroLvl * 0.18).toFixed(2));
  return {
    isRental: false,
    id: item.id,
    speed,
    power,
    payoutMult,
    maxShield,
    handling,
    nitroMult,
    turboLvl,
    underglow: t.underglow || null,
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

  const profile = getVehicleRaceProfile(item, vehicleId ? state.vehicleTuning?.[vehicleId] : null);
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
  const profile = getVehicleRaceProfile(item, vehicleId ? state.vehicleTuning?.[vehicleId] : null);
  const perks = getContactPerks(state);
  const raceBonusMult = 1 + (perks.racePayoutBonusPct || 0) / 100;

  const safePicked = Math.max(0, Math.round(Number(cashPickedCents) || 0));
  const safeNearMiss = Math.max(0, Math.round(Number(nearMisses) || 0));

  let payoutCents = 0;
  if (won) {
    const nearMissBonus = Math.round(safeNearMiss * (track.cashPickupUnitCents * 0.6));
    payoutCents = Math.round((track.baseRewardCents + safePicked + nearMissBonus) * profile.payoutMult * raceBonusMult);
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

export function resolvePoliceEscape(
  state,
  { vehicleId = null, won = false, cashPickedCents = 0, nearMisses = 0 },
  nowMs = Date.now()
) {
  const item = vehicleId && state.ownedItems?.[vehicleId] ? CATALOG_MAP[vehicleId] : null;
  const profile = getVehicleRaceProfile(item, vehicleId ? state.vehicleTuning?.[vehicleId] : null);
  const safePicked = Math.max(0, Math.round(Number(cashPickedCents) || 0));
  const safeNearMiss = Math.max(0, Math.round(Number(nearMisses) || 0));

  const heatCleared = won ? 45 + Math.min(15, safeNearMiss * 3) : 12;
  const prevHeat = state.heat || 0;
  state.heat = Math.max(0, prevHeat - heatCleared);
  const actualCleared = prevHeat - state.heat;

  const payoutCents = won
    ? Math.round((safePicked + 150_000 + safeNearMiss * 45_000) * profile.payoutMult)
    : Math.round(safePicked * 0.5);

  if (payoutCents > 0) {
    state.cashCents += payoutCents;
    appendLedger(state, {
      ts: nowMs,
      type: 'vcpd_escape',
      amountCents: payoutCents,
      detail: won ? 'EVADED VCPD' : 'PARTIAL ESCAPE',
    });
  }

  if (won) {
    state.stats = state.stats || {};
    state.stats.escapesWon = (state.stats.escapesWon || 0) + 1;
    pushBleeterPost(state, {
      handle: '@VCPD_Scanner',
      name: 'VCPD Dispatch',
      color: '#38bdf8',
      hr: 'Sva vozila izgubila vizualni kontakt s osumnjičenikom na autocesti I-97.',
      en: 'All pursuit units lost visual on suspect vehicle northbound on I-97.',
      ts: nowMs,
    });
  }

  recordNetWorthSnapshot(state, nowMs);
  const unlocked = evaluateProgression(state);
  return {
    ok: true,
    won: Boolean(won),
    heatCleared: actualCleared,
    heat: state.heat,
    payoutCents,
    ...unlocked,
  };
}

// =========================================================
// PHASE 2 & 4: TURF TRIBUTE, RIVAL TURF RAIDS, CONTRACTS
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
  const perks = getContactPerks(state);
  const basePayout = 150_000 * dist.influence + 50_000 * (rankIdx + 1);
  const payoutCents = dist.controlled
    ? Math.round(basePayout * (1 + (perks.tributeBonusPct || 0) / 100))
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

export function syncTurfRaid(state, nowMs = Date.now()) {
  const curTick = state.market?.tickIndex || 0;
  const controlled = getDistrictStatus(state).districts.filter((d) => d.controlled);

  if (state.turfRaid) {
    if (curTick >= state.turfRaid.expiresTick) {
      // Unresolved expired raid loses tribute for 1 cycle
      const dId = state.turfRaid.districtId;
      state.turfCooldowns = state.turfCooldowns || {};
      state.turfCooldowns[dId] = curTick;
      state.turfRaid = null;
    }
    return state.turfRaid;
  }

  if (controlled.length === 0) return null;
  const lastCheck = state.lastTurfRaidCheckTick ?? curTick;
  if (curTick - lastCheck < 28) return null;

  state.lastTurfRaidCheckTick = curTick;
  const roll = hashMix32(state.saveSeed || 1337, curTick, 404) % 100;
  if (roll < 35) {
    const target = controlled[roll % controlled.length];
    state.turfRaid = {
      id: `raid-${curTick}`,
      districtId: target.id,
      startedTick: curTick,
      expiresTick: curTick + 14,
      defendCostCents: 180_000 * target.influence,
      rewardCents: 420_000 * target.influence,
    };
    pushBleeterPost(state, {
      handle: '@LeonidaStreetWatch',
      name: 'Turf Alert',
      color: '#fb923c',
      hr: `Rivalski kartel pokušava preuzeti kontrolu u zoni ${target.id.replace('_', ' ')}!`,
      en: `Rival crew spotted testing turf borders in ${target.id.replace('_', ' ')}!`,
      ts: nowMs,
    });
  }
  return state.turfRaid;
}

export function resolveTurfRaid(state, { won = true, payEnforcers = false }, nowMs = Date.now()) {
  const raid = state.turfRaid;
  if (!raid) return { ok: false, error: 'no_active_raid' };

  if (payEnforcers) {
    if (state.cashCents < raid.defendCostCents) {
      return { ok: false, error: 'insufficient_funds', neededCents: raid.defendCostCents - state.cashCents };
    }
    state.cashCents -= raid.defendCostCents;
    state.turfRaid = null;
    appendLedger(state, {
      ts: nowMs,
      type: 'turf_defense',
      amountCents: -raid.defendCostCents,
      detail: raid.districtId,
    });
    return { ok: true, defended: true, costCents: raid.defendCostCents, rewardCents: 0 };
  }

  state.turfRaid = null;
  if (won) {
    state.cashCents += raid.rewardCents;
    appendLedger(state, {
      ts: nowMs,
      type: 'turf_defense',
      amountCents: raid.rewardCents,
      detail: `${raid.districtId} · DEFENDED`,
    });
    recordNetWorthSnapshot(state, nowMs);
    const unlocked = evaluateProgression(state);
    return { ok: true, defended: true, rewardCents: raid.rewardCents, ...unlocked };
  }

  const curTick = state.market?.tickIndex || 0;
  state.turfCooldowns = state.turfCooldowns || {};
  state.turfCooldowns[raid.districtId] = curTick;
  return { ok: true, defended: false, rewardCents: 0 };
}

export const SYNDICATE_CONTRACTS = [
  { id: 'con_heists_3', metric: 'heistsWon', target: 3, rewardCents: 2_500_000 },
  { id: 'con_races_5', metric: 'racesWon', target: 5, rewardCents: 1_800_000 },
  { id: 'con_turf_3', metric: 'controlledTurfs', target: 3, rewardCents: 8_500_000 },
  { id: 'con_escapes_2', metric: 'escapesWon', target: 2, rewardCents: 3_200_000 },
  { id: 'con_story_all', metric: 'storyChapters', target: 4, rewardCents: 12_000_000 },
  { id: 'con_turf_7', metric: 'controlledTurfs', target: 7, rewardCents: 50_000_000 },
];

export function getSyndicateContracts(state) {
  const claimed = state.contracts?.claimedIds || {};
  const controlledTurfs = getDistrictStatus(state).controlledCount;
  const storyChapters = state.burner?.story?.chapterIdx || 0;

  return SYNDICATE_CONTRACTS.map((c) => {
    let progress = 0;
    if (c.metric === 'controlledTurfs') progress = controlledTurfs;
    else if (c.metric === 'storyChapters') progress = storyChapters;
    else progress = state.stats?.[c.metric] || 0;

    return {
      ...c,
      progress: Math.min(c.target, progress),
      completed: progress >= c.target,
      claimed: Boolean(claimed[c.id]),
    };
  });
}

export function claimContractReward(state, contractId, nowMs = Date.now()) {
  const list = getSyndicateContracts(state);
  const c = list.find((x) => x.id === contractId);
  if (!c) return { ok: false, error: 'not_found' };
  if (!c.completed) return { ok: false, error: 'not_completed' };
  if (c.claimed) return { ok: false, error: 'already_claimed' };

  state.contracts = state.contracts || { claimedIds: {} };
  state.contracts.claimedIds[contractId] = nowMs;
  state.cashCents += c.rewardCents;

  appendLedger(state, {
    ts: nowMs,
    type: 'contract_reward',
    amountCents: c.rewardCents,
    detail: contractId,
  });

  recordNetWorthSnapshot(state, nowMs);
  const unlocked = evaluateProgression(state);
  return { ok: true, contractId, rewardCents: c.rewardCents, ...unlocked };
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
  const perks = getContactPerks(state);
  const costCents = wireLvl >= 2 || perks.weazelExactIntel ? 0 : WEAZEL_FACTCHECK_COST_CENTS;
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
    const perks = getContactPerks(state);
    const dropMult = 1 + (perks.darkDropBonusPct || 0) / 100;
    payoutCents = Math.round(drop.rewardCents * dropMult);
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

// =========================================================
// 3D HEIST: CREW HIRING, LAUNCH FEE & LEDGER SETTLEMENT
// =========================================================

function ensureHeist3dState(state) {
  if (!state.heist3d || typeof state.heist3d !== 'object') {
    state.heist3d = {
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
    };
  }
  state.heist3d.hiredCrew = state.heist3d.hiredCrew || {};
  state.heist3d.completedContracts = state.heist3d.completedContracts || {};
  state.heist3d.contractCooldowns = state.heist3d.contractCooldowns || {};
  state.heist3d.repeatCounts = state.heist3d.repeatCounts || {};
  state.heist3d.unlockedRewards = state.heist3d.unlockedRewards || {};
  return state.heist3d;
}

export function hireHeistSpecialist(state, specialistId, nowMs = Date.now()) {
  const spec = HEIST_SPECIALIST_MAP[specialistId];
  if (!spec) return { ok: false, error: 'invalid_specialist' };

  const h3 = ensureHeist3dState(state);
  if (h3.hiredCrew[specialistId]) {
    return { ok: false, error: 'already_hired' };
  }
  if (state.cashCents < spec.hireCostCents) {
    return { ok: false, error: 'insufficient_funds', neededCents: spec.hireCostCents - state.cashCents };
  }

  state.cashCents -= spec.hireCostCents;
  h3.hiredCrew[specialistId] = nowMs;

  appendLedger(state, {
    ts: nowMs,
    type: 'heist3d_crew_hire',
    amountCents: -spec.hireCostCents,
    detail: spec.fullName,
  });

  recordNetWorthSnapshot(state, nowMs);
  const unlocked = evaluateProgression(state);
  return { ok: true, specialist: spec, ...unlocked };
}

export function start3dHeistRun(state, { contract, difficulty = 'standard' }, nowMs = Date.now()) {
  if (!contract || !contract.id) return { ok: false, error: 'invalid_contract' };
  const h3 = ensureHeist3dState(state);

  const nw = getNetWorthCents(state);
  if (nw < (contract.minNetWorthCents || 0)) {
    return { ok: false, error: 'net_worth_too_low', requiredCents: contract.minNetWorthCents };
  }
  if ((state.heat || 0) >= 90) {
    return { ok: false, error: 'heat_too_high' };
  }

  const remainingMs = getContractCooldownRemainingMs(h3, contract.id, nowMs);
  if (remainingMs > 0) {
    return { ok: false, error: 'cooldown', remainingMs };
  }

  const gearCostCents = calculateHeistEntryCostCents(contract, difficulty);
  if (state.cashCents < gearCostCents) {
    return { ok: false, error: 'insufficient_funds', neededCents: gearCostCents - state.cashCents };
  }

  state.cashCents -= gearCostCents;
  h3.contractCooldowns[contract.id] = nowMs;

  appendLedger(state, {
    ts: nowMs,
    type: 'heist3d_gear',
    amountCents: -gearCostCents,
    detail: contract.baseContractId || contract.id,
  });

  recordNetWorthSnapshot(state, nowMs);
  return { ok: true, gearCostCents };
}

export function settle3dHeistRun(
  state,
  { run, contract, gearCostCents = 0, won = false, aborted = false },
  nowMs = Date.now()
) {
  if (!run || !contract) return { ok: false, error: 'invalid_settlement' };
  const h3 = ensureHeist3dState(state);
  const baseId = contract.baseContractId || contract.id;
  const repeatCount = getContractRepeatCountToday(h3, baseId, nowMs);
  const nw = getNetWorthCents(state);
  const isVictory = Boolean(won && !aborted);

  const payout = calculateHeistPayout({
    contract,
    run,
    netWorthCents: nw,
    repeatCount,
    prestigeCount: state.prestigeCount || 0,
    gearCostCents,
    won: isVictory,
  });

  let bazaarUnlockedId = null;

  if (aborted) {
    payout.fineCents = 0;
    payout.heatGain = 0;
  } else if (isVictory) {
    state.cashCents += payout.bankCreditCents;
    appendLedger(state, {
      ts: nowMs,
      type: 'heist3d_take',
      amountCents: payout.bankCreditCents,
      detail: `${baseId} (${payout.tierRank})`,
    });

    h3.completedContracts[baseId] = (h3.completedContracts[baseId] || 0) + 1;
    const day = getCalendarDayNumber(nowMs);
    const prevRep = h3.repeatCounts[baseId];
    h3.repeatCounts[baseId] = {
      day,
      count: prevRep && prevRep.day === day ? prevRep.count + 1 : 1,
    };
    h3.heists3dCompleted = (h3.heists3dCompleted || 0) + 1;
    state.stats.heistsWon = (state.stats.heistsWon || 0) + 1;
    if (contract.isDaily) h3.dailyCleared = (h3.dailyCleared || 0) + 1;
    if (payout.ghostRun) h3.ghostRuns = (h3.ghostRuns || 0) + 1;
    if (contract.hasApcBoss || run.difficulty === 'elite') {
      h3.apcDefeated = (h3.apcDefeated || 0) + 1;
    }
    if (contract.bazaarUnlockId && !h3.unlockedRewards[contract.bazaarUnlockId]) {
      h3.unlockedRewards[contract.bazaarUnlockId] = nowMs;
      bazaarUnlockedId = contract.bazaarUnlockId;
    }
  } else {
    const fineDeducted = Math.min(state.cashCents, payout.fineCents);
    payout.fineCents = fineDeducted;
    payout.netPayoutCents = -Math.max(0, Math.round(gearCostCents)) - fineDeducted;
    if (fineDeducted > 0) {
      state.cashCents -= fineDeducted;
      appendLedger(state, {
        ts: nowMs,
        type: 'heist3d_fine',
        amountCents: -fineDeducted,
        detail: baseId,
      });
    }
  }

  const shoot = run.stageMetrics?.shootout || {};
  h3.bestScore = Math.max(h3.bestScore || 0, payout.score || 0);
  h3.longestCombo = Math.max(h3.longestCombo || 0, shoot.maxCombo || 0);
  h3.totalRagdolls = (h3.totalRagdolls || 0) + Math.max(0, shoot.ragdollsSpawned || 0);
  if (!aborted) {
    state.heat = Math.max(0, Math.min(100, (state.heat || 0) + payout.heatGain));
  }
  run.settled = true;

  recordNetWorthSnapshot(state, nowMs);
  const unlocked = evaluateProgression(state);
  return {
    ok: true,
    won: isVictory,
    aborted: Boolean(aborted),
    payout,
    bazaarUnlockedId,
    ...unlocked,
  };
}







