// Spring-physics Bottom Sheet with drag-to-dismiss and Long-Press-to-Confirm ring button

import { animateSpring, isReducedMotion } from '../motion.js';
import { t } from '../data/i18n.js';

export class SheetController {
  constructor(backdropEl, panelEl) {
    this.backdropEl = backdropEl;
    this.panelEl = panelEl;
    this.onCloseCb = null;
    this.isOpen = false;
    this._bindGestures();
  }

  _bindGestures() {
    this.backdropEl.addEventListener('click', (e) => {
      if (e.target === this.backdropEl) this.close();
    });

    let startY = 0;
    let dy = 0;
    let lastY = 0;
    let lastT = 0;
    let vel = 0;
    let dragging = false;

    this.panelEl.addEventListener('pointerdown', (e) => {
      const handle = e.target.closest('.sheet-handle-wrap');
      if (!handle) return;
      dragging = true;
      startY = e.clientY;
      lastY = startY;
      lastT = performance.now();
      dy = 0;
      vel = 0;
      handle.setPointerCapture(e.pointerId);
    });

    this.panelEl.addEventListener('pointermove', (e) => {
      if (!dragging) return;
      const now = performance.now();
      dy = Math.max(0, e.clientY - startY);
      const dt = Math.max(1, now - lastT);
      vel = (e.clientY - lastY) / dt;
      lastY = e.clientY;
      lastT = now;
      this.panelEl.style.transform = `translate3d(0, ${dy}px, 0)`;
    });

    const endDrag = () => {
      if (!dragging) return;
      dragging = false;
      if (dy > 90 || vel > 0.55) {
        this.close();
      } else {
        animateSpring({
          from: dy,
          to: 0,
          stiffness: 360,
          damping: 28,
          onUpdate: (val) => {
            this.panelEl.style.transform = `translate3d(0, ${Math.max(0, val)}px, 0)`;
          },
        });
      }
    };

    this.panelEl.addEventListener('pointerup', endDrag);
    this.panelEl.addEventListener('pointercancel', endDrag);
  }

  open(htmlContent, { onMount, onClose } = {}) {
    this.onCloseCb = onClose || null;
    this.panelEl.innerHTML = `
      <div class="sheet-handle-wrap" aria-hidden="true"><div class="sheet-handle"></div></div>
      <div class="sheet-body">${htmlContent}</div>
    `;
    this.isOpen = true;
    this.backdropEl.classList.add('is-open');
    this.backdropEl.setAttribute('aria-hidden', 'false');

    if (isReducedMotion()) {
      this.panelEl.style.transform = 'translate3d(0, 0, 0)';
    } else {
      animateSpring({
        from: 340,
        to: 0,
        stiffness: 340,
        damping: 28,
        onUpdate: (y) => {
          this.panelEl.style.transform = `translate3d(0, ${Math.max(0, y)}px, 0)`;
        },
      });
    }

    if (onMount) onMount(this.panelEl.querySelector('.sheet-body'));
  }

  close() {
    if (!this.isOpen) return;
    this.isOpen = false;
    this.backdropEl.classList.remove('is-open');
    this.backdropEl.setAttribute('aria-hidden', 'true');
    this.panelEl.style.transform = 'translate3d(0, 100%, 0)';
    if (this.onCloseCb) {
      const cb = this.onCloseCb;
      this.onCloseCb = null;
      cb();
    }
  }
}

/**
 * Attaches a long-press-to-confirm circular progress ring option (or instant tap fallback for accessibility).
 */
export function wireHoldButton(btn, { durationMs = 650, onConfirm }) {
  if (!btn) return;
  const ring = btn.querySelector('.hold-ring-fill');
  const circ = 2 * Math.PI * 8;
  if (ring) {
    ring.style.strokeDasharray = String(circ);
    ring.style.strokeDashoffset = String(circ);
  }

  let rafId = null;
  let startT = 0;
  let completed = false;
  let holding = false;

  const resetRing = () => {
    holding = false;
    if (rafId) cancelAnimationFrame(rafId);
    rafId = null;
    if (ring) ring.style.strokeDashoffset = String(circ);
  };

  const step = (now) => {
    if (!holding) return;
    const p = Math.min(1, (now - startT) / durationMs);
    if (ring) ring.style.strokeDashoffset = String(circ * (1 - p));
    if (p >= 1) {
      completed = true;
      resetRing();
      onConfirm(btn);
      return;
    }
    rafId = requestAnimationFrame(step);
  };

  btn.addEventListener('pointerdown', () => {
    if (btn.disabled) return;
    completed = false;
    holding = true;
    startT = performance.now();
    rafId = requestAnimationFrame(step);
  });

  btn.addEventListener('pointerup', () => {
    if (!holding) return;
    const elapsed = performance.now() - startT;
    resetRing();
    // Allow deliberate quick tap OR completed hold so keyboard/tap users are never stuck
    if (!completed && elapsed < 240) {
      onConfirm(btn);
    }
  });

  btn.addEventListener('pointercancel', resetRing);
  btn.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      if (!btn.disabled) onConfirm(btn);
    }
  });
}

export function renderHoldButton(id, label, cls = 'btn-primary', disabled = false) {
  return `
    <button type="button" id="${id}" class="btn ${cls} tactile hold-btn" ${disabled ? 'disabled' : ''}>
      <svg class="hold-ring-svg" viewBox="0 0 20 20" aria-hidden="true">
        <circle class="hold-ring-track" cx="10" cy="10" r="8"></circle>
        <circle class="hold-ring-fill" cx="10" cy="10" r="8"></circle>
      </svg>
      <span>${label}</span>
    </button>
  `;
}

export function renderNotEnoughCashHtml(lang, neededFormatted) {
  return `
    <div class="state-card">
      <div class="text-neg" style="font-weight:700">${t(lang, 'common.notEnoughCash')}</div>
      <p class="text-muted" style="margin:0">${t(lang, 'common.notEnoughCashSub', { amount: neededFormatted })}</p>
    </div>
  `;
}
