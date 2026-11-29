// Moments of Delight & State Overlays:
// 1. Celebratory Rank-Up & Achievement Overlay (rays, badge, particles, fanfare)
// 2. Cinematic 2-second Legacy Item Reveal (spotlight, zoom, gold particles)
// 3. Market Crash / Boom News Toast + Edge Pulse + Subtle Crash Shake
// 4. Offline Catch-Up Animated Loading Overlay
// 5. Designed Empty / Error / Not-Enough-Cash State Cards

import { t } from '../data/i18n.js';
import { icon, illustrationSvg, itemArtworkSvg } from '../icons.js';
import { isReducedMotion } from '../motion.js';
import { playFanfare, playCrashAlert } from '../audio.js';
import { hapticHeavy, hapticSuccess } from '../haptics.js';

export function renderEmptyState(kind, title, subtitle, actionHtml = '') {
  return `
    <div class="glass-card state-card anim-stagger">
      ${illustrationSvg(kind)}
      <div style="font-weight:700;font-size:var(--text-md)">${title}</div>
      <div class="text-muted" style="font-size:var(--text-sm)">${subtitle}</div>
      ${actionHtml}
    </div>
  `;
}

export class OverlayManager {
  constructor({ overlayEl, toastEl, edgePulseEl, phoneFrameEl, fxCanvas }) {
    this.overlayEl = overlayEl;
    this.toastEl = toastEl;
    this.edgePulseEl = edgePulseEl;
    this.phoneFrameEl = phoneFrameEl;
    this.fxCanvas = fxCanvas;
    this.toastTimer = null;
    this.queue = [];
    this.showing = false;
  }

  showCatchupLoading(lang) {
    this.overlayEl.innerHTML = `
      ${illustrationSvg('loading')}
      <h2 style="margin:0;font-size:var(--text-lg)">${t(lang, 'home.loadingTitle')}</h2>
      <p class="text-muted" style="margin:0;font-size:var(--text-sm)">${t(lang, 'home.loadingSub')}</p>
      <div class="progress-track" style="max-width:220px"><div class="progress-fill" id="catchup-bar" style="transform:scaleX(0.2)"></div></div>
    `;
    this.overlayEl.classList.add('is-open');
    this.overlayEl.setAttribute('aria-hidden', 'false');
    requestAnimationFrame(() => {
      const bar = document.getElementById('catchup-bar');
      if (bar) bar.style.transform = 'scaleX(1)';
    });
  }

  hideOverlay() {
    this.overlayEl.classList.remove('is-open');
    this.overlayEl.setAttribute('aria-hidden', 'true');
    this.showing = false;
    this._nextFromQueue();
  }

  enqueueCelebration(payload) {
    this.queue.push(payload);
    if (!this.showing) this._nextFromQueue();
  }

  _nextFromQueue() {
    if (this.showing || this.queue.length === 0) return;
    const item = this.queue.shift();
    this.showing = true;

    if (item.type === 'legacy') {
      this._renderLegacyReveal(item);
    } else if (item.type === 'rank') {
      this._renderRankOverlay(item);
    } else if (item.type === 'achievement') {
      this._renderAchievementOverlay(item);
    }
  }

  _renderRankOverlay({ lang, rankId, badgeColor }) {
    playFanfare();
    hapticSuccess();
    this.overlayEl.innerHTML = `
      <div class="rays-bg"></div>
      <div style="position:relative;z-index:2;display:flex;flex-direction:column;align-items:center;gap:var(--sp-3);animation:${isReducedMotion() ? 'none' : 'legacy-zoom 480ms var(--ease-spring)'}">
        <div style="width:88px;height:88px;border-radius:var(--radius-pill);background:${badgeColor};color:var(--bg-deep);display:flex;align-items:center;justify-content:center;box-shadow:var(--shadow-3)">
          ${icon('crown', 42)}
        </div>
        <div class="text-accent-2" style="font-size:var(--text-sm);font-weight:700">${t(lang, 'profile.rankUpTitle')}</div>
        <h2 style="margin:0;font-size:var(--text-2xl)">${t(lang, `ranks.${rankId}`)}</h2>
        <button type="button" class="btn btn-primary tactile" id="overlay-dismiss-btn">${t(lang, 'common.done')}</button>
      </div>
    `;
    this.overlayEl.classList.add('is-open');
    this.overlayEl.setAttribute('aria-hidden', 'false');
    if (this.fxCanvas) {
      this.fxCanvas.burstAt(195, 320, ['#fbbf24', '#ff4d8d', '#00e5c3', '#7c5cff'], 42);
    }
    this.overlayEl.querySelector('#overlay-dismiss-btn')?.addEventListener('click', () => this.hideOverlay());
  }

  _renderAchievementOverlay({ lang, achId }) {
    playFanfare();
    hapticSuccess();
    const title = t(lang, `achievements.${achId}.name`);
    const desc = t(lang, `achievements.${achId}.desc`);
    this.overlayEl.innerHTML = `
      <div class="rays-bg"></div>
      <div style="position:relative;z-index:2;display:flex;flex-direction:column;align-items:center;gap:var(--sp-3);animation:${isReducedMotion() ? 'none' : 'legacy-zoom 420ms var(--ease-spring)'}">
        <div style="width:80px;height:80px;border-radius:var(--radius-lg);background:linear-gradient(135deg,var(--accent),var(--accent-3));color:var(--accent-contrast);display:flex;align-items:center;justify-content:center;box-shadow:var(--shadow-3)">
          ${icon('trophy', 38)}
        </div>
        <div class="text-warn" style="font-size:var(--text-sm);font-weight:700">${t(lang, 'profile.achievementUnlocked')}</div>
        <h2 style="margin:0;font-size:var(--text-xl)">${title}</h2>
        <p class="text-muted" style="margin:0;max-width:280px;font-size:var(--text-sm)">${desc}</p>
        <button type="button" class="btn btn-primary tactile" id="overlay-dismiss-btn">${t(lang, 'common.done')}</button>
      </div>
    `;
    this.overlayEl.classList.add('is-open');
    this.overlayEl.setAttribute('aria-hidden', 'false');
    if (this.fxCanvas) {
      this.fxCanvas.burstAt(195, 340, ['#fbbf24', '#00e5c3', '#ff4d8d'], 32);
    }
    this.overlayEl.querySelector('#overlay-dismiss-btn')?.addEventListener('click', () => this.hideOverlay());
  }

  _renderLegacyReveal({ lang, item }) {
    playFanfare();
    hapticHeavy();
    this.overlayEl.innerHTML = `
      <div class="rays-bg"></div>
      <div style="position:relative;z-index:2;display:flex;flex-direction:column;align-items:center;gap:var(--sp-4);animation:${isReducedMotion() ? 'none' : 'legacy-zoom 1800ms var(--ease-out)'}">
        <div style="width:128px;height:128px;border-radius:var(--radius-lg);background:radial-gradient(circle, rgba(251,191,36,0.34), rgba(18,22,38,0.92));border:2px solid var(--rarity-legendary);display:flex;align-items:center;justify-content:center;box-shadow:0 0 48px rgba(251,191,36,0.45);overflow:hidden">
          ${itemArtworkSvg(item, 122)}
        </div>
        <div style="color:var(--rarity-legendary);font-size:var(--text-sm);font-weight:700">${t(lang, 'bazaar.revealTitle')}</div>
        <h2 style="margin:0;font-size:var(--text-2xl)">${t(lang, `items.${item.id}.name`)}</h2>
        <p class="text-muted" style="margin:0;max-width:280px;font-size:var(--text-sm)">${t(lang, 'bazaar.revealSub')}</p>
        <button type="button" class="btn btn-primary tactile" id="overlay-dismiss-btn">${t(lang, 'common.done')}</button>
      </div>
    `;
    this.overlayEl.classList.add('is-open');
    this.overlayEl.setAttribute('aria-hidden', 'false');
    if (this.fxCanvas) {
      this.fxCanvas.burstAt(195, 310, ['#fbbf24', '#fde68a', '#ffffff'], 48);
      setTimeout(() => {
        if (this.showing) this.fxCanvas.burstAt(195, 290, ['#fbbf24', '#ff8a4c', '#00e5c3'], 30);
      }, 650);
    }
    this.overlayEl.querySelector('#overlay-dismiss-btn')?.addEventListener('click', () => this.hideOverlay());
  }

  showNewsToast({ headline, isBoom, isCrash, onTap }) {
    if (this.toastTimer) clearTimeout(this.toastTimer);

    const badgeColor = isCrash ? 'var(--negative)' : isBoom ? 'var(--positive)' : 'var(--accent-2)';
    this.toastEl.innerHTML = `
      <div style="width:36px;height:36px;border-radius:var(--radius-sm);background:${badgeColor};color:var(--bg-deep);display:flex;align-items:center;justify-content:center;flex-shrink:0">
        ${icon('news', 20)}
      </div>
      <div style="flex:1;min-width:0">
        <div style="font-size:var(--text-xs);font-weight:700;color:${badgeColor}">Weazel News · BAWSAQ</div>
        <div style="font-size:var(--text-sm);font-weight:600;line-height:1.3">${headline}</div>
      </div>
    `;
    this.toastEl.classList.add('is-visible');

    // Screen-edge color pulse + subtle crash shake
    if (isCrash || isBoom) {
      this.edgePulseEl.classList.remove('is-boom', 'is-crash');
      this.edgePulseEl.classList.add(isCrash ? 'is-crash' : 'is-boom');
      setTimeout(() => this.edgePulseEl.classList.remove('is-boom', 'is-crash'), 650);
    }

    if (isCrash && !isReducedMotion()) {
      playCrashAlert();
      hapticHeavy();
      this.phoneFrameEl.classList.remove('anim-crash-shake');
      void this.phoneFrameEl.offsetWidth;
      this.phoneFrameEl.classList.add('anim-crash-shake');
    }

    this.toastEl.onclick = () => {
      this.toastEl.classList.remove('is-visible');
      if (onTap) onTap();
    };

    this.toastTimer = setTimeout(() => {
      this.toastEl.classList.remove('is-visible');
    }, 4500);
  }
}
