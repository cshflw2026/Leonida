// Custom DPR-aware Canvas Charts (zero chart libraries)
// Features: stroke draw-in, gradient fill fade, smooth dataset morphing on range change,
// touch-drag crosshair with spring-smoothed floating tooltip, and SMA-12 / RSI-14 overlays.

import { isReducedMotion } from './motion.js';
import { formatMoney } from './engine/money.js';

function resampleSeries(arr, count) {
  if (!arr || arr.length === 0) return new Array(count).fill(0);
  if (arr.length === 1) return new Array(count).fill(arr[0]);
  const out = new Array(count);
  for (let i = 0; i < count; i++) {
    const pos = (i / (count - 1)) * (arr.length - 1);
    const lo = Math.floor(pos);
    const hi = Math.min(arr.length - 1, lo + 1);
    const frac = pos - lo;
    out[i] = arr[lo] + (arr[hi] - arr[lo]) * frac;
  }
  return out;
}

function computeSMA(values, period = 12) {
  const out = new Array(values.length).fill(null);
  let sum = 0;
  for (let i = 0; i < values.length; i++) {
    sum += values[i];
    if (i >= period) sum -= values[i - period];
    if (i >= period - 1) out[i] = sum / period;
  }
  return out;
}

function computeRSI(values, period = 14) {
  if (values.length <= period) return null;
  let gains = 0;
  let losses = 0;
  for (let i = 1; i <= period; i++) {
    const diff = values[i] - values[i - 1];
    if (diff >= 0) gains += diff;
    else losses -= diff;
  }
  let avgGain = gains / period;
  let avgLoss = losses / period;
  for (let i = period + 1; i < values.length; i++) {
    const diff = values[i] - values[i - 1];
    avgGain = (avgGain * (period - 1) + Math.max(0, diff)) / period;
    avgLoss = (avgLoss * (period - 1) + Math.max(0, -diff)) / period;
  }
  if (avgLoss === 0) return 100;
  const rs = avgGain / avgLoss;
  return 100 - 100 / (1 + rs);
}

/**
 * Draws a crisp mini sparkline on a canvas element with soft area gradient and end dot.
 */
export function drawSparkline(canvas, values, color = '#00e5c3') {
  if (!canvas || !values || values.length < 2) return;
  const rect = canvas.getBoundingClientRect();
  const w = rect.width || Number(canvas.getAttribute('width')) || 112;
  const h = rect.height || Number(canvas.getAttribute('height')) || 44;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);

  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = Math.max(1, max - min);
  const pad = 4;

  const pts = values.map((v, i) => ({
    x: pad + (i / (values.length - 1)) * (w - pad * 2),
    y: h - pad - ((v - min) / span) * (h - pad * 2),
  }));

  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, `${color}48`);
  grad.addColorStop(1, `${color}00`);

  ctx.beginPath();
  pts.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
  ctx.lineTo(pts[pts.length - 1].x, h);
  ctx.lineTo(pts[0].x, h);
  ctx.closePath();
  ctx.fillStyle = grad;
  ctx.fill();

  ctx.beginPath();
  pts.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.8;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.stroke();

  const last = pts[pts.length - 1];
  ctx.fillStyle = `${color}44`;
  ctx.beginPath();
  ctx.arc(last.x, last.y, 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(last.x, last.y, 2, 0, Math.PI * 2);
  ctx.fill();
}

/**
 * Interactive chart controller supporting draw-in, morphing, SMA, AvgCost guide, momentum bars, and touch-drag crosshair.
 */
export class InteractiveChart {
  constructor(canvas, tooltipEl, { lang = 'hr', accentColor = '#00e5c3', showSma = false, avgCostCents = 0 } = {}) {
    this.canvas = canvas;
    this.tooltipEl = tooltipEl;
    this.ctx = canvas.getContext('2d');
    this.lang = lang;
    this.accentColor = accentColor;
    this.showSma = showSma;
    this.avgCostCents = avgCostCents || 0;
    this.series = [];
    this.rendered = [];
    this.labels = [];
    this.drawProgress = 1;
    this.morphRaf = null;
    this.crosshairX = null;
    this.smoothTooltipX = 0;
    this.smoothTooltipY = 0;
    this.dragging = false;

    this._bindEvents();
  }

  _bindEvents() {
    const updateTouch = (clientX) => {
      const rect = this.canvas.getBoundingClientRect();
      const x = Math.max(0, Math.min(rect.width, clientX - rect.left));
      this.crosshairX = x;
      this.draw();
    };

    this.canvas.addEventListener('pointerdown', (e) => {
      this.dragging = true;
      this.canvas.setPointerCapture(e.pointerId);
      updateTouch(e.clientX);
    });
    this.canvas.addEventListener('pointermove', (e) => {
      if (!this.dragging) return;
      updateTouch(e.clientX);
    });
    const endTouch = () => {
      this.dragging = false;
      this.crosshairX = null;
      if (this.tooltipEl) this.tooltipEl.style.opacity = '0';
      this.draw();
    };
    this.canvas.addEventListener('pointerup', endTouch);
    this.canvas.addEventListener('pointercancel', endTouch);
  }

  setData(rawValues, labels = [], { animateDraw = false, morph = false, color = null, showSma = null, lang = null, avgCostCents = null } = {}) {
    if (color) this.accentColor = color;
    if (showSma !== null) this.showSma = showSma;
    if (lang) this.lang = lang;
    if (avgCostCents !== null) this.avgCostCents = avgCostCents || 0;

    const clean = rawValues.length >= 2 ? rawValues : [rawValues[0] || 0, rawValues[0] || 0];
    this.labels = labels;
    const target = resampleSeries(clean, Math.min(96, Math.max(24, clean.length)));
    const prev = this.rendered.length === target.length ? [...this.rendered] : resampleSeries(this.rendered.length ? this.rendered : target, target.length);
    this.series = clean;

    if (this.morphRaf) cancelAnimationFrame(this.morphRaf);

    if (isReducedMotion()) {
      this.rendered = target;
      this.drawProgress = 1;
      this.draw();
      return;
    }

    if (morph || animateDraw) {
      const start = performance.now();
      const dur = morph ? 340 : 480;
      const step = (now) => {
        const t = Math.min(1, (now - start) / dur);
        const eased = 1 - Math.pow(1 - t, 3);
        this.drawProgress = animateDraw ? eased : 1;
        this.rendered = morph
          ? target.map((v, i) => prev[i] + (v - prev[i]) * eased)
          : target;
        this.draw();
        if (t < 1) {
          this.morphRaf = requestAnimationFrame(step);
        } else {
          this.morphRaf = null;
        }
      };
      this.morphRaf = requestAnimationFrame(step);
    } else {
      this.rendered = target;
      this.drawProgress = 1;
      this.draw();
    }
  }

  getLatestRSI() {
    return computeRSI(this.series, 14);
  }

  draw() {
    const rect = this.canvas.getBoundingClientRect();
    const w = rect.width || 320;
    const h = rect.height || 196;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    if (this.canvas.width !== Math.round(w * dpr) || this.canvas.height !== Math.round(h * dpr)) {
      this.canvas.width = Math.round(w * dpr);
      this.canvas.height = Math.round(h * dpr);
    }
    const ctx = this.ctx;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    const vals = this.rendered;
    if (!vals || vals.length < 2) return;

    let min = Math.min(...vals);
    let max = Math.max(...vals);
    if (this.avgCostCents > 0) {
      const spanRaw = Math.max(1, max - min);
      if (this.avgCostCents > min - spanRaw * 0.35 && this.avgCostCents < max + spanRaw * 0.35) {
        min = Math.min(min, this.avgCostCents);
        max = Math.max(max, this.avgCostCents);
      }
    }
    const span = Math.max(1, max - min);
    const padX = 8;
    const padY = 18;
    const plotW = w - padX * 2;
    const plotH = h - padY * 2;

    // Subtle horizontal grid lines
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.06)';
    ctx.lineWidth = 1;
    for (let g = 0; g <= 3; g++) {
      const gy = padY + (g / 3) * plotH;
      ctx.beginPath();
      ctx.moveTo(padX, gy);
      ctx.lineTo(w - padX, gy);
      ctx.stroke();
    }

    // Subtle min/max range edge labels
    ctx.font = '600 10px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillStyle = 'rgba(203, 213, 240, 0.48)';
    ctx.textAlign = 'left';
    ctx.fillText(formatMoney(Math.round(max), this.lang, { compact: true }), padX, 11);
    ctx.fillText(formatMoney(Math.round(min), this.lang, { compact: true }), padX, h - 4);

    const pts = vals.map((v, i) => ({
      x: padX + (i / (vals.length - 1)) * plotW,
      y: padY + plotH - ((v - min) / span) * plotH,
      val: v,
    }));

    const visibleCount = Math.max(2, Math.round(pts.length * this.drawProgress));
    const visPts = pts.slice(0, visibleCount);

    // Subtle tick momentum / activity bars along bottom 16%
    let maxDelta = 1;
    for (let i = 1; i < visibleCount; i++) {
      maxDelta = Math.max(maxDelta, Math.abs(vals[i] - vals[i - 1]));
    }
    const barW = Math.max(1.5, (plotW / vals.length) * 0.52);
    for (let i = 1; i < visibleCount; i++) {
      const d = vals[i] - vals[i - 1];
      const norm = Math.abs(d) / maxDelta;
      const bh = Math.max(2, norm * (plotH * 0.16));
      ctx.fillStyle = d >= 0 ? 'rgba(46, 229, 157, 0.14)' : 'rgba(255, 92, 119, 0.14)';
      ctx.fillRect(pts[i].x - barW / 2, h - padY - bh, barW, bh);
    }

    // Optional Avg Cost reference line
    if (this.avgCostCents > 0 && this.avgCostCents >= min && this.avgCostCents <= max) {
      const avgY = padY + plotH - ((this.avgCostCents - min) / span) * plotH;
      ctx.save();
      ctx.strokeStyle = 'rgba(251, 191, 36, 0.65)';
      ctx.lineWidth = 1.2;
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      ctx.moveTo(padX, avgY);
      ctx.lineTo(w - padX, avgY);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = 'rgba(251, 191, 36, 0.85)';
      ctx.textAlign = 'right';
      ctx.fillText(`AVG ${formatMoney(this.avgCostCents, this.lang, { compact: true })}`, w - padX, Math.max(11, avgY - 4));
      ctx.restore();
    }

    // Gradient fill beneath curve
    const grad = ctx.createLinearGradient(0, padY, 0, h);
    grad.addColorStop(0, `${this.accentColor}4a`);
    grad.addColorStop(0.75, `${this.accentColor}12`);
    grad.addColorStop(1, `${this.accentColor}00`);
    ctx.save();
    ctx.globalAlpha = this.drawProgress;
    ctx.beginPath();
    visPts.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
    ctx.lineTo(visPts[visPts.length - 1].x, h - 4);
    ctx.lineTo(visPts[0].x, h - 4);
    ctx.closePath();
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.restore();

    // Soft glow stroke + crisp primary stroke
    ctx.save();
    ctx.beginPath();
    visPts.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
    ctx.strokeStyle = `${this.accentColor}44`;
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.stroke();

    ctx.strokeStyle = this.accentColor;
    ctx.lineWidth = 2.4;
    ctx.stroke();
    ctx.restore();

    // Optional SMA-12 overlay (Analyst Terminal)
    if (this.showSma) {
      const sma = computeSMA(vals, 12);
      ctx.beginPath();
      let started = false;
      for (let i = 0; i < visibleCount; i++) {
        if (sma[i] === null) continue;
        const x = pts[i].x;
        const y = padY + plotH - ((sma[i] - min) / span) * plotH;
        if (!started) {
          ctx.moveTo(x, y);
          started = true;
        } else {
          ctx.lineTo(x, y);
        }
      }
      ctx.strokeStyle = '#ffb84d';
      ctx.lineWidth = 1.6;
      ctx.setLineDash([4, 4]);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Live endpoint beacon
    if (visPts.length > 0 && this.crosshairX === null) {
      const lastP = visPts[visPts.length - 1];
      ctx.fillStyle = `${this.accentColor}38`;
      ctx.beginPath();
      ctx.arc(lastP.x, lastP.y, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = this.accentColor;
      ctx.beginPath();
      ctx.arc(lastP.x, lastP.y, 3.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(lastP.x, lastP.y, 1.6, 0, Math.PI * 2);
      ctx.fill();
    }

    // Touch-drag crosshair & floating tooltip
    if (this.crosshairX !== null && pts.length > 0) {
      const ratio = Math.max(0, Math.min(1, (this.crosshairX - padX) / Math.max(1, plotW)));
      const idx = Math.round(ratio * (pts.length - 1));
      const p = pts[idx];

      ctx.strokeStyle = 'rgba(255, 255, 255, 0.36)';
      ctx.lineWidth = 1;
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.moveTo(p.x, padY);
      ctx.lineTo(p.x, h - padY);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.fillStyle = this.accentColor;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.stroke();

      if (this.tooltipEl) {
        const lbl = this.labels[idx] || '';
        this.tooltipEl.textContent = lbl
          ? `${formatMoney(Math.round(p.val), this.lang)} · ${lbl}`
          : formatMoney(Math.round(p.val), this.lang);
        const targetX = Math.max(8, Math.min(w - 138, p.x - 56));
        const targetY = Math.max(4, p.y - 36);
        this.smoothTooltipX += (targetX - this.smoothTooltipX) * 0.45;
        this.smoothTooltipY += (targetY - this.smoothTooltipY) * 0.45;
        this.tooltipEl.style.transform = `translate3d(${Math.round(this.smoothTooltipX)}px, ${Math.round(this.smoothTooltipY)}px, 0)`;
        this.tooltipEl.style.opacity = '1';
      }
    }
  }
}
