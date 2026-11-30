// Motion System: Spring physics, shared-element app launch, swipe-up close,
// FLIP list transitions, count-up numbers, canvas particle bursts, coin-fly, and perf detector.
// Animates ONLY transform and opacity (compositor-only).

export const MOTION = {
  DUR_INSTANT: 100,
  DUR_FAST: 200,
  DUR_BASE: 350,
  DUR_SLOW: 600,
  EASE_OUT: 'cubic-bezier(0.16, 1, 0.3, 1)',
  EASE_SPRING: 'cubic-bezier(0.34, 1.4, 0.64, 1)',
  EASE_IN_OUT: 'cubic-bezier(0.45, 0, 0.55, 1)',
};

export function isReducedMotion() {
  if (typeof window === 'undefined') return false;
  if (document.documentElement.dataset.effects === 'reduced') return true;
  return window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * Semi-implicit Euler spring solver driving smooth 60fps animations.
 */
export function animateSpring({
  from = 0,
  to = 1,
  velocity = 0,
  stiffness = 320,
  damping = 26,
  mass = 1,
  onUpdate,
  onComplete,
}) {
  if (isReducedMotion()) {
    onUpdate(to);
    if (onComplete) onComplete();
    return () => {};
  }

  let x = from;
  let v = velocity;
  let lastT = performance.now();
  let rafId = null;
  let cancelled = false;

  function step(now) {
    if (cancelled) return;
    const dt = Math.min(0.032, Math.max(0.001, (now - lastT) / 1000));
    lastT = now;

    const force = -stiffness * (x - to);
    const accel = force / mass - (damping / mass) * v;
    v += accel * dt;
    x += v * dt;

    onUpdate(x);

    if (Math.abs(x - to) < 0.002 && Math.abs(v) < 0.02) {
      onUpdate(to);
      if (onComplete) onComplete();
      return;
    }
    rafId = requestAnimationFrame(step);
  }

  rafId = requestAnimationFrame(step);
  return () => {
    cancelled = true;
    if (rafId !== null) cancelAnimationFrame(rafId);
  };
}

/**
 * Shared-element-style morph from tapped app icon into full-screen app window.
 */
export function launchAppTransition(appWindow, iconEl, homeScreen) {
  appWindow.classList.remove('is-hidden');
  if (homeScreen) homeScreen.classList.add('is-backgrounded');

  if (isReducedMotion() || !iconEl) {
    appWindow.style.opacity = '1';
    appWindow.style.transform = 'translate3d(0, 0, 0) scale(1)';
    return;
  }

  const winRect = appWindow.getBoundingClientRect();
  const iconRect = iconEl.getBoundingClientRect();
  const dx = iconRect.left + iconRect.width / 2 - (winRect.left + winRect.width / 2);
  const dy = iconRect.top + iconRect.height / 2 - (winRect.top + winRect.height / 2);
  const sx = Math.max(0.15, iconRect.width / Math.max(1, winRect.width));
  const sy = Math.max(0.15, iconRect.height / Math.max(1, winRect.height));

  appWindow.style.willChange = 'transform, opacity';
  const anim = appWindow.animate(
    [
      { opacity: 0.25, transform: `translate3d(${dx}px, ${dy}px, 0) scale(${sx}, ${sy})` },
      { opacity: 1, transform: 'translate3d(0, 0, 0) scale(1, 1)' },
    ],
    { duration: MOTION.DUR_BASE, easing: MOTION.EASE_OUT, fill: 'forwards' }
  );
  anim.onfinish = () => {
    anim.cancel();
    appWindow.style.opacity = '1';
    appWindow.style.transform = 'translate3d(0, 0, 0) scale(1)';
    appWindow.style.willChange = 'auto';
  };
}

export function closeAppTransition(appWindow, iconEl, homeScreen, onDone) {
  if (homeScreen) homeScreen.classList.remove('is-backgrounded');

  if (isReducedMotion()) {
    appWindow.classList.add('is-hidden');
    appWindow.style.transform = '';
    appWindow.style.opacity = '';
    if (onDone) onDone();
    return;
  }

  const winRect = appWindow.getBoundingClientRect();
  let targetTransform = 'translate3d(0, 48px, 0) scale(0.84)';
  if (iconEl) {
    const iconRect = iconEl.getBoundingClientRect();
    const dx = iconRect.left + iconRect.width / 2 - (winRect.left + winRect.width / 2);
    const dy = iconRect.top + iconRect.height / 2 - (winRect.top + winRect.height / 2);
    targetTransform = `translate3d(${dx}px, ${dy}px, 0) scale(0.18)`;
  }

  appWindow.style.willChange = 'transform, opacity';
  const anim = appWindow.animate(
    [
      { opacity: 1, transform: appWindow.style.transform || 'translate3d(0, 0, 0) scale(1)' },
      { opacity: 0, transform: targetTransform },
    ],
    { duration: MOTION.DUR_FAST + 60, easing: MOTION.EASE_OUT, fill: 'forwards' }
  );
  anim.onfinish = () => {
    anim.cancel();
    appWindow.classList.add('is-hidden');
    appWindow.style.transform = '';
    appWindow.style.opacity = '';
    appWindow.style.willChange = 'auto';
    if (onDone) onDone();
  };
}

/**
 * Smooth directional tab switch transition inside the active app window (compositor-only).
 */
export function switchAppTabTransition(appBody, direction = 1) {
  if (!appBody || isReducedMotion() || typeof appBody.animate !== 'function') return;
  const shift = direction >= 0 ? 16 : -16;
  appBody.style.willChange = 'transform, opacity';
  const anim = appBody.animate(
    [
      { opacity: 0.35, transform: `translate3d(${shift}px, 0, 0)` },
      { opacity: 1, transform: 'translate3d(0, 0, 0)' },
    ],
    { duration: MOTION.DUR_FAST, easing: MOTION.EASE_OUT, fill: 'both' }
  );
  anim.onfinish = () => {
    anim.cancel();
    appBody.style.willChange = 'auto';
  };
}

/**
 * Swipe-up-from-bottom gesture to close the active app with rubber-band & velocity release.
 */
export function attachSwipeUpClose(handleEl, appWindow, onClose) {
  let startY = 0;
  let lastY = 0;
  let lastT = 0;
  let velocity = 0;
  let active = false;

  handleEl.addEventListener('pointerdown', (e) => {
    if (appWindow.classList.contains('is-hidden')) return;
    active = true;
    startY = e.clientY;
    lastY = startY;
    lastT = performance.now();
    velocity = 0;
    handleEl.setPointerCapture(e.pointerId);
    appWindow.style.willChange = 'transform, opacity';
  });

  handleEl.addEventListener('pointermove', (e) => {
    if (!active) return;
    const now = performance.now();
    const dy = e.clientY - startY;
    const dt = Math.max(1, now - lastT);
    velocity = (e.clientY - lastY) / dt;
    lastY = e.clientY;
    lastT = now;

    if (dy < 0) {
      const pull = Math.min(220, Math.abs(dy));
      const scale = Math.max(0.84, 1 - pull * 0.00075);
      const lift = -pull * 0.65;
      const opacity = Math.max(0.35, 1 - pull * 0.0022);
      appWindow.style.transform = `translate3d(0, ${lift}px, 0) scale(${scale})`;
      appWindow.style.opacity = String(opacity);
    }
  });

  const endGesture = (e) => {
    if (!active) return;
    active = false;
    const dy = e.clientY - startY;
    if (dy < -72 || velocity < -0.45) {
      onClose();
    } else {
      animateSpring({
        from: 0,
        to: 1,
        stiffness: 380,
        damping: 28,
        onUpdate: (p) => {
          if (p >= 0.99) {
            appWindow.style.transform = 'translate3d(0, 0, 0) scale(1)';
            appWindow.style.opacity = '1';
          }
        },
        onComplete: () => {
          appWindow.style.transform = 'translate3d(0, 0, 0) scale(1)';
          appWindow.style.opacity = '1';
          appWindow.style.willChange = 'auto';
        },
      });
    }
  };

  handleEl.addEventListener('pointerup', endGesture);
  handleEl.addEventListener('pointercancel', endGesture);
}

/**
 * Interpolates numeric values smoothly (odometer/count-up effect).
 */
export function animateNumber(el, fromVal, toVal, formatter, duration = MOTION.DUR_BASE) {
  if (!el) return;
  if (isReducedMotion() || fromVal === toVal) {
    el.textContent = formatter(toVal);
    return;
  }
  const start = performance.now();
  function tick(now) {
    const t = Math.min(1, (now - start) / duration);
    const eased = 1 - Math.pow(1 - t, 3);
    const val = Math.round(fromVal + (toVal - fromVal) * eased);
    el.textContent = formatter(val);
    if (t < 1) requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);
}

/**
 * Flashes green/red overlay on price cell and fades out over 600ms.
 */
export function flashCell(containerEl, isUp) {
  if (!containerEl || isReducedMotion()) return;
  let overlay = containerEl.querySelector('.cell-flash-overlay');
  if (!overlay) {
    overlay = document.createElement('div');
    overlay.className = 'cell-flash-overlay';
    containerEl.appendChild(overlay);
  }
  overlay.classList.remove('is-up', 'is-down');
  void overlay.offsetWidth; // restart CSS animation cleanly
  overlay.classList.add(isUp ? 'is-up' : 'is-down');
}

/**
 * FLIP list animation helpers.
 */
export function captureFlipRects(container, selector) {
  const map = new Map();
  if (!container || isReducedMotion()) return map;
  container.querySelectorAll(selector).forEach((el) => {
    const key = el.dataset.flipKey;
    if (key) map.set(key, el.getBoundingClientRect());
  });
  return map;
}

export function playFlipRects(container, selector, prevRects) {
  if (!container || !prevRects || prevRects.size === 0 || isReducedMotion()) return;
  container.querySelectorAll(selector).forEach((el) => {
    const key = el.dataset.flipKey;
    const prev = key ? prevRects.get(key) : null;
    if (!prev) return;
    const next = el.getBoundingClientRect();
    const dx = prev.left - next.left;
    const dy = prev.top - next.top;
    if (Math.abs(dx) < 1 && Math.abs(dy) < 1) return;
    el.animate(
      [
        { transform: `translate3d(${dx}px, ${dy}px, 0)` },
        { transform: 'translate3d(0, 0, 0)' },
      ],
      { duration: MOTION.DUR_BASE, easing: MOTION.EASE_OUT }
    );
  });
}

/**
 * Canvas particle & curved coin-fly engine.
 */
export class FxCanvas {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.particles = [];
    this.coins = [];
    this.rafId = null;
    this.resize();
  }

  resize() {
    if (!this.canvas) return;
    const rect = this.canvas.getBoundingClientRect();
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    this.w = rect.width || 390;
    this.h = rect.height || 844;
    this.canvas.width = Math.round(this.w * dpr);
    this.canvas.height = Math.round(this.h * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  burstAtElement(el, colors = ['#ff4d8d', '#00e5c3', '#fbbf24', '#ff8a4c'], count = 26) {
    if (isReducedMotion() || !el) return;
    this.resize();
    const hostRect = this.canvas.getBoundingClientRect();
    const r = el.getBoundingClientRect();
    const x = r.left - hostRect.left + r.width / 2;
    const y = r.top - hostRect.top + r.height / 2;
    this.burstAt(x, y, colors, count);
  }

  burstAt(x, y, colors = ['#ff4d8d', '#00e5c3', '#fbbf24'], count = 28) {
    if (isReducedMotion()) return;
    this.resize();
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.4;
      const speed = 2.2 + Math.random() * 5.2;
      this.particles.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 1.8,
        size: 3 + Math.random() * 4,
        color: colors[i % colors.length],
        life: 1,
        decay: 0.018 + Math.random() * 0.014,
      });
    }
    this.ensureLoop();
  }

  flyCoins(fromEl, toEl, count = 8) {
    if (isReducedMotion() || !fromEl) return;
    this.resize();
    const hostRect = this.canvas.getBoundingClientRect();
    const fr = fromEl.getBoundingClientRect();
    const tr = toEl
      ? toEl.getBoundingClientRect()
      : { left: hostRect.left + hostRect.width / 2, top: hostRect.top + 56, width: 20, height: 20 };

    const sx = fr.left - hostRect.left + fr.width / 2;
    const sy = fr.top - hostRect.top + fr.height / 2;
    const tx = tr.left - hostRect.left + tr.width / 2;
    const ty = tr.top - hostRect.top + tr.height / 2;

    for (let i = 0; i < count; i++) {
      this.coins.push({
        t: -i * 0.08,
        sx: sx + (Math.random() - 0.5) * 20,
        sy: sy + (Math.random() - 0.5) * 14,
        cx: (sx + tx) / 2 + (Math.random() - 0.5) * 90,
        cy: Math.min(sy, ty) - 70 - Math.random() * 40,
        tx,
        ty,
      });
    }
    this.ensureLoop();
  }

  ensureLoop() {
    if (this.rafId !== null) return;
    const tick = () => {
      const ctx = this.ctx;
      ctx.clearRect(0, 0, this.w, this.h);

      for (let i = this.particles.length - 1; i >= 0; i--) {
        const p = this.particles[i];
        p.x += p.vx;
        p.y += p.vy;
        p.vy += 0.16;
        p.life -= p.decay;
        if (p.life <= 0) {
          this.particles.splice(i, 1);
          continue;
        }
        ctx.globalAlpha = Math.max(0, p.life);
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
      }

      for (let i = this.coins.length - 1; i >= 0; i--) {
        const c = this.coins[i];
        c.t += 0.045;
        if (c.t < 0) continue;
        if (c.t >= 1) {
          this.coins.splice(i, 1);
          continue;
        }
        const u = 1 - c.t;
        const x = u * u * c.sx + 2 * u * c.t * c.cx + c.t * c.t * c.tx;
        const y = u * u * c.sy + 2 * u * c.t * c.cy + c.t * c.t * c.ty;
        ctx.globalAlpha = 1 - c.t * 0.3;
        ctx.fillStyle = '#fbbf24';
        ctx.beginPath();
        ctx.arc(x, y, 7, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#ff8a4c';
        ctx.lineWidth = 2;
        ctx.stroke();
      }

      ctx.globalAlpha = 1;
      if (this.particles.length > 0 || this.coins.length > 0) {
        this.rafId = requestAnimationFrame(tick);
      } else {
        this.rafId = null;
      }
    };
    this.rafId = requestAnimationFrame(tick);
  }
}

export function spawnFloatingProfit(phoneFrameEl, anchorEl, text) {
  if (!phoneFrameEl || isReducedMotion()) return;
  const hostRect = phoneFrameEl.getBoundingClientRect();
  const r = anchorEl ? anchorEl.getBoundingClientRect() : hostRect;
  const el = document.createElement('div');
  el.className = 'float-profit num';
  el.textContent = text;
  el.style.left = `${Math.max(24, Math.min(hostRect.width - 120, r.left - hostRect.left + r.width / 2 - 40))}px`;
  el.style.top = `${Math.max(80, r.top - hostRect.top)}px`;
  phoneFrameEl.appendChild(el);
  setTimeout(() => el.remove(), 1150);
}

/**
 * Monitors frame time; if average > 24ms over 1 second, triggers callback once.
 */
export function startPerformanceMonitor(onLowPerf) {
  if (typeof window === 'undefined' || isReducedMotion()) return () => {};
  let slowStart = null;
  let lastFrame = performance.now();
  let triggered = false;
  let rafId = null;

  function check(now) {
    if (triggered) return;
    const dt = now - lastFrame;
    lastFrame = now;
    if (dt > 24 && dt < 200) {
      if (slowStart === null) slowStart = now;
      else if (now - slowStart >= 1000) {
        triggered = true;
        onLowPerf();
        return;
      }
    } else {
      slowStart = null;
    }
    rafId = requestAnimationFrame(check);
  }
  rafId = requestAnimationFrame(check);
  return () => {
    if (rafId !== null) cancelAnimationFrame(rafId);
  };
}

/**
 * Interactive 3D perspective + holographic sheen for premium cards.
 * Disabled cleanly under reduced motion.
 */
export function attachHoloTilt(el, maxDeg = 7) {
  if (!el || isReducedMotion()) return () => {};
  el.classList.add('holo-card');

  let sheen = el.querySelector(':scope > .holo-sheen');
  if (!sheen) {
    sheen = document.createElement('div');
    sheen.className = 'holo-sheen';
    sheen.setAttribute('aria-hidden', 'true');
    el.appendChild(sheen);
  }

  let rafId = null;
  let targetX = 0;
  let targetY = 0;
  let pointerX = 50;
  let pointerY = 50;
  let active = false;

  const commit = () => {
    rafId = null;
    if (isReducedMotion()) return;
    if (!active) {
      el.style.transform = '';
      el.style.setProperty('--holo-opacity', '0');
      return;
    }
    const rx = (-targetY * maxDeg).toFixed(2);
    const ry = (targetX * maxDeg).toFixed(2);
    el.style.transform = `perspective(720px) rotateX(${rx}deg) rotateY(${ry}deg) scale3d(1.012, 1.012, 1)`;
    el.style.setProperty('--holo-x', `${pointerX.toFixed(1)}%`);
    el.style.setProperty('--holo-y', `${pointerY.toFixed(1)}%`);
    el.style.setProperty('--holo-opacity', '1');
  };

  const schedule = () => {
    if (rafId === null) rafId = requestAnimationFrame(commit);
  };

  const onMove = (e) => {
    if (isReducedMotion()) return;
    const rect = el.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    if (el.classList.contains('anim-stagger')) {
      el.style.animation = 'none';
      el.style.opacity = '1';
    }
    const px = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const py = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
    targetX = (px - 0.5) * 2;
    targetY = (py - 0.5) * 2;
    pointerX = px * 100;
    pointerY = py * 100;
    active = true;
    schedule();
  };

  const onLeave = () => {
    active = false;
    schedule();
  };

  el.addEventListener('pointerenter', onMove);
  el.addEventListener('pointermove', onMove);
  el.addEventListener('pointerdown', onMove);
  el.addEventListener('pointerleave', onLeave);
  el.addEventListener('pointercancel', onLeave);
  el.addEventListener('pointerup', onLeave);

  return () => {
    if (rafId !== null) cancelAnimationFrame(rafId);
    el.removeEventListener('pointerenter', onMove);
    el.removeEventListener('pointermove', onMove);
    el.removeEventListener('pointerdown', onMove);
    el.removeEventListener('pointerleave', onLeave);
    el.removeEventListener('pointercancel', onLeave);
    el.removeEventListener('pointerup', onLeave);
  };
}

