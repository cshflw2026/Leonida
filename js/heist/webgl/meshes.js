// High-craft procedural 3D geometry builders & multi-surface procedural texture generators
// Vertex format: [px, py, pz, nx, ny, nz, u, v] (8 floats per vertex)

import { raycastBoxes2D } from './math.js';

function pushTri(arr, p0, p1, p2, n0, n1, n2, uvs) {
  const uv = uvs || [[0, 0], [1, 0], [1, 1]];
  const na = n0;
  const nb = n1 || n0;
  const nc = n2 || n0;
  arr.push(
    p0[0], p0[1], p0[2], na[0], na[1], na[2], uv[0][0], uv[0][1],
    p1[0], p1[1], p1[2], nb[0], nb[1], nb[2], uv[1][0], uv[1][1],
    p2[0], p2[1], p2[2], nc[0], nc[1], nc[2], uv[2][0], uv[2][1]
  );
}

export function buildBoxGeometry(w = 1, h = 1, d = 1) {
  const x = w * 0.5, y = h * 0.5, z = d * 0.5;
  const v = [];
  const faces = [
    { n: [0, 0, 1], p: [[-x, -y, z], [x, -y, z], [x, y, z], [-x, y, z]] },
    { n: [0, 0, -1], p: [[x, -y, -z], [-x, -y, -z], [-x, y, -z], [x, y, -z]] },
    { n: [1, 0, 0], p: [[x, -y, z], [x, -y, -z], [x, y, -z], [x, y, z]] },
    { n: [-1, 0, 0], p: [[-x, -y, -z], [-x, -y, z], [-x, y, z], [-x, y, -z]] },
    { n: [0, 1, 0], p: [[-x, y, z], [x, y, z], [x, y, -z], [-x, y, -z]] },
    { n: [0, -1, 0], p: [[-x, -y, -z], [x, -y, -z], [x, -y, z], [-x, -y, z]] },
  ];
  for (const f of faces) {
    pushTri(v, f.p[0], f.p[1], f.p[2], f.n, f.n, f.n, [[0, 0], [1, 0], [1, 1]]);
    pushTri(v, f.p[0], f.p[2], f.p[3], f.n, f.n, f.n, [[0, 0], [1, 1], [0, 1]]);
  }
  return new Float32Array(v);
}

/**
 * Right-angled wedge prism: flat bottom (-Y), vertical back (-Z), sloped top face down toward +Z.
 * Ideal for car windshields, hoods, fastbacks, APC sloped glacis armor, and ramps.
 */
export function buildWedgeGeometry(w = 1, h = 1, d = 1) {
  const x = w * 0.5, y = h * 0.5, z = d * 0.5;
  const v = [];
  // Slope normal: cross((0, -h, d), (w, 0, 0)) -> (0, d, h) normalized
  const slLen = Math.hypot(d, h) || 1;
  const sn = [0, d / slLen, h / slLen];

  // Bottom
  pushTri(v, [-x, -y, -z], [x, -y, -z], [x, -y, z], [0, -1, 0], null, null, [[0, 0], [1, 0], [1, 1]]);
  pushTri(v, [-x, -y, -z], [x, -y, z], [-x, -y, z], [0, -1, 0], null, null, [[0, 0], [1, 1], [0, 1]]);
  // Back (-Z)
  pushTri(v, [x, -y, -z], [-x, -y, -z], [-x, y, -z], [0, 0, -1], null, null, [[0, 0], [1, 0], [1, 1]]);
  pushTri(v, [x, -y, -z], [-x, y, -z], [x, y, -z], [0, 0, -1], null, null, [[0, 0], [1, 1], [0, 1]]);
  // Sloped top
  pushTri(v, [-x, -y, z], [x, -y, z], [x, y, -z], sn, sn, sn, [[0, 0], [1, 0], [1, 1]]);
  pushTri(v, [-x, -y, z], [x, y, -z], [-x, y, -z], sn, sn, sn, [[0, 0], [1, 1], [0, 1]]);
  // Right side (+X)
  pushTri(v, [x, -y, z], [x, -y, -z], [x, y, -z], [1, 0, 0], null, null, [[0, 0], [1, 0], [1, 1]]);
  // Left side (-X)
  pushTri(v, [-x, -y, -z], [-x, -y, z], [-x, y, -z], [-1, 0, 0], null, null, [[0, 0], [1, 0], [1, 1]]);
  return new Float32Array(v);
}

export function buildCylinderGeometry(radiusTop = 0.5, radiusBot = 0.5, height = 1, segs = 14) {
  const hy = height * 0.5;
  const v = [];
  const slopeY = (radiusBot - radiusTop) / Math.max(1e-4, height);
  for (let i = 0; i < segs; i++) {
    const a0 = (i / segs) * Math.PI * 2;
    const a1 = ((i + 1) / segs) * Math.PI * 2;
    const c0 = Math.cos(a0), s0 = Math.sin(a0);
    const c1 = Math.cos(a1), s1 = Math.sin(a1);

    const n0Len = Math.hypot(c0, slopeY, s0) || 1;
    const n1Len = Math.hypot(c1, slopeY, s1) || 1;
    const n0 = [c0 / n0Len, slopeY / n0Len, s0 / n0Len];
    const n1 = [c1 / n1Len, slopeY / n1Len, s1 / n1Len];

    const b0 = [c0 * radiusBot, -hy, s0 * radiusBot];
    const b1 = [c1 * radiusBot, -hy, s1 * radiusBot];
    const t0 = [c0 * radiusTop, hy, s0 * radiusTop];
    const t1 = [c1 * radiusTop, hy, s1 * radiusTop];

    const u0 = i / segs;
    const u1 = (i + 1) / segs;
    pushTri(v, b0, b1, t1, n0, n1, n1, [[u0, 0], [u1, 0], [u1, 1]]);
    pushTri(v, b0, t1, t0, n0, n1, n0, [[u0, 0], [u1, 1], [u0, 1]]);
    if (radiusTop > 0.001) {
      pushTri(v, [0, hy, 0], t1, t0, [0, 1, 0], [0, 1, 0], [0, 1, 0], [[0.5, 0.5], [u1, 1], [u0, 1]]);
    }
    if (radiusBot > 0.001) {
      pushTri(v, [0, -hy, 0], b0, b1, [0, -1, 0], [0, -1, 0], [0, -1, 0], [[0.5, 0.5], [u0, 0], [u1, 0]]);
    }
  }
  return new Float32Array(v);
}

/**
 * Smooth UV sphere with exact surface normals.
 */
export function buildSphereGeometry(radius = 0.5, rings = 8, segs = 14) {
  const v = [];
  for (let r = 0; r < rings; r++) {
    const phi0 = (r / rings) * Math.PI;
    const phi1 = ((r + 1) / rings) * Math.PI;
    const y0 = Math.cos(phi0), sr0 = Math.sin(phi0);
    const y1 = Math.cos(phi1), sr1 = Math.sin(phi1);
    for (let s = 0; s < segs; s++) {
      const th0 = (s / segs) * Math.PI * 2;
      const th1 = ((s + 1) / segs) * Math.PI * 2;
      const c0 = Math.cos(th0), s0 = Math.sin(th0);
      const c1 = Math.cos(th1), s1 = Math.sin(th1);

      const n00 = [sr0 * c0, y0, sr0 * s0];
      const n10 = [sr0 * c1, y0, sr0 * s1];
      const n01 = [sr1 * c0, y1, sr1 * s0];
      const n11 = [sr1 * c1, y1, sr1 * s1];

      const p00 = [n00[0] * radius, n00[1] * radius, n00[2] * radius];
      const p10 = [n10[0] * radius, n10[1] * radius, n10[2] * radius];
      const p01 = [n01[0] * radius, n01[1] * radius, n01[2] * radius];
      const p11 = [n11[0] * radius, n11[1] * radius, n11[2] * radius];

      const u0 = s / segs, u1 = (s + 1) / segs;
      const v0 = r / rings, v1 = (r + 1) / rings;
      if (r > 0) {
        pushTri(v, p00, p10, p11, n00, n10, n11, [[u0, v0], [u1, v0], [u1, v1]]);
      }
      if (r < rings - 1) {
        pushTri(v, p00, p11, p01, n00, n11, n01, [[u0, v0], [u1, v1], [u0, v1]]);
      }
    }
  }
  return new Float32Array(v);
}

/**
 * Legacy name kept for backward compatibility; returns smooth low-poly sphere.
 */
export function buildOctaSphereGeometry(radius = 0.5) {
  return buildSphereGeometry(radius, 7, 12);
}

/**
 * Anatomical tapered capsule limb along Y (-0.5 .. +0.5 total height) for characters & Verlet ragdolls.
 */
export function buildTaperedLimbGeometry(rTop = 0.42, rBot = 0.34, segs = 10) {
  const v = [];
  const capH = 0.16;
  const midTop = 0.5 - capH;
  const midBot = -0.5 + capH;

  // Profile rings from bottom pole to top pole: [y, radius, ny]
  const rings = [
    [-0.5, 0.001, -1.0],
    [-0.5 + capH * 0.45, rBot * 0.72, -0.7],
    [midBot, rBot, 0.0],
    [0.0, (rTop + rBot) * 0.52, 0.0],
    [midTop, rTop, 0.0],
    [0.5 - capH * 0.45, rTop * 0.72, 0.7],
    [0.5, 0.001, 1.0],
  ];

  for (let r = 0; r < rings.length - 1; r++) {
    const [y0, rad0, ny0] = rings[r];
    const [y1, rad1, ny1] = rings[r + 1];
    for (let i = 0; i < segs; i++) {
      const a0 = (i / segs) * Math.PI * 2;
      const a1 = ((i + 1) / segs) * Math.PI * 2;
      const c0 = Math.cos(a0), s0 = Math.sin(a0);
      const c1 = Math.cos(a1), s1 = Math.sin(a1);

      const len0 = Math.hypot(c0, ny0, s0) || 1;
      const len1 = Math.hypot(c1, ny1, s1) || 1;
      const n00 = [c0 / len0, ny0 / len0, s0 / len0];
      const n10 = [c1 / len0, ny0 / len0, s1 / len0];
      const n01 = [c0 / len1, ny1 / len1, s0 / len1];
      const n11 = [c1 / len1, ny1 / len1, s1 / len1];

      const p00 = [c0 * rad0, y0, s0 * rad0];
      const p10 = [c1 * rad0, y0, s1 * rad0];
      const p01 = [c0 * rad1, y1, s0 * rad1];
      const p11 = [c1 * rad1, y1, s1 * rad1];

      const u0 = i / segs, u1 = (i + 1) / segs;
      const v0 = r / (rings.length - 1), v1 = (r + 1) / (rings.length - 1);
      if (rad0 > 0.002) {
        pushTri(v, p00, p10, p11, n00, n10, n11, [[u0, v0], [u1, v0], [u1, v1]]);
      }
      if (rad1 > 0.002) {
        pushTri(v, p00, p11, p01, n00, n11, n01, [[u0, v0], [u1, v1], [u0, v1]]);
      }
    }
  }
  return new Float32Array(v);
}

/**
 * Torus ring in the YZ plane (wheel oriented with axle along X!) when default rotated cleanly.
 * Actually built in XY plane around Z axis? Let's build around X axis so wheel rx spins cleanly!
 */
export function buildTorusGeometry(majorR = 0.36, minorR = 0.14, majorSegs = 16, minorSegs = 8) {
  const v = [];
  for (let i = 0; i < majorSegs; i++) {
    const u0 = (i / majorSegs) * Math.PI * 2;
    const u1 = ((i + 1) / majorSegs) * Math.PI * 2;
    const cu0 = Math.cos(u0), su0 = Math.sin(u0);
    const cu1 = Math.cos(u1), su1 = Math.sin(u1);
    for (let j = 0; j < minorSegs; j++) {
      const v0 = (j / minorSegs) * Math.PI * 2;
      const v1 = ((j + 1) / minorSegs) * Math.PI * 2;
      const cv0 = Math.cos(v0), sv0 = Math.sin(v0);
      const cv1 = Math.cos(v1), sv1 = Math.sin(v1);

      // Ring lies in YZ plane, axle along X
      const pt = (cu, su, cv, sv) => {
        const r = majorR + minorR * cv;
        return [minorR * sv, r * cu, r * su];
      };
      const nm = (cu, su, cv, sv) => [sv, cu * cv, su * cv];

      const p00 = pt(cu0, su0, cv0, sv0);
      const p10 = pt(cu1, su1, cv0, sv0);
      const p01 = pt(cu0, su0, cv1, sv1);
      const p11 = pt(cu1, su1, cv1, sv1);
      const n00 = nm(cu0, su0, cv0, sv0);
      const n10 = nm(cu1, su1, cv0, sv0);
      const n01 = nm(cu0, su0, cv1, sv1);
      const n11 = nm(cu1, su1, cv1, sv1);

      pushTri(v, p00, p10, p11, n00, n10, n11);
      pushTri(v, p00, p11, p01, n00, n11, n01);
    }
  }
  return new Float32Array(v);
}

export function buildPlaneGeometry(w = 1, d = 1, uvTile = 1) {
  const x = w * 0.5, z = d * 0.5;
  const v = [];
  pushTri(v, [-x, 0, z], [x, 0, z], [x, 0, -z], [0, 1, 0], null, null, [[0, 0], [uvTile, 0], [uvTile, uvTile]]);
  pushTri(v, [-x, 0, z], [x, 0, -z], [-x, 0, -z], [0, 1, 0], null, null, [[0, 0], [uvTile, uvTile], [0, uvTile]]);
  return new Float32Array(v);
}

/**
 * Vision-cone fan wedge on XZ plane starting at origin pointing +Z.
 */
export function buildConeWedgeGeometry(halfAngleRad = 0.45, range = 9, segs = 16) {
  const v = [];
  for (let i = 0; i < segs; i++) {
    const a0 = -halfAngleRad + (i / segs) * halfAngleRad * 2;
    const a1 = -halfAngleRad + ((i + 1) / segs) * halfAngleRad * 2;
    const p1 = [Math.sin(a0) * range, 0.04, Math.cos(a0) * range];
    const p2 = [Math.sin(a1) * range, 0.04, Math.cos(a1) * range];
    pushTri(v, [0, 0.04, 0], p2, p1, [0, 1, 0], null, null, [[0.5, 0], [1, 1], [0, 1]]);
  }
  return new Float32Array(v);
}

/**
 * Writes an occluded ray-clipped XZ vision cone directly into a pre-allocated Float32Array.
 * Returns number of floats written. Zero heap allocations.
 */
export function writeOccludedVisionFan(ox, oz, yaw, halfAngleRad, range, boxes, outBuf, segs = 26) {
  let ptr = 0;
  for (let i = 0; i < segs; i++) {
    const a0 = yaw - halfAngleRad + (i / segs) * halfAngleRad * 2;
    const a1 = yaw - halfAngleRad + ((i + 1) / segs) * halfAngleRad * 2;
    const dx0 = Math.sin(a0), dz0 = Math.cos(a0);
    const dx1 = Math.sin(a1), dz1 = Math.cos(a1);
    const d0 = raycastBoxes2D(ox, oz, dx0, dz0, range, boxes);
    const d1 = raycastBoxes2D(ox, oz, dx1, dz1, range, boxes);

    // Vertex 0: origin
    outBuf[ptr++] = ox; outBuf[ptr++] = 0.045; outBuf[ptr++] = oz;
    outBuf[ptr++] = 0; outBuf[ptr++] = 1; outBuf[ptr++] = 0;
    outBuf[ptr++] = 0.5; outBuf[ptr++] = 0;

    // Vertex 1: ray a1
    outBuf[ptr++] = ox + dx1 * d1; outBuf[ptr++] = 0.045; outBuf[ptr++] = oz + dz1 * d1;
    outBuf[ptr++] = 0; outBuf[ptr++] = 1; outBuf[ptr++] = 0;
    outBuf[ptr++] = 1; outBuf[ptr++] = d1 / range;

    // Vertex 2: ray a0
    outBuf[ptr++] = ox + dx0 * d0; outBuf[ptr++] = 0.045; outBuf[ptr++] = oz + dz0 * d0;
    outBuf[ptr++] = 0; outBuf[ptr++] = 1; outBuf[ptr++] = 0;
    outBuf[ptr++] = 0; outBuf[ptr++] = d0 / range;
  }
  return ptr;
}

// ---------- High-Detail Procedural PBR-Ready Canvas Textures ----------

function addSurfaceNoise(ctx, w, h, seed = 1337, intensity = 14) {
  const img = ctx.getImageData(0, 0, w, h);
  const d = img.data;
  let s = seed >>> 0;
  for (let i = 0; i < d.length; i += 4) {
    s = (s * 1664525 + 1013904223) >>> 0;
    const n = (((s >>> 24) & 255) - 128) * (intensity / 128);
    d[i] = Math.max(0, Math.min(255, d[i] + n));
    d[i + 1] = Math.max(0, Math.min(255, d[i + 1] + n));
    d[i + 2] = Math.max(0, Math.min(255, d[i + 2] + n));
  }
  ctx.putImageData(img, 0, 0);
}

/**
 * Luxury veined dark-slate & marble bank lobby floor with subtle brass/neon inlay & wet reflections.
 */
export function createFloorCanvasTexture(primaryHex = '#ff4d8d', secondaryHex = '#00e5c3') {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');
  if (!ctx) return c;

  ctx.fillStyle = '#181c2e';
  ctx.fillRect(0, 0, 512, 512);

  // Checkerboard polished marble slab tonal variation
  for (let ty = 0; ty < 4; ty++) {
    for (let tx = 0; tx < 4; tx++) {
      const shade = (tx + ty) % 2 === 0 ? '#1c2137' : '#14182a';
      ctx.fillStyle = shade;
      ctx.fillRect(tx * 128 + 2, ty * 128 + 2, 124, 124);

      // Inner polished highlight
      const grad = ctx.createLinearGradient(tx * 128, ty * 128, (tx + 1) * 128, (ty + 1) * 128);
      grad.addColorStop(0, 'rgba(255,255,255,0.045)');
      grad.addColorStop(0.5, 'rgba(255,255,255,0.0)');
      grad.addColorStop(1, 'rgba(0,0,0,0.14)');
      ctx.fillStyle = grad;
      ctx.fillRect(tx * 128 + 2, ty * 128 + 2, 124, 124);
    }
  }

  // Organic marble veins
  ctx.lineWidth = 1.4;
  for (let v = 0; v < 16; v++) {
    ctx.strokeStyle = v % 3 === 0 ? 'rgba(186, 210, 255, 0.08)' : 'rgba(255, 255, 255, 0.045)';
    ctx.beginPath();
    let x = (v * 97) % 512;
    let y = (v * 53) % 512;
    ctx.moveTo(x, y);
    for (let s = 0; s < 6; s++) {
      x += Math.sin(v * 2.1 + s) * 34 + 18;
      y += Math.cos(v * 1.4 + s * 0.9) * 26 + 12;
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }

  // Grout seams + slim brass/cyan trim
  ctx.strokeStyle = '#0a0d18';
  ctx.lineWidth = 4;
  for (let p = 0; p <= 512; p += 128) {
    ctx.beginPath(); ctx.moveTo(p, 0); ctx.lineTo(p, 512); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, p); ctx.lineTo(512, p); ctx.stroke();
  }
  ctx.strokeStyle = secondaryHex;
  ctx.globalAlpha = 0.12;
  ctx.lineWidth = 1;
  ctx.strokeRect(6, 6, 500, 500);
  ctx.strokeStyle = primaryHex;
  ctx.strokeRect(262, 6, 244, 244);
  ctx.globalAlpha = 1;

  addSurfaceNoise(ctx, 512, 512, 9101, 7);
  return c;
}

/**
 * Weathered highway asphalt with aggregate grain, tire track polish, and puddle sheen.
 */
export function createAsphaltRoadTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');
  if (!ctx) return c;

  ctx.fillStyle = '#191c26';
  ctx.fillRect(0, 0, 512, 512);

  // Subtle darker tire-wear lane tracks
  for (const lx of [84, 172, 256, 340, 428]) {
    const g = ctx.createLinearGradient(lx - 26, 0, lx + 26, 0);
    g.addColorStop(0, 'rgba(10,12,18,0)');
    g.addColorStop(0.5, 'rgba(8,10,16,0.38)');
    g.addColorStop(1, 'rgba(10,12,18,0)');
    ctx.fillStyle = g;
    ctx.fillRect(lx - 26, 0, 52, 512);
  }

  // Subtle asphalt cracks
  ctx.strokeStyle = 'rgba(0,0,0,0.45)';
  ctx.lineWidth = 1.5;
  for (let k = 0; k < 8; k++) {
    ctx.beginPath();
    let x = (k * 79 + 40) % 512;
    let y = (k * 113) % 512;
    ctx.moveTo(x, y);
    for (let s = 0; s < 5; s++) {
      x += ((s + k) % 2 === 0 ? 12 : -14);
      y += 22;
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }

  addSurfaceNoise(ctx, 512, 512, 4242, 16);
  return c;
}

/**
 * Brushed armored steel & riveted titanium plate texture for vault doors, barriers, & vehicles.
 */
export function createMetalCanvasTexture(accentHex = '#00e5c3') {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  if (!ctx) return c;

  const grad = ctx.createLinearGradient(0, 0, 256, 256);
  grad.addColorStop(0, '#2c3347');
  grad.addColorStop(0.5, '#1e2434');
  grad.addColorStop(1, '#262d40');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  // Horizontal brushed steel grain lines
  ctx.fillStyle = 'rgba(255,255,255,0.03)';
  for (let y = 0; y < 256; y += 3) {
    if (y % 6 === 0) ctx.fillRect(0, y, 256, 1);
  }

  // Recessed panel seams
  ctx.strokeStyle = 'rgba(8,10,16,0.65)';
  ctx.lineWidth = 3;
  ctx.strokeRect(4, 4, 248, 248);
  ctx.beginPath();
  ctx.moveTo(0, 128); ctx.lineTo(256, 128);
  ctx.moveTo(128, 0); ctx.lineTo(128, 256);
  ctx.stroke();

  // Bevel highlight
  ctx.strokeStyle = 'rgba(255,255,255,0.09)';
  ctx.lineWidth = 1;
  ctx.strokeRect(7, 7, 242, 242);

  // Corner rivets
  const rivets = [[14, 14], [116, 14], [140, 14], [242, 14], [14, 116], [242, 116], [14, 140], [242, 140], [14, 242], [242, 242]];
  for (const [rx, ry] of rivets) {
    ctx.fillStyle = '#0d111a';
    ctx.beginPath(); ctx.arc(rx, ry, 3.2, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.28)';
    ctx.beginPath(); ctx.arc(rx - 0.8, ry - 0.8, 1.5, 0, Math.PI * 2); ctx.fill();
  }

  // Subtle technical stripe
  ctx.fillStyle = accentHex;
  ctx.globalAlpha = 0.22;
  ctx.fillRect(16, 234, 60, 4);
  ctx.globalAlpha = 1;

  addSurfaceNoise(ctx, 256, 256, 7711, 8);
  return c;
}

/**
 * Weathered reinforced concrete barrier texture with formwork seams and grime base.
 */
export function createConcreteCoverTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  if (!ctx) return c;

  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, '#6c7385');
  grad.addColorStop(0.7, '#545b6b');
  grad.addColorStop(1, '#2b2f3a');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  // Caution diagonal stripe band near bottom
  ctx.fillStyle = 'rgba(251, 191, 36, 0.72)';
  ctx.fillRect(0, 208, 256, 20);
  ctx.fillStyle = '#181a20';
  for (let x = -32; x < 288; x += 28) {
    ctx.beginPath();
    ctx.moveTo(x, 228);
    ctx.lineTo(x + 14, 228);
    ctx.lineTo(x + 26, 208);
    ctx.lineTo(x + 12, 208);
    ctx.closePath();
    ctx.fill();
  }

  // Tie-rod holes & cracks
  ctx.fillStyle = '#252932';
  for (const [hx, hy] of [[48, 64], [208, 64], [48, 148], [208, 148]]) {
    ctx.beginPath(); ctx.arc(hx, hy, 5, 0, Math.PI * 2); ctx.fill();
  }

  addSurfaceNoise(ctx, 256, 256, 3333, 18);
  return c;
}

/**
 * Industrial explosive hazard drum with red body, ribbed bands, and yellow/black chevron band.
 */
export function createHazardBarrelTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  if (!ctx) return c;

  ctx.fillStyle = '#b91c1c';
  ctx.fillRect(0, 0, 256, 256);

  // Ribbed dark steel rings
  ctx.fillStyle = '#1e222e';
  ctx.fillRect(0, 0, 256, 16);
  ctx.fillRect(0, 82, 256, 10);
  ctx.fillRect(0, 168, 256, 10);
  ctx.fillRect(0, 240, 256, 16);

  // Yellow hazard band with black chevrons
  ctx.fillStyle = '#f59e0b';
  ctx.fillRect(0, 102, 256, 52);
  ctx.fillStyle = '#11131a';
  for (let x = -40; x < 300; x += 32) {
    ctx.beginPath();
    ctx.moveTo(x, 154);
    ctx.lineTo(x + 16, 154);
    ctx.lineTo(x + 36, 102);
    ctx.lineTo(x + 20, 102);
    ctx.closePath();
    ctx.fill();
  }

  addSurfaceNoise(ctx, 256, 256, 6161, 10);
  return c;
}

/**
 * High-rise Leonida office skyscraper glass facade with lit interior office rooms.
 */
export function createFacadeTexture(primaryHex = '#ff4d8d', secondaryHex = '#00e5c3') {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 512;
  const ctx = c.getContext('2d');
  if (!ctx) return c;

  ctx.fillStyle = '#0d111e';
  ctx.fillRect(0, 0, 256, 512);

  let s = 8888;
  const cols = 8;
  const rows = 24;
  const cw = 256 / cols;
  const rh = 512 / rows;

  for (let r = 0; r < rows; r++) {
    for (let col = 0; col < cols; col++) {
      s = (s * 1664525 + 1013904223) >>> 0;
      const roll = (s >>> 24) / 255;
      const x = col * cw + 3;
      const y = r * rh + 3;
      const w = cw - 6;
      const h = rh - 6;

      if (roll > 0.68) {
        ctx.fillStyle = roll > 0.9 ? secondaryHex : roll > 0.8 ? '#fde68a' : '#93c5fd';
        ctx.globalAlpha = 0.55 + (roll - 0.68);
        ctx.fillRect(x, y, w, h);
        ctx.globalAlpha = 1;
      } else if (roll > 0.4) {
        ctx.fillStyle = '#1b243b';
        ctx.fillRect(x, y, w, h);
      } else {
        ctx.fillStyle = '#111728';
        ctx.fillRect(x, y, w, h);
      }
    }
  }

  // Architectural vertical mullions
  ctx.fillStyle = '#070912';
  for (let col = 0; col <= cols; col++) {
    ctx.fillRect(col * cw - 1, 0, 3, 512);
  }
  // Penthouse crown glow line
  ctx.fillStyle = primaryHex;
  ctx.globalAlpha = 0.7;
  ctx.fillRect(0, 6, 256, 5);
  ctx.globalAlpha = 1;
  return c;
}

/**
 * Shimmering coastal water ripple texture for Vice Causeway ocean plane.
 */
export function createWaterTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  if (!ctx) return c;

  ctx.fillStyle = '#09182e';
  ctx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 64; i++) {
    const x = (i * 67) % 256;
    const y = (i * 43) % 256;
    const len = 18 + (i % 4) * 10;
    ctx.fillStyle = i % 3 === 0 ? 'rgba(56, 189, 248, 0.16)' : 'rgba(255, 77, 141, 0.08)';
    ctx.fillRect(x, y, len, 2);
  }
  addSurfaceNoise(ctx, 256, 256, 5555, 8);
  return c;
}
