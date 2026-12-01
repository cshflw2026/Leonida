// Leonida Phone Bootstrap & Controller

import {
  hasStorageError,
  initVisibilitySave,
  loadState,
  requestPersistentStorage,
  saveNow,
  scheduleSave,
} from './storage.js';
import {
  claimAllProperties,
  claimHustleReward,
  claimSyndicateCheckIn,
  decayHeatTick,
  getNewsWireLevel,
  evaluateProgression,
  processDividends,
  processLimitOrders,
  recordNetWorthSnapshot,
  resolvePoliceEscape,
  resolveStreetRun,
  resolveTurfRaid,
  settle3dHeistRun,
  start3dHeistRun,
  startStreetRunStake,
  STREET_RACE_TRACK_MAP,
  syncBleeterFeed,
  syncBurnerMessages,
  syncDarkMarketTick,
  syncTurfRaid,
} from './engine/economy.js';
import { CATALOG_MAP } from './data/catalog.js';
import { DISTRICT_MAP } from './data/districts.js';
import { formatMoney } from './engine/money.js';
import { getInsiderHint, syncMarketToWallClock, TICK_MS } from './engine/market.js';
import { setSoundEnabled, playCoinChime, playPoliceSirenBlip, playRingtone } from './audio.js';
import { setHapticsEnabled, hapticSuccess } from './haptics.js';
import { t } from './data/i18n.js';
import { FxCanvas, startPerformanceMonitor } from './motion.js';
import { PhoneShell, formatNewsTitle } from './components/shell.js';
import { SheetController } from './components/sheet.js';
import { OverlayManager } from './components/overlays.js';
import { OnboardingFlow } from './components/onboarding.js';
import { HackModal } from './components/hackGame.js';
import { StreetRaceModal } from './components/raceGame.js';

import { BankApp } from './components/apps/bank.js';
import { StocksApp } from './components/apps/stocks.js';
import { NewsApp } from './components/apps/news.js';
import { BazaarApp } from './components/apps/bazaar.js';
import { AssetsApp } from './components/apps/assets.js';
import { BurnerApp } from './components/apps/burner.js';
import { MapApp } from './components/apps/map.js';
import { DarknetApp } from './components/apps/darknet.js';
import { HeistsApp } from './components/apps/heists.js';
import { ProfileApp } from './components/apps/profile.js';
import { SettingsApp } from './components/apps/settings.js';

function renderBootRecovery(root, err) {
  if (!root) return;
  const msg = err && err.message ? String(err.message) : 'Startup error';
  const wrap = document.createElement('div');
  wrap.className = 'phone-frame';
  wrap.innerHTML = `
    <div class="state-card" style="margin:auto 20px;padding:20px;text-align:center;">
      <h2 style="margin:0 0 8px 0;font-size:18px;">Leonida OS Recovery</h2>
      <p class="text-muted" style="margin:0 0 14px 0;font-size:13px;" id="boot-err-msg"></p>
      <div style="display:flex;gap:8px;justify-content:center;flex-wrap:wrap;">
        <button type="button" class="btn btn-primary tactile" id="boot-reload-btn">Reload</button>
        <button type="button" class="btn btn-ghost tactile" id="boot-reset-btn">Reset Cache &amp; Reload</button>
      </div>
    </div>
  `;
  root.innerHTML = '';
  root.appendChild(wrap);
  const errEl = wrap.querySelector('#boot-err-msg');
  if (errEl) errEl.textContent = msg;
  wrap.querySelector('#boot-reload-btn')?.addEventListener('click', () => window.location.reload());
  wrap.querySelector('#boot-reset-btn')?.addEventListener('click', async () => {
    try {
      if ('caches' in window) {
        const keys = await caches.keys();
        await Promise.all(keys.map((k) => caches.delete(k)));
      }
      if ('serviceWorker' in navigator) {
        const regs = await navigator.serviceWorker.getRegistrations();
        await Promise.all(regs.map((r) => r.unregister()));
      }
    } catch {
      // Ignore cleanup errors
    }
    window.location.reload();
  });
}

function boot() {
  const root = document.getElementById('app');
  if (!root) return;

  try {
  let state = loadState();
  let storageWarning = hasStorageError();
  let swUpdateWaiting = false;
  let waitingWorker = null;
  let lowPerfDetected = false;
  let deferredInstallPrompt = null;
  const isStandalone =
    window.matchMedia('(display-mode: standalone)').matches ||
    window.navigator.standalone === true;
  const isIOS = /iphone|ipad|ipod/.test(window.navigator.userAgent.toLowerCase());

  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredInstallPrompt = e;
    if (shell.activeAppId === 'settings') apps.settings.refresh();
  });

  window.addEventListener('appinstalled', () => {
    deferredInstallPrompt = null;
    if (shell.activeAppId === 'settings') apps.settings.refresh();
  });

  requestPersistentStorage();

  const shell = new PhoneShell(root, {
    onOpenApp: (appId, params) => {
      const app = apps[appId];
      if (app) app.mount(shell.appBody, params);
    },
    onCloseApp: () => {
      shell.renderHome(state, false);
    },
    onReloadSw: () => {
      if (waitingWorker) {
        waitingWorker.postMessage({ type: 'SKIP_WAITING' });
      }
    },
    onQuickClaim: (btnEl) => {
      const res = claimAllProperties(state, Date.now());
      if (!res.ok) return;
      playCoinChime();
      hapticSuccess();
      const nwEl = document.getElementById('home-nw-val');
      if (btnEl && nwEl) fx.flyCoins(btnEl, nwEl, 12);
      ctx.persist();
      ctx.handleProgression(res);
      shell.renderHome(state, false);
    },
    onClaimHustle: (missionId, btnEl) => {
      const res = claimHustleReward(state, missionId, Date.now());
      if (!res.ok) return;
      playCoinChime();
      hapticSuccess();
      if (btnEl) fx.burstAtElement(btnEl, ['#2ee59d', '#fbbf24', '#00e5c3'], 22);
      ctx.persist();
      ctx.handleProgression(res);
      shell.renderHome(state, false);
    },
    onClaimCheckIn: (btnEl) => {
      const res = claimSyndicateCheckIn(state, Date.now());
      if (!res.ok) return;
      playCoinChime();
      hapticSuccess();
      const nwEl = document.getElementById('home-nw-val');
      if (btnEl && nwEl) fx.flyCoins(btnEl, nwEl, 12);
      ctx.persist();
      ctx.handleProgression(res);
      shell.renderHome(state, false);
    },
  });

  const fx = new FxCanvas(document.getElementById('fx-canvas'));
  const sheet = new SheetController(
    document.getElementById('sheet-backdrop'),
    document.getElementById('sheet-panel')
  );
  const overlays = new OverlayManager({
    overlayEl: document.getElementById('fullscreen-overlay'),
    toastEl: document.getElementById('news-toast'),
    edgePulseEl: document.getElementById('edge-pulse'),
    phoneFrameEl: shell.phoneFrame,
    fxCanvas: fx,
  });

  const onboarding = new OnboardingFlow({
    phoneFrameEl: shell.phoneFrame,
    fxCanvas: fx,
    getState: () => state,
    onFinish: (res) => {
      applySettings();
      saveNow(state);
      shell.renderBanners(state, { storageWarning, swUpdateWaiting });
      shell.renderHome(state, true);
      if (shell.activeAppId && apps[shell.activeAppId]?.refresh) {
        apps[shell.activeAppId].refresh();
      }
      ctx.handleProgression(res);
    },
  });

  const hackModal = new HackModal({
    phoneFrameEl: shell.phoneFrame,
    fxCanvas: fx,
  });

  const getFastestOwnedVehicleId = () => {
    const owned = Object.keys(state.ownedItems || {})
      .map((id) => CATALOG_MAP[id])
      .filter((it) => it?.category === 'vehicles')
      .sort((a, b) => (b.specs?.speed || 0) - (a.specs?.speed || 0));
    return owned[0]?.id || null;
  };

  const raceModal = new StreetRaceModal({
    phoneFrameEl: shell.phoneFrame,
    fxCanvas: fx,
    onRunEnd: (payload) => {
      let res;
      if (payload.mode === 'escape') {
        res = resolvePoliceEscape(state, payload, Date.now());
      } else if (payload.mode === 'turf_defense') {
        res = resolveTurfRaid(state, { won: payload.won, payEnforcers: false }, Date.now());
      } else {
        res = resolveStreetRun(state, payload, Date.now());
      }
      ctx.persist();
      shell.updateLiveIsland(state);
      if (shell.activeAppId && apps[shell.activeAppId]?.refresh) {
        apps[shell.activeAppId].refresh();
      }
      ctx.handleProgression(res);
      return res;
    },
    onReplayRequest: (trackId, vehicleId, mode) => {
      if (mode === 'escape') {
        ctx.startPoliceEscape(vehicleId);
      } else if (mode === 'turf_defense' && state.turfRaid?.districtId) {
        ctx.startTurfDefense(state.turfRaid.districtId);
      } else {
        ctx.startStreetRun(trackId, vehicleId);
      }
    },
  });

  const openRaceModal = (opts) => {
    try {
      raceModal.open(opts);
      return true;
    } catch (err) {
      console.error('Race engine launch error:', err);
      raceModal.close();
      return false;
    }
  };

  let activeHeistModal = null;

  const ctx = {
    getState: () => state,
    shell,
    sheet,
    overlays,
    fx,
    startOnboarding: (opts) => onboarding.start(opts),
    openHackModal: (opts) => hackModal.open(opts),
    startStreetRun: (trackId, vehicleId = null) => {
      const res = startStreetRunStake(state, trackId, vehicleId, Date.now());
      if (!res.ok) return res;
      const vehicleItem = vehicleId && state.ownedItems?.[vehicleId] ? CATALOG_MAP[vehicleId] : null;
      const tuning = vehicleId ? state.vehicleTuning?.[vehicleId] || null : null;
      const launched = openRaceModal({
        track: res.track,
        vehicleItem,
        tuning,
        mode: 'race',
        lang: state.settings.lang,
        graphicsTier: state.settings.graphicsTier || 'auto',
      });
      if (!launched) {
        if (res.track?.stakeCents > 0) {
          state.cashCents += res.track.stakeCents;
        }
        return { ok: false, error: 'launch_failed' };
      }
      ctx.persist();
      return res;
    },
    startPoliceEscape: (vehicleId = null) => {
      const chosenId = vehicleId && state.ownedItems?.[vehicleId] ? vehicleId : getFastestOwnedVehicleId();
      const vehicleItem = chosenId ? CATALOG_MAP[chosenId] : null;
      const tuning = chosenId ? state.vehicleTuning?.[chosenId] || null : null;
      playPoliceSirenBlip();
      openRaceModal({
        track: {
          id: 'vcpd_escape',
          durationSec: 20,
          trafficSpeed: 1.48,
          cashPickupUnitCents: 60_000,
          biome: 'starfish',
          isEscape: true,
        },
        vehicleItem,
        tuning,
        mode: 'escape',
        lang: state.settings.lang,
        graphicsTier: state.settings.graphicsTier || 'auto',
      });
      return { ok: true };
    },
    startTurfDefense: (districtId) => {
      const dist = DISTRICT_MAP[districtId];
      const biome = STREET_RACE_TRACK_MAP[dist?.trackId]?.biome || 'gellhorn';
      const chosenId = getFastestOwnedVehicleId();
      const vehicleItem = chosenId ? CATALOG_MAP[chosenId] : null;
      const tuning = chosenId ? state.vehicleTuning?.[chosenId] || null : null;
      playPoliceSirenBlip();
      openRaceModal({
        track: {
          id: 'turf_defense',
          districtId,
          durationSec: 18,
          trafficSpeed: 1.4,
          cashPickupUnitCents: 80_000,
          biome,
          isTurfDefense: true,
        },
        vehicleItem,
        tuning,
        mode: 'turf_defense',
        lang: state.settings.lang,
        graphicsTier: state.settings.graphicsTier || 'auto',
      });
      return { ok: true };
    },
    launch3dHeist: async ({
      contract,
      difficulty = 'standard',
      approach = 'tactical',
      crewIds = [],
      weaponId = 'pistol',
      vehicleId = null,
    }) => {
      if (activeHeistModal && !activeHeistModal.closed) return { ok: false, error: 'already_open' };
      const res = start3dHeistRun(state, { contract, difficulty }, Date.now());
      if (!res.ok) return res;

      const chosenVehicleId = vehicleId && state.ownedItems?.[vehicleId] ? vehicleId : null;
      const vehicleItem = chosenVehicleId ? CATALOG_MAP[chosenVehicleId] : null;
      const tuning = chosenVehicleId ? state.vehicleTuning?.[chosenVehicleId] || null : null;

      try {
        const { HeistModal } = await import('./heist/heistModal.js');
        activeHeistModal = new HeistModal({
          phoneFrameEl: shell.phoneFrame,
          fxCanvas: fx,
          onRunFinish: (payload) => {
            const sRes = settle3dHeistRun(state, payload, Date.now());
            ctx.persist();
            shell.updateLiveIsland(state);
            if (shell.activeAppId && apps[shell.activeAppId]?.refresh) {
              apps[shell.activeAppId].refresh();
            }
            ctx.handleProgression(sRes);
            return sRes;
          },
          onAbortNoWebGL: (refundCents) => {
            if (refundCents > 0) state.cashCents += refundCents;
            if (state.heist3d?.contractCooldowns) {
              delete state.heist3d.contractCooldowns[contract.id];
            }
            ctx.persist();
            shell.updateLiveIsland(state);
            if (shell.activeAppId && apps[shell.activeAppId]?.refresh) {
              apps[shell.activeAppId].refresh();
            }
          },
          onLowPerf: () => {
            lowPerfDetected = true;
            if (shell.activeAppId === 'settings') apps.settings.refresh();
          },
        });

        activeHeistModal.open({
          contract,
          difficulty,
          approach,
          crewIds,
          weaponId,
          vehicleItem,
          tuning,
          gearCostCents: res.gearCostCents,
          aimAssist: state.settings.aimAssist !== false,
          graphicsTier: state.settings.graphicsTier || 'auto',
          bloodMode: state.settings.bloodMode || 'full',
          lang: state.settings.lang,
        });

        ctx.persist();
        shell.updateLiveIsland(state);
        return res;
      } catch (err) {
        console.error('3D Heist launch error:', err);
        if (res.gearCostCents > 0) state.cashCents += res.gearCostCents;
        if (state.heist3d?.contractCooldowns) {
          delete state.heist3d.contractCooldowns[contract.id];
        }
        activeHeistModal?.close?.();
        ctx.persist();
        return { ok: false, error: 'launch_failed' };
      }
    },
    isLowPerfDetected: () => lowPerfDetected,
    getPwaInstall: () => ({
      isStandalone,
      isIOS,
      canPrompt: Boolean(deferredInstallPrompt),
      promptInstall: async () => {
        if (!deferredInstallPrompt) return false;
        await deferredInstallPrompt.prompt();
        const { outcome } = await deferredInstallPrompt.userChoice;
        if (outcome === 'accepted') {
          deferredInstallPrompt = null;
          return true;
        }
        return false;
      },
    }),
    persist: () => {
      scheduleSave(() => state);
      storageWarning = hasStorageError();
      shell.renderBanners(state, { storageWarning, swUpdateWaiting });
    },
    replaceState: (newState) => {
      state = newState;
      applySettings();
      saveNow(state);
      shell.renderHome(state, false);
      shell.renderBanners(state, { storageWarning, swUpdateWaiting });
      if (!state.onboarding?.completed) {
        onboarding.start({ replay: false });
      }
    },
    handleProgression: (res) => {
      if (!res) return;
      const lang = state.settings.lang;
      if (res.rankedUpTo) {
        overlays.enqueueCelebration({
          type: 'rank',
          lang,
          rankId: res.rankedUpTo.id,
          badgeColor: res.rankedUpTo.badgeColor,
        });
      }
      if (res.newlyUnlockedAchievements?.length) {
        for (const achId of res.newlyUnlockedAchievements) {
          overlays.enqueueCelebration({ type: 'achievement', lang, achId });
        }
      }
    },
  };

  const apps = {
    bank: new BankApp(ctx),
    stocks: new StocksApp(ctx),
    news: new NewsApp(ctx),
    bazaar: new BazaarApp(ctx),
    assets: new AssetsApp(ctx),
    burner: new BurnerApp(ctx),
    map: new MapApp(ctx),
    darknet: new DarknetApp(ctx),
    heists: new HeistsApp(ctx),
    profile: new ProfileApp(ctx),
    settings: new SettingsApp(ctx),
  };

  function applySettings() {
    document.documentElement.lang = state.settings.lang;
    document.documentElement.dataset.lang = state.settings.lang;
    shell.applyThemeAndEffects(state.settings);
    setSoundEnabled(state.settings.sound);
    setHapticsEnabled(state.settings.haptics);
  }

  applySettings();
  initVisibilitySave(
    () => state,
    (warn) => {
      storageWarning = warn;
      shell.renderBanners(state, { storageWarning, swUpdateWaiting });
    }
  );

  // Offline catch-up simulation behind animated loading state if > 4 ticks missed
  const now = Date.now();
  const missedApprox = Math.floor(Math.max(0, now - state.market.lastTickMs) / TICK_MS);

  const finishStartup = () => {
    try {
      const syncRes = syncMarketToWallClock(state.market, Date.now(), getNewsWireLevel(state));
      if (syncRes.ticksSimulated > 0) {
        syncDarkMarketTick(state);
        decayHeatTick(state, syncRes.ticksSimulated);
        const ordRes = processLimitOrders(state, Date.now());
        const divRes = processDividends(state, Date.now());
        recordNetWorthSnapshot(state, Date.now());
        const prog = evaluateProgression(state);
        ctx.handleProgression(prog);
        if (ordRes.rankedUpTo || ordRes.newlyUnlockedAchievements?.length) {
          ctx.handleProgression(ordRes);
        }
        if (divRes.rankedUpTo || divRes.newlyUnlockedAchievements?.length) {
          ctx.handleProgression(divRes);
        }
        saveNow(state);
      }
      syncDarkMarketTick(state);
      syncBurnerMessages(state, Date.now());
      syncBleeterFeed(state, Date.now());
      syncTurfRaid(state, Date.now());
      shell.renderBanners(state, { storageWarning, swUpdateWaiting });
      shell.renderHome(state, true);
      overlays.hideOverlay();
      if (!state.onboarding?.completed) {
        onboarding.start({ replay: false });
      }
    } catch (err) {
      console.error('Startup error:', err);
      overlays.hideOverlay();
      renderBootRecovery(root, err);
    }
  };

  if (missedApprox > 4) {
    overlays.showCatchupLoading(state.settings.lang);
    setTimeout(finishStartup, 80);
  } else {
    finishStartup();
  }

  // Live 15s market tick loop (polled every 2s so wall-clock alignment is tight)
  let lastIslandTipKey = null;
  setInterval(() => {
    const res = syncMarketToWallClock(state.market, Date.now(), getNewsWireLevel(state));
    if (res.ticksSimulated <= 0) return;

    const nowMs = Date.now();
    syncDarkMarketTick(state);
    decayHeatTick(state, res.ticksSimulated);
    const ordRes = processLimitOrders(state, nowMs);
    const divRes = processDividends(state, nowMs);
    const burnerRes = syncBurnerMessages(state, nowMs);
    syncBleeterFeed(state, nowMs);
    const hadRaid = Boolean(state.turfRaid);
    const raid = syncTurfRaid(state, nowMs);
    recordNetWorthSnapshot(state, nowMs);
    const prog = evaluateProgression(state);
    ctx.handleProgression(prog);
    if (ordRes.rankedUpTo || ordRes.newlyUnlockedAchievements?.length) {
      ctx.handleProgression(ordRes);
    }
    if (divRes.rankedUpTo || divRes.newlyUnlockedAchievements?.length) {
      ctx.handleProgression(divRes);
    }
    ctx.persist();

    // Burner / System alerts on Live Island
    const readyOp = (state.activeOps || []).find((op) => state.market.tickIndex === op.endTick);
    if (ordRes.executed.length > 0) {
      const filled = ordRes.executed[0].order;
      playCoinChime();
      shell.triggerIslandAlert({
        text: t(state.settings.lang, 'home.orderFilledAlert', { ticker: filled.ticker }),
        positive: true,
        ticker: filled.ticker,
      });
    } else if (!hadRaid && raid) {
      playPoliceSirenBlip();
      shell.triggerIslandAlert({
        text: t(state.settings.lang, 'home.turfRaidAlert'),
        positive: false,
        appId: 'map',
        params: { districtId: raid.districtId },
      });
    } else if (readyOp) {
      playCoinChime();
      shell.triggerIslandAlert({
        text: t(state.settings.lang, 'home.opReady'),
        positive: true,
        appId: 'assets',
        params: { tab: 'ops' },
      });
    } else if (burnerRes.created.length > 0) {
      const bm = burnerRes.created[0];
      playRingtone(state.settings.ringtone);
      shell.triggerIslandAlert({
        text: t(state.settings.lang, 'home.burnerInboxAlert', { name: bm.contactName }),
        positive: true,
        appId: 'burner',
        params: { contactId: bm.contactId },
      });
    } else if (divRes.totalCents > 0) {
      shell.triggerIslandAlert({
        text: t(state.settings.lang, 'home.dividendAlert', {
          amount: formatMoney(divRes.totalCents, state.settings.lang, { compact: true }),
        }),
        positive: true,
        appId: 'bank',
      });
    } else if (state.ownedItems['insider-contact']) {
      // Burner alert when Cal Hampton spots a new event tip
      const hint = getInsiderHint(state.market);
      if (hint) {
        const key = `${hint.target}:${hint.direction}:${state.market.tickIndex - (state.market.tickIndex % 4)}`;
        if (lastIslandTipKey !== key && hint.ticksUntilImpact <= 5) {
          lastIslandTipKey = key;
          shell.triggerIslandAlert({
            text: t(state.settings.lang, 'home.burnerTip', {
              target: hint.target,
              dir: hint.direction > 0 ? '↑' : '↓',
            }),
            positive: hint.direction > 0,
            ticker: hint.target !== 'BAWSAQ' ? hint.target : null,
            appId: hint.target === 'BAWSAQ' ? 'news' : null,
          });
        }
      }
    }

    // Notify on new headlines
    if (res.newHeadlines && res.newHeadlines.length > 0) {
      if (shell.activeAppId !== 'news') {
        shell.bottomNav?.incrementUnreadNews(res.newHeadlines.length);
      }
      const latest = res.newHeadlines[res.newHeadlines.length - 1];
      if (state.market.lastNotifiedEventId !== latest.id) {
        state.market.lastNotifiedEventId = latest.id;
        playRingtone(state.settings.ringtone);
        overlays.showNewsToast({
          headline: formatNewsTitle(latest, state.settings.lang),
          isBoom: latest.actualDirection > 0 && latest.magnitudeBps >= 550,
          isCrash: latest.actualDirection < 0 && latest.magnitudeBps >= 550,
          onTap: () => shell.openApp('news'),
        });
      }
    }

    shell.updateLiveIsland(state);

    const hasFullscreenMiniGame =
      !raceModal.closed ||
      !hackModal.closed ||
      Boolean(activeHeistModal && !activeHeistModal.closed) ||
      onboarding.isOpen;
    const activeEl = document.activeElement;
    const isEditingInput =
      Boolean(activeEl) &&
      shell.appBody?.contains(activeEl) &&
      /^(INPUT|SELECT|TEXTAREA)$/.test(activeEl.tagName);

    if (hasFullscreenMiniGame || isEditingInput) return;

    if (shell.activeAppId && apps[shell.activeAppId]?.refresh) {
      const id = shell.activeAppId;
      if (id === 'settings') return;

      if (shell.appBody) {
        shell.appBody.classList.add('no-stagger');
      }
      const prevScrollTop = shell.appBody ? shell.appBody.scrollTop : 0;
      const carousel = document.getElementById('garage-carousel');
      const prevCarouselLeft = carousel ? carousel.scrollLeft : 0;

      apps[id].refresh();

      if (shell.appBody && prevScrollTop > 0) {
        shell.appBody.scrollTop = prevScrollTop;
      }
      const nextCarousel = document.getElementById('garage-carousel');
      if (nextCarousel && prevCarouselLeft > 0) {
        nextCarousel.scrollLeft = prevCarouselLeft;
      }
    } else if (!shell.activeAppId) {
      shell.renderHome(state, false);
    }
  }, 2000);

  // Auto-detect low frame rate (>24ms for 1s)
  startPerformanceMonitor(() => {
    lowPerfDetected = true;
    if (shell.activeAppId === 'settings') {
      apps.settings.refresh();
    }
  });

  // Service Worker registration with update-available toast
  if ('serviceWorker' in navigator) {
    const hadSwController = Boolean(navigator.serviceWorker.controller);
    const registerSw = () => {
      navigator.serviceWorker
        .register('./sw.js', { scope: './' })
        .then((reg) => {
          reg.update().catch(() => {});
          if (reg.waiting) {
            waitingWorker = reg.waiting;
            swUpdateWaiting = true;
            shell.renderBanners(state, { storageWarning, swUpdateWaiting });
          }
          reg.addEventListener('updatefound', () => {
            const nw = reg.installing;
            if (!nw) return;
            nw.addEventListener('statechange', () => {
              if (nw.state === 'installed' && navigator.serviceWorker.controller) {
                waitingWorker = nw;
                swUpdateWaiting = true;
                shell.renderBanners(state, { storageWarning, swUpdateWaiting });
              }
            });
          });
        })
        .catch(() => {});

      let refreshing = false;
      navigator.serviceWorker.addEventListener('controllerchange', () => {
        if (hadSwController && !refreshing) {
          refreshing = true;
          window.location.reload();
        }
      });
    };
    if (document.readyState === 'complete') {
      registerSw();
    } else {
      window.addEventListener('load', registerSw);
    }
  }
  } catch (err) {
    console.error('Boot error:', err);
    renderBootRecovery(root, err);
  }
}

boot();
