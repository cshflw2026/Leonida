// Stage 5: 3D WebGL Vice Causeway Bridge Getaway
// Features: Shimmering ocean water below elevated highway bridge, scrolling asphalt texture, steel suspension arches,
// streetlamps, steering/spinning car wheels, nitro exhaust cones, VCPD cruisers with live siren point lights, & helicopter searchlight.

import { HEIST_SPECIALIST_MAP } from '../contracts.js';
import { getVehicleRaceProfile } from '../../engine/economy.js';
import { clamp } from '../webgl/math.js';
import {
  drawHelicopter3D,
  drawPalmTree3D,
  drawStreetLamp3D,
  drawStreetTree3D,
  drawUrbanBuilding3D,
  drawVehicle3D,
  drawVehicleShadow,
} from '../webgl/sceneHelpers.js';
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
    this.carLatVel = 0;
    this.carYaw = Math.PI;
    this.carRoll = 0;
    this.carPitch = 0;
    this.steerAngle = 0;
    this.wheelSpin = 0;
    this.shields = profile.maxShield + extraShield;
    this.maxShields = this.shields;
    this.invulnTimer = 0;
    this.nitroEnergy = 55;
    this.nitroTimer = 0;
    this.brakeTimer = 0;
    this.baseSpeed = (22 + profile.speed * 0.14) * speedMult;
    this.timeLeft = contract.escapeDurationSec || 18;
    this.roadOffset = 0;
    this.roadTexScroll = 0;
    this.waterScroll = 0;
    this.nearMisses = 0;
    this.cashPickedCents = 0;
    this.timeSec = 0;
    this.completed = false;
    this.failed = false;

    this.entities = [];
    this.spawnTimer = 0.55;
    this.cashTimer = 0.9;
    this.sirenTimer = 1.2;

    this.music?.setIntensity(2);
    this.camera.snapTo(0, 4.4, 8.8, 0, 1.1, -10, 60);
  }

  onAction(action) {
    if (this.completed || this.failed) return;
    if (action === 'primary' && this.nitroEnergy >= 35 && this.nitroTimer <= 0) {
      this.nitroEnergy = Math.max(0, this.nitroEnergy - 35);
      this.nitroTimer = 2.0 * (this.profile.nitroMult || 1.0);
      this.brakeTimer = 0;
      playNitroBoost();
      hapticSuccess();
      this.camera.addTrauma(0.25);
    } else if (action === 'special') {
      // Tactical handbrake pulse slows momentarily for precision gaps and builds a bit of boost
      this.brakeTimer = 0.42;
      this.nitroEnergy = Math.min(100, this.nitroEnergy + 8);
      hapticLight();
    }
  }

  onTapAim(nx) {
    if (this.completed || this.failed) return;
    if (nx < -0.12) this.carLatVel = -7.5;
    else if (nx > 0.12) this.carLatVel = 7.5;
    hapticLight();
  }

  update(dt, input) {
    if (this.completed || this.failed) return null;
    this.timeSec += dt;
    this.timeLeft = Math.max(0, this.timeLeft - dt);
    if (this.invulnTimer > 0) this.invulnTimer = Math.max(0, this.invulnTimer - dt);
    if (this.brakeTimer > 0) this.brakeTimer = Math.max(0, this.brakeTimer - dt);

    const mv = input.getMoveVector();
    const look = input.consumeLookDelta ? input.consumeLookDelta() : { dx: 0, dy: 0 };
    const steerBtn = (input.isSteerLeft?.() ? -1 : 0) + (input.isSteerRight?.() ? 1 : 0);

    if (this.nitroTimer > 0) {
      this.nitroTimer = Math.max(0, this.nitroTimer - dt);
    } else {
      this.nitroEnergy = Math.min(100, this.nitroEnergy + dt * 11);
    }

    const speedMult = this.nitroTimer > 0 ? 1.48 : (this.brakeTimer > 0 ? 0.65 : 1.0);
    const speed = this.baseSpeed * speedMult;
    this.roadOffset = (this.roadOffset + speed * dt) % 96;
    this.roadTexScroll = (this.roadTexScroll + speed * dt * 0.12) % 1;
    this.waterScroll = (this.waterScroll + speed * dt * 0.03) % 1;
    this.wheelSpin += speed * dt * 1.8;

    // Continuous analog steering: Left input strictly decreases carX (-X), Right strictly increases carX (+X)
    const prevX = this.carX;
    const steerCmd = clamp(mv.x + steerBtn, -1, 1);
    const maxLatSpeed = this.nitroTimer > 0 ? 11.4 : 9.6;
    const targetLatVel = steerCmd * maxLatSpeed;
    const latRate = Math.abs(steerCmd) > 0.05 ? 16 : 12;
    this.carLatVel += (targetLatVel - this.carLatVel) * Math.min(1, dt * latRate);
    const swipeDx = clamp(look.dx * 0.026, -0.9, 0.9);
    this.carX = clamp(this.carX + this.carLatVel * dt + swipeDx, -3.85, 3.85);
    if ((this.carX <= -3.84 && this.carLatVel < 0) || (this.carX >= 3.84 && this.carLatVel > 0)) {
      this.carLatVel = 0;
    }
    this.lane = Math.round(clamp(this.carX / 3.2 + 1, 0, 2));

    const latVel = clamp((this.carX - prevX) / Math.max(0.001, dt), -14, 14);
    this.carYaw = Math.PI - clamp(latVel * 0.032, -0.24, 0.24);
    this.steerAngle = clamp(-latVel * 0.038, -0.36, 0.36);
    this.carRoll = clamp(latVel * 0.015, -0.2, 0.2);
    this.carPitch = this.nitroTimer > 0 ? -0.05 : (this.brakeTimer > 0 ? 0.035 : 0);
    if (Math.abs(latVel) > 5.2 && Math.random() < 0.45) {
      this.particles.spawnSmoke(this.carX, 0.14, 1.35, '#9ca3af', 1, { speed: 1.4, size: 0.32, life: 0.38 });
    }

    this.sirenTimer -= dt;
    if (this.sirenTimer <= 0) {
      this.sirenTimer = 4.2;
      playDopplerSiren();
    }

    this.spawnTimer -= dt;
    if (this.spawnTimer <= 0) {
      this.spawnTimer = clamp(0.68 - this.timeSec * 0.008, 0.38, 0.72);
      const laneIdx = Math.floor(Math.random() * 3);
      const roll = Math.random();
      const civPalette = ['#e2e8f0', '#1d4ed8', '#dc2626', '#f59e0b', '#475569', '#10b981'];
      this.entities.push({
        kind: roll < 0.45 ? 'cop' : roll < 0.8 ? 'civilian' : 'barrier',
        lane: laneIdx,
        z: -62,
        civColor: civPalette[Math.floor(Math.random() * civPalette.length)],
        nearMissed: false,
      });
    }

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
      const entSpd = e.kind === 'cop' ? speed * 0.68 : e.kind === 'civilian' ? speed * 0.58 : speed;
      e.z += entSpd * dt;

      const ex = LANES[e.lane];
      const dx = Math.abs(ex - this.carX);
      const dz = Math.abs(e.z - 0);

      if (e.kind === 'cash') {
        if (dx < 1.35 && dz < 2.1) {
          this.cashPickedCents += 75_000;
          this.nitroEnergy = Math.min(100, this.nitroEnergy + 14);
          this.particles.spawnBurst(ex, 0.9, 0, '#2ee59d', 14, { speed: 7, life: 0.4 });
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
            this.particles.spawnBurst(ex, 0.8, 0, '#ff8a4c', 20, { speed: 11, life: 0.45 });
            this.particles.spawnSmoke(ex, 0.9, 0, '#64748b', 5, { speed: 3, size: 0.6, life: 0.8 });
            playExplosion();
            this.camera.addTrauma(0.35);
            this.entities.splice(i, 1);
            continue;
          }
          this.shields--;
          this.invulnTimer = 1.05;
          this.particles.spawnBurst(this.carX, 0.8, 0, '#ff2e55', 18, { speed: 9.5, life: 0.45 });
          this.particles.spawnSmoke(this.carX, 0.8, 0, '#475569', 4, { speed: 2.5, size: 0.5, life: 0.7 });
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
    this.camera.follow(this.carX * 0.45, 1.3, 0, 0, 3.1, 8.4, dt, 10);
    return null;
  }

  getShadowCenter() {
    return { x: 0, z: -8, span: 18 };
  }

  renderShadowCasters(renderer) {
    drawVehicleShadow(renderer, { x: this.carX, z: 0, yaw: this.carYaw });
    for (const e of this.entities) {
      if (e.z < -26 || e.z > 8) continue;
      const ex = LANES[e.lane];
      if (e.kind === 'cop' || e.kind === 'civilian') drawVehicleShadow(renderer, { x: ex, z: e.z, yaw: Math.PI });
      else if (e.kind === 'barrier') renderer.drawShadowMesh('box', { x: ex, y: 0.55, z: e.z, sx: 2.2, sy: 1.1, sz: 0.7 });
    }
  }

  render(renderer) {
    const biome = this.contract?.biome || 'vice_beach';
    const isRain = biome === 'gellhorn';
    const isNight = this.contract?.id === 'heist_starfish_cage' || Boolean(this.contract?.nightEscape);
    const preset = isRain ? 'chase_rain' : isNight ? 'chase_night' : 'chase_day';
    renderer.setLightingPreset?.(preset);
    if (!isRain && !isNight) {
      renderer.setAtmosphere('#bfd2e2', 0.010);
    }

    // Sweeping Helicopter + Headlights + Nitro + Nearest Police SUV Siren Lights
    const heliX = Math.sin(this.timeSec * 1.8) * 4.2;
    const heliZ = -13 + Math.cos(this.timeSec * 1.1) * 5;
    const searchX = isNight || isRain ? this.carX : 0;
    const searchZ = 0;
    renderer.addPointLight(this.carX, 0.9, -4.2, '#ffffff', isNight ? 1.45 : 0.95, 13.0);
    if (this.nitroTimer > 0) {
      renderer.addPointLight(this.carX, 0.7, 2.2, '#38bdf8', 2.4, 9.0);
    }
    if (this.brakeTimer > 0) {
      renderer.addPointLight(this.carX, 0.65, 2.1, '#ef4444', 1.35, 6.0);
    }
    let copLightCount = 0;
    const sirenFlip = Math.sin(this.timeSec * 15) > 0;
    for (const e of this.entities) {
      if (e.kind === 'cop' && e.z > -30 && e.z < 6 && copLightCount < 2) {
        renderer.addPointLight(LANES[e.lane], 1.8, e.z, sirenFlip ? '#ef4444' : '#3b82f6', isNight ? 1.8 : 1.35, 12.0);
        copLightCount++;
      }
    }

    // Lush Roadside Grass & Foliage Verges flanking urban highway
    renderer.drawMesh('floor', {
      x: 0, y: -0.06, z: -34,
      sx: 140, sy: 1, sz: 130,
      color: isNight ? '#283625' : isRain ? '#3f5236' : '#5f7848',
      roughness: isRain ? 0.45 : 0.92, metallic: 0.01,
    });

    // Multi-lane Urban Asphalt Highway (wet mirror puddles in rain, clean matte gray tarmac in day)
    renderer.drawMesh('floor', {
      x: 0, y: 0, z: -28,
      sx: 11.4, sy: 1, sz: 90,
      color: isRain ? '#94a3b8' : isNight ? '#a3adb8' : '#d4d8de',
      tex: isRain ? 'wetAsphalt' : 'asphalt',
      texTile: 4.0, scrollV: -this.roadTexScroll,
      roughness: isRain ? 0.18 : 0.65,
      metallic: isRain ? 0.16 : 0.04,
      clearcoat: isRain ? 0.85 : 0.08,
    });

    // Raised Concrete Sidewalks & Curbs flanking both sides of highway
    for (let side = -1; side <= 1; side += 2) {
      renderer.drawMesh('box', {
        x: side * 8.4, y: 0.14, z: -28,
        sx: 5.4, sy: 0.28, sz: 90,
        color: isRain ? '#9ca3af' : '#c7ccd1', roughness: isRain ? 0.48 : 0.85, tex: 'concrete',
      });
      renderer.drawMesh('box', {
        x: side * 5.75, y: 0.17, z: -28,
        sx: 0.28, sy: 0.34, sz: 90,
        color: '#9ca3af', roughness: 0.88, tex: 'concrete',
      });
    }

    // Scrolling Highway White Lane Dashes, Urban Mint/Cream Apartment Blocks, Trees & Overhead Gantries
    for (let i = 0; i < 6; i++) {
      const z = -76 + ((i * 16 + this.roadOffset) % 96);
      // Crisp white painted lane dividers
      renderer.drawMesh('box', {
        x: -1.6, y: 0.018, z,
        sx: 0.14, sy: 0.015, sz: 4.4,
        color: '#f1f5f9', roughness: isRain ? 0.35 : 0.72,
      });
      renderer.drawMesh('box', {
        x: 1.6, y: 0.018, z,
        sx: 0.14, sy: 0.015, sz: 4.4,
        color: '#f1f5f9', roughness: isRain ? 0.35 : 0.72,
      });

      // Left-side multi-story mint-green & cream urban buildings + street trees
      drawUrbanBuilding3D(renderer, {
        x: -15.8,
        z,
        w: 11.2,
        h: i % 2 === 0 ? 10.8 : 13.0,
        d: 9.2,
        ry: Math.PI * 0.5,
        style: 'plaster',
        color: i % 2 === 0 ? '#dcebe3' : '#e8e2d5',
      });

      // Right-side dense woodland treeline & occasional palm/commercial block
      drawStreetTree3D(renderer, 11.2, z, 1.12);
      drawStreetTree3D(renderer, 15.8, z - 4.5, 1.25);

      // Overhead Galvanized Steel Highway Gantry & Green Directional Sign on every 2nd segment
      if (i % 2 === 0) {
        renderer.drawMesh('box', {
          x: -6.1, y: 3.4, z,
          sx: 0.28, sy: 6.8, sz: 0.28,
          color: '#94a3b8', roughness: 0.35, metallic: 0.8, tex: 'metal',
        });
        renderer.drawMesh('box', {
          x: 6.1, y: 3.4, z,
          sx: 0.28, sy: 6.8, sz: 0.28,
          color: '#94a3b8', roughness: 0.35, metallic: 0.8, tex: 'metal',
        });
        renderer.drawMesh('box', {
          x: 0, y: 6.55, z,
          sx: 12.6, sy: 0.26, sz: 0.32,
          color: '#94a3b8', roughness: 0.35, metallic: 0.8, tex: 'metal',
        });
        // Green Highway Directional Sign Board with white outer frame
        renderer.drawMesh('box', {
          x: -1.8, y: 5.95, z: z + 0.18,
          sx: 4.8, sy: 1.55, sz: 0.12,
          color: '#f1f5f9', roughness: 0.5,
        });
        renderer.drawMesh('box', {
          x: -1.8, y: 5.95, z: z + 0.21,
          sx: 4.6, sy: 1.38, sz: 0.1,
          color: '#ffffff', tex: 'highwaySign', roughness: 0.42,
        });
        renderer.drawMesh('box', {
          x: 2.8, y: 5.95, z: z + 0.18,
          sx: 3.4, sy: 1.35, sz: 0.12,
          color: '#f1f5f9', roughness: 0.5,
        });
        renderer.drawMesh('box', {
          x: 2.8, y: 5.95, z: z + 0.21,
          sx: 3.2, sy: 1.18, sz: 0.1,
          color: '#ffffff', tex: 'highwaySign', roughness: 0.42,
        });
      } else {
        drawStreetLamp3D(renderer, -6.2, z, 1, 5.4, '#e5e7eb');
        drawStreetLamp3D(renderer, 6.2, z, -1, 5.4, '#e5e7eb');
        drawPalmTree3D(renderer, -9.6, z + 3.5, 1.05, this.timeSec + i);
      }
    }

    // VCPD Pursuit Helicopter overhead
    const chaseHeliX = heliX * 1.15;
    const chaseHeliZ = heliZ - 5.0;
    drawHelicopter3D(renderer, {
      x: chaseHeliX, y: 8.6, z: chaseHeliZ,
      yaw: Math.atan2(heliX - chaseHeliX, heliZ - chaseHeliZ),
      pitch: 0.16,
      roll: Math.cos(this.timeSec * 1.8) * 0.14,
      rotorPhase: this.timeSec * 25,
      searchlightX: searchX,
      searchlightZ: searchZ,
      sirenPhase: this.timeSec,
      scale: 0.95,
    });

    // Traffic & Obstacles ("POLICE 729" SUVs, civilian traffic, Jersey barriers, cash bags)
    for (const e of this.entities) {
      const ex = LANES[e.lane];
      if (e.kind === 'cop') {
        drawVehicle3D(renderer, {
          x: ex, z: e.z, yaw: Math.PI,
          wheelSpin: this.wheelSpin * 0.7,
          isPolice: true, isSuv: true, sirenPhase: this.timeSec, glowColor: '#000000',
        });
      } else if (e.kind === 'civilian') {
        drawVehicle3D(renderer, {
          x: ex, z: e.z, yaw: Math.PI,
          wheelSpin: this.wheelSpin * 0.6,
          bodyColor: e.civColor || '#facc15',
          glowColor: '#000000',
          isPolice: false,
          isCivilian: true,
        });
      } else if (e.kind === 'barrier') {
        renderer.drawMesh('jersey', {
          x: ex, y: 0.52, z: e.z,
          sx: 2.25, sy: 1.04, sz: 0.72,
          color: '#d1d5db', tex: 'concrete', roughness: 0.85,
        });
        renderer.drawMesh('sphere', {
          x: ex - 0.85, y: 1.15, z: e.z,
          sx: 0.20, sy: 0.20, sz: 0.20,
          color: '#f59e0b', emissive: '#f97316', emissiveMult: Math.sin(this.timeSec * 14) > 0 ? 1.1 : 0.15,
        });
        renderer.drawMesh('sphere', {
          x: ex + 0.85, y: 1.15, z: e.z,
          sx: 0.20, sy: 0.20, sz: 0.20,
          color: '#f59e0b', emissive: '#f97316', emissiveMult: Math.sin(this.timeSec * 14) > 0 ? 0.15 : 1.1,
        });
      } else {
        renderer.drawMesh('box', {
          x: ex, y: 0.55 + Math.sin(this.timeSec * 6) * 0.12, z: e.z,
          ry: this.timeSec * 2.5,
          sx: 0.88, sy: 0.52, sz: 0.62,
          color: '#15803d', tex: 'cash', roughness: 0.55,
        });
      }
    }

    // Player Getaway Sports Car with brake-light flare & shield damage wear
    const blink = this.invulnTimer > 0 && Math.floor(this.timeSec * 16) % 2 === 0;
    const damageRatio = clamp(1 - this.shields / Math.max(1, this.maxShields), 0, 1);
    if (!blink) {
      drawVehicle3D(renderer, {
        x: this.carX, z: 0, yaw: this.carYaw,
        roll: this.carRoll, pitch: this.carPitch,
        wheelSpin: -this.wheelSpin, steerAngle: this.steerAngle,
        bodyColor: this.carColor,
        glowColor: isNight ? this.underglow : '#000000',
        brakeLight: this.brakeTimer > 0,
        damageRatio,
      });

      // Dual Nitro Afterburner Flame Cones when boosting
      if (this.nitroTimer > 0) {
        const flLen = 1.2 + Math.sin(this.timeSec * 45) * 0.25;
        for (const sx of [-0.42, 0.42]) {
          renderer.drawMesh('cone', {
            x: this.carX + sx, y: 0.34, z: 2.15 + flLen * 0.4,
            rx: Math.PI * 0.5,
            sx: 0.24, sy: flLen, sz: 0.24,
            color: '#e0f2fe', emissive: '#00e5c3', emissiveMult: 1.8, alpha: 0.85,
          });
        }
      }
    }

    // Falling angled 3D rain streaks in storm biome
    if (isRain) {
      for (let r = 0; r < 24; r++) {
        const rx = ((r * 3.7 + Math.sin(r * 1.9) * 3) % 13) - 6.5;
        const ry = 6.2 - ((this.timeSec * 14 + r * 0.9) % 6.2);
        const rz = -18 + ((r * 2.9 + this.timeSec * 18) % 24);
        renderer.drawMesh('box', {
          x: rx, y: ry, z: rz,
          rx: 0.22,
          sx: 0.018, sy: 0.65, sz: 0.018,
          color: '#cbd5e1', emissive: '#94a3b8', emissiveMult: 0.3, alpha: 0.38,
        });
      }
    }

    renderer.beginGlowPass();
    if (this.nitroTimer > 0) {
      renderer.drawGlowSprite(this.carX - 0.42, 0.38, 2.2, 1.55, '#00e5c3', 0.9);
      renderer.drawGlowSprite(this.carX + 0.42, 0.38, 2.2, 1.55, '#ff4d8d', 0.9);
    }
    if (isNight || isRain) {
      renderer.drawGlowSprite(searchX, 0.14, searchZ, 3.6, '#fef3c7', 0.28);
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
      specialLabel: t(this.lang, 'heists.hud.brakeBtn'),
      specialDisabled: false,
      showSteerBtns: true,
      hideMoveStick: true,
      enableTapAim: true,
      showFireBtn: false,
      showAdsBtn: false,
      showAimStick: false,
      showLookStick: false,
      showWeaponBar: false,
      alertDanger: this.shields <= 1,
    };
  }
}
