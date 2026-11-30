// App 4: Bazaar (Shop with 54 original items, rarity tiers, shimmer, confirm sheet,
// not-enough-cash illustration, confetti burst on buy, and 2s cinematic Legacy reveal)

import { t } from '../../data/i18n.js';
import { CATALOG_ITEMS, CATALOG_MAP } from '../../data/catalog.js';
import { calcResaleCents, formatMoney } from '../../engine/money.js';
import { buyCatalogItem } from '../../engine/economy.js';
import { icon, itemArtworkSvg } from '../../icons.js';
import { renderEmptyState } from '../overlays.js';
import { renderHoldButton, renderNotEnoughCashHtml, wireHoldButton } from '../sheet.js';
import { playCashRegister, playTap } from '../../audio.js';
import { hapticLight, hapticSuccess } from '../../haptics.js';
import { attachHoloTilt } from '../../motion.js';

const CATEGORIES = ['upgrades', 'wardrobe', 'vehicles', 'properties', 'legacy'];

export class BazaarApp {
  constructor(ctx) {
    this.ctx = ctx;
    this.category = 'upgrades';
    this.upgradeSubfilter = 'all'; // 'all' | 'app_perks' | 'heist_gear'
    this.justBoughtId = null;
  }

  mount(bodyEl, params = {}) {
    this.bodyEl = bodyEl;
    if (params.category && CATEGORIES.includes(params.category)) {
      this.category = params.category;
    }
    this.refresh();
  }

  refresh() {
    if (!this.bodyEl) return;
    const state = this.ctx.getState();
    const lang = state.settings.lang;

    this.ctx.shell.setAppHeader(
      t(lang, 'bazaar.title'),
      `<span class="chip num" style="font-size:var(--text-xs)">${formatMoney(state.cashCents, lang, { compact: true })}</span>`
    );

    let items = CATALOG_ITEMS.filter((it) => it.category === this.category);
    if (this.category === 'upgrades') {
      if (this.upgradeSubfilter === 'heist_gear') {
        items = items.filter((it) => it.subcategory === 'heist_gear');
      } else if (this.upgradeSubfilter === 'app_perks') {
        items = items.filter((it) => it.subcategory !== 'heist_gear');
      }
    }

    const tabsHtml = CATEGORIES.map((cat) => `
      <button type="button" class="chip chip-btn tactile ${this.category === cat ? 'btn-primary' : 'text-muted'}" data-cat="${cat}">
        ${t(lang, `bazaar.categories.${cat}`)}
      </button>
    `).join('');

    const subFilterHtml =
      this.category === 'upgrades'
        ? `
          <div class="seg-bar">
            <button type="button" class="seg-btn ${this.upgradeSubfilter === 'all' ? 'is-active' : ''}" data-up-sub="all">${t(lang, 'bazaar.subfilters.all')}</button>
            <button type="button" class="seg-btn ${this.upgradeSubfilter === 'app_perks' ? 'is-active' : ''}" data-up-sub="app_perks">${t(lang, 'bazaar.subfilters.perks')}</button>
            <button type="button" class="seg-btn ${this.upgradeSubfilter === 'heist_gear' ? 'is-active' : ''}" data-up-sub="heist_gear">${t(lang, 'bazaar.subfilters.gear')}</button>
          </div>
        `
        : '';

    const cardsHtml =
      items.length === 0
        ? renderEmptyState('empty', t(lang, 'bazaar.emptyCategory'), '')
        : `<div class="catalog-grid">${items.map((item, idx) => this._renderItemCard(state, item, idx)).join('')}</div>`;

    this.bodyEl.innerHTML = `
      <div class="bazaar-tabs" role="tablist">${tabsHtml}</div>
      ${subFilterHtml}
      ${cardsHtml}
    `;

    this.bodyEl.querySelectorAll('[data-cat]').forEach((btn) => {
      btn.addEventListener('click', () => {
        playTap();
        hapticLight();
        this.category = btn.dataset.cat;
        this.refresh();
      });
    });

    this.bodyEl.querySelectorAll('[data-up-sub]').forEach((btn) => {
      btn.addEventListener('click', () => {
        playTap();
        hapticLight();
        this.upgradeSubfilter = btn.dataset.upSub;
        this.refresh();
      });
    });

    this.bodyEl.querySelectorAll('[data-buy-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        playTap();
        hapticLight();
        const item = CATALOG_MAP[btn.dataset.buyId];
        if (item) this._openBuySheet(item);
      });
    });

    this.bodyEl.querySelectorAll('.item-card.is-legendary').forEach((card) => {
      attachHoloTilt(card, 6);
    });

    if (this.justBoughtId) {
      setTimeout(() => {
        this.justBoughtId = null;
      }, 900);
    }
  }

  _renderItemCard(state, item, idx) {
    const lang = state.settings.lang;
    const owned = Boolean(state.ownedItems[item.id]);
    const missingReq = item.requires && !state.ownedItems[item.requires];
    const missingHeist = item.requiresHeistUnlock && !state.heist3d?.unlockedRewards?.[item.id];
    const [c1, c2] = item.art?.colors || ['#ff4d8d', '#7c5cff'];
    const isFlipping = this.justBoughtId === item.id;
    const rarityCls = item.rarity === 'epic' ? 'is-epic' : item.rarity === 'legendary' ? 'is-legendary' : '';
    const shimmerCls = item.rarity === 'legendary' ? 'shimmer-card' : isFlipping ? 'shimmer-card is-flipping' : '';

    let extraInfo = '';
    if (item.category === 'properties') {
      const netDaily = item.dailyGrossCents - item.dailyUpkeepCents;
      const specTag = item.launderBonusPct
        ? ` · +${item.launderBonusPct}% Wash`
        : item.cryptoMiner
          ? ' · +VICE Miner'
          : '';
      extraInfo = `<div class="text-pos num" style="font-size:var(--text-xs);font-weight:600">+${formatMoney(netDaily, lang, { compact: true })} / 24h${specTag}</div>`;
    } else if (item.subcategory === 'heist_gear') {
      const parts = [];
      if (item.tacticalBonusPct) parts.push(`+${item.tacticalBonusPct}% Odds`);
      if (item.haulBonusPct) parts.push(`+${item.haulBonusPct}% Haul`);
      if (item.heatReduction) parts.push(`-${item.heatReduction} Heat`);
      extraInfo = `<div class="text-accent-2 num" style="font-size:var(--text-xs);font-weight:600">${parts.join(' · ')}</div>`;
    } else if (item.resellable) {
      extraInfo = `<div class="text-muted num" style="font-size:var(--text-xs)">${t(lang, 'bazaar.sellPrice')}: ${formatMoney(calcResaleCents(item.priceCents), lang, { compact: true })}</div>`;
    }

    const reqName = missingReq
      ? t(lang, `items.${item.requires}.name`)
      : missingHeist
        ? t(lang, 'bazaar.heistLocked')
        : '';

    return `
      <div class="glass-card item-card ${rarityCls} ${shimmerCls} anim-stagger" style="--stagger-i:${Math.min(idx, 10)}">
        <div class="item-art">
          ${itemArtworkSvg(item, 74)}
        </div>
        <div class="item-body">
          <div class="rarity-line rarity-${item.rarity}">
            ${t(lang, `common.rarity.${item.rarity}`)}
          </div>
          <h3 class="item-title">${t(lang, `items.${item.id}.name`)}</h3>
          <p class="item-desc">${t(lang, `items.${item.id}.desc`)}</p>
          ${extraInfo}
          <div style="display:flex;align-items:center;justify-content:space-between;gap:var(--sp-2);margin-top:var(--sp-1)">
            <span class="num" style="font-weight:700;font-size:var(--text-sm)">${formatMoney(item.priceCents, lang, { compact: true })}</span>
            ${
              owned
                ? `<span class="chip text-pos" style="border-color:var(--positive)">${icon('check', 13)}<span>${t(lang, 'common.owned')}</span></span>`
                : missingReq || missingHeist
                  ? `<span class="text-muted" style="font-size:var(--text-xs)">${icon('lock', 12)} ${reqName}</span>`
                  : `<button type="button" class="btn btn-primary tactile" data-buy-id="${item.id}" style="min-height:38px;padding:var(--sp-1) var(--sp-3)">${t(lang, 'common.buy')}</button>`
            }
          </div>
        </div>
      </div>
    `;
  }

  _openBuySheet(item) {
    const state = this.ctx.getState();
    const lang = state.settings.lang;
    const canAfford = state.cashCents >= item.priceCents;
    const balAfter = state.cashCents - item.priceCents;
    const [c1, c2] = item.art?.colors || ['#ff4d8d', '#7c5cff'];

    const propDetails =
      item.category === 'properties'
        ? `
        <div class="glass-card" style="padding:var(--sp-3);display:flex;flex-direction:column;gap:var(--sp-1);font-size:var(--text-xs)">
          <div style="display:flex;justify-content:space-between"><span class="text-muted">${t(lang, 'bazaar.dailyYield')}</span><span class="num text-pos">+${formatMoney(item.dailyGrossCents, lang)}</span></div>
          <div style="display:flex;justify-content:space-between"><span class="text-muted">${t(lang, 'bazaar.dailyUpkeep')}</span><span class="num text-neg">-${formatMoney(item.dailyUpkeepCents, lang)}</span></div>
          <div style="display:flex;justify-content:space-between;font-weight:700"><span>${t(lang, 'bazaar.netDaily')}</span><span class="num text-pos">+${formatMoney(item.dailyGrossCents - item.dailyUpkeepCents, lang)}</span></div>
        </div>
      `
        : '';

    const html = `
      <div style="display:flex;align-items:center;gap:var(--sp-3)">
        <div class="item-art" style="width:62px;height:62px">${itemArtworkSvg(item, 62)}</div>
        <div>
          <div class="rarity-line rarity-${item.rarity}">${t(lang, `common.rarity.${item.rarity}`)}</div>
          <h3 style="margin:0;font-size:var(--text-lg)">${t(lang, `items.${item.id}.name`)}</h3>
          <div class="text-muted" style="font-size:var(--text-xs)">${t(lang, `items.${item.id}.desc`)}</div>
        </div>
      </div>

      ${propDetails}

      <div class="glass-card" style="padding:var(--sp-3);display:flex;flex-direction:column;gap:var(--sp-1);font-size:var(--text-xs)">
        <div style="display:flex;justify-content:space-between;font-weight:700;font-size:var(--text-sm)">
          <span>${t(lang, 'common.price')}</span>
          <span class="num">${formatMoney(item.priceCents, lang)}</span>
        </div>
        <div style="display:flex;justify-content:space-between">
          <span class="text-muted">${t(lang, 'common.balanceAfter')}</span>
          <span class="num ${balAfter < 0 ? 'text-neg' : ''}">${formatMoney(balAfter, lang)}</span>
        </div>
      </div>

      ${!canAfford ? renderNotEnoughCashHtml(lang, formatMoney(item.priceCents - state.cashCents, lang)) : ''}

      ${renderHoldButton(
        'confirm-bazaar-buy',
        `${t(lang, 'bazaar.confirmBuy')} · ${t(lang, 'common.holdToConfirm')}`,
        'btn-primary',
        !canAfford
      )}
    `;

    this.ctx.sheet.open(html, {
      onMount: (el) => {
        const btn = el.querySelector('#confirm-bazaar-buy');
        wireHoldButton(btn, {
          onConfirm: (btnEl) => {
            const res = buyCatalogItem(state, item.id, Date.now());
            if (!res.ok) return;

            this.justBoughtId = item.id;
            this.ctx.sheet.close();
            this.ctx.shell.applyThemeAndEffects(state.settings);
            this.ctx.persist();

            if (item.isLegacy) {
              this.ctx.overlays.enqueueCelebration({ type: 'legacy', lang, item });
            } else {
              playCashRegister();
              hapticSuccess();
              this.ctx.fx.burstAtElement(btnEl, ['#fbbf24', '#00e5c3', '#ff4d8d', '#ffffff'], 30);
            }

            this.ctx.handleProgression(res);
            this.refresh();
          },
        });
      },
    });
  }
}
