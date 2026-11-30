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
import { clamp, dampAngle } from '../webgl/math.js';
import {
  drawCharacter3D,
  drawCharacterShadow,
  drawEnemyHpBar3D,
  drawHelicopter3D,
  drawHelicopterShadow,
  drawMedkit3D,
  drawNeonSkylineRing,
  drawRagdoll3D,
  drawRagdollShadow,
  drawStreetLamp3D,
  drawTargetReticle3D,
  drawVehicle3D,
  drawVehicleShadow,
} from '../webgl/sceneHelpers.js';
import {
  playDopplerSiren,
  playExplosion,
  playGlassShatter,
  playRicochet,
  playWeaponShot,
} from '../audio.js';
import { hapticHeavy, hapticLight, hapticSuccess } from '../../haptics.js';
import { t } from '../../data/i18n.js';

export class ShootoutStage {
  constructor({ contract, run, lang, camera, particles, music, aimAssist = true, reducedMotion = false }) {
    this.contract = contract;
    this.run = run;
    this.lang = lang;
    this.camera = camera;
    this.particles = particles;
    this.music = music;
    this.aimAssist = Boolean(aimAssist);
    this.reducedMotion = Boolean(reducedMotion);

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
    };

    this.weaponIndex = Math.max(0, HEIST_WEAPONS.findIndex((w) => w.id === run.weaponId));
    if (this.weaponIndex < 0) this.weaponIndex = 0;
    this.ammoByWeapon = {};
    for (const w of HEIST_WEAPONS) this.ammoByWeapon[w.id] = w.magSize;
    this.fireCooldown = 0;
    this.reloadTimer = 0;
    this.muzzleFlashTimer = 0;
    this.muzzlePos = { x: 0, y: 1.2, z: 13 };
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
      { id: 1, x: -10.5, z: 15.8, yaw: 0.3, skinColor: '#e2b293', hairColor: '#271c15', bodyColor: '#e11d48', pantsColor: '#1e293b' },
      { id: 2, x: -5.8, z: 16.0, yaw: -0.2, skinColor: '#c68b67', hairColor: '#171717', bodyColor: '#0284c7', pantsColor: '#334155' },
      { id: 3, x: 5.8, z: 16.0, yaw: 0.25, skinColor: '#8d5524', hairColor: '#111827', bodyColor: '#f59e0b', pantsColor: '#1f2937' },
      { id: 4, x: 10.5, z: 15.8, yaw: -0.35, skinColor: '#f1c27d', hairColor: '#78350f', bodyColor: '#10b981', pantsColor: '#1e293b' },
    ];

    this._spawnWave(0);
    this.music?.setIntensity(2);
    playDopplerSiren();
    this.camera.startSweep(
      { x: 0, y: 13.5, z: 25, tx: 0, ty: 1.4, tz: -2 },
      { x: 0, y: 10.6, z: 22.0, tx: 0, ty: 1.0, tz: 6 },
      1.3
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
    let bestEnemy = null;
    let bestScore = -999;
    let bestYaw = aimYaw;
    for (const en of this.enemies) {
      if (!en.alive) continue;
      const dx = en.x - this.player.x;
      const dz = en.z - this.player.z;
      const d = Math.hypot(dx, dz);
      if (d > maxRange || d < 0.2) continue;
      const dot = (dx / d) * fx + (dz / d) * fz;
      // Lock onto targets inside generous front cone OR immediate close threats (< 8.5m)
      if (dot > minDot || d < 8.5) {
        const score = dot * 2.4 - d * 0.035 + (d < 8.5 ? 0.5 : 0);
        if (score > bestScore) {
          bestScore = score;
          bestEnemy = en;
          bestYaw = Math.atan2(dx, dz);
        }
      }
    }
    return bestEnemy ? { enemy: bestEnemy, yaw: bestYaw } : null;
  }

  onTapAim(nx, ny) {
    if (this.completed || this.failed) return;
    let targetYaw = Math.atan2(nx, ny * 0.85 - 0.15);
    if (this.aimAssist) {
      const w = this.getActiveWeapon();
      const lock = this._findAimAssistTarget(targetYaw, w.range + 6, -0.15);
      if (lock) targetYaw = lock.yaw;
    }
    this.player.yaw = targetYaw;
    this.player.targetYaw = targetYaw;
    this._tryFire(true);
  }

  onAction(action) {
    if (this.completed || this.failed) return;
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
    this.particles.spawnBurst(ox, oy + 0.5, oz, '#ff8a4c', 26, { speed: 13, size: 0.24, life: 0.65 });
    this.particles.spawnBurst(ox, oy + 0.8, oz, '#ff4d8d', 16, { speed: 9, size: 0.18, life: 0.55 });
    this.particles.spawnSmoke(ox, oy + 0.6, oz, '#64748b', 6, { speed: 3.2, size: 0.62, life: 1.1 });
    this.particles.spawnScorchDecal(ox, oz, radius * 0.58, 10.0);
    this.blastLights.push({ x: ox, y: oy + 1.4, z: oz, timer: 0.45, maxTimer: 0.45 });

    this.ragdolls.applyBlast({ x: ox, y: oy, z: oz }, 20, radius * 1.25);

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
        this._damageEnemy(en, dmg, { x: en.x, y: 1.0, z: en.z }, dirX * 18 * falloff, 9 * falloff, dirZ * 18 * falloff, false);
      }
    }
  }

  _damageCover(cover, dmg, hitX, hitZ) {
    if (cover.hp <= 0) return;
    cover.hp -= dmg;
    if (cover.kind === 'glass') {
      this.particles.spawnBurst(hitX, 1.0, hitZ, '#7dd3fc', 8, { speed: 6, size: 0.12, glow: false, life: 0.5 });
      if (cover.hp <= 0) {
        playGlassShatter();
        this.particles.spawnBurst(cover.x, 1.0, cover.z, '#bae6fd', 22, { speed: 9, size: 0.18, glow: false, life: 0.75 });
      }
    } else {
      this.particles.spawnBurst(hitX, 0.8, hitZ, '#fbbf24', 5, { speed: 5, size: 0.1, glow: true, life: 0.25 });
      this.particles.spawnSmoke(hitX, 0.7, hitZ, '#94a3b8', 2, { speed: 1.6, size: 0.28, life: 0.55 });
      if (cover.hp <= 0) {
        this.particles.spawnBurst(cover.x, 0.7, cover.z, '#64748b', 20, { speed: 8, size: 0.22, glow: false, life: 0.65 });
        this.particles.spawnSmoke(cover.x, 0.6, cover.z, '#475569', 5, { speed: 2.4, size: 0.5, life: 0.9 });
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
        impulse: { x: impX, y: impY + (isHeadshot ? 3.5 : 1.5), z: impZ },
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
    this.muzzleFlashTimer = 0.07;
    this.player.recoilKick = clamp(this.player.recoilKick + w.recoil * 1.6, 0, 1.0);

    let aimYaw = this.player.yaw;
    if (this.aimAssist || applyGenerousAssist) {
      const lock = this._findAimAssistTarget(aimYaw, w.range + 6, applyGenerousAssist ? -0.1 : 0.05);
      if (lock) {
        aimYaw = lock.yaw;
        this.player.yaw = aimYaw;
        this.player.targetYaw = aimYaw;
        this.lockedEnemy = lock.enemy;
      }
    }

    playWeaponShot(w.id);
    hapticLight();
    this.camera.addTrauma(w.recoil * 0.18);

    const mx = this.player.x + Math.sin(aimYaw) * 0.72;
    const my = this.player.inCover ? 0.94 : 1.24;
    const mz = this.player.z + Math.cos(aimYaw) * 0.72;
    this.muzzlePos.x = mx;
    this.muzzlePos.y = my;
    this.muzzlePos.z = mz;

    // Eject spinning brass shell casing!
    this.particles.spawnShellCasing(mx - Math.sin(aimYaw) * 0.25, my, mz - Math.cos(aimYaw) * 0.25, aimYaw);

    for (let p = 0; p < w.pellets; p++) {
      const spread = (Math.random() - 0.5) * w.spreadRad * 2;
      const pyaw = aimYaw + spread;
      const dx = Math.sin(pyaw);
      const dz = Math.cos(pyaw);

      let bestDist = w.range;
      let hitKind = null;
      let hitObj = null;

      for (const b of this.barrels) {
        if (b.exploded) continue;
        const vx = b.x - mx;
        const vz = b.z - mz;
        const proj = vx * dx + vz * dz;
        if (proj > 0 && proj < bestDist) {
          const perp = Math.abs(vx * dz - vz * dx);
          if (perp < 0.65) {
            bestDist = proj;
            hitKind = 'barrel';
            hitObj = b;
          }
        }
      }

      for (const c of this.covers) {
        if (c.hp <= 0) continue;
        if (this.player.inCover && c.id === this.player.coverId) continue;
        const vx = c.x - mx;
        const vz = c.z - mz;
        const proj = vx * dx + vz * dz;
        if (proj > 0 && proj < bestDist) {
          const hx = mx + dx * proj;
          const hz = mz + dz * proj;
          if (Math.abs(hx - c.x) <= c.halfW + 0.15 && Math.abs(hz - c.z) <= c.halfD + 0.15) {
            bestDist = proj;
            hitKind = 'cover';
            hitObj = c;
          }
        }
      }

      for (const en of this.enemies) {
        if (!en.alive) continue;
        const arch = ENEMY_ARCHETYPES[en.archetypeId] || ENEMY_ARCHETYPES.rusher;
        const hitR = arch.isBoss ? 1.45 : 0.72 * arch.scale;
        const vx = en.x - mx;
        const vz = en.z - mz;
        const proj = vx * dx + vz * dz;
        if (proj > 0 && proj < bestDist) {
          const perp = Math.abs(vx * dz - vz * dx);
          if (perp < hitR) {
            bestDist = proj;
            hitKind = 'enemy';
            hitObj = en;
          }
        }
      }

      if (!hitKind) {
        for (const rb of this.ragdolls.bodies) {
          if (!rb.active) continue;
          const rx = rb.pos[JOINT.CHEST * 3];
          const ry = rb.pos[JOINT.CHEST * 3 + 1];
          const rz = rb.pos[JOINT.CHEST * 3 + 2];
          const vx = rx - mx;
          const vz = rz - mz;
          const proj = vx * dx + vz * dz;
          if (proj > 0 && proj < bestDist) {
            const perp = Math.abs(vx * dz - vz * dx);
            if (perp < 0.75) {
              bestDist = proj;
              hitKind = 'ragdoll';
              hitObj = { body: rb, hx: rx, hy: ry, hz: rz };
            }
          }
        }
      }

      const endX = mx + dx * bestDist;
      const endZ = mz + dz * bestDist;
      this.particles.spawnTracer(mx, my, mz, endX, my, endZ, w.tracerColor);

      if (hitKind === 'barrel' && hitObj) {
        hitObj.hp -= w.damage;
        if (hitObj.hp <= 0 && !hitObj.exploded) {
          hitObj.exploded = true;
          this._detonateExplosion(hitObj.x, 0.5, hitObj.z, 6.2, 140);
        } else {
          this.particles.spawnBurst(endX, 0.8, endZ, '#ff8a4c', 6, { speed: 6, life: 0.25 });
        }
      } else if (hitKind === 'cover' && hitObj) {
        this._damageCover(hitObj, w.damage, endX, endZ);
        if (hitObj.kind === 'concrete') playRicochet();
      } else if (hitKind === 'enemy' && hitObj) {
        const isHeadshot = Math.abs(spread) < 0.025 && p === 0 && Math.random() < 0.34;
        const dmg = Math.round(w.damage * this.playerDmgMult * (isHeadshot ? 1.55 : 1.0));
        const hitY = isHeadshot ? 1.66 : 1.12;
        this._damageEnemy(
          hitObj,
          dmg,
          { x: endX, y: hitY, z: endZ },
          dx * w.impulse,
          isHeadshot ? 3.2 : 1.2,
          dz * w.impulse,
          isHeadshot
        );
      } else if (hitKind === 'ragdoll' && hitObj) {
        applyPointImpulse(
          hitObj.body,
          { x: hitObj.hx, y: hitObj.hy, z: hitObj.hz },
          { x: dx * w.impulse * 1.15, y: 4.0, z: dz * w.impulse * 1.15 },
          0.95
        );
        this.particles.spawnBloodSplatter(hitObj.hx, hitObj.hy, hitObj.hz, dx, 0.2, dz, 7);
      }
    }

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
      this.camera.follow(this.player.x, 1.0, this.player.z, 0, 9.5, 11.8, dt, 6);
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

    const mv = input.getMoveVector();
    const mvMag = Math.hypot(mv.x, mv.z);
    if (mvMag > 0.12) {
      if (this.player.inCover && mvMag > 0.45) {
        this.player.inCover = false;
        this.player.coverId = null;
      }
      this.player.x += mv.x * this.player.speed * dt;
      this.player.z += mv.z * this.player.speed * dt;
      if (!input.aimActive) {
        this.player.targetYaw = Math.atan2(mv.x, mv.z);
      }
      this.player.walkPhase += dt * 11;
      this.player.moving = true;
    } else {
      this.player.moving = false;
    }
    this._resolveArenaCollision(this.player, 0.52);

    if (input.aimActive) {
      this.player.targetYaw = Math.atan2(input.aimX, input.aimZ);
    }
    this.player.yaw = dampAngle(this.player.yaw, this.player.targetYaw, 18, dt);

    // Update live aim-assist target highlight
    if (this.aimAssist) {
      const w = this.getActiveWeapon();
      const lock = this._findAimAssistTarget(this.player.yaw, w.range + 6, 0.05);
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

      if (Math.hypot(b.x - this.player.x, b.z - this.player.z) < 0.62 && this.player.invuln <= 0) {
        const coverMult = this.player.inCover ? 0.14 : 1.0;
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

    this.camera.follow(this.player.x, 1.0, this.player.z, 0, 10.2, 11.8, dt, 7.5);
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
    drawCharacterShadow(renderer, { x: this.player.x, z: this.player.z, crouching: this.player.inCover });
  }

  render(renderer) {
    const pal = this.contract.palette;
    renderer.setAtmosphere(pal.fog, 0.014);

    // Overhead VCPD Chopper orbit + searchlight aim point
    const heliX = Math.sin(this.timeSec * 0.45) * 9.5;
    const heliZ = -9.0 + Math.cos(this.timeSec * 0.35) * 5.0;
    const spotX = this.player.x * 0.4 + Math.sin(this.timeSec * 1.1) * 4.5;
    const spotZ = this.player.z * 0.35 - 3.0 + Math.cos(this.timeSec * 0.85) * 3.5;

    // Dynamic Point Lights: Chopper Searchlight, Streetlamps, Sirens, Muzzle Flashes, Explosions
    const sirenFlash = Math.sin(this.timeSec * 15) > 0;
    renderer.addPointLight(spotX, 4.2, spotZ, '#e0f2fe', 2.1, 14.0);
    renderer.addPointLight(-10.5, 3.0, -17.5, sirenFlash ? '#ff2e55' : '#38bdf8', 2.4, 15.0);
    renderer.addPointLight(10.5, 3.0, -17.5, sirenFlash ? '#38bdf8' : '#ff2e55', 2.4, 15.0);
    renderer.addPointLight(0, 4.8, 12.0, '#fde68a', 0.95, 16.0);
    if (this.muzzleFlashTimer > 0) {
      renderer.addPointLight(this.muzzlePos.x, this.muzzlePos.y + 0.3, this.muzzlePos.z, '#ffedd5', 2.8, 9.0);
    }
    for (let i = 0; i < this.blastLights.length; i++) {
      const bl = this.blastLights[i];
      const f = bl.timer / bl.maxTimer;
      renderer.addPointLight(bl.x, bl.y, bl.z, '#ff8a4c', 4.5 * f, 15.0);
    }

    // Wet Bank Plaza Asphalt Courtyard & Concrete Curbs
    renderer.drawMesh('floor', {
      x: 0, y: 0, z: 0,
      sx: 34, sy: 1, sz: 38,
      color: '#cfd6e6', tex: 'asphalt', texTile: 1.4, roughness: 0.3, metallic: 0.14,
    });
    drawNeonSkylineRing(renderer, pal, 35);

    // Bank Portico Entrance Steps behind player (z = +16.8) + Marble Columns
    renderer.drawMesh('box', {
      x: 0, y: 0.3, z: 17.6,
      sx: 28, sy: 0.6, sz: 3.2,
      color: '#252c3f', roughness: 0.72, tex: 'concrete',
    });
    renderer.drawMesh('box', {
      x: 0, y: 3.8, z: 18.4,
      sx: 26, sy: 7.0, sz: 1.4,
      color: '#181e2e', roughness: 0.45, metallic: 0.4, tex: 'metal',
    });
    for (const cx of [-8.5, -3.5, 3.5, 8.5]) {
      renderer.drawMesh('cyl', {
        x: cx, y: 2.8, z: 16.9,
        sx: 0.85, sy: 5.2, sz: 0.85,
        color: '#333d54', roughness: 0.35, metallic: 0.35, tex: 'metal',
      });
    }
    // Illuminated Architectural Portico Neon Frieze Bar
    renderer.drawMesh('box', {
      x: 0, y: 5.65, z: 17.55,
      sx: 22.5, sy: 0.22, sz: 0.3,
      color: pal.secondary, emissive: pal.secondary, emissiveMult: 1.0,
    });

    // Perimeter Plaza Curbs & Streetlamps
    for (let s = -1; s <= 1; s += 2) {
      renderer.drawMesh('box', {
        x: s * 14.8, y: 0.28, z: 0,
        sx: 1.6, sy: 0.56, sz: 35,
        color: '#333a4d', roughness: 0.82, tex: 'concrete',
      });
      drawStreetLamp3D(renderer, s * 14.4, -7.0, -s, 5.4, '#fde68a');
      drawStreetLamp3D(renderer, s * 14.4, 7.0, -s, 5.4, '#fde68a');
    }

    // Distant VCPD Police Blockade Cruisers framing the front perimeter
    drawVehicle3D(renderer, {
      x: -10.5, z: -18.2, yaw: 0.48,
      isPolice: true, sirenPhase: this.timeSec, glowColor: '#38bdf8',
    });
    drawVehicle3D(renderer, {
      x: 10.5, z: -18.2, yaw: -0.48,
      isPolice: true, sirenPhase: this.timeSec + 0.25, glowColor: '#ff2e55',
    });

    // Destructible Concrete Jersey Barriers (visually crack/chip lower) & Framed Armored Glass Panels
    for (const c of this.covers) {
      if (c.hp <= 0) continue;
      if (c.kind === 'glass') {
        // Brushed steel frame stanchions & rails + reflective tinted glass sheet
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
          color: '#7dd3fc', emissive: '#00e5c3', emissiveMult: 0.22,
          roughness: 0.06, metallic: 0.85, alpha: 0.4,
        });
      } else {
        const hpRatio = clamp(c.hp / c.maxHp, 0.25, 1.0);
        const curH = c.height * (0.52 + 0.48 * hpRatio);
        // Sculpted 55-degree sloped concrete Jersey barrier
        renderer.drawMesh('jersey', {
          x: c.x, y: curH * 0.5, z: c.z,
          sx: c.halfW * 2, sy: curH, sz: c.halfD * 2,
          color: hpRatio < 0.5 ? '#78716c' : '#cbd5e1',
          tex: 'concrete', roughness: 0.88, metallic: 0.05,
        });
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

    // Thrown Tactical Frag Grenades
    for (const g of this.thrownGrenades) {
      renderer.drawMesh('sphere', {
        x: g.x, y: g.y, z: g.z,
        sx: 0.3, sy: 0.3, sz: 0.3,
        color: '#1e293b', emissive: '#00e5c3', emissiveMult: 1.1, roughness: 0.25, metallic: 0.85,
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
      if (this.lockedEnemy && this.lockedEnemy.id === en.id) {
        drawTargetReticle3D(renderer, en.x, en.z, arch.isBoss ? 2.15 : 0.92, this.timeSec, '#00e5c3');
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

    // Enemy Tracer Bullets
    for (const b of this.enemyBullets) {
      renderer.drawMesh('box', {
        x: b.x, y: b.y, z: b.z,
        sx: 0.08, sy: 0.08, sz: 0.85,
        ry: Math.atan2(b.vx, b.vz),
        color: b.color, emissive: b.color, emissiveMult: 1.4,
      });
    }

    // Player Character holding currently selected weapon!
    drawCharacter3D(renderer, {
      x: this.player.x, z: this.player.z, yaw: this.player.yaw,
      role: 'player',
      bodyColor: '#1e293b', accentColor: '#00e5c3',
      skinColor: '#e2b293', hairColor: '#1c1917',
      hasGlasses: true,
      walkPhase: this.player.walkPhase,
      moving: this.player.moving,
      crouching: this.player.inCover,
      recoil: this.player.recoilKick,
      flashHit: this.player.flashHit,
      weaponId: this.getActiveWeapon().id,
    });

    // Subtle cyan tactical aiming line onto locked target when Aim Assist is on
    if (this.lockedEnemy && this.lockedEnemy.alive) {
      const ldx = this.lockedEnemy.x - this.player.x;
      const ldz = this.lockedEnemy.z - this.player.z;
      const lDist = Math.hypot(ldx, ldz);
      if (lDist > 1.2) {
        const lYaw = Math.atan2(ldx, ldz);
        renderer.drawMesh('box', {
          x: this.player.x + Math.sin(lYaw) * (lDist * 0.5),
          y: 0.12,
          z: this.player.z + Math.cos(lYaw) * (lDist * 0.5),
          ry: lYaw,
          sx: 0.035, sy: 0.02, sz: lDist - 0.8,
          color: '#00e5c3', emissive: '#00e5c3', emissiveMult: 1.1, alpha: 0.28,
        });
      }
    }

    // Additive Muzzle Flash, Medkit & Hazard Glows
    renderer.beginGlowPass();
    if (this.muzzleFlashTimer > 0) {
      renderer.drawGlowSprite(this.muzzlePos.x, this.muzzlePos.y, this.muzzlePos.z, 1.5, '#ffedd5', 0.95);
    }
    for (const b of this.barrels) {
      if (!b.exploded) renderer.drawGlowSprite(b.x, 1.0, b.z, 1.0, '#ff8a4c', 0.35);
    }
    for (const mk of this.medkits) {
      if (mk.active) renderer.drawGlowSprite(mk.x, 0.55, mk.z, 1.35, '#2ee59d', 0.55);
    }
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
      showAimStick: true,
      showWeaponBar: true,
      hurtPulse: this.hurtPulseTimer > 0,
      hurtAngleRad: this.lastDamageAngle,
      alertDanger: hpPct < 35,
    };
  }
}
