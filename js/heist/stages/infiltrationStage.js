// Stage 2: 3D Infiltration — Enclosed Leonida Bank Grand Atrium
// Features: Architectural columns & marble reception desk, ray-clipped occluded vision cones,
// wall-mounted security cameras, smooth angular turning, EMP decoy, silent takedown & terminal breach.

import { HEIST_SPECIALIST_MAP } from '../contracts.js';
import { clamp, dampAngle } from '../webgl/math.js';
import { writeOccludedVisionFan } from '../webgl/meshes.js';
import {
  drawCharacter3D,
  drawCharacterShadow,
  drawFirstPersonViewmodel3D,
  drawPalmTree3D,
  drawSecurityCamera3D,
  drawStreetTree3D,
  drawUrbanBuilding3D,
} from '../webgl/sceneHelpers.js';
import { playAlarmKlaxon, playFootstep, playSafeClick } from '../audio.js';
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
    this.visionRange = 8.6 * visionMult;
    this.alertRateMult = modAlertMult;

    this.player = { x: 0, z: 12, yaw: Math.PI, pitch: 0, speed: 6.2, walkPhase: 0, moving: false };
    this.suspicion = 0;
    this.alarmTriggered = false;
    this.ghost = true;
    this.decoysLeft = 2 + extraDecoys;
    this.activeDecoy = null;
    this.terminalHacked = false;
    this.hackProgress = 0;
    this.guardsNeutralized = 0;
    this.bonusLootTaken = false;
    this.timeSec = 0;
    this.completed = false;
    this.forcedBreach = false;
    this._lastStepIdx = 0;

    this.terminal = { x: 0, z: -10.5 };
    this.sideStash = { x: 8.5, z: -2.0, taken: false };

    // Architectural columns & central marble reception counter
    this.pillars = [
      { x: -4.5, z: 4.5, halfW: 0.95, halfD: 0.95, height: 4.4, isColumn: true },
      { x: 4.5, z: 4.5, halfW: 0.95, halfD: 0.95, height: 4.4, isColumn: true },
      { x: -4.5, z: -4.0, halfW: 0.95, halfD: 0.95, height: 4.4, isColumn: true },
      { x: 4.5, z: -4.0, halfW: 0.95, halfD: 0.95, height: 4.4, isColumn: true },
      { x: 0, z: 0.5, halfW: 1.65, halfD: 0.72, height: 1.22, isDesk: true },
    ];

    this.guards = [
      { id: 1, x: -7, z: 1.5, yaw: 0, targetYaw: 0, wpA: [-7, 7], wpB: [-7, -6], dir: 1, pause: 0, speed: 2.3 * modGuardSpd, alive: true, phase: 0, skinColor: '#e2b293', hairColor: '#1c1917' },
      { id: 2, x: 7, z: -5, yaw: Math.PI, targetYaw: Math.PI, wpA: [7, -7], wpB: [7, 6], dir: 1, pause: 0, speed: 2.5 * modGuardSpd, alive: true, phase: 1.2, skinColor: '#8d5524', hairColor: '#111827' },
      { id: 3, x: -2, z: -7.5, yaw: Math.PI * 0.5, targetYaw: Math.PI * 0.5, wpA: [-6, -7.5], wpB: [6, -7.5], dir: 1, pause: 0, speed: 2.2 * modGuardSpd, alive: true, phase: 2.1, skinColor: '#c68b67', hairColor: '#451a03' },
    ];

    // Bank tellers stationed behind reception counter
    this.tellers = [
      { id: 1, x: -0.85, z: -0.65, yaw: 0, skinColor: '#f1c27d', hairColor: '#451a03', bodyColor: '#1e293b', pantsColor: '#0f172a' },
      { id: 2, x: 0.85, z: -0.65, yaw: 0, skinColor: '#c68b67', hairColor: '#1c1917', bodyColor: '#334155', pantsColor: '#0f172a' },
    ];

    // Bank lobby customers / civilians strolling quietly (freeze & cower if alarm rings)
    this.civilians = [
      { id: 1, x: -1.8, z: 7.4, yaw: Math.PI, wpA: [-1.8, 8.8], wpB: [-1.8, 5.2], dir: 1, speed: 1.15, phase: 0.3, movingNow: false, skinColor: '#e2b293', hairColor: '#78350f', bodyColor: '#3b495e', pantsColor: '#1e293b' },
      { id: 2, x: 1.8, z: 5.8, yaw: Math.PI, wpA: [1.8, 5.2], wpB: [1.8, 8.8], dir: 1, speed: 1.1, phase: 1.7, movingNow: false, skinColor: '#8d5524', hairColor: '#111827', bodyColor: '#574b42', pantsColor: '#334155' },
      { id: 3, x: -8.6, z: 3.8, yaw: 0.2, wpA: [-9.2, 6.2], wpB: [-8.2, 1.2], dir: 1, speed: 1.0, phase: 2.4, movingNow: false, skinColor: '#f1c27d', hairColor: '#1c1917', bodyColor: '#4a5546', pantsColor: '#1f2937' },
      { id: 4, x: 8.6, z: 4.5, yaw: -0.3, wpA: [8.8, 6.5], wpB: [8.2, 2.0], dir: 1, speed: 1.05, phase: 0.9, movingNow: false, skinColor: '#c68b67', hairColor: '#451a03', bodyColor: '#4b5563', pantsColor: '#1e293b' },
    ];

    this.cameras = [
      { x: -10.5, y: 3.4, z: -10.5, baseYaw: 0.75, sweep: 0.65, phase: 0, disabledTimer: 0 },
      { x: 10.5, y: 3.4, z: -10.5, baseYaw: -0.75, sweep: 0.65, phase: 1.8, disabledTimer: 0 },
    ];

    // Pre-allocated scratch buffer for dynamic occluded sight cones (26 segs * 3 verts * 8 floats)
    this.fanScratch = new Float32Array(26 * 3 * 8);

    this.music?.setIntensity(0);
    this.camera.startSweep(
      { x: -1.8, y: 2.35, z: 13.8, tx: 0, ty: 1.5, tz: 2 },
      { x: 0, y: 1.66, z: 12, tx: 0, ty: 1.58, tz: 6, fovDeg: 68 },
      0.8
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

    const steps = 8;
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
    ent.x = clamp(ent.x, -11.4, 11.4);
    ent.z = clamp(ent.z, -11.8, 13.4);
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
      this.decoysLeft--;
      const tx = clamp(this.player.x + Math.sin(this.player.yaw) * 3.5, -10.5, 10.5);
      const tz = clamp(this.player.z + Math.cos(this.player.yaw) * 3.5, -11.0, 12.0);
      this.activeDecoy = { x: tx, z: tz, timer: 5.5 };
      for (const cam of this.cameras) {
        if (Math.hypot(cam.x - tx, cam.z - tz) < 12) cam.disabledTimer = 6.0;
      }
      this.particles.spawnBurst(tx, 0.5, tz, '#00e5c3', 16, { speed: 6, life: 0.45 });
      playSafeClick(true);
      hapticLight();
      return;
    }

    if (action === 'primary') {
      for (const g of this.guards) {
        if (!g.alive) continue;
        const d = Math.hypot(g.x - this.player.x, g.z - this.player.z);
        if (d < 2.25) {
          g.alive = false;
          this.guardsNeutralized++;
          this.particles.spawnBurst(g.x, 1.0, g.z, '#7c5cff', 14, { speed: 5.5, life: 0.35 });
          playSafeClick(true);
          hapticSuccess();
          return;
        }
      }
      if (!this.sideStash.taken && Math.hypot(this.player.x - this.sideStash.x, this.player.z - this.sideStash.z) < 2.3) {
        this.sideStash.taken = true;
        this.bonusLootTaken = true;
        this.particles.spawnBurst(this.sideStash.x, 0.9, this.sideStash.z, '#fbbf24', 18, { speed: 7, life: 0.5 });
        playSafeClick(true);
        hapticSuccess();
      }
    }
  }

  update(dt, input) {
    if (this.completed) return null;
    this.timeSec += dt;

    // Progressive FPS look sensitivity from touch/mouse drag or look stick
    const look = input.consumeLookDelta ? input.consumeLookDelta() : { dx: 0, dy: 0 };
    const sensX = 0.0034 + Math.min(0.0024, Math.abs(look.dx) * 0.00009);
    const sensY = 0.0028 + Math.min(0.0019, Math.abs(look.dy) * 0.00008);
    this.player.yaw -= look.dx * sensX;
    this.player.pitch = clamp(this.player.pitch - look.dy * sensY, -0.52, 0.52);
    if (input.aimActive) {
      this.player.yaw -= (input.aimX || 0) * 2.2 * dt;
      this.player.pitch = clamp(this.player.pitch - (input.aimZ || 0) * 1.5 * dt, -0.52, 0.52);
    }

    // Camera-relative first-person movement
    const mv = input.getMoveVector();
    const mag = Math.hypot(mv.x, mv.z);
    if (mag > 0.08) {
      const sy = Math.sin(this.player.yaw);
      const cy = Math.cos(this.player.yaw);
      const fwdAmt = -mv.z;
      const strafeAmt = mv.x;
      let wx = sy * fwdAmt - cy * strafeAmt;
      let wz = cy * fwdAmt + sy * strafeAmt;
      const wLen = Math.hypot(wx, wz) || 1;
      const mScale = Math.min(1, mag);
      wx = (wx / wLen) * mScale;
      wz = (wz / wLen) * mScale;
      this.player.x += wx * this.player.speed * dt;
      this.player.z += wz * this.player.speed * dt;
      this.player.walkPhase += dt * 11;
      this.player.moving = true;
      const stepIdx = Math.floor(this.player.walkPhase / Math.PI);
      if (stepIdx !== this._lastStepIdx) {
        this._lastStepIdx = stepIdx;
        playFootstep('marble');
      }
    } else {
      this.player.moving = false;
    }
    this._resolvePillars(this.player);

    if (!this.sideStash.taken && Math.hypot(this.player.x - this.sideStash.x, this.player.z - this.sideStash.z) < 1.55) {
      this.sideStash.taken = true;
      this.bonusLootTaken = true;
      this.particles.spawnBurst(this.sideStash.x, 0.9, this.sideStash.z, '#fbbf24', 18, { speed: 7, life: 0.5 });
      playSafeClick(true);
      hapticSuccess();
    }

    if (this.activeDecoy) {
      this.activeDecoy.timer -= dt;
      if (this.activeDecoy.timer <= 0) this.activeDecoy = null;
    }

    const distTerm = Math.hypot(this.player.x - this.terminal.x, this.player.z - this.terminal.z);
    if (distTerm < 2.25 && !this.terminalHacked) {
      const rate = input.isFiring() ? 58 : 38;
      this.hackProgress = Math.min(100, this.hackProgress + rate * dt);
      if (this.hackProgress >= 100) {
        this.terminalHacked = true;
        this.particles.spawnBurst(this.terminal.x, 1.3, this.terminal.z, '#00e5c3', 20, { speed: 7, life: 0.5 });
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
    for (const g of this.guards) {
      if (!g.alive) continue;
      if (this.activeDecoy && Math.hypot(g.x - this.activeDecoy.x, g.z - this.activeDecoy.z) < 11) {
        const dx = this.activeDecoy.x - g.x;
        const dz = this.activeDecoy.z - g.z;
        const d = Math.hypot(dx, dz);
        g.targetYaw = Math.atan2(dx, dz);
        g.yaw = dampAngle(g.yaw, g.targetYaw, 8, dt);
        if (d > 1.4) {
          g.x += (dx / d) * g.speed * 0.9 * dt;
          g.z += (dz / d) * g.speed * 0.9 * dt;
          g.phase += dt * 8;
          g.movingNow = true;
        } else {
          g.movingNow = false;
        }
      } else if (g.pause > 0) {
        g.pause -= dt;
        g.movingNow = false;
        g.yaw = dampAngle(g.yaw, g.targetYaw + Math.sin(this.timeSec * 2 + g.id) * 0.45, 5, dt);
      } else {
        const target = g.dir > 0 ? g.wpB : g.wpA;
        const dx = target[0] - g.x;
        const dz = target[1] - g.z;
        const d = Math.hypot(dx, dz);
        if (d < 0.35) {
          g.dir *= -1;
          g.pause = 0.75;
        } else {
          g.x += (dx / d) * g.speed * dt;
          g.z += (dz / d) * g.speed * dt;
          g.targetYaw = Math.atan2(dx, dz);
          g.yaw = dampAngle(g.yaw, g.targetYaw, 9, dt);
          g.phase += dt * 7;
          g.movingNow = true;
        }
      }

      if (this._canSeePlayer(g.x, g.z, g.yaw, this.visionRange, this.visionHalfAngle)) {
        spotted = true;
      }
    }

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

    // Update ambient lobby civilians (stroll until alarm, then freeze & cower)
    for (const c of this.civilians) {
      if (this.alarmTriggered) {
        c.movingNow = false;
        continue;
      }
      const target = c.dir > 0 ? c.wpB : c.wpA;
      const dx = target[0] - c.x;
      const dz = target[1] - c.z;
      const d = Math.hypot(dx, dz);
      if (d < 0.25) {
        c.dir *= -1;
        c.movingNow = false;
      } else {
        c.x += (dx / d) * c.speed * dt;
        c.z += (dz / d) * c.speed * dt;
        c.yaw = dampAngle(c.yaw, Math.atan2(dx, dz), 8, dt);
        c.phase += dt * 5.5;
        c.movingNow = true;
      }
      this._resolvePillars(c, 0.42);
    }

    const bob = this.player.moving ? Math.abs(Math.sin(this.player.walkPhase)) * 0.045 : 0;
    const eyeY = 1.66 + bob;
    if (this.camera.followFirstPerson) {
      this.camera.followFirstPerson(this.player.x, eyeY, this.player.z, this.player.yaw, this.player.pitch, dt, 68, 30);
    } else {
      this.camera.follow(this.player.x, 0.85, this.player.z, 0, 10.0, 10.2, dt, 7.5);
    }
    return null;
  }

  getShadowCenter() {
    return { x: this.player.x * 0.35, z: this.player.z * 0.35, span: 18 };
  }

  renderShadowCasters(renderer) {
    for (const p of this.pillars) {
      renderer.drawShadowMesh(p.isColumn ? 'cyl' : 'box', {
        x: p.x, y: p.height * 0.5, z: p.z,
        sx: p.halfW * 2, sy: p.height, sz: p.halfD * 2,
      });
    }
    renderer.drawShadowMesh('box', { x: this.terminal.x, y: 0.9, z: this.terminal.z, sx: 1.2, sy: 1.8, sz: 0.85 });
    for (const g of this.guards) {
      if (g.alive) drawCharacterShadow(renderer, { x: g.x, z: g.z });
    }
    for (const tl of this.tellers) {
      drawCharacterShadow(renderer, { x: tl.x, z: tl.z, crouching: this.alarmTriggered });
    }
    for (const c of this.civilians) {
      drawCharacterShadow(renderer, { x: c.x, z: c.z, crouching: this.alarmTriggered });
    }
  }

  render(renderer) {
    renderer.setLightingPreset?.('bank_lobby');
    renderer.setAtmosphere('#c6d5e3', 0.008);

    // Sunlit Daylight Interior Fill & Security Lighting
    renderer.addPointLight(this.terminal.x, 2.2, this.terminal.z, this.terminalHacked ? '#22c55e' : '#38bdf8', 0.45, 7.5);
    renderer.addPointLight(0, 4.2, 0.5, '#fffbeb', 0.85, 16.0);
    if (this.activeDecoy) {
      renderer.addPointLight(this.activeDecoy.x, 1.0, this.activeDecoy.z, '#38bdf8', 0.9, 6.5);
    }
    if (this.alarmTriggered) {
      const flash = Math.sin(this.timeSec * 12) > 0;
      renderer.addPointLight(-6, 4.0, -4, flash ? '#dc2626' : '#2563eb', 1.4, 13.0);
      renderer.addPointLight(6, 4.0, 4, flash ? '#2563eb' : '#dc2626', 1.4, 13.0);
    }

    // Warm Travertine Marble Atrium Floor
    renderer.drawMesh('floor', {
      x: 0, y: 0, z: 0.5,
      sx: 25, sy: 1, sz: 27,
      color: '#ded6c8', tex: 'marble', texTile: 2.4, roughness: 0.22, metallic: 0.04, clearcoat: 0.45,
    });

    // Daylight Street Context Outside Bank Glass Curtain Wall
    renderer.drawMesh('floor', {
      x: 0, y: -0.08, z: -23,
      sx: 64, sy: 1, sz: 22,
      color: '#aeb4bc', tex: 'asphalt', texTile: 3.5, roughness: 0.82,
    });
    drawUrbanBuilding3D(renderer, { x: -22, z: -24, w: 13.5, h: 11.5, d: 7.5, ry: 0, style: 'brick', color: '#dfd3c5' });
    drawUrbanBuilding3D(renderer, { x: 0, z: -24.5, w: 14.0, h: 10.8, d: 7.5, ry: 0, style: 'plaster', color: '#e6e8ec' });
    drawUrbanBuilding3D(renderer, { x: 22, z: -24, w: 13.5, h: 12.2, d: 7.5, ry: 0, style: 'plaster', color: '#dde6e0' });
    drawStreetTree3D(renderer, -8.5, -16.2, 1.0);
    drawStreetTree3D(renderer, 8.5, -16.2, 1.0);

    // Bank Atrium Curtain Wall Perimeter & Architectural Mullions
    renderer.drawMesh('box', {
      x: 0, y: 2.3, z: -12.6,
      sx: 24.4, sy: 4.6, sz: 0.14,
      color: '#cbd5e1', roughness: 0.08, metallic: 0.65, alpha: 0.18,
    });
    for (let mx = -12; mx <= 12; mx += 4) {
      renderer.drawMesh('box', {
        x: mx, y: 2.3, z: -12.6,
        sx: 0.24, sy: 4.7, sz: 0.32,
        color: '#2b3240', roughness: 0.38, metallic: 0.72, tex: 'metal',
      });
    }
    // Side walls (limestone wainscoting + clear architectural glazing)
    for (let sx = -1; sx <= 1; sx += 2) {
      renderer.drawMesh('box', {
        x: sx * 12.2, y: 0.75, z: 0.5,
        sx: 0.45, sy: 1.5, sz: 26.5,
        color: '#c9c3b8', roughness: 0.72, metallic: 0.06, tex: 'marble',
      });
      renderer.drawMesh('box', {
        x: sx * 12.2, y: 3.1, z: 0.5,
        sx: 0.14, sy: 3.2, sz: 26.2,
        color: '#cbd5e1', roughness: 0.08, metallic: 0.65, alpha: 0.18,
      });
    }
    // Matte Plaster Coffered Bank Atrium Ceiling + Skylight Panels
    renderer.drawMesh('box', {
      x: 0, y: 4.74, z: 0.5,
      sx: 24.6, sy: 0.24, sz: 26.8,
      color: '#d4cfc5', roughness: 0.78, metallic: 0.04, tex: 'plaster',
    });
    for (const cz of [-8, -2, 4, 10]) {
      renderer.drawMesh('box', {
        x: 0, y: 4.55, z: cz,
        sx: 24.4, sy: 0.28, sz: 0.48,
        color: '#b8b2a6', roughness: 0.75, metallic: 0.06,
      });
      renderer.drawMesh('box', {
        x: 0, y: 4.4, z: cz,
        sx: 7.4, sy: 0.08, sz: 0.36,
        color: '#fffbeb', emissive: '#fef3c7', emissiveMult: 0.35, roughness: 0.2,
      });
    }
    // Brushed Brass Leonida Reserve Emblem & Matte Lobby ATMs + Leather Benches
    renderer.drawMesh('cyl', {
      x: 0, y: 3.35, z: -12.42,
      rx: Math.PI * 0.5,
      sx: 1.35, sy: 0.12, sz: 1.35,
      color: '#c59b42', roughness: 0.26, metallic: 0.88,
    });
    for (const side of [-1, 1]) {
      for (const kz of [-2.2, 2.2]) {
        renderer.drawMesh('box', {
          x: side * 11.7, y: 1.15, z: kz,
          sx: 0.52, sy: 2.1, sz: 1.15,
          color: '#1f2937', roughness: 0.48, metallic: 0.42, tex: 'metal',
        });
        renderer.drawMesh('box', {
          x: side * 11.42, y: 1.38, z: kz,
          sx: 0.06, sy: 0.54, sz: 0.72,
          color: '#1e3a5f', emissive: '#38bdf8', emissiveMult: 0.25, roughness: 0.12,
        });
      }
      // Leather lobby waiting bench
      renderer.drawMesh('box', {
        x: side * 10.6, y: 0.44, z: 7.2,
        sx: 0.95, sy: 0.22, sz: 2.8,
        color: '#2b2420', roughness: 0.62, metallic: 0.06,
      });
      renderer.drawMesh('box', {
        x: side * 10.95, y: 0.78, z: 7.2,
        sx: 0.18, sy: 0.55, sz: 2.8,
        color: '#231d1a', roughness: 0.65,
      });
    }

    // Velvet & Brass VIP Lobby Stanchions flanking the main marble walkway
    for (const side of [-1, 1]) {
      for (const sz of [6.5, 9.5]) {
        renderer.drawMesh('cyl', {
          x: side * 2.8, y: 0.48, z: sz,
          sx: 0.1, sy: 0.96, sz: 0.1,
          color: '#fbbf24', roughness: 0.18, metallic: 0.94,
        });
        renderer.drawMesh('cyl', {
          x: side * 2.8, y: 0.04, z: sz,
          sx: 0.34, sy: 0.08, sz: 0.34,
          color: '#fbbf24', roughness: 0.2, metallic: 0.92,
        });
      }
      renderer.drawMesh('cyl', {
        x: side * 2.8, y: 0.78, z: 8.0,
        rx: Math.PI * 0.5,
        sx: 0.06, sy: 3.0, sz: 0.06,
        color: '#be123c', roughness: 0.75,
      });
    }

    // Tropical Atrium Palm Planters in rear corners
    drawPalmTree3D(renderer, -9.8, 11.2, 0.95, this.timeSec);
    drawPalmTree3D(renderer, 9.8, 11.2, 0.95, this.timeSec + 1.5);

    // Architectural Travertine Columns & Mahogany Reception Counter
    for (const p of this.pillars) {
      if (p.isColumn) {
        renderer.drawMesh('box', {
          x: p.x, y: 0.22, z: p.z,
          sx: p.halfW * 2.15, sy: 0.44, sz: p.halfD * 2.15,
          color: '#2d2926', roughness: 0.35, metallic: 0.25, tex: 'marble',
        });
        renderer.drawMesh('cyl', {
          x: p.x, y: p.height * 0.5, z: p.z,
          sx: p.halfW * 1.85, sy: p.height, sz: p.halfD * 1.85,
          color: '#e2d9c8', roughness: 0.28, metallic: 0.1, tex: 'marble',
        });
        renderer.drawMesh('box', {
          x: p.x, y: p.height - 0.15, z: p.z,
          sx: p.halfW * 2.1, sy: 0.3, sz: p.halfD * 2.1,
          color: '#2d2926', roughness: 0.35, metallic: 0.35,
        });
      } else {
        // Mahogany Bank Reception Counter + Marble Top + Bulletproof Teller Glass & Brass Grilles
        renderer.drawMesh('box', {
          x: p.x, y: 0.56, z: p.z,
          sx: p.halfW * 2, sy: 1.12, sz: p.halfD * 2,
          color: '#b07850', roughness: 0.34, metallic: 0.08, tex: 'wood',
        });
        renderer.drawMesh('box', {
          x: p.x, y: 1.16, z: p.z,
          sx: p.halfW * 2.1, sy: 0.1, sz: p.halfD * 2.12,
          color: '#ebe4d8', roughness: 0.14, metallic: 0.12, tex: 'marble',
        });
        renderer.drawMesh('box', {
          x: p.x, y: 0.62, z: p.z + p.halfD + 0.02,
          sx: p.halfW * 1.6, sy: 0.06, sz: 0.04,
          color: '#d97706', roughness: 0.22, metallic: 0.9,
        });
        // Teller security glass partition & brass dividers
        renderer.drawMesh('box', {
          x: p.x, y: 1.62, z: p.z + 0.18,
          sx: p.halfW * 1.95, sy: 0.82, sz: 0.06,
          color: '#7dd3fc', roughness: 0.05, metallic: 0.85, alpha: 0.28,
        });
        for (const bx of [-1.45, 0, 1.45]) {
          renderer.drawMesh('cyl', {
            x: p.x + bx, y: 1.62, z: p.z + 0.18,
            sx: 0.07, sy: 0.84, sz: 0.07,
            color: '#fbbf24', roughness: 0.2, metallic: 0.94,
          });
        }
        // Two subtle teller terminal monitors & classic brass banker desk lamps
        for (const tx of [-0.85, 0.85]) {
          renderer.drawMesh('box', {
            x: p.x + tx, y: 1.36, z: p.z - 0.25, rx: -0.25,
            sx: 0.48, sy: 0.32, sz: 0.05,
            color: '#1e293b', emissive: '#38bdf8', emissiveMult: 0.25, roughness: 0.15,
          });
          renderer.drawMesh('cyl', {
            x: p.x + tx * 1.45, y: 1.32, z: p.z - 0.1,
            sx: 0.06, sy: 0.24, sz: 0.06,
            color: '#c59b42', roughness: 0.24, metallic: 0.9,
          });
          renderer.drawMesh('box', {
            x: p.x + tx * 1.45, y: 1.45, z: p.z - 0.1,
            sx: 0.22, sy: 0.09, sz: 0.12,
            color: '#166534', emissive: '#fef08a', emissiveMult: 0.35, roughness: 0.22,
          });
        }
      }
    }

    // Encrypted Bank Security Terminal Workstation
    renderer.drawMesh('box', {
      x: this.terminal.x, y: 0.6, z: this.terminal.z,
      sx: 1.4, sy: 1.2, sz: 0.85,
      color: '#1f2937', roughness: 0.42, metallic: 0.58, tex: 'metal',
    });
    const termCol = this.terminalHacked ? '#16a34a' : '#0284c7';
    renderer.drawMesh('box', {
      x: this.terminal.x, y: 1.48, z: this.terminal.z - 0.1, rx: -0.22,
      sx: 1.25, sy: 0.68, sz: 0.08,
      color: termCol, emissive: termCol, emissiveMult: 0.35, roughness: 0.12,
    });

    // Optional Bonus Bullion & Ledger Attaché Briefcase resting statically on Display Stand
    if (!this.sideStash.taken) {
      renderer.drawMesh('box', {
        x: this.sideStash.x, y: 0.32, z: this.sideStash.z,
        sx: 0.95, sy: 0.64, sz: 0.95,
        color: '#2b2623', roughness: 0.55, metallic: 0.25,
      });
      renderer.drawMesh('box', {
        x: this.sideStash.x, y: 0.77, z: this.sideStash.z,
        ry: 0.25,
        sx: 0.64, sy: 0.22, sz: 0.44,
        color: '#c59b42', roughness: 0.28, metallic: 0.85,
      });
    }

    // Patrol Guards + Ray-Clipped Occluded Vision Cones!
    const coneCol = this.alarmTriggered ? '#dc2626' : '#b45309';
    for (const g of this.guards) {
      if (!g.alive) continue;
      drawCharacter3D(renderer, {
        x: g.x, z: g.z, yaw: g.yaw,
        role: 'cop',
        bodyColor: '#1d2432',
        accentColor: coneCol,
        skinColor: g.skinColor,
        hairColor: g.hairColor,
        headgear: 'cap',
        walkPhase: g.phase,
        moving: Boolean(g.movingNow),
        weaponId: 'pistol',
      });
      const nFloats = writeOccludedVisionFan(
        g.x, g.z, g.yaw, this.visionHalfAngle, this.visionRange,
        this.pillars, this.fanScratch, 26
      );
      renderer.drawDynamicFan(this.fanScratch, nFloats, {
        color: coneCol, emissive: coneCol, emissiveMult: 0.15, alpha: 0.14,
      });
    }

    // Bank Tellers behind Reception Desk & Ambient Lobby Civilians
    for (const tl of this.tellers) {
      drawCharacter3D(renderer, {
        x: tl.x, z: tl.z, yaw: tl.yaw,
        role: 'teller',
        bodyColor: tl.bodyColor,
        pantsColor: tl.pantsColor,
        skinColor: tl.skinColor,
        hairColor: tl.hairColor,
        cowering: this.alarmTriggered,
        weaponId: 'none',
      });
    }
    for (const c of this.civilians) {
      drawCharacter3D(renderer, {
        x: c.x, z: c.z, yaw: c.yaw,
        role: 'civilian',
        bodyColor: c.bodyColor,
        pantsColor: c.pantsColor,
        skinColor: c.skinColor,
        hairColor: c.hairColor,
        walkPhase: c.phase,
        moving: c.movingNow,
        cowering: this.alarmTriggered,
        weaponId: 'none',
      });
    }

    // Security Cameras + Ray-Clipped Sight Cones
    for (const cam of this.cameras) {
      const yaw = cam.baseYaw + Math.sin(cam.phase) * cam.sweep;
      drawSecurityCamera3D(renderer, {
        x: cam.x, y: cam.y, z: cam.z, yaw,
        disabled: cam.disabledTimer > 0,
      });
      if (cam.disabledTimer <= 0) {
        const nFloats = writeOccludedVisionFan(
          cam.x, cam.z, yaw, 0.36, 9.2,
          this.pillars, this.fanScratch, 22
        );
        renderer.drawDynamicFan(this.fanScratch, nFloats, {
          color: '#b45309', emissive: '#b45309', emissiveMult: 0.12, alpha: 0.11,
        });
      }
    }

    // Active EMP Decoy Emitter
    if (this.activeDecoy) {
      renderer.drawMesh('cyl', {
        x: this.activeDecoy.x, y: 0.16, z: this.activeDecoy.z, ry: this.timeSec * 2,
        sx: 0.36, sy: 0.24, sz: 0.36,
        color: '#1e293b', emissive: '#0284c7', emissiveMult: 0.45, roughness: 0.35, metallic: 0.75,
      });
      renderer.drawMesh('torus', {
        x: this.activeDecoy.x, y: 0.06, z: this.activeDecoy.z,
        rz: Math.PI * 0.5,
        sx: 0.95 + Math.sin(this.timeSec * 6) * 0.15, sy: 0.95 + Math.sin(this.timeSec * 6) * 0.15, sz: 0.95,
        color: '#0284c7', emissive: '#0284c7', emissiveMult: 0.25, alpha: 0.22,
      });
    }

    // First-person viewmodel (Cyber-Deck tablet when hacking terminal, otherwise suppressed tactical pistol)
    if ((this.camera.cutsceneTimer || 0) <= 0.05) {
      const nearTerm = Math.hypot(this.player.x - this.terminal.x, this.player.z - this.terminal.z) < 2.25;
      const bob = this.player.moving ? Math.abs(Math.sin(this.player.walkPhase)) * 0.045 : 0;
      const ex = this.camera.x !== undefined ? this.camera.x : this.player.x;
      const ey = this.camera.y !== undefined ? this.camera.y : 1.66 + bob;
      const ez = this.camera.z !== undefined ? this.camera.z : this.player.z;
      drawFirstPersonViewmodel3D(renderer, {
        eyeX: ex, eyeY: ey, eyeZ: ez,
        yaw: this.player.yaw,
        pitch: this.player.pitch,
        weaponId: nearTerm ? 'hacking' : 'pistol',
        accentColor: '#38bdf8',
        skinColor: '#e2b293',
        walkPhase: this.player.walkPhase,
        moveAmt: this.player.moving ? 1 : 0,
        timeSec: this.timeSec,
      });
    }

    if (this.activeDecoy) {
      renderer.beginGlowPass();
      renderer.drawGlowSprite(this.activeDecoy.x, 0.45, this.activeDecoy.z, 1.4, '#38bdf8', 0.28);
      renderer.endGlowPass();
    }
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
      showLookStick: true,
      enableTapAim: false,
      showFireBtn: false,
      showAdsBtn: false,
      showCrosshair: true,
      crosshairLocked: nearGuard || nearTerm,
      showWeaponBar: false,
      alertDanger: this.alarmTriggered || this.suspicion >= 65,
    };
  }
}
