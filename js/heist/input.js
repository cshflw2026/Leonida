// Unified touch + desktop input controller for 3D Heist (virtual sticks, tap-to-aim, cover, reload, pause)

export class HeistInputController {
  constructor({
    stageEl,
    moveStickEl,
    moveKnobEl,
    aimStickEl,
    aimKnobEl,
    onAction,
    onTapAim,
    onPause,
  }) {
    this.stageEl = stageEl;
    this.moveStickEl = moveStickEl;
    this.moveKnobEl = moveKnobEl;
    this.aimStickEl = aimStickEl;
    this.aimKnobEl = aimKnobEl;
    this.onAction = onAction;
    this.onTapAim = onTapAim;
    this.onPause = onPause;

    this.moveX = 0;
    this.moveZ = 0;
    this.aimX = 0;
    this.aimZ = 0;
    this.firing = false;
    this.aimActive = false;
    this.aimPressed = false;
    this.lookDeltaX = 0;
    this.lookDeltaY = 0;

    this._movePointerId = null;
    this._aimPointerId = null;
    this._lookPointerId = null;
    this._lookLastX = 0;
    this._lookLastY = 0;
    this._lookMovedDist = 0;
    this._lookStartNx = 0;
    this._lookStartNy = 0;
    this._keys = new Set();
    this._listeners = [];
    this.disposed = false;

    this._bind();
  }

  _listen(target, ev, fn, opts) {
    if (!target) return;
    target.addEventListener(ev, fn, opts);
    this._listeners.push({ target, ev, fn, opts });
  }

  _bindStick(stickEl, knobEl, isAim) {
    if (!stickEl) return;
    const maxR = 32;
    const updateStick = (clientX, clientY) => {
      const rect = stickEl.getBoundingClientRect();
      const cx = rect.left + rect.width * 0.5;
      const cy = rect.top + rect.height * 0.5;
      let dx = clientX - cx;
      let dy = clientY - cy;
      const dist = Math.hypot(dx, dy);
      if (dist > maxR) {
        dx = (dx / dist) * maxR;
        dy = (dy / dist) * maxR;
      }
      if (knobEl) {
        knobEl.style.transform = `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0)`;
      }
      const nx = Math.abs(dx) < 4 ? 0 : dx / maxR;
      const ny = Math.abs(dy) < 4 ? 0 : dy / maxR;
      if (isAim) {
        this.aimX = nx;
        this.aimZ = ny;
        this.aimActive = Math.hypot(nx, ny) > 0.15;
        this.firing = Math.hypot(nx, ny) > 0.3;
      } else {
        this.moveX = nx;
        this.moveZ = ny;
      }
    };

    const resetStick = () => {
      if (knobEl) knobEl.style.transform = 'translate3d(0px, 0px, 0)';
      if (isAim) {
        this._aimPointerId = null;
        this.aimActive = false;
        this.aimPressed = false;
        this.firing = false;
        this.aimX = 0;
        this.aimZ = 0;
      } else {
        this._movePointerId = null;
        this.moveX = 0;
        this.moveZ = 0;
      }
    };

    this._listen(stickEl, 'pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      try { stickEl.setPointerCapture(e.pointerId); } catch {}
      if (isAim) {
        this._aimPointerId = e.pointerId;
        this.aimPressed = true;
      } else {
        this._movePointerId = e.pointerId;
      }
      updateStick(e.clientX, e.clientY);
    });

    this._listen(stickEl, 'pointermove', (e) => {
      const id = isAim ? this._aimPointerId : this._movePointerId;
      if (id !== e.pointerId) return;
      updateStick(e.clientX, e.clientY);
    });

    this._listen(stickEl, 'pointerup', (e) => {
      const id = isAim ? this._aimPointerId : this._movePointerId;
      if (id === e.pointerId) resetStick();
    });

    this._listen(stickEl, 'pointercancel', (e) => {
      const id = isAim ? this._aimPointerId : this._movePointerId;
      if (id === e.pointerId) resetStick();
    });
  }

  _bind() {
    this._bindStick(this.moveStickEl, this.moveKnobEl, false);
    this._bindStick(this.aimStickEl, this.aimKnobEl, true);

    // Drag-to-look + tap-to-aim/fire directly on the 3D stage
    this._listen(this.stageEl, 'pointerdown', (e) => {
      if (e.target.closest('.heist-controls') || e.target.closest('.heist-hud') || e.target.closest('.heist-overlay-panel')) return;
      if (!this.stageEl) return;
      try { this.stageEl.setPointerCapture(e.pointerId); } catch {}
      const r = this.stageEl.getBoundingClientRect();
      this._lookPointerId = e.pointerId;
      this._lookLastX = e.clientX;
      this._lookLastY = e.clientY;
      this._lookMovedDist = 0;
      this._lookStartNx = ((e.clientX - r.left) / Math.max(1, r.width)) * 2 - 1;
      this._lookStartNy = ((e.clientY - r.top) / Math.max(1, r.height)) * 2 - 1;
    });

    this._listen(window, 'pointermove', (e) => {
      if (this._lookPointerId !== e.pointerId) return;
      const dx = e.clientX - this._lookLastX;
      const dy = e.clientY - this._lookLastY;
      this._lookLastX = e.clientX;
      this._lookLastY = e.clientY;
      this._lookMovedDist += Math.hypot(dx, dy);
      this.lookDeltaX += dx;
      this.lookDeltaY += dy;
    });

    const endLook = (e) => {
      if (this._lookPointerId !== e.pointerId) return;
      const wasTap = this._lookMovedDist < 12;
      this._lookPointerId = null;
      if (wasTap && this.onTapAim) {
        this.onTapAim(this._lookStartNx, this._lookStartNy);
      }
    };
    this._listen(window, 'pointerup', endLook);
    this._listen(window, 'pointercancel', endLook);

    this._listen(window, 'keydown', (e) => {
      if (this.disposed) return;
      const k = e.key.toLowerCase();
      this._keys.add(k);
      if (k === 'escape') {
        if (this.onPause) this.onPause('escape');
      } else if (k === 'r') {
        if (this.onAction) this.onAction('reload');
      } else if (k === 'c' || k === ' ') {
        if (this.onAction) this.onAction('primary');
      } else if (k === 'g' || k === 'e') {
        if (this.onAction) this.onAction('special');
      } else if (k === 'q') {
        if (this.onAction) this.onAction('cover');
      } else if (k === '1' || k === '2' || k === '3' || k === '4') {
        if (this.onAction) this.onAction('weapon_' + k);
      }
    });

    this._listen(window, 'keyup', (e) => {
      this._keys.delete(e.key.toLowerCase());
    });

    this._listen(document, 'visibilitychange', () => {
      if (document.visibilityState === 'hidden' && this.onPause) {
        this.onPause('visibility');
      }
    });
  }

  getMoveVector() {
    let x = this.moveX;
    let z = this.moveZ;
    if (this._keys.has('a') || this._keys.has('arrowleft')) x -= 1;
    if (this._keys.has('d') || this._keys.has('arrowright')) x += 1;
    if (this._keys.has('w') || this._keys.has('arrowup')) z -= 1;
    if (this._keys.has('s') || this._keys.has('arrowdown')) z += 1;
    const len = Math.hypot(x, z);
    if (len > 1) {
      x /= len;
      z /= len;
    }
    return { x, z };
  }

  consumeLookDelta() {
    const dx = this.lookDeltaX;
    const dy = this.lookDeltaY;
    this.lookDeltaX = 0;
    this.lookDeltaY = 0;
    return { dx, dy };
  }

  isFiring() {
    return this.firing || this.aimPressed || this._keys.has('f') || this._keys.has('j');
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    for (const l of this._listeners) {
      l.target.removeEventListener(l.ev, l.fn, l.opts);
    }
    this._listeners.length = 0;
    this._keys.clear();
  }
}
