// App: DarkWeb · ViceCoin Pump & Dump, Dirty Cash Laundromat, and VCPD Heat Payoff

import { t } from '../../data/i18n.js';
import { formatMoney } from '../../engine/money.js';
import {
  bribeAuthorities,
  buyDarkCoin,
  DARK_COINS,
  getBribeCostCents,
  getDarkPortfolioValueCents,
  getLaunderFeePct,
  getWantedStars,
  launderDirtyCash,
  pumpDarkCoin,
  sellDarkCoin,
} from '../../engine/economy.js';
import { drawSparkline } from '../../charts.js';
import { icon } from '../../icons.js';
import { playCashRegister, playCoinChime, playTap } from '../../audio.js';
import { hapticHeavy, hapticLight, hapticSuccess } from '../../haptics.js';

export class DarknetApp {
  constructor(ctx) {
    this.ctx = ctx;
  }

  mount(bodyEl) {
    this.bodyEl = bodyEl;
    this.refresh();
  }

  refresh() {
    if (!this.bodyEl) return;
    const state = this.ctx.getState();
    const lang = state.settings.lang;
    const dm = state.darkMarket || { prices: {}, history: {}, holdings: {}, pumpBoosts: {} };
    const darkVal = getDarkPortfolioValueCents(state);
    const dirtyCents = state.dirtyCashCents || 0;
    const feePct = getLaunderFeePct(state);
    const heat = state.heat || 0;
    const stars = getWantedStars(state);
    const bribeCost = getBribeCostCents(state);

    this.ctx.shell.setAppHeader(
      t(lang, 'darknet.title'),
      `<span class="chip num" id="darknet-balance" style="font-size:var(--text-xs)">${formatMoney(state.cashCents, lang, { compact: true })}</span>`
    );

    const starGlyphs = Array.from({ length: 5 }, (_, i) =>
      `<span class="${i < stars ? 'text-neg' : 'text-muted'}" style="opacity:${i < stars ? 1 : 0.28}">★</span>`
    ).join('');

    const coinsHtml = DARK_COINS.map((coin, idx) => {
      const price = dm.prices?.[coin.symbol] || coin.basePriceCents;
      const holding = dm.holdings?.[coin.symbol];
      const qty = holding?.qty || 0;
      const valCents = qty * price;
      const boost = dm.pumpBoosts?.[coin.symbol] || 0;
      const series = dm.history?.[coin.symbol] || [price];
      const prev = series.length >= 2 ? series[series.length - 2] : price;
      const isUp = price >= prev;

      return `
        <div class="glass-card darkcoin-card anim-stagger ${boost > 0 ? 'is-pumping' : ''}" style="--stagger-i:${idx + 2}">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:var(--sp-2)">
            <div>
              <div style="display:flex;align-items:center;gap:var(--sp-2)">
                <span style="font-weight:700;font-size:var(--text-md)">${coin.symbol}</span>
                <span class="text-muted" style="font-size:var(--text-xs)">${coin.name}</span>
                ${boost > 0 ? `<span class="chip text-pos num" style="font-size:10px">${t(lang, 'darknet.pumpingBadge', { n: boost })}</span>` : ''}
              </div>
              <div class="num" style="font-size:var(--text-lg);font-weight:700;margin-top:2px">
                <span class="${isUp ? 'text-pos' : 'text-neg'}">${formatMoney(price, lang)}</span>
              </div>
            </div>
            <canvas class="darkcoin-spark" id="dark-spark-${coin.symbol}" style="width:96px;height:36px;display:block"></canvas>
          </div>

          <div style="display:flex;justify-content:space-between;font-size:var(--text-xs);padding:var(--sp-1) 0;border-top:1px solid var(--border);border-bottom:1px solid var(--border)">
            <span class="text-muted">${t(lang, 'darknet.heldQty')}: <strong class="num text-primary">${qty}</strong></span>
            <span class="num" style="font-weight:700">${formatMoney(valCents, lang)}</span>
          </div>

          <div class="darkcoin-actions">
            <button type="button" class="btn btn-ghost tactile" data-dc-buy="${coin.symbol}:1" ${state.cashCents >= price ? '' : 'disabled'}>${t(lang, 'darknet.buy1')}</button>
            <button type="button" class="btn btn-ghost tactile" data-dc-buy="${coin.symbol}:10" ${state.cashCents >= price * 10 ? '' : 'disabled'}>${t(lang, 'darknet.buy10')}</button>
            <button type="button" class="btn btn-ghost tactile" data-dc-buy="${coin.symbol}:100" ${state.cashCents >= price * 100 ? '' : 'disabled'}>${t(lang, 'darknet.buy100')}</button>
            <button type="button" class="btn btn-positive tactile" data-dc-sell="${coin.symbol}" ${qty > 0 ? '' : 'disabled'}>${t(lang, 'darknet.sellAll')}</button>
          </div>

          <button type="button" class="btn btn-primary tactile" data-dc-pump="${coin.symbol}" ${state.cashCents >= coin.pumpCostCents ? '' : 'disabled'}>
            ${icon('spark', 15)}
            <span>${t(lang, 'darknet.pumpBtn', { cost: formatMoney(coin.pumpCostCents, lang, { compact: true }) })} (+8 Heat)</span>
          </button>
        </div>
      `;
    }).join('');

    this.bodyEl.innerHTML = `
      <div class="glass-card" style="padding:var(--sp-3);display:flex;justify-content:space-between;align-items:center;gap:var(--sp-2)">
        <div style="min-width:0">
          <div style="font-weight:700;font-size:var(--text-sm)">${t(lang, 'darknet.portfolioVal')}</div>
          <div class="text-muted" style="font-size:11px">${t(lang, 'darknet.sub')}</div>
        </div>
        <span class="num text-accent-2" style="font-weight:700;font-size:var(--text-lg);flex-shrink:0">${formatMoney(darkVal, lang)}</span>
      </div>

      <div class="glass-card-raised anim-stagger" style="padding:var(--sp-3);display:flex;flex-direction:column;gap:var(--sp-2);--stagger-i:0;border-color:${dirtyCents > 0 ? 'rgba(255,184,77,0.45)' : 'var(--border)'}">
        <div style="display:flex;justify-content:space-between;align-items:center">
          <span style="font-weight:700;font-size:var(--text-sm)">${t(lang, 'darknet.launderTitle')}</span>
          <span class="num text-warn" style="font-weight:700;font-size:var(--text-md)">${formatMoney(dirtyCents, lang)}</span>
        </div>
        <div class="text-muted" style="font-size:11px">${t(lang, feePct === 0 ? 'darknet.launderSubFree' : 'darknet.launderSubFee')}</div>
        <button type="button" class="btn btn-positive tactile" id="dark-launder-btn" ${dirtyCents > 0 ? '' : 'disabled'}>
          ${icon('coin', 16)}
          <span>${dirtyCents > 0 ? t(lang, 'darknet.launderAll', { amount: formatMoney(Math.round(dirtyCents * (100 - feePct) / 100), lang, { compact: true }) }) : t(lang, 'darknet.noDirty')}</span>
        </button>
      </div>

      <div class="glass-card anim-stagger" style="padding:var(--sp-3);display:flex;flex-direction:column;gap:var(--sp-2);--stagger-i:1;border-color:${heat >= 80 ? 'var(--negative)' : 'var(--border)'}">
        <div style="display:flex;justify-content:space-between;align-items:center">
          <span style="font-weight:700;font-size:var(--text-sm)">${t(lang, 'darknet.heatTitle')}</span>
          <span class="num" style="font-size:var(--text-sm);letter-spacing:2px">${starGlyphs} <strong class="text-neg">${heat}%</strong></span>
        </div>
        <div class="progress-track"><div class="progress-fill" style="transform:scaleX(${(heat / 100).toFixed(2)});background:linear-gradient(90deg, var(--warning), var(--negative))"></div></div>
        <div class="text-muted" style="font-size:11px">${t(lang, 'darknet.heatSub')}</div>
        <button type="button" class="btn btn-ghost tactile" id="dark-bribe-btn" ${heat > 0 && state.cashCents >= bribeCost ? '' : 'disabled'}>
          ${icon('shield', 16)}
          <span>${heat > 0 ? t(lang, 'darknet.bribeBtn', { cost: formatMoney(bribeCost, lang, { compact: true }) }) : t(lang, 'darknet.noHeat')}</span>
        </button>
      </div>

      ${coinsHtml}
    `;

    for (const coin of DARK_COINS) {
      const series = dm.history?.[coin.symbol] || [coin.basePriceCents];
      const pts = series.length >= 2 ? series : [series[0], series[0]];
      const isUp = pts[pts.length - 1] >= pts[0];
      drawSparkline(document.getElementById(`dark-spark-${coin.symbol}`), pts, isUp ? '#2ee59d' : '#ff5c77');
    }

    document.getElementById('dark-launder-btn')?.addEventListener('click', (e) => {
      const res = launderDirtyCash(state, null, Date.now());
      if (!res.ok) return;
      playCoinChime();
      hapticSuccess();
      const target = document.getElementById('darknet-balance');
      if (target) this.ctx.fx.flyCoins(e.currentTarget, target, 12);
      this.ctx.persist();
      this.ctx.handleProgression(res);
      this.refresh();
    });

    document.getElementById('dark-bribe-btn')?.addEventListener('click', (e) => {
      const res = bribeAuthorities(state, Date.now());
      if (!res.ok) return;
      playCashRegister();
      hapticSuccess();
      this.ctx.fx.burstAtElement(e.currentTarget, ['#38bdf8', '#00e5c3', '#ffffff'], 20);
      this.ctx.persist();
      this.ctx.handleProgression(res);
      this.refresh();
    });

    this.bodyEl.querySelectorAll('[data-dc-buy]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const [sym, qtyStr] = btn.dataset.dcBuy.split(':');
        const res = buyDarkCoin(state, sym, Number(qtyStr), Date.now());
        if (!res.ok) return;
        playTap();
        hapticLight();
        this.ctx.persist();
        this.ctx.handleProgression(res);
        this.refresh();
      });
    });

    this.bodyEl.querySelectorAll('[data-dc-sell]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const sym = btn.dataset.dcSell;
        const qty = state.darkMarket?.holdings?.[sym]?.qty || 0;
        const res = sellDarkCoin(state, sym, qty, Date.now());
        if (!res.ok) return;
        playCoinChime();
        hapticSuccess();
        this.ctx.fx.burstAtElement(btn, ['#2ee59d', '#00e5c3'], 18);
        this.ctx.persist();
        this.ctx.handleProgression(res);
        this.refresh();
      });
    });

    this.bodyEl.querySelectorAll('[data-dc-pump]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const sym = btn.dataset.dcPump;
        const res = pumpDarkCoin(state, sym, Date.now());
        if (!res.ok) return;
        playCashRegister();
        hapticHeavy();
        this.ctx.fx.burstAtElement(btn, ['#ff4d8d', '#fbbf24', '#00e5c3'], 28);
        this.ctx.persist();
        this.ctx.handleProgression(res);
        this.ctx.shell.updateLiveIsland(state);
        this.refresh();
      });
    });
  }
}
