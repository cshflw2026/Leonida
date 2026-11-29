// Pure deterministic stock market & news simulation engine (zero DOM dependencies)

import { COMPANIES, COMPANY_MAP } from '../data/companies.js';
import { EVENT_TEMPLATES } from '../data/events.js';
import { hashSeed, createPrng, sampleNormal } from './prng.js';

export const TICK_MS = 15_000; // 15 seconds per tick
export const MAX_CATCHUP_DAYS = 14;
export const MAX_CATCHUP_TICKS = (MAX_CATCHUP_DAYS * 24 * 60 * 60 * 1000) / TICK_MS; // 80,640 ticks
export const EVENT_WINDOW_TICKS = 16; // One scheduled news event per 16 ticks (~4 min)

export const HIST_1H_LIMIT = 240;   // 240 ticks * 15s = 60 min
export const HIST_1D_LIMIT = 1440;  // 1440 min = 24h (recorded every 4 ticks)
export const HIST_1M_LIMIT = 720;   // 720 hours = 30d (recorded every 240 ticks)
export const NEWS_FEED_LIMIT = 60;

const EVENT_CACHE = new Map();

/**
 * Deterministically derives the event object for a given window index w (>= 1).
 * Pure function of (saveSeed, w).
 */
export function getScheduledEvent(saveSeed, windowIdx) {
  if (windowIdx < 1) return null;
  const cacheKey = `${saveSeed}:${windowIdx}`;
  if (EVENT_CACHE.has(cacheKey)) {
    return EVENT_CACHE.get(cacheKey);
  }
  const rng = createPrng(hashSeed(saveSeed, 'event-window', windowIdx));

  const templateIdx = Math.floor(rng() * EVENT_TEMPLATES.length);
  const template = EVENT_TEMPLATES[templateIdx];

  const offsetInWindow = 6 + Math.floor(rng() * 7); // 6..12
  const impactStartTick = windowIdx * EVENT_WINDOW_TICKS + offsetInWindow;
  const delayTicks = 2 + Math.floor(rng() * 5); // 2..6 ticks lead time
  const baseAnnounceTick = impactStartTick - delayTicks;

  let targetTicker = null;
  let targetSectors = null;

  if (template.scope === 'company') {
    const cIdx = Math.floor(rng() * COMPANIES.length);
    targetTicker = COMPANIES[cIdx].ticker;
  } else if (template.scope === 'sector') {
    targetSectors = template.targetSectors || [COMPANIES[Math.floor(rng() * COMPANIES.length)].sector];
    const sectorCompanies = COMPANIES.filter((c) => targetSectors.includes(c.sector));
    if (sectorCompanies.length > 0) {
      targetTicker = sectorCompanies[Math.floor(rng() * sectorCompanies.length)].ticker;
    }
  }

  // ~20% misleading headlines move the opposite way
  const misleadRoll = hashSeed(saveSeed, 'event-mislead', windowIdx) % 100;
  const isMisleading = misleadRoll < 20;
  const actualDirection = isMisleading ? -template.direction : template.direction;

  const perTickImpact =
    (actualDirection * (template.magnitudeBps / 10000)) / template.durationTicks;

  // Compute affected tickers list for UI chips
  let affectedTickers = [];
  if (template.scope === 'company' && targetTicker) {
    affectedTickers = [targetTicker];
  } else if (template.scope === 'sector' && targetSectors) {
    affectedTickers = COMPANIES.filter((c) => targetSectors.includes(c.sector)).map((c) => c.ticker);
  } else {
    affectedTickers = ['BAWSAQ'];
  }

  const eventObj = {
    id: `ev-${windowIdx}`,
    windowIdx,
    templateId: template.id,
    scope: template.scope,
    targetTicker,
    targetSectors,
    affectedTickers,
    headlineDirection: template.direction,
    actualDirection,
    isMisleading,
    magnitudeBps: template.magnitudeBps,
    perTickImpact,
    baseAnnounceTick,
    impactStartTick,
    impactEndTick: impactStartTick + template.durationTicks,
  };
  if (EVENT_CACHE.size > 64) {
    EVENT_CACHE.clear();
  }
  EVENT_CACHE.set(cacheKey, eventObj);
  return eventObj;
}

/**
 * Computes summed active event fractional return for a company at tickIndex.
 */
function getEventImpactForCompany(saveSeed, tickIndex, company) {
  const currentWin = Math.floor(tickIndex / EVENT_WINDOW_TICKS);
  let totalImpact = 0;

  // Only windows near currentWin can overlap tickIndex
  for (let w = Math.max(1, currentWin - 2); w <= currentWin + 1; w++) {
    const ev = getScheduledEvent(saveSeed, w);
    if (!ev) continue;
    if (tickIndex >= ev.impactStartTick && tickIndex < ev.impactEndTick) {
      if (ev.scope === 'market') {
        totalImpact += ev.perTickImpact;
      } else if (ev.scope === 'sector' && ev.targetSectors?.includes(company.sector)) {
        totalImpact += ev.perTickImpact;
      } else if (ev.scope === 'company' && ev.targetTicker === company.ticker) {
        totalImpact += ev.perTickImpact;
      }
    }
  }
  return totalImpact;
}

/**
 * Creates a fresh deterministic market state at tick 0.
 */
export function createMarketState(saveSeed, startTimeMs = 0) {
  const prices = {};
  const prevDayPrices = {};
  const history1H = {};
  const history1D = {};
  const history1M = {};

  for (const c of COMPANIES) {
    prices[c.ticker] = c.startPriceCents;
    prevDayPrices[c.ticker] = c.startPriceCents;
    history1H[c.ticker] = [c.startPriceCents];
    history1D[c.ticker] = [c.startPriceCents];
    history1M[c.ticker] = [c.startPriceCents];
  }

  return {
    seed: saveSeed >>> 0,
    tickIndex: 0,
    lastTickMs: startTimeMs,
    prices,
    prevDayPrices,
    history1H,
    history1D,
    history1M,
    news: [],
    lastNotifiedEventId: null,
  };
}

/**
 * Advances the market simulation by exactly ONE tick in place (or returns updated state).
 * Purely deterministic from market.seed and market.tickIndex.
 */
export function stepMarketTick(market, newsWireLevel = 0) {
  const nextTick = market.tickIndex + 1;
  const seed = market.seed;

  // Market-wide factor for this tick
  const marketRng = createPrng(hashSeed(seed, nextTick, '__MARKET__'));
  const marketFactor = sampleNormal(marketRng) * 0.0028;

  // Sector factors for this tick (cached per sector)
  const sectorFactors = {};
  for (const c of COMPANIES) {
    if (!(c.sector in sectorFactors)) {
      const sRng = createPrng(hashSeed(seed, nextTick, '__SECTOR__', c.sector));
      sectorFactors[c.sector] = sampleNormal(sRng) * 0.0038;
    }
  }

  for (const c of COMPANIES) {
    const prevPrice = market.prices[c.ticker] ?? c.startPriceCents;
    const stockRng = createPrng(hashSeed(seed, nextTick, c.ticker));
    const stockFactor = sampleNormal(stockRng) * c.volatility;

    const logRatio = Math.log(c.startPriceCents / Math.max(100, prevPrice));
    const reversion = c.meanReversion * logRatio;
    const eventImpact = getEventImpactForCompany(seed, nextTick, c);

    let totalReturn = c.drift + reversion + marketFactor + sectorFactors[c.sector] + stockFactor + eventImpact;
    if (totalReturn < -0.18) totalReturn = -0.18;
    if (totalReturn > 0.22) totalReturn = 0.22;

    const newPrice = Math.max(100, Math.round(prevPrice * (1 + totalReturn)));
    market.prices[c.ticker] = newPrice;

    // 1H ring buffer (every tick, max 240 points)
    const h1 = market.history1H[c.ticker];
    h1.push(newPrice);
    if (h1.length > HIST_1H_LIMIT) h1.shift();

    // 1D buffer (1-min points = every 4 ticks, max 1440 points)
    if (nextTick % 4 === 0) {
      const h1d = market.history1D[c.ticker];
      h1d.push(newPrice);
      if (h1d.length > HIST_1D_LIMIT) h1d.shift();
      // Track price 24h ago for day-change %
      market.prevDayPrices[c.ticker] = h1d[0];
    }

    // 1M buffer (hourly points = every 240 ticks, max 720 points)
    if (nextTick % 240 === 0) {
      const h1m = market.history1M[c.ticker];
      h1m.push(newPrice);
      if (h1m.length > HIST_1M_LIMIT) h1m.shift();
    }
  }

  market.tickIndex = nextTick;
  market.lastTickMs += TICK_MS;

  // Check if any news event becomes visible at nextTick (considering News Wire Pro level)
  const earlyBonus = Math.min(3, Math.max(0, newsWireLevel)) * 2;
  const baseWin = Math.floor(nextTick / EVENT_WINDOW_TICKS);
  const newHeadlines = [];

  for (let w = Math.max(1, baseWin - 1); w <= baseWin + 2; w++) {
    const ev = getScheduledEvent(seed, w);
    if (!ev) continue;
    const visibleTick = ev.baseAnnounceTick - earlyBonus;
    if (nextTick >= visibleTick) {
      // Add if not already in news feed
      if (!market.news.some((n) => n.id === ev.id)) {
        const entry = {
          id: ev.id,
          windowIdx: ev.windowIdx,
          templateId: ev.templateId,
          scope: ev.scope,
          targetTicker: ev.targetTicker,
          targetSectors: ev.targetSectors,
          affectedTickers: ev.affectedTickers,
          headlineDirection: ev.headlineDirection,
          actualDirection: ev.actualDirection,
          magnitudeBps: ev.magnitudeBps,
          announcedAtTick: visibleTick,
          impactStartTick: ev.impactStartTick,
          impactEndTick: ev.impactEndTick,
          publishedMs: market.lastTickMs - (nextTick - visibleTick) * TICK_MS,
        };
        market.news.unshift(entry);
        newHeadlines.push(entry);
      }
    }
  }

  if (market.news.length > NEWS_FEED_LIMIT) {
    market.news.length = NEWS_FEED_LIMIT;
  }

  return newHeadlines;
}

/**
 * Advances market deterministically by N ticks.
 * Used for initial warm-up and offline catch-up.
 */
export function advanceMarketTicks(market, tickCount, newsWireLevel = 0) {
  const safeCount = Math.max(0, Math.min(MAX_CATCHUP_TICKS, Math.floor(tickCount)));
  let latestHeadlines = [];
  for (let i = 0; i < safeCount; i++) {
    const spawned = stepMarketTick(market, newsWireLevel);
    if (spawned.length > 0) latestHeadlines = spawned;
  }
  return { ticksSimulated: safeCount, newHeadlines: latestHeadlines };
}

/**
 * Computes missed ticks from elapsed wall-clock time, clamping negative deltas to 0
 * and capping catch-up at 14 days (80,640 ticks).
 */
export function syncMarketToWallClock(market, nowMs, newsWireLevel = 0) {
  const rawDelta = nowMs - market.lastTickMs;
  const clampedDelta = Math.max(0, rawDelta); // Never go backwards on clock tampering
  const missedTicks = Math.floor(clampedDelta / TICK_MS);
  if (missedTicks <= 0) {
    return { ticksSimulated: 0, newHeadlines: [] };
  }
  const cappedTicks = Math.min(MAX_CATCHUP_TICKS, missedTicks);
  const res = advanceMarketTicks(market, cappedTicks, newsWireLevel);
  // If capped past 14 days, fast-forward lastTickMs so clock stays aligned
  if (missedTicks > MAX_CATCHUP_TICKS) {
    market.lastTickMs = nowMs - (clampedDelta % TICK_MS);
  }
  return res;
}

/**
 * Returns Insider Contact hint for the next upcoming event (70% deterministic accuracy).
 */
export function getInsiderHint(market) {
  const nextTick = market.tickIndex + 1;
  const baseWin = Math.floor(nextTick / EVENT_WINDOW_TICKS);
  for (let w = Math.max(1, baseWin); w <= baseWin + 2; w++) {
    const ev = getScheduledEvent(market.seed, w);
    if (ev && ev.impactStartTick > market.tickIndex) {
      const roll = hashSeed(market.seed, 'insider-accuracy', w) % 100;
      const accurate = roll < 70;
      const hintedDirection = accurate ? ev.actualDirection : -ev.actualDirection;
      return {
        eventId: ev.id,
        target: ev.targetTicker || (ev.targetSectors ? ev.targetSectors[0] : 'BAWSAQ'),
        scope: ev.scope,
        direction: hintedDirection,
        ticksUntilImpact: ev.impactStartTick - market.tickIndex,
      };
    }
  }
  return null;
}

/**
 * Computes day change ratio for a ticker.
 */
export function getDayChangeRatio(market, ticker) {
  const cur = market.prices[ticker] ?? COMPANY_MAP[ticker]?.startPriceCents ?? 100;
  const prev = market.prevDayPrices[ticker] ?? COMPANY_MAP[ticker]?.startPriceCents ?? cur;
  if (prev <= 0) return 0;
  return (cur - prev) / prev;
}

/**
 * Returns price series array for requested chart range: '1H' | '1D' | '1W' | '1M'.
 */
export function getChartSeries(market, ticker, range) {
  if (range === '1H') {
    return market.history1H[ticker] || [];
  }
  if (range === '1D') {
    return market.history1D[ticker] || [];
  }
  if (range === '1W') {
    const arr = market.history1M[ticker] || [];
    return arr.slice(-168); // 7 * 24 hours
  }
  return market.history1M[ticker] || [];
}
