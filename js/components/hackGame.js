// Interactive 10-second Signal Breach / Vault Lock Mini-Game for Heists

import { t } from '../data/i18n.js';
import { icon } from '../icons.js';
import { playHackSuccess, playTap } from '../audio.js';
import { hapticLight, hapticSuccess } from '../haptics.js';

export class HackModal {
  constructor({ phoneFrameEl, fxCanvas }) {
    this.phoneFrameEl = phoneFrameEl;
    this.fx = fxCanvas;
    this.rootEl = null;
    this.rafId = null;
    this.finishTimer = null;
    this.keyHandler = null;
    this.closed = true;
    this.onComplete = null;
  }

  open({ heistName = 'Vault', lang = 'hr', onComplete }) {
    this.close();
    this.closed = false;
    this.onComplete = onComplete;

    const totalSec = 10.0;
    let timeLeft = totalSec;
    let activeIdx = 0;
    let finished = false;

    // Three security tumblers with distinct target bands and oscillation speeds
    const channels = [
      { target: 0.48, tolerance: 0.17, speed: 1.55, phase: 0.2, pos: 0.5, state: 'pending' },
      { target: 0.36, tolerance: 0.15, speed: 2.05, phase: 1.7, pos: 0.5, state: 'pending' },
      { target: 0.62, tolerance: 0.14, speed: 2.45, phase: 3.1, pos: 0.5, state: 'pending' },
    ];

    this.rootEl = document.createElement('div');
    this.rootEl.className = 'hack-modal';
    this.rootEl.setAttribute('role', 'dialog');
    this.rootEl.setAttribute('aria-modal', 'true');
    this.rootEl.innerHTML = `
      <div class="glass-card-raised hack-card">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:var(--sp-2)">
          <div style="min-width:0">
            <div style="font-size:10px;font-weight:700;letter-spacing:0.12em;color:var(--accent-2)">${t(lang, 'assets.hack.eyebrow')}</div>
            <h2 style="margin:2px 0 0;font-size:var(--text-lg);white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${heistName}</h2>
          </div>
          <div style="display:flex;align-items:center;gap:var(--sp-2)">
            <span class="chip num text-warn" id="hack-timer-pill" style="font-size:12px;font-weight:700">${totalSec.toFixed(1)}s</span>
            <button type="button" class="btn btn-ghost tactile" id="hack-close-btn" style="min-width:40px;min-height:40px;padding:0" aria-label="${t(lang, 'common.close')}">
              ${icon('close', 16)}
            </button>
          </div>
        </div>

        <p class="text-muted" style="margin:0;font-size:var(--text-xs)">${t(lang, 'assets.hack.sub')}</p>

        <div class="hack-channels" id="hack-channels">
          ${channels
            .map(
              (ch, i) => `
              <div class="hack-col ${i === 0 ? 'is-active' : ''}" data-hack-col="${i}">
                <div class="hack-col-label num">CH-0${i + 1}</div>
                <div class="hack-track">
                  <div class="hack-target-band" style="transform:translateY(${((1 - ch.target - ch.tolerance) * 140).toFixed(1)}px) scaleY(${((ch.tolerance * 2) * 1.4).toFixed(2)})"></div>
                  <div class="hack-cursor" id="hack-cursor-${i}"></div>
                </div>
                <div class="hack-col-status num" id="hack-status-${i}">--</div>
              </div>
            `
            )
            .join('')}
        </div>

        <div class="hack-footer">
          <div style="display:flex;justify-content:space-between;align-items:center;font-size:var(--text-xs)">
            <span class="text-muted">${t(lang, 'assets.hack.bonusLabel')}</span>
            <span class="num text-pos" id="hack-bonus-val" style="font-weight:700">+0%</span>
          </div>
          <button type="button" class="btn btn-primary tactile" id="hack-lock-btn" style="width:100%;min-height:50px;font-size:var(--text-sm);font-weight:700">
            ${icon('lock', 16)}
            <span>${t(lang, 'assets.hack.lockBtn')}</span>
          </button>
        </div>
      </div>
    `;

    this.phoneFrameEl.appendChild(this.rootEl);

    const timerPill = document.getElementById('hack-timer-pill');
    const bonusEl = document.getElementById('hack-bonus-val');
    const lockBtn = document.getElementById('hack-lock-btn');

    const countHits = () => channels.filter((c) => c.state === 'hit').length;

    const finishGame = () => {
      if (finished || this.closed) return;
      finished = true;
      if (lockBtn) lockBtn.disabled = true;
      const hits = countHits();
      const hackBonusPct = hits * 6;
      if (bonusEl) {
        bonusEl.textContent = `+${hackBonusPct}% (${hits}/3)`;
      }
      if (hits > 0 && this.fx && this.rootEl) {
        this.fx.burstAtElement(this.rootEl, ['#00e5c3', '#2ee59d', '#fbbf24'], 24);
      }
      this.finishTimer = setTimeout(() => {
        const cb = this.onComplete;
        this.close();
        if (cb) cb({ cancelled: false, hits, hackBonusPct });
      }, 480);
    };

    const lockCurrentPin = () => {
      if (finished || this.closed || activeIdx >= channels.length) return;
      const ch = channels[activeIdx];
      const hit = Math.abs(ch.pos - ch.target) <= ch.tolerance;
      ch.state = hit ? 'hit' : 'miss';

      const colEl = this.rootEl?.querySelector(`[data-hack-col="${activeIdx}"]`);
      const stEl = document.getElementById(`hack-status-${activeIdx}`);
      if (colEl) {
        colEl.classList.remove('is-active');
        colEl.classList.add(hit ? 'is-hit' : 'is-miss');
      }
      if (stEl) {
        stEl.textContent = hit ? '+6%' : 'MISS';
      }

      if (hit) {
        playHackSuccess();
        hapticSuccess();
      } else {
        playTap();
        hapticLight();
      }

      const hits = countHits();
      if (bonusEl) bonusEl.textContent = `+${hits * 6}%`;

      activeIdx++;
      if (activeIdx < channels.length) {
        this.rootEl?.querySelector(`[data-hack-col="${activeIdx}"]`)?.classList.add('is-active');
      } else {
        finishGame();
      }
    };

    const cancelHack = () => {
      if (this.closed) return;
      const cb = this.onComplete;
      playTap();
      this.close();
      if (cb) cb({ cancelled: true, hits: 0, hackBonusPct: 0 });
    };

    lockBtn?.addEventListener('click', lockCurrentPin);
    document.getElementById('hack-close-btn')?.addEventListener('click', cancelHack);

    this.keyHandler = (e) => {
      if (this.closed) return;
      if (e.key === ' ' || e.key === 'Enter') {
        e.preventDefault();
        lockCurrentPin();
      } else if (e.key === 'Escape') {
        e.preventDefault();
        cancelHack();
      }
    };
    window.addEventListener('keydown', this.keyHandler);

    let lastTs = performance.now();
    const tick = (now) => {
      if (this.closed || finished) return;
      const dt = Math.min(0.05, Math.max(0.005, (now - lastTs) / 1000));
      lastTs = now;
      timeLeft = Math.max(0, timeLeft - dt);

      if (timerPill) timerPill.textContent = `${timeLeft.toFixed(1)}s`;

      const elapsed = totalSec - timeLeft;
      for (let i = 0; i < channels.length; i++) {
        const ch = channels[i];
        if (ch.state === 'pending') {
          ch.pos = 0.5 + 0.44 * Math.sin(elapsed * ch.speed * Math.PI + ch.phase);
        }
        const curEl = document.getElementById(`hack-cursor-${i}`);
        if (curEl) {
          const py = (1 - ch.pos) * 140;
          curEl.style.transform = `translateY(${py.toFixed(1)}px)`;
        }
      }

      if (timeLeft <= 0) {
        finishGame();
        return;
      }
      this.rafId = requestAnimationFrame(tick);
    };

    this.rafId = requestAnimationFrame(tick);
  }

  close() {
    this.closed = true;
    this.onComplete = null;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    if (this.finishTimer !== null) {
      clearTimeout(this.finishTimer);
      this.finishTimer = null;
    }
    if (this.keyHandler) {
      window.removeEventListener('keydown', this.keyHandler);
      this.keyHandler = null;
    }
    if (this.rootEl) {
      this.rootEl.remove();
      this.rootEl = null;
    }
  }
}
