// Fullscreen 3D Heist Coordinator Modal inside #phone-frame
// Orchestrates Stages 2-6, adaptive quality scaling, pause/resume, WebGL context loss, fallback UI, and strict GPU disposal.

import { HEIST_WEAPONS } from './contracts.js';
import {
  HEIST_STAGES,
  createHeistRunState,
  isTerminalStage,
  transitionHeistStage,
} from './stateMachine.js';
import { HeistWebGLRenderer } from './webgl/renderer.js';
import { StageAssetLoader } from './webgl/assetLoader.js';
import { HeistCamera } from './webgl/camera.js';
import { ParticlePool } from './particles.js';
import { HeistInputController } from './input.js';
import { HeistMusicLayer } from './audio.js';
import { InfiltrationStage } from './stages/infiltrationStage.js';
import { VaultStage } from './stages/vaultStage.js';
import { ShootoutStage } from './stages/shootoutStage.js';
import { EscapeStage } from './stages/escapeStage.js';
import { formatMoney } from '../engine/money.js';
import { icon } from '../icons.js';
import { isReducedMotion } from '../motion.js';
import { playFanfare, playTap } from '../audio.js';
import { hapticLight, hapticSuccess } from '../haptics.js';
import { t } from '../data/i18n.js';

export class HeistModal {
  constructor({ phoneFrameEl, fxCanvas, onRunFinish, onAbortNoWebGL, onLowPerf }) {
    this.phoneFrameEl = phoneFrameEl;
    this.fx = fxCanvas;
    this.onRunFinish = onRunFinish;
    this.onAbortNoWebGL = onAbortNoWebGL;
    this.onLowPerf = onLowPerf;

    this.rootEl = null;
    this.renderer = null;
    this.camera = null;
    this.particles = null;
    this.input = null;
    this.music = null;
    this.activeStage = null;
    this.run = null;
    this.rafId = null;
    this.resizeObserver = null;
    this.windowResizeFn = null;
    this.closed = true;
    this.paused = false;
    this.titleCardTimer = 0;
    this.lastFrameMs = 0;
    this.slowAccumMs = 0;
    this.adaptiveDropped = false;
  }

  open({
    contract,
    difficulty = 'standard',
    approach = 'tactical',
    crewIds = [],
    weaponId = 'pistol',
    vehicleItem = null,
    tuning = null,
    gearCostCents = 0,
    aimAssist = true,
    graphicsTier = 'auto',
    bloodMode = 'full',
    lang = 'hr',
  }) {
    this.close();
    this.closed = false;
    this.paused = false;
    this.lang = lang;
    this.contract = contract;
    this.vehicleItem = vehicleItem;
    this.tuning = tuning;
    this.gearCostCents = gearCostCents;
    this.aimAssist = Boolean(aimAssist);
    this.graphicsTier = graphicsTier || 'auto';
    this.bloodMode = bloodMode || 'full';
    this.slowAccumMs = 0;
    this.adaptiveDropped = false;

    this.run = createHeistRunState({
      contract,
      difficulty,
      approach,
      crewIds,
      weaponId,
      vehicleId: vehicleItem?.id || null,
    });

    this.rootEl = document.createElement('div');
    this.rootEl.className = 'heist-modal';
    this.rootEl.setAttribute('role', 'dialog');
    this.rootEl.setAttribute('aria-modal', 'true');
    this.rootEl.innerHTML = `
      <div class="heist-stage" id="heist-stage">
        <canvas class="heist-canvas" id="heist-canvas"></canvas>
        <div class="heist-letterbox heist-letterbox-top" id="heist-lb-top"></div>
        <div class="heist-letterbox heist-letterbox-bot" id="heist-lb-bot"></div>
        <div class="heist-hurt-vignette is-hidden" id="heist-hurt-vignette">
          <div class="heist-dmg-arrow" id="heist-dmg-arrow">▲</div>
        </div>
        <div class="heist-crosshair is-hidden" id="heist-crosshair" aria-hidden="true">
          <span class="heist-ch-tick is-t"></span>
          <span class="heist-ch-tick is-b"></span>
          <span class="heist-ch-tick is-l"></span>
          <span class="heist-ch-tick is-r"></span>
          <span class="heist-ch-dot"></span>
          <span class="heist-ch-hit is-hidden" id="heist-ch-hit">×</span>
        </div>

        <div class="heist-hud" id="heist-hud">
          <div class="heist-hud-top">
            <button type="button" class="btn btn-ghost tactile heist-pause-btn" id="heist-pause-btn" aria-label="Pause">
              ${icon('close', 16)}
            </button>
            <div class="heist-hud-meta">
              <div class="heist-stage-pill" id="heist-stage-pill"></div>
              <div class="heist-objective" id="heist-objective"></div>
            </div>
            <div class="heist-metric-box num">
              <span id="heist-metric-label" style="font-size:10px;opacity:0.75"></span>
              <span id="heist-metric-val" style="font-size:12px;font-weight:700">100%</span>
              <div class="heist-metric-bar-wrap">
                <div class="heist-metric-bar-fill" id="heist-metric-bar"></div>
              </div>
            </div>
          </div>
          <canvas class="heist-minimap is-hidden" id="heist-minimap" width="84" height="84" aria-hidden="true"></canvas>
          <div class="heist-dial-bar is-hidden" id="heist-dial-bar">
            <div class="heist-dial-zone" id="heist-dial-zone"></div>
            <div class="heist-dial-needle" id="heist-dial-needle"></div>
          </div>
          <div class="heist-weapon-bar is-hidden" id="heist-weapon-bar">
            <button type="button" class="chip chip-btn tactile" id="heist-weapon-btn"></button>
            <span class="chip num" id="heist-ammo-pill" style="font-size:11px"></span>
            <button type="button" class="chip chip-btn tactile" id="heist-reload-btn">${t(lang, 'heists.hud.reloadBtn')}</button>
          </div>
        </div>

        <div class="heist-title-card is-hidden" id="heist-title-card">
          <div class="heist-tc-eyebrow" id="heist-tc-eyebrow"></div>
          <div class="heist-tc-title" id="heist-tc-title"></div>
          <div class="heist-tc-sub" id="heist-tc-sub"></div>
        </div>

        <div class="heist-controls" id="heist-controls">
          <div class="heist-left-cluster">
            <div class="heist-stick" id="heist-move-stick" aria-label="Move">
              <div class="heist-stick-knob" id="heist-move-knob"></div>
            </div>
            <div class="heist-steer-pair is-hidden" id="heist-steer-pair">
              <button type="button" class="btn btn-ghost heist-steer-btn" id="heist-steer-l" aria-label="Steer Left">${t(lang, 'heists.hud.steerL')}</button>
              <button type="button" class="btn btn-ghost heist-steer-btn" id="heist-steer-r" aria-label="Steer Right">${t(lang, 'heists.hud.steerR')}</button>
            </div>
          </div>
          <div class="heist-action-col">
            <button type="button" class="btn btn-primary tactile heist-act-btn" id="heist-primary-btn"></button>
            <button type="button" class="btn btn-ghost tactile heist-act-btn" id="heist-special-btn"></button>
          </div>
          <div class="heist-right-cluster">
            <div class="heist-combat-cluster is-hidden" id="heist-combat-cluster">
              <button type="button" class="heist-ads-btn is-hidden" id="heist-ads-btn">${t(lang, 'heists.hud.adsBtn')}</button>
              <button type="button" class="heist-fire-btn is-hidden" id="heist-fire-btn">${t(lang, 'heists.hud.fireBtn')}</button>
            </div>
            <div class="heist-stick is-aim is-hidden" id="heist-aim-stick" aria-label="Aim & Fire">
              <div class="heist-stick-knob" id="heist-aim-knob"></div>
            </div>
          </div>
        </div>

        <div class="heist-overlay-panel is-hidden" id="heist-pause-panel"></div>
        <div class="heist-overlay-panel is-hidden" id="heist-payout-panel"></div>
      </div>
    `;

    this.phoneFrameEl.appendChild(this.rootEl);

    const stageEl = this.rootEl.querySelector('#heist-stage');
    const canvas = this.rootEl.querySelector('#heist-canvas');
    this.dom = {
      stageEl,
      canvas,
      lbTop: this.rootEl.querySelector('#heist-lb-top'),
      lbBot: this.rootEl.querySelector('#heist-lb-bot'),
      hurtVignette: this.rootEl.querySelector('#heist-hurt-vignette'),
      dmgArrow: this.rootEl.querySelector('#heist-dmg-arrow'),
      crosshair: this.rootEl.querySelector('#heist-crosshair'),
      chHit: this.rootEl.querySelector('#heist-ch-hit'),
      stagePill: this.rootEl.querySelector('#heist-stage-pill'),
      objective: this.rootEl.querySelector('#heist-objective'),
      metricLabel: this.rootEl.querySelector('#heist-metric-label'),
      metricVal: this.rootEl.querySelector('#heist-metric-val'),
      metricBar: this.rootEl.querySelector('#heist-metric-bar'),
      minimap: this.rootEl.querySelector('#heist-minimap'),
      dialBar: this.rootEl.querySelector('#heist-dial-bar'),
      dialZone: this.rootEl.querySelector('#heist-dial-zone'),
      dialNeedle: this.rootEl.querySelector('#heist-dial-needle'),
      weaponBar: this.rootEl.querySelector('#heist-weapon-bar'),
      weaponBtn: this.rootEl.querySelector('#heist-weapon-btn'),
      ammoPill: this.rootEl.querySelector('#heist-ammo-pill'),
      reloadBtn: this.rootEl.querySelector('#heist-reload-btn'),
      titleCard: this.rootEl.querySelector('#heist-title-card'),
      tcEyebrow: this.rootEl.querySelector('#heist-tc-eyebrow'),
      tcTitle: this.rootEl.querySelector('#heist-tc-title'),
      tcSub: this.rootEl.querySelector('#heist-tc-sub'),
      moveStick: this.rootEl.querySelector('#heist-move-stick'),
      steerPair: this.rootEl.querySelector('#heist-steer-pair'),
      steerLBtn: this.rootEl.querySelector('#heist-steer-l'),
      steerRBtn: this.rootEl.querySelector('#heist-steer-r'),
      primaryBtn: this.rootEl.querySelector('#heist-primary-btn'),
      specialBtn: this.rootEl.querySelector('#heist-special-btn'),
      combatCluster: this.rootEl.querySelector('#heist-combat-cluster'),
      fireBtn: this.rootEl.querySelector('#heist-fire-btn'),
      adsBtn: this.rootEl.querySelector('#heist-ads-btn'),
      aimStick: this.rootEl.querySelector('#heist-aim-stick'),
      pausePanel: this.rootEl.querySelector('#heist-pause-panel'),
      payoutPanel: this.rootEl.querySelector('#heist-payout-panel'),
    };

    this.renderer = new HeistWebGLRenderer(canvas, {
      qualityMode: this.graphicsTier,
      onQualityChange: (tier) => {
        if (tier === 'low' && !this.adaptiveDropped) {
          this.adaptiveDropped = true;
          this.particles?.setReducedDensity?.(true);
          if (this.onLowPerf) this.onLowPerf();
        }
      },
      onContextLost: () => this._showPauseOverlay('context_lost'),
      onContextRestored: () => {
        if (!this.closed && this.paused) {
          this.paused = false;
          this.dom.pausePanel?.classList.add('is-hidden');
        }
      },
    });

    if (!this.renderer.supported) {
      this._renderWebGLFallback();
      return;
    }

    const reduced = isReducedMotion();
    this.renderer.setQualityMode(this.graphicsTier, reduced);
    this.assetLoader = new StageAssetLoader(this.renderer);
    this.assetLoader.prepareStage('core');
    this.camera = new HeistCamera();
    this.camera.setReducedMotion(reduced);
    this.particles = new ParticlePool();
    this.particles.setReducedDensity(reduced);
    this.particles.setBloodMode(this.bloodMode);
    this.music = new HeistMusicLayer();
    this.music.start();

    const syncResize = () => {
      if (this.closed || !this.renderer || !stageEl) return;
      const r = stageEl.getBoundingClientRect();
      this.renderer.resize(Math.max(240, r.width), Math.max(240, r.height));
    };
    this.windowResizeFn = syncResize;
    window.addEventListener('resize', syncResize);
    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(syncResize);
      this.resizeObserver.observe(stageEl);
    }
    syncResize();

    this.input = new HeistInputController({
      stageEl,
      moveStickEl: this.dom.moveStick,
      moveKnobEl: this.rootEl.querySelector('#heist-move-knob'),
      aimStickEl: this.dom.aimStick,
      aimKnobEl: this.rootEl.querySelector('#heist-aim-knob'),
      fireBtnEl: this.dom.fireBtn,
      adsBtnEl: this.dom.adsBtn,
      steerLeftBtnEl: this.dom.steerLBtn,
      steerRightBtnEl: this.dom.steerRBtn,
      onAction: (act) => this.activeStage?.onAction?.(act),
      onTapAim: (nx, ny) => this.activeStage?.onTapAim?.(nx, ny),
      onPause: () => {
        if (!this.paused && !isTerminalStage(this.run.stage) && this.run.stage !== HEIST_STAGES.PAYOUT) {
          this.togglePause(true);
        }
      },
    });

    this.rootEl.querySelector('#heist-pause-btn')?.addEventListener('click', () => {
      playTap();
      hapticLight();
      this.togglePause(true);
    });
    // Use pointerdown with preventDefault/stopPropagation so multi-touch actions (Frag while strafing, Cover, Reload, Swap) fire reliably
    this.dom.primaryBtn?.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      const act = this.activeStage?.getHudState?.().primaryAction || 'primary';
      this.activeStage?.onAction?.(act);
    });
    this.dom.specialBtn?.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      this.activeStage?.onAction?.('special');
    });
    this.dom.weaponBtn?.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      this.activeStage?.onAction?.('cycle_weapon');
    });
    this.dom.reloadBtn?.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      this.activeStage?.onAction?.('reload');
    });

    // Enter initial stage (INFILTRATION or SHOOTOUT if loud)
    const firstStage = approach === 'loud' ? HEIST_STAGES.INFILTRATION : HEIST_STAGES.INFILTRATION;
    this._enterStage(firstStage);

    this.lastFrameMs = performance.now();
    let consecutiveErrors = 0;
    const tick = (nowMs) => {
      if (this.closed) return;
      try {
        const rawDt = Math.min(0.05, Math.max(0.001, (nowMs - this.lastFrameMs) / 1000));
        const frameDeltaMs = nowMs - this.lastFrameMs;
        this.lastFrameMs = nowMs;

        // Hysteresis-based quality monitor
        if (!this.paused) {
          this.renderer.recordFrameTime(frameDeltaMs);
        }

        if (!this.paused && this.activeStage && !this.renderer.contextLost) {
          const dt = this.camera.stepEffects(rawDt);
          if (this.titleCardTimer > 0) {
            this.titleCardTimer = Math.max(0, this.titleCardTimer - rawDt);
            if (this.titleCardTimer <= 0) {
              this.dom.titleCard?.classList.add('is-hidden');
              this.dom.lbTop?.classList.remove('is-open');
              this.dom.lbBot?.classList.remove('is-open');
            }
          }

          if (dt > 0) {
            const outcome = this.activeStage.update(dt, this.input);
            this.input?.clearFrameLatches?.();
            this.particles.step(dt);
            if (outcome && outcome.done) {
              this._handleStageOutcome(outcome);
            }
          }

          if (this.activeStage) {
            const hudState = this.activeStage.getHudState?.() || {};
            const adsDof = hudState.adsActive ? 0.55 : 0;
            const cardDof = this.titleCardTimer > 0 ? 0.45 : 0;
            const bloodMult = this.bloodMode === 'off' ? 0.0 : this.bloodMode === 'reduced' ? 0.45 : 0.82;
            const damageFx = hudState.hurtPulse ? bloodMult : 0;
            this.renderer.setPostEffects({ dof: Math.max(adsDof, cardDof), damage: damageFx });

            this.renderer.clearPointLights();
            if (this.activeStage.renderShadowCasters && this.renderer.canCastShadows()) {
              const sc = this.activeStage.getShadowCenter?.() || { x: 0, z: 0, span: 20 };
              if (this.renderer.beginShadowPass(sc.x, sc.z, sc.span)) {
                this.activeStage.renderShadowCasters(this.renderer);
                this.renderer.endShadowPass();
              }
            }
            if (this.renderer.beginFrame(this.camera, nowMs * 0.001)) {
              this.activeStage.render(this.renderer);
              this._renderParticles();
              this.renderer.endFrame();
            }
          }
          this._syncHud();
        }
        consecutiveErrors = 0;
      } catch (err) {
        consecutiveErrors += 1;
        console.error('[HeistModal frame error]', err);
        if (consecutiveErrors >= 10 && !this.paused) {
          this.togglePause(true);
        }
      }

      if (!this.closed) {
        this.rafId = requestAnimationFrame(tick);
      }
    };
    this.rafId = requestAnimationFrame(tick);
  }

  _renderParticles() {
    const items = this.particles.items;
    for (let i = 0; i < items.length; i++) {
      const p = items[i];
      if (!p.active) continue;
      const a = Math.max(0, p.life / p.maxLife);
      const rHex = Math.round(p.r * 255).toString(16).padStart(2, '0');
      const gHex = Math.round(p.g * 255).toString(16).padStart(2, '0');
      const bHex = Math.round(p.b * 255).toString(16).padStart(2, '0');
      const rgbHex = `#${rHex}${gHex}${bHex}`;

      if (p.kind === 2) {
        // Directional supersonic bullet tracer streak
        this.renderer.drawMesh('box', {
          x: p.x, y: p.y, z: p.z, ry: p.ry,
          sx: p.size * 0.65, sy: p.size * 0.65, sz: p.length,
          color: rgbHex, emissive: rgbHex, emissiveMult: 1.35, alpha: Math.min(1, a * 1.4),
        });
      } else if (p.kind === 3) {
        // Spinning metallic brass shell casing
        this.renderer.drawMesh('cyl', {
          x: p.x, y: p.y, z: p.z, rx: p.rx, ry: p.ry, rz: p.rz,
          sx: p.size, sy: p.length, sz: p.size,
          color: '#e5b842', roughness: 0.2, metallic: 0.94, alpha: Math.min(1, a * 1.6),
        });
      } else if (p.kind === 4) {
        // Expanding billboarded gunsmoke / concrete dust cloud
        const s = p.size * (1.8 - a * 0.8);
        this.renderer.drawMesh('quad', {
          billboard: true,
          x: p.x, y: p.y, z: p.z,
          sx: s * 1.9, sz: s * 1.9,
          color: rgbHex, tex: 'smokePuff', roughness: 0.96, metallic: 0, alpha: a * 0.52,
        });
      } else if (p.kind === 5) {
        // Organic soot explosion scorch decal on ground
        this.renderer.drawMesh('quad', {
          x: p.x, y: 0.016, z: p.z, ry: p.ry,
          sx: p.size * 2.0, sz: p.size * 2.0,
          color: '#141312', tex: 'smokePuff', roughness: 0.98, metallic: 0, alpha: Math.min(0.75, a * 0.9),
        });
      } else if (p.kind === 6) {
        // Directional arterial blood streak while airborne -> organic splatter decal on floor
        const onFloor = p.y <= 0.04;
        if (onFloor) {
          this.renderer.drawMesh('quad', {
            x: p.x, y: 0.02, z: p.z, ry: p.ry,
            sx: p.size * 7.5, sz: p.size * 9.5,
            color: '#ffffff', tex: 'bloodDecal', roughness: 0.07, metallic: 0.08, alpha: Math.min(0.92, a * 1.5),
          });
        } else {
          this.renderer.drawMesh('box', {
            x: p.x, y: p.y, z: p.z, ry: p.ry,
            sx: p.size * 0.55, sy: p.size * 0.55, sz: p.length * 1.8,
            color: '#5a060a', roughness: 0.12, metallic: 0.05, alpha: Math.min(0.9, a * 1.3),
          });
        }
      } else if (p.kind === 7) {
        // Expanding coagulated crimson ground blood pool splatter
        const elapsed = p.maxLife - p.life;
        const grow = Math.min(1.0, 0.28 + elapsed * 1.15);
        this.renderer.drawMesh('quad', {
          x: p.x, y: 0.015, z: p.z, ry: p.ry,
          sx: p.size * 2.15 * grow, sz: p.length * 2.15 * grow,
          color: '#ffffff', tex: 'bloodDecal', roughness: 0.05, metallic: 0.1, alpha: Math.min(0.94, a * 2.2),
        });
      } else if (p.kind === 8) {
        // Volumetric arterial blood mist billboard
        const s = p.size * (1.75 - a * 0.75);
        this.renderer.drawMesh('quad', {
          billboard: true,
          x: p.x, y: p.y, z: p.z,
          sx: s * 1.5, sz: s * 1.5,
          color: '#ffffff', tex: 'bloodMist', roughness: 0.9, metallic: 0, alpha: a * 0.65,
        });
      } else if (p.kind === 9) {
        // Bullet impact hole decal on floor or concrete wall
        this.renderer.drawMesh('quad', {
          x: p.x, y: p.y, z: p.z, rx: p.rx, ry: p.ry, rz: p.rz,
          sx: p.size * 2.2, sz: p.length * 2.2,
          color: '#ffffff', tex: 'bulletHole', roughness: 0.92, metallic: 0.05, alpha: Math.min(0.92, a * 2.0),
        });
      } else {
        // Debris chunk (0) or glowing spark (1)
        const meshKey = p.kind === 1 ? 'sphere' : 'wedge';
        this.renderer.drawMesh(meshKey, {
          x: p.x, y: p.y, z: p.z,
          rx: p.rx, ry: p.ry, rz: p.rz,
          sx: p.size * (0.4 + 0.6 * a), sy: p.size * (0.4 + 0.6 * a), sz: p.size * (0.4 + 0.6 * a),
          color: rgbHex,
          emissive: rgbHex,
          emissiveMult: p.kind === 1 ? 1.25 : 0.12,
          roughness: p.kind === 1 ? 0.2 : 0.55,
          metallic: p.kind === 0 ? 0.35 : 0,
          alpha: a,
        });
      }
    }
  }

  _showTitleCard(stageKey) {
    const dur = isReducedMotion() ? 0.85 : 1.45;
    this.titleCardTimer = dur;
    if (this.dom.tcEyebrow) this.dom.tcEyebrow.textContent = t(this.lang, `heists.contracts.${this.contract.baseContractId || this.contract.id}.name`);
    if (this.dom.tcTitle) this.dom.tcTitle.textContent = t(this.lang, `heists.stages.${stageKey}`);
    if (this.dom.tcSub) this.dom.tcSub.textContent = t(this.lang, `heists.stageBrief.${stageKey}`);
    this.dom.titleCard?.classList.remove('is-hidden');
    if (!isReducedMotion()) {
      this.dom.lbTop?.classList.add('is-open');
      this.dom.lbBot?.classList.add('is-open');
    }
  }

  _enterStage(stageName, payload = {}) {
    const tr = transitionHeistStage(this.run, stageName, payload);
    if (!tr.ok) return;

    this.particles.reset();
    this.input?.resetTransient?.();

    if (stageName === HEIST_STAGES.INFILTRATION) {
      this.assetLoader?.prepareStage('infiltration');
      this.activeStage = new InfiltrationStage({
        contract: this.contract, run: this.run, lang: this.lang,
        camera: this.camera, particles: this.particles, music: this.music,
        bloodMode: this.bloodMode,
      });
      this._showTitleCard('INFILTRATION');
    } else if (stageName === HEIST_STAGES.VAULT) {
      this.assetLoader?.prepareStage('vault');
      this.activeStage = new VaultStage({
        contract: this.contract, run: this.run, lang: this.lang,
        camera: this.camera, particles: this.particles, music: this.music,
        bloodMode: this.bloodMode,
      });
      this._showTitleCard('VAULT');
    } else if (stageName === HEIST_STAGES.SHOOTOUT) {
      this.assetLoader?.prepareStage('shootout');
      this.activeStage = new ShootoutStage({
        contract: this.contract, run: this.run, lang: this.lang,
        camera: this.camera, particles: this.particles, music: this.music,
        aimAssist: this.aimAssist, bloodMode: this.bloodMode, reducedMotion: isReducedMotion(),
      });
      this._showTitleCard('SHOOTOUT');
    } else if (stageName === HEIST_STAGES.ESCAPE) {
      this.assetLoader?.prepareStage('escape');
      this.activeStage = new EscapeStage({
        contract: this.contract, run: this.run,
        vehicleItem: this.vehicleItem, tuning: this.tuning,
        lang: this.lang, camera: this.camera, particles: this.particles, music: this.music,
      });
      this._showTitleCard('ESCAPE');
    } else if (stageName === HEIST_STAGES.PAYOUT) {
      this.activeStage = null;
      this._finishAndShowPayout(true);
    }
  }

  _handleStageOutcome(outcome) {
    if (outcome.failed) {
      transitionHeistStage(this.run, HEIST_STAGES.FAILED, { reason: outcome.reason });
      this.activeStage = null;
      this._finishAndShowPayout(false);
      return;
    }
    this._enterStage(outcome.nextStage, outcome);
  }

  _syncHud() {
    if (!this.activeStage) return;
    const h = this.activeStage.getHudState();
    this.input?.setTapToAimEnabled?.(Boolean(h.enableTapAim));
    if (this.dom.stagePill) this.dom.stagePill.textContent = h.stageLabel;
    if (this.dom.objective) this.dom.objective.textContent = h.objectiveText;
    if (this.dom.metricLabel) this.dom.metricLabel.textContent = h.topMetricLabel;
    if (this.dom.metricVal) {
      this.dom.metricVal.textContent = `${h.topMetricPct}%`;
      this.dom.metricVal.className = h.alertDanger ? 'text-neg' : 'text-accent-2';
    }
    if (this.dom.metricBar) {
      const frac = Math.max(0, Math.min(1, (h.topMetricPct || 0) / 100));
      this.dom.metricBar.style.transform = `scaleX(${frac.toFixed(3)})`;
      this.dom.metricBar.classList.toggle('is-danger', Boolean(h.alertDanger));
    }
    this._drawMinimap();
    if (this.dom.primaryBtn) this.dom.primaryBtn.textContent = h.primaryLabel;
    if (this.dom.specialBtn) {
      this.dom.specialBtn.textContent = h.specialLabel;
      this.dom.specialBtn.disabled = Boolean(h.specialDisabled);
    }
    this.dom.moveStick?.classList.toggle('is-hidden', Boolean(h.hideMoveStick));
    this.dom.steerPair?.classList.toggle('is-hidden', !h.showSteerBtns);
    const hasCombatBtns = Boolean(h.showFireBtn || h.showAdsBtn);
    this.dom.combatCluster?.classList.toggle('is-hidden', !hasCombatBtns);
    this.dom.fireBtn?.classList.toggle('is-hidden', !h.showFireBtn);
    this.dom.adsBtn?.classList.toggle('is-hidden', !h.showAdsBtn);
    this.dom.adsBtn?.classList.toggle('is-active', Boolean(h.adsActive));
    if (this.dom.aimStick) {
      this.dom.aimStick.classList.toggle('is-hidden', !(h.showAimStick || h.showLookStick));
      this.dom.aimStick.classList.toggle('is-aim', Boolean(h.showAimStick));
    }
    if (this.dom.crosshair) {
      this.dom.crosshair.classList.toggle('is-hidden', !h.showCrosshair);
      this.dom.crosshair.classList.toggle('is-locked', Boolean(h.crosshairLocked));
      this.dom.crosshair.classList.toggle('is-ads', Boolean(h.adsActive));
      const gap = Math.round((h.crosshairSpread || 0) * 10);
      this.dom.crosshair.style.setProperty('--ch-gap', `${gap}px`);
    }
    if (this.dom.chHit) {
      this.dom.chHit.classList.toggle('is-hidden', !h.hitMarker);
    }
    this.dom.weaponBar?.classList.toggle('is-hidden', !h.showWeaponBar);
    if (h.showWeaponBar && this.dom.weaponBtn && this.dom.ammoPill) {
      this.dom.weaponBtn.textContent = t(this.lang, `heists.weapons.${h.weaponId}`);
      this.dom.ammoPill.textContent = h.ammoText;
    }
    if (this.dom.dialBar) {
      this.dom.dialBar.classList.toggle('is-hidden', !h.vaultDial);
      if (h.vaultDial && this.dom.dialZone && this.dom.dialNeedle) {
        const left = Math.max(0, h.vaultDial.targetPct - h.vaultDial.tolPct);
        const width = Math.min(100 - left, h.vaultDial.tolPct * 2);
        this.dom.dialZone.style.transform = `translate3d(${left}%, 0, 0) scaleX(${(width / 100).toFixed(3)})`;
        this.dom.dialNeedle.style.transform = `translate3d(${h.vaultDial.needlePct * 2.2}px, 0, 0)`;
      }
    }
    if (this.dom.hurtVignette) {
      this.dom.hurtVignette.classList.toggle('is-hidden', !h.hurtPulse);
      if (h.hurtPulse && this.dom.dmgArrow) {
        const deg = Math.round(((h.hurtAngleRad || 0) * 180) / Math.PI);
        this.dom.dmgArrow.style.transform = `rotate(${deg}deg)`;
      }
    }
  }

  _drawMinimap() {
    const mm = this.dom?.minimap;
    const st = this.activeStage;
    if (!mm) return;
    const show = Boolean(st?.player && this.run?.stage !== HEIST_STAGES.ESCAPE);
    mm.classList.toggle('is-hidden', !show);
    if (!show) return;
    const ctx = mm.getContext('2d');
    if (!ctx) return;

    const w = mm.width;
    const h = mm.height;
    const cx = w * 0.5;
    const cy = h * 0.5;
    const rad = cx - 3;
    const scale = rad / 18;
    const px = st.player.x;
    const pz = st.player.z;
    const sy = Math.sin(st.player.yaw || 0);
    const cyYaw = Math.cos(st.player.yaw || 0);

    const toMini = (wx, wz) => {
      const dx = wx - px;
      const dz = wz - pz;
      const rx = -(dx * cyYaw - dz * sy) * scale;
      const rz = -(dx * sy + dz * cyYaw) * scale;
      return [cx + rx, cy + rz];
    };

    ctx.clearRect(0, 0, w, h);
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, rad, 0, Math.PI * 2);
    ctx.clip();

    // Radar sweep background & range circle
    ctx.fillStyle = 'rgba(11, 16, 28, 0.72)';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.22)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(cx, cy, rad * 0.52, 0, Math.PI * 2);
    ctx.stroke();

    // Forward FOV wedge
    ctx.fillStyle = 'rgba(56, 189, 248, 0.14)';
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, rad, -Math.PI * 0.72, -Math.PI * 0.28);
    ctx.closePath();
    ctx.fill();

    // Architectural covers / pillars
    const blocks = st.covers || st.pillars || [];
    ctx.fillStyle = 'rgba(148, 163, 184, 0.45)';
    for (let i = 0; i < blocks.length; i++) {
      const b = blocks[i];
      if (b.hp !== undefined && b.hp <= 0) continue;
      const [mx, my] = toMini(b.x, b.z);
      ctx.fillRect(mx - 2.5, my - 2.5, 5, 5);
    }

    // Objectives (terminal / vaultDoor / sideStash / racks / medkits)
    if (st.terminal && !st.terminalHacked) {
      const [mx, my] = toMini(st.terminal.x, st.terminal.z);
      ctx.fillStyle = '#00e5c3';
      ctx.beginPath();
      ctx.arc(mx, my, 3.6, 0, Math.PI * 2);
      ctx.fill();
    }
    if (st.vaultDoor) {
      const [mx, my] = toMini(st.vaultDoor.x, st.vaultDoor.z);
      ctx.fillStyle = '#00e5c3';
      ctx.fillRect(mx - 4, my - 2.5, 8, 5);
    }
    if (st.sideStash && !st.sideStash.taken) {
      const [mx, my] = toMini(st.sideStash.x, st.sideStash.z);
      ctx.fillStyle = '#fbbf24';
      ctx.beginPath();
      ctx.arc(mx, my, 2.8, 0, Math.PI * 2);
      ctx.fill();
    }
    if (st.racks) {
      ctx.fillStyle = '#fbbf24';
      for (const r of st.racks) {
        if (r.taken) continue;
        const [mx, my] = toMini(r.x, r.z);
        ctx.beginPath();
        ctx.arc(mx, my, 2.6, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    if (st.medkits) {
      ctx.fillStyle = '#2ee59d';
      for (const mk of st.medkits) {
        if (!mk.active) continue;
        const [mx, my] = toMini(mk.x, mk.z);
        ctx.fillRect(mx - 2.2, my - 2.2, 4.4, 4.4);
      }
    }

    // Enemy / Guard / Camera red blips
    if (st.guards) {
      ctx.fillStyle = '#ef4444';
      for (const g of st.guards) {
        if (!g.alive) continue;
        const [mx, my] = toMini(g.x, g.z);
        ctx.beginPath();
        ctx.arc(mx, my, 3.0, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    if (st.cameras) {
      ctx.fillStyle = '#f59e0b';
      for (const c of st.cameras) {
        if (c.disabledTimer > 0) continue;
        const [mx, my] = toMini(c.x, c.z);
        ctx.beginPath();
        ctx.arc(mx, my, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    if (st.enemies) {
      ctx.fillStyle = '#ef4444';
      for (const en of st.enemies) {
        if (!en.alive) continue;
        const [mx, my] = toMini(en.x, en.z);
        ctx.beginPath();
        ctx.arc(mx, my, en.archetypeId === 'apc_boss' ? 4.4 : 2.9, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Player direction arrow at radar center
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(cx, cy - 4.5);
    ctx.lineTo(cx + 3.2, cy + 3.2);
    ctx.lineTo(cx, cy + 1.4);
    ctx.lineTo(cx - 3.2, cy + 3.2);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  togglePause(force = null) {
    if (this.closed) return;
    this.paused = force === null ? !this.paused : Boolean(force);
    if (this.paused) {
      this._showPauseOverlay('paused');
    } else {
      this.dom.pausePanel?.classList.add('is-hidden');
      this.lastFrameMs = performance.now();
    }
  }

  _showPauseOverlay(mode = 'paused') {
    if (!this.dom.pausePanel) return;
    const isLost = mode === 'context_lost';
    this.paused = true;
    this.dom.pausePanel.classList.remove('is-hidden');
    this.dom.pausePanel.innerHTML = `
      <div class="glass-card-raised heist-card-dialog">
        <h2 style="margin:0;font-size:var(--text-xl)">${isLost ? t(this.lang, 'heists.ui.contextLost') : t(this.lang, 'heists.ui.pausedTitle')}</h2>
        <p class="text-muted" style="margin:0;font-size:var(--text-xs)">${isLost ? t(this.lang, 'heists.ui.contextLostSub') : t(this.lang, 'heists.ui.pausedSub')}</p>
        ${!isLost ? `<button type="button" class="btn btn-primary tactile" id="heist-resume-btn">${t(this.lang, 'heists.ui.resumeBtn')}</button>` : ''}
        <button type="button" class="btn btn-danger-outline tactile" id="heist-abort-btn">${t(this.lang, 'heists.ui.abortBtn')}</button>
      </div>
    `;
    this.dom.pausePanel.querySelector('#heist-resume-btn')?.addEventListener('click', () => {
      playTap();
      this.togglePause(false);
    });
    this.dom.pausePanel.querySelector('#heist-abort-btn')?.addEventListener('click', () => {
      playTap();
      transitionHeistStage(this.run, HEIST_STAGES.ABORTED, {});
      this._finishAndShowPayout(false, true);
    });
  }

  _renderWebGLFallback() {
    if (!this.dom.payoutPanel) return;
    this.dom.payoutPanel.classList.remove('is-hidden');
    this.dom.payoutPanel.innerHTML = `
      <div class="glass-card-raised heist-card-dialog">
        <h2 style="margin:0;font-size:var(--text-lg)">${t(this.lang, 'heists.ui.noWebglTitle')}</h2>
        <p class="text-muted" style="margin:0;font-size:var(--text-xs)">${t(this.lang, 'heists.ui.noWebglSub')}</p>
        <button type="button" class="btn btn-primary tactile" id="heist-nowebgl-close">${t(this.lang, 'common.close')}</button>
      </div>
    `;
    this.dom.payoutPanel.querySelector('#heist-nowebgl-close')?.addEventListener('click', () => {
      if (this.onAbortNoWebGL) this.onAbortNoWebGL(this.gearCostCents);
      this.close();
    });
  }

  _finishAndShowPayout(won, aborted = false) {
    this.music?.stop();
    if (won) {
      transitionHeistStage(this.run, HEIST_STAGES.COMPLETED);
      playFanfare();
      hapticSuccess();
    }
    const result = this.onRunFinish
      ? this.onRunFinish({ run: this.run, contract: this.contract, gearCostCents: this.gearCostCents, won, aborted })
      : null;

    if (aborted || !result || !this.dom.payoutPanel) {
      this.close();
      return;
    }

    const p = result.payout;
    const lang = this.lang;
    this.dom.payoutPanel.classList.remove('is-hidden');
    this.dom.payoutPanel.innerHTML = `
      <div class="glass-card-raised heist-card-dialog">
        <div class="heist-rank-badge">${p.tierRank}</div>
        <h2 style="margin:0;font-size:var(--text-xl);color:${won ? 'var(--positive)' : 'var(--negative)'}">
          ${won ? t(lang, 'heists.payout.successTitle') : t(lang, 'heists.payout.failTitle')}
        </h2>
        <div class="heist-breakdown num">
          <div><span>${t(lang, 'heists.payout.grossTake')}</span><span class="text-pos">+${formatMoney(p.grossTakeCents, lang)}</span></div>
          ${p.sideLootCents > 0 ? `<div><span>${t(lang, 'heists.payout.sideLoot')}</span><span class="text-accent-2">+${formatMoney(p.sideLootCents, lang)}</span></div>` : ''}
          ${p.crewCutsCents > 0 ? `<div><span>${t(lang, 'heists.payout.crewCuts')}</span><span class="text-neg">-${formatMoney(p.crewCutsCents, lang)}</span></div>` : ''}
          <div><span>${t(lang, 'heists.payout.gearCost')}</span><span class="text-neg">-${formatMoney(p.gearCostCents, lang)}</span></div>
          ${p.fineCents > 0 ? `<div><span>${t(lang, 'heists.payout.bailFine')}</span><span class="text-neg">-${formatMoney(p.fineCents, lang)}</span></div>` : ''}
          <div class="heist-breakdown-total">
            <span>${t(lang, 'heists.payout.netProfit')}</span>
            <span class="${p.netPayoutCents >= 0 ? 'text-pos' : 'text-neg'}">${formatMoney(p.netPayoutCents, lang, { signed: true })}</span>
          </div>
        </div>
        <div class="text-muted num" style="font-size:11px">
          ${t(lang, 'heists.payout.scoreLine', { score: p.score, combo: this.run.stageMetrics.shootout.maxCombo, ragdolls: this.run.stageMetrics.shootout.ragdollsSpawned })}
        </div>
        ${result.bazaarUnlockedId ? `<div class="chip text-accent-2" style="font-size:11px">${t(lang, 'heists.payout.bazaarUnlocked', { item: t(lang, `items.${result.bazaarUnlockedId}.name`) })}</div>` : ''}
        <button type="button" class="btn btn-primary tactile" id="heist-payout-done-btn">${t(lang, 'common.done')}</button>
      </div>
    `;
    this.dom.payoutPanel.querySelector('#heist-payout-done-btn')?.addEventListener('click', () => {
      playTap();
      this.close();
    });
  }

  close() {
    if (this.closed && !this.rootEl) return;
    this.closed = true;
    this.paused = true;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    if (this.windowResizeFn) {
      window.removeEventListener('resize', this.windowResizeFn);
      this.windowResizeFn = null;
    }
    if (this.resizeObserver) {
      this.resizeObserver.disconnect();
      this.resizeObserver = null;
    }
    this.music?.stop();
    this.music = null;
    this.input?.dispose();
    this.input = null;
    this.renderer?.dispose();
    this.renderer = null;
    this.activeStage = null;
    if (this.rootEl) {
      this.rootEl.remove();
      this.rootEl = null;
    }
  }
}
