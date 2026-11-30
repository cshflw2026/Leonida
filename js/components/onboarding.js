// Interactive 5-Step Leonida OS Onboarding Flow with Smooth Directional Transitions,
// Swipe Gestures, Avatar Forge, Live BAWSAQ Sim, Interactive Leonida Atlas + Vice FM, & Starter Loadouts

import { t } from '../data/i18n.js';
import { CATALOG_MAP } from '../data/catalog.js';
import { COMPANY_MAP } from '../data/companies.js';
import { DISTRICTS, DISTRICT_MAP, LAKE_LEONIDA_PATH, LEONIDA_COASTLINE_PATH } from '../data/districts.js';
import { RANKS } from '../data/ranks.js';
import { ONBOARDING_PATHS, completeOnboarding } from '../engine/economy.js';
import { formatMoney, formatPctChange } from '../engine/money.js';
import { getDayChangeRatio } from '../engine/market.js';
import { renderCharacterAvatar } from '../avatar.js';
import { companyLogoSvg, icon, itemArtworkSvg } from '../icons.js';
import {
  getRadioStation,
  playCashRegister,
  playCoinChime,
  playCrashAlert,
  playFanfare,
  playTap,
  setSoundEnabled,
  toggleRadio,
} from '../audio.js';
import { hapticHeavy, hapticLight, hapticSuccess, setHapticsEnabled } from '../haptics.js';
import { isReducedMotion } from '../motion.js';

const TOTAL_STEPS = 5;
const ALIAS_PRESETS = ['Jason Duval', 'Lucia Caminos', 'Cal Hampton', 'Boobie Ike'];
const PATH_ORDER = ['trader', 'hustler', 'baron'];

function viceCrestSvg() {
  return `
    <svg class="onb-crest-svg" width="96" height="96" viewBox="0 0 96 96" fill="none" aria-hidden="true">
      <defs>
        <linearGradient id="onb-sun" x1="48" y1="12" x2="48" y2="66" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stop-color="#fbbf24"/>
          <stop offset="55%" stop-color="#ff4d8d"/>
          <stop offset="100%" stop-color="#7c5cff"/>
        </linearGradient>
        <linearGradient id="onb-ring" x1="10" y1="10" x2="86" y2="86" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stop-color="#00e5c3"/>
          <stop offset="50%" stop-color="#ff4d8d"/>
          <stop offset="100%" stop-color="#fbbf24"/>
        </linearGradient>
      </defs>
      <circle cx="48" cy="48" r="44" fill="rgba(12, 16, 29, 0.85)" stroke="url(#onb-ring)" stroke-width="2.2"/>
      <circle cx="48" cy="44" r="24" fill="url(#onb-sun)"/>
      <path d="M24 47h48M26 53h44M30 59h36" stroke="#0c101d" stroke-width="2.2" stroke-linecap="round"/>
      <path d="M48 68V40" stroke="#070912" stroke-width="3.2" stroke-linecap="round"/>
      <path d="M48 41c-7-7-17-6-21-2M48 41c7-7 17-6 21-2M48 39c-5-9-13-11-18-8M48 39c5-9 13-11 18-8" stroke="#070912" stroke-width="2.6" stroke-linecap="round"/>
      <path d="M18 68c10-3 20-3 30 0s20 3 30 0" stroke="#00e5c3" stroke-width="2" stroke-linecap="round"/>
    </svg>
  `;
}

function renderSimChartSvg(simChoice, animateLine = false) {
  const isLong = simChoice === 'long';
  const isShort = simChoice === 'short';
  const lineColor = isLong ? '#2ee59d' : isShort ? '#ff5c77' : '#00e5c3';
  const basePath = 'M 10 56 L 45 53 L 82 55 L 122 50 L 154 46';
  const swingPath = 'M 154 46 L 190 28 L 230 16 L 268 10';
  const areaPath = simChoice
    ? `${basePath} L 190 28 L 230 16 L 268 10 L 268 72 L 10 72 Z`
    : `${basePath} L 154 72 L 10 72 Z`;
  const dotX = simChoice ? 268 : 154;
  const dotY = simChoice ? 10 : 46;

  return `
    <svg class="onb-sim-chart" viewBox="0 0 280 76" preserveAspectRatio="none" aria-hidden="true">
      <defs>
        <linearGradient id="onb-sim-fill" x1="0" y1="0" x2="0" y2="76" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stop-color="${lineColor}" stop-opacity="0.34"/>
          <stop offset="100%" stop-color="${lineColor}" stop-opacity="0"/>
        </linearGradient>
      </defs>
      <line x1="0" y1="48" x2="280" y2="48" stroke="rgba(255,255,255,0.08)" stroke-dasharray="4 4"/>
      <path d="${areaPath}" fill="url(#onb-sim-fill)"/>
      <path d="${basePath}" fill="none" stroke="${lineColor}" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>
      ${
        simChoice
          ? `<path class="onb-sim-tail ${animateLine ? 'is-animated' : ''}" d="${swingPath}" fill="none" stroke="${lineColor}" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/>`
          : ''
      }
      <circle cx="154" cy="46" r="3.5" fill="#fbbf24"/>
      <circle cx="${dotX}" cy="${dotY}" r="4.5" fill="${lineColor}" stroke="#070912" stroke-width="1.5"/>
    </svg>
  `;
}

function renderMiniAtlasSvg(activeDistrictId) {
  return `
    <svg class="onb-atlas-svg" viewBox="0 0 320 380" role="img" aria-label="Leonida Map">
      <defs>
        <radialGradient id="onb-sea" cx="50%" cy="50%" r="70%">
          <stop offset="0%" stop-color="#0f233c" stop-opacity="0.72"/>
          <stop offset="100%" stop-color="#070a14" stop-opacity="0.95"/>
        </radialGradient>
      </defs>
      <rect width="320" height="380" rx="16" fill="url(#onb-sea)" stroke="rgba(255,255,255,0.08)"/>
      <path d="M 0 110 H 320 M 0 220 H 320 M 0 310 H 320 M 110 0 V 380 M 220 0 V 380" stroke="rgba(255,255,255,0.04)" stroke-width="1"/>
      <path d="${LEONIDA_COASTLINE_PATH}" fill="rgba(16, 36, 56, 0.7)" stroke="rgba(56, 189, 248, 0.3)" stroke-width="1.4" stroke-linejoin="round"/>
      <path d="${LAKE_LEONIDA_PATH}" fill="#07162a" stroke="rgba(56, 189, 248, 0.4)" stroke-width="1.2"/>
      ${DISTRICTS.map((d) => {
        const active = d.id === activeDistrictId;
        return `
          <g class="onb-atlas-district ${active ? 'is-active' : ''}" data-onb-district="${d.id}" style="cursor:pointer">
            <path
              d="${d.svgPath}"
              fill="${d.color}"
              fill-opacity="${active ? 0.34 : 0.14}"
              stroke="${d.color}"
              stroke-width="${active ? 2.6 : 1.4}"
              stroke-linejoin="round"
            />
            <circle cx="${d.labelPos.x}" cy="${d.labelPos.y}" r="${active ? 6 : 4}" fill="${d.color}" stroke="#070912" stroke-width="1.4"/>
          </g>
        `;
      }).join('')}
    </svg>
  `;
}

export class OnboardingFlow {
  constructor({ phoneFrameEl, fxCanvas, getState, onFinish }) {
    this.phoneFrameEl = phoneFrameEl;
    this.fxCanvas = fxCanvas;
    this.getState = getState;
    this.onFinish = onFinish;
    this.layerEl = null;
    this.stageEl = null;
    this.activePaneEl = null;
    this.draft = null;
    this.isOpen = false;
    this._justSimulated = false;
  }

  start({ replay = false } = {}) {
    const state = this.getState();
    if (!this.phoneFrameEl) return;

    this.closeImmediate();
    this.draft = {
      step: 0,
      replay: Boolean(replay),
      lang: state.settings?.lang === 'en' ? 'en' : 'hr',
      alias: state.alias || 'Jason Duval',
      sound: Boolean(state.settings?.sound),
      haptics: Boolean(state.settings?.haptics),
      simChoice: null,
      pillarTab: 'empire',
      districtId: 'ocean_beach',
      starterPath: state.onboarding?.starterPath || 'trader',
    };

    this.layerEl = document.createElement('section');
    this.layerEl.className = 'onboarding-layer';
    if (!isReducedMotion()) {
      this.layerEl.classList.add('is-entering');
    }
    this.layerEl.id = 'onboarding-layer';
    this.layerEl.setAttribute('aria-label', 'Leonida OS Onboarding');
    this.phoneFrameEl.appendChild(this.layerEl);
    this.isOpen = true;

    this._mountScaffold();
    this._renderActivePane(0, true);

    if (!isReducedMotion()) {
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          this.layerEl?.classList.remove('is-entering');
        });
      });
    }
  }

  closeImmediate() {
    if (this.layerEl) {
      this.layerEl.remove();
      this.layerEl = null;
    }
    this.stageEl = null;
    this.activePaneEl = null;
    this.isOpen = false;
  }

  _syncLangAndAudio() {
    const state = this.getState();
    state.settings.lang = this.draft.lang;
    state.settings.sound = this.draft.sound;
    state.settings.haptics = this.draft.haptics;
    document.documentElement.lang = this.draft.lang;
    document.documentElement.dataset.lang = this.draft.lang;
    setSoundEnabled(this.draft.sound);
    setHapticsEnabled(this.draft.haptics);
  }

  _mountScaffold() {
    if (!this.layerEl || !this.draft) return;
    const lang = this.draft.lang;
    const step = this.draft.step;

    const progressHtml = Array.from({ length: TOTAL_STEPS }, (_, idx) => {
      const cls = idx < step ? 'is-done' : idx === step ? 'is-active' : '';
      return `<button type="button" class="onb-prog-seg ${cls}" data-jump-step="${idx}" aria-label="${t(lang, 'onboarding.stepLabel', { cur: idx + 1, total: TOTAL_STEPS })}"><span class="onb-prog-track"><span class="onb-prog-fill"></span></span></button>`;
    }).join('');

    this.layerEl.innerHTML = `
      <div class="onb-topbar">
        <div class="onb-progress" id="onb-progress" role="progressbar" aria-valuenow="${step + 1}" aria-valuemin="1" aria-valuemax="${TOTAL_STEPS}">
          ${progressHtml}
        </div>
        <div class="onb-top-actions">
          <div class="onb-lang-switch" role="group" aria-label="${t(lang, 'settings.language')}">
            <button type="button" class="onb-lang-btn ${lang === 'hr' ? 'is-active' : ''}" data-onb-lang="hr">HR</button>
            <button type="button" class="onb-lang-btn ${lang === 'en' ? 'is-active' : ''}" data-onb-lang="en">EN</button>
          </div>
          <span class="onb-step-counter num" id="onb-step-counter">${t(lang, 'onboarding.stepLabel', { cur: step + 1, total: TOTAL_STEPS })}</span>
          <button type="button" class="onb-skip-btn tactile" id="onb-skip-btn">${t(lang, 'onboarding.skip')}</button>
        </div>
      </div>

      <div class="onb-stage" id="onb-stage"></div>

      <div class="onb-footer" id="onb-footer"></div>
    `;

    this.stageEl = this.layerEl.querySelector('#onb-stage');
    this._bindScaffoldEvents();
    this._bindSwipeGestures();
    this._syncChrome();
  }

  _syncChrome() {
    if (!this.layerEl || !this.draft) return;
    const lang = this.draft.lang;
    const step = this.draft.step;

    const progEl = this.layerEl.querySelector('#onb-progress');
    if (progEl) {
      progEl.setAttribute('aria-valuenow', String(step + 1));
      progEl.querySelectorAll('.onb-prog-seg').forEach((seg, idx) => {
        seg.classList.toggle('is-done', idx < step);
        seg.classList.toggle('is-active', idx === step);
        seg.setAttribute('aria-label', t(lang, 'onboarding.stepLabel', { cur: idx + 1, total: TOTAL_STEPS }));
      });
    }

    this.layerEl.querySelectorAll('[data-onb-lang]').forEach((btn) => {
      btn.classList.toggle('is-active', btn.dataset.onbLang === lang);
    });

    const counterEl = this.layerEl.querySelector('#onb-step-counter');
    if (counterEl) {
      counterEl.textContent = t(lang, 'onboarding.stepLabel', { cur: step + 1, total: TOTAL_STEPS });
    }

    const skipEl = this.layerEl.querySelector('#onb-skip-btn');
    if (skipEl) {
      skipEl.textContent = t(lang, 'onboarding.skip');
    }

    const footerEl = this.layerEl.querySelector('#onb-footer');
    if (footerEl) {
      footerEl.innerHTML = this._renderStepFooter();
      this._bindFooterEvents();
    }
  }

  _bindScaffoldEvents() {
    if (!this.layerEl) return;

    this.layerEl.querySelectorAll('[data-onb-lang]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const nextLang = btn.dataset.onbLang === 'en' ? 'en' : 'hr';
        if (nextLang === this.draft.lang) return;
        playTap();
        hapticLight();
        this.draft.lang = nextLang;
        this._syncLangAndAudio();
        this._syncChrome();
        this._renderInPlace();
      });
    });

    this.layerEl.querySelectorAll('[data-jump-step]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const target = Number(btn.dataset.jumpStep);
        if (!Number.isInteger(target) || target === this.draft.step) return;
        playTap();
        hapticLight();
        this._transitionToStep(target);
      });
    });

    this.layerEl.querySelector('#onb-skip-btn')?.addEventListener('click', () => {
      playTap();
      hapticLight();
      this._finish(false);
    });
  }

  _bindFooterEvents() {
    if (!this.layerEl) return;

    this.layerEl.querySelector('#onb-back-btn')?.addEventListener('click', () => {
      playTap();
      hapticLight();
      this._transitionToStep(Math.max(0, this.draft.step - 1));
    });

    this.layerEl.querySelector('#onb-next-btn')?.addEventListener('click', () => {
      playTap();
      hapticLight();
      this._transitionToStep(Math.min(TOTAL_STEPS - 1, this.draft.step + 1));
    });

    this.layerEl.querySelector('#onb-launch-btn')?.addEventListener('click', (e) => {
      this._finish(true, e.currentTarget);
    });
  }

  _bindSwipeGestures() {
    if (!this.stageEl) return;
    let startX = 0;
    let startY = 0;
    let tracking = false;

    this.stageEl.addEventListener('pointerdown', (e) => {
      if (e.target.closest('input, button, textarea, select')) {
        tracking = false;
        return;
      }
      startX = e.clientX;
      startY = e.clientY;
      tracking = true;
    });

    this.stageEl.addEventListener('pointerup', (e) => {
      if (!tracking || !this.draft) return;
      tracking = false;
      const dx = e.clientX - startX;
      const dy = e.clientY - startY;
      if (Math.abs(dx) < 56 || Math.abs(dy) > Math.abs(dx) * 0.75) return;

      if (dx < 0 && this.draft.step < TOTAL_STEPS - 1) {
        playTap();
        hapticLight();
        this._transitionToStep(this.draft.step + 1);
      } else if (dx > 0 && this.draft.step > 0) {
        playTap();
        hapticLight();
        this._transitionToStep(this.draft.step - 1);
      }
    });

    this.stageEl.addEventListener('pointercancel', () => {
      tracking = false;
    });
  }

  _transitionToStep(nextStep) {
    if (!this.draft || !this.stageEl) return;
    const prevStep = this.draft.step;
    if (nextStep === prevStep || nextStep < 0 || nextStep >= TOTAL_STEPS) return;

    const dir = nextStep > prevStep ? 1 : -1;
    this.draft.step = nextStep;
    this._syncChrome();
    this._renderActivePane(dir, false);
  }

  _renderActivePane(dir = 0, immediate = false) {
    if (!this.stageEl || !this.draft) return;
    const reduced = isReducedMotion() || immediate || dir === 0;
    const outgoing = this.activePaneEl;

    const incoming = document.createElement('div');
    incoming.className = 'onb-pane scroll-y';
    incoming.innerHTML = this._renderStepBody();

    if (!reduced) {
      incoming.classList.add(dir > 0 ? 'is-enter-right' : 'is-enter-left');
    }

    this.stageEl.appendChild(incoming);
    this.activePaneEl = incoming;
    this._bindPaneEvents(incoming);

    if (outgoing) {
      if (reduced) {
        outgoing.remove();
      } else {
        outgoing.classList.add(dir > 0 ? 'is-leave-left' : 'is-leave-right');
        const removeOut = () => outgoing.remove();
        outgoing.addEventListener('transitionend', removeOut, { once: true });
        setTimeout(removeOut, 340);
      }
    }

    if (!reduced) {
      // Force initial off-screen transform commit before sliding in smoothly
      void incoming.offsetWidth;
      requestAnimationFrame(() => {
        incoming.classList.remove('is-enter-right', 'is-enter-left');
      });
    }
  }

  _renderInPlace() {
    if (!this.activePaneEl || !this.draft) return;
    const scrollTop = this.activePaneEl.scrollTop;
    this.activePaneEl.innerHTML = this._renderStepBody();
    this.activePaneEl.scrollTop = scrollTop;
    this._bindPaneEvents(this.activePaneEl);
  }

  _renderStepBody() {
    const state = this.getState();
    const lang = this.draft.lang;
    const step = this.draft.step;
    const animCls = isReducedMotion() ? '' : 'anim-stagger';

    if (step === 0) {
      const sampleTickers = ['VPD', 'JOH', 'BTP'];
      const liveRows = sampleTickers
        .map((tk) => {
          const c = COMPANY_MAP[tk];
          const price = state.market?.prices?.[tk] || c?.basePriceCents || 1000;
          const ratio = getDayChangeRatio(state.market, tk);
          const pos = ratio >= 0;
          return `
            <div class="onb-ticker-pill">
              <div class="onb-ticker-head">
                ${c ? companyLogoSvg(c) : ''}
                <span class="onb-ticker-sym">${tk}</span>
              </div>
              <div class="num onb-ticker-price">${formatMoney(price, lang)}</div>
              <div class="num ${pos ? 'text-pos' : 'text-neg'}" style="font-size:11px;font-weight:700">${formatPctChange(ratio)}</div>
            </div>
          `;
        })
        .join('');

      return `
        <div class="onb-hero">
          <div class="onb-crest-wrap ${animCls}" style="--stagger-i:0">
            <div class="onb-crest-glow"></div>
            ${viceCrestSvg()}
          </div>
          <div class="onb-eyebrow ${animCls}" style="--stagger-i:1">${t(lang, 'onboarding.bootEyebrow')}</div>
          <h1 class="onb-title ${animCls}" style="--stagger-i:2">${t(lang, 'onboarding.bootTitle')}</h1>
          <p class="onb-sub ${animCls}" style="--stagger-i:3">${t(lang, 'onboarding.bootSub')}</p>

          <div class="glass-card onb-live-card ${animCls}" style="--stagger-i:4">
            <div class="onb-live-top">
              <span class="onb-live-dot"></span>
              <span>${t(lang, 'onboarding.bootLiveLabel')}</span>
            </div>
            <div class="onb-ticker-row">
              ${liveRows}
            </div>
          </div>
        </div>
      `;
    }

    if (step === 1) {
      const previewState = {
        ...state,
        equipped: this.draft.starterPath === 'baron' && !state.equipped?.outfit
          ? { ...state.equipped, outfit: 'outfit-linen-suit' }
          : state.equipped,
      };
      const rank = RANKS[state.highestRankIdx || 0];
      return `
        <div class="onb-step-head ${animCls}" style="--stagger-i:0">
          <div class="onb-eyebrow">${t(lang, 'onboarding.idEyebrow')}</div>
          <h2 class="onb-h2">${t(lang, 'onboarding.idTitle')}</h2>
          <p class="onb-sub">${t(lang, 'onboarding.idSub')}</p>
        </div>

        <div class="glass-card onb-id-card ${animCls}" style="--stagger-i:1">
          <div class="onb-avatar-ring">
            ${renderCharacterAvatar(previewState, rank, 88)}
          </div>
          <div class="onb-id-preview-meta">
            <div class="onb-id-name" id="onb-alias-preview">${this._escapeHtml(this.draft.alias || 'Jason Duval')}</div>
            <div class="text-muted" style="font-size:var(--text-xs)">${t(lang, `ranks.${rank.id}`)} · Leonida OS</div>
          </div>
        </div>

        <div class="onb-field-block ${animCls}" style="--stagger-i:2">
          <label class="onb-label" for="onb-alias-input">${t(lang, 'onboarding.aliasLabel')}</label>
          <input
            type="text"
            id="onb-alias-input"
            class="onb-input"
            maxlength="20"
            value="${this._escapeAttr(this.draft.alias)}"
            placeholder="Jason Duval"
            autocomplete="off"
          />
          <div class="onb-label" style="margin-top:var(--sp-1)">${t(lang, 'onboarding.quickPicks')}</div>
          <div class="onb-chips">
            ${ALIAS_PRESETS.map(
              (name) => `
              <button type="button" class="chip chip-btn tactile ${this.draft.alias === name ? 'btn-primary' : ''}" data-preset-alias="${name}">
                ${name}
              </button>`
            ).join('')}
          </div>
        </div>

        <div class="onb-toggles ${animCls}" style="--stagger-i:3">
          <div class="glass-card setting-row">
            <div style="display:flex;align-items:center;gap:var(--sp-2)">
              ${icon('volume', 18)}
              <span style="font-size:var(--text-sm);font-weight:600">${t(lang, 'onboarding.soundToggle')}</span>
            </div>
            <button type="button" class="switch-btn ${this.draft.sound ? 'is-on' : ''}" id="onb-sound-toggle" role="switch" aria-checked="${this.draft.sound}" aria-label="${t(lang, 'onboarding.soundToggle')}">
              <span class="switch-knob"></span>
            </button>
          </div>
          <div class="glass-card setting-row">
            <div style="display:flex;align-items:center;gap:var(--sp-2)">
              ${icon('vibrate', 18)}
              <span style="font-size:var(--text-sm);font-weight:600">${t(lang, 'onboarding.hapticsToggle')}</span>
            </div>
            <button type="button" class="switch-btn ${this.draft.haptics ? 'is-on' : ''}" id="onb-haptics-toggle" role="switch" aria-checked="${this.draft.haptics}" aria-label="${t(lang, 'onboarding.hapticsToggle')}">
              <span class="switch-knob"></span>
            </button>
          </div>
        </div>
      `;
    }

    if (step === 2) {
      const vpd = COMPANY_MAP.VPD;
      const sc = this.draft.simChoice;
      const shouldAnimateLine = this._justSimulated && !isReducedMotion();
      this._justSimulated = false;

      const resultHtml =
        sc === 'long'
          ? `
            <div class="onb-sim-result is-win">
              <div style="font-weight:700;font-size:var(--text-sm)">${t(lang, 'onboarding.simWinTitle')}</div>
              <div class="text-secondary" style="font-size:var(--text-xs)">${t(lang, 'onboarding.simWinSub')}</div>
            </div>
          `
          : sc === 'short'
          ? `
            <div class="onb-sim-result is-loss">
              <div style="font-weight:700;font-size:var(--text-sm)">${t(lang, 'onboarding.simShortTitle')}</div>
              <div class="text-secondary" style="font-size:var(--text-xs)">${t(lang, 'onboarding.simShortSub')}</div>
            </div>
          `
          : `
            <div class="onb-sim-result">
              <div class="text-muted" style="font-size:var(--text-xs)">${t(lang, 'onboarding.simPrompt')}</div>
            </div>
          `;

      return `
        <div class="onb-step-head ${animCls}" style="--stagger-i:0">
          <div class="onb-eyebrow">${t(lang, 'onboarding.simEyebrow')}</div>
          <h2 class="onb-h2">${t(lang, 'onboarding.simTitle')}</h2>
          <p class="onb-sub">${t(lang, 'onboarding.simSub')}</p>
        </div>

        <div class="glass-card onb-sim-card ${animCls}" style="--stagger-i:1">
          <div class="onb-sim-wire-tag">${icon('news', 14)}<span>${t(lang, 'onboarding.simBreaking')}</span></div>
          <div class="onb-sim-headline">${t(lang, 'onboarding.simHeadline')}</div>

          <div class="onb-sim-asset-row">
            <div style="display:flex;align-items:center;gap:var(--sp-2)">
              <div class="onb-sim-logo">${vpd ? companyLogoSvg(vpd) : ''}</div>
              <div>
                <div style="font-weight:700;font-size:var(--text-sm)">${vpd ? vpd.name : 'Vapor-Duty'}</div>
                <div class="text-muted" style="font-size:11px">${t(lang, 'onboarding.simTickerTag')}</div>
              </div>
            </div>
            <div class="num" style="text-align:right">
              <div style="font-weight:700;font-size:var(--text-md)">${sc ? '$118.00' : '$100.00'}</div>
              <div class="${sc ? 'text-pos' : 'text-muted'}" style="font-size:11px;font-weight:700">${sc ? '+18.00%' : '0.00%'}</div>
            </div>
          </div>

          <div class="onb-sim-chart-wrap">
            ${renderSimChartSvg(sc, shouldAnimateLine)}
          </div>

          <div class="metric-grid-2">
            <button type="button" class="btn btn-positive tactile ${sc === 'long' ? 'is-selected' : ''}" id="onb-sim-long">
              ${icon('arrowUp', 16)}<span>${t(lang, 'onboarding.simBuyBtn')}</span>
            </button>
            <button type="button" class="btn btn-danger-outline tactile ${sc === 'short' ? 'is-selected' : ''}" id="onb-sim-short">
              ${icon('arrowDown', 16)}<span>${t(lang, 'onboarding.simShortBtn')}</span>
            </button>
          </div>

          ${resultHtml}
        </div>
      `;
    }

    if (step === 3) {
      const tab = this.draft.pillarTab;
      const radioSt = getRadioStation();
      const carItem = CATALOG_MAP['veh-bravura-v8'];
      const propItem = CATALOG_MAP['prop-neon-lounge'];
      const activeDist = DISTRICT_MAP[this.draft.districtId] || DISTRICTS[0];

      let panelHtml = '';
      if (tab === 'empire') {
        panelHtml = `
          <div class="onb-pillar-art-row">
            ${carItem ? itemArtworkSvg(carItem, 64) : ''}
            ${propItem ? itemArtworkSvg(propItem, 64) : ''}
          </div>
          <h3 style="margin:0;font-size:var(--text-md)">${t(lang, 'onboarding.pillars.empire.title')}</h3>
          <p class="text-secondary" style="margin:0;font-size:var(--text-sm);line-height:1.45">${t(lang, 'onboarding.pillars.empire.desc')}</p>
          <div class="onb-stat-pair">
            <div class="onb-stat-box">${icon('building', 16)}<span>${t(lang, 'onboarding.pillars.empire.statA')}</span></div>
            <div class="onb-stat-box">${icon('car', 16)}<span>${t(lang, 'onboarding.pillars.empire.statB')}</span></div>
          </div>
        `;
      } else if (tab === 'underworld') {
        panelHtml = `
          <div class="onb-pillar-art-row">
            <div class="onb-pillar-badge" style="background:linear-gradient(135deg,#10b981,#06b6d4)">${icon('message', 28)}</div>
            <div class="onb-pillar-badge" style="background:linear-gradient(135deg,#f43f5e,#0f172a)">${icon('darknet', 28)}</div>
            <div class="onb-pillar-badge" style="background:linear-gradient(135deg,#fbbf24,#f97316)">${icon('flame', 28)}</div>
          </div>
          <h3 style="margin:0;font-size:var(--text-md)">${t(lang, 'onboarding.pillars.underworld.title')}</h3>
          <p class="text-secondary" style="margin:0;font-size:var(--text-sm);line-height:1.45">${t(lang, 'onboarding.pillars.underworld.desc')}</p>
          <div class="onb-stat-pair">
            <div class="onb-stat-box">${icon('darknet', 16)}<span>${t(lang, 'onboarding.pillars.underworld.statA')}</span></div>
            <div class="onb-stat-box">${icon('shield', 16)}<span>${t(lang, 'onboarding.pillars.underworld.statB')}</span></div>
          </div>
        `;
      } else {
        panelHtml = `
          <div class="onb-atlas-row">
            ${renderMiniAtlasSvg(activeDist.id)}
            <div class="onb-atlas-info">
              <div style="font-size:11px;font-weight:700;color:${activeDist.color};text-transform:uppercase;letter-spacing:0.06em">LEONIDA TURF</div>
              <div style="font-size:var(--text-md);font-weight:700">${t(lang, `map.districts.${activeDist.id}.name`)}</div>
              <div class="text-secondary" style="font-size:var(--text-xs);line-height:1.4">${t(lang, `map.districts.${activeDist.id}.desc`)}</div>
              <div class="onb-atlas-chips">
                ${DISTRICTS.map(
                  (d) => `<button type="button" class="chip chip-btn tactile ${d.id === activeDist.id ? 'btn-primary' : ''}" data-onb-district="${d.id}" style="min-height:32px;font-size:11px;padding:0 10px">${t(lang, `map.districts.${d.id}.name`).split(' ')[0]}</button>`
                ).join('')}
              </div>
            </div>
          </div>
          <div class="onb-stat-pair">
            <div class="onb-stat-box">${icon('map', 16)}<span>${t(lang, 'onboarding.pillars.turf.statA')}</span></div>
            <div class="onb-stat-box">${icon('radio', 16)}<span>${t(lang, 'onboarding.pillars.turf.statB')}</span></div>
          </div>
        `;
      }

      return `
        <div class="onb-step-head ${animCls}" style="--stagger-i:0">
          <div class="onb-eyebrow">${t(lang, 'onboarding.worldEyebrow')}</div>
          <h2 class="onb-h2">${t(lang, 'onboarding.worldTitle')}</h2>
          <p class="onb-sub">${t(lang, 'onboarding.worldSub')}</p>
        </div>

        <div class="seg-bar ${animCls}" style="--stagger-i:1">
          <button type="button" class="seg-btn ${tab === 'empire' ? 'is-active' : ''}" data-pillar="empire">${t(lang, 'onboarding.pillars.empire.tab')}</button>
          <button type="button" class="seg-btn ${tab === 'underworld' ? 'is-active' : ''}" data-pillar="underworld">${t(lang, 'onboarding.pillars.underworld.tab')}</button>
          <button type="button" class="seg-btn ${tab === 'turf' ? 'is-active' : ''}" data-pillar="turf">${t(lang, 'onboarding.pillars.turf.tab')}</button>
        </div>

        <div class="glass-card onb-pillar-card ${animCls}" style="--stagger-i:2">
          ${panelHtml}
        </div>

        <button type="button" class="glass-card home-radio-bar tactile ${radioSt ? 'is-playing' : ''} ${animCls}" style="--stagger-i:3" id="onb-radio-btn">
          <div style="display:flex;align-items:center;gap:var(--sp-2)">
            ${icon('radio', 16)}
            <span style="font-size:var(--text-xs);font-weight:700">
              ${radioSt ? t(lang, 'onboarding.radioPreviewOn', { station: radioSt.name }) : t(lang, 'onboarding.radioPreviewOff')}
            </span>
          </div>
          <div class="radio-eq" aria-hidden="true"><span></span><span></span><span></span></div>
        </button>
      `;
    }

    // Step 4: Choose Starter Path
    const alreadyDone = Boolean(state.onboarding?.completed);
    const cardsHtml = PATH_ORDER.map((key, idx) => {
      const def = ONBOARDING_PATHS[key];
      const item = CATALOG_MAP[def.grantItemId];
      const selected = this.draft.starterPath === key;
      return `
        <button type="button" class="glass-card onb-path-card tactile ${selected ? 'is-selected' : ''} ${animCls}" style="--stagger-i:${idx + 1}" data-starter-path="${key}">
          <div class="onb-path-art">
            ${item ? itemArtworkSvg(item, 52) : ''}
          </div>
          <div class="onb-path-body">
            <div class="onb-path-top">
              <span class="onb-path-name">${t(lang, `onboarding.paths.${key}.name`)}</span>
              <span class="onb-path-check">${selected ? icon('check', 16) : ''}</span>
            </div>
            <div class="onb-path-tag">${t(lang, `onboarding.paths.${key}.tag`)}</div>
            <div class="text-muted" style="font-size:11px;line-height:1.35">${t(lang, `onboarding.paths.${key}.desc`)}</div>
            <div class="onb-path-perks">
              <span>${t(lang, `onboarding.paths.${key}.perkA`)}</span>
              <span>·</span>
              <span>${t(lang, `onboarding.paths.${key}.perkB`)}</span>
            </div>
          </div>
        </button>
      `;
    }).join('');

    return `
      <div class="onb-step-head ${animCls}" style="--stagger-i:0">
        <div class="onb-eyebrow">${t(lang, 'onboarding.pathEyebrow')}</div>
        <h2 class="onb-h2">${t(lang, 'onboarding.pathTitle')}</h2>
        <p class="onb-sub">${alreadyDone ? t(lang, 'onboarding.replayNote') : t(lang, 'onboarding.pathSub')}</p>
      </div>

      <div class="onb-path-list">
        ${cardsHtml}
      </div>
    `;
  }

  _renderStepFooter() {
    const state = this.getState();
    const lang = this.draft.lang;
    const step = this.draft.step;

    if (step === 0) {
      return `
        <button type="button" class="btn btn-primary tactile onb-cta-full" id="onb-next-btn">
          <span>${t(lang, 'onboarding.bootStart')}</span>
          ${icon('chevronRight', 18)}
        </button>
      `;
    }

    if (step < TOTAL_STEPS - 1) {
      return `
        <div class="onb-nav-row">
          <button type="button" class="btn btn-ghost tactile" id="onb-back-btn">
            ${icon('back', 16)}<span>${t(lang, 'onboarding.back')}</span>
          </button>
          <button type="button" class="btn btn-primary tactile" id="onb-next-btn">
            <span>${t(lang, 'onboarding.next')}</span>${icon('chevronRight', 16)}
          </button>
        </div>
      `;
    }

    const alreadyDone = Boolean(state.onboarding?.completed);
    return `
      <div class="onb-nav-row">
        <button type="button" class="btn btn-ghost tactile" id="onb-back-btn">
          ${icon('back', 16)}<span>${t(lang, 'onboarding.back')}</span>
        </button>
        <button type="button" class="btn btn-primary tactile" id="onb-launch-btn">
          ${icon('spark', 18)}<span>${alreadyDone ? t(lang, 'onboarding.savePrefsBtn') : t(lang, 'onboarding.launchBtn')}</span>
        </button>
      </div>
    `;
  }

  _bindPaneEvents(paneEl) {
    if (!paneEl) return;

    // Step 1 bindings
    const aliasInput = paneEl.querySelector('#onb-alias-input');
    const aliasPreview = paneEl.querySelector('#onb-alias-preview');
    aliasInput?.addEventListener('input', () => {
      this.draft.alias = aliasInput.value.slice(0, 20);
      if (aliasPreview) {
        aliasPreview.textContent = this.draft.alias.trim() || 'Jason Duval';
      }
    });

    paneEl.querySelectorAll('[data-preset-alias]').forEach((btn) => {
      btn.addEventListener('click', () => {
        playTap();
        hapticLight();
        this.draft.alias = btn.dataset.presetAlias;
        this._renderInPlace();
      });
    });

    paneEl.querySelector('#onb-sound-toggle')?.addEventListener('click', () => {
      this.draft.sound = !this.draft.sound;
      this._syncLangAndAudio();
      if (this.draft.sound) playCoinChime();
      this._renderInPlace();
    });

    paneEl.querySelector('#onb-haptics-toggle')?.addEventListener('click', () => {
      this.draft.haptics = !this.draft.haptics;
      this._syncLangAndAudio();
      if (this.draft.haptics) hapticSuccess();
      this._renderInPlace();
    });

    // Step 2 bindings (BAWSAQ Interactive Sim)
    paneEl.querySelector('#onb-sim-long')?.addEventListener('click', (e) => {
      this.draft.simChoice = 'long';
      this._justSimulated = true;
      playCashRegister();
      hapticSuccess();
      if (this.fxCanvas) this.fxCanvas.burstAtElement(e.currentTarget, ['#2ee59d', '#fbbf24', '#00e5c3'], 26);
      this._renderInPlace();
    });

    paneEl.querySelector('#onb-sim-short')?.addEventListener('click', () => {
      this.draft.simChoice = 'short';
      this._justSimulated = true;
      playCrashAlert();
      hapticHeavy();
      this._renderInPlace();
    });

    // Step 3 bindings (Pillars + Interactive Leonida Districts + Vice FM Radio)
    paneEl.querySelectorAll('[data-pillar]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (this.draft.pillarTab === btn.dataset.pillar) return;
        playTap();
        hapticLight();
        this.draft.pillarTab = btn.dataset.pillar;
        this._renderInPlace();
      });
    });

    paneEl.querySelectorAll('[data-onb-district]').forEach((el) => {
      el.addEventListener('click', () => {
        const did = el.dataset.onbDistrict;
        if (!did || did === this.draft.districtId) return;
        playTap();
        hapticLight();
        this.draft.districtId = did;
        this._renderInPlace();
      });
    });

    paneEl.querySelector('#onb-radio-btn')?.addEventListener('click', () => {
      hapticLight();
      toggleRadio();
      this._renderInPlace();
    });

    // Step 4 bindings (Starter Path)
    paneEl.querySelectorAll('[data-starter-path]').forEach((btn) => {
      btn.addEventListener('click', () => {
        playTap();
        hapticLight();
        this.draft.starterPath = btn.dataset.starterPath;
        this._renderInPlace();
      });
    });
  }

  _finish(withCelebration, btnEl = null) {
    if (!this.draft) return;
    const state = this.getState();
    const res = completeOnboarding(
      state,
      {
        alias: this.draft.alias,
        lang: this.draft.lang,
        sound: this.draft.sound,
        haptics: this.draft.haptics,
        starterPath: this.draft.starterPath,
      },
      Date.now()
    );

    if (withCelebration) {
      playFanfare();
      hapticSuccess();
      if (this.fxCanvas) {
        if (btnEl) {
          this.fxCanvas.burstAtElement(btnEl, ['#fbbf24', '#ff4d8d', '#00e5c3', '#2ee59d'], 38);
        } else {
          this.fxCanvas.burstAt(195, 420, ['#fbbf24', '#ff4d8d', '#00e5c3'], 34);
        }
      }
    }

    if (this.layerEl) {
      const el = this.layerEl;
      if (isReducedMotion()) {
        el.remove();
        this.layerEl = null;
        this.stageEl = null;
        this.activePaneEl = null;
        this.isOpen = false;
      } else {
        el.classList.add('is-closing');
        this.isOpen = false;
        setTimeout(() => {
          el.remove();
          if (this.layerEl === el) {
            this.layerEl = null;
            this.stageEl = null;
            this.activePaneEl = null;
          }
        }, 280);
      }
    }

    if (this.onFinish) {
      this.onFinish(res);
    }
  }

  _escapeHtml(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  _escapeAttr(s) {
    return this._escapeHtml(s).replace(/"/g, '&quot;');
  }
}
