// Procedural low-poly geometry builders & procedural canvas texture generators

// Vertex format: [px, py, pz, nx, ny, nz, u, v] (8 floats per vertex)

function pushTri(arr, p0, p1, p2, n, uvs) {
  const uv = uvs || [[0, 0], [1, 0], [1, 1]];
  arr.push(
    p0[0], p0[1], p0[2], n[0], n[1], n[2], uv[0][0], uv[0][1],
    p1[0], p1[1], p1[2], n[0], n[1], n[2], uv[1][0], uv[1][1],
    p2[0], p2[1], p2[2], n[0], n[1], n[2], uv[2][0], uv[2][1]
  );
}

export function buildBoxGeometry(w = 1, h = 1, d = 1) {
  const x = w * 0.5, y = h * 0.5, z = d * 0.5;
  const v = [];
  const faces = [
    // +Z
    { n: [0, 0, 1], p: [[-x, -y, z], [x, -y, z], [x, y, z], [-x, y, z]] },
    // -Z
    { n: [0, 0, -1], p: [[x, -y, -z], [-x, -y, -z], [-x, y, -z], [x, y, -z]] },
    // +X
    { n: [1, 0, 0], p: [[x, -y, z], [x, -y, -z], [x, y, -z], [x, y, z]] },
    // -X
    { n: [-1, 0, 0], p: [[-x, -y, -z], [-x, -y, z], [-x, y, z], [-x, y, -z]] },
    // +Y
    { n: [0, 1, 0], p: [[-x, y, z], [x, y, z], [x, y, -z], [-x, y, -z]] },
    // -Y
    { n: [0, -1, 0], p: [[-x, -y, -z], [x, -y, -z], [x, -y, z], [-x, -y, z]] },
  ];
  for (const f of faces) {
    pushTri(v, f.p[0], f.p[1], f.p[2], f.n, [[0, 0], [1, 0], [1, 1]]);
    pushTri(v, f.p[0], f.p[2], f.p[3], f.n, [[0, 0], [1, 1], [0, 1]]);
  }
  return new Float32Array(v);
}

export function buildCylinderGeometry(radiusTop = 0.5, radiusBot = 0.5, height = 1, segs = 10) {
  const hy = height * 0.5;
  const v = [];
  for (let i = 0; i < segs; i++) {
    const a0 = (i / segs) * Math.PI * 2;
    const a1 = ((i + 1) / segs) * Math.PI * 2;
    const c0 = Math.cos(a0), s0 = Math.sin(a0);
    const c1 = Math.cos(a1), s1 = Math.sin(a1);
    const nx = Math.cos((a0 + a1) * 0.5);
    const nz = Math.sin((a0 + a1) * 0.5);

    const b0 = [c0 * radiusBot, -hy, s0 * radiusBot];
    const b1 = [c1 * radiusBot, -hy, s1 * radiusBot];
    const t0 = [c0 * radiusTop, hy, s0 * radiusTop];
    const t1 = [c1 * radiusTop, hy, s1 * radiusTop];

    pushTri(v, b0, b1, t1, [nx, 0, nz], [[0, 0], [1, 0], [1, 1]]);
    pushTri(v, b0, t1, t0, [nx, 0, nz], [[0, 0], [1, 1], [0, 1]]);
    if (radiusTop > 0.001) {
      pushTri(v, [0, hy, 0], t1, t0, [0, 1, 0]);
    }
    if (radiusBot > 0.001) {
      pushTri(v, [0, -hy, 0], b0, b1, [0, -1, 0]);
    }
  }
  return new Float32Array(v);
}

export function buildOctaSphereGeometry(radius = 0.5) {
  const r = radius;
  const pts = [
    [0, r, 0],
    [r, 0, 0], [0, 0, r], [-r, 0, 0], [0, 0, -r],
    [0, -r, 0],
  ];
  const tris = [
    [0, 2, 1], [0, 3, 2], [0, 4, 3], [0, 1, 4],
    [5, 1, 2], [5, 2, 3], [5, 3, 4], [5, 4, 1],
  ];
  const v = [];
  for (const [a, b, c] of tris) {
    const p0 = pts[a], p1 = pts[b], p2 = pts[c];
    const nx = (p0[0] + p1[0] + p2[0]) / 3;
    const ny = (p0[1] + p1[1] + p2[1]) / 3;
    const nz = (p0[2] + p1[2] + p2[2]) / 3;
    const len = Math.hypot(nx, ny, nz) || 1;
    pushTri(v, p0, p1, p2, [nx / len, ny / len, nz / len]);
  }
  return new Float32Array(v);
}

export function buildPlaneGeometry(w = 1, d = 1, uvTile = 1) {
  const x = w * 0.5, z = d * 0.5;
  const v = [];
  pushTri(v, [-x, 0, z], [x, 0, z], [x, 0, -z], [0, 1, 0], [[0, 0], [uvTile, 0], [uvTile, uvTile]]);
  pushTri(v, [-x, 0, z], [x, 0, -z], [-x, 0, -z], [0, 1, 0], [[0, 0], [uvTile, uvTile], [0, uvTile]]);
  return new Float32Array(v);
}

/**
 * Vision-cone fan wedge on XZ plane starting at origin pointing +Z.
 */
export function buildConeWedgeGeometry(halfAngleRad = 0.45, range = 9, segs = 12) {
  const v = [];
  for (let i = 0; i < segs; i++) {
    const a0 = -halfAngleRad + (i / segs) * halfAngleRad * 2;
    const a1 = -halfAngleRad + ((i + 1) / segs) * halfAngleRad * 2;
    const p1 = [Math.sin(a0) * range, 0.04, Math.cos(a0) * range];
    const p2 = [Math.sin(a1) * range, 0.04, Math.cos(a1) * range];
    pushTri(v, [0, 0.04, 0], p2, p1, [0, 1, 0], [[0.5, 0], [1, 1], [0, 1]]);
  }
  return new Float32Array(v);
}

/**
 * Procedural 256x256 Neon-Sunset tile & wet-puddle texture canvas.
 */
export function createFloorCanvasTexture(primaryHex = '#ff4d8d', secondaryHex = '#00e5c3') {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  if (!ctx) return c;

  ctx.fillStyle = '#0f1124';
  ctx.fillRect(0, 0, 256, 256);

  // Subtle marble/asphalt sheen spots (wet puddle highlights)
  for (let i = 0; i < 18; i++) {
    const rx = ((i * 73) % 240) + 8;
    const ry = ((i * 137) % 240) + 8;
    const rad = 18 + (i % 4) * 10;
    const grad = ctx.createRadialGradient(rx, ry, 2, rx, ry, rad);
    grad.addColorStop(0, i % 2 === 0 ? 'rgba(0,229,195,0.09)' : 'rgba(255,77,141,0.08)');
    grad.addColorStop(1, 'rgba(15,17,36,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(rx, ry, rad, 0, Math.PI * 2);
    ctx.fill();
  }

  // Tile grid lines
  ctx.strokeStyle = 'rgba(124, 92, 255, 0.28)';
  ctx.lineWidth = 2;
  for (let p = 0; p <= 256; p += 64) {
    ctx.beginPath();
    ctx.moveTo(p, 0);
    ctx.lineTo(p, 256);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, p);
    ctx.lineTo(256, p);
    ctx.stroke();
  }

  // Accent corner micro-markers
  ctx.fillStyle = secondaryHex;
  ctx.globalAlpha = 0.25;
  ctx.fillRect(2, 2, 4, 4);
  ctx.fillStyle = primaryHex;
  ctx.fillRect(128, 128, 3, 3);
  ctx.globalAlpha = 1;

  return c;
}

export function createMetalCanvasTexture(accentHex = '#00e5c3') {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  if (!ctx) return c;
  ctx.fillStyle = '#1e243d';
  ctx.fillRect(0, 0, 128, 128);
  ctx.strokeStyle = 'rgba(255,255,255,0.08)';
  ctx.lineWidth = 2;
  ctx.strokeRect(4, 4, 120, 120);
  ctx.fillStyle = accentHex;
  ctx.globalAlpha = 0.35;
  ctx.fillRect(10, 10, 108, 4);
  ctx.fillRect(10, 114, 108, 4);
  ctx.globalAlpha = 1;
  return c;
}
