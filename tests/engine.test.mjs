import test from 'node:test';
import assert from 'node:assert/strict';

import { COMPANIES } from '../js/data/companies.js';
import { CATALOG_ITEMS, CATALOG_MAP } from '../js/data/catalog.js';
import { EVENT_TEMPLATES } from '../js/data/events.js';
import { calcFeeCents, calcResaleCents, STARTING_CASH_CENTS } from '../js/engine/money.js';
import {
  TICK_MS,
  MAX_CATCHUP_TICKS,
  createMarketState,
  stepMarketTick,
  advanceMarketTicks,
  syncMarketToWallClock,
} from '../js/engine/market.js';
import {
  buyStock,
  sellStock,
  buyCatalogItem,
  sellCatalogItem,
  getPropertyAccrual,
  claimPropertyIncome,
  claimAllProperties,
  getBrokerFeeBps,
  getSetBonuses,
  getNetWorthCents,
  triggerPrestige,
  createLimitOrder,
  cancelLimitOrder,
  processLimitOrders,
  getHustleMissions,
  claimHustleReward,
  DAY_MS,
} from '../js/engine/economy.js';
import {
  createInitialState,
  migrateSaveState,
  parseAndValidateSaveJson,
} from '../js/engine/state.js';

test('same seed and tick range always produce identical prices and news', () => {
  const m1 = createMarketState(987654321, 1_700_000_000_000);
  const m2 = createMarketState(987654321, 1_700_000_000_000);

  advanceMarketTicks(m1, 200, 0);
  advanceMarketTicks(m2, 200, 0);

  assert.deepEqual(m1.prices, m2.prices);
  assert.deepEqual(m1.history1H, m2.history1H);
  assert.deepEqual(m1.news.map((n) => n.id), m2.news.map((n) => n.id));
});

test('offline catch-up result equals tick-by-tick simulation', () => {
  const startMs = 1_700_000_000_000;
  const ticks = 480; // 2 hours
  const mTickByTick = createMarketState(424242, startMs);
  for (let i = 0; i < ticks; i++) {
    stepMarketTick(mTickByTick, 1);
  }

  const mCatchup = createMarketState(424242, startMs);
  const res = syncMarketToWallClock(mCatchup, startMs + ticks * TICK_MS, 1);

  assert.equal(res.ticksSimulated, ticks);
  assert.equal(mCatchup.tickIndex, mTickByTick.tickIndex);
  assert.deepEqual(mCatchup.prices, mTickByTick.prices);
  assert.deepEqual(mCatchup.history1D, mTickByTick.history1D);
  assert.deepEqual(mCatchup.news.map((n) => n.id), mTickByTick.news.map((n) => n.id));
});

test('negative clock delta is clamped to zero and catch-up caps at 14 days', () => {
  const startMs = 1_700_000_000_000;
  const m = createMarketState(55555, startMs);
  const beforePrices = { ...m.prices };

  // Clock goes backwards 5 hours
  const backRes = syncMarketToWallClock(m, startMs - 5 * 3600 * 1000, 0);
  assert.equal(backRes.ticksSimulated, 0);
  assert.equal(m.tickIndex, 0);
  assert.equal(m.lastTickMs, startMs);
  assert.deepEqual(m.prices, beforePrices);

  // Clock jumps forward 30 days -> capped at MAX_CATCHUP_TICKS (14 days)
  const farRes = syncMarketToWallClock(m, startMs + 30 * DAY_MS, 0);
  assert.equal(farRes.ticksSimulated, MAX_CATCHUP_TICKS);
  assert.equal(m.tickIndex, MAX_CATCHUP_TICKS);
});

test('buy and sell math, fee rounding in integer cents, and rejections', () => {
  const now = 1_700_000_000_000;
  const state = createInitialState(123456, now);
  state.market.prices.VPD = 5000; // $50.00 exact

  // Fee math: 0.50% (50 bps) on $1,000.00 (100,000 cents) = 500 cents ($5.00)
  assert.equal(calcFeeCents(100_000, 50), 500);
  // Rounding check: 50 bps on 333 cents = 1.665 -> 2 cents
  assert.equal(calcFeeCents(333, 50), 2);

  // Reject insufficient funds
  const tooExpensive = buyStock(state, 'VPD', 1000, now);
  assert.equal(tooExpensive.ok, false);
  assert.equal(tooExpensive.error, 'insufficient_funds');

  // Buy 20 shares @ $50.00 = $1,000.00 + $5.00 fee = $1,005.00
  const buyRes = buyStock(state, 'VPD', 20, now);
  assert.equal(buyRes.ok, true);
  assert.equal(buyRes.feeCents, 500);
  assert.equal(buyRes.totalCostCents, 100_500);
  assert.equal(state.cashCents, STARTING_CASH_CENTS - 100_500);
  assert.equal(state.holdings.VPD.shares, 20);

  // Reject selling more shares than owned
  const overSell = sellStock(state, 'VPD', 25, now);
  assert.equal(overSell.ok, false);
  assert.equal(overSell.error, 'insufficient_shares');

  // Price rises to $60.00, sell 10 shares -> gross $600.00, fee $3.00, net $597.00
  state.market.prices.VPD = 6000;
  const sellRes = sellStock(state, 'VPD', 10, now + 1000);
  assert.equal(sellRes.ok, true);
  assert.equal(sellRes.feeCents, 300);
  assert.equal(sellRes.proceedsCents, 59_700);
  assert.equal(state.holdings.VPD.shares, 10);
  assert.equal(Number.isInteger(state.cashCents), true);
  assert.equal(Number.isInteger(sellRes.realizedProfitCents), true);
});

test('broker licenses reduce fees in integer bps down to zero', () => {
  const now = 1_700_000_000_000;
  const state = createInitialState(777, now);
  state.cashCents = 100_000_000; // $1M

  assert.equal(getBrokerFeeBps(state), 50);
  assert.equal(buyCatalogItem(state, 'broker-silver', now).ok, true);
  assert.equal(getBrokerFeeBps(state), 25);
  assert.equal(buyCatalogItem(state, 'broker-gold', now).ok, true);
  assert.equal(getBrokerFeeBps(state), 10);
  assert.equal(buyCatalogItem(state, 'broker-platinum', now).ok, true);
  assert.equal(getBrokerFeeBps(state), 0);
});

test('property income accrual, 24h cap, upkeep, claim, and negative clock clamp', () => {
  const t0 = 1_700_000_000_000;
  const state = createInitialState(888, t0);
  state.cashCents = 50_000_000; // $500k

  const propId = 'prop-bayview-studio'; // $60,000 -> gross $300/day, upkeep $60/day
  const prop = CATALOG_MAP[propId];
  assert.equal(buyCatalogItem(state, propId, t0).ok, true);

  // Negative clock delta -> 0 accrued
  const negAcc = getPropertyAccrual(state, propId, t0 - 60_000);
  assert.equal(negAcc.netCents, 0);

  // After 12 hours -> 50% of daily gross & upkeep
  const halfDay = getPropertyAccrual(state, propId, t0 + DAY_MS / 2);
  assert.equal(halfDay.grossCents, prop.dailyGrossCents / 2);
  assert.equal(halfDay.upkeepCents, prop.dailyUpkeepCents / 2);
  assert.equal(halfDay.netCents, (prop.dailyGrossCents - prop.dailyUpkeepCents) / 2);
  assert.equal(halfDay.capReached, false);

  // After 72 hours -> capped at 24h!
  const capped = getPropertyAccrual(state, propId, t0 + 3 * DAY_MS);
  assert.equal(capped.grossCents, prop.dailyGrossCents);
  assert.equal(capped.upkeepCents, prop.dailyUpkeepCents);
  assert.equal(capped.capReached, true);

  const cashBefore = state.cashCents;
  const claim = claimPropertyIncome(state, propId, t0 + 3 * DAY_MS);
  assert.equal(claim.ok, true);
  assert.equal(state.cashCents, cashBefore + (prop.dailyGrossCents - prop.dailyUpkeepCents));

  // Immediate re-claim yields nothing
  const again = claimAllProperties(state, t0 + 3 * DAY_MS);
  assert.equal(again.ok, false);
});

test('sell-back value is exactly 60% for physical items', () => {
  const now = 1_700_000_000_000;
  const state = createInitialState(999, now);
  state.cashCents = 20_000_000;

  const item = CATALOG_MAP['veh-solaris-coupe']; // $22,000
  assert.equal(calcResaleCents(item.priceCents), Math.round(item.priceCents * 0.6));

  assert.equal(buyCatalogItem(state, item.id, now).ok, true);
  const cashAfterBuy = state.cashCents;
  const sell = sellCatalogItem(state, item.id, now + 1000);
  assert.equal(sell.ok, true);
  assert.equal(sell.resaleCents, Math.round(item.priceCents * 0.6));
  assert.equal(state.cashCents, cashAfterBuy + sell.resaleCents);
});

test('save migration and import validation reject malformed or invalid JSON', () => {
  const original = createInitialState(12345, 1_700_000_000_000);
  const json = JSON.stringify(original);
  const valid = parseAndValidateSaveJson(json);
  assert.equal(valid.ok, true);
  assert.equal(valid.state.saveSeed, 12345);

  assert.equal(parseAndValidateSaveJson('').ok, false);
  assert.equal(parseAndValidateSaveJson('{not json').ok, false);
  assert.equal(parseAndValidateSaveJson('[]').ok, false);
  assert.equal(parseAndValidateSaveJson(JSON.stringify({ saveSeed: -1 })).ok, false);
  assert.equal(
    parseAndValidateSaveJson(JSON.stringify({ ...original, cashCents: -500 })).ok,
    false
  );
  assert.equal(
    parseAndValidateSaveJson(JSON.stringify({ ...original, market: null })).ok,
    false
  );

  // Migration preserves valid save and sanitizes missing optional fields
  const migrated = migrateSaveState({ ...original, alias: '   ' });
  assert.equal(migrated.alias, 'Jason Duval');
});

test('prestige Fresh Start unlocks at $100M and grants permanent bonuses', () => {
  const now = 1_700_000_000_000;
  const state = createInitialState(321, now);
  assert.equal(triggerPrestige(state, now).ok, false);

  state.cashCents = 10_000_000_000; // $100M
  assert.equal(getNetWorthCents(state) >= 10_000_000_000, true);
  const res = triggerPrestige(state, now);
  assert.equal(res.ok, true);
  assert.equal(state.prestigeCount, 1);
  assert.equal(state.cashCents, STARTING_CASH_CENTS);
  assert.equal(getBrokerFeeBps(state), 45); // 0.50% - 0.05% = 0.45%
});

test('content invariants: 12 companies, >=30 news templates, >=45 catalog items, meaningful sinks', () => {
  assert.equal(COMPANIES.length, 12);
  assert.ok(EVENT_TEMPLATES.length >= 30);
  assert.ok(CATALOG_ITEMS.length >= 45);
  assert.ok(CATALOG_ITEMS.filter((i) => i.category === 'vehicles').length >= 12);
  assert.ok(CATALOG_ITEMS.filter((i) => i.category === 'properties').length >= 10);
  assert.ok(CATALOG_ITEMS.filter((i) => i.category === 'legacy').length >= 3);

  // $1M can buy at least 10 distinct items
  const affordableAt1M = CATALOG_ITEMS.filter((i) => i.priceCents <= 100_000_000);
  assert.ok(affordableAt1M.length >= 10);

  // $500M still has meaningful items left
  const above200M = CATALOG_ITEMS.filter((i) => i.priceCents >= 20_000_000_000);
  assert.ok(above200M.length >= 3);
});

import { RANKS, ACHIEVEMENTS } from '../js/data/ranks.js';
import { SECTORS } from '../js/data/companies.js';
import { I18N } from '../js/data/i18n.js';

test('i18n completeness: all items, ranks, achievements, sectors in HR and EN', () => {
  for (const lang of ['hr', 'en']) {
    const d = I18N[lang];
    for (const item of CATALOG_ITEMS) {
      assert.ok(d.items[item.id]?.name, `Missing ${lang} name for ${item.id}`);
      assert.ok(d.items[item.id]?.desc, `Missing ${lang} desc for ${item.id}`);
    }
    for (const rank of RANKS) {
      assert.ok(d.ranks[rank.id], `Missing ${lang} rank ${rank.id}`);
    }
    for (const ach of ACHIEVEMENTS) {
      assert.ok(d.achievements[ach.id]?.name, `Missing ${lang} ach name ${ach.id}`);
      assert.ok(d.achievements[ach.id]?.desc, `Missing ${lang} ach desc ${ach.id}`);
    }
    for (const sec of SECTORS) {
      assert.ok(d.common.sectors[sec], `Missing ${lang} sector ${sec}`);
    }
    for (const key of ['ariaLabel', 'home', 'stocks', 'news']) {
      assert.ok(d.nav?.[key], `Missing ${lang} nav.${key}`);
    }
  }
});

import { BOTTOM_NAV_TABS } from '../js/components/bottomNav.js';
import { renderCatalogArtwork } from '../js/artwork.js';
import { renderCharacterAvatar } from '../js/avatar.js';

test('bottom navigation bar defines Home, Stocks, and News tabs', () => {
  assert.deepEqual(BOTTOM_NAV_TABS, ['home', 'stocks', 'news']);
});

test('every catalog item has its own unique bespoke SVG artwork', () => {
  const renderedSet = new Set();
  for (const item of CATALOG_ITEMS) {
    const svg = renderCatalogArtwork(item, 64);
    assert.ok(svg.startsWith('<svg') && svg.includes('</svg>'), `Invalid SVG for ${item.id}`);
    // Strip the unique item-scoped gradient ID prefix before uniqueness comparison
    const normalized = svg.replace(/bg-[a-z0-9]+|glow-[a-z0-9]+|rim-[a-z0-9]+/gi, 'ID');
    assert.equal(renderedSet.has(normalized), false, `Duplicate visual artwork detected for ${item.id}`);
    renderedSet.add(normalized);
  }
  assert.equal(renderedSet.size, CATALOG_ITEMS.length);
});

test('layered character avatar renders valid SVG and changes with equipped gear', () => {
  const baseState = createInitialState(101, 1_700_000_000_000);
  const rank0 = RANKS[0];
  const rankTop = RANKS[RANKS.length - 1];

  const defaultSvg = renderCharacterAvatar(baseState, rank0, 84);
  assert.ok(defaultSvg.startsWith('<svg') && defaultSvg.includes('</svg>'));

  baseState.equipped.outfit = 'outfit-silk-tuxedo';
  baseState.equipped.jewelry = 'jewelry-platinum-collar';
  baseState.equipped.watch = 'watch-diamond-perpetual';
  const luxurySvg = renderCharacterAvatar(baseState, rankTop, 84);
  assert.ok(luxurySvg.startsWith('<svg') && luxurySvg.includes('</svg>'));
  assert.notEqual(defaultSvg, luxurySvg);
});

test('collection set bonuses apply integer bps fee discount and property boosts', () => {
  const now = 1_700_000_000_000;
  const state = createInitialState(202, now);
  state.cashCents = 100_000_000;

  assert.equal(getSetBonuses(state).dripActive, false);
  assert.equal(getBrokerFeeBps(state), 50);

  state.equipped.outfit = 'outfit-linen-suit';
  state.equipped.watch = 'watch-steel-diver';
  state.equipped.jewelry = 'jewelry-cuban-link';

  const b = getSetBonuses(state);
  assert.equal(b.dripActive, true);
  assert.equal(b.feeReductionBps, 5);
  assert.equal(b.incomeBonusPct, 5);
  assert.equal(getBrokerFeeBps(state), 45);
});

test('limit orders trigger buy and take-profit sell deterministically in integer cents', () => {
  const now = 1_700_000_000_000;
  const state = createInitialState(303, now);
  state.market.prices.VPD = 5000;

  const ordRes = createLimitOrder(
    state,
    { ticker: 'VPD', side: 'buy', shares: 10, targetPriceCents: 4500, condition: 'lte' },
    now
  );
  assert.equal(ordRes.ok, true);
  assert.equal(state.limitOrders.length, 1);

  // Price not low enough yet -> remains pending
  let run = processLimitOrders(state, now + 1000);
  assert.equal(run.executed.length, 0);
  assert.equal(state.limitOrders.length, 1);

  // Price drops to 4400 -> fills Buy Limit
  state.market.prices.VPD = 4400;
  run = processLimitOrders(state, now + 2000);
  assert.equal(run.executed.length, 1);
  assert.equal(state.holdings.VPD.shares, 10);
  assert.equal(state.limitOrders.length, 0);

  // Place take-profit and cancel test
  const tp = createLimitOrder(
    state,
    { ticker: 'VPD', side: 'sell', shares: 10, targetPriceCents: 6000, condition: 'gte' },
    now + 3000
  );
  assert.equal(tp.ok, true);
  state.market.prices.VPD = 6100;
  run = processLimitOrders(state, now + 4000);
  assert.equal(run.executed.length, 1);
  assert.equal(state.holdings.VPD, undefined);

  // Place & cancel order
  const tmp = createLimitOrder(
    state,
    { ticker: 'JOH', side: 'buy', shares: 2, targetPriceCents: 1000, condition: 'lte' },
    now + 5000
  );
  assert.equal(cancelLimitOrder(state, tmp.order.id).ok, true);
  assert.equal(state.limitOrders.length, 0);
});

test('daily hustle missions track trades and grant integer reward once per cycle', () => {
  const now = 1_700_000_000_000;
  const state = createInitialState(404, now);
  state.market.prices.VPD = 1000;
  state.market.prices.JOH = 1000;
  state.market.prices.BTP = 1000;

  let missions = getHustleMissions(state);
  assert.equal(missions.length, 3);
  assert.equal(missions[0].completed, false);

  // Complete 3 trades across 3 tickers -> satisfies both trades_cycle and diversify!
  buyStock(state, 'VPD', 1, now);
  buyStock(state, 'JOH', 1, now + 100);
  buyStock(state, 'BTP', 1, now + 200);

  missions = getHustleMissions(state);
  const tradeMission = missions.find((m) => m.key === 'trades_cycle');
  const divMission = missions.find((m) => m.key === 'diversify');
  assert.equal(tradeMission.completed, true);
  assert.equal(divMission.completed, true);

  const cashBefore = state.cashCents;
  const claim = claimHustleReward(state, tradeMission.id, now + 300);
  assert.equal(claim.ok, true);
  assert.equal(state.cashCents, cashBefore + tradeMission.rewardCents);

  // Double-claim rejected
  assert.equal(claimHustleReward(state, tradeMission.id, now + 400).ok, false);
});

