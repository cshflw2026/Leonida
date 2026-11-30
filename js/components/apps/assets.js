// App 5: Assets (Garage parallax carousel, Properties income claim + coin-fly, Wardrobe equip, 60% resale)

import { t } from '../../data/i18n.js';
import { CATALOG_ITEMS, CATALOG_MAP } from '../../data/catalog.js';
import { BURNER_CONTACT_MAP } from '../../data/burner.js';
import { calcResaleCents, formatMoney } from '../../engine/money.js';
import {
  claimAllProperties,
  claimContractReward,
  claimPropertyIncome,
  claimViceOp,
  executeHeist,
  getAssetsResaleValueCents,
  getHeistOdds,
  getOpSuccessChancePct,
  getPropertyAccrual,
  getPropertyUpgradeCostCents,
  getSetBonuses,
  getSyndicateContracts,
  getVehicleRaceProfile,
  getVehicleUpgradeCostCents,
  HEIST_CREW,
  HEIST_MAP,
  HEISTS,
  MAX_ACTIVE_OPS,
  MAX_PROPERTY_LEVEL,
  MAX_VEHICLE_UPGRADE_LEVEL,
  sellCatalogItem,
  setVehicleUnderglow,
  startViceOp,
  STREET_RACE_TRACKS,
  UNDERGLOW_COLORS,
  upgradeProperty,
  upgradeVehiclePart,
  VEHICLE_UPGRADE_PARTS,
  VICE_OPS,
  VICE_OP_MAP,
} from '../../engine/economy.js';
import { icon, itemArtworkSvg } from '../../icons.js';
import { renderEmptyState } from '../overlays.js';
import { attachHoloTilt, isReducedMotion } from '../../motion.js';
import { playCashRegister, playCoinChime, playEngineRev, playTap } from '../../audio.js';
import { hapticHeavy, hapticLight, hapticSuccess } from '../../haptics.js';

export class AssetsApp {
  constructor(ctx) {
    this.ctx = ctx;
    this.tab = 'garage'; // 'garage' | 'properties' | 'ops' | 'heists' | 'wardrobe'
    this.lastOpBanner = null;
    this.lastHeistBanner = null;
    this.selectedHeistId = HEISTS[0].id;
    this.selectedHeistApproach = 'standard'; // 'standard' | 'stealth' | 'loud'
    this.selectedHeistCrewId = '';
    this.selectedHeistVehicleId = '';
    this.selectedHeistWardrobeId = '';
    this.selectedHeistGearId = '';
    this.selectedGarageVehicleId = null;
  }

  mount(bodyEl, params = {}) {
    this.bodyEl = bodyEl;
    if (params.tab && ['garage', 'properties', 'ops', 'heists', 'wardrobe'].includes(params.tab)) {
      this.tab = params.tab;
    }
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
    else if (this.tab === 'ops') tabContent = this._renderOps(state, lang);
    else if (this.tab === 'heists') tabContent = this._renderHeists(state, vehicles, wardrobe, lang);
    else tabContent = this._renderWardrobe(state, wardrobe, lang);

    const bonuses = getSetBonuses(state);
    const activeOpsCount = (state.activeOps || []).length;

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
        <button type="button" class="seg-btn ${this.tab === 'ops' ? 'is-active' : ''}" data-atab="ops">${t(lang, 'assets.tabs.ops')}${activeOpsCount ? ` (${activeOpsCount})` : ''}</button>
        <button type="button" class="seg-btn ${this.tab === 'heists' ? 'is-active' : ''}" data-atab="heists">${t(lang, 'assets.tabs.heists')}</button>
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
    const racesWon = state.stats?.racesWon || 0;
    const heat = state.heat || 0;

    if (vehicles.length === 0) {
      const rentalProf = getVehicleRaceProfile(null);
      return `
        <div class="glass-card showroom-stage-card anim-stagger" id="showroom-stage-card" style="--stagger-i:0">
          <div class="showroom-top-row">
            <span class="showroom-badge">${t(lang, 'assets.showroom.stageLabel')}</span>
            <span class="chip num" style="font-size:10px">${t(lang, 'assets.showroom.racesWonStat', { n: racesWon })}</span>
          </div>
          <div class="showroom-podium" id="showroom-podium">
            <div class="showroom-turntable" aria-hidden="true"></div>
            <div class="showroom-vehicle-wrap" id="showroom-vehicle-wrap">
              ${icon('car', 68)}
            </div>
          </div>
          <div>
            <h3 style="margin:0;font-size:var(--text-lg)">${t(lang, 'assets.showroom.rentalTitle')}</h3>
            <p class="text-muted" style="margin:4px 0 0;font-size:var(--text-xs)">${t(lang, 'assets.showroom.rentalSub')}</p>
          </div>
          <div class="showroom-chips num">
            <span class="chip text-pos" style="font-size:11px">${t(lang, 'assets.showroom.multLabel', { mult: rentalProf.payoutMult.toFixed(2) })}</span>
            <span class="chip text-accent-2" style="font-size:11px">${t(lang, 'assets.showroom.shieldLabel', { n: rentalProf.maxShield })}</span>
          </div>
          <div class="metric-grid-2">
            <button type="button" class="btn btn-primary tactile" id="showroom-race-btn">
              ${icon('flame', 16)}
              <span>${t(lang, 'assets.showroom.raceBtn')}</span>
            </button>
            <button type="button" class="btn btn-ghost tactile" data-goto-bazaar="vehicles">
              <span>${t(lang, 'apps.bazaar')}</span>
            </button>
          </div>
          ${
            heat >= 20
              ? `<button type="button" class="btn btn-ghost tactile" id="showroom-escape-btn" style="border-color:rgba(255,92,119,0.5);color:var(--negative)">
                  ${icon('alert', 15)}<span>${t(lang, 'assets.showroom.escapeBtn')}</span>
                </button>`
              : ''
          }
        </div>
      `;
    }

    let hero = vehicles.find((v) => v.id === this.selectedGarageVehicleId);
    if (!hero) {
      hero = [...vehicles].sort((a, b) => (b.specs?.speed || 0) - (a.specs?.speed || 0))[0];
      this.selectedGarageVehicleId = hero.id;
    }

    const heroTuning = state.vehicleTuning?.[hero.id] || { turbo: 0, armor: 0, nitro: 0, tires: 0, underglow: null };
    const prof = getVehicleRaceProfile(hero, heroTuning);
    const [hc1, hc2] = prof.colors;
    const speedFill = Math.min(1, prof.speed / 440);
    const powerFill = Math.min(1, prof.power / 1400);
    const neonInstallCost = heroTuning.underglow ? 0 : 120_000;

    const tuningRowsHtml = VEHICLE_UPGRADE_PARTS.map((part) => {
      const curLvl = heroTuning[part] || 0;
      const isMax = curLvl >= MAX_VEHICLE_UPGRADE_LEVEL;
      const cost = getVehicleUpgradeCostCents(hero.id, part, curLvl);
      const canBuy = !isMax && state.cashCents >= cost;
      return `
        <div class="tuning-part-box">
          <div style="display:flex;justify-content:space-between;align-items:center">
            <span style="font-size:var(--text-xs);font-weight:700">${t(lang, `assets.tuning.${part}`)}</span>
            <span class="chip num text-accent-2" style="font-size:10px;padding:1px 6px">Lv.${curLvl}/${MAX_VEHICLE_UPGRADE_LEVEL}</span>
          </div>
          <button type="button" class="btn ${isMax ? 'btn-ghost' : 'btn-primary'} tactile" style="min-height:32px;font-size:11px;padding:4px 8px" data-tune-vehicle="${hero.id}" data-tune-part="${part}" ${canBuy ? '' : 'disabled'}>
            ${isMax ? t(lang, 'assets.tuning.maxLvl') : formatMoney(cost, lang, { compact: true })}
          </button>
        </div>
      `;
    }).join('');

    const swatchesHtml = UNDERGLOW_COLORS.map((hex) => {
      const active = heroTuning.underglow === hex;
      return `<button type="button" class="underglow-swatch tactile ${active ? 'is-active' : ''}" data-neon-vehicle="${hero.id}" data-neon-color="${hex}" style="background:${hex}" aria-label="Neon ${hex}"></button>`;
    }).join('');

    return `
      <div class="glass-card showroom-stage-card ${hero.rarity === 'legendary' ? 'is-legendary' : ''} anim-stagger" id="showroom-stage-card" style="--stagger-i:0">
        <div class="showroom-top-row">
          <span class="showroom-badge">${t(lang, 'assets.showroom.stageLabel')}</span>
          <span class="chip num" style="font-size:10px">${t(lang, 'assets.showroom.racesWonStat', { n: racesWon })}</span>
        </div>

        <div class="showroom-podium" id="showroom-podium" style="background:radial-gradient(circle at 50% 48%, ${prof.underglow ? `${prof.underglow}55` : `${hc1}40`}, ${hc2}aa 72%, rgba(9,12,24,0.92))">
          <div class="showroom-turntable" aria-hidden="true"></div>
          <div class="showroom-vehicle-wrap" id="showroom-vehicle-wrap">
            ${itemArtworkSvg(hero, 134)}
          </div>
        </div>

        <div style="display:flex;align-items:flex-start;justify-content:space-between;gap:var(--sp-2)">
          <div>
            <div class="rarity-line rarity-${hero.rarity}">${t(lang, `common.rarity.${hero.rarity}`)}</div>
            <h3 style="margin:0;font-size:var(--text-lg)">${t(lang, `items.${hero.id}.name`)}</h3>
          </div>
          <div class="showroom-chips num">
            <span class="chip text-pos" style="font-size:11px">${t(lang, 'assets.showroom.multLabel', { mult: prof.payoutMult.toFixed(2) })}</span>
            <span class="chip text-accent-2" style="font-size:11px">${t(lang, 'assets.showroom.shieldLabel', { n: prof.maxShield })}</span>
          </div>
        </div>

        <div class="showroom-meters">
          <div class="showroom-meter">
            <div class="showroom-meter-head num">
              <span class="text-muted">${t(lang, 'assets.speed')}</span>
              <strong>${prof.speed} km/h</strong>
            </div>
            <div class="progress-track"><div class="progress-fill" style="transform:scaleX(${speedFill.toFixed(3)})"></div></div>
          </div>
          <div class="showroom-meter">
            <div class="showroom-meter-head num">
              <span class="text-muted">${t(lang, 'assets.power')}</span>
              <strong>${prof.power} HP</strong>
            </div>
            <div class="progress-track"><div class="progress-fill is-power" style="transform:scaleX(${powerFill.toFixed(3)})"></div></div>
          </div>
        </div>

        <div class="metric-grid-2">
          <button type="button" class="btn btn-ghost tactile" id="showroom-rev-btn" data-rev-power="${prof.power}">
            ${icon('radio', 16)}
            <span>${t(lang, 'assets.showroom.revBtn')}</span>
          </button>
          <button type="button" class="btn btn-primary tactile" id="showroom-race-btn">
            ${icon('flame', 16)}
            <span>${t(lang, 'assets.showroom.raceBtn')}</span>
          </button>
        </div>

        ${
          heat >= 20
            ? `<button type="button" class="btn btn-ghost tactile" id="showroom-escape-btn" style="border-color:rgba(255,92,119,0.5);color:var(--negative)">
                ${icon('alert', 15)}<span>${t(lang, 'assets.showroom.escapeBtn')}</span>
              </button>`
            : ''
        }

        <div class="tuning-panel">
          <div style="display:flex;justify-content:space-between;align-items:center">
            <span class="widget-label" style="font-weight:700">${t(lang, 'assets.tuning.title')}</span>
            <span class="text-muted num" style="font-size:10px">Nitro x${prof.nitroMult.toFixed(2)}</span>
          </div>
          <div class="tuning-grid">${tuningRowsHtml}</div>
          <div style="display:flex;justify-content:space-between;align-items:center;gap:var(--sp-2);margin-top:4px">
            <span class="text-muted" style="font-size:11px">${t(lang, 'assets.tuning.underglow')} · ${neonInstallCost > 0 ? formatMoney(neonInstallCost, lang, { compact: true }) : t(lang, 'assets.tuning.freeSwap')}</span>
            <div class="underglow-row">${swatchesHtml}</div>
          </div>
        </div>
      </div>

      <div class="garage-carousel" id="garage-carousel">
        ${vehicles
          .map((v, idx) => {
            const [c1, c2] = v.art?.colors || ['#ff4d8d', '#0f172a'];
            const ownedV = state.ownedItems?.[v.id];
            const resale = calcResaleCents(v.priceCents + (ownedV?.upgradeInvestedCents || 0));
            const rarityCls = v.rarity === 'epic' ? 'is-epic' : v.rarity === 'legendary' ? 'is-legendary' : '';
            const isSelected = v.id === hero.id;
            const vProf = getVehicleRaceProfile(v, state.vehicleTuning?.[v.id]);
            return `
              <div class="glass-card garage-card ${rarityCls} ${isSelected ? 'is-selected-ride' : ''} anim-stagger" style="--stagger-i:${Math.min(idx + 1, 8)}" data-select-vehicle="${v.id}">
                <div style="display:flex;align-items:center;justify-content:space-between">
                  <span class="showroom-badge">${t(lang, 'assets.showroomTag')} · #${String(idx + 1).padStart(2, '0')}</span>
                  <span class="chip text-pos num" style="font-size:10px;padding:1px 6px">x${vProf.payoutMult.toFixed(2)}</span>
                </div>
                <div class="garage-art" style="background:radial-gradient(circle at 50% 45%, ${c1}36, ${c2}aa)">
                  <div class="garage-art-inner" style="transition:transform 120ms linear">
                    ${itemArtworkSvg(v, 108)}
                  </div>
                </div>
                <div>
                  <h3 style="margin:0;font-size:var(--text-base)">${t(lang, `items.${v.id}.name`)}</h3>
                  <div class="text-muted num" style="font-size:var(--text-xs)">${vProf.speed} km/h · ${vProf.power} HP</div>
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
      const owned = state.ownedItems[p.id];
      const resale = calcResaleCents(p.priceCents + (owned?.upgradeInvestedCents || 0));
      const lvl = acc.level || 1;
      const nextCost = getPropertyUpgradeCostCents(p.id, lvl);
      const canUpgrade = lvl < MAX_PROPERTY_LEVEL && state.cashCents >= nextCost;
      const lvlNetDaily = Math.round(
        p.dailyGrossCents * (1 + (lvl - 1) * 0.35) - p.dailyUpkeepCents * (1 + (lvl - 1) * 0.15)
      );

      return `
        <div class="glass-card anim-stagger" style="padding:var(--sp-3);display:flex;flex-direction:column;gap:var(--sp-3);--stagger-i:${idx}">
          <div style="display:flex;align-items:center;gap:var(--sp-3)">
            <div class="item-art" style="width:60px;height:60px">${itemArtworkSvg(p, 60)}</div>
            <div style="flex:1;min-width:0">
              <div style="display:flex;align-items:center;gap:var(--sp-2)">
                <span style="font-weight:700">${t(lang, `items.${p.id}.name`)}</span>
                <span class="chip text-warn num" style="font-size:10px;padding:1px 6px">LV.${lvl}</span>
              </div>
              <div class="text-muted num" style="font-size:var(--text-xs)">+${formatMoney(lvlNetDaily, lang, { compact: true })} / 24h</div>
            </div>
            ${acc.capReached ? `<span class="chip text-warn">${t(lang, 'assets.capReached')}</span>` : `<span class="chip num text-accent-2" style="font-size:11px">${Math.round(acc.progress * 100)}%</span>`}
          </div>
          <div class="progress-track"><div class="progress-fill" style="transform:scaleX(${acc.progress.toFixed(3)})"></div></div>
          <div style="display:flex;justify-content:space-between;font-size:var(--text-xs)">
            <span class="text-muted">${t(lang, 'assets.accruedIncome')}: <strong class="num text-pos">+${formatMoney(acc.grossCents, lang)}</strong></span>
            <span class="text-muted">${t(lang, 'assets.upkeepDeducted')}: <strong class="num text-neg">-${formatMoney(acc.upkeepCents, lang)}</strong></span>
          </div>
          <div style="display:flex;gap:var(--sp-2);flex-wrap:wrap">
            <button type="button" class="btn btn-positive tactile" style="flex:1" data-claim-prop="${p.id}" ${acc.netCents <= 0 ? 'disabled' : ''}>
              ${t(lang, 'assets.claim')} (${formatMoney(acc.netCents, lang, { compact: true })})
            </button>
            ${
              lvl < MAX_PROPERTY_LEVEL
                ? `<button type="button" class="btn btn-primary tactile" data-upgrade-prop="${p.id}" ${canUpgrade ? '' : 'disabled'}>
                    ${t(lang, 'assets.upgradeProp', { next: lvl + 1 })} · ${formatMoney(nextCost, lang, { compact: true })}
                  </button>`
                : `<span class="chip text-warn">${t(lang, 'assets.maxLevel')}</span>`
            }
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

  _renderOps(state, lang) {
    const curTick = state.market?.tickIndex || 0;
    const active = state.activeOps || [];
    const opsFull = active.length >= MAX_ACTIVE_OPS;

    const resultBanner = this.lastOpBanner
      ? `<div class="glass-card" style="padding:var(--sp-3);border-color:${this.lastOpBanner.won ? 'var(--positive)' : 'var(--negative)'}">
          <div style="font-size:var(--text-xs);font-weight:700" class="${this.lastOpBanner.won ? 'text-pos' : 'text-neg'}">${this.lastOpBanner.msg}</div>
        </div>`
      : '';

    const activeHtml = active
      .map((entry) => {
        const op = VICE_OP_MAP[entry.opId];
        if (!op) return '';
        const ticksLeft = Math.max(0, entry.endTick - curTick);
        const totalTicks = Math.max(1, entry.endTick - entry.startTick);
        const pct = Math.min(1, Math.max(0.05, (totalTicks - ticksLeft) / totalTicks));
        const ready = ticksLeft === 0;
        return `
          <div class="glass-card-raised" style="padding:var(--sp-3);display:flex;flex-direction:column;gap:var(--sp-2);border-color:${ready ? 'var(--positive)' : 'var(--accent)'}">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:var(--sp-2)">
              <span style="font-weight:700;font-size:var(--text-sm)">${t(lang, `assets.ops.${op.id}.name`)}</span>
              <span class="chip num ${ready ? 'text-pos' : 'text-accent'}" style="font-size:11px">${ready ? t(lang, 'assets.opClaimWin') : t(lang, 'assets.opInProgress', { n: ticksLeft })}</span>
            </div>
            <div class="progress-track"><div class="progress-fill" style="transform:scaleX(${pct.toFixed(3)})"></div></div>
            <div style="display:flex;justify-content:space-between;align-items:center;font-size:var(--text-xs)">
              <span class="text-muted num">${t(lang, 'assets.opPayout')}: <strong class="text-pos">+${formatMoney(entry.payoutCents, lang, { compact: true })}</strong> · ${entry.chancePct}%</span>
              ${
                ready
                  ? `<button type="button" class="btn btn-positive tactile" style="min-height:36px;padding:var(--sp-1) var(--sp-3)" data-claim-op="${entry.uid}">${t(lang, 'assets.opClaimWin')}</button>`
                  : ''
              }
            </div>
          </div>
        `;
      })
      .join('');

    const catalogHtml = VICE_OPS.map((op, idx) => {
      const { chancePct, bonusActive } = getOpSuccessChancePct(state, op);
      const canAfford = state.cashCents >= op.stakeCents && !opsFull;
      return `
        <div class="glass-card anim-stagger" style="padding:var(--sp-3);display:flex;flex-direction:column;gap:var(--sp-2);--stagger-i:${idx}">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:var(--sp-2)">
            <span style="font-weight:700;font-size:var(--text-base)">${t(lang, `assets.ops.${op.id}.name`)}</span>
            <span class="chip num ${bonusActive ? 'text-pos' : 'text-warn'}" style="font-size:11px">${t(lang, 'assets.opChance')}: ${chancePct}%</span>
          </div>
          <p class="text-muted" style="margin:0;font-size:var(--text-xs)">${t(lang, `assets.ops.${op.id}.desc`)}</p>
          <div style="font-size:11px" class="${bonusActive ? 'text-pos' : 'text-muted'}">
            ● ${t(lang, `assets.opsBonus.${op.bonusType}`, { pct: op.bonusPct })}
          </div>
          <div style="display:flex;justify-content:space-between;align-items:center;gap:var(--sp-2);padding-top:var(--sp-1);border-top:1px solid var(--border)">
            <div class="num" style="font-size:var(--text-xs)">
              <span class="text-muted">${t(lang, 'assets.opDuration', { n: op.durationTicks })} · </span>
              <span class="text-pos" style="font-weight:700">${formatMoney(op.payoutCents, lang, { compact: true })}</span>
            </div>
            <button type="button" class="btn btn-primary tactile" style="min-height:38px;padding:var(--sp-1) var(--sp-3)" data-start-op="${op.id}" ${canAfford ? '' : 'disabled'}>
              ${t(lang, 'assets.opStart', { amount: formatMoney(op.stakeCents, lang, { compact: true }) })}
            </button>
          </div>
        </div>
      `;
    }).join('');

    const contracts = getSyndicateContracts(state);
    const contractsHtml = contracts
      .map((c) => {
        const ratio = Math.min(1, c.progress / Math.max(1, c.target));
        return `
          <div class="contract-row">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:var(--sp-2)">
              <span style="font-weight:700;font-size:var(--text-xs)">${t(lang, `assets.contracts.list.${c.id}`)}</span>
              <span class="num text-pos" style="font-size:11px;font-weight:700">+${formatMoney(c.rewardCents, lang, { compact: true })}</span>
            </div>
            <div style="display:flex;align-items:center;gap:var(--sp-2)">
              <div class="progress-track" style="flex:1"><div class="progress-fill" style="transform:scaleX(${ratio.toFixed(2)})"></div></div>
              <span class="num text-muted" style="font-size:10px">${c.progress}/${c.target}</span>
              ${
                c.claimed
                  ? `<span class="chip text-muted" style="font-size:10px;padding:1px 6px">${t(lang, 'assets.contracts.claimed')}</span>`
                  : `<button type="button" class="btn btn-positive tactile" style="min-height:28px;font-size:10px;padding:2px 8px" data-claim-contract="${c.id}" ${c.completed ? '' : 'disabled'}>${t(lang, 'assets.contracts.claim')}</button>`
              }
            </div>
          </div>
        `;
      })
      .join('');

    return `
      <div class="glass-card" style="padding:var(--sp-3);font-size:var(--text-xs);color:var(--text-secondary)">
        <div style="font-weight:700;color:var(--text);margin-bottom:2px">${t(lang, 'assets.opTitle')} (${active.length}/${MAX_ACTIVE_OPS})</div>
        <div>${t(lang, 'assets.opSub')}</div>
      </div>
      ${resultBanner}
      ${activeHtml}
      ${opsFull ? `<div class="text-warn" style="font-size:var(--text-xs)">${t(lang, 'assets.opMaxReached')}</div>` : ''}
      ${catalogHtml}
      <div class="glass-card" style="padding:var(--sp-3);display:flex;flex-direction:column;gap:var(--sp-2)">
        <div style="font-weight:700;font-size:var(--text-sm)">${t(lang, 'assets.contracts.title')}</div>
        <div class="text-muted" style="font-size:11px">${t(lang, 'assets.contracts.sub')}</div>
        <div style="display:flex;flex-direction:column;gap:8px">${contractsHtml}</div>
      </div>
    `;
  }

  _renderHeists(state, vehicles, wardrobe, lang) {
    const ownedIds = Object.keys(state.ownedItems || {});
    const tacticalGear = ownedIds
      .map((id) => CATALOG_MAP[id])
      .filter((it) => it?.subcategory === 'heist_gear');

    if (this.selectedHeistVehicleId && !state.ownedItems?.[this.selectedHeistVehicleId]) {
      this.selectedHeistVehicleId = '';
    }
    if (!this.selectedHeistVehicleId && vehicles.length > 0) {
      this.selectedHeistVehicleId = vehicles[0].id;
    }
    if (this.selectedHeistWardrobeId && !state.ownedItems?.[this.selectedHeistWardrobeId]) {
      this.selectedHeistWardrobeId = '';
    }
    if (!this.selectedHeistWardrobeId && wardrobe.length > 0) {
      this.selectedHeistWardrobeId = wardrobe[0].id;
    }
    if (this.selectedHeistGearId && !state.ownedItems?.[this.selectedHeistGearId]) {
      this.selectedHeistGearId = '';
    }
    if (!this.selectedHeistGearId && tacticalGear.length > 0) {
      this.selectedHeistGearId = tacticalGear[0].id;
    }

    const heist = HEIST_MAP[this.selectedHeistId] || HEISTS[0];
    const odds = getHeistOdds(
      state,
      heist.id,
      this.selectedHeistVehicleId || null,
      this.selectedHeistWardrobeId || null,
      {
        approach: this.selectedHeistApproach,
        crewId: this.selectedHeistCrewId || null,
        tacticalGearId: this.selectedHeistGearId || null,
      }
    );
    const heat = state.heat || 0;
    const heatBlocked = heat >= 90;
    const canLaunch = !heatBlocked && state.cashCents >= heist.stakeCents;

    const bannerHtml = this.lastHeistBanner
      ? `<div class="glass-card" style="padding:var(--sp-3);display:flex;flex-direction:column;gap:6px;border-color:${this.lastHeistBanner.won ? 'var(--positive)' : 'var(--negative)'}">
          <div style="font-size:var(--text-xs);font-weight:700" class="${this.lastHeistBanner.won ? 'text-pos' : 'text-neg'}">${this.lastHeistBanner.msg}</div>
          ${this.lastHeistBanner.shockMsg ? `<div class="text-warn num" style="font-size:11px">${this.lastHeistBanner.shockMsg}</div>` : ''}
          ${
            this.lastHeistBanner.needsEscape
              ? `<button type="button" class="btn btn-primary tactile" style="min-height:36px;font-size:var(--text-xs)" id="heist-escape-3d-btn">
                  ${icon('flame', 14)}<span>${t(lang, 'assets.heists.escapeLaunchBtn')}</span>
                </button>`
              : ''
          }
        </div>`
      : '';

    const approaches = ['standard', 'stealth', 'loud'];

    return `
      <div class="glass-card" style="padding:var(--sp-3);font-size:var(--text-xs);color:var(--text-secondary)">
        <div style="font-weight:700;color:var(--text);margin-bottom:2px">${t(lang, 'assets.heists.title')}</div>
        <div>${t(lang, 'assets.heists.sub')}</div>
      </div>

      ${bannerHtml}

      <div class="glass-card heist-stage-card">
        <div class="widget-label" style="font-weight:700">${t(lang, 'assets.heists.stepTarget')}</div>
        <div class="heist-target-list">
          ${HEISTS.map((h) => {
            const active = h.id === heist.id;
            return `
              <button type="button" class="heist-choice-btn tactile ${active ? 'is-selected' : ''}" data-heist-target="${h.id}">
                <div style="display:flex;justify-content:space-between;align-items:center;gap:var(--sp-2)">
                  <span style="font-weight:700;font-size:var(--text-sm)">${t(lang, `assets.heists.list.${h.id}.name`)}</span>
                  <span class="chip num text-warn" style="font-size:10px">${t(lang, 'assets.heists.heatGain', { n: h.heatGain })}</span>
                </div>
                <div class="text-muted" style="font-size:11px;text-align:left">${t(lang, `assets.heists.list.${h.id}.desc`)}</div>
                <div style="display:flex;justify-content:space-between;font-size:11px;margin-top:2px" class="num">
                  <span class="text-muted">${t(lang, 'assets.heists.stake')}: ${formatMoney(h.stakeCents, lang, { compact: true })}</span>
                  <span class="text-pos" style="font-weight:700">${t(lang, 'assets.heists.haul')}: ${formatMoney(h.haulCents, lang, { compact: true })}</span>
                </div>
              </button>
            `;
          }).join('')}
        </div>
      </div>

      <div class="glass-card heist-stage-card">
        <div class="widget-label" style="font-weight:700">${t(lang, 'assets.heists.stepApproach')}</div>
        <div class="heist-approach-row">
          ${approaches
            .map(
              (ap) => `<button type="button" class="chip chip-btn tactile ${this.selectedHeistApproach === ap ? 'btn-primary' : 'text-muted'}" style="flex:1;justify-content:center;font-size:11px" data-heist-approach="${ap}">${t(lang, `assets.heists.approaches.${ap}`)}</button>`
            )
            .join('')}
        </div>

        <div class="widget-label" style="font-weight:700;margin-top:var(--sp-2)">${t(lang, 'assets.heists.stepCrew')}</div>
        <select class="heist-select" id="heist-crew-select">
          <option value="">${t(lang, 'assets.heists.noCrew')}</option>
          ${HEIST_CREW.map((c) => {
            const name = BURNER_CONTACT_MAP[c.id]?.name || c.id;
            const rep = state.burner?.rep?.[c.id] || 0;
            return `<option value="${c.id}" ${this.selectedHeistCrewId === c.id ? 'selected' : ''}>${name} (Rep ${rep} · -${c.cutPct}% ${t(lang, 'assets.heists.cutLabel')})</option>`;
          }).join('')}
        </select>

        <div class="widget-label" style="font-weight:700;margin-top:var(--sp-2)">${t(lang, 'assets.heists.stepVehicle')}</div>
        <select class="heist-select" id="heist-vehicle-select">
          <option value="">${t(lang, 'assets.heists.noVehicle')}</option>
          ${vehicles
            .map(
              (v) =>
                `<option value="${v.id}" ${this.selectedHeistVehicleId === v.id ? 'selected' : ''}>${t(lang, `items.${v.id}.name`)} (${t(lang, `common.rarity.${v.rarity}`)})</option>`
            )
            .join('')}
        </select>

        <div class="widget-label" style="font-weight:700;margin-top:var(--sp-2)">${t(lang, 'assets.heists.stepGear')}</div>
        <select class="heist-select" id="heist-wardrobe-select">
          <option value="">${t(lang, 'assets.heists.noGear')}</option>
          ${wardrobe
            .map(
              (w) =>
                `<option value="${w.id}" ${this.selectedHeistWardrobeId === w.id ? 'selected' : ''}>${t(lang, `items.${w.id}.name`)} (${t(lang, `common.rarity.${w.rarity}`)})</option>`
            )
            .join('')}
        </select>

        <div class="widget-label" style="font-weight:700;margin-top:var(--sp-2)">${t(lang, 'assets.heists.stepTactical')}</div>
        <select class="heist-select" id="heist-tactical-select">
          <option value="">${t(lang, 'assets.heists.noTactical')}</option>
          ${tacticalGear
            .map(
              (g) =>
                `<option value="${g.id}" ${this.selectedHeistGearId === g.id ? 'selected' : ''}>${t(lang, `items.${g.id}.name`)}</option>`
            )
            .join('')}
        </select>
      </div>

      <div class="glass-card-raised heist-stage-card">
        <div style="display:flex;justify-content:space-between;align-items:center">
          <div>
            <div class="text-muted" style="font-size:var(--text-xs)">${t(lang, 'assets.heists.oddsLabel')}</div>
            <div class="text-pos num" style="font-size:12px;font-weight:700">~${formatMoney(odds.estimatedHaulCents, lang, { compact: true })}</div>
          </div>
          <span class="num text-pos" style="font-weight:700;font-size:var(--text-xl)">${odds.chancePct}%</span>
        </div>
        <div class="text-muted num" style="font-size:11px">
          Base ${heist.baseChancePct}% · Veh +${odds.vehicleBonus}% · Gear +${odds.gearBonus + odds.tacticalBonus}% · Crew +${odds.crewBonus}% · Turf +${odds.turfBonus}%
        </div>
        ${heatBlocked ? `<div class="text-neg" style="font-size:var(--text-xs);font-weight:600">${t(lang, 'assets.heists.heatBlocked')}</div>` : ''}
        <button type="button" class="btn btn-primary tactile" id="execute-heist-btn" ${canLaunch ? '' : 'disabled'}>
          ${icon('flame', 16)}
          <span>${t(lang, 'assets.heists.launch', { amount: formatMoney(heist.stakeCents, lang, { compact: true }) })}</span>
        </button>
      </div>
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
    const heroCard = document.getElementById('showroom-stage-card');
    if (heroCard) attachHoloTilt(heroCard, 5);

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

  _openTrackPickerSheet(state, vehicleId) {
    const lang = state.settings.lang;
    const item = vehicleId && state.ownedItems?.[vehicleId] ? CATALOG_MAP[vehicleId] : null;
    const tuning = vehicleId ? state.vehicleTuning?.[vehicleId] || null : null;
    const profile = getVehicleRaceProfile(item, tuning);
    const vehicleName = item ? t(lang, `items.${item.id}.name`) : t(lang, 'assets.showroom.rentalTitle');

    const rowsHtml = STREET_RACE_TRACKS.map((tr) => {
      const canSpeed = profile.speed >= tr.minSpeed;
      const canCash = state.cashCents >= tr.stakeCents;
      const disabled = !canSpeed || !canCash;
      const estBase = Math.round(tr.baseRewardCents * profile.payoutMult);
      const stakeTxt = tr.stakeCents > 0 ? formatMoney(tr.stakeCents, lang, { compact: true }) : t(lang, 'assets.showroom.stakeFree');

      return `
        <button type="button" class="glass-card heist-choice-btn tactile" data-launch-track="${tr.id}" ${disabled ? 'disabled' : ''}>
          <div style="display:flex;justify-content:space-between;align-items:center;gap:var(--sp-2);width:100%">
            <strong style="font-size:var(--text-sm)">${t(lang, `assets.race.tracks.${tr.id}.name`)}</strong>
            <span class="chip num ${canCash ? 'text-pos' : 'text-neg'}" style="font-size:10px">${stakeTxt}</span>
          </div>
          <div class="text-muted" style="font-size:var(--text-xs)">${t(lang, `assets.race.tracks.${tr.id}.desc`)}</div>
          <div style="display:flex;justify-content:space-between;align-items:center;width:100%;font-size:11px;margin-top:2px" class="num">
            <span class="text-pos">+${formatMoney(estBase, lang, { compact: true })}+</span>
            ${
              !canSpeed
                ? `<span class="text-neg">${t(lang, 'assets.showroom.minSpeedReq', { speed: tr.minSpeed })}</span>`
                : `<span class="text-muted">+${tr.heatGain}% Heat</span>`
            }
          </div>
        </button>
      `;
    }).join('');

    this.ctx.sheet.open(`
      <div>
        <div class="showroom-badge">${vehicleName} · x${profile.payoutMult.toFixed(2)}</div>
        <h3 style="margin:4px 0 2px;font-size:var(--text-lg)">${t(lang, 'assets.showroom.trackTitle')}</h3>
        <p class="text-muted" style="margin:0;font-size:var(--text-xs)">${t(lang, 'assets.showroom.trackSub')}</p>
      </div>
      <div class="heist-target-list">${rowsHtml}</div>
    `, {
      onMount: (el) => {
        el.querySelectorAll('[data-launch-track]').forEach((btn) => {
          btn.addEventListener('click', () => {
            const trackId = btn.dataset.launchTrack;
            this.ctx.sheet.close();
            if (this.ctx.startStreetRun) {
              this.ctx.startStreetRun(trackId, item?.id || null);
            }
          });
        });
      },
    });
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

    this.bodyEl.querySelectorAll('[data-upgrade-prop]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const res = upgradeProperty(state, btn.dataset.upgradeProp, Date.now());
        if (!res.ok) return;
        playCashRegister();
        hapticSuccess();
        this.ctx.fx.burstAtElement(btn, ['#fbbf24', '#00e5c3', '#ffffff'], 22);
        this.ctx.persist();
        this.ctx.handleProgression(res);
        this.refresh();
      });
    });

    this.bodyEl.querySelectorAll('[data-start-op]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const res = startViceOp(state, btn.dataset.startOp, Date.now());
        if (!res.ok) return;
        this.lastOpBanner = null;
        playTap();
        hapticLight();
        this.ctx.persist();
        this.refresh();
      });
    });

    this.bodyEl.querySelectorAll('[data-claim-op]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const res = claimViceOp(state, btn.dataset.claimOp, Date.now());
        if (!res.ok) return;
        const lang = state.settings.lang;
        if (res.won) {
          playCoinChime();
          hapticSuccess();
          this.ctx.fx.burstAtElement(btn, ['#2ee59d', '#fbbf24', '#00e5c3'], 30);
          this.lastOpBanner = {
            won: true,
            msg: t(lang, 'assets.opWinMsg', { amount: formatMoney(res.payoutCents, lang) }),
          };
        } else {
          hapticHeavy();
          this.lastOpBanner = {
            won: false,
            msg: t(lang, 'assets.opBustMsg'),
          };
        }
        this.ctx.persist();
        this.ctx.handleProgression(res);
        this.refresh();
      });
    });

    this.bodyEl.querySelectorAll('[data-claim-contract]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const res = claimContractReward(state, btn.dataset.claimContract, Date.now());
        if (!res.ok) return;
        playCoinChime();
        hapticSuccess();
        this.ctx.fx.burstAtElement(btn, ['#2ee59d', '#fbbf24', '#00e5c3'], 28);
        this.ctx.persist();
        this.ctx.handleProgression(res);
        this.ctx.shell.updateLiveIsland(state);
        this.refresh();
      });
    });

    this.bodyEl.querySelectorAll('[data-tune-vehicle]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const res = upgradeVehiclePart(state, btn.dataset.tuneVehicle, btn.dataset.tunePart, Date.now());
        if (!res.ok) return;
        playCashRegister();
        hapticSuccess();
        this.ctx.fx.burstAtElement(btn, ['#00e5c3', '#fbbf24'], 18);
        this.ctx.persist();
        this.ctx.handleProgression(res);
        this.refresh();
      });
    });

    this.bodyEl.querySelectorAll('[data-neon-vehicle]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const res = setVehicleUnderglow(state, btn.dataset.neonVehicle, btn.dataset.neonColor, Date.now());
        if (!res.ok) return;
        playTap();
        hapticLight();
        this.ctx.persist();
        this.refresh();
      });
    });

    this.bodyEl.querySelectorAll('[data-heist-target]').forEach((btn) => {
      btn.addEventListener('click', () => {
        playTap();
        hapticLight();
        this.selectedHeistId = btn.dataset.heistTarget;
        this.refresh();
      });
    });

    this.bodyEl.querySelectorAll('[data-heist-approach]').forEach((btn) => {
      btn.addEventListener('click', () => {
        playTap();
        hapticLight();
        this.selectedHeistApproach = btn.dataset.heistApproach;
        this.refresh();
      });
    });

    document.getElementById('heist-crew-select')?.addEventListener('change', (e) => {
      this.selectedHeistCrewId = e.target.value;
      this.refresh();
    });

    document.getElementById('heist-vehicle-select')?.addEventListener('change', (e) => {
      this.selectedHeistVehicleId = e.target.value;
      this.refresh();
    });

    document.getElementById('heist-wardrobe-select')?.addEventListener('change', (e) => {
      this.selectedHeistWardrobeId = e.target.value;
      this.refresh();
    });

    document.getElementById('heist-tactical-select')?.addEventListener('change', (e) => {
      this.selectedHeistGearId = e.target.value;
      this.refresh();
    });

    document.getElementById('heist-escape-3d-btn')?.addEventListener('click', () => {
      playTap();
      hapticHeavy();
      this.ctx.startPoliceEscape?.(this.selectedHeistVehicleId || null);
    });

    document.getElementById('execute-heist-btn')?.addEventListener('click', (e) => {
      const btnEl = e.currentTarget;
      const lang = state.settings.lang;
      const runHeistWithBonus = (hackBonusPct = 0) => {
        const res = executeHeist(
          state,
          {
            heistId: this.selectedHeistId,
            vehicleId: this.selectedHeistVehicleId || null,
            wardrobeId: this.selectedHeistWardrobeId || null,
            approach: this.selectedHeistApproach,
            crewId: this.selectedHeistCrewId || null,
            tacticalGearId: this.selectedHeistGearId || null,
            hackBonusPct,
          },
          Date.now()
        );
        if (!res.ok) return;
        const shockMsg = res.marketShock
          ? t(lang, 'assets.heists.shockBanner', {
              ticker: res.marketShock.ticker,
              pct: (res.marketShock.dropBps / 100).toFixed(1),
            })
          : null;
        if (res.won) {
          playCoinChime();
          hapticSuccess();
          if (btnEl.isConnected) {
            this.ctx.fx.burstAtElement(btnEl, ['#fbbf24', '#2ee59d', '#00e5c3'], 34);
          }
          this.lastHeistBanner = {
            won: true,
            shockMsg,
            needsEscape: Boolean(res.needsEscape),
            msg: t(lang, 'assets.heists.winMsg', {
              amount: formatMoney(res.haulCents, lang, { compact: true }),
              heat: res.heatGain,
            }),
          };
        } else {
          hapticHeavy();
          this.lastHeistBanner = {
            won: false,
            shockMsg: null,
            needsEscape: false,
            msg: t(lang, 'assets.heists.bustMsg', { heat: res.heatGain }),
          };
        }
        this.ctx.persist();
        this.ctx.handleProgression(res);
        this.ctx.shell.updateLiveIsland(state);
        this.refresh();
      };

      if (this.ctx.openHackModal) {
        const heistName = t(lang, `assets.heists.list.${this.selectedHeistId}.name`);
        this.ctx.openHackModal({
          heistName,
          lang,
          onComplete: ({ cancelled, hackBonusPct }) => {
            if (cancelled) return;
            runHeistWithBonus(hackBonusPct || 0);
          },
        });
      } else {
        runHeistWithBonus(0);
      }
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

    document.getElementById('showroom-rev-btn')?.addEventListener('click', (e) => {
      const hp = Number(e.currentTarget.dataset.revPower || 240);
      playEngineRev(hp);
      hapticSuccess();
      const wrap = document.getElementById('showroom-vehicle-wrap');
      if (wrap) {
        wrap.classList.remove('is-revving');
        void wrap.offsetWidth;
        wrap.classList.add('is-revving');
      }
      this.ctx.fx.burstAtElement(e.currentTarget, ['#ff4d8d', '#ff8a4c', '#fbbf24'], 14);
    });

    document.getElementById('showroom-race-btn')?.addEventListener('click', () => {
      playTap();
      hapticLight();
      this._openTrackPickerSheet(state, this.selectedGarageVehicleId);
    });

    document.getElementById('showroom-escape-btn')?.addEventListener('click', () => {
      playTap();
      hapticHeavy();
      this.ctx.startPoliceEscape?.(this.selectedGarageVehicleId || null);
    });

    this.bodyEl.querySelectorAll('[data-select-vehicle]').forEach((card) => {
      card.addEventListener('click', (e) => {
        if (e.target.closest('[data-sell-asset]')) return;
        playTap();
        hapticLight();
        this.selectedGarageVehicleId = card.dataset.selectVehicle;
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
