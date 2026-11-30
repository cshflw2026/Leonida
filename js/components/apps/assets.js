// App 5: Assets (Garage parallax carousel, Properties income claim + coin-fly, Wardrobe equip, 60% resale)

import { t } from '../../data/i18n.js';
import { CATALOG_ITEMS, CATALOG_MAP } from '../../data/catalog.js';
import { calcResaleCents, formatMoney } from '../../engine/money.js';
import {
  claimAllProperties,
  claimPropertyIncome,
  getAssetsResaleValueCents,
  getPropertyAccrual,
  getSetBonuses,
  sellCatalogItem,
} from '../../engine/economy.js';
import { icon, itemArtworkSvg } from '../../icons.js';
import { renderEmptyState } from '../overlays.js';
import { isReducedMotion } from '../../motion.js';
import { playCashRegister, playCoinChime, playTap } from '../../audio.js';
import { hapticLight, hapticSuccess } from '../../haptics.js';

export class AssetsApp {
  constructor(ctx) {
    this.ctx = ctx;
    this.tab = 'garage'; // 'garage' | 'properties' | 'wardrobe'
  }

  mount(bodyEl) {
    this.bodyEl = bodyEl;
    this.refresh();
  }

  refresh() {
    if (!this.bodyEl) return;
    const state = this.ctx.getState();
    const lang = state.settings.lang;
    const totalResale = getAssetsResaleValueCents(state);

    this.ctx.shell.setAppHeader(
      t(lang, 'assets.title'),
      `<span class="chip num" id="assets-balance-target" style="font-size:var(--text-xs)">${formatMoney(state.cashCents, lang, { compact: true })}</span>`
    );

    const ownedIds = Object.keys(state.ownedItems || {});
    const vehicles = ownedIds.map((id) => CATALOG_MAP[id]).filter((it) => it?.category === 'vehicles');
    const properties = ownedIds.map((id) => CATALOG_MAP[id]).filter((it) => it?.category === 'properties');
    const wardrobe = ownedIds.map((id) => CATALOG_MAP[id]).filter((it) => it?.category === 'wardrobe');

    let tabContent = '';
    if (this.tab === 'garage') tabContent = this._renderGarage(state, vehicles, lang);
    else if (this.tab === 'properties') tabContent = this._renderProperties(state, properties, lang);
    else tabContent = this._renderWardrobe(state, wardrobe, lang);

    const bonuses = getSetBonuses(state);

    this.bodyEl.innerHTML = `
      <div class="glass-card-raised" style="padding:var(--sp-3);display:flex;justify-content:space-between;align-items:center">
        <span class="text-muted" style="font-size:var(--text-xs)">${t(lang, 'assets.totalResale')}</span>
        <span class="num" style="font-weight:700;font-size:var(--text-lg)">${formatMoney(totalResale, lang)}</span>
      </div>

      <div class="set-bonus-grid" aria-label="${t(lang, 'assets.setBonusesTitle')}">
        <div class="set-bonus-pill ${bonuses.dripActive ? 'is-active' : ''}">
          <div style="font-size:11px;font-weight:700" class="${bonuses.dripActive ? 'text-pos' : ''}">${t(lang, 'assets.setDrip')}</div>
          <div class="text-muted" style="font-size:10px;line-height:1.25">${t(lang, 'assets.setDripDesc')}</div>
        </div>
        <div class="set-bonus-pill ${bonuses.garageActive ? 'is-active' : ''}">
          <div style="font-size:11px;font-weight:700" class="${bonuses.garageActive ? 'text-pos' : ''}">${t(lang, 'assets.setGarage')}</div>
          <div class="text-muted" style="font-size:10px;line-height:1.25">${t(lang, 'assets.setGarageDesc')}</div>
        </div>
        <div class="set-bonus-pill ${bonuses.baronActive ? 'is-active' : ''}">
          <div style="font-size:11px;font-weight:700" class="${bonuses.baronActive ? 'text-pos' : ''}">${t(lang, 'assets.setBaron')}</div>
          <div class="text-muted" style="font-size:10px;line-height:1.25">${t(lang, 'assets.setBaronDesc')}</div>
        </div>
      </div>

      <div class="seg-bar" role="tablist">
        <button type="button" class="seg-btn ${this.tab === 'garage' ? 'is-active' : ''}" data-atab="garage">${t(lang, 'assets.tabs.garage')} (${vehicles.length})</button>
        <button type="button" class="seg-btn ${this.tab === 'properties' ? 'is-active' : ''}" data-atab="properties">${t(lang, 'assets.tabs.properties')} (${properties.length})</button>
        <button type="button" class="seg-btn ${this.tab === 'wardrobe' ? 'is-active' : ''}" data-atab="wardrobe">${t(lang, 'assets.tabs.wardrobe')} (${wardrobe.length})</button>
      </div>

      ${tabContent}
    `;

    this.bodyEl.querySelectorAll('[data-atab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        playTap();
        hapticLight();
        this.tab = btn.dataset.atab;
        this.refresh();
      });
    });

    this.bodyEl.querySelectorAll('[data-goto-bazaar]').forEach((btn) => {
      btn.addEventListener('click', () => {
        playTap();
        this.ctx.shell.openApp('bazaar', null, { category: btn.dataset.gotoBazaar });
      });
    });

    this._wireActions();
    this._wireGarageParallax();
  }

  _renderGarage(state, vehicles, lang) {
    if (vehicles.length === 0) {
      return renderEmptyState(
        'empty',
        t(lang, 'assets.emptyGarage'),
        t(lang, 'assets.emptyGarageSub'),
        `<button type="button" class="btn btn-primary tactile" data-goto-bazaar="vehicles">${t(lang, 'apps.bazaar')}</button>`
      );
    }

    return `
      <div class="garage-carousel" id="garage-carousel">
        ${vehicles
          .map((v, idx) => {
            const [c1, c2] = v.art?.colors || ['#ff4d8d', '#0f172a'];
            const resale = calcResaleCents(v.priceCents);
            const rarityCls = v.rarity === 'epic' ? 'is-epic' : v.rarity === 'legendary' ? 'is-legendary' : '';
            return `
              <div class="glass-card garage-card ${rarityCls} anim-stagger" style="--stagger-i:${idx}">
                <div style="display:flex;align-items:center;justify-content:space-between">
                  <span class="showroom-badge">${t(lang, 'assets.showroomTag')} · #${String(idx + 1).padStart(2, '0')}</span>
                  <span class="rarity-line rarity-${v.rarity}">${t(lang, `common.rarity.${v.rarity}`)}</span>
                </div>
                <div class="garage-art" style="background:radial-gradient(circle at 50% 45%, ${c1}36, ${c2}aa)">
                  <div class="garage-art-inner" style="transition:transform 120ms linear">
                    ${itemArtworkSvg(v, 118)}
                  </div>
                </div>
                <div>
                  <h3 style="margin:0;font-size:var(--text-lg)">${t(lang, `items.${v.id}.name`)}</h3>
                </div>
                <div class="metric-grid-2">
                  <div class="metric-box">
                    <span class="widget-label">${t(lang, 'assets.speed')}</span>
                    <span class="num" style="font-weight:700">${v.specs?.speed || 200} km/h</span>
                  </div>
                  <div class="metric-box">
                    <span class="widget-label">${t(lang, 'assets.power')}</span>
                    <span class="num" style="font-weight:700">${v.specs?.power || 300} HP</span>
                  </div>
                </div>
                <button type="button" class="btn btn-ghost tactile" data-sell-asset="${v.id}">
                  ${t(lang, 'assets.sellAsset', { amount: formatMoney(resale, lang, { compact: true }) })}
                </button>
              </div>
            `;
          })
          .join('')}
      </div>
    `;
  }

  _renderProperties(state, properties, lang) {
    if (properties.length === 0) {
      return renderEmptyState(
        'empty',
        t(lang, 'assets.emptyProperties'),
        t(lang, 'assets.emptyPropertiesSub'),
        `<button type="button" class="btn btn-primary tactile" data-goto-bazaar="properties">${t(lang, 'apps.bazaar')}</button>`
      );
    }

    const now = Date.now();
    let totalClaimable = 0;
    const rows = properties.map((p, idx) => {
      const acc = getPropertyAccrual(state, p.id, now);
      totalClaimable += acc.netCents;
      const resale = calcResaleCents(p.priceCents);
      const [c1, c2] = p.art?.colors || ['#00e5c3', '#1e293b'];
      return `
        <div class="glass-card anim-stagger" style="padding:var(--sp-3);display:flex;flex-direction:column;gap:var(--sp-3);--stagger-i:${idx}">
          <div style="display:flex;align-items:center;gap:var(--sp-3)">
            <div class="item-art" style="width:60px;height:60px">${itemArtworkSvg(p, 60)}</div>
            <div style="flex:1;min-width:0">
              <div style="font-weight:700">${t(lang, `items.${p.id}.name`)}</div>
              <div class="text-muted num" style="font-size:var(--text-xs)">+${formatMoney(p.dailyGrossCents - p.dailyUpkeepCents, lang, { compact: true })} / 24h</div>
            </div>
            ${acc.capReached ? `<span class="chip text-warn">${t(lang, 'assets.capReached')}</span>` : `<span class="chip num text-accent-2" style="font-size:11px">${Math.round(acc.progress * 100)}%</span>`}
          </div>
          <div class="progress-track"><div class="progress-fill" style="transform:scaleX(${acc.progress.toFixed(3)})"></div></div>
          <div style="display:flex;justify-content:space-between;font-size:var(--text-xs)">
            <span class="text-muted">${t(lang, 'assets.accruedIncome')}: <strong class="num text-pos">+${formatMoney(acc.grossCents, lang)}</strong></span>
            <span class="text-muted">${t(lang, 'assets.upkeepDeducted')}: <strong class="num text-neg">-${formatMoney(acc.upkeepCents, lang)}</strong></span>
          </div>
          <div style="display:flex;gap:var(--sp-2)">
            <button type="button" class="btn btn-positive tactile" style="flex:1" data-claim-prop="${p.id}" ${acc.netCents <= 0 ? 'disabled' : ''}>
              ${t(lang, 'assets.claim')} (${formatMoney(acc.netCents, lang, { compact: true })})
            </button>
            <button type="button" class="btn btn-ghost tactile" data-sell-asset="${p.id}">
              ${formatMoney(resale, lang, { compact: true })}
            </button>
          </div>
        </div>
      `;
    });

    return `
      <button type="button" class="btn btn-primary tactile" id="claim-all-btn" ${totalClaimable <= 0 ? 'disabled' : ''}>
        ${icon('coin', 18)}
        <span>${t(lang, 'assets.claimAll')} · ${formatMoney(totalClaimable, lang)}</span>
      </button>
      ${rows.join('')}
    `;
  }

  _renderWardrobe(state, wardrobe, lang) {
    if (wardrobe.length === 0) {
      return renderEmptyState(
        'empty',
        t(lang, 'assets.emptyWardrobe'),
        t(lang, 'assets.emptyWardrobeSub'),
        `<button type="button" class="btn btn-primary tactile" data-goto-bazaar="wardrobe">${t(lang, 'apps.bazaar')}</button>`
      );
    }

    return wardrobe
      .map((w, idx) => {
        const isEquipped = state.equipped[w.slot] === w.id;
        const resale = calcResaleCents(w.priceCents);
        const [c1, c2] = w.art?.colors || ['#ff4d8d', '#7c5cff'];
        return `
          <div class="glass-card item-card anim-stagger" style="--stagger-i:${idx}">
            <div class="item-art" style="width:60px;height:60px">${itemArtworkSvg(w, 60)}</div>
            <div class="item-body">
              <div class="rarity-line rarity-${w.rarity}">${t(lang, `common.rarity.${w.rarity}`)}</div>
              <div style="font-weight:700">${t(lang, `items.${w.id}.name`)}</div>
              <div style="display:flex;gap:var(--sp-2);margin-top:var(--sp-1)">
                <button type="button" class="btn ${isEquipped ? 'btn-positive' : 'btn-primary'} tactile" style="min-height:36px;padding:var(--sp-1) var(--sp-3)" data-equip-id="${w.id}">
                  ${t(lang, isEquipped ? 'common.equipped' : 'common.equip')}
                </button>
                <button type="button" class="btn btn-ghost tactile" style="min-height:36px;padding:var(--sp-1) var(--sp-3)" data-sell-asset="${w.id}">
                  ${formatMoney(resale, lang, { compact: true })}
                </button>
              </div>
            </div>
          </div>
        `;
      })
      .join('');
  }

  _wireGarageParallax() {
    const carousel = document.getElementById('garage-carousel');
    if (!carousel || isReducedMotion()) return;
    carousel.addEventListener('scroll', () => {
      const center = carousel.scrollLeft + carousel.clientWidth / 2;
      carousel.querySelectorAll('.garage-card').forEach((card) => {
        const cardCenter = card.offsetLeft + card.clientWidth / 2;
        const delta = (cardCenter - center) / Math.max(1, carousel.clientWidth);
        const inner = card.querySelector('.garage-art-inner');
        if (inner) {
          inner.style.transform = `translate3d(${(delta * -26).toFixed(1)}px, 0, 0) scale(${(1 - Math.abs(delta) * 0.08).toFixed(3)})`;
        }
      });
    }, { passive: true });
  }

  _wireActions() {
    const state = this.ctx.getState();
    const targetEl = document.getElementById('assets-balance-target');

    this.bodyEl.querySelectorAll('[data-claim-prop]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const res = claimPropertyIncome(state, btn.dataset.claimProp, Date.now());
        if (!res.ok) return;
        playCoinChime();
        hapticSuccess();
        this.ctx.fx.flyCoins(btn, targetEl, 8);
        this.ctx.persist();
        this.ctx.handleProgression(res);
        this.refresh();
      });
    });

    document.getElementById('claim-all-btn')?.addEventListener('click', (e) => {
      const res = claimAllProperties(state, Date.now());
      if (!res.ok) return;
      playCoinChime();
      hapticSuccess();
      this.ctx.fx.flyCoins(e.currentTarget, targetEl, 14);
      this.ctx.persist();
      this.ctx.handleProgression(res);
      this.refresh();
    });

    this.bodyEl.querySelectorAll('[data-equip-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const item = CATALOG_MAP[btn.dataset.equipId];
        if (!item || !item.slot) return;
        playTap();
        hapticLight();
        if (state.equipped[item.slot] === item.id) {
          delete state.equipped[item.slot];
        } else {
          state.equipped[item.slot] = item.id;
        }
        this.ctx.persist();
        this.refresh();
      });
    });

    this.bodyEl.querySelectorAll('[data-sell-asset]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const item = CATALOG_MAP[btn.dataset.sellAsset];
        if (!item) return;
        const lang = state.settings.lang;
        const resale = calcResaleCents(item.priceCents);
        this.ctx.sheet.open(`
          <h3 style="margin:0;font-size:var(--text-lg)">${t(lang, 'bazaar.confirmSell')}</h3>
          <p class="text-muted" style="margin:0;font-size:var(--text-sm)">${t(lang, `items.${item.id}.name`)} → <strong class="num text-pos">${formatMoney(resale, lang)}</strong></p>
          <div class="metric-grid-2" style="margin-top:var(--sp-2)">
            <button type="button" class="btn btn-ghost tactile" id="sell-cancel">${t(lang, 'common.cancel')}</button>
            <button type="button" class="btn btn-negative tactile" id="sell-ok">${t(lang, 'common.sell')}</button>
          </div>
        `, {
          onMount: (el) => {
            el.querySelector('#sell-cancel')?.addEventListener('click', () => this.ctx.sheet.close());
            el.querySelector('#sell-ok')?.addEventListener('click', () => {
              const res = sellCatalogItem(state, item.id, Date.now());
              if (res.ok) {
                playCashRegister();
                hapticSuccess();
                this.ctx.persist();
                this.ctx.sheet.close();
                this.refresh();
              }
            });
          },
        });
      });
    });
  }
}
