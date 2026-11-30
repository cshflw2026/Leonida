// App: DarkWeb · ViceCoin Pump & Dump, Encrypted Tor Drops, Dirty Cash Laundromat, and VCPD Payoff

import { t } from '../../data/i18n.js';
import { formatMoney } from '../../engine/money.js';
import {
  bribeAuthorities,
  buyDarkCoin,
  DARK_COINS,
  executeDarkDrop,
  getBribeCostCents,
  getDarkDropsStatus,
  getDarkPortfolioValueCents,
  getDarkPumpStatus,
  getDarkTradeQuote,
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
    this.lastDropBanner = null;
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
    const dropsStatus = getDarkDropsStatus(state);

    this.ctx.shell.setAppHeader(
      t(lang, 'darknet.title'),
      `<span class="chip num" id="darknet-balance" style="font-size:var(--text-xs)">${formatMoney(state.cashCents, lang, { compact: true })}</span>`
    );

    const starGlyphs = Array.from({ length: 5 }, (_, i) =>
      `<span class="${i < stars ? 'text-neg' : 'text-muted'}" style="opacity:${i < stars ? 1 : 0.28}">★</span>`
    ).join('');

    const dropsHtml = dropsStatus.drops
      .map((drop) => {
        const disabled = drop.done || state.cashCents < drop.costCents;
        return `
          <div class="glass-card drop-card ${drop.done ? 'is-done' : ''}">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:var(--sp-2)">
              <span style="font-weight:700;font-size:var(--text-sm)">${t(lang, `darknet.drops.${drop.id}.name`)}</span>
              <span class="chip num ${drop.done ? 'text-muted' : 'text-accent-2'}" style="font-size:10px">${drop.done ? t(lang, 'darknet.dropDone') : `${drop.winPct}%`}</span>
            </div>
            <div class="text-muted" style="font-size:11px;line-height:1.4">${t(lang, `darknet.drops.${drop.id}.desc`)}</div>
            <button type="button" class="btn ${drop.done ? 'btn-ghost' : 'btn-primary'} tactile" style="min-height:38px;font-size:var(--text-xs)" data-dark-drop="${drop.id}" ${disabled ? 'disabled' : ''}>
              ${icon('lock', 14)}<span>${drop.done ? t(lang, 'darknet.dropDone') : formatMoney(drop.costCents, lang, { compact: true })}</span>
            </button>
          </div>
        `;
      })
      .join('');

    const hasCarwash = Boolean(state.ownedItems?.['prop-gellhorn-carwash']);
    const hasCryptoRig = Boolean(state.ownedItems?.['prop-cryptorig-farm']);

    const coinsHtml = DARK_COINS.map((coin, idx) => {
      const price = dm.prices?.[coin.symbol] || coin.basePriceCents;
      const holding = dm.holdings?.[coin.symbol];
      const qty = holding?.qty || 0;
      const valCents = qty * price;
      const boost = dm.pumpBoosts?.[coin.symbol] || 0;
      const series = dm.history?.[coin.symbol] || [price];
      const prev = series.length >= 2 ? series[series.length - 2] : price;
      const isUp = price >= prev;
      const pumpStatus = getDarkPumpStatus(state, coin.symbol);
      const q100 = getDarkTradeQuote(state, coin.symbol, 100, 'buy');
      const canPump = pumpStatus.canPump && state.cashCents >= pumpStatus.costCents;
      const pumpLabel = pumpStatus.fedsFrozen
        ? t(lang, 'darknet.pumpFrozen')
        : pumpStatus.ticksLeft > 0
          ? t(lang, 'darknet.pumpCooldown', { n: pumpStatus.ticksLeft })
          : `${t(lang, 'darknet.pumpBtn', { cost: formatMoney(pumpStatus.costCents, lang, { compact: true }) })} (+8 Heat)`;

      return `
        <div class="glass-card darkcoin-card anim-stagger ${boost > 0 ? 'is-pumping' : ''}" style="--stagger-i:${idx + 2}">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:var(--sp-2)">
            <div>
              <div style="display:flex;align-items:center;gap:var(--sp-2);flex-wrap:wrap">
                <span style="font-weight:700;font-size:var(--text-md)">${coin.symbol}</span>
                <span class="text-muted" style="font-size:var(--text-xs)">${coin.name}</span>
                ${boost > 0 ? `<span class="chip text-pos num" style="font-size:10px">${t(lang, 'darknet.pumpingBadge', { n: boost })}</span>` : ''}
                ${pumpStatus.overheated ? `<span class="chip text-neg" style="font-size:10px">${t(lang, 'darknet.overheatedBadge')}</span>` : ''}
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
            <button type="button" class="btn btn-ghost tactile" data-dc-buy="${coin.symbol}:100" ${state.cashCents >= q100.totalCents ? '' : 'disabled'}>${t(lang, 'darknet.buy100')}</button>
            <button type="button" class="btn btn-positive tactile" data-dc-sell="${coin.symbol}" ${qty > 0 ? '' : 'disabled'}>${t(lang, 'darknet.sellAll')}</button>
          </div>

          <button type="button" class="btn ${pumpStatus.fedsFrozen ? 'btn-ghost' : 'btn-primary'} tactile" data-dc-pump="${coin.symbol}" ${canPump ? '' : 'disabled'}>
            ${icon('spark', 15)}
            <span>${pumpLabel}</span>
          </button>
          ${qty > 150 ? `<div class="text-muted" style="font-size:10px">${t(lang, 'darknet.whaleSlippageHint')}</div>` : ''}
        </div>
      `;
    }).join('');

    this.bodyEl.innerHTML = `
      <div class="glass-card" style="padding:var(--sp-3);display:flex;justify-content:space-between;align-items:center;gap:var(--sp-2)">
        <div style="min-width:0">
          <div style="font-weight:700;font-size:var(--text-sm)">${t(lang, 'darknet.portfolioVal')}</div>
          <div class="text-muted" style="font-size:11px">${t(lang, 'darknet.sub')}</div>
          ${
            hasCarwash || hasCryptoRig
              ? `<div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:6px">
                  ${hasCarwash ? `<span class="chip text-pos" style="font-size:10px">${t(lang, 'darknet.carwashBonus')}</span>` : ''}
                  ${hasCryptoRig ? `<span class="chip text-accent-2" style="font-size:10px">${t(lang, 'darknet.cryptoRigBonus')}</span>` : ''}
                </div>`
              : ''
          }
        </div>
        <span class="num text-accent-2" style="font-weight:700;font-size:var(--text-lg);flex-shrink:0">${formatMoney(darkVal, lang)}</span>
      </div>

      ${
        this.lastDropBanner
          ? `<div class="glass-card" style="padding:var(--sp-3);font-size:var(--text-xs);font-weight:700;border-color:${this.lastDropBanner.won ? 'var(--positive)' : 'var(--negative)'};color:${this.lastDropBanner.won ? 'var(--positive)' : 'var(--negative)'}">
              ${this.lastDropBanner.text}
            </div>`
          : ''
      }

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
        <div class="text-muted" style="font-size:11px">${heat >= 85 ? t(lang, 'darknet.fedsFreezeWarn') : t(lang, 'darknet.heatSub')}</div>
        <div style="display:flex;gap:var(--sp-2);flex-wrap:wrap">
          <button type="button" class="btn btn-ghost tactile" style="flex:1" id="dark-bribe-btn" ${heat > 0 && state.cashCents >= bribeCost ? '' : 'disabled'}>
            ${icon('shield', 16)}
            <span>${heat > 0 ? t(lang, 'darknet.bribeBtn', { cost: formatMoney(bribeCost, lang, { compact: true }) }) : t(lang, 'darknet.noHeat')}</span>
          </button>
          ${
            heat >= 20
              ? `<button type="button" class="btn btn-primary tactile" style="flex:1" id="dark-escape-3d-btn">
                  ${icon('flame', 16)}<span>${t(lang, 'darknet.escape3dBtn')}</span>
                </button>`
              : ''
          }
        </div>
      </div>

      <div class="section-header">
        <span class="section-title">${t(lang, 'darknet.dropsTitle')}</span>
        <span class="chip text-muted num" style="font-size:10px">${t(lang, 'darknet.dropsRotate', { n: dropsStatus.ticksUntilRotation })}</span>
      </div>
      <div class="text-muted" style="font-size:11px;margin-top:-6px">${t(lang, 'darknet.dropsSub')}</div>
      <div style="display:flex;flex-direction:column;gap:var(--sp-2)">
        ${dropsHtml}
      </div>

      ${coinsHtml}
    `;

    for (const coin of DARK_COINS) {
      const series = dm.history?.[coin.symbol] || [coin.basePriceCents];
      const pts = series.length >= 2 ? series : [series[0], series[0]];
      const isUp = pts[pts.length - 1] >= pts[0];
      drawSparkline(document.getElementById(`dark-spark-${coin.symbol}`), pts, isUp ? '#2ee59d' : '#ff5c77');
    }

    this.bodyEl.querySelectorAll('[data-dark-drop]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        const res = executeDarkDrop(state, btn.dataset.darkDrop, Date.now());
        if (!res.ok) return;
        if (res.won) {
          playCoinChime();
          hapticSuccess();
          this.ctx.fx.burstAtElement(e.currentTarget, ['#00e5c3', '#2ee59d', '#fbbf24'], 24);
          this.lastDropBanner = {
            won: true,
            text: t(lang, 'darknet.dropWin', { amount: formatMoney(res.payoutCents, lang, { compact: true }) }),
          };
        } else {
          hapticHeavy();
          this.lastDropBanner = {
            won: false,
            text: t(lang, 'darknet.dropFail', { heat: res.heatDelta }),
          };
        }
        this.ctx.persist();
        this.ctx.handleProgression(res);
        this.ctx.shell.updateLiveIsland(state);
        this.refresh();
      });
    });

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

    document.getElementById('dark-escape-3d-btn')?.addEventListener('click', () => {
      playTap();
      hapticHeavy();
      this.ctx.startPoliceEscape?.();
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
