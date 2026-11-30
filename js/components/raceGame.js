// Interactive 3D-Perspective Neon Street Escape / Racing / Turf Defense Mini-Game inside Phone Shell
// Zero external dependencies so it works identically in Vite, GitHub Pages, and offline PWA mode.

import { t } from '../data/i18n.js';
import { formatMoney } from '../engine/money.js';
import { getVehicleRaceProfile } from '../engine/economy.js';
import { icon } from '../icons.js';
import {
  playCoinChime,
  playCrashHit,
  playEngineRev,
  playNitroBoost,
  playPoliceSirenBlip,
  playTap,
} from '../audio.js';
import { hapticHeavy, hapticLight, hapticSuccess } from '../haptics.js';

const BIOME_PALETTES = {
  vice_beach: {
    sky: '#140c28',
    fog: '#261447',
    roadBase: '#131626',
    railLeft: '#ff4d8d',
    railRight: '#00e5c3',
    palmTint: '#ff4d8d',
    skylineTint: '#1f163b',
    sunColor: '#ff7eb6',
  },
  grassrivers: {
    sky: '#061a17',
    fog: '#0d3029',
    roadBase: '#111b19',
    railLeft: '#34d399',
    railRight: '#fbbf24',
    palmTint: '#34d399',
    skylineTint: '#0d2b24',
    sunColor: '#34d399',
  },
  starfish: {
    sky: '#110a24',
    fog: '#23164a',
    roadBase: '#14152b',
    railLeft: '#a855f7',
    railRight: '#00e5c3',
    palmTint: '#a855f7',
    skylineTint: '#251a4a',
    sunColor: '#c084fc',
  },
  keys: {
    sky: '#071b2b',
    fog: '#0d314d',
    roadBase: '#141c2c',
    railLeft: '#38bdf8',
    railRight: '#00e5c3',
    palmTint: '#38bdf8',
    skylineTint: '#0e2d47',
    sunColor: '#38bdf8',
  },
  gellhorn: {
    sky: '#1c0b16',
    fog: '#331426',
    roadBase: '#18141e',
    railLeft: '#f43f5e',
    railRight: '#fb923c',
    palmTint: '#f43f5e',
    skylineTint: '#2e1624',
    sunColor: '#fb7185',
  },
};

function clamp(v, min, max) {
  return v < min ? min : v > max ? max : v;
}

export class StreetRaceModal {
  constructor({ phoneFrameEl, fxCanvas, onRunEnd, onReplayRequest }) {
    this.phoneFrameEl = phoneFrameEl;
    this.fx = fxCanvas;
    this.onRunEnd = onRunEnd;
    this.onReplayRequest = onReplayRequest;
    this.rootEl = null;
    this.rafId = null;
    this.keyHandler = null;
    this.resizeHandler = null;
    this.resizeObserver = null;
    this.closed = true;
  }

  open({ track, vehicleItem = null, tuning = null, mode = 'race', lang = 'hr' }) {
    this.close();
    this.closed = false;

    const profile = getVehicleRaceProfile(vehicleItem, tuning);
    const biome = BIOME_PALETTES[track.biome] || BIOME_PALETTES.vice_beach;
    const trackName = t(lang, `assets.race.tracks.${track.id}.name`);
    const vehicleName = vehicleItem ? t(lang, `items.${vehicleItem.id}.name`) : t(lang, 'assets.showroom.rentalTitle');

    this.rootEl = document.createElement('div');
    this.rootEl.className = 'race-modal';
    this.rootEl.setAttribute('role', 'dialog');
    this.rootEl.setAttribute('aria-modal', 'true');
    this.rootEl.innerHTML = `
      <div class="race-hud">
        <div class="race-hud-left">
          <button type="button" class="btn btn-ghost tactile race-exit-btn" id="race-exit-btn" aria-label="${t(lang, 'assets.race.exitBtn')}">
            ${icon('close', 16)}
          </button>
          <div style="min-width:0">
            <div style="font-size:11px;font-weight:700;color:var(--accent-2);white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${trackName}</div>
            <div style="font-size:10px;color:var(--text-muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${vehicleName} · x${profile.payoutMult.toFixed(2)}</div>
          </div>
        </div>
        <div class="race-hud-right num">
          <div class="race-shields" id="race-shields"></div>
          <span class="chip text-pos" id="race-cash-pill" style="font-size:11px">+$0</span>
          <span class="chip" id="race-timer-pill" style="font-size:11px;min-width:46px;justify-content:center">${track.durationSec.toFixed(1)}s</span>
        </div>
      </div>

      <div class="race-stage" id="race-stage">
        <canvas class="race-canvas" id="race-canvas"></canvas>
        <div class="race-popup-layer" id="race-popup-layer" aria-hidden="true"></div>
        <div class="race-nos-bar-wrap" aria-hidden="true">
          <div class="race-nos-fill" id="race-nos-fill"></div>
        </div>
        <div class="race-summary is-hidden" id="race-summary"></div>
      </div>

      <div class="race-hint">${t(lang, 'assets.race.controlsHint')}</div>

      <div class="race-controls">
        <button type="button" class="btn btn-ghost tactile race-steer-btn" id="race-left-btn" aria-label="Left">◀</button>
        <button type="button" class="btn btn-primary tactile race-nos-btn" id="race-nos-btn" disabled>${t(lang, 'assets.race.nosBtn')}</button>
        <button type="button" class="btn btn-ghost tactile race-steer-btn" id="race-right-btn" aria-label="Right">▶</button>
      </div>
    `;

    this.phoneFrameEl.appendChild(this.rootEl);

    const stageEl = this.rootEl.querySelector('#race-stage');
    const canvas = this.rootEl.querySelector('#race-canvas');
    const ctx2d = canvas.getContext('2d');
    const shieldsEl = this.rootEl.querySelector('#race-shields');
    const cashPill = this.rootEl.querySelector('#race-cash-pill');
    const timerPill = this.rootEl.querySelector('#race-timer-pill');
    const nosFill = this.rootEl.querySelector('#race-nos-fill');
    const nosBtn = this.rootEl.querySelector('#race-nos-btn');
    const summaryEl = this.rootEl.querySelector('#race-summary');
    const popupLayer = this.rootEl.querySelector('#race-popup-layer');

    let stageW = 360;
    let stageH = 460;
    const updateSize = () => {
      if (!stageEl || !canvas || this.closed) return;
      const r = stageEl.getBoundingClientRect();
      const w = Math.max(240, Math.round(r.width));
      const h = Math.max(240, Math.round(r.height));
      stageW = w;
      stageH = h;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      if (ctx2d) ctx2d.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    this.resizeHandler = () => updateSize();
    window.addEventListener('resize', this.resizeHandler);
    if (typeof ResizeObserver !== 'undefined' && stageEl) {
      this.resizeObserver = new ResizeObserver(() => updateSize());
      this.resizeObserver.observe(stageEl);
    }
    updateSize();

    const LANE_X = [-2.25, 0, 2.25];
    const ROAD_HALF_W = 3.9;

    // Static skyline layout (deterministic)
    const buildings = [];
    for (let i = 0; i < 16; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const hScale = 0.7 + ((i * 37) % 10) * 0.14;
      buildings.push({
        x: side * (10.5 + (i % 3) * 4.2),
        z: -24 - i * 4.4,
        w: 3.1,
        h: 12 * hScale,
      });
    }

    // Game State
    let lane = 1;
    let carX = 0;
    let carVx = 0;
    let shields = profile.maxShield;
    let invulnTimer = 0;
    let nosTimer = 0;
    let nosEnergy = 35;
    let fovBoost = 0;
    let timeLeft = track.durationSec;
    let cashPickedCents = 0;
    let nearMisses = 0;
    let roadOffset = 0;
    let spawnCooldown = 0.42;
    let pickupCooldown = 0.62;
    let finished = false;
    let shakeTimer = 0;
    let sirenCooldown = 0;

    const entities = []; // { kind, lane, z, spin, passedNearMiss }
    const sparks = []; // { x, y, z, vx, vy, vz, life, color }

    const spawnPopup = (text, color = '#2ee59d') => {
      if (!popupLayer) return;
      const el = document.createElement('div');
      el.className = 'race-float-tag num';
      el.style.color = color;
      el.textContent = text;
      popupLayer.appendChild(el);
      setTimeout(() => el.remove(), 750);
    };

    const spawnSparks = (x, y, z, isNos) => {
      const color = isNos ? '#00e5c3' : '#ff5c77';
      for (let i = 0; i < 12; i++) {
        sparks.push({
          x,
          y,
          z,
          vx: (Math.random() - 0.5) * 9,
          vy: 2 + Math.random() * 5,
          vz: (Math.random() - 0.5) * 8,
          life: 0.45,
          color,
        });
      }
    };

    const renderShields = () => {
      if (!shieldsEl) return;
      let html = '';
      for (let i = 0; i < profile.maxShield; i++) {
        html += `<span class="race-shield-dot ${i < shields ? 'is-on' : ''}"></span>`;
      }
      shieldsEl.innerHTML = html;
    };
    renderShields();

    const updateHud = () => {
      if (cashPill) cashPill.textContent = `+${formatMoney(cashPickedCents, lang, { compact: true })}`;
      if (timerPill) timerPill.textContent = `${Math.max(0, timeLeft).toFixed(1)}s`;
      if (nosFill) {
        const dur = 2.2 * (profile.nitroMult || 1);
        const pct = nosTimer > 0 ? nosTimer / dur : nosEnergy / 100;
        nosFill.style.transform = `scaleX(${clamp(pct, 0, 1).toFixed(3)})`;
        nosFill.classList.toggle('is-active', nosTimer > 0);
      }
      if (nosBtn) {
        nosBtn.disabled = finished || nosTimer > 0 || nosEnergy < 45;
        nosBtn.textContent =
          nosTimer > 0
            ? '⚡ NOS!'
            : nosEnergy >= 45
              ? t(lang, 'assets.race.nosReady')
              : t(lang, 'assets.race.nosBtn');
      }
    };
    updateHud();

    const steer = (dir) => {
      if (finished) return;
      const next = clamp(lane + dir, 0, 2);
      if (next !== lane) {
        lane = next;
        playTap();
        hapticLight();
      }
    };

    const triggerNos = () => {
      if (finished || nosTimer > 0 || nosEnergy < 45) return;
      nosTimer = 2.2 * (profile.nitroMult || 1);
      nosEnergy = 0;
      playNitroBoost();
      hapticSuccess();
      spawnPopup('NOS BOOST!', '#00e5c3');
    };

    this.rootEl.querySelector('#race-left-btn')?.addEventListener('click', () => steer(-1));
    this.rootEl.querySelector('#race-right-btn')?.addEventListener('click', () => steer(1));
    nosBtn?.addEventListener('click', triggerNos);
    this.rootEl.querySelector('#race-exit-btn')?.addEventListener('click', () => {
      playTap();
      this.close();
    });

    let touchStartX = null;
    let touchStartY = null;
    canvas.addEventListener('pointerdown', (e) => {
      if (finished) return;
      touchStartX = e.clientX;
      touchStartY = e.clientY;
    });
    canvas.addEventListener('pointerup', (e) => {
      if (finished || touchStartX === null) return;
      const dx = e.clientX - touchStartX;
      const dy = e.clientY - touchStartY;
      touchStartX = null;
      touchStartY = null;
      if (Math.abs(dx) > 24) {
        steer(dx > 0 ? 1 : -1);
      } else if (dy < -32) {
        triggerNos();
      } else {
        const rect = canvas.getBoundingClientRect();
        const relX = e.clientX - rect.left;
        if (relX < rect.width * 0.45) steer(-1);
        else if (relX > rect.width * 0.55) steer(1);
      }
    });

    this.keyHandler = (e) => {
      if (this.closed) return;
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
        e.preventDefault();
        steer(-1);
      } else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') {
        e.preventDefault();
        steer(1);
      } else if (e.key === ' ' || e.key === 'ArrowUp') {
        e.preventDefault();
        triggerNos();
      } else if (e.key === 'Escape') {
        this.close();
      }
    };
    window.addEventListener('keydown', this.keyHandler);

    playEngineRev(profile.power);

    const endRun = (won) => {
      if (finished || this.closed) return;
      finished = true;
      updateHud();

      const result = this.onRunEnd
        ? this.onRunEnd({
            trackId: track.id,
            vehicleId: vehicleItem?.id || null,
            mode,
            districtId: track.districtId || null,
            won,
            cashPickedCents,
            nearMisses,
          })
        : { payoutCents: cashPickedCents, heatGain: 0, heatCleared: 0, payoutMult: profile.payoutMult };

      if (won) {
        playCoinChime();
        hapticSuccess();
        if (this.fx && this.rootEl) {
          this.fx.burstAtElement(this.rootEl, ['#2ee59d', '#fbbf24', '#00e5c3'], 34);
        }
      } else {
        hapticHeavy();
      }

      if (summaryEl) {
        summaryEl.classList.remove('is-hidden');
        const heatStatHtml =
          mode === 'escape'
            ? `<div><span class="text-muted">${t(lang, 'assets.race.heatClearedLabel')}</span><strong class="text-pos">-${result.heatCleared || 0}%</strong></div>`
            : mode === 'turf_defense'
              ? `<div><span class="text-muted">${t(lang, 'assets.race.turfLabel')}</span><strong class="${won ? 'text-pos' : 'text-neg'}">${won ? t(lang, 'assets.race.turfDefended') : t(lang, 'assets.race.turfLost')}</strong></div>`
              : `<div><span class="text-muted">${t(lang, 'assets.race.heatLabel')}</span><strong class="text-neg">+${result.heatGain || 0}%</strong></div>`;

        const showRetry = mode === 'race' || (mode === 'escape' && !won && (result.heat || 0) > 0);

        summaryEl.innerHTML = `
          <div class="glass-card-raised race-summary-card ${won ? 'is-win' : 'is-bust'}">
            <div style="font-size:11px;font-weight:700;letter-spacing:0.08em;color:${won ? 'var(--positive)' : 'var(--negative)'}">
              ${trackName.toUpperCase()}
            </div>
            <h2 style="margin:0;font-size:var(--text-xl)">${t(lang, won ? 'assets.race.winTitle' : 'assets.race.bustTitle')}</h2>
            <div class="big-num ${result.payoutCents > 0 ? 'text-pos' : 'text-muted'}" style="font-size:var(--text-2xl)">
              +${formatMoney(result.payoutCents || 0, lang)}
            </div>
            <div class="race-summary-stats num">
              <div><span class="text-muted">${t(lang, 'assets.race.nearMissLabel')}</span><strong>${nearMisses}</strong></div>
              <div><span class="text-muted">${t(lang, 'assets.showroom.multLabel', { mult: profile.payoutMult.toFixed(2) })}</span><strong>x${profile.payoutMult.toFixed(2)}</strong></div>
              ${heatStatHtml}
            </div>
            <div class="${showRetry ? 'metric-grid-2' : ''}" style="width:100%;margin-top:var(--sp-1)">
              ${showRetry ? `<button type="button" class="btn btn-ghost tactile" id="race-retry-btn">${t(lang, 'assets.race.retryBtn')}</button>` : ''}
              <button type="button" class="btn btn-primary tactile" style="width:100%" id="race-collect-btn">${t(lang, 'assets.race.collectBtn')}</button>
            </div>
          </div>
        `;

        summaryEl.querySelector('#race-collect-btn')?.addEventListener('click', () => {
          playTap();
          this.close();
        });
        summaryEl.querySelector('#race-retry-btn')?.addEventListener('click', () => {
          playTap();
          if (this.onReplayRequest) {
            this.onReplayRequest(track.id, vehicleItem?.id || null, mode);
          } else {
            this.close();
          }
        });
      }
    };

    const drawFrame = (now) => {
      if (!ctx2d) return;
      const w = stageW;
      const h = stageH;
      const horizonY = h * 0.25;
      const camZ = 6.2;
      const camX = carX * 0.42 + (shakeTimer > 0 ? (Math.random() - 0.5) * 0.42 : 0);
      const camY = 3.05 + (shakeTimer > 0 ? (Math.random() - 0.5) * 0.22 : 0);
      const focal = w * (0.92 - fovBoost * 0.14);

      const project = (wx, wy, wz) => {
        const dz = camZ - wz;
        if (dz <= 0.35) return null;
        const scale = focal / dz;
        return {
          x: w * 0.5 + (wx - camX) * scale,
          y: horizonY + (camY - wy) * scale,
          scale,
          dz,
        };
      };

      // Sky gradient
      const skyGrad = ctx2d.createLinearGradient(0, 0, 0, horizonY + 12);
      skyGrad.addColorStop(0, biome.sky);
      skyGrad.addColorStop(1, biome.fog);
      ctx2d.fillStyle = skyGrad;
      ctx2d.fillRect(0, 0, w, horizonY + 12);

      // Synthwave Sun Disc with retro scanline bands
      const sunR = Math.min(w, h) * 0.145;
      const sunX = w * 0.5 - camX * 2.5;
      const sunY = horizonY - sunR * 0.25;
      const sunGlow = ctx2d.createRadialGradient(sunX, sunY, sunR * 0.2, sunX, sunY, sunR * 2.2);
      sunGlow.addColorStop(0, `${biome.sunColor}55`);
      sunGlow.addColorStop(1, 'transparent');
      ctx2d.fillStyle = sunGlow;
      ctx2d.fillRect(0, 0, w, horizonY + 30);

      ctx2d.save();
      ctx2d.beginPath();
      ctx2d.arc(sunX, sunY, sunR, 0, Math.PI * 2);
      ctx2d.clip();
      const sunBody = ctx2d.createLinearGradient(0, sunY - sunR, 0, sunY + sunR);
      sunBody.addColorStop(0, '#fde68a');
      sunBody.addColorStop(0.55, biome.sunColor);
      sunBody.addColorStop(1, biome.railLeft);
      ctx2d.fillStyle = sunBody;
      ctx2d.fillRect(sunX - sunR, sunY - sunR, sunR * 2, sunR * 2);
      ctx2d.fillStyle = biome.fog;
      for (let s = 0; s < 5; s++) {
        const barY = sunY + sunR * (0.1 + s * 0.17);
        ctx2d.fillRect(sunX - sunR, barY, sunR * 2, 1.5 + s * 0.9);
      }
      ctx2d.restore();

      // Distant city skyline towers
      ctx2d.fillStyle = biome.skylineTint;
      for (const b of buildings) {
        const p = project(b.x, 0, b.z);
        if (!p) continue;
        const bw = b.w * p.scale;
        const bh = b.h * p.scale;
        ctx2d.fillRect(p.x - bw / 2, p.y - bh, bw, bh);
      }

      // Ground plane below horizon
      ctx2d.fillStyle = '#090b16';
      ctx2d.fillRect(0, horizonY, w, h - horizonY);

      // Perspective highway polygon
      const zFar = -88;
      const zNear = 5.2;
      const farL = project(-ROAD_HALF_W, 0, zFar);
      const farR = project(ROAD_HALF_W, 0, zFar);
      const nearL = project(-ROAD_HALF_W, 0, zNear);
      const nearR = project(ROAD_HALF_W, 0, zNear);

      if (farL && farR && nearL && nearR) {
        ctx2d.beginPath();
        ctx2d.moveTo(farL.x, farL.y);
        ctx2d.lineTo(farR.x, farR.y);
        ctx2d.lineTo(nearR.x, nearR.y);
        ctx2d.lineTo(nearL.x, nearL.y);
        ctx2d.closePath();
        const roadGrad = ctx2d.createLinearGradient(0, horizonY, 0, h);
        roadGrad.addColorStop(0, biome.fog);
        roadGrad.addColorStop(0.28, biome.roadBase);
        roadGrad.addColorStop(1, '#0e111d');
        ctx2d.fillStyle = roadGrad;
        ctx2d.fill();

        // Neon shoulder rails
        ctx2d.lineWidth = 3;
        ctx2d.strokeStyle = biome.railLeft;
        ctx2d.beginPath();
        ctx2d.moveTo(farL.x, farL.y);
        ctx2d.lineTo(nearL.x, nearL.y);
        ctx2d.stroke();

        ctx2d.strokeStyle = biome.railRight;
        ctx2d.beginPath();
        ctx2d.moveTo(farR.x, farR.y);
        ctx2d.lineTo(nearR.x, nearR.y);
        ctx2d.stroke();
      }

      // Scrolling dashed lane dividers (3 lanes -> x at -1.125 and +1.125)
      ctx2d.fillStyle = 'rgba(248, 250, 252, 0.42)';
      const dashSpacing = 10;
      for (let zBase = -85 + (roadOffset % dashSpacing); zBase < 4.5; zBase += dashSpacing) {
        const zA = zBase;
        const zB = zBase + 4.4;
        if (zB < -85 || zA > 4.8) continue;
        for (const divX of [-1.125, 1.125]) {
          const pA = project(divX, 0, Math.max(-85, zA));
          const pB = project(divX, 0, Math.min(4.8, zB));
          if (!pA || !pB) continue;
          const wA = Math.max(0.8, 0.09 * pA.scale);
          const wB = Math.max(1.2, 0.09 * pB.scale);
          ctx2d.beginPath();
          ctx2d.moveTo(pA.x - wA, pA.y);
          ctx2d.lineTo(pA.x + wA, pA.y);
          ctx2d.lineTo(pB.x + wB, pB.y);
          ctx2d.lineTo(pB.x - wB, pB.y);
          ctx2d.closePath();
          ctx2d.fill();
        }
      }

      // Scrolling neon roadside palm poles
      const poleStep = 9;
      for (let idx = 0; idx < 11; idx++) {
        const zPole = -86 + ((idx * poleStep + roadOffset * 0.9) % 92);
        for (const side of [-1, 1]) {
          const pBase = project(side * 5.0, 0, zPole);
          const pTop = project(side * 5.0, 4.2, zPole);
          if (!pBase || !pTop) continue;
          const fade = clamp(1 - (-zPole / 90), 0.15, 1);
          ctx2d.globalAlpha = fade;
          ctx2d.strokeStyle = '#1e293b';
          ctx2d.lineWidth = Math.max(1.5, 0.24 * pBase.scale);
          ctx2d.beginPath();
          ctx2d.moveTo(pBase.x, pBase.y);
          ctx2d.lineTo(pTop.x, pTop.y);
          ctx2d.stroke();

          ctx2d.fillStyle = biome.palmTint;
          ctx2d.beginPath();
          ctx2d.moveTo(pTop.x, pTop.y - 0.9 * pTop.scale);
          ctx2d.lineTo(pTop.x + 1.05 * pTop.scale, pTop.y + 0.25 * pTop.scale);
          ctx2d.lineTo(pTop.x - 1.05 * pTop.scale, pTop.y + 0.25 * pTop.scale);
          ctx2d.closePath();
          ctx2d.fill();
          ctx2d.globalAlpha = 1;
        }
      }

      // Draw entities sorted back-to-front
      const sorted = [...entities].sort((a, b) => a.z - b.z);
      const flashBlue = Math.floor(now / 120) % 2 === 0;
      for (const en of sorted) {
        const wx = LANE_X[en.lane];
        const p = project(wx, 0, en.z);
        if (!p) continue;
        const s = p.scale;
        ctx2d.globalAlpha = clamp((en.z + 75) / 14, 0.15, 1);

        if (en.kind === 'cash') {
          const pMid = project(wx, 0.65, en.z);
          if (!pMid) continue;
          const r = 0.48 * s;
          const spinW = Math.max(0.28, Math.abs(Math.cos(en.spin))) * r;
          ctx2d.fillStyle = 'rgba(46, 229, 157, 0.26)';
          ctx2d.beginPath();
          ctx2d.arc(pMid.x, pMid.y, r * 1.45, 0, Math.PI * 2);
          ctx2d.fill();

          ctx2d.fillStyle = '#2ee59d';
          ctx2d.beginPath();
          ctx2d.ellipse(pMid.x, pMid.y, spinW, r, 0, 0, Math.PI * 2);
          ctx2d.fill();

          ctx2d.fillStyle = '#062c22';
          ctx2d.font = `bold ${Math.max(8, Math.round(r * 1.15))}px sans-serif`;
          ctx2d.textAlign = 'center';
          ctx2d.textBaseline = 'middle';
          ctx2d.fillText('$', pMid.x, pMid.y + 1);
        } else if (en.kind === 'nos') {
          const pMid = project(wx, 0.65, en.z);
          if (!pMid) continue;
          const bw = 0.44 * s;
          const bh = 0.92 * s;
          ctx2d.fillStyle = 'rgba(0, 229, 195, 0.28)';
          ctx2d.beginPath();
          ctx2d.arc(pMid.x, pMid.y, bh * 0.72, 0, Math.PI * 2);
          ctx2d.fill();
          ctx2d.fillStyle = '#00e5c3';
          ctx2d.fillRect(pMid.x - bw / 2, pMid.y - bh / 2, bw, bh);
          ctx2d.fillStyle = '#e0f2fe';
          ctx2d.fillRect(pMid.x - bw * 0.35, pMid.y - bh * 0.6, bw * 0.7, bh * 0.14);
        } else if (en.kind === 'cone') {
          const r = 0.46 * s;
          const ch = 0.92 * s;
          ctx2d.fillStyle = '#fb923c';
          ctx2d.beginPath();
          ctx2d.moveTo(p.x, p.y - ch);
          ctx2d.lineTo(p.x + r, p.y);
          ctx2d.lineTo(p.x - r, p.y);
          ctx2d.closePath();
          ctx2d.fill();
          ctx2d.fillStyle = '#f8fafc';
          ctx2d.fillRect(p.x - r * 0.45, p.y - ch * 0.56, r * 0.9, ch * 0.16);
        } else {
          // VCPD Cop Cruiser
          const cw = 1.42 * s;
          const ch = 0.48 * s;
          // Shadow
          ctx2d.fillStyle = 'rgba(0, 0, 0, 0.48)';
          ctx2d.fillRect(p.x - cw * 0.54, p.y - ch * 0.1, cw * 1.08, ch * 0.22);
          // Lower black chassis
          ctx2d.fillStyle = '#0f172a';
          ctx2d.fillRect(p.x - cw / 2, p.y - ch, cw, ch * 0.92);
          // White doors/hood
          ctx2d.fillStyle = '#f8fafc';
          ctx2d.fillRect(p.x - cw * 0.44, p.y - ch * 0.96, cw * 0.88, ch * 0.48);
          // Cabin
          ctx2d.fillStyle = '#1e293b';
          ctx2d.fillRect(p.x - cw * 0.36, p.y - ch * 1.56, cw * 0.72, ch * 0.62);
          ctx2d.fillStyle = '#f8fafc';
          ctx2d.fillRect(p.x - cw * 0.34, p.y - ch * 1.62, cw * 0.68, ch * 0.12);
          // Headlights
          ctx2d.fillStyle = '#fde68a';
          ctx2d.fillRect(p.x - cw * 0.42, p.y - ch * 0.45, cw * 0.2, ch * 0.2);
          ctx2d.fillRect(p.x + cw * 0.22, p.y - ch * 0.45, cw * 0.2, ch * 0.2);
          // Flashing red/blue siren bar
          ctx2d.fillStyle = flashBlue ? '#ef4444' : '#3b82f6';
          ctx2d.fillRect(p.x - cw * 0.3, p.y - ch * 1.84, cw * 0.28, ch * 0.2);
          ctx2d.fillStyle = flashBlue ? '#3b82f6' : '#ef4444';
          ctx2d.fillRect(p.x + cw * 0.02, p.y - ch * 1.84, cw * 0.28, ch * 0.2);
        }
        ctx2d.globalAlpha = 1;
      }

      // Sparks
      for (const sp of sparks) {
        const p = project(sp.x, sp.y, sp.z);
        if (!p) continue;
        const sr = Math.max(2, 0.16 * p.scale);
        ctx2d.fillStyle = sp.color;
        ctx2d.fillRect(p.x - sr / 2, p.y - sr / 2, sr, sr);
      }

      // Player Vehicle
      const blinkHide = invulnTimer > 0 && Math.floor(now / 70) % 2 === 0;
      if (!blinkHide) {
        const bobY = vehicleItem?.subcategory === 'boat' ? Math.sin(now * 0.01) * 0.06 : 0;
        const pCar = project(carX, bobY, 0);
        if (pCar) {
          const s = pCar.scale;
          const [c1, c2] = profile.colors || ['#ff4d8d', '#00e5c3'];
          const sub = vehicleItem?.subcategory || 'car';
          const tilt = clamp(-carVx * 0.014, -0.14, 0.14);

          ctx2d.save();
          ctx2d.translate(pCar.x, pCar.y);
          ctx2d.rotate(tilt);

          // Underglow neon strip
          if (profile.underglow || nosTimer > 0) {
            ctx2d.fillStyle = nosTimer > 0 ? 'rgba(0, 229, 195, 0.42)' : `${profile.underglow}66`;
            ctx2d.beginPath();
            ctx2d.ellipse(0, -0.05 * s, 0.9 * s, 0.24 * s, 0, 0, Math.PI * 2);
            ctx2d.fill();
          } else {
            ctx2d.fillStyle = 'rgba(0, 0, 0, 0.5)';
            ctx2d.beginPath();
            ctx2d.ellipse(0, -0.02 * s, 0.85 * s, 0.2 * s, 0, 0, Math.PI * 2);
            ctx2d.fill();
          }

          if (sub === 'bike') {
            ctx2d.fillStyle = '#0f172a';
            ctx2d.fillRect(-0.14 * s, -0.52 * s, 0.28 * s, 0.5 * s);
            ctx2d.fillStyle = c1;
            ctx2d.fillRect(-0.22 * s, -0.82 * s, 0.44 * s, 0.48 * s);
            ctx2d.fillStyle = c2;
            ctx2d.fillRect(-0.14 * s, -1.04 * s, 0.28 * s, 0.26 * s);
            ctx2d.fillStyle = '#ff3b5c';
            ctx2d.fillRect(-0.1 * s, -0.45 * s, 0.2 * s, 0.1 * s);
          } else {
            const cw = 1.44 * s;
            const ch = 0.48 * s;
            // Wheels
            ctx2d.fillStyle = '#0f172a';
            ctx2d.fillRect(-cw * 0.52, -ch * 0.55, cw * 0.16, ch * 0.55);
            ctx2d.fillRect(cw * 0.36, -ch * 0.55, cw * 0.16, ch * 0.55);
            // Main body
            ctx2d.fillStyle = c1;
            ctx2d.fillRect(-cw * 0.48, -ch * 1.15, cw * 0.96, ch * 0.82);
            // Rear deck accent
            ctx2d.fillStyle = c2;
            ctx2d.fillRect(-cw * 0.44, -ch * 1.24, cw * 0.88, ch * 0.16);
            // Cabin / rear glass
            ctx2d.fillStyle = '#0b1020';
            ctx2d.fillRect(-cw * 0.35, -ch * 1.76, cw * 0.7, ch * 0.54);
            // Roof
            ctx2d.fillStyle = c1;
            ctx2d.fillRect(-cw * 0.32, -ch * 1.9, cw * 0.64, ch * 0.16);

            // Rear wing for tuned or super/hyper cars
            if (profile.turboLvl >= 1 || sub === 'super' || sub === 'hyper') {
              ctx2d.fillStyle = '#0f172a';
              ctx2d.fillRect(-cw * 0.32, -ch * 1.42, cw * 0.06, ch * 0.26);
              ctx2d.fillRect(cw * 0.26, -ch * 1.42, cw * 0.06, ch * 0.26);
              ctx2d.fillStyle = c2;
              ctx2d.fillRect(-cw * 0.52, -ch * 1.5, cw * 1.04, ch * 0.12);
            }

            // Taillights
            ctx2d.fillStyle = '#ff3b5c';
            ctx2d.fillRect(-cw * 0.43, -ch * 0.86, cw * 0.24, ch * 0.2);
            ctx2d.fillRect(cw * 0.19, -ch * 0.86, cw * 0.24, ch * 0.2);
          }

          // Twin NOS exhaust flames
          if (nosTimer > 0) {
            const flameLen = (0.35 + Math.random() * 0.35) * s;
            ctx2d.fillStyle = '#00e5c3';
            for (const fx of [-0.32 * s, 0.32 * s]) {
              ctx2d.beginPath();
              ctx2d.moveTo(fx - 0.11 * s, -0.24 * s);
              ctx2d.lineTo(fx + 0.11 * s, -0.24 * s);
              ctx2d.lineTo(fx, -0.24 * s + flameLen);
              ctx2d.closePath();
              ctx2d.fill();
            }
          }

          ctx2d.restore();
        }
      }

      // NOS speed lines around frame edges
      if (nosTimer > 0) {
        ctx2d.strokeStyle = 'rgba(0, 229, 195, 0.35)';
        ctx2d.lineWidth = 2;
        for (let i = 0; i < 8; i++) {
          const side = i % 2 === 0 ? 0.06 : 0.94;
          const sx = w * side + (Math.random() - 0.5) * 24;
          const sy = horizonY + Math.random() * (h - horizonY);
          ctx2d.beginPath();
          ctx2d.moveTo(sx, sy);
          ctx2d.lineTo(sx + (side < 0.5 ? -18 : 18), sy + 28);
          ctx2d.stroke();
        }
      }
    };

    let lastTs = performance.now();
    const frame = (now) => {
      if (this.closed) return;
      const dt = Math.min(0.05, Math.max(0.005, (now - lastTs) / 1000));
      lastTs = now;

      if (!finished) {
        timeLeft -= dt;
        if (invulnTimer > 0) invulnTimer = Math.max(0, invulnTimer - dt);
        if (nosTimer > 0) nosTimer = Math.max(0, nosTimer - dt);
        if (shakeTimer > 0) shakeTimer = Math.max(0, shakeTimer - dt);
        if (sirenCooldown > 0) sirenCooldown = Math.max(0, sirenCooldown - dt);

        const speedMult = (nosTimer > 0 ? 1.62 : 1.0) * (track.trafficSpeed || 1.0);
        const unitsPerSec = 32 * speedMult;
        roadOffset = (roadOffset + unitsPerSec * dt) % 10;

        // Smooth lane interpolation
        const targetX = LANE_X[lane];
        const prevX = carX;
        carX += (targetX - carX) * Math.min(1, dt * 13 * profile.handling);
        carVx = (carX - prevX) / dt;

        // Smooth FOV boost during NOS
        const targetFov = nosTimer > 0 ? 1 : 0;
        fovBoost += (targetFov - fovBoost) * Math.min(1, dt * 8);

        // Spawn hazards
        spawnCooldown -= dt * speedMult;
        if (spawnCooldown <= 0) {
          spawnCooldown = 0.5 + Math.random() * 0.42;
          const l1 = Math.floor(Math.random() * 3);
          const isCop = mode === 'escape' ? Math.random() < 0.82 : Math.random() < 0.72;
          entities.push({ kind: isCop ? 'cop' : 'cone', lane: l1, z: -72, spin: 0, passedNearMiss: false });

          if (isCop && sirenCooldown <= 0) {
            sirenCooldown = 3.2;
            playPoliceSirenBlip();
          }

          if (track.trafficSpeed > 1.15 && Math.random() < 0.36) {
            const l2 = (l1 + 1 + Math.floor(Math.random() * 2)) % 3;
            entities.push({ kind: 'cone', lane: l2, z: -72, spin: 0, passedNearMiss: false });
          }
        }

        // Spawn pickups
        pickupCooldown -= dt * speedMult;
        if (pickupCooldown <= 0) {
          pickupCooldown = 0.68 + Math.random() * 0.55;
          const pLane = Math.floor(Math.random() * 3);
          const blocked = entities.some((en) => en.z < -56 && en.lane === pLane);
          if (!blocked) {
            const kind = Math.random() < 0.24 && nosEnergy < 90 ? 'nos' : 'cash';
            entities.push({ kind, lane: pLane, z: -72, spin: 0, passedNearMiss: false });
          }
        }

        // Update entities & collisions
        for (let i = entities.length - 1; i >= 0; i--) {
          const en = entities[i];
          const entSpeed = en.kind === 'cop' ? unitsPerSec * 1.12 : unitsPerSec * 0.94;
          en.z += entSpeed * dt;
          en.spin += dt * 3.2;

          const ex = LANE_X[en.lane];
          if ((en.kind === 'cop' || en.kind === 'cone') && !en.passedNearMiss && en.z > -1.0 && en.z < 2.2) {
            const distX = Math.abs(ex - carX);
            if (distX > 1.35 && distX < 3.0) {
              en.passedNearMiss = true;
              nearMisses++;
              nosEnergy = Math.min(100, nosEnergy + 28);
              spawnPopup('NEAR MISS!', '#fbbf24');
            }
          }

          const hitX = Math.abs(ex - carX) < 1.05;
          const hitZ = Math.abs(en.z) < 1.65;
          if (hitX && hitZ) {
            if (en.kind === 'cash') {
              const val = Math.round(track.cashPickupUnitCents * (nosTimer > 0 ? 2 : 1));
              cashPickedCents += val;
              playCoinChime();
              hapticLight();
              spawnPopup(`+${formatMoney(val, lang, { compact: true })}`, '#2ee59d');
              entities.splice(i, 1);
              continue;
            } else if (en.kind === 'nos') {
              nosEnergy = Math.min(100, nosEnergy + 48);
              playTap();
              hapticLight();
              spawnPopup('+NOS', '#00e5c3');
              entities.splice(i, 1);
              continue;
            } else if (nosTimer > 0) {
              spawnSparks(ex, 0.6, en.z, true);
              entities.splice(i, 1);
              continue;
            } else if (invulnTimer <= 0) {
              shields--;
              invulnTimer = 1.1;
              shakeTimer = 0.3;
              playCrashHit();
              hapticHeavy();
              renderShields();
              spawnSparks(carX, 0.5, 0, false);
              entities.splice(i, 1);
              if (shields <= 0) {
                endRun(false);
              }
              continue;
            }
          }

          if (en.z > 5.5) {
            entities.splice(i, 1);
          }
        }

        // Update sparks
        for (let i = sparks.length - 1; i >= 0; i--) {
          const sp = sparks[i];
          sp.x += sp.vx * dt;
          sp.y += sp.vy * dt;
          sp.z += sp.vz * dt;
          sp.vy -= 14 * dt;
          sp.life -= dt;
          if (sp.life <= 0) {
            sparks.splice(i, 1);
          }
        }

        if (!finished && timeLeft <= 0) {
          endRun(true);
        }
        updateHud();
      }

      drawFrame(now);
      if (!finished) {
        this.rafId = requestAnimationFrame(frame);
      }
    };

    drawFrame(lastTs);
    this.rafId = requestAnimationFrame(frame);
  }

  close() {
    this.closed = true;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    if (this.keyHandler) {
      window.removeEventListener('keydown', this.keyHandler);
      this.keyHandler = null;
    }
    if (this.resizeHandler) {
      window.removeEventListener('resize', this.resizeHandler);
      this.resizeHandler = null;
    }
    if (this.resizeObserver) {
      this.resizeObserver.disconnect();
      this.resizeObserver = null;
    }
    if (this.rootEl) {
      this.rootEl.remove();
      this.rootEl = null;
    }
  }
}
