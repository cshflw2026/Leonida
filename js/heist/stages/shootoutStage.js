// Stage 4 (MANDATORY): 3D Police Shootout with 4+ enemy archetypes, 4 weapons,
// destructible cover/glass/barrels, generous toggleable aim assist, and 16-joint Verlet Ragdoll Physics.

import {
  DIFFICULTIES,
  HEIST_SPECIALIST_MAP,
  HEIST_WEAPONS,
  HEIST_WEAPON_MAP,
} from '../contracts.js';
import { ENEMY_ARCHETYPES, createEnemyAgent, decideEnemyAction } from '../ai.js';
import {
  JOINT,
  RAGDOLL_POOL_SIZE,
  RagdollPool,
  applyPointImpulse,
} from '../ragdoll.js';
import { clamp } from '../webgl/math.js';
import {
  drawCharacter3D,
  drawNeonSkylineRing,
  drawRagdoll3D,
  drawVehicle3D,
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
    this.playerDmgMult = dmgMult;

    this.player = {
      x: 0,
      z: 13.5,
      yaw: Math.PI,
      speed: 6.8,
      hp: Math.round((120 + bonusArmor) * diff.armorMult),
      maxHp: Math.round((120 + bonusArmor) * diff.armorMult),
      walkPhase: 0,
      moving: false,
      inCover: false,
      coverId: null,
      flashHit: 0,
      invuln: 0,
    };

    // Weapons state
    this.weaponIndex = Math.max(0, HEIST_WEAPONS.findIndex((w) => w.id === run.weaponId));
    if (this.weaponIndex < 0) this.weaponIndex = 0;
    this.ammoByWeapon = {};
    for (const w of HEIST_WEAPONS) this.ammoByWeapon[w.id] = w.magSize;
    this.fireCooldown = 0;
    this.reloadTimer = 0;
    this.muzzleFlashTimer = 0;
    this.muzzlePos = { x: 0, y: 1.2, z: 13 };
    this.grenadesLeft = 2 + extraGrenades;
    this.thrownGrenades = []; // { x, y, z, vx, vy, vz, fuse }

    // Destructible cover barriers & shattering neon glass panes
    this.covers = [
      { id: 1, x: -4.2, z: 7.5, halfW: 1.55, halfD: 0.55, height: 1.25, hp: 160, maxHp: 160, kind: 'concrete' },
      { id: 2, x: 4.2, z: 7.5, halfW: 1.55, halfD: 0.55, height: 1.25, hp: 160, maxHp: 160, kind: 'concrete' },
      { id: 3, x: 0, z: 2.2, halfW: 1.9, halfD: 0.6, height: 1.2, hp: 180, maxHp: 180, kind: 'concrete' },
      { id: 4, x: -6.8, z: -3.2, halfW: 1.4, halfD: 0.55, height: 1.25, hp: 140, maxHp: 140, kind: 'concrete' },
      { id: 5, x: 6.8, z: -3.2, halfW: 1.4, halfD: 0.55, height: 1.25, hp: 140, maxHp: 140, kind: 'concrete' },
      { id: 6, x: -2.2, z: 4.6, halfW: 1.35, halfD: 0.14, height: 1.75, hp: 35, maxHp: 35, kind: 'glass' },
      { id: 7, x: 2.2, z: 4.6, halfW: 1.35, halfD: 0.14, height: 1.75, hp: 35, maxHp: 35, kind: 'glass' },
    ];

    // Explosive neon hazard barrels
    this.barrels = [
      { id: 1, x: -5.4, z: -0.5, hp: 40, exploded: false },
      { id: 2, x: 5.4, z: -0.5, hp: 40, exploded: false },
      { id: 3, x: 0, z: -7.5, hp: 45, exploded: false },
    ];

    // Waves setup
    const approachWaveDelta = run.approach === 'stealth' ? -1 : run.approach === 'loud' ? 1 : 0;
    this.totalWaves = clamp(contract.shootoutWaves + approachWaveDelta, 2, 5);
    this.waveIndex = 0;
    this.enemies = [];
    this.enemyBullets = []; // { x, y, z, vx, vz, dmg, life, color }
    this.nextEnemyId = 1;

    // Ragdoll Pool (12 pooled 16-joint Verlet ragdolls)
    this.ragdolls = new RagdollPool(RAGDOLL_POOL_SIZE);

    // Metrics & Juice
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

    this._spawnWave(0);
    this.music?.setIntensity(2);
    playDopplerSiren();
    this.camera.startSweep(
      { x: 0, y: 14, z: 26, tx: 0, ty: 1.2, tz: 0 },
      { x: 0, y: 11.2, z: 22.5, tx: 0, ty: 1.0, tz: 6 },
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
      ? ['rusher', 'rusher', 'flanker', 'sniper']
      : idx === 1
        ? ['rusher', 'flanker', 'shield', 'sniper', 'flanker']
        : ['rusher', 'flanker', 'shield', 'sniper', 'rusher', 'flanker'];

    for (let i = 0; i < pool.length; i++) {
      const laneX = ((i % 5) - 2) * 4.4;
      const spawnZ = -13.5 - Math.floor(i / 5) * 3.0;
      this.enemies.push(
        createEnemyAgent({
          id: this.nextEnemyId++,
          archetypeId: pool[i],
          x: laneX,
          z: spawnZ,
          hpMult: this.enemyHpMult,
        })
      );
    }

    if (isFinalWave && (this.contract.hasApcBoss || this.run.difficulty === 'elite')) {
      this.enemies.push(
        createEnemyAgent({
          id: this.nextEnemyId++,
          archetypeId: 'apc_boss',
          x: 0,
          z: -15.5,
          hpMult: this.enemyHpMult,
        })
      );
    }
  }

  _resolveArenaCollision(ent, r = 0.5) {
    ent.x = clamp(ent.x, -14.0, 14.0);
    ent.z = clamp(ent.z, -16.0, 16.0);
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

  onTapAim(nx, ny) {
    if (this.completed || this.failed) return;
    // Project screen tap into arena direction relative to camera view & trigger shot burst
    const targetYaw = Math.atan2(nx, ny * 0.85 - 0.15);
    this.player.yaw = targetYaw;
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
        // Snap to nearest intact concrete cover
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
    this.particles.spawnBurst(ox, oy + 0.5, oz, '#ff8a4c', 26, { speed: 13, size: 0.25, life: 0.65 });
    this.particles.spawnBurst(ox, oy + 0.8, oz, '#ff4d8d', 16, { speed: 9, size: 0.2, life: 0.55 });

    // Blast all active ragdolls with falloff
    this.ragdolls.applyBlast({ x: ox, y: oy, z: oz }, 20, radius * 1.25);

    // Damage covers & chain barrels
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

    // Damage enemies & spawn blasted ragdolls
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
      this.particles.spawnBurst(hitX, 1.0, hitZ, '#00e5c3', 10, { speed: 7, size: 0.14, glow: false, life: 0.5 });
      if (cover.hp <= 0) {
        playGlassShatter();
        this.particles.spawnBurst(cover.x, 1.0, cover.z, '#38bdf8', 22, { speed: 9, size: 0.18, glow: false, life: 0.7 });
      }
    } else {
      this.particles.spawnBurst(hitX, 0.8, hitZ, '#fbbf24', 6, { speed: 5, size: 0.12, glow: false, life: 0.35 });
      if (cover.hp <= 0) {
        this.particles.spawnBurst(cover.x, 0.7, cover.z, '#94a3b8', 18, { speed: 8, size: 0.22, glow: false, life: 0.6 });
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

      // Collapse into 16-joint Verlet Ragdoll with shot-location impulse
      this.ragdolls.spawn({
        x: en.x,
        y: 0,
        z: en.z,
        yaw: en.yaw,
        scale: arch.isBoss ? 1.35 : arch.scale,
        color: arch.color,
        accent: arch.accent,
        hitPoint,
        impulse: { x: impX, y: impY + (isHeadshot ? 3.5 : 1.5), z: impZ },
      });

      this.particles.spawnBurst(hitPoint.x, hitPoint.y, hitPoint.z, arch.accent, 14, { speed: 8, life: 0.4 });

      const anyLeft = this.enemies.some((e) => e.alive);
      if (!anyLeft && this.waveIndex >= this.totalWaves - 1) {
        // Dramatic slow-mo last-kill cam!
        this.camera.triggerKillCam(0.75);
        this.camera.addTrauma(0.5);
        this.victoryDelayTimer = 1.4;
      } else {
        this.camera.triggerHitStop(0.032);
        this.camera.addTrauma(0.18);
      }
      hapticSuccess();
    } else {
      // Non-lethal hit -> flinch & stagger
      en.flinchTimer = 0.2;
      const len = Math.hypot(impX, impZ) || 1;
      en.flinchDirX = impX / len;
      en.flinchDirZ = impZ / len;
      this.particles.spawnBurst(hitPoint.x, hitPoint.y, hitPoint.z, '#ff8a4c', 6, { speed: 6, life: 0.25 });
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
    this.muzzleFlashTimer = 0.06;

    // Aim assist snaps smoothly toward nearest live enemy within generous cone
    let aimYaw = this.player.yaw;
    if (this.aimAssist || applyGenerousAssist) {
      const fx = Math.sin(aimYaw);
      const fz = Math.cos(aimYaw);
      let bestScore = -1;
      let bestYaw = aimYaw;
      for (const en of this.enemies) {
        if (!en.alive) continue;
        const dx = en.x - this.player.x;
        const dz = en.z - this.player.z;
        const d = Math.hypot(dx, dz);
        if (d > w.range + 4 || d < 0.2) continue;
        const dot = (dx / d) * fx + (dz / d) * fz;
        if (dot > 0.42) {
          const score = dot * 2.0 - d * 0.03;
          if (score > bestScore) {
            bestScore = score;
            bestYaw = Math.atan2(dx, dz);
          }
        }
      }
      if (bestScore > 0) {
        aimYaw = bestYaw;
        this.player.yaw = aimYaw;
      }
    }

    playWeaponShot(w.id);
    hapticLight();
    this.camera.addTrauma(w.recoil * 0.18);

    const mx = this.player.x + Math.sin(aimYaw) * 0.65;
    const my = this.player.inCover ? 0.95 : 1.25;
    const mz = this.player.z + Math.cos(aimYaw) * 0.65;
    this.muzzlePos.x = mx;
    this.muzzlePos.y = my;
    this.muzzlePos.z = mz;

    // Fire each pellet ray
    for (let p = 0; p < w.pellets; p++) {
      const spread = (Math.random() - 0.5) * w.spreadRad * 2;
      const pyaw = aimYaw + spread;
      const dx = Math.sin(pyaw);
      const dz = Math.cos(pyaw);

      let bestDist = w.range;
      let hitKind = null;
      let hitObj = null;

      // Check barrel hits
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

      // Check cover hits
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

      // Check enemy hits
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

      // Check post-death ragdoll juggling!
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
        // Knock settled or airborne ragdolls around on hit!
        applyPointImpulse(
          hitObj.body,
          { x: hitObj.hx, y: hitObj.hy, z: hitObj.hz },
          { x: dx * w.impulse * 1.15, y: 4.0, z: dz * w.impulse * 1.15 },
          0.95
        );
        this.particles.spawnBurst(hitObj.hx, hitObj.hy, hitObj.hz, '#00e5c3', 6, { speed: 5, life: 0.25 });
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
    if (this.player.flashHit > 0) this.player.flashHit = Math.max(0, this.player.flashHit - dt * 4);
    if (this.player.invuln > 0) this.player.invuln = Math.max(0, this.player.invuln - dt);
    if (this.hurtPulseTimer > 0) this.hurtPulseTimer = Math.max(0, this.hurtPulseTimer - dt);
    if (this.hurtFlashCooldown > 0) this.hurtFlashCooldown = Math.max(0, this.hurtFlashCooldown - dt);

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

    // Victory wait (slow-mo killcam finishing)
    if (this.victoryDelayTimer > 0) {
      this.victoryDelayTimer -= dt;
      this.ragdolls.step(dt, this.covers, 16);
      this.camera.follow(this.player.x, 1.0, this.player.z, 0, 9.8, 12.2, dt, 6);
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

    // Movement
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
        this.player.yaw = Math.atan2(mv.x, mv.z);
      }
      this.player.walkPhase += dt * 11;
      this.player.moving = true;
    } else {
      this.player.moving = false;
    }
    this._resolveArenaCollision(this.player, 0.52);

    // Right aim stick & auto-fire
    if (input.aimActive) {
      this.player.yaw = Math.atan2(input.aimX, input.aimZ);
    }
    if (input.isFiring()) {
      this._tryFire(false);
    }

    // Update thrown grenades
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

    // Update Enemy AI & movement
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

      // APC / Shield prop collision knocks nearby ragdolls aside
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
        const dx = this.player.x - en.x;
        const dz = this.player.z - en.z;
        const dist = Math.max(0.1, Math.hypot(dx, dz));
        const inaccuracy = (1 - arch.accuracy) * 0.35;
        const shotYaw = Math.atan2(dx, dz) + (Math.random() - 0.5) * inaccuracy;
        const spd = arch.archetypeId === 'sniper' ? 24 : 16;
        this.enemyBullets.push({
          x: en.x + Math.sin(shotYaw) * 0.8,
          y: 1.15,
          z: en.z + Math.cos(shotYaw) * 0.8,
          vx: Math.sin(shotYaw) * spd,
          vz: Math.cos(shotYaw) * spd,
          dmg: Math.round(arch.damage * this.enemyDmgMult),
          life: 1.8,
          color: arch.accent,
        });
      }

      if (dec.wantsFlash) {
        // Stylized flashbang burst
        this.particles.spawnBurst(this.player.x, 1.4, this.player.z, '#e2e8f0', 12, { speed: 6, life: 0.3 });
      }
    }

    // Wave transition if all cleared and not final wave
    if (aliveCount === 0 && this.waveIndex < this.totalWaves - 1) {
      this._spawnWave(this.waveIndex + 1);
    }

    // Update enemy projectiles
    for (let i = this.enemyBullets.length - 1; i >= 0; i--) {
      const b = this.enemyBullets[i];
      b.life -= dt;
      b.x += b.vx * dt;
      b.z += b.vz * dt;
      if (b.life <= 0) {
        this.enemyBullets.splice(i, 1);
        continue;
      }

      // Check cover block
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

      // Check player hit
      if (Math.hypot(b.x - this.player.x, b.z - this.player.z) < 0.65 && this.player.invuln <= 0) {
        const coverMult = this.player.inCover ? 0.32 : 1.0;
        const dmg = Math.max(2, Math.round(b.dmg * coverMult));
        this.player.hp = Math.max(0, this.player.hp - dmg);
        this.damageTaken += dmg;
        this.player.flashHit = 1.0;
        this.player.invuln = 0.22;
        this.lastDamageAngle = Math.atan2(b.x - this.player.x, b.z - this.player.z) - this.player.yaw;
        // Enforce <= 3 flashes/sec under reduced motion
        if (!this.reducedMotion || this.hurtFlashCooldown <= 0) {
          this.hurtPulseTimer = 0.28;
          this.hurtFlashCooldown = 0.36;
        }
        this.camera.addTrauma(0.24);
        hapticHeavy();
        this.enemyBullets.splice(i, 1);

        if (this.player.hp <= 0) {
          this.failed = true;
          return { done: true, failed: true, reason: 'downed_in_shootout' };
        }
      }
    }

    // Step 16-joint Verlet ragdoll physics (fixed timestep with catch-up cap)
    this.ragdolls.step(dt, this.covers, 15.5);

    this.camera.follow(this.player.x, 1.0, this.player.z, 0, 10.6, 12.2, dt, 7.5);
    return null;
  }

  render(renderer) {
    const pal = this.contract.palette;
    renderer.setAtmosphere(pal.fog, 0.018);

    // Arena floor & skyline
    renderer.drawMesh('floor', {
      x: 0, y: 0, z: 0,
      sx: 32, sy: 1, sz: 34,
      color: '#d4daf5', tex: 'floor', reflective: 0.78,
    });
    drawNeonSkylineRing(renderer, pal, 32);

    // Covers & glass dividers
    for (const c of this.covers) {
      if (c.hp <= 0) continue;
      if (c.kind === 'glass') {
        renderer.drawMesh('box', {
          x: c.x, y: c.height * 0.5, z: c.z,
          sx: c.halfW * 2, sy: c.height, sz: c.halfD * 2,
          color: '#38bdf8', emissive: '#00e5c3', emissiveMult: 0.35, alpha: 0.42,
        });
      } else {
        const dmgRatio = 1 - c.hp / c.maxHp;
        renderer.drawMesh('box', {
          x: c.x, y: c.height * 0.5, z: c.z,
          sx: c.halfW * 2, sy: c.height, sz: c.halfD * 2,
          color: dmgRatio > 0.5 ? '#332940' : '#1e243b',
          emissive: dmgRatio > 0.5 ? '#ff8a4c' : pal.secondary,
          emissiveMult: 0.16,
          tex: 'metal',
        });
      }
    }

    // Explosive barrels
    for (const b of this.barrels) {
      if (b.exploded) continue;
      renderer.drawMesh('cyl', {
        x: b.x, y: 0.65, z: b.z,
        sx: 0.85, sy: 1.3, sz: 0.85,
        color: '#f43f5e', emissive: '#ff8a4c', emissiveMult: 0.45,
      });
    }

    // Thrown grenades
    for (const g of this.thrownGrenades) {
      renderer.drawMesh('sphere', {
        x: g.x, y: g.y, z: g.z,
        sx: 0.32, sy: 0.32, sz: 0.32,
        color: '#00e5c3', emissive: '#00e5c3', emissiveMult: 0.9,
      });
    }

    // Active living enemies
    for (const en of this.enemies) {
      if (!en.alive) continue;
      const arch = ENEMY_ARCHETYPES[en.archetypeId] || ENEMY_ARCHETYPES.rusher;
      if (arch.isBoss) {
        drawVehicle3D(renderer, {
          x: en.x, z: en.z, yaw: en.yaw,
          isPolice: true, isApc: true, sirenPhase: this.timeSec, glowColor: '#ff2e55',
        });
      } else {
        drawCharacter3D(renderer, {
          x: en.x, z: en.z, yaw: en.yaw,
          bodyColor: arch.color,
          accentColor: arch.accent,
          scale: arch.scale,
          walkPhase: this.timeSec * 8 + en.id,
          moving: en.action !== 'suppress',
          crouching: en.action === 'take_cover',
          flinch: en.flinchTimer > 0 ? en.flinchTimer * 5 : 0,
          hasShield: arch.hasShield,
          flashHit: en.flinchTimer > 0 ? 0.8 : 0,
        });
      }
    }

    // 16-joint Verlet Ragdoll bodies
    for (let i = 0; i < this.ragdolls.bodies.length; i++) {
      drawRagdoll3D(renderer, this.ragdolls.bodies[i]);
    }

    // Enemy projectiles
    for (const b of this.enemyBullets) {
      renderer.drawMesh('box', {
        x: b.x, y: b.y, z: b.z,
        sx: 0.16, sy: 0.16, sz: 0.45,
        ry: Math.atan2(b.vx, b.vz),
        color: b.color, emissive: b.color, emissiveMult: 1.1,
      });
    }

    // Player character
    drawCharacter3D(renderer, {
      x: this.player.x, z: this.player.z, yaw: this.player.yaw,
      bodyColor: '#ff4d8d', accentColor: '#00e5c3',
      walkPhase: this.player.walkPhase,
      moving: this.player.moving,
      crouching: this.player.inCover,
      flashHit: this.player.flashHit,
    });

    // Additive bloom/glow sprites (muzzle flash, explosions, barrel glow)
    renderer.beginGlowPass();
    if (this.muzzleFlashTimer > 0) {
      renderer.drawGlowSprite(this.muzzlePos.x, this.muzzlePos.y, this.muzzlePos.z, 1.35, this.getActiveWeapon().tracerColor, 0.95);
    }
    for (const b of this.barrels) {
      if (!b.exploded) renderer.drawGlowSprite(b.x, 0.9, b.z, 1.3, '#ff4d8d', 0.45);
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
