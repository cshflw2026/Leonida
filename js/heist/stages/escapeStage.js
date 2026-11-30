// Stage 5: 3D WebGL Vice Causeway Getaway (extends raceGame specs & vehicle colors/neon into WebGL highway)

import { HEIST_SPECIALIST_MAP } from '../contracts.js';
import { getVehicleRaceProfile } from '../../engine/economy.js';
import { clamp } from '../webgl/math.js';
import { drawVehicle3D } from '../webgl/sceneHelpers.js';
import { playDopplerSiren, playExplosion } from '../audio.js';
import { playCoinChime, playNitroBoost } from '../../audio.js';
import { hapticHeavy, hapticLight, hapticSuccess } from '../../haptics.js';
import { t } from '../../data/i18n.js';

const LANES = [-3.2, 0, 3.2];

export class EscapeStage {
  constructor({ contract, run, vehicleItem, tuning, lang, camera, particles, music }) {
    this.contract = contract;
    this.run = run;
    this.lang = lang;
    this.camera = camera;
    this.particles = particles;
    this.music = music;

    const profile = getVehicleRaceProfile(vehicleItem, tuning);
    let speedMult = 1.0;
    let extraShield = 0;
    for (const cid of run.crewIds || []) {
      const p = HEIST_SPECIALIST_MAP[cid]?.perks;
      if (p?.escapeSpeedMult) speedMult *= p.escapeSpeedMult;
      if (p?.extraEscapeShield) extraShield += p.extraEscapeShield;
    }

    this.profile = profile;
    this.carColor = vehicleItem?.art?.colors?.[0] || '#ff4d8d';
    this.underglow = profile.underglow || '#00e5c3';

    this.lane = 1;
    this.carX = 0;
    this.carRoll = 0;
    this.shields = profile.maxShield + extraShield;
    this.maxShields = this.shields;
    this.invulnTimer = 0;
    this.nitroEnergy = 55;
    this.nitroTimer = 0;
    this.baseSpeed = (22 + profile.speed * 0.14) * speedMult;
    this.timeLeft = contract.escapeDurationSec || 18;
    this.roadOffset = 0;
    this.nearMisses = 0;
    this.cashPickedCents = 0;
    this.timeSec = 0;
    this.completed = false;
    this.failed = false;

    this.entities = []; // { kind: 'cop'|'barrier'|'cash', lane, z, nearMissed }
    this.spawnTimer = 0.55;
    this.cashTimer = 0.9;
    this.sirenTimer = 1.2;
    this.laneCooldown = 0;

    this.music?.setIntensity(2);
    this.camera.snapTo(0, 4.6, 8.6, 0, 1.1, -9, 60);
  }

  onAction(action) {
    if (this.completed || this.failed) return;
    if (action === 'primary' && this.nitroEnergy >= 35 && this.nitroTimer <= 0) {
      this.nitroEnergy = Math.max(0, this.nitroEnergy - 35);
      this.nitroTimer = 2.0 * (this.profile.nitroMult || 1.0);
      playNitroBoost();
      hapticSuccess();
      this.camera.addTrauma(0.25);
    } else if (action === 'special') {
      // Quick dodge hop right/left
      this.lane = (this.lane + 1) % 3;
      hapticLight();
    }
  }

  onTapAim(nx) {
    if (this.completed || this.failed) return;
    if (nx < -0.15) this.lane = Math.max(0, this.lane - 1);
    else if (nx > 0.15) this.lane = Math.min(2, this.lane + 1);
    hapticLight();
  }

  update(dt, input) {
    if (this.completed || this.failed) return null;
    this.timeSec += dt;
    this.timeLeft = Math.max(0, this.timeLeft - dt);
    if (this.invulnTimer > 0) this.invulnTimer = Math.max(0, this.invulnTimer - dt);
    if (this.laneCooldown > 0) this.laneCooldown = Math.max(0, this.laneCooldown - dt);

    const mv = input.getMoveVector();
    if (this.laneCooldown <= 0 && Math.abs(mv.x) > 0.45) {
      if (mv.x < 0 && this.lane > 0) {
        this.lane--;
        this.laneCooldown = 0.22;
      } else if (mv.x > 0 && this.lane < 2) {
        this.lane++;
        this.laneCooldown = 0.22;
      }
    }

    if (this.nitroTimer > 0) {
      this.nitroTimer = Math.max(0, this.nitroTimer - dt);
    } else {
      this.nitroEnergy = Math.min(100, this.nitroEnergy + dt * 11);
    }

    const speed = this.baseSpeed * (this.nitroTimer > 0 ? 1.48 : 1.0);
    this.roadOffset = (this.roadOffset + speed * dt) % 12;

    const targetX = LANES[this.lane];
    const prevX = this.carX;
    this.carX += (targetX - this.carX) * Math.min(1, dt * 13);
    this.carRoll = clamp((prevX - this.carX) * 1.4, -0.25, 0.25);

    this.sirenTimer -= dt;
    if (this.sirenTimer <= 0) {
      this.sirenTimer = 4.2;
      playDopplerSiren();
    }

    // Spawn VCPD cruisers & barricades
    this.spawnTimer -= dt;
    if (this.spawnTimer <= 0) {
      this.spawnTimer = clamp(0.68 - this.timeSec * 0.008, 0.38, 0.72);
      const laneIdx = Math.floor(Math.random() * 3);
      this.entities.push({
        kind: Math.random() < 0.7 ? 'cop' : 'barrier',
        lane: laneIdx,
        z: -62,
        nearMissed: false,
      });
    }

    // Spawn cash bags
    this.cashTimer -= dt;
    if (this.cashTimer <= 0) {
      this.cashTimer = 1.15;
      this.entities.push({
        kind: 'cash',
        lane: Math.floor(Math.random() * 3),
        z: -62,
        nearMissed: false,
      });
    }

    for (let i = this.entities.length - 1; i >= 0; i--) {
      const e = this.entities[i];
      const entSpd = e.kind === 'cop' ? speed * 0.68 : speed;
      e.z += entSpd * dt;

      const ex = LANES[e.lane];
      const dx = Math.abs(ex - this.carX);
      const dz = Math.abs(e.z - 0);

      if (e.kind === 'cash') {
        if (dx < 1.35 && dz < 2.1) {
          this.cashPickedCents += 75_000;
          this.nitroEnergy = Math.min(100, this.nitroEnergy + 14);
          this.particles.spawnBurst(ex, 0.9, 0, '#2ee59d', 12, { speed: 7, life: 0.4 });
          playCoinChime();
          hapticSuccess();
          this.entities.splice(i, 1);
          continue;
        }
      } else {
        if (!e.nearMissed && e.z > 0.5 && e.z < 3.0 && dx >= 1.2 && dx < 3.4) {
          e.nearMissed = true;
          this.nearMisses++;
          this.nitroEnergy = Math.min(100, this.nitroEnergy + 18);
        }
        if (dx < 1.25 && dz < 2.4 && this.invulnTimer <= 0) {
          if (this.nitroTimer > 0) {
            // Nitro rams cruisers out of the way!
            this.particles.spawnBurst(ex, 0.8, 0, '#ff8a4c', 18, { speed: 10, life: 0.45 });
            playExplosion();
            this.camera.addTrauma(0.35);
            this.entities.splice(i, 1);
            continue;
          }
          this.shields--;
          this.invulnTimer = 1.05;
          this.particles.spawnBurst(this.carX, 0.8, 0, '#ff2e55', 16, { speed: 9, life: 0.45 });
          playExplosion();
          hapticHeavy();
          this.camera.addTrauma(0.55);
          this.entities.splice(i, 1);

          if (this.shields <= 0) {
            this.failed = true;
            return { done: true, failed: true, reason: 'wrecked_in_escape' };
          }
          continue;
        }
      }

      if (e.z > 14) {
        this.entities.splice(i, 1);
      }
    }

    if (this.timeLeft <= 0) {
      this.completed = true;
      return {
        done: true,
        nextStage: 'PAYOUT',
        escaped: true,
        metrics: {
          escaped: true,
          nearMisses: this.nearMisses,
          cashPickedCents: this.cashPickedCents,
          shieldsLeft: this.shields,
        },
      };
    }

    this.camera.fov = (this.nitroTimer > 0 ? 68 : 58) * (Math.PI / 180);
    this.camera.follow(this.carX * 0.45, 1.35, 0, 0, 3.3, 8.2, dt, 10);
    return null;
  }

  render(renderer) {
    const pal = this.contract.palette;
    renderer.setAtmosphere(pal.fog, 0.015);

    // Causeway road & neon rails
    renderer.drawMesh('floor', {
      x: 0, y: 0, z: -26,
      sx: 12, sy: 1, sz: 84,
      color: '#cfd6f6', tex: 'floor', reflective: 0.85,
    });
    renderer.drawMesh('box', { x: -6.1, y: 0.35, z: -26, sx: 0.3, sy: 0.6, sz: 84, color: pal.primary, emissive: pal.primary, emissiveMult: 0.85 });
    renderer.drawMesh('box', { x: 6.1, y: 0.35, z: -26, sx: 0.3, sy: 0.6, sz: 84, color: pal.secondary, emissive: pal.secondary, emissiveMult: 0.85 });

    // Scrolling dashed highway markers + neon bridge arches
    for (let i = 0; i < 8; i++) {
      const z = -66 + ((i * 10 + this.roadOffset) % 80);
      renderer.drawMesh('box', { x: -1.6, y: 0.03, z, sx: 0.14, sy: 0.04, sz: 3.4, color: '#fbbf24', emissive: '#fbbf24', emissiveMult: 0.45 });
      renderer.drawMesh('box', { x: 1.6, y: 0.03, z, sx: 0.14, sy: 0.04, sz: 3.4, color: '#fbbf24', emissive: '#fbbf24', emissiveMult: 0.45 });
      // Side palms/towers
      renderer.drawMesh('box', { x: -11, y: 5, z, sx: 2.8, sy: 10, sz: 2.8, color: '#111026', emissive: pal.primary, emissiveMult: 0.25 });
      renderer.drawMesh('box', { x: 11, y: 5, z, sx: 2.8, sy: 10, sz: 2.8, color: '#111026', emissive: pal.secondary, emissiveMult: 0.25 });
    }

    // Entities
    for (const e of this.entities) {
      const ex = LANES[e.lane];
      if (e.kind === 'cop') {
        drawVehicle3D(renderer, {
          x: ex, z: e.z, isPolice: true, sirenPhase: this.timeSec, glowColor: '#38bdf8',
        });
      } else if (e.kind === 'barrier') {
        renderer.drawMesh('box', {
          x: ex, y: 0.55, z: e.z,
          sx: 2.1, sy: 1.1, sz: 0.7,
          color: '#ff8a4c', emissive: '#ff4d8d', emissiveMult: 0.45,
        });
      } else {
        renderer.drawMesh('box', {
          x: ex, y: 0.75 + Math.sin(this.timeSec * 6) * 0.15, z: e.z,
          ry: this.timeSec * 2.5,
          sx: 0.85, sy: 0.55, sz: 0.65,
          color: '#2ee59d', emissive: '#2ee59d', emissiveMult: 0.75,
        });
      }
    }

    // Player getaway vehicle
    const blink = this.invulnTimer > 0 && Math.floor(this.timeSec * 16) % 2 === 0;
    if (!blink) {
      drawVehicle3D(renderer, {
        x: this.carX, z: 0, roll: this.carRoll,
        bodyColor: this.carColor,
        glowColor: this.nitroTimer > 0 ? '#00e5c3' : this.underglow,
      });
    }

    renderer.beginGlowPass();
    if (this.nitroTimer > 0) {
      renderer.drawGlowSprite(this.carX - 0.4, 0.5, 2.0, 1.5, '#00e5c3', 0.9);
      renderer.drawGlowSprite(this.carX + 0.4, 0.5, 2.0, 1.5, '#ff4d8d', 0.9);
    }
    renderer.endGlowPass();
  }

  getHudState() {
    return {
      stageLabel: `${t(this.lang, 'heists.stages.ESCAPE')} · ${this.timeLeft.toFixed(1)}s`,
      objectiveText: `${t(this.lang, 'heists.hud.shields')}: ${'◆'.repeat(Math.max(0, this.shields))} · +$${Math.round(this.cashPickedCents / 100)}`,
      topMetricLabel: 'NITRO',
      topMetricPct: Math.round(this.nitroEnergy),
      primaryLabel: this.nitroTimer > 0 ? 'NITRO!' : 'NITRO',
      specialLabel: 'DODGE',
      specialDisabled: false,
      showAimStick: false,
      showWeaponBar: false,
      alertDanger: this.shields <= 1,
    };
  }
}
