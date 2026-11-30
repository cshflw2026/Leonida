// App 1: Bank (Current cash, Net Worth, Net-worth InteractiveChart, Transaction Ledger)

import { t } from '../../data/i18n.js';
import { formatMoney } from '../../engine/money.js';
import {
  bribeAuthorities,
  getAssetsResaleValueCents,
  getBribeCostCents,
  getDarkPortfolioValueCents,
  getEmpireCashflowSummary,
  getLaunderFeePct,
  getNetWorthCents,
  getPortfolioValueCents,
  launderDirtyCash,
} from '../../engine/economy.js';
import { InteractiveChart } from '../../charts.js';
import { renderEmptyState } from '../overlays.js';
import { icon } from '../../icons.js';
import { playCashRegister, playCoinChime } from '../../audio.js';
import { hapticSuccess } from '../../haptics.js';
import { attachHoloTilt } from '../../motion.js';

function formatTxTime(ts, lang) {
  const diffMin = Math.max(0, Math.floor((Date.now() - ts) / 60000));
  if (diffMin < 1) return t(lang, 'common.justNow');
  if (diffMin < 60) return t(lang, 'common.minsAgo', { n: diffMin });
  const diffH = Math.floor(diffMin / 60);
  if (diffH < 24) return t(lang, 'common.hoursAgo', { n: diffH });
  return t(lang, 'common.daysAgo', { n: Math.floor(diffH / 24) });
}

export class BankApp {
  constructor(ctx) {
    this.ctx = ctx;
    this.chart = null;
    this.ledgerFilter = 'all'; // 'all' | 'stocks' | 'properties' | 'bazaar'
  }

  mount(bodyEl) {
    this.bodyEl = bodyEl;
    const state = this.ctx.getState();
    const lang = state.settings.lang;
    this.ctx.shell.setAppHeader(t(lang, 'bank.title'));

    const cash = state.cashCents;
    const dirtyCash = state.dirtyCashCents || 0;
    const heat = state.heat || 0;
    const launderFee = getLaunderFeePct(state);
    const bribeCost = getBribeCostCents(state);
    const stocksVal = getPortfolioValueCents(state) + getDarkPortfolioValueCents(state);
    const assetsVal = getAssetsResaleValueCents(state);
    const netWorth = getNetWorthCents(state);
    const totalAlloc = Math.max(1, cash + stocksVal + assetsVal);
    const cashPct = Math.round((cash / totalAlloc) * 100);
    const stocksPct = Math.round((stocksVal / totalAlloc) * 100);
    const assetsPct = Math.max(0, 100 - cashPct - stocksPct);
    const last4 = String(state.saveSeed % 10000).padStart(4, '0');
    const cashflow = getEmpireCashflowSummary(state);

    const filterDefs = [
      { id: 'all', label: t(lang, 'bank.filters.all') },
      { id: 'stocks', label: t(lang, 'bank.filters.stocks') },
      { id: 'properties', label: t(lang, 'bank.filters.properties') },
      { id: 'bazaar', label: t(lang, 'bank.filters.bazaar') },
    ];

    bodyEl.innerHTML = `
      <div class="buckme-card anim-stagger" style="--stagger-i:0">
        <div class="buckme-card-top">
          <div style="display:flex;align-items:center;gap:var(--sp-2)">
            <span class="buckme-chip" aria-hidden="true"></span>
            <span style="font-size:11px;font-weight:700;letter-spacing:0.12em;color:var(--accent-2)">${t(lang, 'bank.cardTitle')}</span>
          </div>
          ${state.prestigeCount > 0 ? `<span class="chip text-warn num" style="font-size:10px">P${state.prestigeCount}</span>` : `<span class="text-muted" style="font-size:11px;font-weight:700">BUCKME</span>`}
        </div>
        <div class="buckme-card-num num">4205  ••••  ••••  ${last4}</div>
        <div class="buckme-card-bottom">
          <div>
            <div class="widget-label">${t(lang, 'bank.availableCash')}</div>
            <div class="big-num" id="bank-cash" style="font-size:var(--text-xl)">${formatMoney(cash, lang)}</div>
          </div>
          <div style="text-align:right">
            <div class="widget-label">${t(lang, 'bank.cardHolder')}</div>
            <div style="font-size:var(--text-xs);font-weight:700;letter-spacing:0.06em">${(state.alias || 'Jason Duval').toUpperCase()}</div>
          </div>
        </div>
      </div>

      <div class="glass-card-raised summary-hero anim-stagger" style="--stagger-i:1">
        <div>
          <div class="widget-label">${t(lang, 'bank.netWorth')}</div>
          <div class="big-num" id="bank-nw" style="font-size:var(--text-3xl);margin-top:var(--sp-1)">${formatMoney(netWorth, lang)}</div>
        </div>
        <div class="wealth-bar" id="bank-wealth-bar" aria-hidden="true">
          ${cashPct > 0 ? `<div class="wealth-seg-cash" style="flex:${cashPct}"></div>` : ''}
          ${stocksPct > 0 ? `<div class="wealth-seg-stocks" style="flex:${stocksPct}"></div>` : ''}
          ${assetsPct > 0 ? `<div class="wealth-seg-assets" style="flex:${assetsPct}"></div>` : ''}
        </div>
        <div class="wealth-legend num" id="bank-wealth-legend">
          <span class="wealth-key"><span class="wealth-swatch wealth-seg-cash"></span>${t(lang, 'home.cash')} ${cashPct}%</span>
          <span class="wealth-key"><span class="wealth-swatch wealth-seg-stocks"></span>${t(lang, 'apps.stocks')} ${stocksPct}%</span>
          <span class="wealth-key"><span class="wealth-swatch wealth-seg-assets"></span>${t(lang, 'apps.assets')} ${assetsPct}%</span>
        </div>
        <div class="metric-grid-2">
          <div class="metric-box">
            <span class="widget-label">${t(lang, 'bank.portfolioValue')}</span>
            <span class="num" id="bank-stocks" style="font-weight:700">${formatMoney(stocksVal, lang)}</span>
          </div>
          <div class="metric-box">
            <span class="widget-label">${t(lang, 'bank.assetsValue')}</span>
            <span class="num" id="bank-assets" style="font-weight:700">${formatMoney(assetsVal, lang)}</span>
          </div>
        </div>
      </div>

      ${
        dirtyCash > 0 || heat > 0
          ? `<div class="glass-card anim-stagger" style="padding:var(--sp-3);display:flex;flex-direction:column;gap:var(--sp-2);--stagger-i:1;border-color:rgba(255,184,77,0.4)">
              ${
                dirtyCash > 0
                  ? `<div style="display:flex;align-items:center;justify-content:space-between;gap:var(--sp-2)">
                      <div>
                        <div class="widget-label">${t(lang, 'bank.dirtyCash')}</div>
                        <div class="num text-warn" style="font-weight:700">${formatMoney(dirtyCash, lang)}</div>
                      </div>
                      <button type="button" class="btn btn-positive tactile" style="min-height:36px;padding:var(--sp-1) var(--sp-3)" id="bank-launder-btn">
                        ${t(lang, 'bank.launderBtn', { fee: launderFee })}
                      </button>
                    </div>`
                  : ''
              }
              ${
                heat > 0
                  ? `<div style="display:flex;align-items:center;justify-content:space-between;gap:var(--sp-2)">
                      <span class="num text-neg" style="font-size:var(--text-xs);font-weight:700">${t(lang, 'bank.heatLevel', { heat })}</span>
                      <button type="button" class="btn btn-ghost tactile" style="min-height:34px;padding:var(--sp-1) var(--sp-3)" id="bank-bribe-btn" ${cash >= bribeCost ? '' : 'disabled'}>
                        ${t(lang, 'bank.bribeBtn', { cost: formatMoney(bribeCost, lang, { compact: true }) })}
                      </button>
                    </div>`
                  : ''
              }
            </div>`
          : ''
      }

      <div class="glass-card cashflow-card anim-stagger" id="bank-cashflow-card" style="--stagger-i:2">
        <div class="section-header">
          <h2 class="section-title">${t(lang, 'bank.cashflowTitle')}</h2>
          ${cashflow.boardSeatCount > 0 ? `<span class="num text-accent-2" style="font-size:var(--text-xs);font-weight:700">${t(lang, 'bank.cashflowBoards', { n: cashflow.boardSeatCount })}</span>` : ''}
        </div>
        ${
          cashflow.propertyCount > 0 || cashflow.eligibleHoldingsCount > 0
            ? `<div class="metric-grid-2">
                <div class="metric-box">
                  <span class="widget-label">${t(lang, 'bank.cashflowDailyProp')}</span>
                  <span class="num text-pos" id="bank-cf-prop" style="font-weight:700">+${formatMoney(cashflow.dailyPropertyNetCents, lang, { compact: true })}</span>
                  <span class="num text-muted" style="font-size:11px">+${formatMoney(cashflow.dailyPropertyGrossCents, lang, { compact: true })} · -${formatMoney(cashflow.dailyPropertyUpkeepCents, lang, { compact: true })}</span>
                </div>
                <div class="metric-box">
                  <span class="widget-label">${t(lang, 'bank.cashflowDividend')}</span>
                  <span class="num text-accent-2" id="bank-cf-div" style="font-weight:700">+${formatMoney(cashflow.dividendCycleCents, lang, { compact: true })}</span>
                  <span class="num text-muted" id="bank-cf-ticks" style="font-size:11px">${t(lang, 'bank.cashflowTicks', { n: cashflow.ticksToNextDividend })}</span>
                </div>
              </div>`
            : `<div class="text-muted" style="font-size:var(--text-xs)">${t(lang, 'bank.cashflowZero')}</div>`
        }
      </div>

      <div class="glass-card chart-card anim-stagger" style="--stagger-i:2">
        <div class="section-header">
          <h2 class="section-title">${t(lang, 'bank.netWorthChart')}</h2>
          <span class="text-accent-2" style="font-size:var(--text-xs);font-weight:600">BAWSAQ</span>
        </div>
        <div class="chart-canvas-wrap">
          <canvas class="chart-canvas" id="bank-nw-canvas"></canvas>
          <div class="chart-tooltip num" id="bank-nw-tooltip"></div>
        </div>
      </div>

      <div class="section-header anim-stagger" style="--stagger-i:3">
        <h2 class="section-title">${t(lang, 'bank.ledger')}</h2>
        <span class="text-muted num" id="bank-ledger-count" style="font-size:var(--text-xs)">${state.ledger.length}</span>
      </div>

      <div class="seg-bar" role="tablist" id="bank-ledger-filters">
        ${filterDefs
          .map(
            (f) =>
              `<button type="button" class="seg-btn ${this.ledgerFilter === f.id ? 'is-active' : ''}" data-lfilter="${f.id}">${f.label}</button>`
          )
          .join('')}
      </div>

      <div id="bank-ledger-list" style="display:flex;flex-direction:column;gap:var(--sp-2)"></div>
    `;

    document.getElementById('bank-launder-btn')?.addEventListener('click', (e) => {
      const res = launderDirtyCash(this.ctx.getState(), null, Date.now());
      if (!res.ok) return;
      playCoinChime();
      hapticSuccess();
      const target = document.getElementById('bank-cash');
      if (target) this.ctx.fx.flyCoins(e.currentTarget, target, 10);
      this.ctx.persist();
      this.ctx.handleProgression(res);
      this.mount(this.bodyEl);
    });

    document.getElementById('bank-bribe-btn')?.addEventListener('click', () => {
      const res = bribeAuthorities(this.ctx.getState(), Date.now());
      if (!res.ok) return;
      playCashRegister();
      hapticSuccess();
      this.ctx.persist();
      this.ctx.handleProgression(res);
      this.mount(this.bodyEl);
    });

    bodyEl.querySelectorAll('[data-lfilter]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.ledgerFilter = btn.dataset.lfilter;
        bodyEl.querySelectorAll('[data-lfilter]').forEach((b) => b.classList.toggle('is-active', b === btn));
        this._renderLedger(this.ctx.getState());
      });
    });

    const canvas = document.getElementById('bank-nw-canvas');
    const tooltip = document.getElementById('bank-nw-tooltip');
    this.chart = new InteractiveChart(canvas, tooltip, {
      lang,
      accentColor: '#00e5c3',
    });

    const pts = state.netWorthHistory.map((p) => p.value);
    const labels = state.netWorthHistory.map((p) => formatTxTime(p.ts, lang));
    this.chart.setData(pts.length >= 2 ? pts : [netWorth, netWorth], labels, { animateDraw: true });

    this._renderLedger(state);

    const blackCard = bodyEl.querySelector('.buckme-card');
    if (blackCard) attachHoloTilt(blackCard, 7);
  }

  _renderLedger(state) {
    const lang = state.settings.lang;
    const listEl = document.getElementById('bank-ledger-list');
    if (!listEl) return;

    const filtered = state.ledger.filter((tx) => {
      if (this.ledgerFilter === 'stocks') {
        return (
          tx.type === 'buy_stock' ||
          tx.type === 'sell_stock' ||
          tx.type === 'short_open' ||
          tx.type === 'short_close' ||
          tx.type === 'dividend' ||
          tx.type === 'weazel_intel' ||
          tx.type === 'dark_buy' ||
          tx.type === 'dark_sell' ||
          tx.type === 'dark_pump' ||
          tx.type === 'dark_drop'
        );
      }
      if (this.ledgerFilter === 'properties') {
        return (
          tx.type === 'claim_income' ||
          tx.type === 'upkeep_tax' ||
          tx.type === 'upgrade_property' ||
          tx.type === 'turf_tribute' ||
          tx.type === 'turf_defense'
        );
      }
      if (this.ledgerFilter === 'bazaar') {
        return (
          tx.type === 'buy_item' ||
          tx.type === 'sell_item' ||
          tx.type === 'op_stake' ||
          tx.type === 'op_win' ||
          tx.type === 'burner_deal' ||
          tx.type === 'heist_stake' ||
          tx.type === 'heist_win' ||
          tx.type === 'street_race' ||
          tx.type === 'vcpd_escape' ||
          tx.type === 'story_chapter' ||
          tx.type === 'contract_reward' ||
          tx.type === 'vehicle_tuning' ||
          tx.type === 'launder' ||
          tx.type === 'bribe' ||
          tx.type === 'achievement_bounty' ||
          tx.type === 'syndicate_checkin' ||
          tx.type === 'heist3d_crew_hire' ||
          tx.type === 'heist3d_gear' ||
          tx.type === 'heist3d_take' ||
          tx.type === 'heist3d_fine'
        );
      }
      return true;
    });

    const topTx = filtered[0];
    const ledgerSig = `${lang}:${this.ledgerFilter}:${filtered.length}:${topTx ? topTx.ts : 0}:${topTx ? topTx.balanceAfterCents : 0}`;
    if (listEl.dataset.sig === ledgerSig) return;
    listEl.dataset.sig = ledgerSig;

    if (filtered.length === 0) {
      listEl.innerHTML = renderEmptyState(
        'empty',
        t(lang, 'bank.emptyLedger'),
        t(lang, 'bank.emptyLedgerSub')
      );
      return;
    }

    listEl.innerHTML = filtered
      .map((tx, idx) => {
        const pos = tx.amountCents >= 0;
        const typeLabel = t(lang, `bank.txTypes.${tx.type}`);
        return `
          <div class="glass-card ledger-row anim-stagger" style="--stagger-i:${Math.min(idx, 10)}">
            <div style="display:flex;align-items:center;gap:var(--sp-3);min-width:0">
              <div style="width:36px;height:36px;border-radius:var(--radius-sm);background:${pos ? 'var(--positive-soft)' : 'var(--negative-soft)'};color:${pos ? 'var(--positive)' : 'var(--negative)'};display:flex;align-items:center;justify-content:center;flex-shrink:0">
                ${icon(pos ? 'arrowUp' : 'arrowDown', 16)}
              </div>
              <div style="min-width:0">
                <div style="font-weight:600;font-size:var(--text-sm);white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${typeLabel}</div>
                <div class="text-muted" style="font-size:var(--text-xs)">${tx.detail ? `${tx.detail} · ` : ''}${formatTxTime(tx.ts, lang)}</div>
              </div>
            </div>
            <div style="text-align:right;flex-shrink:0">
              <div class="num ${pos ? 'text-pos' : 'text-neg'}" style="font-weight:700;font-size:var(--text-sm)">
                ${formatMoney(tx.amountCents, lang, { signed: true })}
              </div>
              <div class="num text-muted" style="font-size:var(--text-xs)">${formatMoney(tx.balanceAfterCents, lang, { compact: true })}</div>
            </div>
          </div>
        `;
      })
      .join('');
  }

  refresh() {
    const state = this.ctx.getState();
    const lang = state.settings.lang;
    const cash = state.cashCents;
    const stocksVal = getPortfolioValueCents(state) + getDarkPortfolioValueCents(state);
    const assetsVal = getAssetsResaleValueCents(state);
    const nw = getNetWorthCents(state);
    const totalAlloc = Math.max(1, cash + stocksVal + assetsVal);
    const cashPct = Math.round((cash / totalAlloc) * 100);
    const stocksPct = Math.round((stocksVal / totalAlloc) * 100);
    const assetsPct = Math.max(0, 100 - cashPct - stocksPct);
    const nwEl = document.getElementById('bank-nw');
    const cashEl = document.getElementById('bank-cash');
    const stocksEl = document.getElementById('bank-stocks');
    const assetsEl = document.getElementById('bank-assets');
    if (nwEl) nwEl.textContent = formatMoney(nw, lang);
    if (cashEl) cashEl.textContent = formatMoney(cash, lang);
    if (stocksEl) stocksEl.textContent = formatMoney(stocksVal, lang);
    if (assetsEl) assetsEl.textContent = formatMoney(assetsVal, lang);
    const wbEl = document.getElementById('bank-wealth-bar');
    const wlEl = document.getElementById('bank-wealth-legend');
    const wealthSig = `${cashPct}:${stocksPct}:${assetsPct}`;
    if (wbEl && wlEl && wbEl.dataset.sig !== wealthSig) {
      wbEl.dataset.sig = wealthSig;
      wbEl.innerHTML = `
        ${cashPct > 0 ? `<div class="wealth-seg-cash" style="flex:${cashPct}"></div>` : ''}
        ${stocksPct > 0 ? `<div class="wealth-seg-stocks" style="flex:${stocksPct}"></div>` : ''}
        ${assetsPct > 0 ? `<div class="wealth-seg-assets" style="flex:${assetsPct}"></div>` : ''}
      `;
      wlEl.innerHTML = `
        <span class="wealth-key"><span class="wealth-swatch wealth-seg-cash"></span>${t(lang, 'home.cash')} ${cashPct}%</span>
        <span class="wealth-key"><span class="wealth-swatch wealth-seg-stocks"></span>${t(lang, 'apps.stocks')} ${stocksPct}%</span>
        <span class="wealth-key"><span class="wealth-swatch wealth-seg-assets"></span>${t(lang, 'apps.assets')} ${assetsPct}%</span>
      `;
    }
    const countEl = document.getElementById('bank-ledger-count');
    if (countEl) countEl.textContent = String(state.ledger.length);
    const cf = getEmpireCashflowSummary(state);
    const cfPropEl = document.getElementById('bank-cf-prop');
    const cfDivEl = document.getElementById('bank-cf-div');
    const cfTicksEl = document.getElementById('bank-cf-ticks');
    if (cfPropEl) cfPropEl.textContent = `+${formatMoney(cf.dailyPropertyNetCents, lang, { compact: true })}`;
    if (cfDivEl) cfDivEl.textContent = `+${formatMoney(cf.dividendCycleCents, lang, { compact: true })}`;
    if (cfTicksEl) cfTicksEl.textContent = t(lang, 'bank.cashflowTicks', { n: cf.ticksToNextDividend });
    if (this.chart) {
      const pts = state.netWorthHistory.map((p) => p.value);
      this.chart.setData(pts.length >= 2 ? pts : [nw, nw], [], { animateDraw: false });
    }
    this._renderLedger(state);
  }
}
