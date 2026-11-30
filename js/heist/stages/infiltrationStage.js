// Stage 2: 3D Infiltration (Guard patrol vision cones, security cameras, EMP decoy, silent takedown, & terminal breach)

import { HEIST_SPECIALIST_MAP } from '../contracts.js';
import { clamp } from '../webgl/math.js';
import { drawCharacter3D, drawNeonSkylineRing } from '../webgl/sceneHelpers.js';
import { playAlarmKlaxon, playSafeClick } from '../audio.js';
import { hapticHeavy, hapticLight, hapticSuccess } from '../../haptics.js';
import { t } from '../../data/i18n.js';

export class InfiltrationStage {
  constructor({ contract, run, lang, camera, particles, music }) {
    this.contract = contract;
    this.run = run;
    this.lang = lang;
    this.camera = camera;
    this.particles = particles;
    this.music = music;

    let visionMult = 1.0;
    let extraDecoys = 0;
    for (const cid of run.crewIds || []) {
      const p = HEIST_SPECIALIST_MAP[cid]?.perks;
      if (p?.visionConeMult) visionMult *= p.visionConeMult;
      if (p?.extraDecoys) extraDecoys += p.extraDecoys;
    }

    const modGuardSpd = contract.modifier?.guardSpeedMult || 1.0;
    const modAlertMult = run.approach === 'stealth' ? 0.82 : run.approach === 'loud' ? 1.25 : 1.0;

    this.visionHalfAngle = 0.44 * visionMult;
    this.visionRange = 8.4 * visionMult;
    this.alertRateMult = modAlertMult;

    this.player = { x: 0, z: 12, yaw: Math.PI, speed: 6.2, walkPhase: 0, moving: false };
    this.suspicion = 0; // 0..100
    this.alarmTriggered = false;
    this.ghost = true;
    this.decoysLeft = 2 + extraDecoys;
    this.activeDecoy = null; // { x, z, timer }
    this.terminalHacked = false;
    this.hackProgress = 0; // 0..100
    this.guardsNeutralized = 0;
    this.bonusLootTaken = false;
    this.timeSec = 0;
    this.completed = false;
    this.forcedBreach = false;

    this.terminal = { x: 0, z: -10.5 };
    this.sideStash = { x: 8.5, z: -2.0, taken: false };

    this.pillars = [
      { x: -4.5, z: 4.5, halfW: 1.1, halfD: 1.1, height: 3.2 },
      { x: 4.5, z: 4.5, halfW: 1.1, halfD: 1.1, height: 3.2 },
      { x: -4.5, z: -4.0, halfW: 1.1, halfD: 1.1, height: 3.2 },
      { x: 4.5, z: -4.0, halfW: 1.1, halfD: 1.1, height: 3.2 },
      { x: 0, z: 0.5, halfW: 1.4, halfD: 0.7, height: 1.4 },
    ];

    this.guards = [
      { id: 1, x: -7, z: 1.5, yaw: 0, wpA: [-7, 7], wpB: [-7, -6], dir: 1, speed: 2.3 * modGuardSpd, alive: true, stunned: 0, phase: 0 },
      { id: 2, x: 7, z: -5, yaw: Math.PI, wpA: [7, -7], wpB: [7, 6], dir: 1, speed: 2.5 * modGuardSpd, alive: true, stunned: 0, phase: 1.2 },
      { id: 3, x: -2, z: -7.5, yaw: Math.PI * 0.5, wpA: [-6, -7.5], wpB: [6, -7.5], dir: 1, speed: 2.2 * modGuardSpd, alive: true, stunned: 0, phase: 2.1 },
    ];

    this.cameras = [
      { x: -10.5, y: 3.2, z: -10.5, baseYaw: 0.75, sweep: 0.65, phase: 0, disabledTimer: 0 },
      { x: 10.5, y: 3.2, z: -10.5, baseYaw: -0.75, sweep: 0.65, phase: 1.8, disabledTimer: 0 },
    ];

    this.music?.setIntensity(0);
    this.camera.startSweep(
      { x: 0, y: 15, z: 22, tx: 0, ty: 1, tz: -4 },
      { x: 0, y: 11.5, z: 20, tx: 0, ty: 0.6, tz: 6 },
      1.3
    );
  }

  _canSeePlayer(ox, oz, oyaw, range, halfAngle) {
    const dx = this.player.x - ox;
    const dz = this.player.z - oz;
    const dist = Math.hypot(dx, dz);
    if (dist > range || dist < 0.05) return false;

    const fx = Math.sin(oyaw);
    const fz = Math.cos(oyaw);
    const dot = (dx / dist) * fx + (dz / dist) * fz;
    if (dot < Math.cos(halfAngle)) return false;

    // Simple pillar occlusion check along ray
    const steps = 6;
    for (let s = 1; s < steps; s++) {
      const u = s / steps;
      const sx = ox + dx * u;
      const sz = oz + dz * u;
      for (let p = 0; p < this.pillars.length; p++) {
        const pil = this.pillars[p];
        if (Math.abs(sx - pil.x) < pil.halfW && Math.abs(sz - pil.z) < pil.halfD) {
          return false;
        }
      }
    }
    return true;
  }

  _resolvePillars(ent, r = 0.45) {
    ent.x = clamp(ent.x, -11.5, 11.5);
    ent.z = clamp(ent.z, -12.0, 13.5);
    for (const p of this.pillars) {
      const minX = p.x - p.halfW - r;
      const maxX = p.x + p.halfW + r;
      const minZ = p.z - p.halfD - r;
      const maxZ = p.z + p.halfD + r;
      if (ent.x > minX && ent.x < maxX && ent.z > minZ && ent.z < maxZ) {
        const dl = ent.x - minX;
        const dr = maxX - ent.x;
        const df = ent.z - minZ;
        const db = maxZ - ent.z;
        const m = Math.min(dl, dr, df, db);
        if (m === dl) ent.x = minX;
        else if (m === dr) ent.x = maxX;
        else if (m === df) ent.z = minZ;
        else ent.z = maxZ;
      }
    }
  }

  onAction(action) {
    if (this.completed) return;
    if (action === 'special' && this.decoysLeft > 0) {
      // Throw EMP decoy at player pos + forward
      this.decoysLeft--;
      const tx = clamp(this.player.x + Math.sin(this.player.yaw) * 3.5, -10.5, 10.5);
      const tz = clamp(this.player.z + Math.cos(this.player.yaw) * 3.5, -11.0, 12.0);
      this.activeDecoy = { x: tx, z: tz, timer: 5.5 };
      for (const cam of this.cameras) {
        if (Math.hypot(cam.x - tx, cam.z - tz) < 12) cam.disabledTimer = 6.0;
      }
      this.particles.spawnBurst(tx, 0.5, tz, '#00e5c3', 14, { speed: 6, life: 0.45 });
      playSafeClick(true);
      hapticLight();
      return;
    }

    if (action === 'primary') {
      // Check silent takedown on nearby guard
      for (const g of this.guards) {
        if (!g.alive) continue;
        const d = Math.hypot(g.x - this.player.x, g.z - this.player.z);
        if (d < 2.25) {
          g.alive = false;
          this.guardsNeutralized++;
          this.particles.spawnBurst(g.x, 1.0, g.z, '#7c5cff', 12, { speed: 5, life: 0.35 });
          playSafeClick(true);
          hapticSuccess();
          return;
        }
      }
      // Grab side loot stash
      if (!this.sideStash.taken && Math.hypot(this.player.x - this.sideStash.x, this.player.z - this.sideStash.z) < 2.3) {
        this.sideStash.taken = true;
        this.bonusLootTaken = true;
        this.particles.spawnBurst(this.sideStash.x, 0.9, this.sideStash.z, '#fbbf24', 16, { speed: 7, life: 0.5 });
        playSafeClick(true);
        hapticSuccess();
      }
    }
  }

  update(dt, input) {
    if (this.completed) return null;
    this.timeSec += dt;

    const mv = input.getMoveVector();
    const mag = Math.hypot(mv.x, mv.z);
    if (mag > 0.08) {
      this.player.x += mv.x * this.player.speed * dt;
      this.player.z += mv.z * this.player.speed * dt;
      this.player.yaw = Math.atan2(mv.x, mv.z);
      this.player.walkPhase += dt * 11;
      this.player.moving = true;
    } else {
      this.player.moving = false;
    }
    this._resolvePillars(this.player);

    // Side loot auto-pickup when walking right over it
    if (!this.sideStash.taken && Math.hypot(this.player.x - this.sideStash.x, this.player.z - this.sideStash.z) < 1.55) {
      this.sideStash.taken = true;
      this.bonusLootTaken = true;
      this.particles.spawnBurst(this.sideStash.x, 0.9, this.sideStash.z, '#fbbf24', 16, { speed: 7, life: 0.5 });
      playSafeClick(true);
      hapticSuccess();
    }

    // Active decoy countdown
    if (this.activeDecoy) {
      this.activeDecoy.timer -= dt;
      if (this.activeDecoy.timer <= 0) this.activeDecoy = null;
    }

    // Security terminal hack when standing near terminal (or tapping/holding primary)
    const distTerm = Math.hypot(this.player.x - this.terminal.x, this.player.z - this.terminal.z);
    if (distTerm < 2.25 && !this.terminalHacked) {
      const rate = input.isFiring() ? 58 : 38;
      this.hackProgress = Math.min(100, this.hackProgress + rate * dt);
      if (this.hackProgress >= 100) {
        this.terminalHacked = true;
        this.particles.spawnBurst(this.terminal.x, 1.3, this.terminal.z, '#00e5c3', 18, { speed: 7, life: 0.5 });
        playSafeClick(true);
        hapticSuccess();
        this.completed = true;
        return {
          done: true,
          nextStage: 'VAULT',
          metrics: {
            ghost: this.ghost && !this.alarmTriggered,
            alarmTriggered: this.alarmTriggered,
            terminalsHacked: 1,
            guardsNeutralized: this.guardsNeutralized,
            timeSec: this.timeSec,
            bonusCents: this.bonusLootTaken ? 180_000 : 0,
          },
        };
      }
    }

    let spotted = false;
    // Update guards
    for (const g of this.guards) {
      if (!g.alive) continue;
      if (this.activeDecoy && Math.hypot(g.x - this.activeDecoy.x, g.z - this.activeDecoy.z) < 11) {
        const dx = this.activeDecoy.x - g.x;
        const dz = this.activeDecoy.z - g.z;
        const d = Math.hypot(dx, dz);
        g.yaw = Math.atan2(dx, dz);
        if (d > 1.4) {
          g.x += (dx / d) * g.speed * 0.9 * dt;
          g.z += (dz / d) * g.speed * 0.9 * dt;
          g.phase += dt * 8;
        }
      } else {
        const target = g.dir > 0 ? g.wpB : g.wpA;
        const dx = target[0] - g.x;
        const dz = target[1] - g.z;
        const d = Math.hypot(dx, dz);
        if (d < 0.35) {
          g.dir *= -1;
        } else {
          g.x += (dx / d) * g.speed * dt;
          g.z += (dz / d) * g.speed * dt;
          g.yaw = Math.atan2(dx, dz);
          g.phase += dt * 7;
        }
      }

      if (this._canSeePlayer(g.x, g.z, g.yaw, this.visionRange, this.visionHalfAngle)) {
        spotted = true;
      }
    }

    // Update security cameras
    for (const cam of this.cameras) {
      if (cam.disabledTimer > 0) {
        cam.disabledTimer = Math.max(0, cam.disabledTimer - dt);
        continue;
      }
      cam.phase += dt * 1.15;
      const yaw = cam.baseYaw + Math.sin(cam.phase) * cam.sweep;
      if (this._canSeePlayer(cam.x, cam.z, yaw, 9.2, 0.36)) {
        spotted = true;
      }
    }

    if (spotted) {
      this.ghost = false;
      this.suspicion = Math.min(100, this.suspicion + 65 * this.alertRateMult * dt);
      if (this.suspicion >= 100 && !this.alarmTriggered) {
        this.alarmTriggered = true;
        playAlarmKlaxon();
        hapticHeavy();
        this.music?.setIntensity(1);
        this.camera.addTrauma(0.35);
      }
    } else {
      this.suspicion = Math.max(0, this.suspicion - 22 * dt);
    }

    this.camera.follow(this.player.x, 0.8, this.player.z, 0, 10.2, 10.5, dt, 7.5);
    return null;
  }

  render(renderer) {
    const pal = this.contract.palette;
    renderer.setAtmosphere(pal.fog, 0.02);

    // Floor & perimeter walls
    renderer.drawMesh('floor', {
      x: 0, y: 0, z: 0,
      sx: 26, sy: 1, sz: 29,
      color: '#d8dcf5', tex: 'floor', reflective: 0.7,
    });
    drawNeonSkylineRing(renderer, pal, 28);

    // Pillars & cover
    for (const p of this.pillars) {
      renderer.drawMesh('box', {
        x: p.x, y: p.height * 0.5, z: p.z,
        sx: p.halfW * 2, sy: p.height, sz: p.halfD * 2,
        color: '#1b1d36', emissive: pal.secondary, emissiveMult: 0.14, tex: 'metal',
      });
    }

    // Security Terminal objective beacon
    renderer.drawMesh('box', {
      x: this.terminal.x, y: 0.85, z: this.terminal.z,
      sx: 1.2, sy: 1.7, sz: 0.8,
      color: '#172038', emissive: this.terminalHacked ? '#2ee59d' : '#00e5c3', emissiveMult: 0.55,
    });

    // Optional bonus stash
    if (!this.sideStash.taken) {
      renderer.drawMesh('box', {
        x: this.sideStash.x, y: 0.55 + Math.sin(this.timeSec * 3.5) * 0.12, z: this.sideStash.z,
        ry: this.timeSec * 1.4,
        sx: 0.72, sy: 0.52, sz: 0.52,
        color: '#fbbf24', emissive: '#fbbf24', emissiveMult: 0.65,
      });
    }

    // Guard patrol characters + vision cones
    for (const g of this.guards) {
      if (!g.alive) continue;
      drawCharacter3D(renderer, {
        x: g.x, z: g.z, yaw: g.yaw,
        bodyColor: '#1f2937',
        accentColor: this.alarmTriggered ? '#f43f5e' : '#ff8a4c',
        walkPhase: g.phase,
        moving: true,
      });
      renderer.drawMesh('visionCone', {
        x: g.x, y: 0.02, z: g.z,
        ry: g.yaw,
        sx: this.visionRange * (this.visionHalfAngle / 0.46),
        sy: 1,
        sz: this.visionRange,
        color: this.alarmTriggered ? '#f43f5e' : '#ff8a4c',
        emissive: this.alarmTriggered ? '#f43f5e' : '#ff8a4c',
        emissiveMult: 0.5,
        alpha: 0.24,
      });
    }

    // Cameras + cones
    for (const cam of this.cameras) {
      const yaw = cam.baseYaw + Math.sin(cam.phase) * cam.sweep;
      renderer.drawMesh('box', {
        x: cam.x, y: cam.y, z: cam.z, ry: yaw,
        sx: 0.45, sy: 0.35, sz: 0.65,
        color: '#0f172a', emissive: cam.disabledTimer > 0 ? '#64748b' : '#ff4d8d', emissiveMult: 0.6,
      });
      if (cam.disabledTimer <= 0) {
        renderer.drawMesh('visionCone', {
          x: cam.x, y: 0.03, z: cam.z, ry: yaw,
          sx: 7.5, sy: 1, sz: 9.2,
          color: '#ff4d8d', emissive: '#ff4d8d', emissiveMult: 0.45, alpha: 0.18,
        });
      }
    }

    // Active EMP decoy
    if (this.activeDecoy) {
      renderer.drawMesh('sphere', {
        x: this.activeDecoy.x, y: 0.35, z: this.activeDecoy.z,
        ry: this.timeSec * 4, sx: 0.45, sy: 0.45, sz: 0.45,
        color: '#00e5c3', emissive: '#00e5c3', emissiveMult: 0.9,
      });
    }

    // Player
    drawCharacter3D(renderer, {
      x: this.player.x, z: this.player.z, yaw: this.player.yaw,
      bodyColor: '#ff4d8d', accentColor: '#00e5c3',
      walkPhase: this.player.walkPhase, moving: this.player.moving,
    });

    // Additive glow sprites
    renderer.beginGlowPass();
    renderer.drawGlowSprite(this.terminal.x, 1.9, this.terminal.z, 2.2, '#00e5c3', 0.65);
    if (!this.sideStash.taken) {
      renderer.drawGlowSprite(this.sideStash.x, 0.85, this.sideStash.z, 1.4, '#fbbf24', 0.6);
    }
    if (this.activeDecoy) {
      renderer.drawGlowSprite(this.activeDecoy.x, 0.6, this.activeDecoy.z, 2.6, '#00e5c3', 0.7);
    }
    renderer.endGlowPass();
  }

  getHudState() {
    const nearGuard = this.guards.some((g) => g.alive && Math.hypot(g.x - this.player.x, g.z - this.player.z) < 2.25);
    const nearTerm = Math.hypot(this.player.x - this.terminal.x, this.player.z - this.terminal.z) < 2.25;
    const objectiveText = nearTerm
      ? `${t(this.lang, 'heists.hud.hackingTerminal')} ${Math.round(this.hackProgress)}%`
      : t(this.lang, 'heists.hud.reachTerminal');

    return {
      stageLabel: t(this.lang, 'heists.stages.INFILTRATION'),
      objectiveText,
      topMetricLabel: this.alarmTriggered ? t(this.lang, 'heists.hud.alarmActive') : t(this.lang, 'heists.hud.suspicion'),
      topMetricPct: this.alarmTriggered ? 100 : Math.round(this.suspicion),
      primaryLabel: nearGuard ? t(this.lang, 'heists.hud.takedownBtn') : t(this.lang, 'heists.hud.hackBtn'),
      specialLabel: `${t(this.lang, 'heists.hud.empBtn')} (${this.decoysLeft})`,
      specialDisabled: this.decoysLeft <= 0,
      showAimStick: false,
      showWeaponBar: false,
      alertDanger: this.alarmTriggered || this.suspicion >= 65,
    };
  }
}
