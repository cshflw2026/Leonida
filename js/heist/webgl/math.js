// Fast allocation-free 3D matrix & vector math utilities for WebGL (zero DOM)

export function clamp(v, min, max) {
  return v < min ? min : v > max ? max : v;
}

export function lerp(a, b, t) {
  return a + (b - a) * t;
}

export function damp(a, b, lambda, dt) {
  return lerp(a, b, 1 - Math.exp(-lambda * dt));
}

export function mat4Create() {
  const out = new Float32Array(16);
  out[0] = 1; out[5] = 1; out[10] = 1; out[15] = 1;
  return out;
}

export function mat4Identity(out) {
  out.fill(0);
  out[0] = 1; out[5] = 1; out[10] = 1; out[15] = 1;
  return out;
}

export function mat4Perspective(out, fovRad, aspect, near, far) {
  const f = 1.0 / Math.tan(fovRad * 0.5);
  const nf = 1 / (near - far);
  out.fill(0);
  out[0] = f / Math.max(0.01, aspect);
  out[5] = f;
  out[10] = (far + near) * nf;
  out[11] = -1;
  out[14] = 2 * far * near * nf;
  return out;
}

export function mat4LookAt(out, eyeX, eyeY, eyeZ, centerX, centerY, centerZ, upX = 0, upY = 1, upZ = 0) {
  let zx = eyeX - centerX;
  let zy = eyeY - centerY;
  let zz = eyeZ - centerZ;
  let len = Math.hypot(zx, zy, zz);
  if (len < 1e-6) {
    zz = 1;
    len = 1;
  }
  zx /= len; zy /= len; zz /= len;

  let xx = upY * zz - upZ * zy;
  let xy = upZ * zx - upX * zz;
  let xz = upX * zy - upY * zx;
  len = Math.hypot(xx, xy, xz);
  if (len < 1e-6) {
    xx = 1; xy = 0; xz = 0;
  } else {
    xx /= len; xy /= len; xz /= len;
  }

  const yx = zy * xz - zz * xy;
  const yy = zz * xx - zx * xz;
  const yz = zx * xy - zy * xx;

  out[0] = xx; out[1] = yx; out[2] = zx; out[3] = 0;
  out[4] = xy; out[5] = yy; out[6] = zy; out[7] = 0;
  out[8] = xz; out[9] = yz; out[10] = zz; out[11] = 0;
  out[12] = -(xx * eyeX + xy * eyeY + xz * eyeZ);
  out[13] = -(yx * eyeX + yy * eyeY + yz * eyeZ);
  out[14] = -(zx * eyeX + zy * eyeY + zz * eyeZ);
  out[15] = 1;
  return out;
}

export function mat4Multiply(out, a, b) {
  const a00 = a[0], a01 = a[1], a02 = a[2], a03 = a[3];
  const a10 = a[4], a11 = a[5], a12 = a[6], a13 = a[7];
  const a20 = a[8], a21 = a[9], a22 = a[10], a23 = a[11];
  const a30 = a[12], a31 = a[13], a32 = a[14], a33 = a[15];

  for (let col = 0; col < 4; col++) {
    const o = col * 4;
    const b0 = b[o], b1 = b[o + 1], b2 = b[o + 2], b3 = b[o + 3];
    out[o] = a00 * b0 + a10 * b1 + a20 * b2 + a30 * b3;
    out[o + 1] = a01 * b0 + a11 * b1 + a21 * b2 + a31 * b3;
    out[o + 2] = a02 * b0 + a12 * b1 + a22 * b2 + a32 * b3;
    out[o + 3] = a03 * b0 + a13 * b1 + a23 * b2 + a33 * b3;
  }
  return out;
}

/**
 * Composes a TRS matrix (Translation -> YXZ Euler Rotation -> Scale) with zero allocation.
 */
export function mat4Compose(out, tx, ty, tz, rx, ry, rz, sx, sy, sz) {
  const cx = Math.cos(rx), sxr = Math.sin(rx);
  const cy = Math.cos(ry), syr = Math.sin(ry);
  const cz = Math.cos(rz), szr = Math.sin(rz);

  // Y * X * Z rotation
  const m00 = cy * cz + syr * sxr * szr;
  const m01 = cx * szr;
  const m02 = -syr * cz + cy * sxr * szr;

  const m10 = -cy * szr + syr * sxr * cz;
  const m11 = cx * cz;
  const m12 = syr * szr + cy * sxr * cz;

  const m20 = syr * cx;
  const m21 = -sxr;
  const m22 = cy * cx;

  out[0] = m00 * sx; out[1] = m01 * sx; out[2] = m02 * sx; out[3] = 0;
  out[4] = m10 * sy; out[5] = m11 * sy; out[6] = m12 * sy; out[7] = 0;
  out[8] = m20 * sz; out[9] = m21 * sz; out[10] = m22 * sz; out[11] = 0;
  out[12] = tx; out[13] = ty; out[14] = tz; out[15] = 1;
  return out;
}

/**
 * Builds a limb transform aligning unit-Y box/cylinder from point A to point B with thickness r.
 */
export function mat4FromSegment(out, ax, ay, az, bx, by, bz, radius) {
  const dx = bx - ax;
  const dy = by - ay;
  const dz = bz - az;
  const len = Math.max(1e-4, Math.hypot(dx, dy, dz));
  const ux = dx / len;
  const uy = dy / len;
  const uz = dz / len;

  // Pick a non-collinear ref vector
  let rx = 0, ry = 0, rz = 1;
  if (Math.abs(uz) > 0.9) {
    rx = 1; ry = 0; rz = 0;
  }

  // right = normalize(cross(up, ref))
  let xx = uy * rz - uz * ry;
  let xy = uz * rx - ux * rz;
  let xz = ux * ry - uy * rx;
  const xLen = Math.max(1e-5, Math.hypot(xx, xy, xz));
  xx /= xLen; xy /= xLen; xz /= xLen;

  // forward = cross(right, up)
  const fx = xy * uz - xz * uy;
  const fy = xz * ux - xx * uz;
  const fz = xx * uy - xy * ux;

  out[0] = xx * radius; out[1] = xy * radius; out[2] = xz * radius; out[3] = 0;
  out[4] = ux * len;    out[5] = uy * len;    out[6] = uz * len;    out[7] = 0;
  out[8] = fx * radius; out[9] = fy * radius; out[10] = fz * radius; out[11] = 0;
  out[12] = (ax + bx) * 0.5;
  out[13] = (ay + by) * 0.5;
  out[14] = (az + bz) * 0.5;
  out[15] = 1;
  return out;
}

export function hexToRgbNorm(hex, out = [1, 1, 1]) {
  if (typeof hex !== 'string' || hex.length < 7) {
    out[0] = 1; out[1] = 1; out[2] = 1;
    return out;
  }
  const n = parseInt(hex.slice(1, 7), 16);
  out[0] = ((n >> 16) & 255) / 255;
  out[1] = ((n >> 8) & 255) / 255;
  out[2] = (n & 255) / 255;
  return out;
}

export function mat4Ortho(out, left, right, bottom, top, near, far) {
  const lr = 1 / (left - right);
  const bt = 1 / (bottom - top);
  const nf = 1 / (near - far);
  out.fill(0);
  out[0] = -2 * lr;
  out[5] = -2 * bt;
  out[10] = 2 * nf;
  out[12] = (left + right) * lr;
  out[13] = (top + bottom) * bt;
  out[14] = (far + near) * nf;
  out[15] = 1;
  return out;
}

export function angleDiff(a, b) {
  let d = (b - a) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}

export function dampAngle(a, b, lambda, dt) {
  return a + angleDiff(a, b) * (1 - Math.exp(-lambda * dt));
}

/**
 * Raycasts on the XZ plane against an array of { x, z, halfW, halfD, hp? } boxes.
 * Returns closest hit distance <= maxRange.
 */
export function raycastBoxes2D(ox, oz, dx, dz, maxRange, boxes) {
  let best = maxRange;
  const invX = Math.abs(dx) > 1e-6 ? 1 / dx : 1e9;
  const invZ = Math.abs(dz) > 1e-6 ? 1 / dz : 1e9;

  for (let i = 0; i < boxes.length; i++) {
    const b = boxes[i];
    if (b.hp !== undefined && b.hp <= 0) continue;
    const minX = b.x - b.halfW;
    const maxX = b.x + b.halfW;
    const minZ = b.z - b.halfD;
    const maxZ = b.z + b.halfD;

    const tx1 = (minX - ox) * invX;
    const tx2 = (maxX - ox) * invX;
    let tmin = Math.min(tx1, tx2);
    let tmax = Math.max(tx1, tx2);

    const tz1 = (minZ - oz) * invZ;
    const tz2 = (maxZ - oz) * invZ;
    tmin = Math.max(tmin, Math.min(tz1, tz2));
    tmax = Math.min(tmax, Math.max(tz1, tz2));

    if (tmax >= Math.max(0, tmin) && tmin > 0.02 && tmin < best) {
      best = tmin;
    }
  }
  return best;
}

