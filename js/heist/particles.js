// Zero-allocation pooled 3D particle, tracer streak, shell casing, smoke, decal & destructible debris system

import { hexToRgbNorm } from './webgl/math.js';

export const MAX_PARTICLES = 320;

export class ParticlePool {
  constructor(capacity = MAX_PARTICLES) {
    this.capacity = capacity;
    this.items = Array.from({ length: capacity }, () => ({
      active: false,
      kind: 0, // 0:debris, 1:glow spark, 2:tracer streak, 3:brass casing, 4:smoke puff, 5:scorch decal, 6:blood droplet, 7:blood pool, 8:blood mist, 9:bullet hole
      x: 0, y: 0, z: 0,
      vx: 0, vy: 0, vz: 0,
      rx: 0, ry: 0, rz: 0,
      vrot: 0,
      size: 0.1,
      length: 0.1,
      gravity: 14,
      life: 0,
      maxLife: 1,
      r: 1, g: 1, b: 1,
    }));
    this.cursor = 0;
    this.reducedDensity = false;
    this.bloodMode = 'full'; // 'off' | 'reduced' | 'full'
    this.maxBloodDecals = 48;
    this.maxBloodPools = 12;
    this.maxBulletHoles = 48;
  }

  setReducedDensity(flag) {
    this.reducedDensity = Boolean(flag);
  }

  setBloodMode(mode) {
    if (mode === 'off' || mode === 'reduced' || mode === 'full') {
      this.bloodMode = mode;
    } else {
      this.bloodMode = 'full';
    }
  }

  _evictOldestOfKind(kind, cap, onlyFloor = false) {
    if (cap <= 0) return;
    let count = 0;
    let oldest = null;
    for (let i = 0; i < this.capacity; i++) {
      const p = this.items[i];
      if (!p.active || p.kind !== kind) continue;
      if (onlyFloor && p.y > 0.04) continue;
      count++;
      if (!oldest || p.life < oldest.life) {
        oldest = p;
      }
    }
    if (count >= cap && oldest) {
      oldest.active = false;
    }
  }

  reset() {
    for (let i = 0; i < this.items.length; i++) {
      this.items[i].active = false;
    }
  }

  _alloc() {
    for (let i = 0; i < this.capacity; i++) {
      const idx = (this.cursor + i) % this.capacity;
      if (!this.items[idx].active) {
        this.cursor = (idx + 1) % this.capacity;
        return this.items[idx];
      }
    }
    const slot = this.items[this.cursor];
    this.cursor = (this.cursor + 1) % this.capacity;
    return slot;
  }

  spawnBurst(x, y, z, colorHex, count = 10, { speed = 7, size = 0.14, life = 0.45, glow = true, gravity = 14 } = {}) {
    const n = this.reducedDensity ? Math.max(2, Math.ceil(count * 0.45)) : count;
    const rgb = hexToRgbNorm(colorHex);
    for (let i = 0; i < n; i++) {
      const p = this._alloc();
      const ang = (i / n) * Math.PI * 2 + (i % 3) * 0.45;
      const spd = speed * (0.45 + ((i * 37) % 10) * 0.08);
      p.active = true;
      p.kind = glow ? 1 : 0;
      p.x = x;
      p.y = y;
      p.z = z;
      p.vx = Math.cos(ang) * spd;
      p.vy = (0.35 + ((i * 19) % 10) * 0.08) * spd;
      p.vz = Math.sin(ang) * spd;
      p.rx = i * 0.7;
      p.ry = i * 1.1;
      p.rz = 0;
      p.vrot = glow ? 9.0 : 12.0;
      p.size = size * (0.75 + (i % 3) * 0.25);
      p.length = p.size;
      p.gravity = gravity;
      p.life = life * (0.75 + (i % 4) * 0.12);
      p.maxLife = p.life;
      p.r = rgb[0];
      p.g = rgb[1];
      p.b = rgb[2];
    }
  }

  spawnTracer(ax, ay, az, bx, by, bz, colorHex = '#00e5c3') {
    const rgb = hexToRgbNorm(colorHex);
    const dx = bx - ax;
    const dy = by - ay;
    const dz = bz - az;
    const dist = Math.max(0.2, Math.hypot(dx, dy, dz));
    const yaw = Math.atan2(dx, dz);

    // Spawn 2 fast elongated streak segments along the bullet line
    const count = this.reducedDensity ? 1 : 2;
    for (let i = 0; i < count; i++) {
      const u = count === 1 ? 0.45 : (i === 0 ? 0.28 : 0.65);
      const p = this._alloc();
      p.active = true;
      p.kind = 2;
      p.x = ax + dx * u;
      p.y = ay + dy * u;
      p.z = az + dz * u;
      p.vx = (dx / dist) * 58;
      p.vy = (dy / dist) * 58;
      p.vz = (dz / dist) * 58;
      p.rx = 0;
      p.ry = yaw;
      p.rz = 0;
      p.vrot = 0;
      p.size = 0.055;
      p.length = Math.min(3.8, dist * 0.36);
      p.gravity = 0;
      p.life = 0.075;
      p.maxLife = 0.075;
      p.r = rgb[0];
      p.g = rgb[1];
      p.b = rgb[2];
    }
  }

  spawnShellCasing(x, y, z, yaw) {
    if (this.reducedDensity) return;
    const p = this._alloc();
    // Eject to the right of gun barrel
    const rx = Math.cos(yaw);
    const rz = -Math.sin(yaw);
    const spd = 2.6 + (this.cursor % 4) * 0.45;
    p.active = true;
    p.kind = 3;
    p.x = x;
    p.y = y;
    p.z = z;
    p.vx = -rx * spd + Math.sin(yaw) * 0.6;
    p.vy = 2.4 + (this.cursor % 3) * 0.45;
    p.vz = -rz * spd + Math.cos(yaw) * 0.6;
    p.rx = 0.4;
    p.ry = yaw;
    p.rz = 0.2;
    p.vrot = 22.0;
    p.size = 0.045;
    p.length = 0.13;
    p.gravity = 16;
    p.life = 0.75;
    p.maxLife = 0.75;
    p.r = 0.96;
    p.g = 0.78;
    p.b = 0.28;
  }

  spawnSmoke(x, y, z, colorHex = '#94a3b8', count = 5, { speed = 2.4, size = 0.45, life = 0.85 } = {}) {
    const n = this.reducedDensity ? Math.max(1, Math.floor(count * 0.5)) : count;
    const rgb = hexToRgbNorm(colorHex);
    for (let i = 0; i < n; i++) {
      const p = this._alloc();
      const ang = (i / Math.max(1, n)) * Math.PI * 2 + 0.3;
      p.active = true;
      p.kind = 4;
      p.x = x + Math.cos(ang) * 0.25;
      p.y = y;
      p.z = z + Math.sin(ang) * 0.25;
      p.vx = Math.cos(ang) * speed * 0.55;
      p.vy = 1.6 + (i % 3) * 0.45;
      p.vz = Math.sin(ang) * speed * 0.55;
      p.rx = 0;
      p.ry = 0;
      p.rz = 0;
      p.vrot = 0;
      p.size = size * (0.85 + (i % 3) * 0.18);
      p.length = p.size;
      p.gravity = -0.8; // Gentle thermal buoyancy rise
      p.life = life * (0.85 + (i % 3) * 0.12);
      p.maxLife = p.life;
      p.r = rgb[0];
      p.g = rgb[1];
      p.b = rgb[2];
    }
  }

  spawnScorchDecal(x, z, radius = 2.6, life = 8.0) {
    const p = this._alloc();
    p.active = true;
    p.kind = 5;
    p.x = x;
    p.y = 0.025;
    p.z = z;
    p.vx = 0;
    p.vy = 0;
    p.vz = 0;
    p.rx = 0;
    p.ry = (this.cursor * 0.7) % Math.PI;
    p.rz = 0;
    p.vrot = 0;
    p.size = radius;
    p.length = radius;
    p.gravity = 0;
    p.life = life;
    p.maxLife = life;
    p.r = 0.05;
    p.g = 0.04;
    p.b = 0.06;
  }

  /**
   * Capped surface bullet hole decal on concrete/floor surfaces.
   */
  spawnBulletHole(x, y, z, normalYaw = 0, radius = 0.11, life = 18.0) {
    const holeCap = this.reducedDensity ? Math.floor(this.maxBulletHoles * 0.5) : this.maxBulletHoles;
    this._evictOldestOfKind(9, holeCap);
    const p = this._alloc();
    const isFloor = y <= 0.06;
    p.active = true;
    p.kind = 9;
    p.x = x;
    p.y = isFloor ? 0.018 : y;
    p.z = z;
    p.vx = 0;
    p.vy = 0;
    p.vz = 0;
    p.rx = isFloor ? 0 : Math.PI * 0.5;
    p.ry = normalYaw;
    p.rz = (this.cursor * 1.3) % Math.PI;
    p.vrot = 0;
    p.size = radius;
    p.length = radius;
    p.gravity = 0;
    p.life = life;
    p.maxLife = life;
    p.r = 0.12;
    p.g = 0.12;
    p.b = 0.14;
  }

  /**
   * Multi-part explosion: orange-white fireball core, ember shower, dark ash plume, debris chunks, & scorch mark.
   */
  spawnExplosionFireball(x, y, z, radius = 6.2) {
    this.spawnBurst(x, y + 0.45, z, '#ffedd5', 14, { speed: 10.5, size: 0.28, life: 0.35, glow: true, gravity: 4 });
    this.spawnBurst(x, y + 0.65, z, '#f97316', 22, { speed: 12.5, size: 0.22, life: 0.58, glow: true, gravity: 11 });
    this.spawnBurst(x, y + 0.55, z, '#52525b', 10, { speed: 9.0, size: 0.14, life: 0.65, glow: false, gravity: 16 });
    this.spawnSmoke(x, y + 0.5, z, '#fb923c', 4, { speed: 3.4, size: 0.72, life: 0.55 });
    this.spawnSmoke(x, y + 0.9, z, '#3f3f46', 7, { speed: 2.8, size: 0.92, life: 1.45 });
    this.spawnScorchDecal(x, z, radius * 0.62, 12.0);
  }

  /**
   * Volumetric crimson blood mist + directional arterial spray droplets along bullet exit vector.
   * Respects bloodMode: 'off' (sparks/dust only), 'reduced' (minimal, half cap), 'full' (realistic).
   */
  spawnBloodSplatter(x, y, z, dirX = 0, dirY = 0.25, dirZ = 1, count = 12) {
    if (this.bloodMode === 'off') {
      this.spawnImpactDust(x, y, z, Math.max(2, Math.min(4, Math.ceil(count / 4))));
      return;
    }

    const isReduced = this.bloodMode === 'reduced' || this.reducedDensity;
    const n = isReduced ? Math.max(3, Math.ceil(count * 0.4)) : count;
    const decalCap = isReduced ? Math.floor(this.maxBloodDecals * 0.5) : this.maxBloodDecals;
    const dLen = Math.hypot(dirX, dirZ) || 1;
    const nx = dirX / dLen;
    const nz = dirZ / dLen;

    // 1-3 soft aerosol blood mist clouds at impact point
    const mistCount = isReduced ? 1 : (count >= 12 ? 3 : 2);
    for (let m = 0; m < mistCount; m++) {
      const mp = this._alloc();
      mp.active = true;
      mp.kind = 8;
      mp.x = x + (m - 1) * 0.08;
      mp.y = y + (m % 2) * 0.06;
      mp.z = z + (m - 1) * 0.08;
      mp.vx = nx * (1.2 + m * 0.45);
      mp.vy = 0.35 + dirY * 0.6;
      mp.vz = nz * (1.2 + m * 0.45);
      mp.rx = 0;
      mp.ry = 0;
      mp.rz = 0;
      mp.vrot = 0;
      mp.size = 0.36 + m * 0.08;
      mp.length = mp.size;
      mp.gravity = 0.8;
      mp.life = 0.32 + m * 0.05;
      mp.maxLife = mp.life;
      mp.r = 0.46;
      mp.g = 0.04;
      mp.b = 0.06;
    }

    for (let i = 0; i < n; i++) {
      this._evictOldestOfKind(6, decalCap, false);
      const p = this._alloc();
      const spread = (((i * 73) % 19) / 18 - 0.5) * 1.15;
      const cs = Math.cos(spread), sn = Math.sin(spread);
      const sx = nx * cs - nz * sn;
      const sz = nx * sn + nz * cs;
      const spd = 2.6 + ((i * 29) % 11) * 0.44;
      p.active = true;
      p.kind = 6;
      p.x = x;
      p.y = y;
      p.z = z;
      p.vx = sx * spd;
      p.vy = 1.0 + dirY * 2.0 + ((i * 13) % 7) * 0.28;
      p.vz = sz * spd;
      p.rx = 0;
      p.ry = Math.atan2(sx, sz);
      p.rz = 0;
      p.vrot = 0;
      p.size = 0.032 + (i % 3) * 0.008;
      p.length = 0.16 + (i % 3) * 0.04;
      p.gravity = 17.5;
      p.life = (isReduced ? 0.45 : 0.85) + (i % 4) * 0.22;
      p.maxLife = p.life;
      p.r = 0.30 + (i % 3) * 0.05;
      p.g = 0.02;
      p.b = 0.03;
    }
  }

  /**
   * Realistic concrete bullet impact chips + expanding matte dust puff.
   */
  spawnImpactDust(x, y, z, count = 4) {
    this.spawnSmoke(x, y, z, '#b8b2a8', Math.max(1, Math.min(3, Math.ceil(count * 0.5))), {
      speed: 1.5,
      size: 0.24,
      life: 0.45,
    });
    const chips = this.reducedDensity ? 1 : Math.min(4, count);
    for (let i = 0; i < chips; i++) {
      const p = this._alloc();
      const ang = (i / Math.max(1, chips)) * Math.PI * 2 + (this.cursor % 5) * 0.4;
      const spd = 2.4 + (i % 3) * 0.9;
      p.active = true;
      p.kind = 0;
      p.x = x;
      p.y = y;
      p.z = z;
      p.vx = Math.cos(ang) * spd;
      p.vy = 1.8 + (i % 2) * 0.9;
      p.vz = Math.sin(ang) * spd;
      p.rx = i * 0.9;
      p.ry = i * 1.3;
      p.rz = 0;
      p.vrot = 14.0;
      p.size = 0.045 + (i % 2) * 0.02;
      p.length = p.size;
      p.gravity = 16;
      p.life = 0.32 + (i % 3) * 0.06;
      p.maxLife = p.life;
      p.r = 0.68;
      p.g = 0.65;
      p.b = 0.60;
    }
  }

  /**
   * Glossy expanding crimson ground blood pool beneath downed enemies (capped at 12, skipped unless full).
   */
  spawnBloodPool(x, z, maxRadius = 1.25, life = 14.0) {
    if (this.bloodMode !== 'full') return;
    this._evictOldestOfKind(7, this.maxBloodPools);
    const p = this._alloc();
    p.active = true;
    p.kind = 7;
    p.x = x;
    p.y = 0.022;
    p.z = z;
    p.vx = 0;
    p.vy = 0;
    p.vz = 0;
    p.rx = 0;
    p.ry = (this.cursor * 1.1) % Math.PI;
    p.rz = 0;
    p.vrot = 0;
    p.size = maxRadius;
    p.length = maxRadius * (0.85 + (this.cursor % 3) * 0.1);
    p.gravity = 0;
    p.life = life;
    p.maxLife = life;
    p.r = 0.42;
    p.g = 0.02;
    p.b = 0.04;
  }

  step(dt) {
    for (let i = 0; i < this.capacity; i++) {
      const p = this.items[i];
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        continue;
      }
      if (p.kind === 5 || p.kind === 7 || p.kind === 9) continue; // Static surface decals

      p.vy -= p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;

      if (p.kind === 4 || p.kind === 8) {
        // Smoke & blood mist expand & slow down smoothly
        p.vx *= 0.92;
        p.vz *= 0.92;
      } else if (p.kind === 6) {
        // Blood droplets stick/flatten on impact with ground
        if (p.y <= 0.03) {
          p.y = 0.024;
          p.vy = 0;
          p.vx *= 0.12;
          p.vz *= 0.12;
          p.gravity = 0;
        }
      } else if (p.kind !== 2 && p.y < p.size * 0.5) {
        p.y = p.size * 0.5;
        p.vy = Math.abs(p.vy) * (p.kind === 3 ? 0.42 : 0.35);
        p.vx *= 0.7;
        p.vz *= 0.7;
        p.vrot *= 0.65;
      }
      p.rx += p.vrot * dt;
      p.ry += p.vrot * 0.7 * dt;
    }
  }
}
