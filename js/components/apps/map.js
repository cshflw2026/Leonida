// App 9: Leonida Interactive Turf Map (5 Districts, Live VCPD Radar, Rent Claim & Tribute)

import { t } from '../../data/i18n.js';
import { CATALOG_MAP } from '../../data/catalog.js';
import { formatMoney } from '../../engine/money.js';
import {
  claimPropertyIncome,
  collectDistrictTribute,
  getDistrictStatus,
  getDistrictTributeStatus,
  getPropertyAccrual,
  getWantedStars,
} from '../../engine/economy.js';
import { icon } from '../../icons.js';
import { playCoinChime, playRadarSweep, playTap } from '../../audio.js';
import { hapticHeavy, hapticLight, hapticSuccess } from '../../haptics.js';

export class MapApp {
  constructor(ctx) {
    this.ctx = ctx;
    this.selectedDistrictId = 'ocean_beach';
  }

  mount(bodyEl, params = {}) {
    this.bodyEl = bodyEl;
    if (params.districtId) this.selectedDistrictId = params.districtId;
    this.refresh();
  }

  refresh() {
    if (!this.bodyEl) return;
    const state = this.ctx.getState();
    const lang = state.settings.lang;
    const now = Date.now();
    const { districts, controlledCount } = getDistrictStatus(state);
    const activeDist = districts.find((d) => d.id === this.selectedDistrictId) || districts[0];
    const tribute = getDistrictTributeStatus(state, activeDist.id);
    const stars = getWantedStars(state);
    const heat = state.heat || 0;

    // Sum accrued claimable rent for owned properties in the selected district
    let districtRentCents = 0;
    for (const propId of activeDist.properties || []) {
      if (state.ownedItems?.[propId]) {
        const acc = getPropertyAccrual(state, propId, now);
        if (acc && acc.netCents > 0) districtRentCents += acc.netCents;
      }
    }

    this.ctx.shell.setAppHeader(
      t(lang, 'map.title'),
      `<span class="chip num ${controlledCount > 0 ? 'text-pos' : 'text-muted'}" style="font-size:var(--text-xs)">${controlledCount}/5</span>`
    );

    const svgPolygons = districts
      .map((d) => {
        const isSel = d.id === activeDist.id;
        const fillOpacity = d.controlled ? 0.34 : d.influence > 0 ? 0.16 : 0.06;
        const strokeWidth = isSel ? 2.8 : d.controlled ? 2 : 1.2;
        const strokeColor = isSel ? '#ffffff' : d.controlled ? d.color : 'rgba(255,255,255,0.28)';

        const pinsSvg = d.pins
          .map((pin) => {
            const owned = Boolean(state.ownedItems[pin.id]);
            const isLandmark = CATALOG_MAP[pin.id]?.category === 'legacy';
            const r = isLandmark ? 6.5 : 5;
            const fill = owned ? d.color : 'rgba(15, 23, 42, 0.92)';
            const stroke = owned ? '#ffffff' : 'rgba(255, 255, 255, 0.42)';
            return `
              <g class="map-pin" data-district-tap="${d.id}">
                ${owned ? `<circle cx="${pin.x}" cy="${pin.y}" r="${r + 4}" fill="${d.color}" opacity="0.28"/>` : ''}
                <circle cx="${pin.x}" cy="${pin.y}" r="${r}" fill="${fill}" stroke="${stroke}" stroke-width="1.6"/>
              </g>
            `;
          })
          .join('');

        return `
          <g class="map-district-g" data-district-tap="${d.id}" style="cursor:pointer">
            <path d="${d.svgPath}" fill="${d.color}" fill-opacity="${fillOpacity}" stroke="${strokeColor}" stroke-width="${strokeWidth}" stroke-linejoin="round"/>
            <text x="${d.labelPos.x}" y="${d.labelPos.y}" text-anchor="middle" fill="#f8fafc" font-size="9.5" font-weight="700" style="pointer-events:none;text-shadow:0 1px 4px rgba(0,0,0,0.9)">${t(lang, `map.districts.${d.id}.name`).split(' ')[0].toUpperCase()}</text>
            ${pinsSvg}
          </g>
        `;
      })
      .join('');

    // VCPD live radar sweep & cruiser blips when heat > 0
    const radarSvg =
      heat > 0
        ? `
          <g class="map-radar-overlay" style="pointer-events:none">
            <circle cx="${activeDist.labelPos.x}" cy="${activeDist.labelPos.y}" r="52" fill="none" stroke="rgba(255,92,119,0.34)" stroke-width="1" stroke-dasharray="3 4"/>
            <g class="map-radar-sweep" style="transform-origin:${activeDist.labelPos.x}px ${activeDist.labelPos.y}px">
              <path d="M ${activeDist.labelPos.x} ${activeDist.labelPos.y} L ${activeDist.labelPos.x + 52} ${activeDist.labelPos.y} A 52 52 0 0 1 ${activeDist.labelPos.x + 26} ${activeDist.labelPos.y + 45} Z" fill="url(#radar-grad)"/>
            </g>
            <circle class="map-radar-blip" cx="${Math.max(24, activeDist.labelPos.x - 28)}" cy="${Math.max(24, activeDist.labelPos.y - 22)}" r="3.4" fill="#ff3b5c"/>
            ${stars >= 2 ? `<circle class="map-radar-blip is-blue" cx="${Math.min(296, activeDist.labelPos.x + 30)}" cy="${Math.min(346, activeDist.labelPos.y + 24)}" r="3.4" fill="#38bdf8"/>` : ''}
          </g>
        `
        : '';

    const pct = Math.min(100, Math.round((activeDist.influence / activeDist.requiredInfluence) * 100));
    const allAssets = [...activeDist.properties, ...(activeDist.landmarks || [])];

    const assetRowsHtml = allAssets
      .map((itemId) => {
        const item = CATALOG_MAP[itemId];
        if (!item) return '';
        const owned = state.ownedItems[itemId];
        const lvl = owned?.level || 1;
        return `
          <div class="glass-card" style="padding:var(--sp-3);display:flex;align-items:center;justify-content:space-between;gap:var(--sp-2)">
            <div style="min-width:0;flex:1">
              <div style="display:flex;align-items:center;gap:6px">
                <span style="font-weight:700;font-size:var(--text-sm);white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${t(lang, `items.${item.id}.name`)}</span>
                ${owned && item.category === 'properties' ? `<span class="chip text-warn num" style="font-size:10px;padding:1px 6px">LV.${lvl}</span>` : ''}
              </div>
              <div class="num text-muted" style="font-size:11px">${formatMoney(item.priceCents, lang, { compact: true })}</div>
            </div>
            <span class="chip ${owned ? 'text-pos' : 'text-muted'}" style="font-size:10px;flex-shrink:0">
              ${owned ? t(lang, 'map.ownedTag') : t(lang, 'map.availableTag')}
            </span>
          </div>
        `;
      })
      .join('');

    this.bodyEl.innerHTML = `
      <div class="glass-card" style="padding:var(--sp-3);display:flex;justify-content:space-between;align-items:center;gap:var(--sp-2)">
        <div>
          <div style="font-size:var(--text-xs);font-weight:700">${t(lang, 'map.monopolyCount', { n: controlledCount })}</div>
          <div class="text-pos num" style="font-size:11px">${t(lang, 'map.opBonusGlobal', { pct: controlledCount * 2 })}</div>
        </div>
        ${
          heat > 0
            ? `<span class="chip text-neg num" style="font-size:10px">${t(lang, 'map.patrolRadar', { stars: Math.max(1, stars) })}</span>`
            : `<span class="chip text-accent-2" style="font-size:10px">${t(lang, 'map.sub').split('.')[0]}</span>`
        }
      </div>

      <div class="glass-card-raised map-canvas-card">
        <svg viewBox="0 0 320 370" class="leonida-map-svg" role="img" aria-label="${t(lang, 'map.title')}">
          <defs>
            <radialGradient id="ocean-bg" cx="55%" cy="50%" r="70%">
              <stop offset="0%" stop-color="#0f2744"/>
              <stop offset="100%" stop-color="#050b16"/>
            </radialGradient>
            <linearGradient id="radar-grad" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stop-color="#ff3b5c" stop-opacity="0.34"/>
              <stop offset="100%" stop-color="#38bdf8" stop-opacity="0.04"/>
            </linearGradient>
          </defs>
          <rect width="320" height="370" rx="14" fill="url(#ocean-bg)"/>
          <g stroke="rgba(56,189,248,0.08)" stroke-width="1">
            <line x1="0" y1="74" x2="320" y2="74"/>
            <line x1="0" y1="148" x2="320" y2="148"/>
            <line x1="0" y1="222" x2="320" y2="222"/>
            <line x1="0" y1="296" x2="320" y2="296"/>
            <line x1="80" y1="0" x2="80" y2="370"/>
            <line x1="160" y1="0" x2="160" y2="370"/>
            <line x1="240" y1="0" x2="240" y2="370"/>
          </g>
          ${svgPolygons}
          ${radarSvg}
        </svg>
      </div>

      <div class="glass-card" style="padding:var(--sp-3);display:flex;flex-direction:column;gap:var(--sp-2);border-color:${activeDist.controlled ? activeDist.color : 'var(--border)'}">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:var(--sp-2)">
          <span style="font-weight:700;font-size:var(--text-base);color:${activeDist.color}">${t(lang, `map.districts.${activeDist.id}.name`)}</span>
          <span class="chip ${activeDist.controlled ? 'text-pos' : 'text-muted'}" style="font-size:10px">${t(lang, activeDist.controlled ? 'map.controlled' : 'map.contested')}</span>
        </div>
        <div class="text-muted" style="font-size:var(--text-xs)">${t(lang, `map.districts.${activeDist.id}.desc`)}</div>
        <div style="display:flex;justify-content:space-between;align-items:center;font-size:11px">
          <span class="num">${t(lang, 'map.influence', { cur: activeDist.influence, req: activeDist.requiredInfluence })}</span>
          <span class="${activeDist.controlled ? 'text-pos' : 'text-muted'}" style="font-weight:700">${t(lang, 'map.monopolyActive')}</span>
        </div>
        <div class="progress-track"><div class="progress-fill" style="transform:scaleX(${(pct / 100).toFixed(2)});background:${activeDist.color}"></div></div>

        ${
          districtRentCents > 0 || activeDist.controlled
            ? `<div style="display:flex;gap:var(--sp-2);flex-wrap:wrap;padding-top:var(--sp-1)">
                ${
                  districtRentCents > 0
                    ? `<button type="button" class="btn btn-positive tactile" style="flex:1;min-height:40px;font-size:var(--text-xs)" id="map-claim-rent-btn">
                        ${icon('coin', 15)}<span>${t(lang, 'map.collectIncome', { amount: formatMoney(districtRentCents, lang, { compact: true }) })}</span>
                      </button>`
                    : ''
                }
                ${
                  activeDist.controlled && tribute
                    ? `<button type="button" class="btn btn-primary tactile" style="flex:1;min-height:40px;font-size:var(--text-xs)" id="map-collect-tribute-btn" ${tribute.ready ? '' : 'disabled'}>
                        ${icon('spark', 15)}<span>${
                          tribute.ready
                            ? t(lang, 'map.tributeBtn', { amount: formatMoney(tribute.payoutCents, lang, { compact: true }) })
                            : t(lang, 'map.tributeCooldown', { n: tribute.ticksLeft })
                        }</span>
                      </button>`
                    : ''
                }
              </div>`
            : ''
        }
      </div>

      <div style="display:flex;flex-direction:column;gap:var(--sp-2)">
        ${assetRowsHtml}
      </div>

      <div class="metric-grid-2">
        <button type="button" class="btn btn-primary tactile" id="map-goto-bazaar">${icon('bazaar', 16)}<span>${t(lang, 'map.buyInBazaar')}</span></button>
        <button type="button" class="btn btn-ghost tactile" id="map-goto-assets">${icon('assets', 16)}<span>${t(lang, 'map.openAssets')}</span></button>
      </div>
    `;

    this.bodyEl.querySelectorAll('[data-district-tap]').forEach((el) => {
      el.addEventListener('click', () => {
        playRadarSweep();
        hapticLight();
        this.selectedDistrictId = el.dataset.districtTap;
        this.refresh();
      });
    });

    document.getElementById('map-claim-rent-btn')?.addEventListener('click', (e) => {
      const clickNow = Date.now();
      let claimedAny = false;
      let latestRes = null;
      for (const propId of activeDist.properties || []) {
        if (state.ownedItems?.[propId]) {
          const r = claimPropertyIncome(state, propId, clickNow);
          if (r.ok) {
            claimedAny = true;
            latestRes = r;
          }
        }
      }
      if (!claimedAny) return;
      playCoinChime();
      hapticSuccess();
      this.ctx.fx.burstAtElement(e.currentTarget, ['#2ee59d', '#fbbf24', '#00e5c3'], 22);
      this.ctx.persist();
      if (latestRes) this.ctx.handleProgression(latestRes);
      this.ctx.shell.updateLiveIsland(state);
      this.refresh();
    });

    document.getElementById('map-collect-tribute-btn')?.addEventListener('click', (e) => {
      const res = collectDistrictTribute(state, activeDist.id, Date.now());
      if (!res.ok) return;
      playCoinChime();
      hapticHeavy();
      this.ctx.fx.burstAtElement(e.currentTarget, ['#fbbf24', '#ff4d8d', '#00e5c3'], 26);
      this.ctx.persist();
      this.ctx.handleProgression(res);
      this.ctx.shell.updateLiveIsland(state);
      this.refresh();
    });

    document.getElementById('map-goto-bazaar')?.addEventListener('click', () => {
      playTap();
      this.ctx.shell.openApp('bazaar', null, { category: 'properties' });
    });

    document.getElementById('map-goto-assets')?.addEventListener('click', () => {
      playTap();
      this.ctx.shell.openApp('assets', null, { tab: 'properties' });
    });
  }
}
