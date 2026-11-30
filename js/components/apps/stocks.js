// App 2: Stocks ("BAWSAQ")
// Features: 12 companies, Market/Portfolio/Watchlist tabs, FLIP sorting, swipe-to-watchlist,
// Stock Detail with 1H/1D/1W/1M morphing canvas chart + crosshair + SMA/RSI (Analyst Terminal),
// Insider hint card, keypad + 25/50/75%/Max trading sheet with hold-to-confirm and P/L celebration.

import { t } from '../../data/i18n.js';
import { COMPANIES, COMPANY_MAP } from '../../data/companies.js';
import { calcFeeCents, formatBpsPercent, formatMoney, formatPctChange } from '../../engine/money.js';
import { getChartSeries, getDayChangeRatio, getInsiderHint } from '../../engine/market.js';
import {
  BOARD_SEAT_THRESHOLD_CENTS,
  buyStock,
  cancelLimitOrder,
  closeShortPosition,
  createLimitOrder,
  getBrokerFeeBps,
  getMaxWatchlistSlots,
  getStockOrderTape,
  openShortPosition,
  sellStock,
  toggleWatchlist,
} from '../../engine/economy.js';
import { formatNewsTitle } from '../shell.js';
import { drawSparkline, InteractiveChart } from '../../charts.js';
import { companyLogoSvg, icon } from '../../icons.js';
import { renderEmptyState } from '../overlays.js';
import { renderHoldButton, renderNotEnoughCashHtml, wireHoldButton } from '../sheet.js';
import {
  captureFlipRects,
  flashCell,
  playFlipRects,
  spawnFloatingProfit,
} from '../../motion.js';
import { playCashRegister, playCoinChime, playTap } from '../../audio.js';
import { hapticLight, hapticSuccess } from '../../haptics.js';

export class StocksApp {
  constructor(ctx) {
    this.ctx = ctx;
    this.tab = 'market'; // 'market' | 'portfolio' | 'watchlist'
    this.viewMode = 'list'; // 'list' | 'heatmap'
    this.sortBy = 'change'; // 'name' | 'price' | 'change' | 'holding'
    this.selectedTicker = null;
    this.range = '1H';
    this.chart = null;
    this.prevPrices = {};
  }

  mount(bodyEl, params = {}) {
    this.bodyEl = bodyEl;
    this.selectedTicker = params.ticker || null;
    this._render();
  }

  _render() {
    if (this.selectedTicker) {
      this._renderDetail();
    } else {
      this._renderList();
    }
  }

  _getSortedCompanies(state) {
    let list = [...COMPANIES];
    if (this.tab === 'portfolio') {
      list = list.filter(
        (c) => (state.holdings[c.ticker]?.shares || 0) > 0 || (state.shortPositions?.[c.ticker]?.shares || 0) > 0
      );
    } else if (this.tab === 'watchlist') {
      list = list.filter((c) => state.watchlist.includes(c.ticker));
    }

    list.sort((a, b) => {
      if (this.sortBy === 'name') return a.name.localeCompare(b.name);
      if (this.sortBy === 'price') {
        return (state.market.prices[b.ticker] || 0) - (state.market.prices[a.ticker] || 0);
      }
      if (this.sortBy === 'holding') {
        const pa = state.market.prices[a.ticker] || 0;
        const pb = state.market.prices[b.ticker] || 0;
        const sa = state.shortPositions?.[a.ticker];
        const sb = state.shortPositions?.[b.ticker];
        const va =
          (state.holdings[a.ticker]?.shares || 0) * pa +
          (sa ? Math.max(0, sa.collateralCents + (sa.entryPriceCents - pa) * sa.shares) : 0);
        const vb =
          (state.holdings[b.ticker]?.shares || 0) * pb +
          (sb ? Math.max(0, sb.collateralCents + (sb.entryPriceCents - pb) * sb.shares) : 0);
        return vb - va;
      }
      return Math.abs(getDayChangeRatio(state.market, b.ticker)) - Math.abs(getDayChangeRatio(state.market, a.ticker));
    });

    return list;
  }

  _renderList() {
    const state = this.ctx.getState();
    const lang = state.settings.lang;
    this.chart = null;

    const feeBps = getBrokerFeeBps(state);
    this.ctx.shell.setAppHeader(
      t(lang, 'stocks.title'),
      `<span class="chip num" style="font-size:var(--text-xs)">${formatBpsPercent(feeBps, lang)}</span>`
    );

    const hasInsider = Boolean(state.ownedItems['insider-contact']);
    const hint = hasInsider ? getInsiderHint(state.market) : null;
    const insiderHtml = hasInsider
      ? `
        <div class="glass-card" style="padding:var(--sp-3);display:flex;align-items:center;gap:var(--sp-3)">
          <div style="width:36px;height:36px;border-radius:var(--radius-sm);background:var(--accent-soft);color:var(--accent);display:flex;align-items:center;justify-content:center;flex-shrink:0">
            ${icon('eye', 18)}
          </div>
          <div style="min-width:0;flex:1">
            <div style="font-size:var(--text-xs);font-weight:700;color:var(--accent)">${t(lang, 'stocks.insiderHintTitle')}</div>
            <div id="stocks-insider-text" style="font-size:var(--text-xs);color:var(--text-secondary)">
              ${hint
                ? t(lang, hint.direction > 0 ? 'stocks.insiderHintUp' : 'stocks.insiderHintDown', {
                    target: hint.target === 'BAWSAQ' ? t(lang, 'stocks.marketWide') : hint.target,
                  }) + ` (${t(lang, 'common.inTicks', { n: hint.ticksUntilImpact })})`
                : t(lang, 'stocks.insiderNoData')}
            </div>
          </div>
        </div>
      `
      : '';

    const list = this._getSortedCompanies(state);
    const maxSlots = getMaxWatchlistSlots(state);

    let listHtml = '';
    if (list.length === 0) {
      listHtml =
        this.tab === 'portfolio'
          ? renderEmptyState('empty', t(lang, 'stocks.noHoldings'), t(lang, 'stocks.noHoldingsSub'))
          : renderEmptyState('empty', t(lang, 'stocks.noWatchlist'), t(lang, 'stocks.noWatchlistSub'));
    } else if (this.viewMode === 'heatmap') {
      listHtml = `<div class="heatmap-grid" id="stock-heatmap-grid">${list
        .map((c, idx) => this._renderHeatmapTileHtml(state, c, idx))
        .join('')}</div>`;
    } else {
      listHtml = `<div class="stock-list" id="stock-list-container">${list
        .map((c, idx) => this._renderStockRowHtml(state, c, idx))
        .join('')}</div>`;
    }

    this.bodyEl.innerHTML = `
      <div class="seg-bar" role="tablist">
        <button type="button" class="seg-btn ${this.tab === 'market' ? 'is-active' : ''}" data-tab="market">${t(lang, 'stocks.marketTab')}</button>
        <button type="button" class="seg-btn ${this.tab === 'portfolio' ? 'is-active' : ''}" data-tab="portfolio">${t(lang, 'stocks.portfolioTab')}</button>
        <button type="button" class="seg-btn ${this.tab === 'watchlist' ? 'is-active' : ''}" data-tab="watchlist">${t(lang, 'stocks.watchlistTab')} (${state.watchlist.length}/${maxSlots})</button>
      </div>

      ${insiderHtml}

      <div class="section-header">
        <div style="display:flex;gap:var(--sp-1)">
          <button type="button" class="chip chip-btn tactile ${this.viewMode === 'list' ? 'text-accent' : 'text-muted'}" data-vmode="list">${t(lang, 'stocks.viewList')}</button>
          <button type="button" class="chip chip-btn tactile ${this.viewMode === 'heatmap' ? 'text-accent' : 'text-muted'}" data-vmode="heatmap">${t(lang, 'stocks.viewHeatmap')}</button>
        </div>
        <div style="display:flex;gap:var(--sp-1);overflow-x:auto">
          ${['change', 'price', 'name', 'holding']
            .map((s) => {
              const lblKey =
                s === 'change' ? 'sortChange' : s === 'price' ? 'sortPrice' : s === 'name' ? 'sortName' : 'sortHolding';
              return `<button type="button" class="chip chip-btn tactile ${this.sortBy === s ? 'text-accent' : 'text-muted'}" data-sort="${s}">${t(lang, `stocks.${lblKey}`)}</button>`;
            })
            .join('')}
        </div>
      </div>

      ${listHtml}
    `;

    this.bodyEl.querySelectorAll('[data-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        playTap();
        hapticLight();
        this.tab = btn.dataset.tab;
        this._renderList();
      });
    });

    this.bodyEl.querySelectorAll('[data-vmode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        playTap();
        hapticLight();
        this.viewMode = btn.dataset.vmode;
        this._renderList();
      });
    });

    this.bodyEl.querySelectorAll('[data-sort]').forEach((btn) => {
      btn.addEventListener('click', () => {
        playTap();
        hapticLight();
        const container = document.getElementById('stock-list-container');
        const prevRects = this.viewMode === 'list' ? captureFlipRects(container, '.stock-row-wrap') : null;
        this.sortBy = btn.dataset.sort;
        this._renderList();
        if (prevRects) {
          const newContainer = document.getElementById('stock-list-container');
          playFlipRects(newContainer, '.stock-row-wrap', prevRects);
        }
      });
    });

    if (this.viewMode === 'heatmap') {
      this.bodyEl.querySelectorAll('[data-heat-ticker]').forEach((tile) => {
        tile.addEventListener('click', () => {
          playTap();
          hapticLight();
          this.selectedTicker = tile.dataset.heatTicker;
          this._renderDetail();
        });
      });
    } else {
      this._wireRowInteractions();
      this._drawListSparklines(state);
    }
  }

  _renderHeatmapTileHtml(state, c, idx) {
    const lang = state.settings.lang;
    const price = state.market.prices[c.ticker] || c.startPriceCents;
    const ratio = getDayChangeRatio(state.market, c.ticker);
    const isUp = ratio >= 0;
    const intensity = Math.min(0.42, 0.12 + Math.abs(ratio) * 3.5);
    const bg = isUp
      ? `linear-gradient(155deg, rgba(46, 229, 157, ${intensity.toFixed(2)}), rgba(6, 30, 24, 0.72))`
      : `linear-gradient(155deg, rgba(255, 92, 119, ${intensity.toFixed(2)}), rgba(38, 12, 20, 0.72))`;
    const isWide = idx === 0 && this.tab === 'market';
    return `
      <button type="button" class="heatmap-tile tactile ${isWide ? 'is-wide' : ''} anim-stagger" id="heat-tile-${c.ticker}" data-heat-ticker="${c.ticker}" style="background:${bg};--stagger-i:${Math.min(idx, 11)}">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:4px">
          <span style="font-weight:700;font-size:var(--text-sm)">${c.ticker}</span>
          <span class="num ${isUp ? 'text-pos' : 'text-neg'}" id="heat-pct-${c.ticker}" style="font-size:11px;font-weight:700">${formatPctChange(ratio, lang)}</span>
        </div>
        <div class="text-muted" style="font-size:10px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${c.name}</div>
        <div class="num" id="heat-price-${c.ticker}" style="font-size:var(--text-xs);font-weight:700">${formatMoney(price, lang, { compact: true })}</div>
      </button>
    `;
  }

  _drawListSparklines(state) {
    for (const c of COMPANIES) {
      const canvas = document.getElementById(`spark-${c.ticker}`);
      if (!canvas) continue;
      const hist = state.market.history1H?.[c.ticker] || [];
      const slice = hist.slice(-24);
      const pts = slice.length >= 2 ? slice : [c.startPriceCents, state.market.prices[c.ticker] || c.startPriceCents];
      const isUp = getDayChangeRatio(state.market, c.ticker) >= 0;
      drawSparkline(canvas, pts, isUp ? '#2ee59d' : '#ff5c77');
    }
  }

  _renderStockRowHtml(state, c, idx) {
    const lang = state.settings.lang;
    const price = state.market.prices[c.ticker] || c.startPriceCents;
    const ratio = getDayChangeRatio(state.market, c.ticker);
    const isUp = ratio >= 0;
    const pos = state.holdings[c.ticker];
    const shortPos = state.shortPositions?.[c.ticker];
    const watched = state.watchlist.includes(c.ticker);

    let subText = t(lang, `common.sectors.${c.sector}`);
    if (pos && pos.shares > 0) {
      subText = `${pos.shares} ${t(lang, 'common.shares')} · ${formatMoney(pos.shares * price, lang, { compact: true })}`;
    } else if (shortPos && shortPos.shares > 0) {
      const spnl = (shortPos.entryPriceCents - price) * shortPos.shares;
      subText = `${t(lang, 'stocks.shortBadge')} ${shortPos.shares}× · ${formatMoney(spnl, lang, { signed: true, compact: true })}`;
    }

    this.prevPrices[c.ticker] = price;

    return `
      <div class="stock-row-wrap anim-stagger" data-flip-key="${c.ticker}" style="--stagger-i:${Math.min(idx, 11)}">
        <div class="stock-swipe-bg" aria-hidden="true">${icon('starFilled', 20)}</div>
        <div class="glass-card stock-row tactile" data-ticker="${c.ticker}">
          <div class="stock-left">
            <div class="stock-logo" style="background:radial-gradient(circle at 30% 30%, ${c.color}28, var(--surface-raised));border-color:${c.color}44">${companyLogoSvg(c)}</div>
            <div class="stock-info">
              <div class="stock-ticker-line">
                <span class="stock-ticker">${c.ticker}</span>
                ${shortPos && shortPos.shares > 0 ? `<span class="chip text-warn" style="font-size:9px;padding:1px 5px;min-height:0">${t(lang, 'stocks.shortBadge')}</span>` : ''}
                ${watched ? `<span class="text-warn" aria-hidden="true">${icon('starFilled', 12)}</span>` : ''}
              </div>
              <div class="stock-name" id="sub-${c.ticker}">${c.name} · ${subText}</div>
            </div>
          </div>
          <canvas class="stock-row-spark" id="spark-${c.ticker}" width="52" height="22" aria-hidden="true"></canvas>
          <div class="stock-right">
            <span class="stock-price num" id="price-${c.ticker}">${formatMoney(price, lang)}</span>
            <span class="stock-pct num ${isUp ? 'text-pos' : 'text-neg'}" id="pct-${c.ticker}">
              <span class="dir-arrow ${isUp ? '' : 'is-down'}">${icon('arrowUp', 12)}</span>
              ${formatPctChange(ratio, lang)}
            </span>
          </div>
        </div>
      </div>
    `;
  }

  _wireRowInteractions() {
    this.bodyEl.querySelectorAll('.stock-row').forEach((row) => {
      const ticker = row.dataset.ticker;
      let startX = 0;
      let dx = 0;
      let swiping = false;

      row.addEventListener('pointerdown', (e) => {
        startX = e.clientX;
        dx = 0;
        swiping = false;
      });

      row.addEventListener('pointermove', (e) => {
        const diff = e.clientX - startX;
        if (Math.abs(diff) > 10 && diff < 0) {
          swiping = true;
          dx = Math.max(-72, diff);
          row.style.transform = `translate3d(${dx}px, 0, 0)`;
        }
      });

      row.addEventListener('pointerup', () => {
        if (swiping) {
          row.style.transform = '';
          if (dx <= -42) {
            this._handleToggleWatchlist(ticker);
          }
          swiping = false;
          return;
        }
        playTap();
        hapticLight();
        this.selectedTicker = ticker;
        this._renderDetail();
      });

      row.addEventListener('pointercancel', () => {
        row.style.transform = '';
        swiping = false;
      });
    });
  }

  _handleToggleWatchlist(ticker) {
    const state = this.ctx.getState();
    const lang = state.settings.lang;
    const res = toggleWatchlist(state, ticker);
    if (!res.ok) {
      this.ctx.sheet.open(`
        <div class="state-card">
          <div class="text-warn" style="font-weight:700">${t(lang, 'stocks.watchlistFull', { max: res.max })}</div>
          <button type="button" class="btn btn-ghost tactile" id="wl-close-btn">${t(lang, 'common.close')}</button>
        </div>
      `, {
        onMount: (el) => el.querySelector('#wl-close-btn')?.addEventListener('click', () => this.ctx.sheet.close()),
      });
      return;
    }
    hapticLight();
    this.ctx.persist();
    this._render();
  }

  _renderDetail() {
    const state = this.ctx.getState();
    const lang = state.settings.lang;
    const c = COMPANY_MAP[this.selectedTicker];
    if (!c) {
      this.selectedTicker = null;
      this._renderList();
      return;
    }

    const price = state.market.prices[c.ticker];
    const ratio = getDayChangeRatio(state.market, c.ticker);
    const isUp = ratio >= 0;
    const watched = state.watchlist.includes(c.ticker);
    const hasAnalyst = Boolean(state.ownedItems['analyst-terminal']);
    const pos = state.holdings[c.ticker];
    const shortPos = (state.shortPositions || {})[c.ticker];
    const avgCost = pos && pos.shares > 0 ? Math.round(pos.totalCostCents / pos.shares) : 0;
    const unrealized = pos && pos.shares > 0 ? pos.shares * price - pos.totalCostCents : 0;
    const shortUnrealized =
      shortPos && shortPos.shares > 0 ? (shortPos.entryPriceCents - price) * shortPos.shares : 0;

    this.ctx.shell.setAppHeader(
      `${c.ticker} · ${c.name}`,
      `<button type="button" class="app-back-btn tactile ${watched ? 'text-warn' : 'text-muted'}" id="detail-watch-btn" aria-label="Watchlist">
        ${icon(watched ? 'starFilled' : 'star', 20)}
      </button>`
    );

    const series = getChartSeries(state.market, c.ticker, this.range);
    const { bullPct, bearPct } = this._calcMomentum1H(state.market, c.ticker);
    const curTick = state.market.tickIndex || 0;
    const catalyst = (state.market.news || []).find(
      (n) =>
        curTick < n.impactEndTick &&
        ((n.affectedTickers || []).includes(c.ticker) || (n.targetSectors || []).includes(c.sector))
    );
    const orderTape = getStockOrderTape(state, c.ticker);

    this.bodyEl.innerHTML = `
      <div style="display:flex;align-items:center;justify-content:space-between;gap:var(--sp-2)">
        <button type="button" class="chip chip-btn tactile" id="detail-back-list">
          ${icon('back', 14)}<span>${t(lang, 'stocks.marketTab')}</span>
        </button>
        <span class="text-muted" style="font-size:var(--text-xs)">${t(lang, `common.sectors.${c.sector}`)}</span>
      </div>

      ${
        catalyst
          ? `<button type="button" class="glass-card tactile catalyst-banner" id="detail-catalyst-btn">
              <div style="display:flex;align-items:center;justify-content:space-between;gap:var(--sp-2);width:100%">
                <span class="chip text-warn" style="font-size:10px;padding:2px 8px">${t(lang, 'stocks.liveCatalyst')}</span>
                <span class="num text-muted" id="detail-catalyst-status" style="font-size:10px">${curTick < catalyst.impactStartTick ? t(lang, 'common.inTicks', { n: catalyst.impactStartTick - curTick }) : t(lang, 'news.activeNow')}</span>
              </div>
              <div style="font-size:var(--text-xs);font-weight:700;text-align:left;line-height:1.35">${formatNewsTitle(catalyst, lang)}</div>
            </button>`
          : ''
      }

      <div class="glass-card-raised" style="padding:var(--sp-4);display:flex;align-items:center;justify-content:space-between">
        <div style="display:flex;align-items:center;gap:var(--sp-3)">
          <div class="stock-logo" style="width:48px;height:48px;background:var(--surface-raised)">${companyLogoSvg(c)}</div>
          <div>
            <div class="big-num" id="detail-price" style="font-size:var(--text-2xl)">${formatMoney(price, lang)}</div>
            <div class="num ${isUp ? 'text-pos' : 'text-neg'}" id="detail-pct" style="font-size:var(--text-sm);font-weight:700">
              ${formatPctChange(ratio, lang)}
            </div>
          </div>
        </div>
        ${hasAnalyst ? `<div class="metric-box" style="align-items:flex-end"><span class="widget-label">${t(lang, 'stocks.analystRsi')}</span><span class="num" id="detail-rsi" style="font-weight:700">--</span></div>` : ''}
      </div>

      <div class="glass-card chart-card">
        <div class="seg-bar">
          ${['1H', '1D', '1W', '1M']
            .map((r) => `<button type="button" class="seg-btn ${this.range === r ? 'is-active' : ''}" data-range="${r}">${r}</button>`)
            .join('')}
        </div>
        <div class="chart-canvas-wrap">
          <canvas class="chart-canvas" id="stock-detail-canvas"></canvas>
          <div class="chart-tooltip num" id="stock-detail-tooltip"></div>
        </div>
        ${hasAnalyst ? `<div class="text-warn" style="font-size:var(--text-xs)">● ${t(lang, 'stocks.analystSma')}</div>` : ''}
      </div>

      ${pos && pos.shares > 0
        ? (() => {
            const stakeVal = pos.shares * price;
            const isBoard = stakeVal >= BOARD_SEAT_THRESHOLD_CENTS;
            const boardPct = Math.min(100, Math.round((stakeVal / BOARD_SEAT_THRESHOLD_CENTS) * 100));
            return `
        <div class="glass-card" style="padding:var(--sp-3);display:flex;flex-direction:column;gap:var(--sp-2)">
          <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:var(--sp-2)">
            <div>
              <div class="widget-label">${t(lang, 'common.shares')}</div>
              <div class="num" id="detail-shares" style="font-weight:700">${pos.shares}</div>
            </div>
            <div>
              <div class="widget-label">${t(lang, 'stocks.avgCost')}</div>
              <div class="num" style="font-weight:700">${formatMoney(avgCost, lang)}</div>
            </div>
            <div>
              <div class="widget-label">${t(lang, 'stocks.unrealizedPl')}</div>
              <div class="num ${unrealized >= 0 ? 'text-pos' : 'text-neg'}" id="detail-unrealized" style="font-weight:700">${formatMoney(unrealized, lang, { signed: true, compact: true })}</div>
            </div>
          </div>
          <div id="detail-board-goal" style="padding-top:var(--sp-1);border-top:1px solid var(--border);font-size:11px;font-weight:700" class="${isBoard ? 'text-warn' : 'text-muted'}">
            ${isBoard ? `★ ${t(lang, 'stocks.boardMember')}` : t(lang, 'stocks.boardGoal', { pct: boardPct })}
          </div>
        </div>
      `;
          })()
        : ''}

      ${shortPos && shortPos.shares > 0
        ? `
        <div class="glass-card" style="padding:var(--sp-3);display:flex;flex-direction:column;gap:var(--sp-2);border-color:rgba(255,184,77,0.4)">
          <div style="display:flex;justify-content:space-between;align-items:center">
            <span class="text-warn" style="font-size:var(--text-xs);font-weight:700">▼ ${t(lang, 'stocks.shortActive')}</span>
            <button type="button" class="chip chip-btn tactile text-pos" id="open-cover-btn" style="min-height:28px;font-size:11px">${t(lang, 'stocks.coverBtn')}</button>
          </div>
          <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:var(--sp-2)">
            <div>
              <div class="widget-label">${t(lang, 'common.shares')}</div>
              <div class="num" style="font-weight:700">${shortPos.shares}</div>
            </div>
            <div>
              <div class="widget-label">${t(lang, 'stocks.shortEntry')}</div>
              <div class="num" style="font-weight:700">${formatMoney(shortPos.entryPriceCents, lang)}</div>
            </div>
            <div>
              <div class="widget-label">${t(lang, 'stocks.unrealizedPl')}</div>
              <div class="num ${shortUnrealized >= 0 ? 'text-pos' : 'text-neg'}" id="detail-short-pl" style="font-weight:700">${formatMoney(shortUnrealized, lang, { signed: true, compact: true })}</div>
            </div>
          </div>
        </div>
      `
        : ''}

      <div class="glass-card momentum-box">
        <div style="display:flex;justify-content:space-between;align-items:center;font-size:var(--text-xs)">
          <span class="text-pos num" id="momentum-bull-lbl" style="font-weight:700">${t(lang, 'stocks.bullish')} ${bullPct}%</span>
          <span class="widget-label">${t(lang, 'stocks.momentum')}</span>
          <span class="text-neg num" id="momentum-bear-lbl" style="font-weight:700">${bearPct}% ${t(lang, 'stocks.bearish')}</span>
        </div>
        <div class="momentum-track">
          <div class="momentum-pos" id="momentum-pos-bar" style="flex:${Math.max(4, bullPct)}"></div>
          <div class="momentum-neg" id="momentum-neg-bar" style="flex:${Math.max(4, bearPct)}"></div>
        </div>
      </div>

      <div class="metric-grid-2">
        <button type="button" class="btn btn-positive tactile" id="open-buy-btn">${t(lang, 'common.buy')}</button>
        <button type="button" class="btn btn-negative tactile" id="open-sell-btn" ${!pos || pos.shares === 0 ? 'disabled' : ''}>${t(lang, 'common.sell')}</button>
      </div>
      <button type="button" class="btn btn-ghost tactile" id="open-short-btn" style="border-color:rgba(255,184,77,0.42);color:var(--warning)">
        ${icon('arrowDown', 16)}<span>${t(lang, 'stocks.shortBtn')}</span>
      </button>

      <div class="glass-card" style="padding:var(--sp-3);display:flex;flex-direction:column;gap:var(--sp-2)">
        <div class="section-header">
          <span class="section-title">${t(lang, 'stocks.limitOrders')}</span>
          <button type="button" class="chip chip-btn tactile text-accent-2" id="open-limit-btn">${t(lang, 'stocks.newLimitOrder')}</button>
        </div>
        ${this._renderTickerOrdersHtml(state, c.ticker, lang)}
      </div>

      <div class="glass-card" style="padding:var(--sp-3);display:flex;flex-direction:column;gap:var(--sp-2)">
        <div class="section-header">
          <span class="section-title">${t(lang, 'stocks.orderTape')}</span>
          <span class="chip text-accent-2" style="font-size:10px">LIVE</span>
        </div>
        <div class="tape-list" id="detail-order-tape">
          ${this._renderOrderTapeRowsHtml(orderTape, lang)}
        </div>
      </div>
    `;

    const canvas = document.getElementById('stock-detail-canvas');
    const tooltip = document.getElementById('stock-detail-tooltip');
    this.chart = new InteractiveChart(canvas, tooltip, {
      lang,
      accentColor: isUp ? '#2ee59d' : '#ff5c77',
      showSma: hasAnalyst,
      avgCostCents: avgCost,
    });
    this.chart.setData(series, [], { animateDraw: true });
    this._updateRsi();

    document.getElementById('detail-watch-btn')?.addEventListener('click', () => this._handleToggleWatchlist(c.ticker));
    document.getElementById('detail-catalyst-btn')?.addEventListener('click', () => {
      playTap();
      hapticLight();
      this.ctx.shell.openApp('news');
    });
    document.getElementById('detail-back-list')?.addEventListener('click', () => {
      playTap();
      this.selectedTicker = null;
      this._renderList();
    });

    this.bodyEl.querySelectorAll('[data-range]').forEach((btn) => {
      btn.addEventListener('click', () => {
        playTap();
        hapticLight();
        this.range = btn.dataset.range;
        this.bodyEl.querySelectorAll('[data-range]').forEach((b) => b.classList.toggle('is-active', b === btn));
        const nextSeries = getChartSeries(this.ctx.getState().market, c.ticker, this.range);
        this.chart.setData(nextSeries, [], { morph: true });
        this._updateRsi();
      });
    });

    document.getElementById('open-buy-btn')?.addEventListener('click', () => this._openTradeSheet(c, 'buy'));
    document.getElementById('open-sell-btn')?.addEventListener('click', () => this._openTradeSheet(c, 'sell'));
    document.getElementById('open-short-btn')?.addEventListener('click', () => this._openTradeSheet(c, 'short'));
    document.getElementById('open-cover-btn')?.addEventListener('click', () => this._openTradeSheet(c, 'cover'));
    document.getElementById('open-limit-btn')?.addEventListener('click', () => this._openLimitOrderSheet(c));
    this.bodyEl.querySelectorAll('[data-cancel-order]').forEach((btn) => {
      btn.addEventListener('click', () => {
        playTap();
        hapticLight();
        cancelLimitOrder(state, btn.dataset.cancelOrder);
        this.ctx.persist();
        this._renderDetail();
      });
    });
  }

  _renderTickerOrdersHtml(state, ticker, lang) {
    const orders = (state.limitOrders || []).filter((o) => o.ticker === ticker);
    if (orders.length === 0) {
      return `<div class="text-muted" style="font-size:var(--text-xs)">${t(lang, 'stocks.noOrders')}</div>`;
    }
    return orders
      .map((o) => {
        const condTxt = o.condition === 'gte' ? t(lang, 'stocks.triggerAbove') : t(lang, 'stocks.triggerBelow');
        return `
          <div class="glass-card order-row">
            <div>
              <div style="font-size:var(--text-xs);font-weight:700" class="${o.side === 'buy' ? 'text-pos' : 'text-neg'}">
                ${o.side === 'buy' ? t(lang, 'common.buy') : t(lang, 'common.sell')} · ${o.shares}×
              </div>
              <div class="text-muted num" style="font-size:11px">${condTxt} ${formatMoney(o.targetPriceCents, lang)}</div>
            </div>
            <button type="button" class="chip chip-btn tactile text-neg" data-cancel-order="${o.id}">${t(lang, 'stocks.cancelOrder')}</button>
          </div>
        `;
      })
      .join('');
  }

  _renderOrderTapeRowsHtml(prints, lang) {
    return prints
      .map(
        (p) => `
          <div class="tape-row num">
            <span class="tape-side ${p.side === 'BUY' ? 'text-pos' : 'text-neg'}">${p.side}</span>
            <span class="text-primary">${p.shares}×</span>
            <span class="text-muted">${formatMoney(p.priceCents, lang)}</span>
            <span class="tape-handle text-muted">${p.handle}</span>
          </div>
        `
      )
      .join('');
  }

  _openLimitOrderSheet(company) {
    const state = this.ctx.getState();
    const lang = state.settings.lang;
    const price = state.market.prices[company.ticker];
    const ownedShares = state.holdings[company.ticker]?.shares || 0;

    let orderMode = 'buy_limit'; // 'buy_limit' | 'take_profit' | 'stop_loss'
    let targetCents = Math.max(100, Math.round(price * 0.95));
    let shares = Math.max(1, ownedShares > 0 ? Math.min(ownedShares, 5) : Math.max(1, Math.floor(state.cashCents / Math.max(100, price * 4))));

    const renderBody = () => {
      const isBuy = orderMode === 'buy_limit';
      const condition = orderMode === 'take_profit' ? 'gte' : 'lte';
      const maxOwnedFail = !isBuy && shares > ownedShares;

      return `
        <div style="display:flex;align-items:center;justify-content:space-between">
          <h3 style="margin:0;font-size:var(--text-lg)">${company.ticker} · ${t(lang, 'stocks.limitOrders')}</h3>
          <span class="num text-muted" style="font-size:var(--text-sm)">${formatMoney(price, lang)}</span>
        </div>

        <div class="seg-bar">
          <button type="button" class="seg-btn ${orderMode === 'buy_limit' ? 'is-active' : ''}" data-omode="buy_limit">${t(lang, 'stocks.limitBuy')}</button>
          <button type="button" class="seg-btn ${orderMode === 'take_profit' ? 'is-active' : ''}" data-omode="take_profit">${t(lang, 'stocks.takeProfit')}</button>
          <button type="button" class="seg-btn ${orderMode === 'stop_loss' ? 'is-active' : ''}" data-omode="stop_loss">${t(lang, 'stocks.stopLoss')}</button>
        </div>

        <div class="glass-card" style="padding:var(--sp-3);display:flex;flex-direction:column;gap:var(--sp-2)">
          <div style="display:flex;justify-content:space-between;align-items:center">
            <span class="text-muted" style="font-size:var(--text-xs)">${t(lang, 'stocks.targetPrice')} (${condition === 'gte' ? '≥' : '≤'})</span>
            <span class="num" style="font-weight:700;font-size:var(--text-lg)">${formatMoney(targetCents, lang)}</span>
          </div>
          <div class="preset-row">
            <button type="button" class="btn btn-ghost tactile" data-tpct="0.90">-10%</button>
            <button type="button" class="btn btn-ghost tactile" data-tpct="0.95">-5%</button>
            <button type="button" class="btn btn-ghost tactile" data-tpct="1.05">+5%</button>
            <button type="button" class="btn btn-ghost tactile" data-tpct="1.15">+15%</button>
          </div>
        </div>

        <div class="glass-card" style="padding:var(--sp-3);display:flex;justify-content:space-between;align-items:center;gap:var(--sp-2)">
          <span class="text-muted" style="font-size:var(--text-xs)">${t(lang, 'stocks.qty')}</span>
          <div style="display:flex;align-items:center;gap:var(--sp-2)">
            <button type="button" class="chip chip-btn tactile" data-qadj="-5">-5</button>
            <button type="button" class="chip chip-btn tactile" data-qadj="-1">-1</button>
            <span class="num" style="font-weight:700;min-width:34px;text-align:center">${shares}</span>
            <button type="button" class="chip chip-btn tactile" data-qadj="1">+1</button>
            <button type="button" class="chip chip-btn tactile" data-qadj="5">+5</button>
          </div>
        </div>

        ${maxOwnedFail ? `<div class="text-neg" style="font-size:var(--text-xs)">${t(lang, 'stocks.insufficientShares')}</div>` : ''}

        <button type="button" class="btn btn-primary tactile" id="confirm-limit-order" ${maxOwnedFail || shares <= 0 ? 'disabled' : ''}>
          ${t(lang, 'stocks.placeOrder')}
        </button>
      `;
    };

    const bind = (el) => {
      el.querySelectorAll('[data-omode]').forEach((btn) => {
        btn.addEventListener('click', () => {
          playTap();
          orderMode = btn.dataset.omode;
          targetCents = Math.max(
            100,
            Math.round(price * (orderMode === 'take_profit' ? 1.1 : 0.95))
          );
          el.innerHTML = renderBody();
          bind(el);
        });
      });

      el.querySelectorAll('[data-tpct]').forEach((btn) => {
        btn.addEventListener('click', () => {
          playTap();
          targetCents = Math.max(100, Math.round(price * Number(btn.dataset.tpct)));
          el.innerHTML = renderBody();
          bind(el);
        });
      });

      el.querySelectorAll('[data-qadj]').forEach((btn) => {
        btn.addEventListener('click', () => {
          playTap();
          shares = Math.max(1, shares + Number(btn.dataset.qadj));
          el.innerHTML = renderBody();
          bind(el);
        });
      });

      el.querySelector('#confirm-limit-order')?.addEventListener('click', () => {
        const side = orderMode === 'buy_limit' ? 'buy' : 'sell';
        const condition = orderMode === 'take_profit' ? 'gte' : 'lte';
        const res = createLimitOrder(
          state,
          { ticker: company.ticker, side, shares, targetPriceCents: targetCents, condition },
          Date.now()
        );
        if (!res.ok) return;
        playTap();
        hapticSuccess();
        this.ctx.sheet.close();
        this.ctx.persist();
        this._renderDetail();
      });
    };

    this.ctx.sheet.open(renderBody(), { onMount: bind });
  }

  _calcMomentum1H(market, ticker) {
    const hist = market.history1H?.[ticker] || [];
    const slice = hist.slice(-60);
    let bull = 0;
    let bear = 0;
    for (let i = 1; i < slice.length; i++) {
      if (slice[i] >= slice[i - 1]) bull++;
      else bear++;
    }
    const total = bull + bear;
    const bullPct = total > 0 ? Math.round((bull / total) * 100) : 50;
    return { bullPct, bearPct: 100 - bullPct };
  }

  _updateRsi() {
    const rsiEl = document.getElementById('detail-rsi');
    if (!rsiEl || !this.chart) return;
    const rsi = this.chart.getLatestRSI();
    rsiEl.textContent = rsi === null ? '--' : rsi.toFixed(1);
  }

  _openTradeSheet(company, mode) {
    const state = this.ctx.getState();
    const lang = state.settings.lang;
    const price = state.market.prices[company.ticker];
    const feeBps = getBrokerFeeBps(state);
    const ownedShares = state.holdings[company.ticker]?.shares || 0;
    const shortPos = (state.shortPositions || {})[company.ticker];
    const shortShares = shortPos?.shares || 0;
    const maxAffordable = Math.floor((state.cashCents * 10000) / Math.max(1, price * (10000 + feeBps)));

    const isCashSpend = mode === 'buy' || mode === 'short';
    const maxQty = isCashSpend ? Math.max(0, maxAffordable) : mode === 'cover' ? shortShares : ownedShares;

    let qtyStr = maxQty > 0 ? '1' : '0';

    const titleKey =
      mode === 'buy'
        ? 'stocks.buyTitle'
        : mode === 'sell'
          ? 'stocks.sellTitle'
          : mode === 'short'
            ? 'stocks.shortTitle'
            : 'stocks.coverTitle';
    const summaryKey =
      mode === 'buy'
        ? 'stocks.estCost'
        : mode === 'sell'
          ? 'stocks.estProceeds'
          : mode === 'short'
            ? 'stocks.estLock'
            : 'stocks.estCover';
    const actionLabel =
      mode === 'buy'
        ? t(lang, 'common.buy')
        : mode === 'sell'
          ? t(lang, 'common.sell')
          : mode === 'short'
            ? t(lang, 'stocks.shortBtn')
            : t(lang, 'stocks.coverBtn');
    const btnCls = mode === 'buy' || mode === 'cover' ? 'btn-positive' : 'btn-negative';

    const renderSheetBody = () => {
      const qty = Math.max(0, parseInt(qtyStr || '0', 10) || 0);
      const gross = qty * price;
      let fee = calcFeeCents(gross, feeBps);
      let total = 0;
      if (isCashSpend) {
        total = gross + fee;
      } else if (mode === 'sell') {
        total = Math.max(0, gross - fee);
      } else {
        const colRel =
          shortShares > 0
            ? qty === shortShares
              ? shortPos.collateralCents
              : Math.round((shortPos.collateralCents * Math.min(qty, shortShares)) / shortShares)
            : 0;
        const grossReturn = Math.max(0, colRel + (qty * (shortPos?.entryPriceCents || price) - gross));
        fee = Math.min(grossReturn, fee);
        total = Math.max(0, grossReturn - fee);
      }

      const balAfter = isCashSpend ? state.cashCents - total : state.cashCents + total;
      const insufficient = isCashSpend ? total > state.cashCents : qty > maxQty;

      return `
        <div style="display:flex;align-items:center;justify-content:space-between">
          <h3 style="margin:0;font-size:var(--text-lg)">${t(lang, titleKey, { ticker: company.ticker })}</h3>
          <span class="num text-muted" style="font-size:var(--text-sm)">${formatMoney(price, lang)}</span>
        </div>

        <div class="glass-card" style="padding:var(--sp-3);display:flex;justify-content:space-between;align-items:center">
          <span class="text-muted" style="font-size:var(--text-sm)">${t(lang, 'stocks.qty')}</span>
          <span class="big-num" id="trade-qty-display" style="font-size:var(--text-2xl)">${qty}</span>
        </div>

        <div class="preset-row">
          <button type="button" class="btn btn-ghost tactile" data-pct="0.25">25%</button>
          <button type="button" class="btn btn-ghost tactile" data-pct="0.5">50%</button>
          <button type="button" class="btn btn-ghost tactile" data-pct="0.75">75%</button>
          <button type="button" class="btn btn-ghost tactile" data-pct="1">${t(lang, 'stocks.max')}</button>
        </div>

        <div class="keypad-grid">
          ${['1', '2', '3', '4', '5', '6', '7', '8', '9', 'C', '0', 'del']
            .map((k) => `<button type="button" class="keypad-key tactile" data-key="${k}">${k === 'del' ? icon('backspace', 18) : k}</button>`)
            .join('')}
        </div>

        <div class="glass-card" style="padding:var(--sp-3);display:flex;flex-direction:column;gap:var(--sp-1);font-size:var(--text-xs)">
          <div style="display:flex;justify-content:space-between"><span class="text-muted">${t(lang, 'stocks.brokerFee')} (${formatBpsPercent(feeBps, lang)})</span><span class="num">${formatMoney(fee, lang)}</span></div>
          <div style="display:flex;justify-content:space-between;font-weight:700;font-size:var(--text-sm)"><span>${t(lang, summaryKey)}</span><span class="num">${formatMoney(total, lang)}</span></div>
          <div style="display:flex;justify-content:space-between"><span class="text-muted">${t(lang, 'common.balanceAfter')}</span><span class="num ${balAfter < 0 ? 'text-neg' : ''}">${formatMoney(balAfter, lang)}</span></div>
        </div>

        ${insufficient && qty > 0 && isCashSpend
          ? renderNotEnoughCashHtml(lang, formatMoney(Math.max(0, total - state.cashCents), lang))
          : ''}

        ${renderHoldButton(
          'confirm-trade-btn',
          `${actionLabel} · ${t(lang, 'common.holdToConfirm')}`,
          btnCls,
          qty <= 0 || insufficient
        )}
      `;
    };

    const mountHandlers = (sheetEl) => {
      sheetEl.querySelectorAll('[data-pct]').forEach((btn) => {
        btn.addEventListener('click', () => {
          playTap();
          hapticLight();
          const pct = Number(btn.dataset.pct);
          const q = Math.max(0, Math.floor(maxQty * pct));
          qtyStr = String(q);
          sheetEl.innerHTML = renderSheetBody();
          mountHandlers(sheetEl);
        });
      });

      sheetEl.querySelectorAll('[data-key]').forEach((btn) => {
        btn.addEventListener('click', () => {
          playTap();
          hapticLight();
          const k = btn.dataset.key;
          if (k === 'C') qtyStr = '0';
          else if (k === 'del') qtyStr = qtyStr.length > 1 ? qtyStr.slice(0, -1) : '0';
          else qtyStr = qtyStr === '0' ? k : (qtyStr + k).slice(0, 7);
          sheetEl.innerHTML = renderSheetBody();
          mountHandlers(sheetEl);
        });
      });

      const confirmBtn = sheetEl.querySelector('#confirm-trade-btn');
      wireHoldButton(confirmBtn, {
        onConfirm: (btn) => {
          const qty = parseInt(qtyStr, 10) || 0;
          const now = Date.now();
          let res;
          if (mode === 'buy') res = buyStock(state, company.ticker, qty, now);
          else if (mode === 'sell') res = sellStock(state, company.ticker, qty, now);
          else if (mode === 'short') res = openShortPosition(state, company.ticker, qty, now);
          else res = closeShortPosition(state, company.ticker, qty, now);

          if (!res.ok) return;

          if (isCashSpend) {
            playCashRegister();
            hapticSuccess();
            this.ctx.fx.burstAtElement(btn, mode === 'short' ? ['#fbbf24', '#ff5c77'] : ['#00e5c3', '#ff4d8d', '#fbbf24'], 24);
          } else {
            if (res.realizedProfitCents > 0) {
              playCoinChime();
              hapticSuccess();
              spawnFloatingProfit(
                this.ctx.shell.phoneFrame,
                btn,
                `+${formatMoney(res.realizedProfitCents, lang, { compact: true })}`
              );
              this.ctx.fx.burstAtElement(btn, ['#2ee59d', '#fbbf24'], 28);
            } else {
              playCashRegister();
              hapticLight();
            }
          }

          this.ctx.sheet.close();
          this.ctx.persist();
          this.ctx.handleProgression(res);
          this._renderDetail();
        },
      });
    };

    this.ctx.sheet.open(renderSheetBody(), { onMount: mountHandlers });
  }

  refresh() {
    if (!this.bodyEl) return;
    const state = this.ctx.getState();
    const lang = state.settings.lang;

    if (this.selectedTicker) {
      const c = COMPANY_MAP[this.selectedTicker];
      if (!c) return;
      const pos = state.holdings[c.ticker];
      const renderedShares = Number(document.getElementById('detail-shares')?.textContent || '0');
      if ((pos?.shares || 0) !== renderedShares) {
        this._renderDetail();
        return;
      }

      const price = state.market.prices[c.ticker];
      const ratio = getDayChangeRatio(state.market, c.ticker);
      const isUp = ratio >= 0;
      const pEl = document.getElementById('detail-price');
      const pctEl = document.getElementById('detail-pct');
      if (pEl) pEl.textContent = formatMoney(price, lang);
      if (pctEl) {
        pctEl.className = `num ${isUp ? 'text-pos' : 'text-neg'}`;
        pctEl.textContent = formatPctChange(ratio, lang);
      }

      if (pos && pos.shares > 0) {
        const unrealized = (price - pos.avgCostCents) * pos.shares;
        const uEl = document.getElementById('detail-unrealized');
        if (uEl) {
          uEl.className = `num ${unrealized >= 0 ? 'text-pos' : 'text-neg'}`;
          uEl.textContent = formatMoney(unrealized, lang, { signed: true, compact: true });
        }
        const stakeVal = pos.shares * price;
        const isBoard = stakeVal >= BOARD_SEAT_THRESHOLD_CENTS;
        const boardPct = Math.min(100, Math.round((stakeVal / BOARD_SEAT_THRESHOLD_CENTS) * 100));
        const bEl = document.getElementById('detail-board-goal');
        if (bEl) {
          bEl.className = isBoard ? 'text-warn' : 'text-muted';
          bEl.textContent = isBoard ? `★ ${t(lang, 'stocks.boardMember')}` : t(lang, 'stocks.boardGoal', { pct: boardPct });
        }
      }

      const sp = (state.shortPositions || {})[c.ticker];
      const splEl = document.getElementById('detail-short-pl');
      if (sp && splEl) {
        const spnl = (sp.entryPriceCents - price) * sp.shares;
        splEl.className = `num ${spnl >= 0 ? 'text-pos' : 'text-neg'}`;
        splEl.textContent = formatMoney(spnl, lang, { signed: true, compact: true });
      }

      const curTick = state.market.tickIndex || 0;
      const catalyst = (state.market.news || []).find(
        (n) =>
          curTick < n.impactEndTick &&
          ((n.affectedTickers || []).includes(c.ticker) || (n.targetSectors || []).includes(c.sector))
      );
      const catEl = document.getElementById('detail-catalyst-status');
      if (catEl && catalyst) {
        catEl.textContent =
          curTick < catalyst.impactStartTick
            ? t(lang, 'common.inTicks', { n: catalyst.impactStartTick - curTick })
            : t(lang, 'news.activeNow');
      } else if (Boolean(catEl) !== Boolean(catalyst)) {
        this._renderDetail();
        return;
      }

      if (this.chart) {
        this.chart.setData(getChartSeries(state.market, c.ticker, this.range), [], {
          color: isUp ? '#2ee59d' : '#ff5c77',
        });
        this._updateRsi();
      }
      const { bullPct, bearPct } = this._calcMomentum1H(state.market, c.ticker);
      const bullLbl = document.getElementById('momentum-bull-lbl');
      const bearLbl = document.getElementById('momentum-bear-lbl');
      const posBar = document.getElementById('momentum-pos-bar');
      const negBar = document.getElementById('momentum-neg-bar');
      if (bullLbl) bullLbl.textContent = `${t(lang, 'stocks.bullish')} ${bullPct}%`;
      if (bearLbl) bearLbl.textContent = `${bearPct}% ${t(lang, 'stocks.bearish')}`;
      if (posBar) posBar.style.flex = String(Math.max(4, bullPct));
      if (negBar) negBar.style.flex = String(Math.max(4, bearPct));
      const tapeEl = document.getElementById('detail-order-tape');
      if (tapeEl) {
        tapeEl.innerHTML = this._renderOrderTapeRowsHtml(getStockOrderTape(state, c.ticker), lang);
      }
      return;
    }

    const insiderTextEl = document.getElementById('stocks-insider-text');
    if (insiderTextEl) {
      const hint = getInsiderHint(state.market);
      insiderTextEl.textContent = hint
        ? t(lang, hint.direction > 0 ? 'stocks.insiderHintUp' : 'stocks.insiderHintDown', {
            target: hint.target === 'BAWSAQ' ? t(lang, 'stocks.marketWide') : hint.target,
          }) + ` (${t(lang, 'common.inTicks', { n: hint.ticksUntilImpact })})`
        : t(lang, 'stocks.insiderNoData');
    }

    if (this.tab === 'portfolio') {
      const expectedCount = this._getSortedCompanies(state).length;
      const renderedCount = this.bodyEl.querySelectorAll('.stock-row, .heatmap-tile').length;
      if (expectedCount !== renderedCount) {
        this._renderList();
        return;
      }
    }

    if (this.viewMode === 'heatmap') {
      for (const c of COMPANIES) {
        const newP = state.market.prices[c.ticker];
        const oldP = this.prevPrices[c.ticker];
        const ratio = getDayChangeRatio(state.market, c.ticker);
        const isUp = ratio >= 0;
        const tileEl = document.getElementById(`heat-tile-${c.ticker}`);
        const priceEl = document.getElementById(`heat-price-${c.ticker}`);
        const pctEl = document.getElementById(`heat-pct-${c.ticker}`);
        if (tileEl) {
          const intensity = Math.min(0.42, 0.12 + Math.abs(ratio) * 3.5);
          tileEl.style.background = isUp
            ? `linear-gradient(155deg, rgba(46, 229, 157, ${intensity.toFixed(2)}), rgba(6, 30, 24, 0.72))`
            : `linear-gradient(155deg, rgba(255, 92, 119, ${intensity.toFixed(2)}), rgba(38, 12, 20, 0.72))`;
        }
        if (priceEl) priceEl.textContent = formatMoney(newP, lang, { compact: true });
        if (pctEl) {
          pctEl.className = `num ${isUp ? 'text-pos' : 'text-neg'}`;
          pctEl.textContent = formatPctChange(ratio, lang);
        }
        if (oldP !== undefined && oldP !== newP && tileEl) {
          flashCell(tileEl, newP > oldP);
        }
        this.prevPrices[c.ticker] = newP;
      }
      return;
    }

    for (const c of COMPANIES) {
      const newP = state.market.prices[c.ticker];
      const oldP = this.prevPrices[c.ticker];
      const priceEl = document.getElementById(`price-${c.ticker}`);
      const pctEl = document.getElementById(`pct-${c.ticker}`);
      const subEl = document.getElementById(`sub-${c.ticker}`);
      if (priceEl) priceEl.textContent = formatMoney(newP, lang);
      if (pctEl) {
        const ratio = getDayChangeRatio(state.market, c.ticker);
        const isUp = ratio >= 0;
        pctEl.className = `stock-pct num ${isUp ? 'text-pos' : 'text-neg'}`;
        pctEl.innerHTML = `<span class="dir-arrow ${isUp ? '' : 'is-down'}">${icon('arrowUp', 12)}</span>${formatPctChange(ratio, lang)}`;
      }
      if (subEl) {
        const pos = state.holdings[c.ticker];
        const shortPos = state.shortPositions?.[c.ticker];
        let subText = t(lang, `common.sectors.${c.sector}`);
        if (pos && pos.shares > 0) {
          subText = `${pos.shares} ${t(lang, 'common.shares')} · ${formatMoney(pos.shares * newP, lang, { compact: true })}`;
        } else if (shortPos && shortPos.shares > 0) {
          const spnl = (shortPos.entryPriceCents - newP) * shortPos.shares;
          subText = `${t(lang, 'stocks.shortBadge')} ${shortPos.shares}× · ${formatMoney(spnl, lang, { signed: true, compact: true })}`;
        }
        subEl.textContent = `${c.name} · ${subText}`;
      }
      if (oldP !== undefined && oldP !== newP) {
        const row = this.bodyEl.querySelector(`.stock-row[data-ticker="${c.ticker}"]`);
        flashCell(row, newP > oldP);
      }
      this.prevPrices[c.ticker] = newP;
    }
    this._drawListSparklines(state);
  }
}
