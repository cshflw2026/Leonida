// Zero-allocation pooled 3D particle & destructible debris system

import { hexToRgbNorm } from './webgl/math.js';

export const MAX_PARTICLES = 180;

export class ParticlePool {
  constructor(capacity = MAX_PARTICLES) {
    this.capacity = capacity;
    this.items = Array.from({ length: capacity }, () => ({
      active: false,
      kind: 0, // 0:box debris, 1:glow spark/tracer
      x: 0, y: 0, z: 0,
      vx: 0, vy: 0, vz: 0,
      rx: 0, ry: 0, rz: 0,
      vrot: 0,
      size: 0.1,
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
      p.vrot = 6.0;
      p.size = size * (0.75 + (i % 3) * 0.25);
      p.gravity = gravity;
      p.life = life * (0.75 + (i % 4) * 0.12);
      p.maxLife = p.life;
      p.r = rgb[0];
      p.g = rgb[1];
      p.b = rgb[2];
    }
  }

  spawnTracer(ax, ay, az, bx, by, bz, colorHex = '#00e5c3') {
    const steps = this.reducedDensity ? 2 : 3;
    const rgb = hexToRgbNorm(colorHex);
    for (let i = 0; i < steps; i++) {
      const u = (i + 1) / (steps + 1);
      const p = this._alloc();
      p.active = true;
      p.kind = 1;
      p.x = ax + (bx - ax) * u;
      p.y = ay + (by - ay) * u;
      p.z = az + (bz - az) * u;
      p.vx = (bx - ax) * 2.2;
      p.vy = (by - ay) * 2.2;
      p.vz = (bz - az) * 2.2;
      p.size = 0.22;
      p.gravity = 0;
      p.life = 0.085;
      p.maxLife = 0.085;
      p.r = rgb[0];
      p.g = rgb[1];
      p.b = rgb[2];
    }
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
      p.vy -= p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      if (p.y < p.size * 0.5) {
        p.y = p.size * 0.5;
        p.vy = Math.abs(p.vy) * 0.35;
        p.vx *= 0.72;
        p.vz *= 0.72;
      }
      p.rx += p.vrot * dt;
      p.ry += p.vrot * 0.7 * dt;
    }
  }
}
