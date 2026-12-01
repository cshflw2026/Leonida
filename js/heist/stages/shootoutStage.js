// Stage 4 (MANDATORY): 3D Police Shootout — Vice Bank Plaza Blockade
// Features: 5 police archetypes + APC boss with rotating turret, 4 detailed weapons, brass shell casings,
// sniper laser telegraphs, chipping Jersey concrete barriers, framed glass, scorch decals, dynamic explosion/siren point lights,
// real PCF shadows, and 16-joint capsule Verlet Ragdoll Physics.

import {
  DIFFICULTIES,
  HEIST_SPECIALIST_MAP,
  HEIST_WEAPONS,
} from '../contracts.js';
import { ENEMY_ARCHETYPES, createEnemyAgent, decideEnemyAction } from '../ai.js';
import {
  JOINT,
  RAGDOLL_POOL_SIZE,
  RagdollPool,
  applyPointImpulse,
} from '../ragdoll.js';
import { clamp, dampAngle, raycastBoxes2D } from '../webgl/math.js';
import {
  drawCharacter3D,
  drawCharacterShadow,
  drawEnemyHpBar3D,
  drawFirstPersonViewmodel3D,
  drawHelicopter3D,
  drawHelicopterShadow,
  drawMedkit3D,
  drawRagdoll3D,
  drawRagdollShadow,
  drawStreetLamp3D,
  drawStreetTree3D,
  drawUrbanBuilding3D,
  drawVehicle3D,
  drawVehicleShadow,
} from '../webgl/sceneHelpers.js';
import {
  playBulletWhizz,
  playCasingClink,
  playDopplerSiren,
  playExplosion,
  playFootstep,
  playGlassShatter,
  playRicochet,
  playWeaponShot,
} from '../audio.js';
import { hapticHeavy, hapticLight, hapticSuccess } from '../../haptics.js';
import { t } from '../../data/i18n.js';

export class ShootoutStage {
  constructor({ contract, run, lang, camera, particles, music, aimAssist = true, bloodMode = 'full', reducedMotion = false }) {
    this.contract = contract;
    this.run = run;
    this.lang = lang;
    this.camera = camera;
    this.particles = particles;
    this.music = music;
    this.aimAssist = Boolean(aimAssist);
    this.bloodMode = bloodMode || 'full';
    this.reducedMotion = Boolean(reducedMotion);
    this._lastStepIdx = 0;

    const diff = DIFFICULTIES[run.difficulty] || DIFFICULTIES.standard;
    let bonusArmor = 0;
    let extraGrenades = 0;
    let dmgMult = 1.0;
    for (const cid of run.crewIds || []) {
      const p = HEIST_SPECIALIST_MAP[cid]?.perks;
      if (p?.bonusArmor) bonusArmor += p.bonusArmor;
      if (p?.extraGrenades) extraGrenades += p.extraGrenades;
      if (p?.damageMult) dmgMult *= p.damageMult;
    }

    this.enemyHpMult = diff.enemyMult * (contract.modifier?.enemyMult || 1.0);
    this.enemyDmgMult = diff.enemyMult;
    this.playerDmgMult = dmgMult * 1.25;

    this.player = {
      x: 0,
      z: 13.5,
      yaw: Math.PI,
      pitch: 0,
      targetYaw: Math.PI,
      speed: 6.9,
      hp: Math.round((165 + bonusArmor) * diff.armorMult),
      maxHp: Math.round((165 + bonusArmor) * diff.armorMult),
      walkPhase: 0,
      moving: false,
      inCover: false,
      coverId: null,
      flashHit: 0,
      invuln: 0,
      recoilKick: 0,
      recoilPitch: 0,
      recoilYaw: 0,
      ads: false,
      adsFrac: 0,
      eyeY: 1.66,
    };

    this.weaponIndex = Math.max(0, HEIST_WEAPONS.findIndex((w) => w.id === run.weaponId));
    if (this.weaponIndex < 0) this.weaponIndex = 0;
    this.ammoByWeapon = {};
    for (const w of HEIST_WEAPONS) this.ammoByWeapon[w.id] = w.magSize;
    this.fireCooldown = 0;
    this.reloadTimer = 0;
    this.muzzleFlashTimer = 0;
    this.hitMarkerTimer = 0;
    this.muzzlePos = { x: 0, y: 1.5, z: 13 };
    this.grenadesLeft = 2 + extraGrenades;
    this.thrownGrenades = [];
    this.blastLights = []; // { x, y, z, timer, maxTimer }

    // Destructible concrete Jersey barriers & framed armored glass partitions
    this.covers = [
      { id: 1, x: -4.2, z: 7.5, halfW: 1.55, halfD: 0.55, height: 1.25, hp: 160, maxHp: 160, kind: 'concrete' },
      { id: 2, x: 4.2, z: 7.5, halfW: 1.55, halfD: 0.55, height: 1.25, hp: 160, maxHp: 160, kind: 'concrete' },
      { id: 3, x: 0, z: 2.2, halfW: 1.9, halfD: 0.6, height: 1.2, hp: 180, maxHp: 180, kind: 'concrete' },
      { id: 4, x: -6.8, z: -3.2, halfW: 1.4, halfD: 0.55, height: 1.25, hp: 140, maxHp: 140, kind: 'concrete' },
      { id: 5, x: 6.8, z: -3.2, halfW: 1.4, halfD: 0.55, height: 1.25, hp: 140, maxHp: 140, kind: 'concrete' },
      { id: 6, x: -2.2, z: 4.6, halfW: 1.35, halfD: 0.14, height: 1.75, hp: 35, maxHp: 35, kind: 'glass' },
      { id: 7, x: 2.2, z: 4.6, halfW: 1.35, halfD: 0.14, height: 1.75, hp: 35, maxHp: 35, kind: 'glass' },
    ];

    this.barrels = [
      { id: 1, x: -5.4, z: -0.5, hp: 40, exploded: false },
      { id: 2, x: 5.4, z: -0.5, hp: 40, exploded: false },
      { id: 3, x: 0, z: -7.5, hp: 45, exploded: false },
    ];

    // Collectible Tactical Trauma Medkits (+45 HP) placed around cover courtyard
    this.medkits = [
      { id: 1, x: -7.6, z: 4.4, active: true },
      { id: 2, x: 7.6, z: 4.4, active: true },
    ];
    this.nextMedkitId = 3;
    this.lockedEnemy = null;

    const approachWaveDelta = run.approach === 'stealth' ? -1 : run.approach === 'loud' ? 1 : 0;
    this.totalWaves = clamp(contract.shootoutWaves + approachWaveDelta, 2, 5);
    this.waveIndex = 0;
    this.enemies = [];
    this.enemyBullets = [];
    this.nextEnemyId = 1;

    this.ragdolls = new RagdollPool(RAGDOLL_POOL_SIZE);

    this.kills = 0;
    this.headshots = 0;
    this.combo = 0;
    this.comboTimer = 0;
    this.maxCombo = 0;
    this.styleScore = 0;
    this.damageTaken = 0;
    this.lastDamageAngle = 0;
    this.hurtPulseTimer = 0;
    this.hurtFlashCooldown = 0;
    this.timeSec = 0;
    this.waveBannerTimer = 1.6;
    this.victoryDelayTimer = 0;
    this.completed = false;
    this.failed = false;
    this.sirenTimer = 2.0;

    // Sheltering bank plaza bystanders cowering behind portico columns
    this.bystanders = [
      { id: 1, x: -10.5, z: 15.8, yaw: 0.3, skinColor: '#e2b293', hairColor: '#271c15', bodyColor: '#4b5563', pantsColor: '#1e293b' },
      { id: 2, x: -5.8, z: 16.0, yaw: -0.2, skinColor: '#c68b67', hairColor: '#171717', bodyColor: '#3b495e', pantsColor: '#334155' },
      { id: 3, x: 5.8, z: 16.0, yaw: 0.25, skinColor: '#8d5524', hairColor: '#111827', bodyColor: '#5c4f44', pantsColor: '#1f2937' },
      { id: 4, x: 10.5, z: 15.8, yaw: -0.35, skinColor: '#f1c27d', hairColor: '#78350f', bodyColor: '#3f4e45', pantsColor: '#1e293b' },
    ];

    this._spawnWave(0);
    this.music?.setIntensity(2);
    playDopplerSiren();
    this.camera.startSweep(
      { x: 0, y: 2.8, z: 16.5, tx: 0, ty: 1.5, tz: -4 },
      { x: 0, y: 1.66, z: 13.5, tx: 0, ty: 1.55, tz: 4, fovDeg: 70 },
      0.8
    );
  }

  setAimAssist(flag) {
    this.aimAssist = Boolean(flag);
  }

  getActiveWeapon() {
    return HEIST_WEAPONS[this.weaponIndex] || HEIST_WEAPONS[0];
  }

  _spawnWave(idx) {
    this.waveIndex = idx;
    this.waveBannerTimer = 1.4;
    const isFinalWave = idx === this.totalWaves - 1;
    const pool = idx === 0
      ? ['rusher', 'flanker', 'rusher']
      : idx === 1
        ? ['rusher', 'flanker', 'shield', 'sniper']
        : ['rusher', 'flanker', 'shield', 'sniper', 'flanker'];

    // Wave-clear adrenaline recovery (heal +40% maxHP, top up magazine, replenish +1 grenade & courtyard medkits)
    if (idx > 0) {
      const healAmt = Math.round(this.player.maxHp * 0.4);
      this.player.hp = Math.min(this.player.maxHp, this.player.hp + healAmt);
      const w = this.getActiveWeapon();
      this.ammoByWeapon[w.id] = w.magSize;
      this.reloadTimer = 0;
      if (this.grenadesLeft < 3) this.grenadesLeft++;
      for (const mk of this.medkits) {
        if (mk.id <= 2) mk.active = true;
      }
      this.particles.spawnBurst(this.player.x, 1.1, this.player.z, '#2ee59d', 16, { speed: 6, life: 0.45 });
      hapticSuccess();
    }

    const skins = ['#e2b293', '#c68b67', '#8d5524', '#f1c27d'];
    const hairs = ['#1c1917', '#451a03', '#78350f', '#334155'];
    for (let i = 0; i < pool.length; i++) {
      const laneX = ((i % 5) - 2) * 4.4;
      const spawnZ = -13.5 - Math.floor(i / 5) * 3.0;
      const en = createEnemyAgent({
        id: this.nextEnemyId++,
        archetypeId: pool[i],
        x: laneX,
        z: spawnZ,
        hpMult: this.enemyHpMult,
      });
      en.smoothYaw = en.yaw;
      en.wheelSpin = 0;
      en.recoil = 0;
      en.skinColor = skins[(en.id + i) % skins.length];
      en.hairColor = hairs[(en.id * 3 + i) % hairs.length];
      this.enemies.push(en);
    }

    if (isFinalWave && (this.contract.hasApcBoss || this.run.difficulty === 'elite')) {
      const apc = createEnemyAgent({
        id: this.nextEnemyId++,
        archetypeId: 'apc_boss',
        x: 0,
        z: -15.5,
        hpMult: this.enemyHpMult,
      });
      apc.smoothYaw = apc.yaw;
      apc.wheelSpin = 0;
      apc.recoil = 0;
      this.enemies.push(apc);
    }
  }

  _resolveArenaCollision(ent, r = 0.5) {
    ent.x = clamp(ent.x, -13.6, 13.6);
    ent.z = clamp(ent.z, -15.6, 15.6);
    for (let i = 0; i < this.covers.length; i++) {
      const c = this.covers[i];
      if (c.hp <= 0) continue;
      const minX = c.x - c.halfW - r;
      const maxX = c.x + c.halfW + r;
      const minZ = c.z - c.halfD - r;
      const maxZ = c.z + c.halfD + r;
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

  _findAimAssistTarget(aimYaw, maxRange = 36, minDot = 0.05) {
    const fx = Math.sin(aimYaw);
    const fz = Math.cos(aimYaw);
    const eyeY = this.player.inCover ? 1.02 : 1.66;
    let bestEnemy = null;
    let bestScore = -999;
    let bestYaw = aimYaw;
    let bestPitch = 0;
    for (const en of this.enemies) {
      if (!en.alive) continue;
      const arch = ENEMY_ARCHETYPES[en.archetypeId] || ENEMY_ARCHETYPES.rusher;
      const dx = en.x - this.player.x;
      const dz = en.z - this.player.z;
      const d = Math.hypot(dx, dz);
      if (d > maxRange || d < 0.2) continue;
      const dot = (dx / d) * fx + (dz / d) * fz;
      if (dot > minDot || d < 8.5) {
        const score = dot * 2.4 - d * 0.035 + (d < 8.5 ? 0.5 : 0);
        if (score > bestScore) {
          bestScore = score;
          bestEnemy = en;
          bestYaw = Math.atan2(dx, dz);
          const chestY = arch.isBoss ? 1.32 : 1.24 * arch.scale;
          bestPitch = clamp(Math.atan2(chestY - eyeY, d), -0.58, 0.58);
        }
      }
    }
    return bestEnemy ? { enemy: bestEnemy, yaw: bestYaw, pitch: bestPitch } : null;
  }

  onTapAim(nx, ny) {
    if (this.completed || this.failed) return;
    if (this.aimAssist) {
      const w = this.getActiveWeapon();
      const tapYaw = this.player.yaw - nx * 0.32;
      const lock = this._findAimAssistTarget(tapYaw, w.range + 6, 0.55);
      if (lock) {
        this.player.yaw = dampAngle(this.player.yaw, lock.yaw, 18, 0.08);
        this.player.targetYaw = this.player.yaw;
        this.player.pitch = clamp(this.player.pitch + (lock.pitch - this.player.pitch) * 0.72, -0.58, 0.58);
      }
    }
    this._tryFire(true);
  }

  onAction(action) {
    if (this.completed || this.failed) return;
    if (action === 'ads_toggle') {
      hapticLight();
      return;
    }
    if (action === 'reload') {
      const w = this.getActiveWeapon();
      if (this.reloadTimer <= 0 && this.ammoByWeapon[w.id] < w.magSize) {
        this.reloadTimer = w.reloadSec;
        hapticLight();
      }
      return;
    }

    if (action === 'cover') {
      if (this.player.inCover) {
        this.player.inCover = false;
        this.player.coverId = null;
      } else {
        let best = null;
        let bestD = 3.8;
        for (const c of this.covers) {
          if (c.hp <= 0 || c.kind === 'glass') continue;
          const d = Math.hypot(c.x - this.player.x, c.z - this.player.z);
          if (d < bestD) {
            bestD = d;
            best = c;
          }
        }
        if (best) {
          this.player.x = clamp(this.player.x, best.x - best.halfW * 0.7, best.x + best.halfW * 0.7);
          this.player.z = best.z + best.halfD + 0.62;
          this.player.inCover = true;
          this.player.coverId = best.id;
          hapticLight();
        }
      }
      return;
    }

    if (action === 'special' && this.grenadesLeft > 0) {
      this.grenadesLeft--;
      const dirX = Math.sin(this.player.yaw);
      const dirZ = Math.cos(this.player.yaw);
      this.thrownGrenades.push({
        x: this.player.x + dirX * 0.6,
        y: 1.25,
        z: this.player.z + dirZ * 0.6,
        vx: dirX * 11.5,
        vy: 6.5,
        vz: dirZ * 11.5,
        fuse: 0.95,
      });
      hapticLight();
      return;
    }

    if (action === 'primary') {
      this._tryFire(false);
      return;
    }

    if (action === 'cycle_weapon') {
      this.weaponIndex = (this.weaponIndex + 1) % HEIST_WEAPONS.length;
      this.reloadTimer = 0;
      hapticLight();
      return;
    }

    if (action.startsWith('weapon_')) {
      const idx = parseInt(action.slice(7), 10) - 1;
      if (idx >= 0 && idx < HEIST_WEAPONS.length) {
        this.weaponIndex = idx;
        this.reloadTimer = 0;
        hapticLight();
      }
    }
  }

  _detonateExplosion(ox, oy, oz, radius = 6.2, peakDmg = 135) {
    playExplosion();
    hapticHeavy();
    this.camera.addTrauma(0.75);
    this.camera.triggerHitStop(0.045);

    // Fireballs, debris, smoke plumes & permanent scorch decal
    if (typeof this.particles.spawnExplosionFireball === 'function') {
      this.particles.spawnExplosionFireball(ox, oy, oz, radius);
    } else {
      this.particles.spawnBurst(ox, oy + 0.5, oz, '#ff8a4c', 26, { speed: 13, size: 0.24, life: 0.65 });
      this.particles.spawnSmoke(ox, oy + 0.6, oz, '#64748b', 6, { speed: 3.2, size: 0.62, life: 1.1 });
      this.particles.spawnScorchDecal(ox, oz, radius * 0.58, 10.0);
    }
    this.blastLights.push({ x: ox, y: oy + 1.4, z: oz, timer: 0.45, maxTimer: 0.45 });

    this.ragdolls.applyBlast({ x: ox, y: oy, z: oz }, 10.5, radius * 1.15);

    for (const c of this.covers) {
      if (c.hp <= 0) continue;
      const d = Math.hypot(c.x - ox, c.z - oz);
      if (d < radius) {
        const dmg = peakDmg * (1 - d / radius);
        this._damageCover(c, dmg, c.x, c.z);
      }
    }

    for (const b of this.barrels) {
      if (b.exploded) continue;
      if (Math.hypot(b.x - ox, b.z - oz) < radius * 0.8) {
        b.exploded = true;
        this._detonateExplosion(b.x, 0.5, b.z, 6.4, 145);
      }
    }

    for (const en of this.enemies) {
      if (!en.alive) continue;
      const dx = en.x - ox;
      const dz = en.z - oz;
      const d = Math.hypot(dx, dz);
      if (d < radius) {
        const falloff = 1 - d / radius;
        const dmg = Math.round(peakDmg * falloff);
        const dirX = d > 0.01 ? dx / d : 0;
        const dirZ = d > 0.01 ? dz / d : -1;
        this._damageEnemy(en, dmg, { x: en.x, y: 1.0, z: en.z }, dirX * 10.5 * falloff, 3.2 * falloff, dirZ * 10.5 * falloff, false);
      }
    }
  }

  _damageCover(cover, dmg, hitX, hitZ) {
    if (cover.hp <= 0) return;
    cover.hp -= dmg;
    if (cover.kind === 'glass') {
      this.particles.spawnBurst(hitX, 1.0, hitZ, '#cbd5e1', 7, { speed: 5.5, size: 0.08, glow: false, life: 0.45 });
      if (cover.hp <= 0) {
        playGlassShatter();
        this.particles.spawnBurst(cover.x, 1.0, cover.z, '#e2e8f0', 20, { speed: 8.5, size: 0.14, glow: false, life: 0.7 });
      }
    } else {
      this.particles.spawnImpactDust(hitX, 0.8, hitZ, 4);
      if (cover.hp <= 0) {
        this.particles.spawnBurst(cover.x, 0.7, cover.z, '#78716c', 18, { speed: 7.5, size: 0.16, glow: false, life: 0.6 });
        this.particles.spawnSmoke(cover.x, 0.6, cover.z, '#94a3b8', 5, { speed: 2.4, size: 0.5, life: 0.9 });
        if (this.player.coverId === cover.id) {
          this.player.inCover = false;
          this.player.coverId = null;
        }
      }
    }
  }

  _damageEnemy(en, dmg, hitPoint, impX, impY, impZ, isHeadshot) {
    en.hp -= dmg;
    if (en.hp <= 0) {
      en.alive = false;
      this.kills++;
      if (isHeadshot) this.headshots++;
      this.combo++;
      this.comboTimer = 4.2;
      if (this.combo > this.maxCombo) this.maxCombo = this.combo;

      const arch = ENEMY_ARCHETYPES[en.archetypeId] || ENEMY_ARCHETYPES.rusher;
      this.styleScore += arch.scoreValue + (isHeadshot ? 100 : 0) + this.combo * 35;

      this.ragdolls.spawn({
        x: en.x,
        y: 0,
        z: en.z,
        yaw: en.smoothYaw ?? en.yaw,
        scale: arch.isBoss ? 1.35 : arch.scale,
        color: arch.color,
        accent: arch.accent,
        hitPoint,
        impulse: {
          x: clamp(impX, -5.6, 5.6),
          y: clamp(impY, -0.5, 2.2),
          z: clamp(impZ, -5.6, 5.6),
        },
      });

      this.particles.spawnBurst(hitPoint.x, hitPoint.y, hitPoint.z, arch.accent, 10, { speed: 7, life: 0.35 });
      if (arch.isBoss) {
        this.particles.spawnSmoke(en.x, 1.0, en.z, '#475569', 8, { speed: 4, size: 0.75, life: 1.3 });
        this.particles.spawnScorchDecal(en.x, en.z, 3.2, 12.0);
      } else {
        this.particles.spawnBloodSplatter(hitPoint.x, hitPoint.y, hitPoint.z, impX, 0.45, impZ, isHeadshot ? 20 : 14);
        this.particles.spawnBloodPool(en.x, en.z, 1.25, 15.0);
      }

      const anyLeft = this.enemies.some((e) => e.alive);
      if (!anyLeft && this.waveIndex >= this.totalWaves - 1) {
        this.camera.triggerKillCam(0.75);
        this.camera.addTrauma(0.5);
        this.victoryDelayTimer = 1.4;
      } else {
        this.camera.triggerHitStop(0.032);
        this.camera.addTrauma(0.18);
      }
      hapticSuccess();
    } else {
      en.flinchTimer = 0.2;
      const len = Math.hypot(impX, impZ) || 1;
      en.flinchDirX = impX / len;
      en.flinchDirZ = impZ / len;
      const arch = ENEMY_ARCHETYPES[en.archetypeId] || ENEMY_ARCHETYPES.rusher;
      if (!arch.isBoss) {
        this.particles.spawnBloodSplatter(hitPoint.x, hitPoint.y, hitPoint.z, impX, 0.25, impZ, 7);
      } else {
        this.particles.spawnBurst(hitPoint.x, hitPoint.y, hitPoint.z, '#ff8a4c', 6, { speed: 6, life: 0.25 });
      }
    }
  }

  _tryFire(applyGenerousAssist = false) {
    const w = this.getActiveWeapon();
    if (this.reloadTimer > 0 || this.fireCooldown > 0) return;
    if (this.ammoByWeapon[w.id] <= 0) {
      this.reloadTimer = w.reloadSec;
      return;
    }

    this.ammoByWeapon[w.id]--;
    this.fireCooldown = w.fireIntervalSec;
    this.muzzleFlashTimer = 0.065;
    const adsFrac = this.player.adsFrac || 0;
    const adsSpreadMult = 1.0 - 0.58 * adsFrac;
    const adsRecoilMult = 1.0 - 0.48 * adsFrac;
    this.player.recoilKick = clamp(this.player.recoilKick + w.recoil * 1.45 * adsRecoilMult, 0, 1.0);

    const eyeX = this.player.x;
    const eyeY = this.player.inCover
      ? (this.player.eyeY !== undefined ? Math.max(1.38, this.player.eyeY) : 1.46)
      : (this.player.eyeY !== undefined ? this.player.eyeY : 1.66);
    const eyeZ = this.player.z;
    let aimYaw = this.player.yaw + (this.player.recoilYaw || 0);
    let aimPitch = clamp((this.player.pitch || 0) + (this.player.recoilPitch || 0), -0.62, 0.62);

    if (this.aimAssist || applyGenerousAssist) {
      const lock = this._findAimAssistTarget(this.player.yaw, w.range + 6, applyGenerousAssist ? 0.42 : 0.86);
      if (lock) {
        const pull = applyGenerousAssist ? 0.72 : 0.36;
        this.player.yaw = dampAngle(this.player.yaw, lock.yaw, 24, pull * 0.08);
        this.player.targetYaw = this.player.yaw;
        this.player.pitch = clamp((this.player.pitch || 0) + (lock.pitch - (this.player.pitch || 0)) * pull, -0.58, 0.58);
        aimYaw = this.player.yaw + (this.player.recoilYaw || 0);
        aimPitch = clamp(this.player.pitch + (this.player.recoilPitch || 0), -0.62, 0.62);
        this.lockedEnemy = lock.enemy;
      }
    }

    playWeaponShot(w.id);
    hapticLight();
    this.camera.addTrauma(w.recoil * 0.14 * adsRecoilMult);

    // Barrel muzzle position in first-person view space
    const sy = Math.sin(aimYaw), cy = Math.cos(aimYaw);
    const cp = Math.cos(aimPitch), sp = Math.sin(aimPitch);
    const rx = -cy, rz = sy;
    const mx = eyeX + rx * (0.11 * (1 - adsFrac)) + sy * cp * 0.72;
    const my = eyeY - (0.13 - 0.05 * adsFrac) * cp + sp * 0.72;
    const mz = eyeZ + rz * (0.11 * (1 - adsFrac)) + cy * cp * 0.72;
    this.muzzlePos.x = mx;
    this.muzzlePos.y = my;
    this.muzzlePos.z = mz;

    // Eject spinning brass shell casing from right ejection port + subtle muzzle gunsmoke puff
    this.particles.spawnShellCasing(mx - sy * 0.2, my + 0.02, mz - cy * 0.2, aimYaw);
    playCasingClink();
    this.particles.spawnSmoke(mx, my, mz, '#cbd5e1', 1, { speed: 1.2, size: 0.16, life: 0.25 });

    let landedHit = false;
    const effSpread = w.spreadRad * adsSpreadMult;
    for (let p = 0; p < w.pellets; p++) {
      const spreadYaw = (Math.random() - 0.5) * effSpread * 2;
      const spreadPitch = (Math.random() - 0.5) * effSpread * 1.4;
      const pyaw = aimYaw + spreadYaw;
      const ppitch = clamp(aimPitch + spreadPitch, -0.65, 0.65);
      const pcp = Math.cos(ppitch);
      const dx = Math.sin(pyaw) * pcp;
      const dy = Math.sin(ppitch);
      const dz = Math.cos(pyaw) * pcp;
      const horizDenom = dx * dx + dz * dz + 1e-6;
      const horizLen = Math.hypot(dx, dz);

      let bestDist = w.range;
      if (dy < -0.015) {
        const tGround = -eyeY / dy;
        if (tGround > 0.3 && tGround < bestDist) bestDist = tGround;
      }
      let hitKind = null;
      let hitObj = null;

      for (const b of this.barrels) {
        if (b.exploded) continue;
        const t = ((b.x - eyeX) * dx + (b.z - eyeZ) * dz) / horizDenom;
        if (t > 0.2 && t < bestDist) {
          const hx = eyeX + dx * t;
          const hy = eyeY + dy * t;
          const hz = eyeZ + dz * t;
          if (hy >= 0 && hy <= 1.38 && Math.hypot(hx - b.x, hz - b.z) < 0.6) {
            bestDist = t;
            hitKind = 'barrel';
            hitObj = b;
          }
        }
      }

      if (horizLen > 0.05) {
        const hdx = dx / horizLen;
        const hdz = dz / horizLen;
        for (const c of this.covers) {
          if (c.hp <= 0) continue;
          if (this.player.inCover && c.id === this.player.coverId) continue;
          const t2d = raycastBoxes2D(eyeX, eyeZ, hdx, hdz, bestDist * horizLen, [c]);
          const t3d = t2d / horizLen;
          if (t3d > 0.2 && t3d < bestDist) {
            const hy = eyeY + dy * t3d;
            const curH = c.kind === 'glass' ? c.height : c.height * (0.52 + 0.48 * clamp(c.hp / c.maxHp, 0.25, 1.0));
            if (hy >= 0 && hy <= curH + 0.06) {
              bestDist = t3d;
              hitKind = 'cover';
              hitObj = c;
            }
          }
        }
      }

      for (const en of this.enemies) {
        if (!en.alive) continue;
        const arch = ENEMY_ARCHETYPES[en.archetypeId] || ENEMY_ARCHETYPES.rusher;
        const hitR = arch.isBoss ? 1.55 : 0.72 * arch.scale;
        const maxH = arch.isBoss ? 2.15 : 1.94 * arch.scale;
        const t = ((en.x - eyeX) * dx + (en.z - eyeZ) * dz) / horizDenom;
        if (t > 0.2 && t < bestDist) {
          const hx = eyeX + dx * t;
          const hy = eyeY + dy * t;
          const hz = eyeZ + dz * t;
          if (hy >= -0.05 && hy <= maxH && Math.hypot(hx - en.x, hz - en.z) < hitR) {
            bestDist = t;
            hitKind = 'enemy';
            hitObj = en;
          }
        }
      }

      if (!hitKind) {
        for (const rb of this.ragdolls.bodies) {
          if (!rb.active) continue;
          const rxp = rb.pos[JOINT.CHEST * 3];
          const ryp = rb.pos[JOINT.CHEST * 3 + 1];
          const rzp = rb.pos[JOINT.CHEST * 3 + 2];
          const t = (rxp - eyeX) * dx + (ryp - eyeY) * dy + (rzp - eyeZ) * dz;
          if (t > 0.2 && t < bestDist) {
            const hx = eyeX + dx * t;
            const hy = eyeY + dy * t;
            const hz = eyeZ + dz * t;
            if (Math.hypot(hx - rxp, hy - ryp, hz - rzp) < 0.78) {
              bestDist = t;
              hitKind = 'ragdoll';
              hitObj = { body: rb, hx: rxp, hy: ryp, hz: rzp };
            }
          }
        }
      }

      const endX = eyeX + dx * bestDist;
      const endY = Math.max(0.03, eyeY + dy * bestDist);
      const endZ = eyeZ + dz * bestDist;
      this.particles.spawnTracer(mx, my, mz, endX, endY, endZ, w.tracerColor);

      if (hitKind === 'barrel' && hitObj) {
        landedHit = true;
        hitObj.hp -= w.damage;
        if (hitObj.hp <= 0 && !hitObj.exploded) {
          hitObj.exploded = true;
          this._detonateExplosion(hitObj.x, 0.5, hitObj.z, 6.2, 140);
        } else {
          this.particles.spawnBurst(endX, endY, endZ, '#ff8a4c', 6, { speed: 6, life: 0.25 });
        }
      } else if (hitKind === 'cover' && hitObj) {
        this._damageCover(hitObj, w.damage, endX, endZ);
        if (hitObj.kind === 'concrete') {
          playRicochet();
          this.particles.spawnBulletHole?.(endX, clamp(endY, 0.2, 1.1), hitObj.z + hitObj.halfD + 0.02, 0, 0.10, 18.0);
        }
      } else if (!hitKind && bestDist < w.range && endY <= 0.06) {
        this.particles.spawnImpactDust(endX, 0.06, endZ, 2);
        this.particles.spawnBulletHole?.(endX, 0.02, endZ, aimYaw, 0.09, 14.0);
      } else if (hitKind === 'enemy' && hitObj) {
        landedHit = true;
        const arch = ENEMY_ARCHETYPES[hitObj.archetypeId] || ENEMY_ARCHETYPES.rusher;
        const isHeadshot = !arch.isBoss && endY >= 1.36 * arch.scale;
        const dmg = Math.round(w.damage * this.playerDmgMult * (isHeadshot ? 1.55 : 1.0));
        const cappedImp = Math.min(5.2, w.impulse);
        this._damageEnemy(
          hitObj,
          dmg,
          { x: endX, y: endY, z: endZ },
          dx * cappedImp,
          isHeadshot ? 1.1 : 0.35,
          dz * cappedImp,
          isHeadshot
        );
      } else if (hitKind === 'ragdoll' && hitObj) {
        const cappedImp = Math.min(4.0, w.impulse * 0.75);
        applyPointImpulse(
          hitObj.body,
          { x: hitObj.hx, y: hitObj.hy, z: hitObj.hz },
          { x: dx * cappedImp, y: 0.75, z: dz * cappedImp },
          0.75
        );
        this.particles.spawnBloodSplatter(hitObj.hx, hitObj.hy, hitObj.hz, dx, 0.2, dz, 7);
      }
    }

    if (landedHit) {
      this.hitMarkerTimer = 0.14;
    }

    // Spring-back visual recoil kick + subtle controllable vertical climb (recovers cleanly between bursts)
    this.player.recoilPitch = clamp((this.player.recoilPitch || 0) + w.recoil * 0.052 * adsRecoilMult, 0, 0.14);
    this.player.recoilYaw = clamp((this.player.recoilYaw || 0) + (Math.random() - 0.5) * w.recoil * 0.02 * adsRecoilMult, -0.045, 0.045);
    this.player.pitch = clamp((this.player.pitch || 0) + w.recoil * 0.0022 * adsRecoilMult, -0.58, 0.58);

    if (this.ammoByWeapon[w.id] <= 0) {
      this.reloadTimer = w.reloadSec;
    }
  }

  update(dt, input) {
    if (this.completed || this.failed) return null;
    this.timeSec += dt;

    if (this.waveBannerTimer > 0) this.waveBannerTimer = Math.max(0, this.waveBannerTimer - dt);
    if (this.fireCooldown > 0) this.fireCooldown = Math.max(0, this.fireCooldown - dt);
    if (this.muzzleFlashTimer > 0) this.muzzleFlashTimer = Math.max(0, this.muzzleFlashTimer - dt);
    if (this.hitMarkerTimer > 0) this.hitMarkerTimer = Math.max(0, this.hitMarkerTimer - dt);
    if (this.player.recoilKick > 0) this.player.recoilKick = Math.max(0, this.player.recoilKick - dt * 7.5);
    if (this.player.flashHit > 0) this.player.flashHit = Math.max(0, this.player.flashHit - dt * 4);
    if (this.player.invuln > 0) this.player.invuln = Math.max(0, this.player.invuln - dt);
    if (this.hurtPulseTimer > 0) this.hurtPulseTimer = Math.max(0, this.hurtPulseTimer - dt);
    if (this.hurtFlashCooldown > 0) this.hurtFlashCooldown = Math.max(0, this.hurtFlashCooldown - dt);

    for (let i = this.blastLights.length - 1; i >= 0; i--) {
      this.blastLights[i].timer -= dt;
      if (this.blastLights[i].timer <= 0) this.blastLights.splice(i, 1);
    }

    if (this.comboTimer > 0) {
      this.comboTimer -= dt;
      if (this.comboTimer <= 0) this.combo = 0;
    }

    if (this.reloadTimer > 0) {
      this.reloadTimer -= dt;
      if (this.reloadTimer <= 0) {
        const w = this.getActiveWeapon();
        this.ammoByWeapon[w.id] = w.magSize;
      }
    }

    this.sirenTimer -= dt;
    if (this.sirenTimer <= 0) {
      this.sirenTimer = 5.5;
      playDopplerSiren();
    }

    if (this.victoryDelayTimer > 0) {
      this.victoryDelayTimer -= dt;
      this.ragdolls.step(dt, this.covers, 16);
      const eyeY = this.player.inCover ? 1.02 : 1.66;
      if (this.camera.followFirstPerson) {
        this.camera.followFirstPerson(this.player.x, eyeY, this.player.z, this.player.yaw, this.player.pitch || 0, dt, 70, 26);
      } else {
        this.camera.follow(this.player.x, 1.0, this.player.z, 0, 9.5, 11.8, dt, 6);
      }
      if (this.victoryDelayTimer <= 0) {
        this.completed = true;
        return {
          done: true,
          nextStage: 'ESCAPE',
          shootoutCleared: true,
          metrics: {
            cleared: true,
            kills: this.kills,
            headshots: this.headshots,
            maxCombo: this.maxCombo,
            styleScore: this.styleScore,
            damageTaken: this.damageTaken,
            ragdollsSpawned: this.ragdolls.totalSpawned,
          },
        };
      }
      return null;
    }

    // Sync ADS state & spring-back recoil recovery
    const wantAds = input.isAds ? input.isAds() : Boolean(this.player.ads);
    this.player.ads = wantAds;
    this.player.adsFrac += ((wantAds ? 1 : 0) - (this.player.adsFrac || 0)) * Math.min(1, dt * 16);
    const springDecay = Math.exp(-(wantAds ? 16 : 13) * dt);
    this.player.recoilPitch = (this.player.recoilPitch || 0) * springDecay;
    this.player.recoilYaw = (this.player.recoilYaw || 0) * springDecay;

    // Progressive FPS look sensitivity (fine micro-aiming + brisk wide turns, damped while ADS or on-target)
    const look = input.consumeLookDelta ? input.consumeLookDelta() : { dx: 0, dy: 0 };
    const adsSlow = 1.0 - 0.46 * this.player.adsFrac;
    const stickySlow = (this.aimAssist && this.lockedEnemy) ? 0.72 : 1.0;
    const sensX = (0.0033 + Math.min(0.0024, Math.abs(look.dx) * 0.00009)) * adsSlow * stickySlow;
    const sensY = (0.0027 + Math.min(0.0019, Math.abs(look.dy) * 0.00008)) * adsSlow * stickySlow;
    this.player.yaw -= look.dx * sensX;
    this.player.pitch = clamp((this.player.pitch || 0) - look.dy * sensY, -0.58, 0.58);
    if (input.aimActive) {
      this.player.yaw -= (input.aimX || 0) * 2.3 * adsSlow * stickySlow * dt;
      this.player.pitch = clamp((this.player.pitch || 0) - (input.aimZ || 0) * 1.65 * adsSlow * stickySlow * dt, -0.58, 0.58);
    }
    this.player.targetYaw = this.player.yaw;

    // Camera-relative first-person movement
    const mv = input.getMoveVector();
    const mvMag = Math.hypot(mv.x, mv.z);
    if (mvMag > 0.12) {
      if (this.player.inCover && mvMag > 0.45) {
        this.player.inCover = false;
        this.player.coverId = null;
      }
      const sy = Math.sin(this.player.yaw);
      const cy = Math.cos(this.player.yaw);
      const fwdAmt = -mv.z;
      const strafeAmt = mv.x;
      let wx = sy * fwdAmt - cy * strafeAmt;
      let wz = cy * fwdAmt + sy * strafeAmt;
      const wLen = Math.hypot(wx, wz) || 1;
      const mScale = Math.min(1, mvMag);
      wx = (wx / wLen) * mScale;
      wz = (wz / wLen) * mScale;
      this.player.x += wx * this.player.speed * dt;
      this.player.z += wz * this.player.speed * dt;
      this.player.walkPhase += dt * 11;
      this.player.moving = true;
      const stepIdx = Math.floor(this.player.walkPhase / Math.PI);
      if (stepIdx !== this._lastStepIdx) {
        this._lastStepIdx = stepIdx;
        playFootstep('cobble');
      }
    } else {
      this.player.moving = false;
    }
    this._resolveArenaCollision(this.player, 0.52);

    // Live FPS aim-assist crosshair lock highlight
    if (this.aimAssist) {
      const w = this.getActiveWeapon();
      const lock = this._findAimAssistTarget(this.player.yaw, w.range + 6, 0.72);
      this.lockedEnemy = lock ? lock.enemy : null;
    } else {
      this.lockedEnemy = null;
    }

    // Collect Trauma Medkit Crates (+45 HP)
    for (const mk of this.medkits) {
      if (!mk.active) continue;
      if (Math.hypot(this.player.x - mk.x, this.player.z - mk.z) < 1.35 && this.player.hp < this.player.maxHp) {
        mk.active = false;
        this.player.hp = Math.min(this.player.maxHp, this.player.hp + 45);
        this.particles.spawnBurst(mk.x, 0.8, mk.z, '#2ee59d', 16, { speed: 6, life: 0.4 });
        hapticSuccess();
      }
    }

    if (input.isFiring()) {
      this._tryFire(false);
    }

    for (let i = this.thrownGrenades.length - 1; i >= 0; i--) {
      const g = this.thrownGrenades[i];
      g.vy -= 18 * dt;
      g.x += g.vx * dt;
      g.y += g.vy * dt;
      g.z += g.vz * dt;
      if (g.y < 0.2) {
        g.y = 0.2;
        g.vy = Math.abs(g.vy) * 0.35;
        g.vx *= 0.6;
        g.vz *= 0.6;
      }
      g.fuse -= dt;
      if (g.fuse <= 0) {
        this._detonateExplosion(g.x, g.y, g.z, 6.5, 165);
        this.thrownGrenades.splice(i, 1);
      }
    }

    let aliveCount = 0;
    const underFire = this.fireCooldown > 0;
    for (const en of this.enemies) {
      if (!en.alive) continue;
      aliveCount++;
      const arch = ENEMY_ARCHETYPES[en.archetypeId] || ENEMY_ARCHETYPES.rusher;
      const dec = decideEnemyAction(en, this.player, this.covers, dt, underFire);

      en.x += dec.moveDirX * arch.speed * dt;
      en.z += dec.moveDirZ * arch.speed * dt;
      this._resolveArenaCollision(en, arch.isBoss ? 1.35 : 0.55);

      en.smoothYaw = dampAngle(en.smoothYaw ?? en.yaw, en.yaw, arch.isBoss ? 4.5 : 11, dt);
      en.recoil = Math.max(0, (en.recoil || 0) - dt * 6);
      if (arch.isBoss) {
        const mvLen = Math.hypot(dec.moveDirX, dec.moveDirZ);
        en.wheelSpin = (en.wheelSpin || 0) + mvLen * arch.speed * dt * 1.4;
      }

      if (arch.isBoss && Math.hypot(dec.moveDirX, dec.moveDirZ) > 0.1) {
        for (const rb of this.ragdolls.bodies) {
          if (!rb.active) continue;
          const rx = rb.pos[JOINT.PELVIS * 3];
          const rz = rb.pos[JOINT.PELVIS * 3 + 2];
          if (Math.hypot(rx - en.x, rz - en.z) < 2.4) {
            applyPointImpulse(rb, { x: rx, y: 0.4, z: rz }, { x: (rx - en.x) * 8, y: 3.5, z: (rz - en.z) * 8 }, 1.2);
          }
        }
      }

      if (dec.wantsFire) {
        en.recoil = 0.85;
        const dx = this.player.x - en.x;
        const dz = this.player.z - en.z;
        const inaccuracy = (1 - arch.accuracy) * 0.48;
        const shotYaw = Math.atan2(dx, dz) + (Math.random() - 0.5) * inaccuracy;
        const spd = arch.archetypeId === 'sniper' ? 17.5 : 11.5;
        this.enemyBullets.push({
          x: en.x + Math.sin(shotYaw) * 0.8,
          y: arch.isBoss ? 1.65 : 1.15,
          z: en.z + Math.cos(shotYaw) * 0.8,
          vx: Math.sin(shotYaw) * spd,
          vz: Math.cos(shotYaw) * spd,
          dmg: Math.round(arch.damage * this.enemyDmgMult),
          life: 2.2,
          color: arch.accent,
        });
      }

      if (dec.wantsFlash) {
        this.particles.spawnBurst(this.player.x, 1.4, this.player.z, '#e2e8f0', 12, { speed: 6, life: 0.3 });
      }
    }

    if (aliveCount === 0 && this.waveIndex < this.totalWaves - 1) {
      this._spawnWave(this.waveIndex + 1);
    }

    for (let i = this.enemyBullets.length - 1; i >= 0; i--) {
      const b = this.enemyBullets[i];
      b.life -= dt;
      b.x += b.vx * dt;
      b.z += b.vz * dt;
      if (b.life <= 0) {
        this.enemyBullets.splice(i, 1);
        continue;
      }

      let blocked = false;
      for (const c of this.covers) {
        if (c.hp <= 0) continue;
        if (Math.abs(b.x - c.x) <= c.halfW && Math.abs(b.z - c.z) <= c.halfD) {
          this._damageCover(c, b.dmg * 0.8, b.x, b.z);
          blocked = true;
          break;
        }
      }
      if (blocked) {
        this.enemyBullets.splice(i, 1);
        continue;
      }

      const distToPlayer = Math.hypot(b.x - this.player.x, b.z - this.player.z);
      if (!b.whizzed && distToPlayer < 2.1 && distToPlayer >= 0.62) {
        b.whizzed = true;
        playBulletWhizz();
      }

      if (distToPlayer < 0.62 && this.player.invuln <= 0) {
        const peekingNow = this.player.inCover && (this.player.adsFrac > 0.25 || input.isFiring() || this.fireCooldown > 0.02);
        const coverMult = this.player.inCover ? (peekingNow ? 0.34 : 0.14) : 1.0;
        const dmg = Math.max(1, Math.round(b.dmg * coverMult));
        this.player.hp = Math.max(0, this.player.hp - dmg);
        this.damageTaken += dmg;
        this.player.flashHit = 1.0;
        this.player.invuln = 0.28;
        this.particles.spawnBloodSplatter(this.player.x, 1.15, this.player.z, b.vx, 0.2, b.vz, 6);
        this.lastDamageAngle = Math.atan2(b.x - this.player.x, b.z - this.player.z) - this.player.yaw;
        if (!this.reducedMotion || this.hurtFlashCooldown <= 0) {
          this.hurtPulseTimer = 0.28;
          this.hurtFlashCooldown = 0.36;
        }
        this.camera.addTrauma(0.2);
        hapticHeavy();
        this.enemyBullets.splice(i, 1);

        if (this.player.hp <= 0) {
          this.failed = true;
          return { done: true, failed: true, reason: 'downed_in_shootout' };
        }
      }
    }

    this.ragdolls.step(dt, this.covers, 15.5);

    const peeking = this.player.inCover && (wantAds || this.player.adsFrac > 0.25 || input.isFiring() || this.fireCooldown > 0.02);
    const bob = this.player.moving ? Math.abs(Math.sin(this.player.walkPhase)) * 0.042 * (1 - 0.65 * this.player.adsFrac) : 0;
    const baseEyeY = this.player.inCover ? (peeking ? 1.46 : 1.02) : 1.66;
    this.player.eyeY = this.player.eyeY !== undefined
      ? this.player.eyeY + (baseEyeY - this.player.eyeY) * Math.min(1, dt * 15)
      : baseEyeY;
    const eyeY = this.player.eyeY + bob;
    const camFov = 70 - this.player.adsFrac * 24;
    const camYaw = this.player.yaw + (this.player.recoilYaw || 0) * 0.5;
    const camPitch = clamp((this.player.pitch || 0) + (this.player.recoilPitch || 0) * 0.65, -0.62, 0.62);
    if (this.camera.followFirstPerson) {
      this.camera.followFirstPerson(this.player.x, eyeY, this.player.z, camYaw, camPitch, dt, camFov, 30);
    } else {
      this.camera.follow(this.player.x, 1.0, this.player.z, 0, 10.2, 11.8, dt, 7.5);
    }
    return null;
  }

  getShadowCenter() {
    return { x: this.player.x * 0.3, z: this.player.z * 0.3 - 1.5, span: 20 };
  }

  renderShadowCasters(renderer) {
    for (const c of this.covers) {
      if (c.hp <= 0) continue;
      renderer.drawShadowMesh('box', {
        x: c.x, y: c.height * 0.5, z: c.z,
        sx: c.halfW * 2, sy: c.height, sz: c.halfD * 2,
      });
    }
    for (const b of this.barrels) {
      if (!b.exploded) renderer.drawShadowMesh('cyl', { x: b.x, y: 0.65, z: b.z, sx: 0.88, sy: 1.3, sz: 0.88 });
    }
    for (const en of this.enemies) {
      if (!en.alive) continue;
      const arch = ENEMY_ARCHETYPES[en.archetypeId] || ENEMY_ARCHETYPES.rusher;
      if (arch.isBoss) drawVehicleShadow(renderer, { x: en.x, z: en.z, yaw: en.smoothYaw ?? en.yaw, isApc: true });
      else drawCharacterShadow(renderer, { x: en.x, z: en.z, scale: arch.scale, crouching: en.action === 'take_cover' });
    }
    for (let i = 0; i < this.ragdolls.bodies.length; i++) {
      drawRagdollShadow(renderer, this.ragdolls.bodies[i]);
    }
    for (let i = 0; i < this.bystanders.length; i++) {
      drawCharacterShadow(renderer, { x: this.bystanders[i].x, z: this.bystanders[i].z, crouching: true });
    }
    const heliX = Math.sin(this.timeSec * 0.45) * 9.5;
    const heliZ = -9.0 + Math.cos(this.timeSec * 0.35) * 5.0;
    drawHelicopterShadow(renderer, { x: heliX, z: heliZ, scale: 0.92 });
  }

  render(renderer) {
    renderer.setLightingPreset?.('rooftop_dusk');
    renderer.setAtmosphere('#b8cde0', 0.011);

    // Overhead VCPD Chopper orbit + searchlight aim point
    const heliX = Math.sin(this.timeSec * 0.45) * 9.5;
    const heliZ = -9.0 + Math.cos(this.timeSec * 0.35) * 5.0;
    const spotX = this.player.x * 0.4 + Math.sin(this.timeSec * 1.1) * 4.5;
    const spotZ = this.player.z * 0.35 - 3.0 + Math.cos(this.timeSec * 0.85) * 3.5;

    // Daylight Point Lights: Police Sirens, Muzzle Flashes, Explosions
    const sirenFlash = Math.sin(this.timeSec * 15) > 0;
    renderer.addPointLight(-10.5, 2.8, -17.5, sirenFlash ? '#ef4444' : '#3b82f6', 1.1, 13.0);
    renderer.addPointLight(10.5, 2.8, -17.5, sirenFlash ? '#3b82f6' : '#ef4444', 1.1, 13.0);
    renderer.addPointLight(0, 4.8, 12.0, '#fff7ed', 0.55, 16.0);
    if (this.muzzleFlashTimer > 0) {
      renderer.addPointLight(this.muzzlePos.x, this.muzzlePos.y + 0.3, this.muzzlePos.z, '#ffedd5', 2.4, 8.5);
    }
    for (let i = 0; i < this.blastLights.length; i++) {
      const bl = this.blastLights[i];
      const f = bl.timer / bl.maxTimer;
      renderer.addPointLight(bl.x, bl.y, bl.z, '#ff8a4c', 4.5 * f, 15.0);
    }

    // Weathered Cobblestone Urban Courtyard Plaza
    renderer.drawMesh('floor', {
      x: 0, y: 0, z: 0,
      sx: 38, sy: 1, sz: 44,
      color: '#e5e0d8', tex: 'cobble', texTile: 6.5, roughness: 0.82, metallic: 0.03,
    });

    // Multi-story Brick & Plaster Townhouses framing the courtyard
    drawUrbanBuilding3D(renderer, { x: 0, z: -26, w: 12.6, h: 11.4, d: 7.5, ry: 0, style: 'brick', color: '#e4d8ce' });
    drawUrbanBuilding3D(renderer, { x: -13.8, z: -25.5, w: 13.2, h: 10.6, d: 7.5, ry: 0, style: 'plaster', color: '#e8eaee' });
    drawUrbanBuilding3D(renderer, { x: 13.8, z: -25.5, w: 13.2, h: 12.0, d: 7.5, ry: 0, style: 'plaster', color: '#e2ebe6' });
    for (const [bz, col, st] of [[-12, '#e2d7cc', 'brick'], [0, '#e5e7eb', 'plaster'], [11, '#dfd4c9', 'brick']]) {
      drawUrbanBuilding3D(renderer, { x: -21.5, z: bz, w: 10.5, h: 10.8, d: 6.5, ry: Math.PI * 0.5, style: st, color: col });
      drawUrbanBuilding3D(renderer, { x: 21.5, z: bz, w: 10.5, h: 10.8, d: 6.5, ry: -Math.PI * 0.5, style: st === 'brick' ? 'plaster' : 'brick', color: col });
    }

    // Courtyard Deciduous Street Trees
    drawStreetTree3D(renderer, -12.5, -10.5, 1.05);
    drawStreetTree3D(renderer, 12.5, -10.5, 1.05);
    drawStreetTree3D(renderer, -13.2, 4.5, 1.0);
    drawStreetTree3D(renderer, 13.2, 4.5, 1.0);

    // Realistic Travertine Bank Portico Steps behind player (z = +16.8) + Architectural Columns + Bollards
    renderer.drawMesh('box', {
      x: 0, y: 0.3, z: 17.6,
      sx: 28, sy: 0.6, sz: 3.2,
      color: '#d4cab8', roughness: 0.72, tex: 'marble',
    });
    renderer.drawMesh('box', {
      x: 0, y: 3.8, z: 18.4,
      sx: 26, sy: 7.0, sz: 1.4,
      color: '#cfd4dc', roughness: 0.78, metallic: 0.06, tex: 'concrete',
    });
    for (const cx of [-8.5, -3.5, 3.5, 8.5]) {
      renderer.drawMesh('cyl', {
        x: cx, y: 2.8, z: 16.9,
        sx: 0.85, sy: 5.2, sz: 0.85,
        color: '#dfd8ca', roughness: 0.42, metallic: 0.08, tex: 'marble',
      });
      // Steel sidewalk security bollards along bank curb
      renderer.drawMesh('cyl', {
        x: cx, y: 0.48, z: 15.1,
        sx: 0.2, sy: 0.96, sz: 0.2,
        color: '#334155', roughness: 0.35, metallic: 0.82,
      });
    }
    // Limestone architectural cornice + Bank Double Glass Entrance Doors + Bronze Marquee
    renderer.drawMesh('box', {
      x: 0, y: 5.65, z: 17.55,
      sx: 22.5, sy: 0.28, sz: 0.42,
      color: '#b8aa96', roughness: 0.68,
    });
    renderer.drawMesh('box', {
      x: 0, y: 2.15, z: 17.55,
      sx: 4.8, sy: 3.1, sz: 0.16,
      color: '#94a3b8', roughness: 0.08, metallic: 0.85, alpha: 0.38,
    });
    for (const dh of [-0.35, 0.35]) {
      renderer.drawMesh('cyl', {
        x: dh, y: 1.65, z: 17.44,
        sx: 0.05, sy: 0.72, sz: 0.05,
        color: '#b45309', roughness: 0.22, metallic: 0.88,
      });
    }
    renderer.drawMesh('box', {
      x: 0, y: 4.15, z: 17.35,
      sx: 6.4, sy: 0.56, sz: 0.32,
      color: '#2c313b', roughness: 0.35, metallic: 0.65,
    });

    // Stone Courtyard Edge Strip & Sidewalk Curbs
    for (let sx = -9; sx <= 9; sx += 2.2) {
      renderer.drawMesh('box', {
        x: sx, y: 0.015, z: -12.6,
        sx: 1.0, sy: 0.01, sz: 2.5,
        color: '#d6d3cd', roughness: 0.85,
      });
    }
    for (const dx of [-5, 5]) {
      renderer.drawMesh('box', {
        x: dx, y: 0.015, z: -16.8,
        sx: 4.0, sy: 0.01, sz: 0.16,
        color: '#cbd5e1', roughness: 0.8,
      });
    }

    // Perimeter Granite Curbs, Cast-Iron Streetlamps, & VCPD Steel Barricades + Road Flares
    for (let s = -1; s <= 1; s += 2) {
      renderer.drawMesh('box', {
        x: s * 14.8, y: 0.24, z: 0,
        sx: 1.8, sy: 0.48, sz: 38,
        color: '#b8bec7', roughness: 0.86, tex: 'concrete',
      });
      drawStreetLamp3D(renderer, s * 14.4, -7.0, -s, 5.4, '#e5e7eb');
      drawStreetLamp3D(renderer, s * 14.4, 7.0, -s, 5.4, '#e5e7eb');
      for (const bz of [-14.2, -10.0]) {
        renderer.drawMesh('box', {
          x: s * 12.2, y: 0.62, z: bz, ry: s * 0.28,
          sx: 2.4, sy: 0.88, sz: 0.2,
          color: '#cbd5e1', roughness: 0.55, metallic: 0.35,
        });
      }
      renderer.drawMesh('cyl', {
        x: s * 6.5, y: 0.08, z: -15.4, rz: Math.PI * 0.5,
        sx: 0.12, sy: 0.42, sz: 0.12,
        color: '#dc2626', emissive: '#ef4444', emissiveMult: 1.1 + Math.sin(this.timeSec * 22 + s) * 0.3,
      });
    }

    // Perimeter galvanized rooftop HVAC chillers, exhaust ducts & skylight curbs on Starfish tower contracts
    if (this.contract?.biome === 'starfish') {
      for (const s of [-1, 1]) {
        renderer.drawMesh('box', {
          x: s * 14.8, y: 0.95, z: -1.5,
          sx: 1.35, sy: 0.95, sz: 2.2,
          color: '#64748b', tex: 'metal', roughness: 0.46, metallic: 0.72,
        });
        renderer.drawMesh('cyl', {
          x: s * 14.8, y: 1.44, z: -1.5,
          sx: 0.92, sy: 0.08, sz: 0.92,
          ry: this.timeSec * 6.5 * s,
          color: '#1e293b', roughness: 0.35, metallic: 0.8,
        });
        renderer.drawMesh('box', {
          x: s * 14.8, y: 0.68, z: 2.2,
          sx: 0.52, sy: 0.42, sz: 5.4,
          color: '#94a3b8', tex: 'metal', roughness: 0.38, metallic: 0.78,
        });
      }
      renderer.drawMesh('box', {
        x: 0, y: 7.42, z: 17.6,
        sx: 7.2, sy: 0.24, sz: 1.6,
        color: '#475569', tex: 'metal', roughness: 0.4, metallic: 0.75,
      });
    }

    // Angled VCPD Police SUV Blockade framing the perimeter (doors swung open for tactical realism)
    drawVehicle3D(renderer, {
      x: -10.2, z: -17.8, yaw: 0.52,
      isPolice: true, isSuv: true, openDoors: true, sirenPhase: this.timeSec, glowColor: '#000000',
    });
    drawVehicle3D(renderer, {
      x: 10.2, z: -17.8, yaw: -0.52,
      isPolice: true, isSuv: true, openDoors: true, sirenPhase: this.timeSec + 0.25, glowColor: '#000000',
    });

    // Destructible Concrete Jersey Barriers (visually crack/chip lower & expose steel rebar) & Framed Armored Glass Panels
    for (const c of this.covers) {
      if (c.hp <= 0) continue;
      if (c.kind === 'glass') {
        const glassRatio = clamp(c.hp / c.maxHp, 0, 1);
        const cracked = glassRatio < 0.8;
        // Brushed steel frame stanchions & rails + reflective tinted/cracked glass sheet
        for (let side = -1; side <= 1; side += 2) {
          renderer.drawMesh('box', {
            x: c.x + side * c.halfW, y: c.height * 0.5, z: c.z,
            sx: 0.14, sy: c.height, sz: 0.24,
            color: '#1e293b', roughness: 0.3, metallic: 0.85, tex: 'metal',
          });
        }
        renderer.drawMesh('box', {
          x: c.x, y: c.height, z: c.z,
          sx: c.halfW * 2 + 0.14, sy: 0.1, sz: 0.22,
          color: '#1e293b', roughness: 0.3, metallic: 0.85,
        });
        renderer.drawMesh('box', {
          x: c.x, y: c.height * 0.5, z: c.z,
          sx: c.halfW * 2 - 0.08, sy: c.height - 0.1, sz: c.halfD * 2,
          color: cracked ? '#b9d8ee' : '#334155',
          tex: cracked ? 'crackedGlass' : 'glass',
          emissive: '#000000', emissiveMult: 0,
          roughness: cracked ? 0.34 : 0.08, metallic: 0.72, alpha: cracked ? 0.62 : 0.44,
        });
      } else {
        const hpRatio = clamp(c.hp / c.maxHp, 0.25, 1.0);
        const curH = c.height * (0.52 + 0.48 * hpRatio);
        // Sculpted 55-degree sloped concrete Jersey barrier
        renderer.drawMesh('jersey', {
          x: c.x, y: curH * 0.5, z: c.z,
          sx: c.halfW * 2, sy: curH, sz: c.halfD * 2,
          color: hpRatio < 0.5 ? '#78716c' : '#cbd5e1',
          tex: hpRatio < 0.72 ? 'concreteChipped' : 'concrete', roughness: 0.88, metallic: 0.05,
        });
        // Expose bent rusted steel rebar rods protruding from battered top concrete when < 65% HP
        if (hpRatio < 0.65) {
          for (let r = -1; r <= 1; r++) {
            renderer.drawMesh('cyl', {
              x: c.x + r * c.halfW * 0.48, y: curH + 0.11, z: c.z,
              rx: 0.16 * r, rz: 0.22 * (r || 1),
              sx: 0.036, sy: 0.26, sz: 0.036,
              color: '#78350f', roughness: 0.58, metallic: 0.72,
            });
          }
        }
      }
    }

    // Explosive Industrial Caution Barrels
    for (const b of this.barrels) {
      if (b.exploded) continue;
      renderer.drawMesh('cyl', {
        x: b.x, y: 0.65, z: b.z,
        sx: 0.88, sy: 1.3, sz: 0.88,
        color: '#f8fafc', tex: 'barrel', roughness: 0.42, metallic: 0.55,
      });
    }

    // Thrown Tactical Frag Grenades (realistic olive-drab casing)
    for (const g of this.thrownGrenades) {
      renderer.drawMesh('sphere', {
        x: g.x, y: g.y, z: g.z,
        sx: 0.22, sy: 0.26, sz: 0.22,
        color: '#3f4a3c', roughness: 0.55, metallic: 0.35,
      });
    }

    // Collectible Trauma Medkits
    for (const mk of this.medkits) {
      if (mk.active) drawMedkit3D(renderer, mk.x, mk.z, this.timeSec);
    }

    // Living Police Enemies & SWAT APC Boss
    for (const en of this.enemies) {
      if (!en.alive) continue;
      const arch = ENEMY_ARCHETYPES[en.archetypeId] || ENEMY_ARCHETYPES.rusher;
      if (arch.isBoss) {
        drawVehicle3D(renderer, {
          x: en.x, z: en.z, yaw: 0,
          turretYaw: en.smoothYaw ?? en.yaw,
          wheelSpin: en.wheelSpin || 0,
          isPolice: true, isApc: true, sirenPhase: this.timeSec, glowColor: '#ff2e55',
        });
        drawEnemyHpBar3D(renderer, en.x, 2.55, en.z, en.hp / en.maxHp, 2.2, '#ff2e55');
      } else {
        const wId = arch.id === 'rusher' ? 'shotgun' : arch.id === 'flanker' ? 'smg' : arch.id === 'sniper' ? 'sniper' : 'pistol';
        // Sniper projects a crimson laser telegraph when lining up shot (fireTimer < 0.75s)
        const sniperLaser = (arch.id === 'sniper' && en.fireTimer < 0.75 && en.action === 'suppress')
          ? Math.hypot(this.player.x - en.x, this.player.z - en.z)
          : 0;
        drawCharacter3D(renderer, {
          x: en.x, z: en.z, yaw: en.smoothYaw ?? en.yaw,
          role: arch.hasShield ? 'swat' : 'cop',
          bodyColor: arch.color,
          accentColor: arch.accent,
          skinColor: en.skinColor || '#d69e7e',
          hairColor: en.hairColor || '#1f1916',
          headgear: arch.hasShield ? 'helmet' : arch.id === 'sniper' ? 'hood' : 'cap',
          scale: arch.scale,
          walkPhase: this.timeSec * 8 + en.id,
          moving: en.action !== 'suppress',
          crouching: en.action === 'take_cover',
          flinch: en.flinchTimer > 0 ? en.flinchTimer * 5 : 0,
          recoil: en.recoil || 0,
          hasShield: arch.hasShield,
          hasHood: arch.id === 'sniper',
          flashHit: en.flinchTimer > 0 ? 0.8 : 0,
          weaponId: wId,
          sniperLaserDist: sniperLaser,
        });
        if (arch.hasShield || en.hp < en.maxHp) {
          drawEnemyHpBar3D(renderer, en.x, 2.15 * arch.scale, en.z, en.hp / en.maxHp, 1.05, arch.accent);
        }
      }
    }

    // Sheltering Plaza Bystanders cowering near portico columns
    for (let i = 0; i < this.bystanders.length; i++) {
      const b = this.bystanders[i];
      drawCharacter3D(renderer, {
        x: b.x, z: b.z, yaw: b.yaw,
        role: 'civilian',
        bodyColor: b.bodyColor,
        pantsColor: b.pantsColor,
        skinColor: b.skinColor,
        hairColor: b.hairColor,
        cowering: true,
        weaponId: 'none',
      });
    }

    // VCPD Tactical Police Chopper sweeping spotlight above plaza
    drawHelicopter3D(renderer, {
      x: heliX, y: 7.8, z: heliZ,
      yaw: Math.atan2(spotX - heliX, spotZ - heliZ),
      pitch: 0.14,
      roll: Math.cos(this.timeSec * 0.45) * 0.12,
      rotorPhase: this.timeSec * 24,
      searchlightX: spotX,
      searchlightZ: spotZ,
      sirenPhase: this.timeSec,
      scale: 0.92,
    });

    // 16-Joint Anatomical Capsule Verlet Ragdolls
    for (let i = 0; i < this.ragdolls.bodies.length; i++) {
      drawRagdoll3D(renderer, this.ragdolls.bodies[i]);
    }

    // Slim Supersonic Brass Enemy Tracers
    for (const b of this.enemyBullets) {
      renderer.drawMesh('box', {
        x: b.x, y: b.y, z: b.z,
        sx: 0.028, sy: 0.028, sz: 0.65,
        ry: Math.atan2(b.vx, b.vz),
        color: '#fde68a', emissive: '#f59e0b', emissiveMult: 0.95,
      });
    }

    // First-person weapon viewmodel anchored cleanly to camera eye
    const activeW = this.getActiveWeapon();
    if ((this.camera.cutsceneTimer || 0) <= 0.05) {
      const bob = this.player.moving ? Math.abs(Math.sin(this.player.walkPhase)) * 0.045 : 0;
      const ex = this.camera.x !== undefined ? this.camera.x : this.player.x;
      const ey = this.camera.y !== undefined ? this.camera.y : (this.player.inCover ? 1.02 : 1.66) + bob;
      const ez = this.camera.z !== undefined ? this.camera.z : this.player.z;
      const reloadFrac = this.reloadTimer > 0 ? clamp(1 - this.reloadTimer / Math.max(0.2, activeW.reloadSec), 0, 1) : 0;
      drawFirstPersonViewmodel3D(renderer, {
        eyeX: ex, eyeY: ey, eyeZ: ez,
        yaw: this.player.yaw + (this.player.recoilYaw || 0) * 0.5,
        pitch: clamp((this.player.pitch || 0) + (this.player.recoilPitch || 0) * 0.65, -0.62, 0.62),
        weaponId: activeW.id,
        accentColor: '#2ee59d',
        skinColor: '#e2b293',
        walkPhase: this.player.walkPhase,
        moveAmt: this.player.moving ? 1 : 0,
        recoil: this.player.recoilKick,
        adsFrac: this.player.adsFrac || 0,
        reloadFrac,
        timeSec: this.timeSec,
        flashHit: this.player.flashHit,
      });
    }

    // Additive Muzzle Flash, Road Flares & Hazard Glows (zero arcade medkit halo)
    renderer.beginGlowPass();
    if (this.muzzleFlashTimer > 0) {
      renderer.drawGlowSprite(this.muzzlePos.x, this.muzzlePos.y, this.muzzlePos.z, 1.15, '#ffedd5', 0.8);
    }
    renderer.drawGlowSprite(-6.5, 0.22, -15.4, 1.05, '#ef4444', 0.4);
    renderer.drawGlowSprite(6.5, 0.22, -15.4, 1.05, '#ef4444', 0.4);
    renderer.endGlowPass();
  }

  getHudState() {
    const w = this.getActiveWeapon();
    const ammo = this.ammoByWeapon[w.id] ?? w.magSize;
    const hpPct = Math.round((this.player.hp / Math.max(1, this.player.maxHp)) * 100);
    return {
      stageLabel: `${t(this.lang, 'heists.stages.SHOOTOUT')} · ${this.waveIndex + 1}/${this.totalWaves}`,
      objectiveText: this.waveBannerTimer > 0
        ? t(this.lang, 'heists.hud.waveIncoming', { cur: this.waveIndex + 1, total: this.totalWaves })
        : `${t(this.lang, 'heists.hud.score')}: ${this.styleScore} · x${Math.max(1, this.combo)}`,
      topMetricLabel: t(this.lang, 'heists.hud.armorHp'),
      topMetricPct: hpPct,
      ammoText: this.reloadTimer > 0 ? t(this.lang, 'heists.hud.reloading') : `${ammo}/${w.magSize}`,
      weaponId: w.id,
      primaryLabel: this.player.inCover ? t(this.lang, 'heists.hud.leaveCoverBtn') : t(this.lang, 'heists.hud.coverBtn'),
      primaryAction: 'cover',
      specialLabel: `${t(this.lang, 'heists.hud.fragBtn')} (${this.grenadesLeft})`,
      specialDisabled: this.grenadesLeft <= 0,
      showFireBtn: true,
      showAdsBtn: true,
      adsActive: Boolean(this.player.ads),
      showAimStick: false,
      showLookStick: false,
      enableTapAim: false,
      showCrosshair: true,
      crosshairLocked: Boolean(this.lockedEnemy),
      hitMarker: this.hitMarkerTimer > 0,
      crosshairSpread: this.player.recoilKick * (1 - 0.5 * (this.player.adsFrac || 0)),
      showWeaponBar: true,
      hurtPulse: this.hurtPulseTimer > 0,
      hurtAngleRad: this.lastDamageAngle,
      alertDanger: hpPct < 35,
    };
  }
}
