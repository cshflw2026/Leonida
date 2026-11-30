import test from 'node:test';
import assert from 'node:assert/strict';

import { COMPANIES } from '../js/data/companies.js';
import { CATALOG_ITEMS, CATALOG_MAP } from '../js/data/catalog.js';
import { DISTRICTS } from '../js/data/districts.js';
import { STORY_CHAPTERS } from '../js/data/burner.js';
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
  VICE_OPS,
  BOARD_SEAT_THRESHOLD_CENTS,
  getPropertyUpgradeCostCents,
  upgradeProperty,
  getOpSuccessChancePct,
  startViceOp,
  claimViceOp,
  processDividends,
  openShortPosition,
  closeShortPosition,
  getShortEquityCents,
  getDistrictStatus,
  syncBurnerMessages,
  pingBurnerContact,
  resolveBurnerChoice,
  getWantedStars,
  getBribeCostCents,
  bribeAuthorities,
  getLaunderFeePct,
  launderDirtyCash,
  decayHeatTick,
  HEISTS,
  getHeistOdds,
  executeHeist,
  DARK_COINS,
  DARK_PUMP_COOLDOWN_TICKS,
  getDarkPumpStatus,
  getDarkTradeQuote,
  syncDarkMarketTick,
  getDarkPortfolioValueCents,
  buyDarkCoin,
  sellDarkCoin,
  pumpDarkCoin,
  getContactPerks,
  getActiveStoryChapter,
  resolveStoryChoice,
  syncBleeterFeed,
  getMaxWatchlistSlots,
  ONBOARDING_PATHS,
  completeOnboarding,
  STREET_RACE_TRACKS,
  VEHICLE_UPGRADE_PARTS,
  UNDERGLOW_COLORS,
  upgradeVehiclePart,
  setVehicleUnderglow,
  getVehicleRaceProfile,
  startStreetRunStake,
  resolveStreetRun,
  resolvePoliceEscape,
  TURF_TRIBUTE_COOLDOWN_TICKS,
  getDistrictTributeStatus,
  collectDistrictTribute,
  syncTurfRaid,
  resolveTurfRaid,
  SYNDICATE_CONTRACTS,
  getSyndicateContracts,
  claimContractReward,
  WEAZEL_FACTCHECK_COST_CENTS,
  verifyWeazelRumor,
  DARK_DROP_CYCLE_TICKS,
  DARK_DROPS,
  getDarkDropsStatus,
  executeDarkDrop,
  getStockOrderTape,
  ACHIEVEMENT_BOUNTIES_CENTS,
  getAchievementBountyStatus,
  claimAllAchievementBounties,
  SYNDICATE_CHECKIN_TICKS,
  getSyndicateCheckInStatus,
  claimSyndicateCheckIn,
  getEmpireCashflowSummary,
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

test('property renovations scale daily accrual, resale value, and enforce max Lv.5', () => {
  const t0 = 1_700_000_000_000;
  const state = createInitialState(505, t0);
  state.cashCents = 500_000_000; // $5M

  const propId = 'prop-bayview-studio'; // $60,000
  assert.equal(buyCatalogItem(state, propId, t0).ok, true);

  const lv1Acc = getPropertyAccrual(state, propId, t0 + DAY_MS);
  assert.equal(lv1Acc.level, 1);

  const cost1 = getPropertyUpgradeCostCents(propId, 1);
  assert.equal(Number.isInteger(cost1) && cost1 > 0, true);
  const cashBefore = state.cashCents;
  const upRes = upgradeProperty(state, propId, t0 + 1000);
  assert.equal(upRes.ok, true);
  assert.equal(upRes.level, 2);
  assert.equal(state.cashCents, cashBefore - cost1);

  // Lv.2 grants +35% gross income
  const lv2Acc = getPropertyAccrual(state, propId, t0 + DAY_MS);
  assert.equal(lv2Acc.level, 2);
  assert.equal(lv2Acc.grossCents, Math.round(lv1Acc.grossCents * 1.35));

  // Upgrade to max Lv.5 and verify Lv.6 is rejected
  assert.equal(upgradeProperty(state, propId, t0 + 2000).ok, true);
  assert.equal(upgradeProperty(state, propId, t0 + 3000).ok, true);
  assert.equal(upgradeProperty(state, propId, t0 + 4000).ok, true);
  assert.equal(state.ownedItems[propId].level, 5);
  assert.equal(upgradeProperty(state, propId, t0 + 5000).error, 'max_level');

  // Selling upgraded property returns 60% of purchase + upgrade spend
  const totalInvested =
    CATALOG_MAP[propId].priceCents + state.ownedItems[propId].upgradeInvestedCents;
  const sellRes = sellCatalogItem(state, propId, t0 + 6000);
  assert.equal(sellRes.ok, true);
  assert.equal(sellRes.resaleCents, Math.round(totalInvested * 0.6));
});

test('syndicate vice operations boost odds from owned gear/vehicles and resolve deterministically', () => {
  const t0 = 1_700_000_000_000;
  const s1 = createInitialState(606, t0);
  const s2 = createInitialState(606, t0);
  s1.cashCents = 10_000_000;
  s2.cashCents = 10_000_000;

  const op = VICE_OPS[0]; // op-cargo-run, vehicle bonus
  const baseOdds = getOpSuccessChancePct(s1, op);
  assert.equal(baseOdds.bonusActive, false);

  assert.equal(buyCatalogItem(s1, 'veh-solaris-coupe', t0).ok, true);
  assert.equal(buyCatalogItem(s2, 'veh-solaris-coupe', t0).ok, true);
  const boostedOdds = getOpSuccessChancePct(s1, op);
  assert.equal(boostedOdds.bonusActive, true);
  assert.equal(boostedOdds.chancePct, baseOdds.chancePct + op.bonusPct);

  const cashBeforeStart = s1.cashCents;
  const start1 = startViceOp(s1, op.id, t0 + 100);
  const start2 = startViceOp(s2, op.id, t0 + 100);
  assert.equal(start1.ok, true);
  assert.equal(s1.cashCents, cashBeforeStart - op.stakeCents);

  // Reject claim before durationTicks elapsed
  assert.equal(claimViceOp(s1, start1.entry.uid, t0 + 200).error, 'in_progress');

  // Advance market to endTick and claim on both identical states
  s1.market.tickIndex = start1.entry.endTick;
  s2.market.tickIndex = start2.entry.endTick;
  const claim1 = claimViceOp(s1, start1.entry.uid, t0 + 1000);
  const claim2 = claimViceOp(s2, start2.entry.uid, t0 + 1000);

  assert.equal(claim1.ok, true);
  assert.equal(claim1.won, claim2.won);
  assert.equal(claim1.payoutCents, claim2.payoutCents);
  assert.equal(s1.activeOps.length, 0);
});

test('BAWSAQ dividends pay every 16 ticks for >=10 shares and boost +50% at $50k Board Seat', () => {
  const t0 = 1_700_000_000_000;
  const sBase = createInitialState(707, t0);
  const sBoard = createInitialState(707, t0);
  sBase.cashCents = 100_000_000;
  sBoard.cashCents = 100_000_000;

  sBase.market.prices.VPD = 10_000; // $100/share
  sBoard.market.prices.VPD = 10_000;

  // $10,000 position (100 shares >= 10, below $50,000 Board threshold) -> 18 bps
  assert.equal(buyStock(sBase, 'VPD', 100, t0).ok, true);
  // $50,000 position (500 shares >= $50,000 Board threshold) -> 27 bps
  assert.equal(buyStock(sBoard, 'VPD', 500, t0).ok, true);
  assert.equal(500 * 10_000, BOARD_SEAT_THRESHOLD_CENTS);

  const baseTick = sBase.market.tickIndex;
  // Before next 16-tick cycle -> no dividends
  sBase.market.tickIndex = baseTick + 15;
  assert.equal(processDividends(sBase, t0 + 1000).totalCents, 0);

  // At +16 ticks -> 1 cycle pays out
  sBase.market.tickIndex = baseTick + 16;
  sBoard.market.tickIndex = baseTick + 16;
  const cashBaseBefore = sBase.cashCents;
  const cashBoardBefore = sBoard.cashCents;

  const dBase = processDividends(sBase, t0 + 2000);
  const dBoard = processDividends(sBoard, t0 + 2000);

  assert.equal(dBase.cycles, 1);
  assert.equal(dBase.totalCents, Math.round((1_000_000 * 18) / 10000));
  assert.equal(sBase.cashCents, cashBaseBefore + dBase.totalCents);

  assert.equal(dBoard.cycles, 1);
  assert.equal(dBoard.totalCents, Math.round((5_000_000 * 27) / 10000));
  assert.equal(sBoard.cashCents, cashBoardBefore + dBoard.totalCents);
});

test('BAWSAQ short-selling profits on price drop, floors losses at collateral, and tracks net worth', () => {
  const t0 = 1_700_000_000_000;
  const state = createInitialState(808, t0);
  state.cashCents = 10_000_000;
  state.market.prices.GRP = 10_000; // $100

  // Short 10 shares @ $100 -> collateral $1,000 (100,000 cents) + 0.50% fee ($5 / 500 cents)
  const openRes = openShortPosition(state, 'GRP', 10, t0);
  assert.equal(openRes.ok, true);
  assert.equal(state.cashCents, 10_000_000 - 100_500);
  assert.equal(state.shortPositions.GRP.shares, 10);

  // Price drops 40% to $60 -> short equity is $1,000 + $400 = $1,400
  state.market.prices.GRP = 6_000;
  assert.equal(getShortEquityCents(state), 140_000);

  const cashBeforeCover = state.cashCents;
  const closeRes = closeShortPosition(state, 'GRP', 10, t0 + 1000);
  assert.equal(closeRes.ok, true);
  assert.equal(state.shortPositions.GRP, undefined);
  assert.equal(closeRes.realizedProfitCents > 39_000, true);
  assert.equal(state.cashCents, cashBeforeCover + closeRes.proceedsCents);

  // Extreme spike loss caps cleanly at zero return (collateral wiped, cash never goes negative)
  state.market.prices.GRP = 5_000;
  assert.equal(openShortPosition(state, 'GRP', 10, t0 + 2000).ok, true);
  state.market.prices.GRP = 25_000; // 5x spike
  assert.equal(getShortEquityCents(state), 0);
  const wipeClose = closeShortPosition(state, 'GRP', 10, t0 + 3000);
  assert.equal(wipeClose.ok, true);
  assert.equal(wipeClose.proceedsCents, 0);
});

test('Leonida turf monopolies boost property rent +25% and global Ops odds +2% per district', () => {
  const t0 = 1_700_000_000_000;
  const state = createInitialState(909, t0);
  state.cashCents = 100_000_000;

  const propId = 'prop-bayview-studio'; // in leonida_keys
  assert.equal(buyCatalogItem(state, propId, t0).ok, true);

  let status = getDistrictStatus(state);
  let keys = status.districts.find((d) => d.id === 'leonida_keys');
  assert.equal(keys.influence, 1);
  assert.equal(keys.controlled, false);

  const opBefore = getOpSuccessChancePct(state, VICE_OPS[0]);
  assert.equal(opBefore.turfBonus, 0);

  // Renovate to Lv.3 -> hits requiredInfluence 3 -> Captures leonida_keys Monopoly!
  assert.equal(upgradeProperty(state, propId, t0 + 1000).ok, true);
  assert.equal(upgradeProperty(state, propId, t0 + 2000).ok, true);

  status = getDistrictStatus(state);
  keys = status.districts.find((d) => d.id === 'leonida_keys');
  assert.equal(keys.influence, 3);
  assert.equal(keys.controlled, true);
  assert.equal(status.controlledCount, 1);

  const opAfter = getOpSuccessChancePct(state, VICE_OPS[0]);
  assert.equal(opAfter.turfBonus, 2);

  // Verify +25% turf bonus is included in Lv.3 property accrual (1.70 * 1.25 = 2.125)
  const acc = getPropertyAccrual(state, propId, t0 + DAY_MS);
  assert.equal(acc.turfControlled, true);
  assert.equal(acc.grossCents, Math.round(CATALOG_MAP[propId].dailyGrossCents * 1.7 * 1.25));
});

test('burner messenger spawns jobs, enforces ping cooldown, and resolves choices deterministically', () => {
  const t0 = 1_700_000_000_000;
  const s1 = createInitialState(1010, t0);
  const s2 = createInitialState(1010, t0);
  s1.cashCents = 5_000_000;
  s2.cashCents = 5_000_000;

  const initRes1 = syncBurnerMessages(s1, t0);
  const initRes2 = syncBurnerMessages(s2, t0);
  assert.equal(initRes1.created.length, 1);
  assert.equal(s1.burner.messages.length, 1);

  const msg1 = s1.burner.messages[0];
  const msg2 = s2.burner.messages[0];
  const repBefore = s1.burner.rep[msg1.contactId];

  // Resolve guaranteed choice ('quiet' index 1 on opening scenario)
  const r1 = resolveBurnerChoice(s1, msg1.uid, msg1.choices[1].id, t0 + 100);
  const r2 = resolveBurnerChoice(s2, msg2.uid, msg2.choices[1].id, t0 + 100);
  assert.equal(r1.ok, true);
  assert.equal(r1.won, r2.won);
  assert.equal(r1.payoutCents, r2.payoutCents);
  assert.equal(s1.burner.rep[msg1.contactId] > repBefore, true);
  assert.equal(resolveBurnerChoice(s1, msg1.uid, msg1.choices[1].id, t0 + 200).error, 'already_resolved');

  // Direct ping succeeds then enforces cooldown
  const pingOk = pingBurnerContact(s1, 'boobie', t0 + 300);
  assert.equal(pingOk.ok, true);
  assert.equal(pingBurnerContact(s1, 'boobie', t0 + 400).error, 'cooldown');
});

test('wanted heat stars, VCPD bribe, heat decay, and 15% vs 0% dirty cash laundering', () => {
  const t0 = 1_700_000_000_000;
  const state = createInitialState(1111, t0);
  state.cashCents = 20_000_000; // $200k
  state.dirtyCashCents = 1_000_000; // $10k dirty
  state.heat = 85; // 4 stars

  assert.equal(getWantedStars(state), 4);
  assert.equal(getLaunderFeePct(state), 15);

  // Without property, launder $5,000 -> 15% cut -> $4,250 clean
  const cashBefore = state.cashCents;
  const streetWash = launderDirtyCash(state, 500_000, t0);
  assert.equal(streetWash.ok, true);
  assert.equal(streetWash.feePct, 15);
  assert.equal(streetWash.cleanCents, 425_000);
  assert.equal(state.cashCents, cashBefore + 425_000);
  assert.equal(state.dirtyCashCents, 500_000);

  // Buy a property -> laundering fee drops to 0%
  assert.equal(buyCatalogItem(state, 'prop-bayview-studio', t0 + 100).ok, true);
  assert.equal(getLaunderFeePct(state), 0);
  const cashBeforePropWash = state.cashCents;
  const propWash = launderDirtyCash(state, null, t0 + 200);
  assert.equal(propWash.ok, true);
  assert.equal(propWash.feePct, 0);
  assert.equal(propWash.cleanCents, 500_000);
  assert.equal(state.cashCents, cashBeforePropWash + 500_000);
  assert.equal(state.dirtyCashCents, 0);

  // Decay & VCPD bribe
  decayHeatTick(state, 5);
  assert.equal(state.heat, 80);
  const bribeCost = getBribeCostCents(state);
  const bribeRes = bribeAuthorities(state, t0 + 300);
  assert.equal(bribeRes.ok, true);
  assert.equal(bribeRes.costCents, bribeCost);
  assert.equal(state.heat, 0);
  assert.equal(getWantedStars(state), 0);
});

test('3-stage heist planner boosts odds with garage + wardrobe, blocks at >=90 heat, and is deterministic', () => {
  const t0 = 1_700_000_000_000;
  const s1 = createInitialState(2222, t0);
  const s2 = createInitialState(2222, t0);
  s1.cashCents = 250_000_000;
  s2.cashCents = 250_000_000;

  const baseOdds = getHeistOdds(s1, HEISTS[0].id, null, null);
  assert.equal(baseOdds.vehicleBonus, 0);
  assert.equal(baseOdds.gearBonus, 0);

  assert.equal(buyCatalogItem(s1, 'veh-apex-stratos', t0).ok, true);
  assert.equal(buyCatalogItem(s2, 'veh-apex-stratos', t0).ok, true);
  assert.equal(buyCatalogItem(s1, 'outfit-silk-tuxedo', t0 + 10).ok, true);
  assert.equal(buyCatalogItem(s2, 'outfit-silk-tuxedo', t0 + 10).ok, true);

  const boosted = getHeistOdds(s1, HEISTS[0].id, 'veh-apex-stratos', 'outfit-silk-tuxedo');
  assert.equal(boosted.vehicleBonus, 16);
  assert.equal(boosted.gearBonus, 12);
  assert.equal(boosted.chancePct, HEISTS[0].baseChancePct + 28);

  const r1 = executeHeist(s1, { heistId: HEISTS[0].id, vehicleId: 'veh-apex-stratos', wardrobeId: 'outfit-silk-tuxedo' }, t0 + 100);
  const r2 = executeHeist(s2, { heistId: HEISTS[0].id, vehicleId: 'veh-apex-stratos', wardrobeId: 'outfit-silk-tuxedo' }, t0 + 100);
  assert.equal(r1.ok, true);
  assert.equal(r1.won, r2.won);
  assert.equal(r1.haulCents, r2.haulCents);
  assert.equal(s1.heat, HEISTS[0].heatGain);
  if (r1.won) {
    assert.equal(s1.dirtyCashCents, HEISTS[0].haulCents);
  }

  // Heat >= 90 blocks heist execution
  s1.heat = 92;
  assert.equal(executeHeist(s1, { heistId: HEISTS[0].id }, t0 + 200).error, 'heat_too_high');
});

test('darkweb ViceCoin ticks deterministically, handles buy/sell math, and applies bot pump boost', () => {
  const t0 = 1_700_000_000_000;
  const s1 = createInitialState(3333, t0);
  const s2 = createInitialState(3333, t0);
  s1.cashCents = 20_000_000;
  s2.cashCents = 20_000_000;

  s1.market.tickIndex += 25;
  s2.market.tickIndex += 25;
  assert.equal(syncDarkMarketTick(s1), 25);
  assert.equal(syncDarkMarketTick(s2), 25);
  assert.deepEqual(s1.darkMarket.prices, s2.darkMarket.prices);

  const sym = DARK_COINS[0].symbol; // VICE
  const price = s1.darkMarket.prices[sym];
  const buyRes = buyDarkCoin(s1, sym, 100, t0);
  assert.equal(buyRes.ok, true);
  assert.equal(buyRes.totalCostCents, 100 * price);
  assert.equal(getDarkPortfolioValueCents(s1), 100 * price);

  const pumpRes = pumpDarkCoin(s1, sym, t0 + 100);
  assert.equal(pumpRes.ok, true);
  assert.equal(s1.darkMarket.pumpBoosts[sym], 4);
  assert.equal(s1.heat, 8);
  assert.equal(s1.darkMarket.prices[sym] >= price, true);

  s1.market.tickIndex += 4;
  syncDarkMarketTick(s1);
  assert.equal(s1.darkMarket.pumpBoosts[sym], 0);

  const sellRes = sellDarkCoin(s1, sym, 100, t0 + 200);
  assert.equal(sellRes.ok, true);
  assert.equal(getDarkPortfolioValueCents(s1), 0);
});

test('onboarding grants starter path rewards idempotently and migrates legacy active saves', () => {
  const t0 = 1_700_000_000_000;

  // Trader path: +$5k + watchlist-plus-1 (8 slots)
  const sTrader = createInitialState(4444, t0);
  assert.equal(sTrader.onboarding.completed, false);
  const resTrader = completeOnboarding(
    sTrader,
    { alias: 'Lucia Caminos', lang: 'en', sound: true, haptics: true, starterPath: 'trader' },
    t0 + 100
  );
  assert.equal(resTrader.ok, true);
  assert.equal(resTrader.grantedBonus, true);
  assert.equal(sTrader.alias, 'Lucia Caminos');
  assert.equal(sTrader.settings.lang, 'en');
  assert.equal(sTrader.settings.sound, true);
  assert.equal(sTrader.cashCents, STARTING_CASH_CENTS + ONBOARDING_PATHS.trader.cashBonusCents);
  assert.equal(getMaxWatchlistSlots(sTrader), 8);
  assert.equal(sTrader.onboarding.completed, true);

  // Idempotent replay: updates alias/lang without granting duplicate bonus
  const cashBeforeReplay = sTrader.cashCents;
  const resReplay = completeOnboarding(
    sTrader,
    { alias: 'Lucia V', lang: 'hr', starterPath: 'baron' },
    t0 + 200
  );
  assert.equal(resReplay.ok, true);
  assert.equal(resReplay.grantedBonus, false);
  assert.equal(sTrader.alias, 'Lucia V');
  assert.equal(sTrader.settings.lang, 'hr');
  assert.equal(sTrader.cashCents, cashBeforeReplay);
  assert.equal(sTrader.ownedItems['outfit-linen-suit'], undefined);

  // Hustler path: starter vehicle + Cal/Boobie rep
  const sHustler = createInitialState(5555, t0);
  const calBefore = sHustler.burner.rep.cal;
  completeOnboarding(sHustler, { starterPath: 'hustler' }, t0);
  assert.ok(sHustler.ownedItems['veh-kuro-compact']);
  assert.equal(sHustler.burner.rep.cal, calBefore + 10);

  // Baron path: +$10k + Binco Street Fit equipped
  const sBaron = createInitialState(6666, t0);
  completeOnboarding(sBaron, { starterPath: 'baron' }, t0);
  assert.equal(sBaron.cashCents, STARTING_CASH_CENTS + ONBOARDING_PATHS.baron.cashBonusCents);
  assert.equal(sBaron.equipped.outfit, 'outfit-linen-suit');

  // Legacy active save without onboarding object migrates as completed
  const legacyRaw = createInitialState(7777, t0);
  delete legacyRaw.onboarding;
  legacyRaw.ledger.push({ id: 1, ts: t0, type: 'buy_stock', amountCents: -1000 });
  const migrated = migrateSaveState(legacyRaw);
  assert.equal(migrated.onboarding.completed, true);
});

test('street racing validates vehicle speed/stake, applies vehicle payout multipliers, and records integer payouts', () => {
  const t0 = 1_700_000_000_000;
  const state = createInitialState(8888, t0);
  state.cashCents = 200_000_000;

  // Rental vehicle can enter Ocean Drive (minSpeed 0, free)
  const rentalProf = getVehicleRaceProfile(null);
  assert.equal(rentalProf.isRental, true);
  assert.equal(rentalProf.payoutMult, 1.0);
  assert.equal(startStreetRunStake(state, 'ocean_drive', null, t0).ok, true);

  // Rental is too slow for Starfish Blitz (requires 280+ km/h)
  const slowErr = startStreetRunStake(state, 'starfish_blitz', null, t0);
  assert.equal(slowErr.ok, false);
  assert.equal(slowErr.error, 'vehicle_too_slow');

  // Buy high-speed supercar (Truffade Thrax, 340+ km/h) -> higher payout multiplier & unlocks Starfish Blitz
  assert.equal(buyCatalogItem(state, 'veh-apex-stratos', t0).ok, true);
  const superProf = getVehicleRaceProfile(CATALOG_MAP['veh-apex-stratos']);
  assert.equal(superProf.payoutMult > 1.5, true);

  const cashBefore = state.cashCents;
  const startBlitz = startStreetRunStake(state, 'starfish_blitz', 'veh-apex-stratos', t0 + 100);
  assert.equal(startBlitz.ok, true);
  assert.equal(state.cashCents, cashBefore - STREET_RACE_TRACKS[2].stakeCents);

  const winRes = resolveStreetRun(
    state,
    { trackId: 'starfish_blitz', vehicleId: 'veh-apex-stratos', won: true, cashPickedCents: 500_000, nearMisses: 2 },
    t0 + 500
  );
  assert.equal(winRes.ok, true);
  assert.equal(winRes.won, true);
  assert.equal(Number.isInteger(winRes.payoutCents), true);
  assert.equal(winRes.payoutCents > STREET_RACE_TRACKS[2].baseRewardCents, true);
  assert.equal(state.stats.racesWon, 1);
  assert.equal(state.heat, STREET_RACE_TRACKS[2].heatGain);
  assert.equal(state.ledger[0].type, 'street_race');
});

test('controlled districts allow tribute collection on 16-tick cooldown', () => {
  const t0 = 1_700_000_000_000;
  const state = createInitialState(9901, t0);
  state.cashCents = 100_000_000;

  assert.equal(collectDistrictTribute(state, 'leonida_keys', t0).error, 'not_controlled');

  const propId = 'prop-bayview-studio'; // leonida_keys
  assert.equal(buyCatalogItem(state, propId, t0).ok, true);
  assert.equal(upgradeProperty(state, propId, t0 + 10).ok, true);
  assert.equal(upgradeProperty(state, propId, t0 + 20).ok, true);

  const stBefore = getDistrictTributeStatus(state, 'leonida_keys');
  assert.equal(stBefore.controlled, true);
  assert.equal(stBefore.ready, true);
  assert.equal(stBefore.payoutCents > 0, true);

  const cashBefore = state.cashCents;
  const col = collectDistrictTribute(state, 'leonida_keys', t0 + 30);
  assert.equal(col.ok, true);
  assert.equal(col.payoutCents, stBefore.payoutCents);
  assert.equal(state.cashCents, cashBefore + stBefore.payoutCents);
  assert.equal(state.heat, 2);
  assert.equal(state.ledger[0].type, 'turf_tribute');

  // Cooldown active immediately after collection
  assert.equal(collectDistrictTribute(state, 'leonida_keys', t0 + 40).error, 'cooldown');
  state.market.tickIndex += TURF_TRIBUTE_COOLDOWN_TICKS;
  assert.equal(getDistrictTributeStatus(state, 'leonida_keys').ready, true);
});

test('Weazel News fact-check charges fee or is free at Wire Pro II and reveals actual direction', () => {
  const t0 = 1_700_000_000_000;
  const state = createInitialState(9902, t0);
  state.cashCents = 10_000_000;

  // Add a mock pending news item directly for deterministic test control
  const pendingEvent = {
    id: 'test_ev_1',
    targetTicker: 'VPD',
    actualDirection: 1,
    magnitudeBps: 450,
    impactStartTick: state.market.tickIndex + 4,
    impactEndTick: state.market.tickIndex + 10,
  };
  state.market.news.unshift(pendingEvent);

  const cashBefore = state.cashCents;
  const res1 = verifyWeazelRumor(state, 'test_ev_1', t0);
  assert.equal(res1.ok, true);
  assert.equal(res1.costCents, WEAZEL_FACTCHECK_COST_CENTS);
  assert.equal(res1.actualDirection, 1);
  assert.equal(state.cashCents, cashBefore - WEAZEL_FACTCHECK_COST_CENTS);
  assert.equal(state.verifiedRumors.test_ev_1, true);

  // Idempotent re-verify costs $0
  const resIdem = verifyWeazelRumor(state, 'test_ev_1', t0 + 10);
  assert.equal(resIdem.alreadyVerified, true);
  assert.equal(resIdem.costCents, 0);

  // Pro II upgrade makes fact-check free on new rumors
  assert.equal(buyCatalogItem(state, 'newswire-1', t0 + 15).ok, true);
  assert.equal(buyCatalogItem(state, 'newswire-2', t0 + 20).ok, true);
  state.market.news.unshift({
    ...pendingEvent,
    id: 'test_ev_2',
    actualDirection: -1,
  });
  const cashBeforeFree = state.cashCents;
  const resFree = verifyWeazelRumor(state, 'test_ev_2', t0 + 30);
  assert.equal(resFree.ok, true);
  assert.equal(resFree.costCents, 0);
  assert.equal(resFree.actualDirection, -1);
  assert.equal(state.cashCents, cashBeforeFree);
});

test('DarkWeb Tor drops resolve deterministically once per cycle and handle dirty wash bonus', () => {
  const t0 = 1_700_000_000_000;
  const s1 = createInitialState(9903, t0);
  const s2 = createInitialState(9903, t0);
  s1.cashCents = 10_000_000;
  s2.cashCents = 10_000_000;

  const status = getDarkDropsStatus(s1);
  assert.equal(status.drops.length, DARK_DROPS.length);
  assert.equal(status.ticksUntilRotation > 0, true);

  const r1 = executeDarkDrop(s1, 'drop_jammer', t0);
  const r2 = executeDarkDrop(s2, 'drop_jammer', t0);
  assert.equal(r1.ok, true);
  assert.equal(r1.won, r2.won);
  assert.equal(r1.payoutCents, r2.payoutCents);
  assert.equal(executeDarkDrop(s1, 'drop_jammer', t0 + 10).error, 'already_claimed');

  // Next rotation cycle unlocks the drop again
  s1.market.tickIndex += DARK_DROP_CYCLE_TICKS;
  assert.equal(getDarkDropsStatus(s1).drops[0].done, false);
});

test('getStockOrderTape returns 4 deterministic prints with valid sides and prices', () => {
  const t0 = 1_700_000_000_000;
  const s1 = createInitialState(9904, t0);
  const s2 = createInitialState(9904, t0);

  const tape1 = getStockOrderTape(s1, 'VPD');
  const tape2 = getStockOrderTape(s2, 'VPD');
  assert.equal(tape1.length, 4);
  assert.deepEqual(tape1, tape2);
  for (const row of tape1) {
    assert.equal(row.side === 'BUY' || row.side === 'SELL', true);
    assert.equal(Number.isInteger(row.shares) && row.shares > 0, true);
    assert.equal(Number.isInteger(row.priceCents) && row.priceCents >= 10, true);
  }
});

test('achievement cash bounties calculate tier payouts and claim idempotently', () => {
  const t0 = 1_700_000_000_000;
  const state = createInitialState(9905, t0);
  state.cashCents = 10_000_000;

  assert.equal(getAchievementBountyStatus(state).totalClaimableCents, 0);
  assert.equal(claimAllAchievementBounties(state, t0).error, 'nothing_to_claim');

  // Buy an item -> unlocks first_bazaar (common = $1,500 = 150,000 cents)
  assert.equal(buyCatalogItem(state, 'watchlist-plus-1', t0).ok, true);
  const st = getAchievementBountyStatus(state);
  assert.equal(st.claimableIds.includes('first_bazaar'), true);
  assert.equal(st.totalClaimableCents >= ACHIEVEMENT_BOUNTIES_CENTS.common, true);

  const cashBefore = state.cashCents;
  const claimRes = claimAllAchievementBounties(state, t0 + 100);
  assert.equal(claimRes.ok, true);
  assert.equal(claimRes.payoutCents, st.totalClaimableCents);
  assert.equal(state.cashCents, cashBefore + st.totalClaimableCents);
  assert.equal(state.ledger[0].type, 'achievement_bounty');

  // Cannot double-claim same achievements
  assert.equal(getAchievementBountyStatus(state).totalClaimableCents, 0);
  assert.equal(claimAllAchievementBounties(state, t0 + 200).error, 'nothing_to_claim');
});

test('syndicate check-in streak progresses up to Day 7, enforces cooldown, and resets when skipped', () => {
  const t0 = 1_700_000_000_000;
  const state = createInitialState(9906, t0);

  const s0 = getSyndicateCheckInStatus(state);
  assert.equal(s0.ready, true);
  assert.equal(s0.nextStreak, 1);

  const cash0 = state.cashCents;
  const c1 = claimSyndicateCheckIn(state, t0);
  assert.equal(c1.ok, true);
  assert.equal(c1.streakCount, 1);
  assert.equal(state.cashCents, cash0 + c1.payoutCents);
  assert.equal(state.ledger[0].type, 'syndicate_checkin');

  // Cooldown active within same 24-tick cycle
  assert.equal(claimSyndicateCheckIn(state, t0 + 100).error, 'cooldown');

  // Next consecutive cycle advances streak to Day 2 with higher payout
  state.market.tickIndex += SYNDICATE_CHECKIN_TICKS;
  const c2 = claimSyndicateCheckIn(state, t0 + 200);
  assert.equal(c2.ok, true);
  assert.equal(c2.streakCount, 2);
  assert.equal(c2.payoutCents >= c1.payoutCents * 2, true);

  // Skipping a full cycle resets streak back to 1
  state.market.tickIndex += SYNDICATE_CHECKIN_TICKS * 2;
  const sSkip = getSyndicateCheckInStatus(state);
  assert.equal(sSkip.ready, true);
  assert.equal(sSkip.nextStreak, 1);

  // Consecutive claims cap cleanly at Day 7
  state.syndicateStreak = { count: 7, lastCycleIdx: Math.floor(state.market.tickIndex / SYNDICATE_CHECKIN_TICKS) - 1 };
  const cCap = claimSyndicateCheckIn(state, t0 + 300);
  assert.equal(cCap.ok, true);
  assert.equal(cCap.streakCount, 7);
});

test('empire cashflow summary forecasts daily property net and BAWSAQ dividend cycle with Board Seats', () => {
  const t0 = 1_700_000_000_000;
  const state = createInitialState(9907, t0);
  state.cashCents = 250_000_000;

  assert.equal(buyCatalogItem(state, 'prop-bayview-studio', t0).ok, true);
  // Buy enough VPD shares to hold >= $50,000 (BOARD_SEAT_THRESHOLD_CENTS)
  const vpdPrice = state.market.prices.VPD;
  const sharesForBoard = Math.ceil(BOARD_SEAT_THRESHOLD_CENTS / vpdPrice) + 20;
  assert.equal(buyStock(state, 'VPD', sharesForBoard, t0 + 10).ok, true);

  const cf = getEmpireCashflowSummary(state);
  assert.equal(cf.propertyCount, 1);
  assert.equal(cf.dailyPropertyNetCents > 0, true);
  assert.equal(cf.dailyPropertyNetCents, cf.dailyPropertyGrossCents - cf.dailyPropertyUpkeepCents);
  assert.equal(cf.boardSeatCount, 1);
  assert.equal(cf.eligibleHoldingsCount, 1);
  assert.equal(cf.dividendCycleCents > 0, true);
  assert.equal(cf.ticksToNextDividend > 0, true);
});

test('darkweb anti-exploit enforces pump cooldown, streak cost escalation, heat freeze, whale slippage, and rug pull risk', () => {
  const t0 = 1_700_000_000_000;
  const state = createInitialState(9910, t0);
  state.cashCents = 500_000_000;

  // Pump #1 succeeds and triggers cooldown
  const p1 = pumpDarkCoin(state, 'VICE', t0);
  assert.equal(p1.ok, true);
  assert.equal(pumpDarkCoin(state, 'VICE', t0 + 10).error, 'pump_cooldown');

  const stCd = getDarkPumpStatus(state, 'VICE');
  assert.equal(stCd.canPump, false);
  assert.equal(stCd.ticksLeft, DARK_PUMP_COOLDOWN_TICKS);
  assert.equal(stCd.costCents > DARK_COINS[0].pumpCostCents, true);

  // Advance past cooldown and verify second pump costs more due to streak
  state.market.tickIndex += DARK_PUMP_COOLDOWN_TICKS;
  syncDarkMarketTick(state);
  const stReady = getDarkPumpStatus(state, 'VICE');
  assert.equal(stReady.canPump, true);
  assert.equal(stReady.streak >= 1, true);
  assert.equal(pumpDarkCoin(state, 'VICE', t0 + 200).ok, true);

  // Heat >= 85 triggers FEDS FREEZE
  state.market.tickIndex += DARK_PUMP_COOLDOWN_TICKS;
  syncDarkMarketTick(state);
  state.heat = 86;
  assert.equal(pumpDarkCoin(state, 'VICE', t0 + 300).error, 'feds_freeze');

  // Whale orders >150 incur slippage up to 18%, while <=150 have 0 slippage
  const cleanQ = getDarkTradeQuote(state, 'VICE', 100, 'buy');
  const whaleQ = getDarkTradeQuote(state, 'VICE', 5000, 'buy');
  assert.equal(cleanQ.slippageBps, 0);
  assert.equal(whaleQ.slippageBps > 0 && whaleQ.slippageBps <= 1800, true);
  assert.equal(whaleQ.execPriceCents > cleanQ.execPriceCents, true);

  // Overheated bubble (>2.15x base) can trigger rug pull crash
  state.darkMarket.prices.VICE = Math.round(DARK_COINS[0].basePriceCents * 3.0);
  let rugged = false;
  for (let i = 0; i < 40; i++) {
    state.market.tickIndex += 1;
    syncDarkMarketTick(state);
    if (state.darkMarket.lastRugTick.VICE) {
      rugged = true;
      break;
    }
    state.darkMarket.prices.VICE = Math.round(DARK_COINS[0].basePriceCents * 3.0);
  }
  assert.equal(rugged, true);
});

test('Rideout Customs vehicle tuning & neon underglow upgrade specs and race payouts', () => {
  const t0 = 1_700_000_000_000;
  const state = createInitialState(9911, t0);
  state.cashCents = 100_000_000;

  assert.equal(buyCatalogItem(state, 'veh-banshee-gt', t0).ok, true);
  const baseProf = getVehicleRaceProfile(CATALOG_MAP['veh-banshee-gt'], state.vehicleTuning['veh-banshee-gt']);

  for (const part of VEHICLE_UPGRADE_PARTS) {
    assert.equal(upgradeVehiclePart(state, 'veh-banshee-gt', part, t0 + 10).ok, true);
  }
  // Armor Lv.2 unlocks +1 shield
  assert.equal(upgradeVehiclePart(state, 'veh-banshee-gt', 'armor', t0 + 15).ok, true);

  const neonRes = setVehicleUnderglow(state, 'veh-banshee-gt', UNDERGLOW_COLORS[1], t0 + 20);
  assert.equal(neonRes.ok, true);
  assert.equal(neonRes.costCents, 120_000);
  // Second swap is free
  const swapRes = setVehicleUnderglow(state, 'veh-banshee-gt', UNDERGLOW_COLORS[2], t0 + 30);
  assert.equal(swapRes.ok, true);
  assert.equal(swapRes.costCents, 0);

  const tunedProf = getVehicleRaceProfile(CATALOG_MAP['veh-banshee-gt'], state.vehicleTuning['veh-banshee-gt']);
  assert.equal(tunedProf.speed > baseProf.speed, true);
  assert.equal(tunedProf.power > baseProf.power, true);
  assert.equal(tunedProf.maxShield, baseProf.maxShield + 1);
  assert.equal(tunedProf.nitroMult > baseProf.nitroMult, true);
  assert.equal(tunedProf.underglow, UNDERGLOW_COLORS[2]);
});

test('contact rep perks, Lucia sequential storyline chapters, and Bleeter feed integrate cleanly', () => {
  const t0 = 1_700_000_000_000;
  const state = createInitialState(9912, t0);
  state.burner.rep.lucia = 100;
  state.burner.rep.raul = 75;

  const perks = getContactPerks(state);
  assert.equal(perks.luciaFreeCut, true);
  assert.equal(perks.heistHeatDiscountPct, 20);
  assert.equal(perks.heistHaulBonusPct >= 10, true);
  assert.equal(perks.heistOddsBonusPct >= 8, true);

  const ch0 = getActiveStoryChapter(state);
  assert.equal(ch0.completed, false);
  assert.equal(ch0.chapter.id, STORY_CHAPTERS[0].id);

  const res0 = resolveStoryChoice(state, ch0.chapter.choices[0].id, t0);
  assert.equal(res0.ok, true);
  assert.equal(state.burner.story.chapterIdx, 1);

  const feed = syncBleeterFeed(state, t0 + 50);
  assert.equal(feed.length >= 1, true);
});

test('multi-stage heists support approaches, crew, tactical gear, hack bonus, BAWSAQ shock, and 3D police escapes', () => {
  const t0 = 1_700_000_000_000;
  const state = createInitialState(9913, t0);
  state.cashCents = 250_000_000;
  state.burner.rep.lucia = 100;

  assert.equal(buyCatalogItem(state, 'veh-vice-superbike', t0).ok, true);
  assert.equal(buyCatalogItem(state, 'gear-recon-drone', t0 + 10).ok, true);

  const odds = getHeistOdds(state, 'heist_hanks_waffles', 'veh-vice-superbike', null, {
    approach: 'loud',
    crewId: 'lucia',
    tacticalGearId: 'gear-recon-drone',
    hackBonusPct: 18,
  });
  assert.equal(odds.crewCutPct, 0); // Lucia 100 rep unlocks 0% cut
  assert.equal(odds.hackBonusPct, 18);
  assert.equal(odds.tacticalBonus, CATALOG_MAP['gear-recon-drone'].tacticalBonusPct);
  assert.equal(odds.chancePct, 96); // clamped high odds guarantees win for test

  const johBefore = state.market.prices.JOH;
  const hRes = executeHeist(
    state,
    {
      heistId: 'heist_hanks_waffles',
      vehicleId: 'veh-vice-superbike',
      approach: 'loud',
      crewId: 'lucia',
      tacticalGearId: 'gear-recon-drone',
      hackBonusPct: 18,
    },
    t0 + 20
  );
  assert.equal(hRes.ok, true);
  assert.equal(hRes.won, true);
  assert.equal(hRes.needsEscape, true);
  assert.equal(state.market.prices.JOH < johBefore, true);

  state.heat = 75;
  const esc = resolvePoliceEscape(state, { vehicleId: 'veh-vice-superbike', won: true, cashPickedCents: 200_000, nearMisses: 3 }, t0 + 50);
  assert.equal(esc.ok, true);
  assert.equal(esc.heatCleared >= 45, true);
  assert.equal(state.heat < 75, true);
  assert.equal(state.stats.escapesWon, 1);
});

test('7-district Leonida peninsula handles rival turf raids and syndicate contracts', () => {
  const t0 = 1_700_000_000_000;
  assert.equal(DISTRICTS.length, 7);

  const state = createInitialState(9914, t0);
  state.cashCents = 200_000_000;
  assert.equal(buyCatalogItem(state, 'prop-gellhorn-pawn', t0).ok, true);
  assert.equal(upgradeProperty(state, 'prop-gellhorn-pawn', t0 + 10).ok, true);
  assert.equal(upgradeProperty(state, 'prop-gellhorn-pawn', t0 + 20).ok, true);

  // Force deterministic turf raid window check
  const curTick = state.market?.tickIndex || 0;
  state.turfRaid = {
    id: 'raid-test',
    districtId: 'port_gellhorn',
    startedTick: curTick,
    expiresTick: curTick + 14,
    defendCostCents: 540_000,
    rewardCents: 1_260_000,
  };
  assert.equal(syncTurfRaid(state, t0 + 30).id, 'raid-test');
  const raidWin = resolveTurfRaid(state, { won: true }, t0 + 40);
  assert.equal(raidWin.ok, true);
  assert.equal(raidWin.defended, true);
  assert.equal(raidWin.rewardCents, 1_260_000);
  assert.equal(state.turfRaid, null);

  // Syndicate contract claim
  state.stats.heistsWon = 3;
  const contracts = getSyndicateContracts(state);
  const cHeist = contracts.find((c) => c.id === 'con_heists_3');
  assert.equal(cHeist.completed, true);
  const cashBefore = state.cashCents;
  const claimRes = claimContractReward(state, 'con_heists_3', t0 + 50);
  assert.equal(claimRes.ok, true);
  assert.equal(state.cashCents, cashBefore + cHeist.rewardCents);
  assert.equal(SYNDICATE_CONTRACTS.length, 6);
});

