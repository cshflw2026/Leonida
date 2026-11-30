// Phone Shell: Wallpaper + SVG Noise + Parallax, Fake Status Bar, Home Screen Widgets,
// Staggered 7 App Icons, Shared-Element App Window, and Swipe-Up-to-Close Gesture.

import { t } from '../data/i18n.js';
import { COMPANIES, COMPANY_MAP } from '../data/companies.js';
import { EVENT_TEMPLATES } from '../data/events.js';
import { formatMoney, formatPctChange } from '../engine/money.js';
import { getDayChangeRatio } from '../engine/market.js';
import {
  CATALOG_MAP,
} from '../data/catalog.js';
import {
  getAchievementBountyStatus,
  getAssetsResaleValueCents,
  getDarkPortfolioValueCents,
  getEmpireCashflowSummary,
  getHustleMissions,
  getNetWorthCents,
  getPortfolioValueCents,
  getPropertyAccrual,
  getSyndicateCheckInStatus,
  getUnreadBurnerCount,
  getWantedStars,
} from '../engine/economy.js';
import { APP_DEFS, icon } from '../icons.js';
import { drawSparkline } from '../charts.js';
import {
  animateNumber,
  attachSwipeUpClose,
  closeAppTransition,
  isReducedMotion,
  launchAppTransition,
  switchAppTabTransition,
} from '../motion.js';
import { BottomNavBar, BOTTOM_NAV_TABS } from './bottomNav.js';
import { getRadioStation, playTap, toggleRadio } from '../audio.js';
import { hapticLight } from '../haptics.js';

const TEMPLATE_MAP = Object.fromEntries(EVENT_TEMPLATES.map((ev) => [ev.id, ev]));

export function formatNewsTitle(entry, lang) {
  const tpl = TEMPLATE_MAP[entry.templateId];
  if (!tpl) return entry.templateId;
  const company = entry.targetTicker ? COMPANY_MAP[entry.targetTicker] : null;
  const sectorKey = entry.targetSectors?.[0] || company?.sector || 'utilities';
  return (tpl.titles[lang] || tpl.titles.en)
    .replace('{company}', company ? company.name : 'BAWSAQ')
    .replace('{ticker}', company ? company.ticker : 'BAWSAQ')
    .replace('{sector}', t(lang, `common.sectors.${sectorKey}`));
}

export function formatNewsBody(entry, lang) {
  const tpl = TEMPLATE_MAP[entry.templateId];
  if (!tpl) return '';
  const company = entry.targetTicker ? COMPANY_MAP[entry.targetTicker] : null;
  const sectorKey = entry.targetSectors?.[0] || company?.sector || 'utilities';
  return (tpl.bodies[lang] || tpl.bodies.en)
    .replace('{company}', company ? company.name : 'BAWSAQ')
    .replace('{ticker}', company ? company.ticker : 'BAWSAQ')
    .replace('{sector}', t(lang, `common.sectors.${sectorKey}`));
}

export class PhoneShell {
  constructor(rootEl, { onOpenApp, onCloseApp, onReloadSw, onQuickClaim, onClaimHustle, onClaimCheckIn }) {
    this.rootEl = rootEl;
    this.onOpenApp = onOpenApp;
    this.onCloseApp = onCloseApp;
    this.onReloadSw = onReloadSw;
    this.onQuickClaim = onQuickClaim;
    this.onClaimHustle = onClaimHustle;
    this.onClaimCheckIn = onClaimCheckIn;
    this.activeAppId = null;
    this.lastNetWorth = null;
    this.lastCash = null;
    this.islandAlertTimer = null;
    this.islandAlertUntil = 0;
    this._staggerTimer = null;
    this._bannerSig = null;
    this._homeLang = null;
    this._homeDynSig = null;
    this._homeHustleSig = null;
    this._homeTickerCopy = null;
    this._homeUnreadBurner = null;
    this._renderSkeletonDom();
    this._bindParallax();
    this._startClock();
  }

  _renderSkeletonDom() {
    this.rootEl.innerHTML = `
      <div class="viewport-root">
        <div class="phone-frame" id="phone-frame">
          <div class="wallpaper-layer" aria-hidden="true">
            <div class="wp-parallax" id="wp-parallax">
              <div class="wp-orb wp-orb-a"></div>
              <div class="wp-orb wp-orb-b"></div>
            </div>
            <div class="wp-mood-glow"></div>
            <div class="wp-rain"></div>
            <div class="wp-siren">
              <div class="wp-siren-red"></div>
              <div class="wp-siren-blue"></div>
            </div>
            <svg class="wp-grain" width="100%" height="100%">
              <filter id="leonida-grain">
                <feTurbulence type="fractalNoise" baseFrequency="0.8" numOctaves="3" stitchTiles="stitch"/>
              </filter>
              <rect width="100%" height="100%" filter="url(#leonida-grain)"/>
            </svg>
          </div>

          <div class="edge-pulse" id="edge-pulse" aria-hidden="true"></div>

          <header class="status-bar" aria-label="Status">
            <div style="display:flex;align-items:center;gap:6px">
              <span class="status-clock" id="status-clock">09:41</span>
              <span class="status-wanted num is-hidden" id="status-wanted"></span>
            </div>
            <button type="button" class="status-island tactile" id="status-island" aria-label="Live">
              <span class="status-cam" id="status-island-dot"></span>
              <span class="status-island-text num" id="status-island-text">BAWSAQ</span>
            </button>
            <div class="status-icons" aria-hidden="true">
              ${icon('signal', 14)}
              ${icon('wifi', 14)}
              ${icon('battery', 16)}
            </div>
          </header>

          <div id="shell-banners"></div>

          <main class="home-screen scroll-y" id="home-screen">
            <div class="home-widgets" id="home-widgets"></div>
            <div class="app-grid" id="app-grid" role="grid"></div>
          </main>

          <section class="app-window is-hidden" id="app-window" aria-hidden="true">
            <header class="app-header">
              <button type="button" class="app-back-btn tactile" id="app-back-btn" aria-label="Back">
                ${icon('back', 22)}
              </button>
              <h1 class="app-title" id="app-title"></h1>
              <div class="app-header-action" id="app-header-action"></div>
            </header>
            <div class="app-body scroll-y" id="app-body"></div>
          </section>

          <div class="os-bottom-dock" id="os-bottom-dock">
            <div id="bottom-nav-slot"></div>
            <div class="home-gesture-zone" id="home-gesture-zone" role="button" tabindex="0" aria-label="Home">
              <div class="home-pill"></div>
            </div>
          </div>

          <div class="news-toast" id="news-toast" role="status" aria-live="polite"></div>

          <div class="sheet-backdrop" id="sheet-backdrop" aria-hidden="true">
            <div class="sheet-panel" id="sheet-panel" role="dialog" aria-modal="true"></div>
          </div>

          <div class="fullscreen-overlay" id="fullscreen-overlay" aria-hidden="true"></div>

          <canvas class="fx-canvas" id="fx-canvas" aria-hidden="true"></canvas>
        </div>
      </div>
    `;

    this.phoneFrame = document.getElementById('phone-frame');
    this.wpParallax = document.getElementById('wp-parallax');
    this.homeScreen = document.getElementById('home-screen');
    this.homeWidgets = document.getElementById('home-widgets');
    this.appGrid = document.getElementById('app-grid');
    this.appWindow = document.getElementById('app-window');
    this.appBackBtn = document.getElementById('app-back-btn');
    this.appTitle = document.getElementById('app-title');
    this.appHeaderAction = document.getElementById('app-header-action');
    this.appBody = document.getElementById('app-body');
    this.bannersEl = document.getElementById('shell-banners');
    this.statusWanted = document.getElementById('status-wanted');
    this.statusIsland = document.getElementById('status-island');
    this.statusIslandDot = document.getElementById('status-island-dot');
    this.statusIslandText = document.getElementById('status-island-text');
    this.islandTarget = null;
    this.gestureZone = document.getElementById('home-gesture-zone');
    this.bottomNav = new BottomNavBar(document.getElementById('bottom-nav-slot'), {
      onSelectTab: (tabId) => this._handleBottomNav(tabId),
    });

    this.statusIsland?.addEventListener('click', () => {
      playTap();
      hapticLight();
      if (this.islandTarget?.appId) {
        this.openApp(this.islandTarget.appId, null, this.islandTarget.params || {});
      } else if (this.islandTarget?.ticker) {
        this.openApp('stocks', null, { ticker: this.islandTarget.ticker });
      } else {
        this.openApp('stocks');
      }
    });

    this.appBackBtn.addEventListener('click', () => {
      playTap();
      hapticLight();
      this.closeActiveApp();
    });

    attachSwipeUpClose(this.gestureZone, this.appWindow, () => {
      playTap();
      hapticLight();
      this.closeActiveApp();
    });

    this.gestureZone.addEventListener('click', () => {
      if (this.activeAppId) {
        playTap();
        hapticLight();
        this.closeActiveApp();
      }
    });
  }

  _handleBottomNav(tabId) {
    if (tabId === 'home') {
      this.closeActiveApp();
      return;
    }
    if (this.activeAppId === tabId) {
      if (this.appBody) this.appBody.scrollTop = 0;
      if (this.onOpenApp) this.onOpenApp(tabId, {});
      return;
    }
    this.openApp(tabId);
  }

  _startClock() {
    const clockEl = document.getElementById('status-clock');
    const update = () => {
      const now = new Date();
      const hh = String(now.getHours()).padStart(2, '0');
      const mm = String(now.getMinutes()).padStart(2, '0');
      if (clockEl) clockEl.textContent = `${hh}:${mm}`;
    };
    update();
    setInterval(update, 15_000);
  }

  _bindParallax() {
    const applyShift = (nx, ny) => {
      if (isReducedMotion() || !this.wpParallax) return;
      this.wpParallax.style.transform = `translate3d(${(nx * 10).toFixed(1)}px, ${(ny * 10).toFixed(1)}px, 0)`;
    };

    this.phoneFrame.addEventListener('pointermove', (e) => {
      const rect = this.phoneFrame.getBoundingClientRect();
      const nx = ((e.clientX - rect.left) / Math.max(1, rect.width) - 0.5) * 2;
      const ny = ((e.clientY - rect.top) / Math.max(1, rect.height) - 0.5) * 2;
      applyShift(nx, ny);
    });

    // Optional DeviceOrientation (graceful fallback, no errors if denied/unavailable)
    if (typeof window !== 'undefined' && 'DeviceOrientationEvent' in window) {
      if (typeof DeviceOrientationEvent.requestPermission !== 'function') {
        window.addEventListener('deviceorientation', (ev) => {
          if (ev.gamma === null || ev.beta === null) return;
          const nx = Math.max(-1, Math.min(1, ev.gamma / 30));
          const ny = Math.max(-1, Math.min(1, (ev.beta - 35) / 30));
          applyShift(nx, ny);
        });
      }
    }
  }

  applyThemeAndEffects(settings) {
    document.documentElement.dataset.theme = settings.theme || 'neon-sunset';
    document.documentElement.dataset.wallpaper = settings.wallpaper || 'default';
    document.documentElement.dataset.effects = settings.visualEffects === 'reduced' ? 'reduced' : 'full';
    if (this.bottomNav && settings.lang) {
      this.bottomNav.setLang(settings.lang);
    }
  }

  renderBanners(state, { storageWarning, swUpdateWaiting }) {
    const lang = state.settings.lang;
    const sig = `${lang}:${storageWarning ? 1 : 0}:${swUpdateWaiting ? 1 : 0}`;
    if (this._bannerSig === sig) return;
    this._bannerSig = sig;
    let html = '';
    if (storageWarning) {
      html += `<div class="shell-banner is-warn" role="alert">${icon('alert', 16)}<span>${t(lang, 'home.storageWarning')}</span></div>`;
    }
    if (swUpdateWaiting) {
      html += `<button type="button" class="shell-banner is-update tactile" id="sw-reload-btn" style="width:calc(100% - var(--sp-8))">${icon('refresh', 16)}<span>${t(lang, 'home.updateToast')}</span></button>`;
    }
    this.bannersEl.innerHTML = html;
    document.getElementById('sw-reload-btn')?.addEventListener('click', () => {
      if (this.onReloadSw) this.onReloadSw();
    });
  }

  triggerIslandAlert({ text, positive = true, ticker = null, appId = null, params = null, durationMs = 6000 }) {
    if (!this.statusIsland || !this.statusIslandText) return;
    this.islandAlertUntil = Date.now() + durationMs;
    this.islandTarget = { ticker, appId, params: params || (ticker ? { ticker } : {}) };
    this.statusIslandText.textContent = text;
    if (this.statusIslandDot) {
      this.statusIslandDot.style.background = positive ? 'var(--positive)' : 'var(--accent)';
    }
    this.statusIsland.classList.add('is-alert');
    clearTimeout(this.islandAlertTimer);
    this.islandAlertTimer = setTimeout(() => {
      this.statusIsland?.classList.remove('is-alert');
    }, durationMs);
  }

  updateLiveIsland(state) {
    if (!this.statusIslandText || !state?.market) return;
    const stars = getWantedStars(state);
    if (this.statusWanted) {
      if (stars > 0) {
        this.statusWanted.textContent = '★'.repeat(stars);
        this.statusWanted.classList.remove('is-hidden');
        this.statusWanted.classList.toggle('is-siren', stars >= 4);
      } else {
        this.statusWanted.textContent = '';
        this.statusWanted.classList.add('is-hidden');
        this.statusWanted.classList.remove('is-siren');
      }
    }
    this.phoneFrame?.classList.toggle('is-wanted-high', stars >= 4);
    this.phoneFrame?.classList.toggle('is-wanted-chase', stars >= 3);

    const lang = state.settings.lang;
    let topCompany = COMPANIES[0];
    let topAbs = -1;
    let topRatio = 0;
    let sumRatio = 0;
    for (const c of COMPANIES) {
      const r = getDayChangeRatio(state.market, c.ticker);
      sumRatio += r;
      if (Math.abs(r) > topAbs) {
        topAbs = Math.abs(r);
        topRatio = r;
        topCompany = c;
      }
    }
    const avgRatio = sumRatio / Math.max(1, COMPANIES.length);
    if (this.phoneFrame) {
      this.phoneFrame.dataset.mood = avgRatio >= 0.006 ? 'bull' : avgRatio <= -0.006 ? 'bear' : 'normal';
    }

    if (Date.now() < this.islandAlertUntil) return;
    this.islandTarget = { ticker: topCompany.ticker };
    this.statusIslandText.textContent = `${topCompany.ticker} ${formatPctChange(topRatio, lang)}`;
    if (this.statusIslandDot) {
      this.statusIslandDot.style.background = topRatio >= 0 ? 'var(--positive)' : 'var(--negative)';
    }
  }

  _wireHomeDynamicBars() {
    document.getElementById('home-quick-claim-btn')?.addEventListener('click', (e) => {
      if (this.onQuickClaim) this.onQuickClaim(e.currentTarget);
    });
    document.getElementById('home-op-ready-btn')?.addEventListener('click', () => {
      playTap();
      this.openApp('assets', null, { tab: 'ops' });
    });
    document.getElementById('home-bounty-ready-btn')?.addEventListener('click', () => {
      playTap();
      this.openApp('profile');
    });
    document.getElementById('home-checkin-btn')?.addEventListener('click', (e) => {
      if (this.onClaimCheckIn) this.onClaimCheckIn(e.currentTarget);
    });
  }

  _wireHomeHustles() {
    this.homeWidgets.querySelectorAll('[data-claim-hustle]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        if (this.onClaimHustle) this.onClaimHustle(btn.dataset.claimHustle, e.currentTarget);
      });
    });
  }

  renderHome(state, firstLoad = false) {
    const lang = state.settings.lang;
    const nw = getNetWorthCents(state);
    const cash = state.cashCents;
    const stocksVal = getPortfolioValueCents(state) + getDarkPortfolioValueCents(state);
    const assetsVal = getAssetsResaleValueCents(state);
    const totalAlloc = Math.max(1, cash + stocksVal + assetsVal);
    const cashPct = Math.round((cash / totalAlloc) * 100);
    const stocksPct = Math.round((stocksVal / totalAlloc) * 100);
    const assetsPct = Math.max(0, 100 - cashPct - stocksPct);

    // Sum pending claimable property income
    const now = Date.now();
    let claimableCents = 0;
    for (const id of Object.keys(state.ownedItems || {})) {
      if (CATALOG_MAP[id]?.category === 'properties') {
        claimableCents += getPropertyAccrual(state, id, now).netCents;
      }
    }

    const curTick = state.market?.tickIndex || 0;
    const readyOps = (state.activeOps || []).filter((op) => curTick >= op.endTick);

    const hustles = getHustleMissions(state);
    const cashflow = getEmpireCashflowSummary(state);
    const checkIn = getSyndicateCheckInStatus(state);
    const bountyStatus = getAchievementBountyStatus(state);

    this.updateLiveIsland(state);

    // Find top mover across 12 companies
    let topCompany = COMPANIES[0];
    let topAbs = -1;
    let topRatio = 0;
    for (const c of COMPANIES) {
      const r = getDayChangeRatio(state.market, c.ticker);
      if (Math.abs(r) > topAbs) {
        topAbs = Math.abs(r);
        topRatio = r;
        topCompany = c;
      }
    }
    this._homeTopTicker = topCompany.ticker;

    const latestNews = state.market.news.slice(0, 4).map((n) => formatNewsTitle(n, lang));
    const tickerCopy = latestNews.length
      ? latestNews.join('   ·   ')
      : t(lang, 'news.emptySub');

    const quickClaimHtml =
      claimableCents > 0
        ? `
        <button type="button" class="glass-card home-claim-bar tactile" id="home-quick-claim-btn" style="width:100%">
          <span style="display:flex;align-items:center;gap:var(--sp-2);font-size:var(--text-xs);font-weight:700" class="text-pos">
            ${icon('coin', 16)}
            <span>${t(lang, 'home.quickClaim')}</span>
          </span>
          <span class="num text-pos" style="font-weight:700;font-size:var(--text-sm)">+${formatMoney(claimableCents, lang, { compact: true })}</span>
        </button>
      `
        : '';

    const opReadyHtml =
      readyOps.length > 0
        ? `
        <button type="button" class="glass-card home-claim-bar tactile" id="home-op-ready-btn" style="width:100%;border-color:rgba(255,184,77,0.45)">
          <span style="display:flex;align-items:center;gap:var(--sp-2);font-size:var(--text-xs);font-weight:700" class="text-warn">
            ${icon('trophy', 16)}
            <span>${t(lang, 'home.opReady')}</span>
          </span>
          <span class="num text-warn" style="font-weight:700;font-size:var(--text-xs)">${readyOps.length} →</span>
        </button>
      `
        : '';

    const hustleInnerHtml = `
      <div class="section-header">
        <span class="widget-label" style="font-weight:700;color:var(--text-secondary)">${t(lang, 'home.hustleTitle')}</span>
        <span class="text-muted num" style="font-size:11px">${hustles.filter((h) => h.claimed).length}/3</span>
      </div>
      ${hustles
        .map((h) => {
          const label = t(lang, `home.hustles.${h.key}`);
          const rightHtml = h.claimed
            ? `<span class="text-pos" style="font-weight:700">${t(lang, 'home.hustleDone')}</span>`
            : h.completed
              ? `<button type="button" class="chip chip-btn tactile btn-positive" data-claim-hustle="${h.id}" style="min-height:28px;font-size:11px">${t(lang, 'home.hustleClaim')} +${formatMoney(h.rewardCents, lang, { compact: true })}</button>`
              : `<span class="num text-muted">${h.progress}/${h.target} · +${formatMoney(h.rewardCents, lang, { compact: true })}</span>`;
          return `
            <div class="hustle-row">
              <span style="min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${label}</span>
              <span style="flex-shrink:0">${rightHtml}</span>
            </div>
          `;
        })
        .join('')}
    `;

    const bountyReadyHtml =
      bountyStatus.totalClaimableCents > 0
        ? `
        <button type="button" class="glass-card home-claim-bar tactile" id="home-bounty-ready-btn" style="width:100%;border-color:rgba(0,229,195,0.45)">
          <span style="display:flex;align-items:center;gap:var(--sp-2);font-size:var(--text-xs);font-weight:700" class="text-accent-2">
            ${icon('trophy', 16)}
            <span>${t(lang, 'home.bountyReady')} (${bountyStatus.claimableIds.length})</span>
          </span>
          <span class="num text-pos" style="font-weight:700;font-size:var(--text-sm)">+${formatMoney(bountyStatus.totalClaimableCents, lang, { compact: true })} →</span>
        </button>
      `
        : '';

    const activeStreak = checkIn.streakCount;
    const streakPipsHtml = Array.from({ length: 7 }, (_, i) => {
      const done = i < activeStreak;
      const isNext = checkIn.ready && i === checkIn.nextStreak - 1;
      return `<span class="streak-pip ${done ? 'is-done' : ''} ${isNext ? 'is-next' : ''}" aria-hidden="true"></span>`;
    }).join('');

    const checkInHtml = `
      <div class="glass-card streak-bar-card ${checkIn.ready ? 'is-ready' : ''}">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:var(--sp-2)">
          <div style="min-width:0">
            <div style="display:flex;align-items:center;gap:var(--sp-2)">
              <span class="widget-label" style="font-weight:700;color:var(--text-secondary)">${t(lang, 'home.checkinTitle')}</span>
              <span class="num text-accent-2" style="font-size:11px;font-weight:700">${t(lang, 'home.checkinStreak', { cur: checkIn.ready ? checkIn.nextStreak : checkIn.streakCount })}</span>
            </div>
            <div class="streak-pips" style="margin-top:6px">${streakPipsHtml}</div>
          </div>
          ${
            checkIn.ready
              ? `<button type="button" class="btn btn-positive tactile" id="home-checkin-btn" style="min-height:44px;padding:var(--sp-1) var(--sp-3);font-size:var(--text-xs);flex-shrink:0">${t(lang, 'home.checkinBtn', { amount: formatMoney(checkIn.rewardCents, lang, { compact: true }) })}</button>`
              : `<span class="num text-muted" style="font-size:11px;font-weight:600;flex-shrink:0">${t(lang, 'home.checkinCooldown', { n: checkIn.ticksLeft })}</span>`
          }
        </div>
      </div>
    `;

    const dynBarsHtml = `${quickClaimHtml}${opReadyHtml}${bountyReadyHtml}${checkInHtml}`;
    const wealthBarHtml = `
      ${cashPct > 0 ? `<div class="wealth-seg-cash" style="flex:${cashPct}"></div>` : ''}
      ${stocksPct > 0 ? `<div class="wealth-seg-stocks" style="flex:${stocksPct}"></div>` : ''}
      ${assetsPct > 0 ? `<div class="wealth-seg-assets" style="flex:${assetsPct}"></div>` : ''}
    `;
    const wealthLegendHtml = `
      <span class="wealth-key"><span class="wealth-swatch wealth-seg-cash"></span>${t(lang, 'home.cash')} ${cashPct}%</span>
      <span class="wealth-key"><span class="wealth-swatch wealth-seg-stocks"></span>${t(lang, 'apps.stocks')} ${stocksPct}%</span>
      <span class="wealth-key"><span class="wealth-swatch wealth-seg-assets"></span>${t(lang, 'apps.assets')} ${assetsPct}%</span>
    `;
    const passiveHtml =
      cashflow.dailyPropertyNetCents > 0
        ? `<span class="text-pos" style="font-size:11px;font-weight:700">${t(lang, 'home.passive24h', { amount: formatMoney(cashflow.dailyPropertyNetCents, lang, { compact: true }) })}</span><span class="text-muted">·</span>`
        : '';

    const unreadBurner = getUnreadBurnerCount(state);
    const canPatchInPlace =
      !firstLoad &&
      this._homeLang === lang &&
      Boolean(this.homeWidgets.querySelector('#widget-nw-btn')) &&
      this.appGrid.children.length === APP_DEFS.length;

    const prevScrollTop = this.homeScreen ? this.homeScreen.scrollTop : 0;

    if (canPatchInPlace) {
      const nwEl = document.getElementById('home-nw-val');
      const cashEl = document.getElementById('home-cash-val');
      if (nwEl) {
        if (this.lastNetWorth !== null && this.lastNetWorth !== nw) {
          animateNumber(nwEl, this.lastNetWorth, nw, (v) => formatMoney(v, lang));
        } else {
          nwEl.textContent = formatMoney(nw, lang);
        }
      }
      if (cashEl) {
        if (this.lastCash !== null && this.lastCash !== cash) {
          animateNumber(cashEl, this.lastCash, cash, (v) => formatMoney(v, lang));
        } else {
          cashEl.textContent = formatMoney(cash, lang);
        }
      }
      this.lastNetWorth = nw;
      this.lastCash = cash;

      const nwSeries = state.netWorthHistory.map((p) => p.value);
      const sparkSeries = nwSeries.length >= 2 ? nwSeries : [nw, nw];
      drawSparkline(document.getElementById('home-sparkline'), sparkSeries, nw >= 2_500_000 ? '#2ee59d' : '#ff5c77');

      const wealthBarEl = document.getElementById('home-wealth-bar');
      const wealthLegendEl = document.getElementById('home-wealth-legend');
      const wealthSig = `${cashPct}:${stocksPct}:${assetsPct}`;
      if (wealthBarEl && wealthLegendEl && wealthBarEl.dataset.sig !== wealthSig) {
        wealthBarEl.dataset.sig = wealthSig;
        wealthBarEl.innerHTML = wealthBarHtml;
        wealthLegendEl.innerHTML = wealthLegendHtml;
      }

      const passiveSlot = document.getElementById('home-passive-slot');
      const passiveSig = String(cashflow.dailyPropertyNetCents || 0);
      if (passiveSlot && passiveSlot.dataset.sig !== passiveSig) {
        passiveSlot.dataset.sig = passiveSig;
        passiveSlot.innerHTML = passiveHtml;
      }

      const dynBarsEl = document.getElementById('home-dynamic-bars');
      const dynSig = `${claimableCents}:${readyOps.length}:${bountyStatus.totalClaimableCents}:${bountyStatus.claimableIds.length}:${checkIn.ready ? 1 : 0}:${checkIn.streakCount}:${checkIn.ticksLeft}:${checkIn.rewardCents}`;
      if (dynBarsEl && this._homeDynSig !== dynSig) {
        this._homeDynSig = dynSig;
        dynBarsEl.innerHTML = dynBarsHtml;
        this._wireHomeDynamicBars();
      }

      const moverTickerEl = document.getElementById('home-mover-ticker');
      const moverPctEl = document.getElementById('home-mover-pct');
      const moverPriceEl = document.getElementById('home-mover-price');
      if (moverTickerEl) moverTickerEl.textContent = topCompany.ticker;
      if (moverPctEl) {
        moverPctEl.className = `num pct ${topRatio >= 0 ? 'text-pos' : 'text-neg'}`;
        moverPctEl.textContent = formatPctChange(topRatio, lang);
      }
      if (moverPriceEl) {
        moverPriceEl.textContent = formatMoney(state.market.prices[topCompany.ticker], lang);
      }

      const ownedEl = document.getElementById('home-bazaar-owned');
      if (ownedEl) {
        ownedEl.textContent = `${Object.keys(state.ownedItems).length} ${t(lang, 'common.owned').toLowerCase()}`;
      }

      const hustleCardEl = document.getElementById('home-hustle-card');
      const hustleSig = hustles.map((h) => `${h.id}:${h.progress}:${h.completed}:${h.claimed}`).join('|');
      if (hustleCardEl && this._homeHustleSig !== hustleSig) {
        this._homeHustleSig = hustleSig;
        hustleCardEl.innerHTML = hustleInnerHtml;
        this._wireHomeHustles();
      }

      const radioBtn = document.getElementById('home-radio-btn');
      const radioLabel = document.getElementById('home-radio-label');
      const station = getRadioStation();
      if (radioBtn) radioBtn.classList.toggle('is-playing', Boolean(station));
      if (radioLabel) radioLabel.textContent = station ? station.name : t(lang, 'home.radioOff');

      const tickerTrackEl = document.getElementById('home-ticker-track');
      if (tickerTrackEl && this._homeTickerCopy !== tickerCopy) {
        this._homeTickerCopy = tickerCopy;
        tickerTrackEl.innerHTML = `<span>${tickerCopy}</span><span aria-hidden="true">${tickerCopy}</span>`;
      }

      if (this._homeUnreadBurner !== unreadBurner) {
        this._homeUnreadBurner = unreadBurner;
        const burnerSquircle = this.appGrid.querySelector('[data-app="burner"] .app-squircle');
        if (burnerSquircle) {
          let badge = burnerSquircle.querySelector('.app-tile-badge');
          if (unreadBurner > 0) {
            if (!badge) {
              badge = document.createElement('span');
              badge.className = 'app-tile-badge num';
              burnerSquircle.appendChild(badge);
            }
            badge.textContent = String(unreadBurner);
          } else if (badge) {
            badge.remove();
          }
        }
      }

      if (this.homeScreen && prevScrollTop > 0) {
        this.homeScreen.scrollTop = prevScrollTop;
      }
      return;
    }

    this._homeLang = lang;
    this._homeDynSig = `${claimableCents}:${readyOps.length}:${bountyStatus.totalClaimableCents}:${bountyStatus.claimableIds.length}:${checkIn.ready ? 1 : 0}:${checkIn.streakCount}:${checkIn.ticksLeft}:${checkIn.rewardCents}`;
    this._homeHustleSig = hustles.map((h) => `${h.id}:${h.progress}:${h.completed}:${h.claimed}`).join('|');
    this._homeTickerCopy = tickerCopy;
    this._homeUnreadBurner = unreadBurner;

    this.homeWidgets.innerHTML = `
      <button type="button" class="glass-card widget-hero tactile" id="widget-nw-btn" style="text-align:left;width:100%">
        <div class="widget-hero-top">
          <div>
            <div class="widget-label">${t(lang, 'home.netWorth')}</div>
            <div class="big-num widget-networth" id="home-nw-val">${formatMoney(nw, lang)}</div>
          </div>
          <div class="widget-spark-wrap">
            <canvas id="home-sparkline" style="width:112px;height:44px;display:block"></canvas>
          </div>
        </div>
        <div class="wealth-bar" id="home-wealth-bar" data-sig="${cashPct}:${stocksPct}:${assetsPct}" aria-hidden="true">
          ${wealthBarHtml}
        </div>
        <div class="wealth-legend num" id="home-wealth-legend">
          ${wealthLegendHtml}
        </div>
        <div class="widget-subrow">
          <span>${t(lang, 'home.cash')}</span>
          <span class="num" style="display:flex;align-items:center;gap:var(--sp-2)">
            <span id="home-passive-slot" data-sig="${cashflow.dailyPropertyNetCents || 0}" style="display:contents">${passiveHtml}</span>
            <span id="home-cash-val" style="font-weight:600">${formatMoney(cash, lang)}</span>
          </span>
        </div>
      </button>

      <div id="home-dynamic-bars" style="display:flex;flex-direction:column;gap:var(--sp-3)">
        ${dynBarsHtml}
      </div>

      <div class="widget-dual">
        <button type="button" class="glass-card widget-mini tactile" id="widget-mover-btn">
          <div class="widget-label">${t(lang, 'home.topMover')}</div>
          <div style="display:flex;align-items:baseline;justify-content:space-between;gap:var(--sp-1)">
            <span id="home-mover-ticker" style="font-weight:700">${topCompany.ticker}</span>
            <span id="home-mover-pct" class="num pct ${topRatio >= 0 ? 'text-pos' : 'text-neg'}" style="font-size:var(--text-xs);font-weight:700">${formatPctChange(topRatio, lang)}</span>
          </div>
          <div id="home-mover-price" class="num text-muted" style="font-size:var(--text-xs)">${formatMoney(state.market.prices[topCompany.ticker], lang)}</div>
        </button>

        <button type="button" class="glass-card widget-mini tactile" id="widget-bazaar-btn">
          <div class="widget-label">${t(lang, 'apps.bazaar')}</div>
          <div id="home-bazaar-owned" style="font-weight:700;font-size:var(--text-base)">${Object.keys(state.ownedItems).length} ${t(lang, 'common.owned').toLowerCase()}</div>
          <div class="text-accent-2" style="font-size:var(--text-xs);font-weight:600">${t(lang, 'apps.assets')} →</div>
        </button>
      </div>

      <div class="glass-card home-hustle-card" id="home-hustle-card">
        ${hustleInnerHtml}
      </div>

      <button type="button" class="glass-card home-radio-bar tactile ${getRadioStation() ? 'is-playing' : ''}" id="home-radio-btn" style="width:100%">
        <span style="display:flex;align-items:center;gap:var(--sp-2);font-size:var(--text-xs);font-weight:700">
          ${icon('radio', 15)}
          <span id="home-radio-label">${getRadioStation() ? getRadioStation().name : t(lang, 'home.radioOff')}</span>
        </span>
        <span class="radio-eq" aria-hidden="true"><span></span><span></span><span></span></span>
      </button>

      <button type="button" class="glass-card ticker-strip tactile" id="widget-ticker-btn" style="width:100%">
        <span class="ticker-tag">${t(lang, 'home.liveFeed')}</span>
        <div class="ticker-viewport">
          <div class="ticker-track" id="home-ticker-track">
            <span>${tickerCopy}</span>
            <span aria-hidden="true">${tickerCopy}</span>
          </div>
        </div>
      </button>
    `;

    // Animate Net Worth & Cash odometer count-up when values change
    const nwEl = document.getElementById('home-nw-val');
    const cashEl = document.getElementById('home-cash-val');
    if (this.lastNetWorth !== null && this.lastNetWorth !== nw) {
      animateNumber(nwEl, this.lastNetWorth, nw, (v) => formatMoney(v, lang));
    }
    if (this.lastCash !== null && this.lastCash !== cash) {
      animateNumber(cashEl, this.lastCash, cash, (v) => formatMoney(v, lang));
    }
    this.lastNetWorth = nw;
    this.lastCash = cash;

    const nwSeries = state.netWorthHistory.map((p) => p.value);
    const sparkSeries = nwSeries.length >= 2 ? nwSeries : [nw, nw];
    drawSparkline(document.getElementById('home-sparkline'), sparkSeries, nw >= 2_500_000 ? '#2ee59d' : '#ff5c77');

    // Render app squircle icons
    this.appGrid.innerHTML = APP_DEFS.map((app, i) => `
      <button type="button" class="app-tile tactile ${firstLoad ? 'anim-stagger' : ''}" data-app="${app.id}" style="--stagger-i:${i}" aria-label="${t(lang, `apps.${app.id}`)}">
        <div class="app-squircle" style="background:${app.gradient};color:#ffffff">
          ${icon(app.icon, 28)}
          ${app.id === 'burner' && unreadBurner > 0 ? `<span class="app-tile-badge num">${unreadBurner}</span>` : ''}
        </div>
        <span class="app-label">${t(lang, `apps.${app.id}`)}</span>
      </button>
    `).join('');

    // Wire Home clicks
    this.appGrid.querySelectorAll('.app-tile').forEach((tile) => {
      tile.addEventListener('click', () => {
        playTap();
        hapticLight();
        this.openApp(tile.dataset.app, tile);
      });
    });

    document.getElementById('widget-nw-btn')?.addEventListener('click', () => {
      playTap();
      this.openApp('bank');
    });
    document.getElementById('widget-mover-btn')?.addEventListener('click', () => {
      playTap();
      this.openApp('stocks', null, { ticker: this._homeTopTicker || topCompany.ticker });
    });
    document.getElementById('widget-bazaar-btn')?.addEventListener('click', () => {
      playTap();
      this.openApp('assets');
    });
    document.getElementById('widget-ticker-btn')?.addEventListener('click', () => {
      playTap();
      this.openApp('news');
    });
    document.getElementById('home-radio-btn')?.addEventListener('click', (e) => {
      hapticLight();
      const station = toggleRadio();
      const labelEl = document.getElementById('home-radio-label');
      if (labelEl) labelEl.textContent = station ? station.name : t(lang, 'home.radioOff');
      e.currentTarget.classList.toggle('is-playing', Boolean(station));
    });
    this._wireHomeDynamicBars();
    this._wireHomeHustles();
  }

  openApp(appId, sourceEl = null, params = {}) {
    const iconEl = sourceEl || this.appGrid.querySelector(`[data-app="${appId}"]`);
    const prevId = this.activeAppId;
    const wasOpen = Boolean(prevId);
    const prevIdx = BOTTOM_NAV_TABS.indexOf(prevId);
    const nextIdx = BOTTOM_NAV_TABS.indexOf(appId);

    this.activeAppId = appId;
    this.appWindow.setAttribute('aria-hidden', 'false');
    this.appBackBtn.setAttribute('aria-label', t(document.documentElement.dataset.lang || 'hr', 'common.back'));
    this.appHeaderAction.innerHTML = '';

    clearTimeout(this._staggerTimer);
    if (this.appBody) {
      this.appBody.classList.remove('no-stagger');
    }

    if (this.bottomNav) {
      this.bottomNav.setActiveTab(appId);
    }

    if (wasOpen) {
      if (this.appBody) this.appBody.scrollTop = 0;
      if (this.onOpenApp) this.onOpenApp(appId, params);
      const direction = prevIdx >= 0 && nextIdx >= 0 ? (nextIdx >= prevIdx ? 1 : -1) : 1;
      switchAppTabTransition(this.appBody, direction);
    } else {
      launchAppTransition(this.appWindow, iconEl, this.homeScreen);
      if (this.onOpenApp) this.onOpenApp(appId, params);
    }

    this._staggerTimer = setTimeout(() => {
      this.appBody?.classList.add('no-stagger');
    }, 580);
  }

  closeActiveApp() {
    if (!this.activeAppId) return;
    clearTimeout(this._staggerTimer);
    const prevId = this.activeAppId;
    const iconEl = this.appGrid.querySelector(`[data-app="${prevId}"]`);
    this.activeAppId = null;
    this.appWindow.setAttribute('aria-hidden', 'true');
    if (this.bottomNav) {
      this.bottomNav.setActiveTab('home');
    }
    closeAppTransition(this.appWindow, iconEl, this.homeScreen, () => {
      if (this.onCloseApp) this.onCloseApp(prevId);
    });
  }

  setAppHeader(title, actionHtml = '') {
    this.appTitle.textContent = title;
    this.appHeaderAction.innerHTML = actionHtml;
  }
}
