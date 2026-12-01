// Stage 3: 3D Tactile Vault Breach — Enclosed Subterranean Titanium Bank Vault
// Features: Monumental 3D circular hinged vault door with retracting locking bolts & rotating spoked wheel,
// armored vault ribs, glass bullion/diamond display vitrines, stanchion-mounted sweeping lasers, & real shadows.

import { HEIST_SPECIALIST_MAP } from '../contracts.js';
import { clamp } from '../webgl/math.js';
import {
  drawFirstPersonViewmodel3D,
  drawVaultDoor3D,
} from '../webgl/sceneHelpers.js';
import { playAlarmKlaxon, playFootstep, playSafeClick, playVaultHydraulic } from '../audio.js';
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

    this.player = { x: 0, z: 9.5, yaw: Math.PI, pitch: 0, speed: 6.4, walkPhase: 0, moving: false, invuln: 0 };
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
    this._lastStepIdx = 0;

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
      { x: 1.4, y: 2.25, z: 10.6, tx: 0, ty: 1.75, tz: -4 },
      { x: 0, y: 1.66, z: 9.5, tx: 0, ty: 1.66, tz: 3.5, fovDeg: 68 },
      0.8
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
            playVaultHydraulic();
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
      const doorYaw = Math.atan2(this.vaultDoor.x - this.player.x, this.vaultDoor.z - this.player.z);
      if (this.camera.followFirstPerson) {
        this.camera.followFirstPerson(this.player.x, 1.66, this.player.z, doorYaw, 0.04, dt, 66, 8);
      } else {
        this.camera.follow(this.vaultDoor.x, 2.0, this.vaultDoor.z + 1.0, 0, 5.2, 8.8, dt, 6);
      }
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

    // Progressive FPS look sensitivity
    const look = input.consumeLookDelta ? input.consumeLookDelta() : { dx: 0, dy: 0 };
    const sensX = 0.0034 + Math.min(0.0024, Math.abs(look.dx) * 0.00009);
    const sensY = 0.0028 + Math.min(0.0019, Math.abs(look.dy) * 0.00008);
    this.player.yaw -= look.dx * sensX;
    this.player.pitch = clamp(this.player.pitch - look.dy * sensY, -0.52, 0.52);
    if (input.aimActive) {
      this.player.yaw -= (input.aimX || 0) * 2.2 * dt;
      this.player.pitch = clamp(this.player.pitch - (input.aimZ || 0) * 1.5 * dt, -0.52, 0.52);
    }

    // Camera-relative movement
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
      this.player.x = clamp(this.player.x + wx * this.player.speed * dt, -8.1, 8.1);
      this.player.z = clamp(this.player.z + wz * this.player.speed * dt, -5.6, 10.5);
      this.player.walkPhase += dt * 11;
      this.player.moving = true;
      const stepIdx = Math.floor(this.player.walkPhase / Math.PI);
      if (stepIdx !== this._lastStepIdx) {
        this._lastStepIdx = stepIdx;
        playFootstep('concrete');
      }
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

    const bob = this.player.moving ? Math.abs(Math.sin(this.player.walkPhase)) * 0.045 : 0;
    const eyeY = 1.66 + bob;
    if (this.camera.followFirstPerson) {
      this.camera.followFirstPerson(this.player.x, eyeY, this.player.z, this.player.yaw, this.player.pitch, dt, 68, 30);
    } else {
      this.camera.follow(this.player.x, 0.9, this.player.z, 0, 8.6, 9.4, dt, 8);
    }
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
  }

  render(renderer) {
    renderer.setLightingPreset?.('vault_subterranean');
    renderer.setAtmosphere('#182230', 0.014);

    const doorOpenFrac = this.twistTimer > 0 ? clamp((1.65 - this.twistTimer) / 1.4, 0, 1) : 0;
    const doorAngle = doorOpenFrac * 1.25;

    // Industrial Fluorescent & Vault Security Lighting
    renderer.addPointLight(0, 4.2, 2.0, '#f1f5f9', 1.15, 16.0);
    renderer.addPointLight(this.vaultDoor.x, 2.5, this.vaultDoor.z + 1.5, this.twistTimer > 0 ? '#dc2626' : '#e2e8f0', 0.85, 11.0);
    if (doorOpenFrac > 0.1) {
      renderer.addPointLight(0, 2.4, this.vaultDoor.z - 2.2, '#fbbf24', 1.9 * doorOpenFrac, 11.0);
    }

    // Subterranean Reinforced Concrete Vault Floor
    renderer.drawMesh('floor', {
      x: 0, y: 0, z: 0.5,
      sx: 19, sy: 1, sz: 24,
      color: '#8d95a0', tex: 'concrete', texTile: 3.5, roughness: 0.72, metallic: 0.08,
    });

    // Reinforced Concrete & Steel Vault Bulkhead Walls + Deposit Box Banks
    for (let s = -1; s <= 1; s += 2) {
      renderer.drawMesh('box', {
        x: s * 9.3, y: 2.6, z: 1.5,
        sx: 0.85, sy: 5.2, sz: 22.5,
        color: '#5c6470', roughness: 0.78, metallic: 0.15, tex: 'concrete',
      });
      // Vertical structural vault steel buttresses
      for (let bz = -6; bz <= 10; bz += 4) {
        renderer.drawMesh('box', {
          x: s * 8.75, y: 2.6, z: bz,
          sx: 0.5, sy: 5.2, sz: 0.65,
          color: '#2d3442', roughness: 0.42, metallic: 0.72, tex: 'metal',
        });
      }
    }
    // Industrial Vault Steel Ceiling & Fluorescent Strip Fixtures
    renderer.drawMesh('box', {
      x: 0, y: 5.26, z: 1.5,
      sx: 19.2, sy: 0.24, sz: 23.0,
      color: '#3a414c', roughness: 0.58, metallic: 0.55, tex: 'metal',
    });
    for (let bz = -6; bz <= 10; bz += 4) {
      renderer.drawMesh('box', {
        x: 0, y: 5.05, z: bz,
        sx: 18.6, sy: 0.42, sz: 0.65,
        color: '#2b323d', roughness: 0.48, metallic: 0.7, tex: 'metal',
      });
      renderer.drawMesh('box', {
        x: 0, y: 4.82, z: bz + 1.8,
        sx: 4.8, sy: 0.08, sz: 0.24,
        color: '#f1f5f9', emissive: '#f8fafc', emissiveMult: 0.45, roughness: 0.2,
      });
    }
    // Brushed Steel Safety Deposit Box Wall Banks lining concrete bulkheads + floor laser tracks
    for (let s = -1; s <= 1; s += 2) {
      renderer.drawMesh('box', {
        x: s * 7.8, y: 0.03, z: 0.5,
        sx: 0.32, sy: 0.05, sz: 13.5,
        color: '#334155', roughness: 0.45, metallic: 0.72,
      });
      for (const kz of [-4.0, 0.0, 4.0, 8.0]) {
        renderer.drawMesh('box', {
          x: s * 8.78, y: 1.55, z: kz,
          sx: 0.28, sy: 2.35, sz: 2.6,
          color: '#333b48', roughness: 0.38, metallic: 0.78, tex: 'metal',
        });
        renderer.drawMesh('box', {
          x: s * 8.62, y: 1.55, z: kz,
          sx: 0.05, sy: 1.9, sz: 2.2,
          color: '#cbd5e1', tex: 'vaultWall', texTile: 1.5, roughness: 0.35, metallic: 0.78,
        });
      }
    }
    // Vault door electronic combination keypad pedestal
    renderer.drawMesh('box', {
      x: -2.4, y: 0.68, z: -6.35,
      sx: 0.48, sy: 1.36, sz: 0.42,
      color: '#28303d', roughness: 0.4, metallic: 0.7, tex: 'metal',
    });
    renderer.drawMesh('box', {
      x: -2.4, y: 1.38, z: -6.22, rx: -0.45,
      sx: 0.38, sy: 0.24, sz: 0.06,
      color: this.tumblersLocked >= 3 ? '#16a34a' : '#0284c7',
      emissive: this.tumblersLocked >= 3 ? '#16a34a' : '#0284c7', emissiveMult: 0.45,
    });
    // Back bulkhead wall flanking the vault door + inner treasury chamber behind door
    renderer.drawMesh('box', {
      x: -6.1, y: 2.6, z: this.vaultDoor.z,
      sx: 6.2, sy: 5.2, sz: 1.2,
      color: '#5c6470', roughness: 0.76, metallic: 0.16, tex: 'concrete',
    });
    renderer.drawMesh('box', {
      x: 6.1, y: 2.6, z: this.vaultDoor.z,
      sx: 6.2, sy: 5.2, sz: 1.2,
      color: '#5c6470', roughness: 0.76, metallic: 0.16, tex: 'concrete',
    });
    // Gold bullion chamber revealed behind vault door when it swings open
    renderer.drawMesh('box', {
      x: 0, y: 2.5, z: this.vaultDoor.z - 3.6,
      sx: 6.4, sy: 5.0, sz: 0.8,
      color: '#475569', roughness: 0.45, metallic: 0.65, tex: 'vaultWall',
    });
    for (let gx = -1; gx <= 1; gx++) {
      renderer.drawMesh('box', {
        x: gx * 1.15, y: 0.55, z: this.vaultDoor.z - 2.1,
        sx: 0.9, sy: 1.1, sz: 0.9,
        color: gx === 0 ? '#eab308' : '#e2e8f0',
        tex: gx === 0 ? 'gold' : 'cash',
        roughness: gx === 0 ? 0.2 : 0.72,
        metallic: gx === 0 ? 0.94 : 0.04,
      });
    }

    // Armored Gold Bullion & Cash Pallets beside the vault frame
    renderer.drawMesh('box', {
      x: -4.2, y: 0.1, z: -5.8,
      sx: 1.55, sy: 0.2, sz: 1.15,
      color: '#475569', roughness: 0.7, tex: 'metal',
    });
    for (let py = 0; py < 2; py++) {
      for (let px = -1; px <= 1; px++) {
        renderer.drawMesh('wedge', {
          x: -4.2 + px * 0.4, y: 0.34 + py * 0.22, z: -5.8,
          sx: 0.3, sy: 0.2, sz: 0.72,
          color: '#eab308', tex: 'gold', roughness: 0.2, metallic: 0.94,
        });
      }
    }
    renderer.drawMesh('box', {
      x: 4.2, y: 0.1, z: -5.8,
      sx: 1.45, sy: 0.2, sz: 1.05,
      color: '#475569', roughness: 0.7, tex: 'metal',
    });
    for (let cy = 0; cy < 2; cy++) {
      for (let cx = -1; cx <= 1; cx += 2) {
        renderer.drawMesh('box', {
          x: 4.2 + cx * 0.34, y: 0.34 + cy * 0.22, z: -5.8,
          sx: 0.52, sy: 0.2, sz: 0.78,
          color: '#f8fafc', tex: 'cash', roughness: 0.76, metallic: 0.02,
        });
      }
    }

    // Rotating Dual Security Strobe Beacons mounted atop Vault Lintel
    const beaconFlash = Math.sin(this.timeSec * (this.twistTimer > 0 ? 18 : 3)) > 0;
    const beaconColor = this.twistTimer > 0 ? '#dc2626' : '#0284c7';
    for (const bx of [-2.4, 2.4]) {
      renderer.drawMesh('sphere', {
        x: bx, y: 4.65, z: this.vaultDoor.z + 0.5,
        sx: 0.22, sy: 0.22, sz: 0.22,
        color: beaconColor, emissive: beaconColor,
        emissiveMult: (bx < 0 ? beaconFlash : !beaconFlash) ? 0.9 : 0.15,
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

    // Glass Display Pedestals holding static Gold Bullion Stacks & Velvet Diamond Cases
    for (const rack of this.racks) {
      // Steel plinth base
      renderer.drawMesh('box', {
        x: rack.x, y: 0.58, z: rack.z,
        sx: 1.25, sy: 1.16, sz: 0.92,
        color: '#2b3240', roughness: 0.42, metallic: 0.68, tex: 'metal',
      });
      // Tempered glass vitrine cover
      renderer.drawMesh('box', {
        x: rack.x, y: 1.56, z: rack.z,
        sx: 1.1, sy: 0.82, sz: 0.8,
        color: '#cbd5e1', roughness: 0.08, metallic: 0.65, alpha: 0.18,
      });
      if (!rack.taken) {
        if (rack.kind === 'gold') {
          // Static stacked bullion ingots resting on plinth
          for (let b = 0; b < 3; b++) {
            renderer.drawMesh('wedge', {
              x: rack.x + (b - 1) * 0.24,
              y: 1.26,
              z: rack.z,
              ry: 0.08 * (b - 1),
              sx: 0.22, sy: 0.18, sz: 0.48,
              color: '#eab308', tex: 'gold', roughness: 0.2, metallic: 0.94,
            });
          }
        } else {
          // Open velvet gem tray + static cut gemstone
          renderer.drawMesh('box', {
            x: rack.x, y: 1.22, z: rack.z,
            sx: 0.52, sy: 0.12, sz: 0.42,
            color: '#3b1d2e', roughness: 0.85,
          });
          renderer.drawMesh('sphere', {
            x: rack.x, y: 1.38, z: rack.z,
            sx: 0.24, sy: 0.26, sz: 0.24,
            color: rack.color === '#00e5c3' ? '#bae6fd' : '#fda4af',
            roughness: 0.08, metallic: 0.85,
          });
        }
      }
    }

    // Stanchion-mounted Crisp Red Security Laser Beams (realistic 0.015m beam thickness)
    const laserDim = this.laserPauseTimer > 0 ? 0.15 : 1.0;
    for (const lz of this.lasers) {
      const beamZ = lz.z + Math.sin(lz.phase) * 1.65;
      // Physical emitter stanchions on left/right track
      for (let side = -1; side <= 1; side += 2) {
        renderer.drawMesh('box', {
          x: side * lz.span, y: 0.72, z: beamZ,
          sx: 0.24, sy: 1.44, sz: 0.24,
          color: '#1f2937', roughness: 0.42, metallic: 0.75,
          emissive: '#ef4444', emissiveMult: 0.28 * laserDim,
        });
      }
      // Crisp 15mm red security laser lines
      for (const ly of [1.08, 0.56]) {
        renderer.drawMesh('cyl', {
          x: 0, y: ly, z: beamZ, rz: Math.PI * 0.5,
          sx: 0.015, sy: lz.span * 2, sz: 0.015,
          color: '#ef4444', emissive: '#ef4444', emissiveMult: 1.15 * laserDim, alpha: 0.85 * laserDim,
        });
      }
    }

    // First-person viewmodel (Thermal Safe-Drill near vault door, otherwise suppressed tactical pistol)
    if ((this.camera.cutsceneTimer || 0) <= 0.05 && this.twistTimer <= 0) {
      const distVault = Math.hypot(this.player.x - this.vaultDoor.x, this.player.z - this.vaultDoor.z);
      const bob = this.player.moving ? Math.abs(Math.sin(this.player.walkPhase)) * 0.045 : 0;
      const ex = this.camera.x !== undefined ? this.camera.x : this.player.x;
      const ey = this.camera.y !== undefined ? this.camera.y : 1.66 + bob;
      const ez = this.camera.z !== undefined ? this.camera.z : this.player.z;
      drawFirstPersonViewmodel3D(renderer, {
        eyeX: ex, eyeY: ey, eyeZ: ez,
        yaw: this.player.yaw,
        pitch: this.player.pitch,
        weaponId: distVault < 3.6 ? 'drill' : 'pistol',
        accentColor: '#38bdf8',
        skinColor: '#e2b293',
        walkPhase: this.player.walkPhase,
        moveAmt: this.player.moving ? 1 : 0,
        timeSec: this.timeSec,
        flashHit: this.player.invuln > 0 ? 0.6 : 0,
      });
    }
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
      showLookStick: true,
      enableTapAim: false,
      showFireBtn: false,
      showAdsBtn: false,
      showCrosshair: true,
      crosshairLocked: distVault < 3.5,
      showWeaponBar: false,
      alertDanger: this.twistTimer > 0,
    };
  }
}
