// Interactive 60fps HTML5 Canvas Street Escape / Racing Mini-Game inside Phone Shell

import { t } from '../data/i18n.js';
import { formatMoney } from '../engine/money.js';
import { getVehicleRaceProfile } from '../engine/economy.js';
import { icon } from '../icons.js';
import { playCoinChime, playCrashHit, playEngineRev, playNitroBoost, playTap } from '../audio.js';
import { hapticHeavy, hapticLight, hapticSuccess } from '../haptics.js';

export class StreetRaceModal {
  constructor({ phoneFrameEl, fxCanvas, onRunEnd, onReplayRequest }) {
    this.phoneFrameEl = phoneFrameEl;
    this.fx = fxCanvas;
    this.onRunEnd = onRunEnd;
    this.onReplayRequest = onReplayRequest;
    this.rootEl = null;
    this.rafId = null;
    this.keyHandler = null;
    this.closed = true;
  }

  open({ track, vehicleItem = null, lang = 'hr' }) {
    this.close();
    this.closed = false;

    const profile = getVehicleRaceProfile(vehicleItem);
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

      <div class="race-stage">
        <canvas class="race-canvas" id="race-canvas"></canvas>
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

    const canvas = document.getElementById('race-canvas');
    const shieldsEl = document.getElementById('race-shields');
    const cashPill = document.getElementById('race-cash-pill');
    const timerPill = document.getElementById('race-timer-pill');
    const nosFill = document.getElementById('race-nos-fill');
    const nosBtn = document.getElementById('race-nos-btn');
    const summaryEl = document.getElementById('race-summary');

    const ctx = canvas.getContext('2d');
    const dpr = Math.min(2, window.devicePixelRatio || 1);

    const resize = () => {
      if (!canvas) return { w: 360, h: 460 };
      const r = canvas.getBoundingClientRect();
      const w = Math.max(240, Math.round(r.width));
      const h = Math.max(260, Math.round(r.height));
      canvas.width = w * dpr;
      canvas.height = h * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      return { w, h };
    };

    let dims = resize();

    // Game State
    let lane = 1; // 0, 1, 2
    let carX = dims.w / 2;
    let shields = profile.maxShield;
    let invulnTimer = 0;
    let nosTimer = 0;
    let nosEnergy = 35; // 0..100; starts partially charged!
    let timeLeft = track.durationSec;
    let cashPickedCents = 0;
    let nearMisses = 0;
    let roadOffset = 0;
    let spawnCooldown = 0.45;
    let pickupCooldown = 0.65;
    let finished = false;
    let shakeTimer = 0;

    const entities = []; // { kind: 'cop'|'cone'|'cash'|'nos', lane, y, passedNearMiss }
    const popups = []; // { x, y, text, color, life }
    const particles = []; // { x, y, vx, vy, color, life }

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
      if (cashPill) {
        cashPill.textContent = `+${formatMoney(cashPickedCents, lang, { compact: true })}`;
      }
      if (timerPill) {
        timerPill.textContent = `${Math.max(0, timeLeft).toFixed(1)}s`;
      }
      if (nosFill) {
        const pct = nosTimer > 0 ? nosTimer / 2.2 : nosEnergy / 100;
        nosFill.style.transform = `scaleX(${Math.max(0, Math.min(1, pct)).toFixed(3)})`;
        nosFill.classList.toggle('is-active', nosTimer > 0);
      }
      if (nosBtn) {
        nosBtn.disabled = finished || nosTimer > 0 || nosEnergy < 45;
        nosBtn.textContent = nosTimer > 0 ? '⚡ NOS!' : nosEnergy >= 45 ? t(lang, 'assets.race.nosReady') : t(lang, 'assets.race.nosBtn');
      }
    };
    updateHud();

    const steer = (dir) => {
      if (finished) return;
      const next = Math.max(0, Math.min(2, lane + dir));
      if (next !== lane) {
        lane = next;
        playTap();
        hapticLight();
      }
    };

    const triggerNos = () => {
      if (finished || nosTimer > 0 || nosEnergy < 45) return;
      nosTimer = 2.2;
      nosEnergy = 0;
      playNitroBoost();
      hapticSuccess();
      popups.push({ x: carX, y: dims.h - 115, text: 'NOS BOOST!', color: '#00e5c3', life: 0.95 });
    };

    document.getElementById('race-left-btn')?.addEventListener('click', () => steer(-1));
    document.getElementById('race-right-btn')?.addEventListener('click', () => steer(1));
    nosBtn?.addEventListener('click', triggerNos);
    document.getElementById('race-exit-btn')?.addEventListener('click', () => {
      playTap();
      this.close();
    });

    // Touch tap / horizontal swipe on canvas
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
      if (Math.abs(dx) > 26) {
        steer(dx > 0 ? 1 : -1);
      } else if (dy < -36) {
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
            won,
            cashPickedCents,
            nearMisses,
          })
        : { payoutCents: cashPickedCents, heatGain: 0, payoutMult: profile.payoutMult };

      if (won) {
        playCoinChime();
        hapticSuccess();
        if (this.fx && summaryEl) {
          this.fx.burstAtElement(this.rootEl, ['#2ee59d', '#fbbf24', '#00e5c3'], 34);
        }
      } else {
        hapticHeavy();
      }

      if (summaryEl) {
        summaryEl.classList.remove('is-hidden');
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
              <div><span class="text-muted">${t(lang, 'assets.race.heatLabel')}</span><strong class="text-neg">+${result.heatGain || 0}%</strong></div>
            </div>
            <div class="metric-grid-2" style="width:100%;margin-top:var(--sp-1)">
              <button type="button" class="btn btn-ghost tactile" id="race-retry-btn">${t(lang, 'assets.race.retryBtn')}</button>
              <button type="button" class="btn btn-primary tactile" id="race-collect-btn">${t(lang, 'assets.race.collectBtn')}</button>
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
            this.onReplayRequest(track.id, vehicleItem?.id || null);
          } else {
            this.close();
          }
        });
      }
    };

    const getLaneX = (ln, w) => {
      const roadW = Math.min(w - 36, 284);
      const roadLeft = (w - roadW) / 2;
      const laneW = roadW / 3;
      return roadLeft + laneW * ln + laneW / 2;
    };

    let lastTs = performance.now();

    const frame = (now) => {
      if (this.closed) return;
      const dt = Math.min(0.05, Math.max(0.005, (now - lastTs) / 1000));
      lastTs = now;

      if (canvas.clientWidth > 0 && (Math.abs(canvas.clientWidth - dims.w) > 2 || Math.abs(canvas.clientHeight - dims.h) > 2)) {
        dims = resize();
      }

      const { w, h } = dims;
      const roadW = Math.min(w - 36, 284);
      const roadLeft = (w - roadW) / 2;
      const laneW = roadW / 3;
      const carY = h - 78;

      if (!finished) {
        timeLeft -= dt;
        if (invulnTimer > 0) invulnTimer = Math.max(0, invulnTimer - dt);
        if (nosTimer > 0) nosTimer = Math.max(0, nosTimer - dt);
        if (shakeTimer > 0) shakeTimer = Math.max(0, shakeTimer - dt);

        const speedMult = (nosTimer > 0 ? 1.62 : 1.0) * track.trafficSpeed;
        const pxPerSec = 310 * speedMult;
        roadOffset = (roadOffset + pxPerSec * dt) % 48;

        // Smooth lane movement scaled by vehicle handling
        const targetX = getLaneX(lane, w);
        carX += (targetX - carX) * Math.min(1, dt * 15 * profile.handling);

        // Spawn hazards
        spawnCooldown -= dt * speedMult;
        if (spawnCooldown <= 0) {
          spawnCooldown = 0.52 + Math.random() * 0.42;
          const l1 = Math.floor(Math.random() * 3);
          const kind = Math.random() < 0.72 ? 'cop' : 'cone';
          entities.push({ kind, lane: l1, y: -56, passedNearMiss: false });
          // Occasional double lane block at higher difficulty
          if (track.trafficSpeed > 1.15 && Math.random() < 0.36) {
            const l2 = (l1 + 1 + Math.floor(Math.random() * 2)) % 3;
            entities.push({ kind: 'cone', lane: l2, y: -56, passedNearMiss: false });
          }
        }

        // Spawn pickups
        pickupCooldown -= dt * speedMult;
        if (pickupCooldown <= 0) {
          pickupCooldown = 0.68 + Math.random() * 0.55;
          const pLane = Math.floor(Math.random() * 3);
          const blocked = entities.some((en) => en.y < 40 && en.lane === pLane);
          if (!blocked) {
            const kind = Math.random() < 0.22 && nosEnergy < 90 ? 'nos' : 'cash';
            entities.push({ kind, lane: pLane, y: -36, passedNearMiss: false });
          }
        }

        // Update entities & collisions
        for (let i = entities.length - 1; i >= 0; i--) {
          const en = entities[i];
          const entSpeed = en.kind === 'cop' ? pxPerSec * 1.12 : pxPerSec * 0.94;
          en.y += entSpeed * dt;
          const ex = getLaneX(en.lane, w);

          // Near miss check
          if ((en.kind === 'cop' || en.kind === 'cone') && !en.passedNearMiss && en.y > carY - 12 && en.y < carY + 34) {
            if (Math.abs(ex - carX) > laneW * 0.65 && Math.abs(ex - carX) < laneW * 1.35) {
              en.passedNearMiss = true;
              nearMisses++;
              nosEnergy = Math.min(100, nosEnergy + 28);
              popups.push({ x: carX, y: carY - 34, text: 'NEAR MISS!', color: '#fbbf24', life: 0.75 });
            }
          }

          // Collision check
          const hitX = Math.abs(ex - carX) < 25;
          const hitY = Math.abs(en.y - carY) < 34;

          if (hitX && hitY) {
            if (en.kind === 'cash') {
              const val = Math.round(track.cashPickupUnitCents * (nosTimer > 0 ? 2 : 1));
              cashPickedCents += val;
              playCoinChime();
              hapticLight();
              popups.push({
                x: ex,
                y: en.y - 10,
                text: `+${formatMoney(val, lang, { compact: true })}`,
                color: '#2ee59d',
                life: 0.8,
              });
              entities.splice(i, 1);
              continue;
            } else if (en.kind === 'nos') {
              nosEnergy = Math.min(100, nosEnergy + 48);
              playTap();
              hapticLight();
              popups.push({ x: ex, y: en.y - 10, text: '+NOS', color: '#00e5c3', life: 0.8 });
              entities.splice(i, 1);
              continue;
            } else if (nosTimer > 0) {
              // Ramming through during NOS!
              for (let k = 0; k < 10; k++) {
                particles.push({
                  x: ex,
                  y: en.y,
                  vx: (Math.random() - 0.5) * 220,
                  vy: (Math.random() - 0.5) * 220,
                  color: '#00e5c3',
                  life: 0.45,
                });
              }
              entities.splice(i, 1);
              continue;
            } else if (invulnTimer <= 0) {
              shields--;
              invulnTimer = 1.1;
              shakeTimer = 0.3;
              playCrashHit();
              hapticHeavy();
              renderShields();
              for (let k = 0; k < 14; k++) {
                particles.push({
                  x: carX,
                  y: carY,
                  vx: (Math.random() - 0.5) * 240,
                  vy: (Math.random() - 0.5) * 240,
                  color: k % 2 === 0 ? '#ff5c77' : '#fbbf24',
                  life: 0.55,
                });
              }
              entities.splice(i, 1);
              if (shields <= 0) {
                endRun(false);
              }
              continue;
            }
          }

          if (en.y > h + 70) {
            entities.splice(i, 1);
          }
        }

        if (!finished && timeLeft <= 0) {
          endRun(true);
        }

        updateHud();
      }

      // Draw frame
      ctx.save();
      if (shakeTimer > 0) {
        ctx.translate((Math.random() - 0.5) * 8, (Math.random() - 0.5) * 8);
      }

      // Night ocean / roadside backdrop
      ctx.fillStyle = '#070913';
      ctx.fillRect(0, 0, w, h);

      // Neon shoulder palms / posts
      ctx.fillStyle = 'rgba(255, 77, 141, 0.25)';
      for (let py = (roadOffset % 48) - 48; py < h + 48; py += 64) {
        ctx.fillRect(Math.max(4, roadLeft - 14), py, 6, 18);
        ctx.fillRect(Math.min(w - 10, roadLeft + roadW + 8), py, 6, 18);
      }

      // Road asphalt
      ctx.fillStyle = '#121629';
      ctx.fillRect(roadLeft, 0, roadW, h);

      // Neon outer rails
      ctx.fillStyle = nosTimer > 0 ? '#00e5c3' : '#ff4d8d';
      ctx.fillRect(roadLeft, 0, 3, h);
      ctx.fillStyle = nosTimer > 0 ? '#00e5c3' : '#00e5c3';
      ctx.fillRect(roadLeft + roadW - 3, 0, 3, h);

      // Dashed lane dividers
      ctx.fillStyle = 'rgba(255, 255, 255, 0.24)';
      for (let d = (roadOffset % 48) - 48; d < h + 48; d += 48) {
        ctx.fillRect(roadLeft + laneW - 1.5, d, 3, 24);
        ctx.fillRect(roadLeft + laneW * 2 - 1.5, d, 3, 24);
      }

      // Draw entities
      const flashBlue = Math.floor(now / 120) % 2 === 0;
      for (const en of entities) {
        const ex = getLaneX(en.lane, w);
        if (en.kind === 'cash') {
          ctx.fillStyle = '#2ee59d';
          ctx.beginPath();
          ctx.arc(ex, en.y, 13, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#071411';
          ctx.font = 'bold 14px system-ui, sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('$', ex, en.y + 1);
        } else if (en.kind === 'nos') {
          ctx.fillStyle = '#00e5c3';
          ctx.beginPath();
          ctx.roundRect(ex - 11, en.y - 14, 22, 28, 7);
          ctx.fill();
          ctx.fillStyle = '#06131a';
          ctx.font = 'bold 12px system-ui, sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('⚡', ex, en.y + 1);
        } else if (en.kind === 'cone') {
          ctx.fillStyle = '#fb923c';
          ctx.beginPath();
          ctx.moveTo(ex, en.y - 14);
          ctx.lineTo(ex + 13, en.y + 12);
          ctx.lineTo(ex - 13, en.y + 12);
          ctx.closePath();
          ctx.fill();
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(ex - 6, en.y, 12, 4);
        } else if (en.kind === 'cop') {
          // VCPD Cruiser
          ctx.fillStyle = '#0f172a';
          ctx.beginPath();
          ctx.roundRect(ex - 17, en.y - 28, 34, 56, 8);
          ctx.fill();
          ctx.fillStyle = '#f8fafc';
          ctx.fillRect(ex - 15, en.y - 10, 30, 20);
          // Flashing red/blue lightbar
          ctx.fillStyle = flashBlue ? '#ef4444' : '#3b82f6';
          ctx.fillRect(ex - 13, en.y - 4, 13, 6);
          ctx.fillStyle = flashBlue ? '#3b82f6' : '#ef4444';
          ctx.fillRect(ex, en.y - 4, 13, 6);
          // Headlights
          ctx.fillStyle = '#fde68a';
          ctx.fillRect(ex - 13, en.y + 24, 7, 4);
          ctx.fillRect(ex + 6, en.y + 24, 7, 4);
        }
      }

      // Player car (blink slightly during invuln)
      const hideBlink = invulnTimer > 0 && Math.floor(now / 70) % 2 === 0;
      if (!hideBlink) {
        const [c1, c2] = profile.colors;
        // Nitro exhaust flame
        if (nosTimer > 0) {
          ctx.fillStyle = '#00e5c3';
          ctx.beginPath();
          ctx.moveTo(carX - 10, carY + 26);
          ctx.lineTo(carX - 5, carY + 46 + Math.random() * 12);
          ctx.lineTo(carX, carY + 26);
          ctx.fill();
          ctx.beginPath();
          ctx.moveTo(carX, carY + 26);
          ctx.lineTo(carX + 5, carY + 46 + Math.random() * 12);
          ctx.lineTo(carX + 10, carY + 26);
          ctx.fill();
        }
        // Body
        const grad = ctx.createLinearGradient(carX - 18, carY - 30, carX + 18, carY + 30);
        grad.addColorStop(0, c1);
        grad.addColorStop(1, c2);
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.roundRect(carX - 18, carY - 30, 36, 60, 10);
        ctx.fill();
        // Windshield & cabin
        ctx.fillStyle = 'rgba(8, 12, 24, 0.85)';
        ctx.beginPath();
        ctx.roundRect(carX - 13, carY - 14, 26, 22, 5);
        ctx.fill();
        // Headlight beams
        ctx.fillStyle = 'rgba(253, 230, 138, 0.16)';
        ctx.beginPath();
        ctx.moveTo(carX - 15, carY - 30);
        ctx.lineTo(carX - 24, carY - 78);
        ctx.lineTo(carX - 4, carY - 78);
        ctx.closePath();
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(carX + 15, carY - 30);
        ctx.lineTo(carX + 4, carY - 78);
        ctx.lineTo(carX + 24, carY - 78);
        ctx.closePath();
        ctx.fill();
        // Taillights
        ctx.fillStyle = '#ff3b5c';
        ctx.fillRect(carX - 14, carY + 26, 9, 4);
        ctx.fillRect(carX + 5, carY + 26, 9, 4);
      }

      // Particles
      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.life -= dt;
        if (p.life <= 0) {
          particles.splice(i, 1);
          continue;
        }
        ctx.globalAlpha = Math.max(0, p.life * 1.8);
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 3.5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      // Floating popups
      for (let i = popups.length - 1; i >= 0; i--) {
        const pop = popups[i];
        pop.y -= 36 * dt;
        pop.life -= dt;
        if (pop.life <= 0) {
          popups.splice(i, 1);
          continue;
        }
        ctx.globalAlpha = Math.min(1, pop.life * 1.5);
        ctx.fillStyle = pop.color;
        ctx.font = 'bold 13px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(pop.text, pop.x, pop.y);
      }
      ctx.globalAlpha = 1;

      ctx.restore();
      this.rafId = requestAnimationFrame(frame);
    };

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
    if (this.rootEl) {
      this.rootEl.remove();
      this.rootEl = null;
    }
  }
}
