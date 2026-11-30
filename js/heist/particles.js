// Zero-allocation pooled 3D particle, tracer streak, shell casing, smoke, decal & destructible debris system

import { hexToRgbNorm } from './webgl/math.js';

export const MAX_PARTICLES = 220;

export class ParticlePool {
  constructor(capacity = MAX_PARTICLES) {
    this.capacity = capacity;
    this.items = Array.from({ length: capacity }, () => ({
      active: false,
      kind: 0, // 0:debris, 1:glow spark, 2:tracer streak, 3:brass casing, 4:smoke puff, 5:ground scorch decal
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
  }

  setReducedDensity(flag) {
    this.reducedDensity = Boolean(flag);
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

  step(dt) {
    for (let i = 0; i < this.capacity; i++) {
      const p = this.items[i];
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        continue;
      }
      if (p.kind === 5) continue; // Static ground decal

      p.vy -= p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;

      if (p.kind === 4) {
        // Smoke expands & slows
        p.vx *= 0.94;
        p.vz *= 0.94;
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
