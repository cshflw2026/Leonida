// Stage 3: 3D Tactile Vault Breach (Sweeping neon laser grid + safe dial/thermal lock + optional side loot)

import { HEIST_SPECIALIST_MAP } from '../contracts.js';
import { clamp } from '../webgl/math.js';
import { drawCharacter3D, drawNeonSkylineRing } from '../webgl/sceneHelpers.js';
import { playAlarmKlaxon, playSafeClick } from '../audio.js';
import { hapticHeavy, hapticLight, hapticSuccess } from '../../haptics.js';
import { t } from '../../data/i18n.js';

export class VaultStage {
  constructor({ contract, run, lang, camera, particles, music }) {
    this.contract = contract;
    this.run = run;
    this.lang = lang;
    this.camera = camera;
    this.particles = particles;
    this.music = music;

    let zoneMult = 1.0;
    let laserSpeedMult = contract.modifier?.laserSpeedMult || 1.0;
    for (const cid of run.crewIds || []) {
      const p = HEIST_SPECIALIST_MAP[cid]?.perks;
      if (p?.vaultZoneMult) zoneMult *= p.vaultZoneMult;
      if (p?.laserSpeedMult) laserSpeedMult *= p.laserSpeedMult;
    }

    this.sweetTolerance = 0.22 * zoneMult;
    this.laserSpeedMult = laserSpeedMult;

    this.player = { x: 0, z: 9.5, yaw: Math.PI, speed: 6.4, walkPhase: 0, moving: false, invuln: 0 };
    this.vaultDoor = { x: 0, z: -7.2 };

    // 3 rotary safe tumblers unlocked by pressing Primary when dial needle hits sweet spot near the vault
    this.tumblersLocked = 0;
    this.totalTumblers = 3;
    this.dialPhase = 0;
    this.targetAngle = 0.4;
    this.bonusLootCount = 0;
    this.alarmHits = 0;
    this.timeSec = 0;
    this.completed = false;
    this.twistTimer = 0;

    this.racks = [
      { x: -6.2, z: -2.0, taken: false, color: '#00e5c3' },
      { x: 6.2, z: -2.0, taken: false, color: '#fbbf24' },
      { x: -6.2, z: -6.0, taken: false, color: '#ff4d8d' },
      { x: 6.2, z: -6.0, taken: false, color: '#00e5c3' },
    ];

    this.lasers = [
      { z: 4.0, phase: 0, speed: 1.5 * laserSpeedMult, span: 7.5, active: true },
      { z: 0.2, phase: 1.9, speed: -1.8 * laserSpeedMult, span: 7.8, active: true },
      { z: -3.6, phase: 0.8, speed: 2.1 * laserSpeedMult, span: 7.2, active: true },
    ];
    this.laserPauseTimer = 0;

    this.music?.setIntensity(1);
    this.camera.startSweep(
      { x: -8, y: 12, z: 16, tx: 0, ty: 1.5, tz: -6 },
      { x: 0, y: 9.8, z: 16, tx: 0, ty: 1.0, tz: 0 },
      1.2
    );
  }

  onAction(action) {
    if (this.completed || this.twistTimer > 0) return;

    if (action === 'special' && this.laserPauseTimer <= 0) {
      // Tactical laser grid disruptor pulse (2.4s safe crossing)
      this.laserPauseTimer = 2.4;
      this.particles.spawnBurst(this.player.x, 0.8, this.player.z, '#7c5cff', 14, { speed: 6, life: 0.4 });
      playSafeClick(false);
      hapticLight();
      return;
    }

    if (action === 'primary') {
      const distVault = Math.hypot(this.player.x - this.vaultDoor.x, this.player.z - this.vaultDoor.z);
      if (distVault < 3.4) {
        // Test tumbler dial alignment
        const needle = Math.sin(this.dialPhase);
        const diff = Math.abs(needle - this.targetAngle);
        if (diff <= this.sweetTolerance) {
          this.tumblersLocked++;
          this.targetAngle = ((this.tumblersLocked * 0.55) % 1.2) - 0.6;
          this.particles.spawnBurst(this.vaultDoor.x, 1.8, this.vaultDoor.z + 0.8, '#2ee59d', 18, { speed: 7, life: 0.45 });
          playSafeClick(true);
          hapticSuccess();
          this.camera.addTrauma(0.18);
          if (this.tumblersLocked >= this.totalTumblers) {
            // Twist! Vault opens, silent seismic sensor triggers VCPD lockdown
            this.twistTimer = 1.45;
            playAlarmKlaxon();
            this.music?.setIntensity(2);
            this.camera.addTrauma(0.45);
          }
        } else {
          // Missed timing jars drill
          this.alarmHits++;
          this.particles.spawnBurst(this.vaultDoor.x, 1.6, this.vaultDoor.z + 0.8, '#ff4d8d', 10, { speed: 5, life: 0.35 });
          playSafeClick(false);
          hapticHeavy();
          this.camera.addTrauma(0.22);
        }
      }
    }
  }

  update(dt, input) {
    if (this.completed) return null;
    this.timeSec += dt;

    if (this.twistTimer > 0) {
      this.twistTimer -= dt;
      this.camera.follow(this.vaultDoor.x, 1.8, this.vaultDoor.z, 0, 5.5, 9.5, dt, 6);
      if (this.twistTimer <= 0) {
        this.completed = true;
        return {
          done: true,
          nextStage: 'SHOOTOUT',
          metrics: {
            cracked: true,
            bonusLootCount: this.bonusLootCount,
            alarmHits: this.alarmHits,
            timeSec: this.timeSec,
          },
        };
      }
      return null;
    }

    if (this.laserPauseTimer > 0) {
      this.laserPauseTimer = Math.max(0, this.laserPauseTimer - dt);
    }
    if (this.player.invuln > 0) {
      this.player.invuln = Math.max(0, this.player.invuln - dt);
    }

    this.dialPhase += dt * (2.6 + this.tumblersLocked * 0.55) / (this.sweetTolerance / 0.22);

    const mv = input.getMoveVector();
    const mag = Math.hypot(mv.x, mv.z);
    if (mag > 0.08) {
      this.player.x = clamp(this.player.x + mv.x * this.player.speed * dt, -8.5, 8.5);
      this.player.z = clamp(this.player.z + mv.z * this.player.speed * dt, -5.8, 10.5);
      this.player.yaw = Math.atan2(mv.x, mv.z);
      this.player.walkPhase += dt * 11;
      this.player.moving = true;
    } else {
      this.player.moving = false;
    }

    // Optional bonus diamond/bullion racks
    for (const rack of this.racks) {
      if (!rack.taken && Math.hypot(this.player.x - rack.x, this.player.z - rack.z) < 1.6) {
        rack.taken = true;
        this.bonusLootCount++;
        this.particles.spawnBurst(rack.x, 1.0, rack.z, rack.color, 16, { speed: 7, life: 0.45 });
        playSafeClick(true);
        hapticSuccess();
      }
    }

    // Sweeping laser grid collision
    if (this.laserPauseTimer <= 0) {
      for (const lz of this.lasers) {
        lz.phase += dt * lz.speed;
        const beamZ = lz.z + Math.sin(lz.phase) * 1.65;
        if (Math.abs(this.player.z - beamZ) < 0.42 && Math.abs(this.player.x) < lz.span && this.player.invuln <= 0) {
          this.alarmHits++;
          this.player.invuln = 0.85;
          this.player.z = clamp(this.player.z + 1.3, -5.8, 10.5);
          this.particles.spawnBurst(this.player.x, 1.0, this.player.z, '#ff2e55', 14, { speed: 7, life: 0.4 });
          playSafeClick(false);
          hapticHeavy();
          this.camera.addTrauma(0.32);
        }
      }
    }

    this.camera.follow(this.player.x, 0.9, this.player.z, 0, 8.8, 9.6, dt, 8);
    return null;
  }

  render(renderer) {
    const pal = this.contract.palette;
    renderer.setAtmosphere(pal.fog, 0.022);

    // Vault chamber floor & walls
    renderer.drawMesh('floor', {
      x: 0, y: 0, z: 1.5,
      sx: 19, sy: 1, sz: 22,
      color: '#cfd6f6', tex: 'floor', reflective: 0.8,
    });
    drawNeonSkylineRing(renderer, pal, 26);

    // Side reinforced walls
    renderer.drawMesh('box', { x: -9.5, y: 2.5, z: 1.5, sx: 0.8, sy: 5, sz: 22, color: '#14172b', tex: 'metal' });
    renderer.drawMesh('box', { x: 9.5, y: 2.5, z: 1.5, sx: 0.8, sy: 5, sz: 22, color: '#14172b', tex: 'metal' });

    // Vault titanium safe door
    const doorOpenOffset = this.twistTimer > 0 ? (1.45 - this.twistTimer) * 2.1 : 0;
    renderer.drawMesh('box', {
      x: this.vaultDoor.x + doorOpenOffset, y: 2.0, z: this.vaultDoor.z,
      sx: 5.2, sy: 4.0, sz: 0.9,
      color: '#262e4a', emissive: this.twistTimer > 0 ? '#f43f5e' : pal.secondary, emissiveMult: 0.35, tex: 'metal',
    });
    // Rotary dial wheel
    renderer.drawMesh('cyl', {
      x: this.vaultDoor.x + doorOpenOffset, y: 2.0, z: this.vaultDoor.z + 0.52,
      rx: Math.PI * 0.5, ry: this.dialPhase,
      sx: 1.6, sy: 0.25, sz: 1.6,
      color: '#fbbf24', emissive: '#fbbf24', emissiveMult: 0.4,
    });

    // Side loot racks
    for (const rack of this.racks) {
      renderer.drawMesh('box', {
        x: rack.x, y: 0.7, z: rack.z,
        sx: 1.2, sy: 1.4, sz: 0.8,
        color: '#1b1e36', tex: 'metal',
      });
      if (!rack.taken) {
        renderer.drawMesh('box', {
          x: rack.x, y: 1.6 + Math.sin(this.timeSec * 4) * 0.1, z: rack.z,
          ry: this.timeSec * 1.5,
          sx: 0.55, sy: 0.42, sz: 0.45,
          color: rack.color, emissive: rack.color, emissiveMult: 0.85,
        });
      }
    }

    // Sweeping laser beams
    const laserDim = this.laserPauseTimer > 0 ? 0.15 : 1.0;
    for (const lz of this.lasers) {
      const beamZ = lz.z + Math.sin(lz.phase) * 1.65;
      renderer.drawMesh('box', {
        x: 0, y: 1.05, z: beamZ,
        sx: lz.span * 2, sy: 0.08, sz: 0.08,
        color: '#ff2e55', emissive: '#ff2e55', emissiveMult: 1.2 * laserDim, alpha: 0.85 * laserDim,
      });
      renderer.drawMesh('box', {
        x: 0, y: 0.55, z: beamZ,
        sx: lz.span * 2, sy: 0.06, sz: 0.06,
        color: '#ff4d8d', emissive: '#ff4d8d', emissiveMult: 0.9 * laserDim, alpha: 0.75 * laserDim,
      });
    }

    drawCharacter3D(renderer, {
      x: this.player.x, z: this.player.z, yaw: this.player.yaw,
      bodyColor: '#ff4d8d', accentColor: '#00e5c3',
      walkPhase: this.player.walkPhase, moving: this.player.moving,
      flashHit: this.player.invuln > 0 ? 0.5 : 0,
    });

    renderer.beginGlowPass();
    renderer.drawGlowSprite(this.vaultDoor.x, 2.0, this.vaultDoor.z + 0.7, 2.8, this.twistTimer > 0 ? '#f43f5e' : '#00e5c3', 0.55);
    for (const r of this.racks) {
      if (!r.taken) renderer.drawGlowSprite(r.x, 1.6, r.z, 1.5, r.color, 0.55);
    }
    renderer.endGlowPass();
  }

  getHudState() {
    const distVault = Math.hypot(this.player.x - this.vaultDoor.x, this.player.z - this.vaultDoor.z);
    const needle = Math.sin(this.dialPhase);
    const inZone = Math.abs(needle - this.targetAngle) <= this.sweetTolerance;
    const dialPct = Math.round(((needle + 1) * 0.5) * 100);
    const targetPct = Math.round(((this.targetAngle + 1) * 0.5) * 100);

    return {
      stageLabel: t(this.lang, 'heists.stages.VAULT'),
      objectiveText: this.twistTimer > 0
        ? t(this.lang, 'heists.hud.vaultTwist')
        : distVault < 3.4
          ? `${t(this.lang, 'heists.hud.crackTumbler', { cur: this.tumblersLocked, total: this.totalTumblers })} ${inZone ? '●' : ''}`
          : t(this.lang, 'heists.hud.approachVault', { loot: this.bonusLootCount }),
      topMetricLabel: t(this.lang, 'heists.hud.tumblers'),
      topMetricPct: Math.round((this.tumblersLocked / this.totalTumblers) * 100),
      vaultDial: distVault < 3.4 && this.twistTimer <= 0
        ? { needlePct: dialPct, targetPct, tolPct: Math.round(this.sweetTolerance * 50), hit: inZone }
        : null,
      primaryLabel: inZone && distVault < 3.4 ? t(this.lang, 'heists.hud.lockNowBtn') : t(this.lang, 'heists.hud.drillBtn'),
      specialLabel: this.laserPauseTimer > 0 ? `${this.laserPauseTimer.toFixed(1)}s` : t(this.lang, 'heists.hud.jamLasersBtn'),
      specialDisabled: this.laserPauseTimer > 0,
      showAimStick: false,
      showWeaponBar: false,
      alertDanger: this.twistTimer > 0,
    };
  }
}
