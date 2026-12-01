// Interactive 3D WebGL Street Chase / Escape / Turf Defense Mini-Game inside Phone Shell
// Features shared PBR WebGLRenderer, Day/Night/Rain lighting & wet asphalt reflections,
// multi-part vehicles (coupe, SUV, bike, VCPD cruiser), tire smoke, NOS flames, & 2D Canvas fallback.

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
import { isReducedMotion } from '../motion.js';
import { HeistWebGLRenderer } from '../heist/webgl/renderer.js';
import { StageAssetLoader } from '../heist/webgl/assetLoader.js';
import { HeistCamera } from '../heist/webgl/camera.js';
import { ParticlePool } from '../heist/particles.js';
import {
  drawHelicopter3D,
  drawPalmTree3D,
  drawStreetLamp3D,
  drawStreetTree3D,
  drawUrbanBuilding3D,
  drawVehicle3D,
  drawVehicleShadow,
} from '../heist/webgl/sceneHelpers.js';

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
    defaultVariant: 'day',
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
    defaultVariant: 'day',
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
    defaultVariant: 'night',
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
    defaultVariant: 'day',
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
    defaultVariant: 'rain',
  },
};

const CHASE_VARIANTS = ['day', 'night', 'rain'];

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
    this.renderer = null;
    this.assetLoader = null;
    this.particles = null;
    this.camera = null;
    this.closed = true;
  }

  open({ track, vehicleItem = null, tuning = null, mode = 'race', lang = 'hr', graphicsTier = 'auto' }) {
    this.close();
    this.closed = false;

    const profile = getVehicleRaceProfile(vehicleItem, tuning);
    const biome = BIOME_PALETTES[track.biome] || BIOME_PALETTES.vice_beach;
    const trackName = t(lang, `assets.race.tracks.${track.id}.name`);
    const vehicleName = vehicleItem ? t(lang, `items.${vehicleItem.id}.name`) : t(lang, 'assets.showroom.rentalTitle');

    let variant = biome.defaultVariant || 'day';
    const variantLabelKey = (v) =>
      v === 'night' ? 'assets.race.variantNight' : v === 'rain' ? 'assets.race.variantRain' : 'assets.race.variantDay';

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
          <button type="button" class="chip chip-btn tactile" id="race-variant-btn" style="font-size:10px;padding:3px 7px">${t(lang, variantLabelKey(variant))}</button>
          <div class="race-shields" id="race-shields"></div>
          <span class="chip text-pos" id="race-cash-pill" style="font-size:11px">+$0</span>
          <span class="chip" id="race-timer-pill" style="font-size:11px;min-width:46px;justify-content:center">${track.durationSec.toFixed(1)}s</span>
        </div>
      </div>

      <div class="race-stage" id="race-stage">
        <canvas class="race-canvas" id="race-canvas"></canvas>
        <div class="race-speed-pill num" id="race-speed-pill">164 ${t(lang, 'assets.race.speedUnit')}</div>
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
    const shieldsEl = this.rootEl.querySelector('#race-shields');
    const cashPill = this.rootEl.querySelector('#race-cash-pill');
    const timerPill = this.rootEl.querySelector('#race-timer-pill');
    const speedPill = this.rootEl.querySelector('#race-speed-pill');
    const variantBtn = this.rootEl.querySelector('#race-variant-btn');
    const nosFill = this.rootEl.querySelector('#race-nos-fill');
    const nosBtn = this.rootEl.querySelector('#race-nos-btn');
    const summaryEl = this.rootEl.querySelector('#race-summary');
    const popupLayer = this.rootEl.querySelector('#race-popup-layer');

    const reduced = isReducedMotion();
    const renderer = new HeistWebGLRenderer(canvas, { qualityMode: graphicsTier || 'auto' });
    this.renderer = renderer;

    let ctx2d = null;
    if (renderer.supported) {
      renderer.setQualityMode(graphicsTier || 'auto', reduced);
      this.assetLoader = new StageAssetLoader(renderer);
      this.assetLoader.prepareStage('chase');
      this.camera = new HeistCamera();
      this.camera.setReducedMotion(reduced);
      this.camera.snapTo(0, 3.6, 7.8, 0, 1.15, -12, 60);
      this.particles = new ParticlePool(64);
      this.particles.setReducedDensity(reduced);
      renderer.setLightingPreset(`chase_${variant}`);
    } else {
      ctx2d = canvas.getContext('2d');
      this.particles = new ParticlePool(32);
    }

    let stageW = 360;
    let stageH = 460;
    const updateSize = () => {
      if (!stageEl || !canvas || this.closed) return;
      const r = stageEl.getBoundingClientRect();
      const w = Math.max(240, Math.round(r.width));
      const h = Math.max(240, Math.round(r.height));
      stageW = w;
      stageH = h;
      if (renderer.supported) {
        renderer.resize(w, h);
      } else if (ctx2d) {
        const dpr = Math.min(2, window.devicePixelRatio || 1);
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
        ctx2d.setTransform(dpr, 0, 0, dpr, 0, 0);
      }
    };

    this.resizeHandler = () => updateSize();
    window.addEventListener('resize', this.resizeHandler);
    if (typeof ResizeObserver !== 'undefined' && stageEl) {
      this.resizeObserver = new ResizeObserver(() => updateSize());
      this.resizeObserver.observe(stageEl);
    }
    updateSize();

    const LANE_X = renderer.supported ? [-3.1, 0, 3.1] : [-2.25, 0, 2.25];
    const ROAD_HALF_W = renderer.supported ? 5.5 : 3.9;

    const buildings2d = [];
    for (let i = 0; i < 16; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const hScale = 0.7 + ((i * 37) % 10) * 0.14;
      buildings2d.push({
        x: side * (10.5 + (i % 3) * 4.2),
        z: -24 - i * 4.4,
        w: 3.1,
        h: 12 * hScale,
      });
    }

    // Raindrops ring for rain weather
    const rainDrops = [];
    for (let i = 0; i < 36; i++) {
      rainDrops.push({
        x: ((i * 19) % 24) - 12,
        y: (i * 1.37) % 8,
        z: -28 + ((i * 31) % 34),
      });
    }

    const sub = vehicleItem?.subcategory || 'car';
    const isBike = sub === 'bike';
    const isSuv = sub === 'truck' || sub === 'van' || sub === 'suv';

    // Game State
    let lane = 1;
    let carX = 0;
    let carVx = 0;
    let wheelSpin = 0;
    let shields = profile.maxShield;
    let invulnTimer = 0;
    let nosTimer = 0;
    let nosEnergy = 35;
    let brakeTimer = 0;
    let fovBoost = 0;
    let timeLeft = track.durationSec;
    let timeSec = 0;
    let cashPickedCents = 0;
    let nearMisses = 0;
    let roadOffset = 0;
    let roadTexScroll = 0;
    let spawnCooldown = 0.42;
    let pickupCooldown = 0.62;
    let finished = false;
    let shakeTimer = 0;
    let sirenCooldown = 0;

    const entities = []; // { kind, lane, z, spin, passedNearMiss, civColor }
    const sparks = []; // 2D fallback sparks

    const applyVariant = (nextVar) => {
      variant = nextVar;
      if (variantBtn) variantBtn.textContent = t(lang, variantLabelKey(variant));
      if (renderer.supported) {
        renderer.setLightingPreset(`chase_${variant}`);
      }
    };

    variantBtn?.addEventListener('click', () => {
      playTap();
      const idx = CHASE_VARIANTS.indexOf(variant);
      applyVariant(CHASE_VARIANTS[(idx + 1) % CHASE_VARIANTS.length]);
    });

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
      if (renderer.supported && this.particles) {
        this.particles.spawnBurst(x, y, z, isNos ? '#00e5c3' : '#ff8a4c', 18, { speed: 10, life: 0.45 });
        this.particles.spawnSmoke(x, y, z, '#64748b', 4, { speed: 2.8, size: 0.52, life: 0.7 });
      } else {
        const color = isNos ? '#00e5c3' : '#ff5c77';
        for (let i = 0; i < 12; i++) {
          sparks.push({
            x, y, z,
            vx: (Math.random() - 0.5) * 9,
            vy: 2 + Math.random() * 5,
            vz: (Math.random() - 0.5) * 8,
            life: 0.45,
            color,
          });
        }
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
      if (speedPill) {
        const baseKmh = 148 + Math.round((profile.speed || 100) * 0.42);
        const curKmh = Math.round(baseKmh * (nosTimer > 0 ? 1.44 : brakeTimer > 0 ? 0.72 : 1.0) * (track.trafficSpeed || 1.0));
        speedPill.textContent = `${curKmh} ${t(lang, 'assets.race.speedUnit')}`;
      }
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
      brakeTimer = 0;
      playNitroBoost();
      hapticSuccess();
      this.camera?.addTrauma(0.24);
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
      } else if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') {
        e.preventDefault();
        brakeTimer = 0.35;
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

    const renderParticles3D = () => {
      if (!this.particles) return;
      const items = this.particles.items;
      for (let i = 0; i < items.length; i++) {
        const p = items[i];
        if (!p.active) continue;
        const a = Math.max(0, p.life / p.maxLife);
        const rHex = Math.round(p.r * 255).toString(16).padStart(2, '0');
        const gHex = Math.round(p.g * 255).toString(16).padStart(2, '0');
        const bHex = Math.round(p.b * 255).toString(16).padStart(2, '0');
        const rgbHex = `#${rHex}${gHex}${bHex}`;
        if (p.kind === 4) {
          const s = p.size * (1.8 - a * 0.8);
          renderer.drawMesh('quad', {
            billboard: true,
            x: p.x, y: p.y, z: p.z,
            sx: s * 1.9, sz: s * 1.9,
            color: rgbHex, tex: 'smokePuff', roughness: 0.96, metallic: 0, alpha: a * 0.52,
          });
        } else {
          const s = p.size * (0.4 + 0.6 * a);
          renderer.drawMesh(p.kind === 1 ? 'sphere' : 'wedge', {
            x: p.x, y: p.y, z: p.z,
            rx: p.rx, ry: p.ry, rz: p.rz,
            sx: s, sy: s, sz: s,
            color: rgbHex, emissive: rgbHex, emissiveMult: p.kind === 1 ? 1.3 : 0.15, alpha: a,
          });
        }
      }
    };

    const drawWebGLFrame = () => {
      const isNight = variant === 'night';
      const isRain = variant === 'rain';
      const camYaw = clamp(-carVx * 0.015, -0.08, 0.08);
      const yawDrift = Math.PI - clamp(carVx * 0.032, -0.24, 0.24);
      const steerAngle = clamp(-carVx * 0.038, -0.36, 0.36);
      const roll = clamp(carVx * 0.015, -0.22, 0.22);
      const pitch = nosTimer > 0 ? -0.05 : (brakeTimer > 0 ? 0.035 : 0);
      const dmgRatio = 1 - shields / Math.max(1, profile.maxShield);

      renderer.setPostEffects({
        dof: nosTimer > 0 ? 0.52 : 0,
        damage: invulnTimer > 0.72 ? 0.68 : 0,
      });

      renderer.clearPointLights();
      if (renderer.canCastShadows()) {
        if (renderer.beginShadowPass(0, -10, 20)) {
          drawVehicleShadow(renderer, { x: carX, z: 0, yaw: yawDrift, isSuv, isBike });
          for (const e of entities) {
            if (e.z < -30 || e.z > 8) continue;
            const ex = LANE_X[e.lane];
            if (e.kind === 'cop') drawVehicleShadow(renderer, { x: ex, z: e.z, yaw: Math.PI, isSuv: true });
          }
          renderer.endShadowPass();
        }
      }

      if (!renderer.beginFrame(this.camera, timeSec)) return;

      // Dynamic lighting: player headlights, nitro cone, police cruisers
      renderer.addPointLight(carX, 0.95, -4.5, '#f8fafc', isNight ? 1.85 : isRain ? 1.35 : 0.75, isNight ? 16.0 : 12.0);
      if (nosTimer > 0) {
        renderer.addPointLight(carX, 0.7, 2.2, '#00e5c3', 2.4, 9.0);
      }
      const sirenFlip = Math.sin(timeSec * 15) > 0;
      let copLights = 0;
      for (const e of entities) {
        if (e.kind === 'cop' && e.z > -32 && e.z < 6 && copLights < 2) {
          renderer.addPointLight(LANE_X[e.lane], 1.85, e.z, sirenFlip ? '#ef4444' : '#3b82f6', isNight ? 1.85 : 1.35, 12.5);
          copLights++;
        }
      }

      // Flanking Ground & Wet/Dry Asphalt Highway
      renderer.drawMesh('floor', {
        x: 0, y: -0.06, z: -34,
        sx: 140, sy: 1, sz: 130,
        color: isNight ? '#1e271e' : '#4e633d', roughness: 0.92, metallic: 0.01,
      });
      renderer.drawMesh('floor', {
        x: 0, y: 0, z: -28,
        sx: 11.4, sy: 1, sz: 90,
        color: isRain ? '#9aa3b2' : isNight ? '#9ca3af' : '#d4d8de',
        tex: isRain ? 'wetAsphalt' : 'asphalt',
        texTile: 4.0,
        scrollV: -roadTexScroll,
        roughness: isRain ? 0.18 : 0.65,
        metallic: isRain ? 0.16 : 0.04,
      });

      // Sidewalks & Curbs
      for (let side = -1; side <= 1; side += 2) {
        renderer.drawMesh('box', {
          x: side * 8.4, y: 0.14, z: -28,
          sx: 5.4, sy: 0.28, sz: 90,
          color: isNight ? '#585f6b' : '#c7ccd1', roughness: isRain ? 0.35 : 0.85, tex: 'concrete',
        });
        renderer.drawMesh('box', {
          x: side * 5.75, y: 0.17, z: -28,
          sx: 0.28, sy: 0.34, sz: 90,
          color: '#9ca3af', roughness: 0.88, tex: 'concrete',
        });
      }

      // Scrolling Lane Markings, Townhouses, Foliage, Palms, Lamps & Highway Gantries
      for (let i = 0; i < 6; i++) {
        const z = -76 + ((i * 16 + roadOffset) % 96);
        renderer.drawMesh('box', { x: -1.55, y: 0.018, z, sx: 0.14, sy: 0.015, sz: 4.4, color: '#f1f5f9', roughness: 0.72 });
        renderer.drawMesh('box', { x: 1.55, y: 0.018, z, sx: 0.14, sy: 0.015, sz: 4.4, color: '#f1f5f9', roughness: 0.72 });

        drawUrbanBuilding3D(renderer, {
          x: -15.8,
          z,
          w: 11.2,
          h: i % 2 === 0 ? 10.8 : 13.0,
          d: 9.2,
          ry: Math.PI * 0.5,
          style: i % 2 === 0 ? 'plaster' : 'brick',
          color: i % 2 === 0 ? '#dcebe3' : '#dfd2c6',
        });

        drawStreetTree3D(renderer, 11.2, z, 1.1);
        drawStreetTree3D(renderer, 15.8, z - 4.5, 1.24);

        if (i % 2 === 0) {
          renderer.drawMesh('box', { x: -6.1, y: 3.4, z, sx: 0.28, sy: 6.8, sz: 0.28, color: '#94a3b8', roughness: 0.35, metallic: 0.8, tex: 'metal' });
          renderer.drawMesh('box', { x: 6.1, y: 3.4, z, sx: 0.28, sy: 6.8, sz: 0.28, color: '#94a3b8', roughness: 0.35, metallic: 0.8, tex: 'metal' });
          renderer.drawMesh('box', { x: 0, y: 6.55, z, sx: 12.6, sy: 0.26, sz: 0.32, color: '#94a3b8', roughness: 0.35, metallic: 0.8, tex: 'metal' });
          renderer.drawMesh('box', { x: 0, y: 5.95, z: z + 0.18, sx: 5.2, sy: 1.5, sz: 0.12, color: '#f1f5f9', roughness: 0.5 });
          renderer.drawMesh('box', { x: 0, y: 5.95, z: z + 0.21, sx: 4.95, sy: 1.34, sz: 0.1, color: '#ffffff', tex: 'highwaySign', roughness: 0.42 });
        } else {
          drawStreetLamp3D(renderer, -6.2, z, 1, 5.4, isNight ? '#fde68a' : '#e5e7eb');
          drawStreetLamp3D(renderer, 6.2, z, -1, 5.4, isNight ? '#fde68a' : '#e5e7eb');
          drawPalmTree3D(renderer, -9.6, z + 3.5, 1.05, timeSec + i);
        }
      }

      // VCPD Pursuit Chopper overhead tracking car
      const heliX = Math.sin(timeSec * 1.4) * 3.8;
      const heliZ = -14 + Math.cos(timeSec * 0.9) * 4.5;
      drawHelicopter3D(renderer, {
        x: heliX, y: 8.6, z: heliZ,
        yaw: Math.atan2(carX - heliX, -heliZ),
        pitch: 0.14,
        roll: Math.cos(timeSec * 1.4) * 0.12,
        rotorPhase: timeSec * 24,
        searchlightX: isNight || isRain ? carX : null,
        searchlightZ: isNight || isRain ? -1.5 : null,
        sirenPhase: timeSec,
        scale: 0.95,
      });

      // Rain streaks overlay in 3D space
      if (isRain) {
        const dropShift = (timeSec * 24) % 8;
        for (let i = 0; i < rainDrops.length; i++) {
          const rd = rainDrops[i];
          const ry = 8 - ((rd.y + dropShift) % 8);
          renderer.drawMesh('box', {
            x: rd.x + carX * 0.35,
            y: ry,
            z: rd.z,
            rx: 0.12,
            sx: 0.018,
            sy: 0.72,
            sz: 0.018,
            color: '#cbd5e1',
            alpha: 0.32,
          });
        }
      }

      // Entities (VCPD Cruisers, Traffic Cones, Cash Bundles, NOS Canisters)
      for (const e of entities) {
        const ex = LANE_X[e.lane];
        if (e.kind === 'cop') {
          drawVehicle3D(renderer, {
            x: ex, z: e.z, yaw: Math.PI,
            wheelSpin: wheelSpin * 0.72,
            isPolice: true, isSuv: true, sirenPhase: timeSec,
          });
        } else if (e.kind === 'cone') {
          renderer.drawMesh('cone', {
            x: ex, y: 0.45, z: e.z,
            sx: 0.78, sy: 0.9, sz: 0.78,
            color: '#f97316', roughness: 0.45,
          });
          renderer.drawMesh('cyl', {
            x: ex, y: 0.5, z: e.z,
            sx: 0.48, sy: 0.16, sz: 0.48,
            color: '#f8fafc', roughness: 0.35,
          });
        } else if (e.kind === 'nos') {
          const bob = 0.65 + Math.sin(e.spin * 1.4) * 0.12;
          renderer.drawMesh('cyl', {
            x: ex, y: bob, z: e.z, ry: e.spin,
            sx: 0.56, sy: 1.05, sz: 0.56,
            color: '#06b6d4', emissive: '#00e5c3', emissiveMult: 0.55, roughness: 0.2, metallic: 0.88,
          });
        } else {
          // Cash stack bundle
          const bob = 0.55 + Math.sin(e.spin * 1.5) * 0.12;
          renderer.drawMesh('box', {
            x: ex, y: bob, z: e.z, ry: e.spin,
            sx: 0.92, sy: 0.54, sz: 0.65,
            color: '#ffffff', tex: 'cash', roughness: 0.65,
          });
        }
      }

      // Player Getaway Vehicle
      const blinkHide = invulnTimer > 0 && Math.floor(timeSec * 16) % 2 === 0;
      if (!blinkHide) {
        const [c1, c2] = profile.colors || ['#ff4d8d', '#00e5c3'];
        drawVehicle3D(renderer, {
          x: carX,
          y: sub === 'boat' ? Math.sin(timeSec * 6) * 0.06 : 0,
          z: 0,
          yaw: yawDrift + camYaw * 0.15,
          roll,
          pitch,
          wheelSpin: -wheelSpin,
          steerAngle,
          bodyColor: c1,
          glowColor: c2,
          isSuv,
          isBike,
          brakeLight: brakeTimer > 0 || invulnTimer > 0.7,
          damageRatio: dmgRatio,
        });

        if (nosTimer > 0) {
          const flLen = 1.2 + Math.sin(timeSec * 45) * 0.25;
          const offsets = isBike ? [0] : [-0.42, 0.42];
          for (const sx of offsets) {
            renderer.drawMesh('cone', {
              x: carX + sx, y: isBike ? 0.45 : 0.34, z: (isBike ? 1.25 : 2.15) + flLen * 0.4,
              rx: Math.PI * 0.5,
              sx: 0.22, sy: flLen, sz: 0.22,
              color: '#e0f2fe', emissive: '#00e5c3', emissiveMult: 1.85, alpha: 0.86,
            });
          }
        }
      }

      renderParticles3D();

      renderer.beginGlowPass();
      if (nosTimer > 0 && !blinkHide) {
        renderer.drawGlowSprite(carX - 0.38, 0.38, 2.2, 1.5, '#00e5c3', 0.85);
        renderer.drawGlowSprite(carX + 0.38, 0.38, 2.2, 1.5, '#ff4d8d', 0.85);
      } else if (profile.underglow && !blinkHide) {
        renderer.drawGlowSprite(carX, 0.12, 0.1, 2.2, profile.underglow, 0.28);
      }
      renderer.endGlowPass();
      renderer.endFrame();
    };

    const draw2DFallbackFrame = (now) => {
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

      const skyGrad = ctx2d.createLinearGradient(0, 0, 0, horizonY + 12);
      skyGrad.addColorStop(0, biome.sky);
      skyGrad.addColorStop(1, biome.fog);
      ctx2d.fillStyle = skyGrad;
      ctx2d.fillRect(0, 0, w, horizonY + 12);

      const sunR = Math.min(w, h) * 0.145;
      const sunX = w * 0.5 - camX * 2.5;
      const sunY = horizonY - sunR * 0.25;
      ctx2d.fillStyle = biome.sunColor;
      ctx2d.beginPath();
      ctx2d.arc(sunX, sunY, sunR, 0, Math.PI * 2);
      ctx2d.fill();

      ctx2d.fillStyle = biome.skylineTint;
      for (const b of buildings2d) {
        const p = project(b.x, 0, b.z);
        if (!p) continue;
        const bw = b.w * p.scale;
        const bh = b.h * p.scale;
        ctx2d.fillRect(p.x - bw / 2, p.y - bh, bw, bh);
      }

      ctx2d.fillStyle = '#090b16';
      ctx2d.fillRect(0, horizonY, w, h - horizonY);

      const farL = project(-ROAD_HALF_W, 0, -88);
      const farR = project(ROAD_HALF_W, 0, -88);
      const nearL = project(-ROAD_HALF_W, 0, 5.2);
      const nearR = project(ROAD_HALF_W, 0, 5.2);
      if (farL && farR && nearL && nearR) {
        ctx2d.beginPath();
        ctx2d.moveTo(farL.x, farL.y);
        ctx2d.lineTo(farR.x, farR.y);
        ctx2d.lineTo(nearR.x, nearR.y);
        ctx2d.lineTo(nearL.x, nearL.y);
        ctx2d.closePath();
        ctx2d.fillStyle = biome.roadBase;
        ctx2d.fill();
      }

      const sorted = [...entities].sort((a, b) => a.z - b.z);
      const flashBlue = Math.floor(now / 120) % 2 === 0;
      for (const en of sorted) {
        const wx = LANE_X[en.lane];
        const p = project(wx, 0, en.z);
        if (!p) continue;
        const s = p.scale;
        if (en.kind === 'cash') {
          ctx2d.fillStyle = '#2ee59d';
          ctx2d.fillRect(p.x - 0.35 * s, p.y - 0.7 * s, 0.7 * s, 0.7 * s);
        } else if (en.kind === 'nos') {
          ctx2d.fillStyle = '#00e5c3';
          ctx2d.fillRect(p.x - 0.25 * s, p.y - 0.8 * s, 0.5 * s, 0.8 * s);
        } else if (en.kind === 'cone') {
          ctx2d.fillStyle = '#fb923c';
          ctx2d.fillRect(p.x - 0.3 * s, p.y - 0.7 * s, 0.6 * s, 0.7 * s);
        } else {
          ctx2d.fillStyle = '#0f172a';
          ctx2d.fillRect(p.x - 0.7 * s, p.y - 0.6 * s, 1.4 * s, 0.6 * s);
          ctx2d.fillStyle = flashBlue ? '#ef4444' : '#3b82f6';
          ctx2d.fillRect(p.x - 0.4 * s, p.y - 0.85 * s, 0.8 * s, 0.16 * s);
        }
      }

      for (const sp of sparks) {
        const p = project(sp.x, sp.y, sp.z);
        if (!p) continue;
        const sr = Math.max(2, 0.16 * p.scale);
        ctx2d.fillStyle = sp.color;
        ctx2d.fillRect(p.x - sr / 2, p.y - sr / 2, sr, sr);
      }

      const blinkHide = invulnTimer > 0 && Math.floor(now / 70) % 2 === 0;
      if (!blinkHide) {
        const pCar = project(carX, 0, 0);
        if (pCar) {
          const s = pCar.scale;
          const [c1] = profile.colors || ['#ff4d8d'];
          ctx2d.fillStyle = c1;
          ctx2d.fillRect(pCar.x - 0.7 * s, pCar.y - 0.6 * s, 1.4 * s, 0.6 * s);
        }
      }
    };

    let lastTs = performance.now();
    const frame = (now) => {
      if (this.closed) return;
      const deltaMs = now - lastTs;
      const dt = Math.min(0.05, Math.max(0.005, deltaMs / 1000));
      lastTs = now;

      if (renderer.supported) {
        renderer.recordFrameTime(deltaMs);
      }

      if (!finished) {
        timeSec += dt;
        timeLeft -= dt;
        if (invulnTimer > 0) invulnTimer = Math.max(0, invulnTimer - dt);
        if (nosTimer > 0) nosTimer = Math.max(0, nosTimer - dt);
        if (brakeTimer > 0) brakeTimer = Math.max(0, brakeTimer - dt);
        if (shakeTimer > 0) shakeTimer = Math.max(0, shakeTimer - dt);
        if (sirenCooldown > 0) sirenCooldown = Math.max(0, sirenCooldown - dt);

        const speedMult = (nosTimer > 0 ? 1.62 : brakeTimer > 0 ? 0.72 : 1.0) * (track.trafficSpeed || 1.0);
        const unitsPerSec = 32 * speedMult;
        roadOffset = (roadOffset + unitsPerSec * dt) % 96;
        roadTexScroll = (roadTexScroll + unitsPerSec * dt * 0.12) % 1;
        wheelSpin += unitsPerSec * dt * 1.8;

        const targetX = LANE_X[lane];
        const prevX = carX;
        carX += (targetX - carX) * Math.min(1, dt * 13 * profile.handling);
        carVx = (carX - prevX) / dt;

        if (renderer.supported && this.particles && Math.abs(carVx) > 2.8 && Math.random() < 0.5) {
          this.particles.spawnSmoke(carX, 0.14, 1.35, '#9ca3af', 1, { speed: 1.3, size: 0.3, life: 0.36 });
        }

        const targetFov = nosTimer > 0 ? 1 : 0;
        fovBoost += (targetFov - fovBoost) * Math.min(1, dt * 8);

        if (renderer.supported && this.camera) {
          this.camera.fov = (58 + fovBoost * 10) * (Math.PI / 180);
          this.camera.follow(carX * 0.45, 1.25, 0, 0, 3.25, 8.2, dt, 10);
        }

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
            if (distX > 1.35 && distX < 3.4) {
              en.passedNearMiss = true;
              nearMisses++;
              nosEnergy = Math.min(100, nosEnergy + 28);
              spawnPopup('NEAR MISS!', '#fbbf24');
            }
          }

          const hitX = Math.abs(ex - carX) < (renderer.supported ? 1.25 : 1.05);
          const hitZ = Math.abs(en.z) < (renderer.supported ? 2.1 : 1.65);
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
              spawnSparks(ex, 0.7, en.z, true);
              this.camera?.addTrauma(0.28);
              entities.splice(i, 1);
              continue;
            } else if (invulnTimer <= 0) {
              shields--;
              invulnTimer = 1.1;
              shakeTimer = 0.3;
              playCrashHit();
              hapticHeavy();
              renderShields();
              spawnSparks(carX, 0.7, 0, false);
              this.camera?.addTrauma(0.45);
              entities.splice(i, 1);
              if (shields <= 0) {
                endRun(false);
              }
              continue;
            }
          }

          if (en.z > 9.5) {
            entities.splice(i, 1);
          }
        }

        if (renderer.supported && this.particles) {
          this.particles.step(dt);
        } else {
          for (let i = sparks.length - 1; i >= 0; i--) {
            const sp = sparks[i];
            sp.x += sp.vx * dt;
            sp.y += sp.vy * dt;
            sp.z += sp.vz * dt;
            sp.vy -= 14 * dt;
            sp.life -= dt;
            if (sp.life <= 0) sparks.splice(i, 1);
          }
        }

        if (!finished && timeLeft <= 0) {
          endRun(true);
        }
        updateHud();
      }

      if (renderer.supported) drawWebGLFrame();
      else draw2DFallbackFrame(now);

      if (!finished) {
        this.rafId = requestAnimationFrame(frame);
      }
    };

    if (renderer.supported) drawWebGLFrame();
    else draw2DFallbackFrame(lastTs);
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
    if (this.renderer) {
      this.renderer.dispose();
      this.renderer = null;
    }
    this.assetLoader = null;
    this.camera = null;
    this.particles = null;
    if (this.rootEl) {
      this.rootEl.remove();
      this.rootEl = null;
    }
  }
}
