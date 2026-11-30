// Stage 3: 3D Tactile Vault Breach — Enclosed Subterranean Titanium Bank Vault
// Features: Monumental 3D circular hinged vault door with retracting locking bolts & rotating spoked wheel,
// armored vault ribs, glass bullion/diamond display vitrines, stanchion-mounted sweeping lasers, & real shadows.

import { HEIST_SPECIALIST_MAP } from '../contracts.js';
import { clamp, dampAngle } from '../webgl/math.js';
import {
  drawCharacter3D,
  drawCharacterShadow,
  drawVaultDoor3D,
} from '../webgl/sceneHelpers.js';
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
    this.vaultDoor = { x: 0, z: -7.4 };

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
      { x: -6.2, z: -2.0, taken: false, color: '#00e5c3', kind: 'diamonds' },
      { x: 6.2, z: -2.0, taken: false, color: '#fbbf24', kind: 'gold' },
      { x: -6.2, z: -5.8, taken: false, color: '#ff4d8d', kind: 'diamonds' },
      { x: 6.2, z: -5.8, taken: false, color: '#fbbf24', kind: 'gold' },
    ];

    this.lasers = [
      { z: 4.0, phase: 0, speed: 1.5 * laserSpeedMult, span: 7.8, active: true },
      { z: 0.2, phase: 1.9, speed: -1.8 * laserSpeedMult, span: 7.8, active: true },
      { z: -3.6, phase: 0.8, speed: 2.1 * laserSpeedMult, span: 7.8, active: true },
    ];
    this.laserPauseTimer = 0;

    this.music?.setIntensity(1);
    this.camera.startSweep(
      { x: -6, y: 10.5, z: 15, tx: 0, ty: 1.8, tz: -6 },
      { x: 0, y: 9.2, z: 15.2, tx: 0, ty: 1.0, tz: 0 },
      1.2
    );
  }

  onAction(action) {
    if (this.completed || this.twistTimer > 0) return;

    if (action === 'special' && this.laserPauseTimer <= 0) {
      this.laserPauseTimer = 2.4;
      this.particles.spawnBurst(this.player.x, 0.8, this.player.z, '#7c5cff', 16, { speed: 6.5, life: 0.4 });
      playSafeClick(false);
      hapticLight();
      return;
    }

    if (action === 'primary') {
      const distVault = Math.hypot(this.player.x - this.vaultDoor.x, this.player.z - this.vaultDoor.z);
      if (distVault < 3.5) {
        const needle = Math.sin(this.dialPhase);
        const diff = Math.abs(needle - this.targetAngle);
        if (diff <= this.sweetTolerance) {
          this.tumblersLocked++;
          this.targetAngle = ((this.tumblersLocked * 0.55) % 1.2) - 0.6;
          this.particles.spawnBurst(this.vaultDoor.x, 2.0, this.vaultDoor.z + 0.9, '#2ee59d', 20, { speed: 8, life: 0.48 });
          playSafeClick(true);
          hapticSuccess();
          this.camera.addTrauma(0.18);
          if (this.tumblersLocked >= this.totalTumblers) {
            this.twistTimer = 1.65;
            playAlarmKlaxon();
            this.music?.setIntensity(2);
            this.camera.addTrauma(0.45);
          }
        } else {
          this.alarmHits++;
          this.particles.spawnBurst(this.vaultDoor.x, 1.8, this.vaultDoor.z + 0.9, '#ff4d8d', 12, { speed: 6, life: 0.35 });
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
      this.camera.follow(this.vaultDoor.x, 2.0, this.vaultDoor.z + 1.0, 0, 5.2, 8.8, dt, 6);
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
      this.player.x = clamp(this.player.x + mv.x * this.player.speed * dt, -8.1, 8.1);
      this.player.z = clamp(this.player.z + mv.z * this.player.speed * dt, -5.6, 10.5);
      const targetYaw = Math.atan2(mv.x, mv.z);
      this.player.yaw = dampAngle(this.player.yaw, targetYaw, 14, dt);
      this.player.walkPhase += dt * 11;
      this.player.moving = true;
    } else {
      this.player.moving = false;
    }

    for (const rack of this.racks) {
      if (!rack.taken && Math.hypot(this.player.x - rack.x, this.player.z - rack.z) < 1.65) {
        rack.taken = true;
        this.bonusLootCount++;
        this.particles.spawnBurst(rack.x, 1.1, rack.z, rack.color, 18, { speed: 7, life: 0.45 });
        playSafeClick(true);
        hapticSuccess();
      }
    }

    if (this.laserPauseTimer <= 0) {
      for (const lz of this.lasers) {
        lz.phase += dt * lz.speed;
        const beamZ = lz.z + Math.sin(lz.phase) * 1.65;
        if (Math.abs(this.player.z - beamZ) < 0.42 && Math.abs(this.player.x) < lz.span && this.player.invuln <= 0) {
          this.alarmHits++;
          this.player.invuln = 0.85;
          this.player.z = clamp(this.player.z + 1.3, -5.6, 10.5);
          this.particles.spawnBurst(this.player.x, 1.0, this.player.z, '#ff2e55', 16, { speed: 7.5, life: 0.4 });
          playSafeClick(false);
          hapticHeavy();
          this.camera.addTrauma(0.32);
        }
      }
    }

    this.camera.follow(this.player.x, 0.9, this.player.z, 0, 8.6, 9.4, dt, 8);
    return null;
  }

  getShadowCenter() {
    return { x: 0, z: 1.5, span: 15 };
  }

  renderShadowCasters(renderer) {
    renderer.drawShadowMesh('box', { x: this.vaultDoor.x, y: 2.2, z: this.vaultDoor.z, sx: 5.8, sy: 4.4, sz: 1.3 });
    for (const r of this.racks) {
      renderer.drawShadowMesh('box', { x: r.x, y: 0.75, z: r.z, sx: 1.25, sy: 1.5, sz: 0.95 });
    }
    drawCharacterShadow(renderer, { x: this.player.x, z: this.player.z });
  }

  render(renderer) {
    const pal = this.contract.palette;
    renderer.setAtmosphere(pal.fog, 0.018);

    const doorOpenFrac = this.twistTimer > 0 ? clamp((1.65 - this.twistTimer) / 1.4, 0, 1) : 0;
    const doorAngle = doorOpenFrac * 1.25;

    // Dynamic Point Lights inside vault
    renderer.addPointLight(0, 4.2, 2.0, '#e2e8f0', 1.15, 16.0);
    renderer.addPointLight(this.vaultDoor.x, 2.5, this.vaultDoor.z + 1.5, this.twistTimer > 0 ? '#ff2e55' : '#00e5c3', 2.0, 12.0);
    if (doorOpenFrac > 0.1) {
      renderer.addPointLight(0, 2.4, this.vaultDoor.z - 2.2, '#fbbf24', 2.8 * doorOpenFrac, 12.0);
    }

    // Polished Brushed Vault Floor & Treasury Alcove Floor
    renderer.drawMesh('floor', {
      x: 0, y: 0, z: 0.5,
      sx: 19, sy: 1, sz: 24,
      color: '#cfd8f0', tex: 'floor', texTile: 1.0, roughness: 0.22, metallic: 0.35,
    });

    // Subterranean Reinforced Concrete & Steel Vault Bulkhead Walls + Ceiling Ribs
    for (let s = -1; s <= 1; s += 2) {
      renderer.drawMesh('box', {
        x: s * 9.3, y: 2.6, z: 1.5,
        sx: 0.85, sy: 5.2, sz: 22.5,
        color: '#1b2032', roughness: 0.65, metallic: 0.35, tex: 'concrete',
      });
      // Vertical structural vault steel buttresses
      for (let bz = -6; bz <= 10; bz += 4) {
        renderer.drawMesh('box', {
          x: s * 8.75, y: 2.6, z: bz,
          sx: 0.5, sy: 5.2, sz: 0.65,
          color: '#111626', roughness: 0.35, metallic: 0.8, tex: 'metal',
        });
      }
    }
    // Overhead steel vault ceiling beams
    for (let bz = -6; bz <= 10; bz += 4) {
      renderer.drawMesh('box', {
        x: 0, y: 5.05, z: bz,
        sx: 18.6, sy: 0.42, sz: 0.65,
        color: '#141a2b', roughness: 0.38, metallic: 0.8, tex: 'metal',
      });
    }
    // Back bulkhead wall flanking the vault door + inner golden treasury room behind door!
    renderer.drawMesh('box', {
      x: -6.1, y: 2.6, z: this.vaultDoor.z,
      sx: 6.2, sy: 5.2, sz: 1.2,
      color: '#181e30', roughness: 0.6, metallic: 0.45, tex: 'concrete',
    });
    renderer.drawMesh('box', {
      x: 6.1, y: 2.6, z: this.vaultDoor.z,
      sx: 6.2, sy: 5.2, sz: 1.2,
      color: '#181e30', roughness: 0.6, metallic: 0.45, tex: 'concrete',
    });
    // Gold bullion chamber revealed behind vault door when it swings open
    renderer.drawMesh('box', {
      x: 0, y: 2.5, z: this.vaultDoor.z - 3.6,
      sx: 6.4, sy: 5.0, sz: 0.8,
      color: '#1e1b2e', roughness: 0.4, metallic: 0.6, tex: 'metal',
    });
    for (let gx = -1; gx <= 1; gx++) {
      renderer.drawMesh('box', {
        x: gx * 1.15, y: 0.55, z: this.vaultDoor.z - 2.1,
        sx: 0.9, sy: 1.1, sz: 0.9,
        color: '#fbbf24', emissive: '#fbbf24', emissiveMult: 0.42, roughness: 0.16, metallic: 0.96,
      });
    }

    // Armored Gold Bullion Pallet beside the vault frame
    renderer.drawMesh('box', {
      x: -4.2, y: 0.1, z: -5.8,
      sx: 1.55, sy: 0.2, sz: 1.15,
      color: '#334155', roughness: 0.65, tex: 'metal',
    });
    for (let py = 0; py < 2; py++) {
      for (let px = -1; px <= 1; px++) {
        renderer.drawMesh('wedge', {
          x: -4.2 + px * 0.4, y: 0.34 + py * 0.22, z: -5.8,
          sx: 0.3, sy: 0.2, sz: 0.72,
          color: '#fbbf24', emissive: '#fbbf24', emissiveMult: 0.25, roughness: 0.16, metallic: 0.96,
        });
      }
    }

    // Rotating Dual Security Strobe Beacons mounted atop Vault Lintel
    const beaconFlash = Math.sin(this.timeSec * (this.twistTimer > 0 ? 18 : 3)) > 0;
    const beaconColor = this.twistTimer > 0 ? '#ff2e55' : '#00e5c3';
    for (const bx of [-2.4, 2.4]) {
      renderer.drawMesh('sphere', {
        x: bx, y: 4.65, z: this.vaultDoor.z + 0.5,
        sx: 0.28, sy: 0.28, sz: 0.28,
        color: beaconColor, emissive: beaconColor,
        emissiveMult: (bx < 0 ? beaconFlash : !beaconFlash) ? 1.6 : 0.25,
      });
    }

    // Monumental 3D Hinged Circular Vault Door with bolts & handwheel
    drawVaultDoor3D(renderer, {
      x: this.vaultDoor.x,
      z: this.vaultDoor.z,
      tumblersLocked: this.tumblersLocked,
      dialPhase: this.dialPhase,
      openAngle: doorAngle,
      alarmActive: this.twistTimer > 0,
    });

    // Glass Display Pedestals holding Gold Bullion Stacks & Diamond Cases
    for (const rack of this.racks) {
      // Steel plinth base
      renderer.drawMesh('box', {
        x: rack.x, y: 0.58, z: rack.z,
        sx: 1.25, sy: 1.16, sz: 0.92,
        color: '#1c2236', roughness: 0.35, metallic: 0.72, tex: 'metal',
      });
      // Tempered glass vitrine cover
      renderer.drawMesh('box', {
        x: rack.x, y: 1.56, z: rack.z,
        sx: 1.1, sy: 0.82, sz: 0.8,
        color: '#38bdf8', roughness: 0.06, metallic: 0.85, alpha: 0.24,
      });
      if (!rack.taken) {
        if (rack.kind === 'gold') {
          // Stacked bullion ingots
          for (let b = 0; b < 3; b++) {
            renderer.drawMesh('wedge', {
              x: rack.x + (b - 1) * 0.24,
              y: 1.32 + Math.sin(this.timeSec * 3.5) * 0.05,
              z: rack.z,
              ry: this.timeSec * 0.9,
              sx: 0.22, sy: 0.18, sz: 0.48,
              color: '#fbbf24', emissive: '#fbbf24', emissiveMult: 0.45, roughness: 0.16, metallic: 0.96,
            });
          }
        } else {
          // Floating cut diamond/gemstone prism
          renderer.drawMesh('sphere', {
            x: rack.x, y: 1.5 + Math.sin(this.timeSec * 4) * 0.08, z: rack.z,
            ry: this.timeSec * 1.6,
            sx: 0.42, sy: 0.5, sz: 0.42,
            color: rack.color, emissive: rack.color, emissiveMult: 0.75, roughness: 0.08, metallic: 0.9,
          });
        }
      }
    }

    // Stanchion-mounted Volumetric Sweeping Security Lasers
    const laserDim = this.laserPauseTimer > 0 ? 0.15 : 1.0;
    for (const lz of this.lasers) {
      const beamZ = lz.z + Math.sin(lz.phase) * 1.65;
      // Physical emitter stanchions on left/right track
      for (let side = -1; side <= 1; side += 2) {
        renderer.drawMesh('box', {
          x: side * lz.span, y: 0.72, z: beamZ,
          sx: 0.28, sy: 1.44, sz: 0.28,
          color: '#0f172a', roughness: 0.3, metallic: 0.85,
          emissive: '#ff2e55', emissiveMult: 0.55 * laserDim,
        });
      }
      // Upper & lower dual-core beams (bright white/pink core + wider soft halo)
      for (const ly of [1.08, 0.56]) {
        renderer.drawMesh('cyl', {
          x: 0, y: ly, z: beamZ, rz: Math.PI * 0.5,
          sx: 0.036, sy: lz.span * 2, sz: 0.036,
          color: '#ffe4e6', emissive: '#ff2e55', emissiveMult: 1.65 * laserDim, alpha: 0.95 * laserDim,
        });
        renderer.drawMesh('cyl', {
          x: 0, y: ly, z: beamZ, rz: Math.PI * 0.5,
          sx: 0.13, sy: lz.span * 2, sz: 0.13,
          color: '#ff2e55', emissive: '#ff2e55', emissiveMult: 1.1 * laserDim, alpha: 0.3 * laserDim,
        });
      }
    }

    drawCharacter3D(renderer, {
      x: this.player.x, z: this.player.z, yaw: this.player.yaw,
      bodyColor: '#ff4d8d', accentColor: '#00e5c3',
      walkPhase: this.player.walkPhase, moving: this.player.moving,
      flashHit: this.player.invuln > 0 ? 0.5 : 0,
      weaponId: 'pistol',
    });

    renderer.beginGlowPass();
    renderer.drawGlowSprite(this.vaultDoor.x, 2.1, this.vaultDoor.z + 0.85, 2.9, this.twistTimer > 0 ? '#ff2e55' : '#00e5c3', 0.55);
    for (const r of this.racks) {
      if (!r.taken) renderer.drawGlowSprite(r.x, 1.5, r.z, 1.5, r.color, 0.5);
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
        : distVault < 3.5
          ? `${t(this.lang, 'heists.hud.crackTumbler', { cur: this.tumblersLocked, total: this.totalTumblers })} ${inZone ? '●' : ''}`
          : t(this.lang, 'heists.hud.approachVault', { loot: this.bonusLootCount }),
      topMetricLabel: t(this.lang, 'heists.hud.tumblers'),
      topMetricPct: Math.round((this.tumblersLocked / this.totalTumblers) * 100),
      vaultDial: distVault < 3.5 && this.twistTimer <= 0
        ? { needlePct: dialPct, targetPct, tolPct: Math.round(this.sweetTolerance * 50), hit: inZone }
        : null,
      primaryLabel: inZone && distVault < 3.5 ? t(this.lang, 'heists.hud.lockNowBtn') : t(this.lang, 'heists.hud.drillBtn'),
      specialLabel: this.laserPauseTimer > 0 ? `${this.laserPauseTimer.toFixed(1)}s` : t(this.lang, 'heists.hud.jamLasersBtn'),
      specialDisabled: this.laserPauseTimer > 0,
      showAimStick: false,
      showWeaponBar: false,
      alertDanger: this.twistTimer > 0,
    };
  }
}
