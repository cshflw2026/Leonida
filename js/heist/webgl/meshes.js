// High-craft procedural 3D geometry builders & multi-surface procedural texture generators
// Vertex format: [px, py, pz, nx, ny, nz, u, v] (8 floats per vertex)

import { raycastBoxes2D } from './math.js';
import { JOINT } from '../ragdoll.js';
import { BONE_REST_OFFSETS } from './animation.js';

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
 * Builds a closed, smooth-normal lofted mesh from an array of cross-section rings.
 * Each ring has identical point count M ordered CCW around the loft forward axis.
 */
function buildLoftedMesh(rings, smooth = true) {
  const R = rings.length;
  const M = rings[0].length;
  const normAccum = Array.from({ length: R }, () =>
    Array.from({ length: M }, () => [0, 0, 0])
  );
  const quadFaces = [];

  const triNorm = (a, b, c) => {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
    const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    const nx = uy * vz - uz * vy;
    const ny = uz * vx - ux * vz;
    const nz = ux * vy - uy * vx;
    const l = Math.hypot(nx, ny, nz) || 1;
    return [nx / l, ny / l, nz / l];
  };

  for (let r = 0; r < R - 1; r++) {
    for (let i = 0; i < M; i++) {
      const ni = (i + 1) % M;
      const p00 = rings[r][i];
      const p10 = rings[r][ni];
      const p01 = rings[r + 1][i];
      const p11 = rings[r + 1][ni];
      const n1 = triNorm(p00, p10, p11);
      const n2 = triNorm(p00, p11, p01);
      quadFaces.push({ r, i, ni, p00, p10, p01, p11, n1, n2 });
      if (smooth) {
        for (let k = 0; k < 3; k++) {
          normAccum[r][i][k] += n1[k] + n2[k];
          normAccum[r][ni][k] += n1[k];
          normAccum[r + 1][ni][k] += n1[k] + n2[k];
          normAccum[r + 1][i][k] += n2[k];
        }
      }
    }
  }

  const norms = normAccum.map((ring) =>
    ring.map((n) => {
      const l = Math.hypot(n[0], n[1], n[2]) || 1;
      return [n[0] / l, n[1] / l, n[2] / l];
    })
  );

  const v = [];
  for (const f of quadFaces) {
    const u0 = f.i / M, u1 = (f.i + 1) / M;
    const v0 = f.r / (R - 1), v1 = (f.r + 1) / (R - 1);
    if (smooth) {
      const n00 = norms[f.r][f.i];
      const n10 = norms[f.r][f.ni];
      const n01 = norms[f.r + 1][f.i];
      const n11 = norms[f.r + 1][f.ni];
      pushTri(v, f.p00, f.p10, f.p11, n00, n10, n11, [[u0, v0], [u1, v0], [u1, v1]]);
      pushTri(v, f.p00, f.p11, f.p01, n00, n11, n01, [[u0, v0], [u1, v1], [u0, v1]]);
    } else {
      pushTri(v, f.p00, f.p10, f.p11, f.n1, f.n1, f.n1, [[u0, v0], [u1, v0], [u1, v1]]);
      pushTri(v, f.p00, f.p11, f.p01, f.n2, f.n2, f.n2, [[u0, v0], [u1, v1], [u0, v1]]);
    }
  }

  // Front & back end-caps
  const capRing = (ringIdx, reverse) => {
    const ring = rings[ringIdx];
    const c = [0, 0, 0];
    for (let i = 0; i < M; i++) {
      c[0] += ring[i][0]; c[1] += ring[i][1]; c[2] += ring[i][2];
    }
    c[0] /= M; c[1] /= M; c[2] /= M;
    for (let i = 0; i < M; i++) {
      const ni = (i + 1) % M;
      const a = reverse ? ring[i] : ring[ni];
      const b = reverse ? ring[ni] : ring[i];
      const n = triNorm(c, a, b);
      pushTri(v, c, a, b, n, n, n, [[0.5, 0.5], [i / M, 0], [ni / M, 0]]);
    }
  };
  capRing(0, true);
  capRing(R - 1, false);
  return new Float32Array(v);
}

/**
 * Sculpted aerodynamic sports car / interceptor chassis mesh (unit [-0.5..0.5] bounds).
 * Features flared fenders, sculpted beltline, sloped hood, and diffuser taper.
 */
export function buildCarBodyGeometry() {
  // Stations: [z, halfW, yBot, yTop, crownPinch]
  const stations = [
    [-0.50, 0.42, -0.36, 0.14, 0.88],
    [-0.46, 0.48, -0.44, 0.28, 0.90],
    [-0.28, 0.50, -0.46, 0.34, 0.88],
    [-0.08, 0.48, -0.48, 0.36, 0.90],
    [0.14, 0.49, -0.48, 0.36, 0.90],
    [0.32, 0.50, -0.46, 0.28, 0.86],
    [0.45, 0.47, -0.44, 0.12, 0.82],
    [0.50, 0.41, -0.42, -0.06, 0.78],
  ];
  const segs = 12;
  const rings = stations.map(([z, w, yB, yT, pinch]) => {
    const pts = [];
    for (let i = 0; i < segs; i++) {
      const a = (i / segs) * Math.PI * 2;
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      // Squared-oval cross-section: flat underbody, curved fenders & crowned hood
      const sx = Math.sign(ca) * Math.pow(Math.abs(ca), 0.62);
      const yMid = (yB + yT) * 0.5;
      const ySpan = (yT - yB) * 0.5;
      const sy = sa > 0 ? Math.pow(sa, 0.72) : -Math.pow(-sa, 0.42);
      const topNarrow = sa > 0.25 ? (1 - (sa - 0.25) * (1 - pinch)) : 1;
      pts.push([sx * w * topNarrow, yMid + sy * ySpan, z]);
    }
    return pts;
  });
  return buildLoftedMesh(rings, true);
}

/**
 * Curved fastback smoked-glass greenhouse cabin sitting seamlessly on carBody.
 */
export function buildCarCabinGeometry() {
  // Stations: [z, halfW, yBot, yTop]
  const stations = [
    [-0.42, 0.34, -0.46, -0.34],
    [-0.24, 0.41, -0.44, 0.28],
    [-0.06, 0.41, -0.44, 0.48],
    [0.12, 0.40, -0.44, 0.46],
    [0.36, 0.38, -0.44, -0.18],
    [0.44, 0.34, -0.44, -0.38],
  ];
  const segs = 12;
  const rings = stations.map(([z, w, yB, yT]) => {
    const pts = [];
    for (let i = 0; i < segs; i++) {
      const a = (i / segs) * Math.PI * 2;
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      const taper = sa > 0 ? 1 - sa * 0.24 : 1;
      const yMid = (yB + yT) * 0.5;
      const ySpan = (yT - yB) * 0.5;
      const sy = sa > 0 ? Math.pow(sa, 0.85) : -Math.pow(-sa, 0.45);
      pts.push([Math.sign(ca) * Math.pow(Math.abs(ca), 0.75) * w * taper, yMid + sy * ySpan, z]);
    }
    return pts;
  });
  return buildLoftedMesh(rings, true);
}

/**
 * Anatomical V-taper human torso mesh (hips -> waist -> ribcage -> broad chest -> traps/shoulders -> collar).
 */
export function buildHumanTorsoGeometry() {
  // Vertical stations [y, rx, rz, zBias]
  const stations = [
    [-0.50, 0.34, 0.25, 0.0],
    [-0.30, 0.33, 0.26, 0.01],
    [-0.06, 0.39, 0.31, 0.025],
    [0.18, 0.46, 0.34, 0.03],
    [0.36, 0.50, 0.29, 0.01],
    [0.46, 0.34, 0.22, 0.0],
    [0.50, 0.20, 0.19, 0.0],
  ];
  const segs = 16;
  const rings = stations.map(([y, rx, rz, zBias]) => {
    const pts = [];
    for (let i = 0; i < segs; i++) {
      const a = (i / segs) * Math.PI * 2;
      const ca = Math.cos(a);
      const sa = -Math.sin(a); // CCW looking down from +Y
      const x = Math.sign(ca) * Math.pow(Math.abs(ca), 0.78) * rx;
      // Subtle sternum/pec definition on front + shoulder blade flatness on back
      const chestShape = sa > 0 ? Math.pow(sa, 0.85) : -Math.pow(-sa, 0.72);
      const z = chestShape * rz + (sa > 0 ? zBias : 0);
      pts.push([x, y, z]);
    }
    return pts;
  });
  return buildLoftedMesh(rings, true);
}

/**
 * Sculpted anatomical human head mesh with jawline, chin, cheekbones, brow ridge, nose bridge, and cranium.
 */
export function buildHumanHeadGeometry() {
  // Vertical stations [y, rx, rz, zOffset, noseBoost, browBoost]
  const stations = [
    [-0.50, 0.23, 0.24, 0.01, 0.05, 0.0],
    [-0.36, 0.32, 0.36, 0.04, 0.24, 0.0],
    [-0.18, 0.39, 0.42, 0.05, 0.28, 0.0],
    [-0.02, 0.43, 0.45, 0.04, 0.32, 0.0],
    [0.12, 0.45, 0.47, 0.02, 0.14, 0.12],
    [0.26, 0.44, 0.47, 0.0, 0.02, 0.04],
    [0.40, 0.36, 0.40, -0.02, 0.0, 0.0],
    [0.48, 0.20, 0.23, -0.02, 0.0, 0.0],
    [0.50, 0.08, 0.10, -0.02, 0.0, 0.0],
  ];
  const segs = 16;
  const rings = stations.map(([y, rx, rz, zOff, noseBoost, browBoost]) => {
    const pts = [];
    for (let i = 0; i < segs; i++) {
      const a = (i / segs) * Math.PI * 2;
      const ca = Math.cos(a);
      const sa = -Math.sin(a);
      const noseRidge = sa > 0.82 ? Math.pow((sa - 0.82) / 0.18, 1.3) * noseBoost : 0;
      const brow = sa > 0.55 ? (sa - 0.55) * browBoost : 0;
      pts.push([ca * rx, y, sa * rz + zOff + noseRidge + brow]);
    }
    return pts;
  });
  return buildLoftedMesh(rings, true);
}

/**
 * Chamfered realistic tactical pistol slide/upper silhouette (beveled top edges, flat flanks).
 */
export function buildPistolSlideGeometry() {
  const stations = [
    [-0.50, 0.50, -0.50, 0.30],
    [-0.48, 0.50, -0.50, 0.32],
    [0.42, 0.50, -0.50, 0.32],
    [0.48, 0.44, -0.46, 0.26],
    [0.50, 0.38, -0.42, 0.18],
  ];
  const profile = [
    [1.0, -0.50],
    [1.0, 0.24],
    [0.72, 0.50],
    [-0.72, 0.50],
    [-1.0, 0.24],
    [-1.0, -0.50],
  ];
  const rings = stations.map(([z, w, yB, yT]) => {
    const yMid = (yB + yT) * 0.5;
    const ySpan = (yT - yB);
    return profile.map(([px, py]) => [px * w, yMid + py * ySpan, z]);
  });
  return buildLoftedMesh(rings, false);
}

/**
 * Sculpted realistic SUV / Police Interceptor body (high beltline, flared wheel arches, tailgate).
 */
export function buildSuvBodyGeometry() {
  // Stations: [z, halfW, yBot, yTop]
  const stations = [
    [-0.50, 0.45, -0.34, 0.30],
    [-0.46, 0.49, -0.44, 0.36],
    [-0.22, 0.50, -0.46, 0.40],
    [0.12, 0.50, -0.46, 0.40],
    [0.26, 0.49, -0.46, 0.34],
    [0.45, 0.47, -0.42, 0.22],
    [0.50, 0.42, -0.36, 0.04],
  ];
  const segs = 12;
  const rings = stations.map(([z, w, yB, yT]) => {
    const pts = [];
    for (let i = 0; i < segs; i++) {
      const a = (i / segs) * Math.PI * 2;
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      const sx = Math.sign(ca) * Math.pow(Math.abs(ca), 0.52);
      const yMid = (yB + yT) * 0.5;
      const ySpan = (yT - yB) * 0.5;
      const sy = sa > 0 ? Math.pow(sa, 0.62) : -Math.pow(-sa, 0.42);
      const topNarrow = sa > 0.25 ? (1 - (sa - 0.25) * 0.1) : 1;
      pts.push([sx * w * topNarrow, yMid + sy * ySpan, z]);
    }
    return pts;
  });
  return buildLoftedMesh(rings, true);
}

/**
 * Full-length SUV greenhouse cabin with sloped windshield & raked rear hatch.
 */
export function buildSuvCabinGeometry() {
  // Stations: [z, halfW, yBot, yTop]
  const stations = [
    [-0.44, 0.39, -0.46, -0.18],
    [-0.36, 0.42, -0.44, 0.46],
    [-0.08, 0.42, -0.44, 0.48],
    [0.16, 0.41, -0.44, 0.46],
    [0.35, 0.38, -0.44, -0.22],
    [0.42, 0.35, -0.44, -0.38],
  ];
  const segs = 12;
  const rings = stations.map(([z, w, yB, yT]) => {
    const pts = [];
    for (let i = 0; i < segs; i++) {
      const a = (i / segs) * Math.PI * 2;
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      const taper = sa > 0 ? 1 - sa * 0.16 : 1;
      const yMid = (yB + yT) * 0.5;
      const ySpan = (yT - yB) * 0.5;
      const sy = sa > 0 ? Math.pow(sa, 0.72) : -Math.pow(-sa, 0.45);
      pts.push([Math.sign(ca) * Math.pow(Math.abs(ca), 0.65) * w * taper, yMid + sy * ySpan, z]);
    }
    return pts;
  });
  return buildLoftedMesh(rings, true);
}

/**
 * Realistic sculpted tactical boot / leather shoe (heel counter -> arch -> rounded toe box).
 */
export function buildBootGeometry() {
  const stations = [
    [-0.50, 0.42, -0.50, 0.46],
    [-0.22, 0.46, -0.50, 0.44],
    [0.06, 0.47, -0.50, 0.24],
    [0.34, 0.46, -0.50, 0.10],
    [0.50, 0.32, -0.46, -0.14],
  ];
  const segs = 10;
  const rings = stations.map(([z, w, yB, yT]) => {
    const pts = [];
    for (let i = 0; i < segs; i++) {
      const a = (i / segs) * Math.PI * 2;
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      const sx = Math.sign(ca) * Math.pow(Math.abs(ca), 0.68);
      const yMid = (yB + yT) * 0.5;
      const ySpan = (yT - yB) * 0.5;
      const sy = sa > 0 ? Math.pow(sa, 0.75) : -Math.pow(-sa, 0.35);
      pts.push([sx * w, yMid + sy * ySpan, z]);
    }
    return pts;
  });
  return buildLoftedMesh(rings, true);
}

/**
 * Multi-lobed organic leafy canopy cluster for realistic urban street trees.
 */
export function buildFoliageClusterGeometry() {
  const v = [];
  const rings = 7;
  const segs = 12;
  for (let r = 0; r < rings; r++) {
    const phi0 = (r / rings) * Math.PI;
    const phi1 = ((r + 1) / rings) * Math.PI;
    const y0 = Math.cos(phi0), sr0 = Math.sin(phi0);
    const y1 = Math.cos(phi1), sr1 = Math.sin(phi1);
    for (let s = 0; s < segs; s++) {
      const th0 = (s / segs) * Math.PI * 2;
      const th1 = ((s + 1) / segs) * Math.PI * 2;
      const disp = (phi, th) => {
        const lobe = 1.0 + 0.16 * Math.sin(th * 3.0 + phi * 2.0) + 0.1 * Math.cos(th * 5.0 - phi * 3.0);
        return 0.5 * lobe;
      };
      const pt = (y, sr, th, phi) => {
        const rad = disp(phi, th);
        const c = Math.cos(th), sn = Math.sin(th);
        return [sr * c * rad, y * rad * 0.88, sr * sn * rad];
      };
      const nm = (y, sr, th) => {
        const c = Math.cos(th), sn = Math.sin(th);
        return [sr * c, y, sr * sn];
      };
      const p00 = pt(y0, sr0, th0, phi0);
      const p10 = pt(y0, sr0, th1, phi0);
      const p01 = pt(y1, sr1, th0, phi1);
      const p11 = pt(y1, sr1, th1, phi1);
      const n00 = nm(y0, sr0, th0);
      const n10 = nm(y0, sr0, th1);
      const n01 = nm(y1, sr1, th0);
      const n11 = nm(y1, sr1, th1);
      const u0 = s / segs, u1 = (s + 1) / segs;
      const v0 = r / rings, v1 = (r + 1) / rings;
      if (r > 0) pushTri(v, p00, p10, p11, n00, n10, n11, [[u0, v0], [u1, v0], [u1, v1]]);
      if (r < rings - 1) pushTri(v, p00, p11, p01, n00, n11, n01, [[u0, v0], [u1, v1], [u0, v1]]);
    }
  }
  return new Float32Array(v);
}

/**
 * Aerodynamic sculpted police helicopter fuselage (teardrop nose -> cabin -> tail taper).
 */
export function buildHelicopterBodyGeometry() {
  // Stations [z, rx, ry, yOffset]
  const stations = [
    [-0.50, 0.14, 0.16, 0.08],
    [-0.32, 0.34, 0.38, 0.04],
    [-0.08, 0.48, 0.48, 0.0],
    [0.18, 0.47, 0.46, -0.02],
    [0.38, 0.36, 0.34, -0.08],
    [0.50, 0.16, 0.16, -0.14],
  ];
  const segs = 14;
  const rings = stations.map(([z, rx, ry, yOff]) => {
    const pts = [];
    for (let i = 0; i < segs; i++) {
      const a = (i / segs) * Math.PI * 2;
      pts.push([Math.cos(a) * rx, Math.sin(a) * ry + yOff, z]);
    }
    return pts;
  });
  return buildLoftedMesh(rings, true);
}

/**
 * Gracefully arched feathery palm frond curving out along +Z with drooping tip.
 */
export function buildPalmFrondGeometry() {
  const v = [];
  const segs = 6;
  const zPts = [0.0, 0.2, 0.42, 0.64, 0.84, 1.0];
  const yPts = [0.0, 0.14, 0.18, 0.1, -0.08, -0.3];
  const wPts = [0.08, 0.34, 0.48, 0.42, 0.26, 0.04];

  for (let i = 0; i < segs - 1; i++) {
    const z0 = zPts[i], z1 = zPts[i + 1];
    const y0 = yPts[i], y1 = yPts[i + 1];
    const w0 = wPts[i], w1 = wPts[i + 1];
    const dy = y1 - y0, dz = z1 - z0;
    const len = Math.hypot(dy, dz) || 1;
    const n = [0, dz / len, -dy / len];
    // Left & right drooping leaf wings
    const c0 = [0, y0 + 0.03, z0];
    const c1 = [0, y1 + 0.03, z1];
    const l0 = [-w0, y0 - 0.04, z0];
    const l1 = [-w1, y1 - 0.04, z1];
    const r0 = [w0, y0 - 0.04, z0];
    const r1 = [w1, y1 - 0.04, z1];
    pushTri(v, c0, l0, l1, n, n, n);
    pushTri(v, c0, l1, c1, n, n, n);
    pushTri(v, c0, r1, r0, n, n, n);
    pushTri(v, c0, c1, r1, n, n, n);
  }
  return new Float32Array(v);
}

/**
 * Authentic sloped concrete highway Jersey barrier profile extruded along X.
 */
export function buildJerseyBarrierGeometry() {
  // 2D cross-section in YZ plane (CCW around +X): wide foot -> 55° slope -> narrow top -> back slope
  const profileYZ = [
    [-0.50, -0.50],
    [-0.50, 0.50],
    [-0.36, 0.50],
    [-0.22, 0.28],
    [0.50, 0.18],
    [0.50, -0.18],
    [-0.22, -0.28],
    [-0.36, -0.50],
  ];
  // Extrude from x = -0.5 to x = +0.5 (order flipped so X loft faces outward)
  const rings = [
    profileYZ.map(([y, z]) => [0.5, y, z]),
    profileYZ.map(([y, z]) => [-0.5, y, z]),
  ];
  return buildLoftedMesh(rings, false);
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

  ctx.fillStyle = '#1b1f29';
  ctx.fillRect(0, 0, 512, 512);

  // Subtle architectural slate & travertine stone slab checkerboard
  for (let ty = 0; ty < 4; ty++) {
    for (let tx = 0; tx < 4; tx++) {
      const shade = (tx + ty) % 2 === 0 ? '#232834' : '#1b1f29';
      ctx.fillStyle = shade;
      ctx.fillRect(tx * 128 + 2, ty * 128 + 2, 124, 124);

      const grad = ctx.createLinearGradient(tx * 128, ty * 128, (tx + 1) * 128, (ty + 1) * 128);
      grad.addColorStop(0, 'rgba(255,255,255,0.035)');
      grad.addColorStop(0.5, 'rgba(255,255,255,0.0)');
      grad.addColorStop(1, 'rgba(0,0,0,0.14)');
      ctx.fillStyle = grad;
      ctx.fillRect(tx * 128 + 2, ty * 128 + 2, 124, 124);
    }
  }

  // Fine natural stone veins
  ctx.lineWidth = 1.2;
  for (let v = 0; v < 18; v++) {
    ctx.strokeStyle = v % 3 === 0 ? 'rgba(226, 214, 195, 0.06)' : 'rgba(255, 255, 255, 0.035)';
    ctx.beginPath();
    let x = (v * 97) % 512;
    let y = (v * 53) % 512;
    ctx.moveTo(x, y);
    for (let s = 0; s < 6; s++) {
      x += Math.sin(v * 2.1 + s) * 32 + 18;
      y += Math.cos(v * 1.4 + s * 0.9) * 24 + 12;
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }

  // Mortar grout seams & subtle brass architectural inlay
  ctx.strokeStyle = '#0e1118';
  ctx.lineWidth = 3;
  for (let p = 0; p <= 512; p += 128) {
    ctx.beginPath(); ctx.moveTo(p, 0); ctx.lineTo(p, 512); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, p); ctx.lineTo(512, p); ctx.stroke();
  }
  ctx.strokeStyle = '#b4945a';
  ctx.globalAlpha = 0.08;
  ctx.lineWidth = 1;
  ctx.strokeRect(6, 6, 500, 500);
  ctx.globalAlpha = 1;

  addSurfaceNoise(ctx, 512, 512, 9101, 8);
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

  ctx.fillStyle = '#1b1e25';
  ctx.fillRect(0, 0, 512, 512);

  // Subtle darker tire-wear lane tracks
  for (const lx of [84, 172, 256, 340, 428]) {
    const g = ctx.createLinearGradient(lx - 26, 0, lx + 26, 0);
    g.addColorStop(0, 'rgba(10,12,16,0)');
    g.addColorStop(0.5, 'rgba(7,9,13,0.42)');
    g.addColorStop(1, 'rgba(10,12,16,0)');
    ctx.fillStyle = g;
    ctx.fillRect(lx - 26, 0, 52, 512);
  }

  // Fine mineral aggregate speckles
  let s = 31337;
  for (let i = 0; i < 1400; i++) {
    s = (s * 1664525 + 1013904223) >>> 0;
    const ax = (s >>> 16) & 511;
    const ay = (s >>> 7) & 511;
    ctx.fillStyle = (i % 3 === 0) ? 'rgba(200,206,216,0.06)' : 'rgba(8,10,14,0.16)';
    ctx.fillRect(ax, ay, 2, 2);
  }

  // Hairline tarmac tar-sealed cracks
  ctx.strokeStyle = 'rgba(5,7,10,0.55)';
  ctx.lineWidth = 1.4;
  for (let k = 0; k < 8; k++) {
    ctx.beginPath();
    let x = (k * 79 + 40) % 512;
    let y = (k * 113) % 512;
    ctx.moveTo(x, y);
    for (let st = 0; st < 5; st++) {
      x += ((st + k) % 2 === 0 ? 12 : -14);
      y += 22;
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }

  addSurfaceNoise(ctx, 512, 512, 4242, 18);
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
  grad.addColorStop(0, '#727885');
  grad.addColorStop(0.65, '#595f6c');
  grad.addColorStop(1, '#31353e');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  // Cast-concrete formwork panel bevel seams
  ctx.strokeStyle = 'rgba(18, 20, 26, 0.45)';
  ctx.lineWidth = 2;
  ctx.strokeRect(4, 4, 248, 248);
  ctx.beginPath();
  ctx.moveTo(128, 0); ctx.lineTo(128, 256);
  ctx.moveTo(0, 128); ctx.lineTo(256, 128);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(130, 0); ctx.lineTo(130, 256);
  ctx.moveTo(0, 130); ctx.lineTo(256, 130);
  ctx.stroke();

  // Subtle ground moisture & grime streaks along bottom edge
  for (let gx = 12; gx < 248; gx += 32) {
    const gr = ctx.createLinearGradient(gx, 180, gx, 256);
    gr.addColorStop(0, 'rgba(18, 20, 26, 0)');
    gr.addColorStop(1, 'rgba(18, 20, 26, 0.42)');
    ctx.fillStyle = gr;
    ctx.fillRect(gx, 180, 14, 76);
  }

  // Tie-rod recess holes & subtle hairline stress fractures
  ctx.fillStyle = '#252932';
  for (const [hx, hy] of [[48, 64], [208, 64], [48, 178], [208, 178]]) {
    ctx.beginPath(); ctx.arc(hx, hy, 4.5, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.35)';
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(hx, hy); ctx.lineTo(hx + 10, hy + 14); ctx.stroke();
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

/**
 * Rich mahogany / walnut architectural wood plank texture for bank counters & executive trim.
 */
export function createWoodTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  if (!ctx) return c;

  const grad = ctx.createLinearGradient(0, 0, 256, 0);
  grad.addColorStop(0, '#5a3520');
  grad.addColorStop(0.5, '#4b2a18');
  grad.addColorStop(1, '#58321e');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  // Wood grain fibers & growth streaks
  for (let i = 0; i < 42; i++) {
    const y = (i * 6.2) % 256;
    ctx.strokeStyle = i % 2 === 0 ? 'rgba(28, 14, 7, 0.28)' : 'rgba(138, 86, 52, 0.16)';
    ctx.lineWidth = 1 + (i % 3) * 0.7;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.bezierCurveTo(84, y + Math.sin(i) * 5, 172, y - Math.cos(i) * 5, 256, y);
    ctx.stroke();
  }

  // Plank joints
  ctx.strokeStyle = 'rgba(16, 8, 4, 0.65)';
  ctx.lineWidth = 2;
  for (const py of [64, 128, 192]) {
    ctx.beginPath(); ctx.moveTo(0, py); ctx.lineTo(256, py); ctx.stroke();
  }

  addSurfaceNoise(ctx, 256, 256, 2408, 7);
  return c;
}

/**
 * Cream & warm-grey veined architectural marble texture for bank columns, floors, and portico steps.
 */
export function createMarbleTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  if (!ctx) return c;

  const grad = ctx.createLinearGradient(0, 0, 256, 256);
  grad.addColorStop(0, '#dcd7ce');
  grad.addColorStop(0.5, '#cfc9be');
  grad.addColorStop(1, '#d8d2c7');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  // Subtle mineral veins
  for (let v = 0; v < 14; v++) {
    ctx.strokeStyle = v % 3 === 0 ? 'rgba(90, 86, 80, 0.22)' : 'rgba(255, 255, 255, 0.35)';
    ctx.lineWidth = v % 3 === 0 ? 1.5 : 1.0;
    ctx.beginPath();
    let x = (v * 57) % 256;
    let y = (v * 31) % 256;
    ctx.moveTo(x, y);
    for (let s = 0; s < 5; s++) {
      x += Math.sin(v + s * 1.3) * 26 + 18;
      y += Math.cos(v * 0.8 + s) * 22 + 12;
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }

  // Slab bevel lines
  ctx.strokeStyle = 'rgba(72, 68, 62, 0.38)';
  ctx.lineWidth = 2;
  ctx.strokeRect(2, 2, 252, 252);
  ctx.beginPath();
  ctx.moveTo(128, 0); ctx.lineTo(128, 256);
  ctx.moveTo(0, 128); ctx.lineTo(256, 128);
  ctx.stroke();

  addSurfaceNoise(ctx, 256, 256, 5150, 5);
  return c;
}

/**
 * Ballistic ripstop kevlar weave texture for tactical vests, body armor, and rig packs.
 */
export function createKevlarTexture() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  if (!ctx) return c;

  ctx.fillStyle = '#252b37';
  ctx.fillRect(0, 0, 128, 128);

  for (let y = 0; y < 128; y += 8) {
    for (let x = 0; x < 128; x += 8) {
      const even = ((x + y) / 8) % 2 === 0;
      ctx.fillStyle = even ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.14)';
      ctx.fillRect(x + 1, y + 1, 6, 6);
    }
  }

  // MOLLE tactical webbing rows
  ctx.fillStyle = 'rgba(10, 13, 18, 0.42)';
  for (let y = 16; y < 128; y += 24) {
    ctx.fillRect(0, y, 128, 6);
  }

  addSurfaceNoise(ctx, 128, 128, 8282, 8);
  return c;
}

/**
 * Weathered cobblestone & granite plaza pavers matching realistic European/urban courtyards.
 */
export function createCobblestoneTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');
  if (!ctx) return c;

  ctx.fillStyle = '#5c5852';
  ctx.fillRect(0, 0, 512, 512);

  const rows = 16;
  const cols = 10;
  const rh = 512 / rows;
  const cw = 512 / cols;
  let s = 4421;
  for (let r = 0; r < rows; r++) {
    const offset = (r % 2) * (cw * 0.5);
    for (let col = -1; col <= cols; col++) {
      s = (s * 1664525 + 1013904223) >>> 0;
      const shade = 128 + (((s >>> 24) & 31) - 16);
      const warm = ((s >>> 18) & 7) - 3;
      const x = col * cw + offset + 2;
      const y = r * rh + 2;
      const w = cw - 4;
      const h = rh - 4;
      ctx.fillStyle = `rgb(${shade + warm + 8}, ${shade + 4}, ${shade - warm - 2})`;
      ctx.fillRect(x, y, w, h);
      // Top bevel light & bottom mortar shadow
      ctx.fillStyle = 'rgba(255,255,255,0.12)';
      ctx.fillRect(x, y, w, 2);
      ctx.fillStyle = 'rgba(0,0,0,0.22)';
      ctx.fillRect(x, y + h - 2, w, 2);
    }
  }
  addSurfaceNoise(ctx, 512, 512, 3311, 14);
  return c;
}

/**
 * Multi-story terracotta brick urban townhouse facade with tall arched dark windows, mullions, white sills & stone trim.
 */
export function createBrickFacadeTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');
  if (!ctx) return c;

  ctx.fillStyle = '#8b5e4b';
  ctx.fillRect(0, 0, 512, 512);

  // Subtle brick courses
  let s = 7171;
  const brickH = 8;
  const brickW = 24;
  for (let y = 0; y < 512; y += brickH) {
    const off = ((y / brickH) % 2) * 12;
    ctx.fillStyle = 'rgba(42, 26, 20, 0.25)';
    ctx.fillRect(0, y, 512, 1);
    for (let x = -12; x < 512; x += brickW) {
      s = (s * 1664525 + 1013904223) >>> 0;
      const v = (((s >>> 24) & 31) - 16);
      ctx.fillStyle = `rgb(${144 + v}, ${95 + Math.round(v * 0.7)}, ${74 + Math.round(v * 0.5)})`;
      ctx.fillRect(x + off + 1, y + 1, brickW - 2, brickH - 1);
    }
  }

  // Stone cornice bands between floors
  for (const cy of [0, 128, 344]) {
    ctx.fillStyle = '#cfc7bc';
    ctx.fillRect(0, cy, 512, 14);
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    ctx.fillRect(0, cy + 14, 512, 4);
  }

  // Ground stone plinth
  ctx.fillStyle = '#8e887f';
  ctx.fillRect(0, 348, 512, 164);

  // 3 stories x 4 tall recessed arched windows with mullions & white stone sills
  const cols = 4;
  const winRows = [
    { y: 26, h: 78 },
    { y: 164, h: 122 },
    { y: 374, h: 108 },
  ];
  for (const row of winRows) {
    for (let i = 0; i < cols; i++) {
      const wx = 34 + i * 124;
      const ww = 66;
      // Dark stone arch/lintel surround
      ctx.fillStyle = '#6f655c';
      ctx.fillRect(wx - 6, row.y - 8, ww + 12, row.h + 10);
      // Glass reflection gradient
      const g = ctx.createLinearGradient(wx, row.y, wx, row.y + row.h);
      g.addColorStop(0, '#1e2833');
      g.addColorStop(0.55, '#2b3847');
      g.addColorStop(1, '#141c24');
      ctx.fillStyle = g;
      ctx.fillRect(wx, row.y, ww, row.h);
      // Window frame mullions
      ctx.fillStyle = '#d4cec4';
      ctx.fillRect(wx + ww * 0.5 - 2, row.y, 4, row.h);
      ctx.fillRect(wx, row.y + row.h * 0.45, ww, 4);
      // White stone sill
      ctx.fillStyle = '#e7e2d8';
      ctx.fillRect(wx - 8, row.y + row.h, ww + 16, 8);
    }
  }
  addSurfaceNoise(ctx, 512, 512, 9123, 9);
  return c;
}

/**
 * Pale mint/cream urban multi-story building facade with dark window bays & storefront ground floor.
 */
export function createPlasterFacadeTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');
  if (!ctx) return c;

  ctx.fillStyle = '#cfe0d8';
  ctx.fillRect(0, 0, 512, 512);

  // Horizontal slab trim lines
  for (const y of [12, 128, 246, 366]) {
    ctx.fillStyle = '#9bb0a7';
    ctx.fillRect(0, y, 512, 8);
    ctx.fillStyle = 'rgba(0,0,0,0.16)';
    ctx.fillRect(0, y + 8, 512, 3);
  }

  // 3 Upper floors of dark glass office/apartment windows
  for (const fy of [34, 152, 270]) {
    for (let i = 0; i < 4; i++) {
      const wx = 26 + i * 122;
      const ww = 76;
      const wh = 68;
      ctx.fillStyle = '#53625d';
      ctx.fillRect(wx - 4, fy - 4, ww + 8, wh + 8);
      const g = ctx.createLinearGradient(wx, fy, wx, fy + wh);
      g.addColorStop(0, '#202c36');
      g.addColorStop(0.5, '#334452');
      g.addColorStop(1, '#19222a');
      ctx.fillStyle = g;
      ctx.fillRect(wx, fy, ww, wh);
      ctx.fillStyle = '#a3b3ad';
      ctx.fillRect(wx + ww * 0.5 - 2, fy, 4, wh);
      ctx.fillStyle = '#dbe6e1';
      ctx.fillRect(wx - 6, fy + wh, ww + 12, 6);
    }
  }

  // Ground-floor dark commercial storefront bays
  ctx.fillStyle = '#333b39';
  ctx.fillRect(0, 377, 512, 135);
  for (let i = 0; i < 3; i++) {
    const sx = 24 + i * 164;
    ctx.fillStyle = '#192128';
    ctx.fillRect(sx, 395, 136, 102);
    ctx.fillStyle = '#cbd5e1';
    ctx.fillRect(sx + 66, 395, 4, 102);
    ctx.fillRect(sx, 393, 136, 5);
  }
  addSurfaceNoise(ctx, 512, 512, 7456, 8);
  return c;
}

/**
 * Crisp black-and-white Police Interceptor door/roof livery texture ("POLICE 729" + yellow/black chevron trim).
 */
export function createPoliceLiveryTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const ctx = c.getContext('2d');
  if (!ctx) return c;

  // White cruiser door panel base
  ctx.fillStyle = '#f4f6f8';
  ctx.fillRect(0, 0, 512, 256);

  // Upper & lower jet-black rocker border
  ctx.fillStyle = '#111419';
  ctx.fillRect(0, 0, 512, 26);
  ctx.fillRect(0, 210, 512, 46);

  // Diagonal yellow/black high-visibility police striping along lower edge
  ctx.fillStyle = '#facc15';
  ctx.fillRect(0, 178, 512, 32);
  ctx.fillStyle = '#111419';
  for (let x = -40; x < 540; x += 40) {
    ctx.beginPath();
    ctx.moveTo(x, 210);
    ctx.lineTo(x + 20, 210);
    ctx.lineTo(x + 36, 178);
    ctx.lineTo(x + 16, 178);
    ctx.closePath();
    ctx.fill();
  }

  // Bold "POLICE" door lettering + unit number
  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 64px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('POLICE', 256, 102);
  ctx.font = 'bold 26px sans-serif';
  ctx.fillText('729', 64, 152);
  ctx.fillText('729', 448, 152);

  // Subtle door handle & panel seam
  ctx.strokeStyle = 'rgba(15,23,42,0.35)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(256, 26); ctx.lineTo(256, 210);
  ctx.stroke();
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(190, 48, 36, 12);
  ctx.fillRect(420, 48, 36, 12);
  return c;
}

/**
 * Woven uniform / tactical shirt fabric with collar seam, buttons, breast pockets & woven texture.
 */
export function createUniformTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  if (!ctx) return c;

  ctx.fillStyle = '#e5e7eb';
  ctx.fillRect(0, 0, 256, 256);

  // Subtle cloth twill lines
  ctx.fillStyle = 'rgba(0,0,0,0.05)';
  for (let y = 0; y < 256; y += 4) {
    ctx.fillRect(0, y, 256, 1);
  }
  // Center shirt placket & pocket outlines
  ctx.fillStyle = 'rgba(0,0,0,0.16)';
  ctx.fillRect(122, 0, 12, 256);
  ctx.strokeStyle = 'rgba(0,0,0,0.22)';
  ctx.lineWidth = 2;
  ctx.strokeRect(42, 72, 54, 62);
  ctx.strokeRect(160, 72, 54, 62);
  for (let by = 24; by < 230; by += 36) {
    ctx.fillStyle = '#1f2937';
    ctx.beginPath(); ctx.arc(128, by, 3, 0, Math.PI * 2); ctx.fill();
  }
  addSurfaceNoise(ctx, 256, 256, 2109, 9);
  return c;
}

/**
 * Woven denim / BDU tactical trouser fabric with vertical side seam & knee reinforcement grain.
 */
export function createPantsTexture() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  if (!ctx) return c;

  ctx.fillStyle = '#e2e8f0';
  ctx.fillRect(0, 0, 128, 128);
  ctx.fillStyle = 'rgba(0,0,0,0.06)';
  for (let i = -128; i < 256; i += 6) {
    ctx.fillRect(i, 0, 2, 128);
  }
  ctx.fillStyle = 'rgba(0,0,0,0.14)';
  ctx.fillRect(62, 0, 4, 128);
  addSurfaceNoise(ctx, 128, 128, 6021, 10);
  return c;
}

/**
 * Subtle natural human skin subsurface & micro-pore texture (eliminates plastic toy sheen).
 */
export function createSkinTexture() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  if (!ctx) return c;

  const g = ctx.createLinearGradient(0, 0, 0, 128);
  g.addColorStop(0, '#fff7f2');
  g.addColorStop(0.5, '#fae9df');
  g.addColorStop(1, '#ecd3c5');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  addSurfaceNoise(ctx, 128, 128, 1984, 7);
  return c;
}

/**
 * Parkerized anodized gunmetal with crisp slide serrations & brushed metallic grain.
 */
export function createGunmetalTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  if (!ctx) return c;

  const g = ctx.createLinearGradient(0, 0, 256, 256);
  g.addColorStop(0, '#4b5563');
  g.addColorStop(0.5, '#374151');
  g.addColorStop(1, '#1f2937');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);

  // Slide serration grooves on rear section
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  for (let x = 16; x < 84; x += 8) {
    ctx.fillRect(x, 0, 3, 256);
  }
  addSurfaceNoise(ctx, 256, 256, 5502, 10);
  return c;
}

/**
 * Furrowed oak/plane street tree bark texture.
 */
export function createTreeBarkTexture() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 256;
  const ctx = c.getContext('2d');
  if (!ctx) return c;

  ctx.fillStyle = '#5c4636';
  ctx.fillRect(0, 0, 128, 256);
  for (let x = 0; x < 128; x += 6) {
    ctx.fillStyle = x % 12 === 0 ? 'rgba(30, 20, 12, 0.45)' : 'rgba(130, 104, 82, 0.25)';
    ctx.fillRect(x, 0, 3, 256);
  }
  addSurfaceNoise(ctx, 128, 256, 3090, 18);
  return c;
}

/**
 * Dense mottled green deciduous leaf canopy texture.
 */
export function createFoliageTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  if (!ctx) return c;

  ctx.fillStyle = '#2d5a27';
  ctx.fillRect(0, 0, 256, 256);
  let s = 4812;
  for (let i = 0; i < 650; i++) {
    s = (s * 1664525 + 1013904223) >>> 0;
    const x = (s >>> 16) & 255;
    const y = (s >>> 7) & 255;
    const roll = (s >>> 24) & 3;
    ctx.fillStyle = roll === 0 ? '#4d8c3a' : roll === 1 ? '#1e421b' : roll === 2 ? '#3c732e' : '#65a347';
    ctx.beginPath();
    ctx.ellipse(x, y, 7, 4, (i % 6) * 0.5, 0, Math.PI * 2);
    ctx.fill();
  }
  addSurfaceNoise(ctx, 256, 256, 7771, 10);
  return c;
}

/**
 * UV-aligned realistic adult human face texture for buildHumanHeadGeometry
 * (canvas mapped with UNPACK_FLIP_Y_WEBGL=true: front face at u=0.75 / x=192, eyes at v=0.5 / y=128).
 */
export function createFaceTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  if (!ctx) return c;

  // Base neutral skin tone (multiplied by character's skinColor uniform)
  const baseGrad = ctx.createLinearGradient(0, 0, 0, 256);
  baseGrad.addColorStop(0, '#f3e5dc');
  baseGrad.addColorStop(0.55, '#ffffff');
  baseGrad.addColorStop(1, '#dfc9bc');
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, 256, 256);

  // Subtle jaw/neck stubble & cheekbone contour around front center (cx = 192)
  const cx = 192;
  const beardGrad = ctx.createRadialGradient(cx, 222, 12, cx, 214, 52);
  beardGrad.addColorStop(0, 'rgba(38, 28, 22, 0.24)');
  beardGrad.addColorStop(1, 'rgba(38, 28, 22, 0)');
  ctx.fillStyle = beardGrad;
  ctx.fillRect(130, 165, 124, 91);

  // Soft side-cheekbone shading & temple shadow
  for (const s of [-1, 1]) {
    const ch = ctx.createRadialGradient(cx + s * 28, 152, 4, cx + s * 28, 152, 26);
    ch.addColorStop(0, 'rgba(130, 88, 72, 0.14)');
    ch.addColorStop(1, 'rgba(130, 88, 72, 0)');
    ctx.fillStyle = ch;
    ctx.fillRect(cx + s * 28 - 28, 124, 56, 56);
  }

  // Hairline / scalp shading on back & top (u=0.05..0.48 is back of head)
  ctx.fillStyle = 'rgba(28, 22, 18, 0.35)';
  ctx.fillRect(16, 0, 118, 165);
  ctx.fillRect(0, 0, 256, 76);

  // Recessed orbital eye sockets + natural sclera + dark iris + eyebrows at y=126..134
  for (const s of [-1, 1]) {
    const ex = cx + s * 16;
    const ey = 132;
    const sock = ctx.createRadialGradient(ex, ey, 2, ex, ey, 14);
    sock.addColorStop(0, 'rgba(72, 46, 36, 0.34)');
    sock.addColorStop(1, 'rgba(72, 46, 36, 0)');
    ctx.fillStyle = sock;
    ctx.fillRect(ex - 16, ey - 14, 32, 28);

    // Eyebrow
    ctx.fillStyle = 'rgba(32, 24, 18, 0.72)';
    ctx.beginPath();
    ctx.ellipse(ex, ey - 9, 9, 2.2, s * -0.08, 0, Math.PI * 2);
    ctx.fill();

    // Almond eye opening (subtle, non-cartoon)
    ctx.fillStyle = '#e8e5e0';
    ctx.beginPath();
    ctx.ellipse(ex, ey, 6.2, 2.8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#2b241d';
    ctx.beginPath();
    ctx.arc(ex, ey, 2.5, 0, Math.PI * 2);
    ctx.fill();
    // Upper eyelid crease
    ctx.strokeStyle = 'rgba(40, 26, 20, 0.65)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(ex, ey + 1, 6.4, Math.PI * 1.15, Math.PI * 1.85);
    ctx.stroke();
  }

  // Nose bridge highlight & under-nose nostril shadow (y=136..170)
  const noseShadow = ctx.createRadialGradient(cx, 170, 2, cx, 170, 12);
  noseShadow.addColorStop(0, 'rgba(74, 46, 36, 0.32)');
  noseShadow.addColorStop(1, 'rgba(74, 46, 36, 0)');
  ctx.fillStyle = noseShadow;
  ctx.fillRect(cx - 14, 158, 28, 24);
  ctx.fillStyle = 'rgba(255, 250, 246, 0.22)';
  ctx.fillRect(cx - 2, 134, 4, 30);

  // Natural muted lips & mouth crease (y=194)
  ctx.fillStyle = 'rgba(138, 76, 68, 0.42)';
  ctx.beginPath();
  ctx.ellipse(cx, 195, 11, 3.4, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(65, 32, 28, 0.55)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(cx - 10, 195);
  ctx.lineTo(cx + 10, 195);
  ctx.stroke();

  addSurfaceNoise(ctx, 256, 256, 4912, 7);
  return c;
}

/**
 * Forearm skin texture with subtle wrist tendon & micro-hair shading.
 */
export function createArmSkinTexture() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  if (!ctx) return c;

  const g = ctx.createLinearGradient(0, 0, 128, 0);
  g.addColorStop(0, '#ebd3c3');
  g.addColorStop(0.5, '#ffffff');
  g.addColorStop(1, '#e6ccba');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);

  // Subtle forearm hair/pore streaks
  ctx.fillStyle = 'rgba(64, 46, 36, 0.08)';
  for (let i = 0; i < 90; i++) {
    const x = (i * 47) % 124;
    const y = (i * 83) % 124;
    ctx.fillRect(x, y, 1, 4);
  }
  addSurfaceNoise(ctx, 128, 128, 3011, 9);
  return c;
}

/**
 * Transparent organic dark-crimson arterial blood splatter decal (zero hard geometric edge).
 */
export function createBloodDecalTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  if (!ctx) return c;

  ctx.clearRect(0, 0, 256, 256);

  // Irregular coagulated core blobs
  const blobs = [
    [128, 128, 52, 42, 0.2, 0.94],
    [108, 114, 34, 28, -0.4, 0.88],
    [146, 138, 38, 26, 0.5, 0.9],
    [118, 152, 28, 22, 0.1, 0.84],
    [150, 108, 24, 30, -0.2, 0.82],
  ];
  for (const [bx, by, rx, ry, rot, alpha] of blobs) {
    const g = ctx.createRadialGradient(bx, by, rx * 0.15, bx, by, Math.max(rx, ry));
    g.addColorStop(0, `rgba(68, 4, 8, ${alpha})`);
    g.addColorStop(0.65, `rgba(110, 10, 14, ${alpha * 0.88})`);
    g.addColorStop(1, 'rgba(90, 6, 10, 0)');
    ctx.save();
    ctx.translate(bx, by);
    ctx.rotate(rot);
    ctx.scale(1, ry / rx);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, rx, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Radial arterial spray streaks & peripheral satellite drops
  let s = 918273;
  for (let i = 0; i < 42; i++) {
    s = (s * 1664525 + 1013904223) >>> 0;
    const ang = ((s >>> 16) / 65535) * Math.PI * 2;
    const dist = 36 + ((s >>> 8) & 63) * 1.35;
    const x = 128 + Math.cos(ang) * dist;
    const y = 128 + Math.sin(ang) * dist;
    const r = 3 + ((s >>> 24) & 7);
    ctx.fillStyle = i % 3 === 0 ? 'rgba(65, 4, 8, 0.88)' : 'rgba(118, 12, 18, 0.78)';
    ctx.beginPath();
    ctx.ellipse(x, y, r * 1.6, r * 0.7, ang, 0, Math.PI * 2);
    ctx.fill();
  }
  return c;
}

/**
 * Soft volumetric crimson blood aerosol mist sprite.
 */
export function createBloodMistTexture() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  if (!ctx) return c;

  ctx.clearRect(0, 0, 128, 128);
  const puffs = [
    [64, 64, 48, 0.72],
    [52, 56, 34, 0.55],
    [76, 68, 32, 0.52],
    [62, 78, 28, 0.45],
  ];
  for (const [px, py, rad, a] of puffs) {
    const g = ctx.createRadialGradient(px, py, 2, px, py, rad);
    g.addColorStop(0, `rgba(118, 14, 18, ${a})`);
    g.addColorStop(0.55, `rgba(88, 10, 14, ${a * 0.5})`);
    g.addColorStop(1, 'rgba(60, 6, 8, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(px, py, rad, 0, Math.PI * 2);
    ctx.fill();
  }
  return c;
}

/**
 * Organic layered soot/smoke/dust puff alpha billboard texture.
 */
export function createSmokePuffTexture() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  if (!ctx) return c;

  ctx.clearRect(0, 0, 128, 128);
  const blobs = [
    [64, 64, 52, 0.78],
    [48, 58, 36, 0.58],
    [80, 58, 34, 0.55],
    [58, 78, 34, 0.52],
    [72, 46, 30, 0.48],
  ];
  for (const [bx, by, rad, a] of blobs) {
    const g = ctx.createRadialGradient(bx, by, 3, bx, by, rad);
    g.addColorStop(0, `rgba(235, 238, 242, ${a})`);
    g.addColorStop(0.55, `rgba(195, 200, 208, ${a * 0.48})`);
    g.addColorStop(1, 'rgba(150, 155, 165, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(bx, by, rad, 0, Math.PI * 2);
    ctx.fill();
  }
  return c;
}

/**
 * High-detail multi-spoke alloy rim & rubber tire face texture for vehicle wheels.
 */
export function createAlloyWheelTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  if (!ctx) return c;

  ctx.fillStyle = '#14171d';
  ctx.fillRect(0, 0, 256, 256);

  // Outer rubber tire sidewall
  const tireGrad = ctx.createRadialGradient(128, 128, 76, 128, 128, 126);
  tireGrad.addColorStop(0, '#101318');
  tireGrad.addColorStop(0.5, '#1d222b');
  tireGrad.addColorStop(1, '#0e1116');
  ctx.fillStyle = tireGrad;
  ctx.beginPath();
  ctx.arc(128, 128, 126, 0, Math.PI * 2);
  ctx.fill();

  // Dark brake rotor background behind wheel spokes
  ctx.fillStyle = '#2b323d';
  ctx.beginPath();
  ctx.arc(128, 128, 86, 0, Math.PI * 2);
  ctx.fill();

  // Red brake caliper accent on left side
  ctx.fillStyle = '#991b1b';
  ctx.beginPath();
  ctx.arc(128, 128, 76, Math.PI * 0.78, Math.PI * 1.22);
  ctx.lineWidth = 14;
  ctx.strokeStyle = '#991b1b';
  ctx.stroke();

  // Brushed silver/gunmetal outer rim lip
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.arc(128, 128, 86, 0, Math.PI * 2);
  ctx.stroke();

  // 5 Y-Split Twin Alloy Spokes
  ctx.strokeStyle = '#d1d5db';
  ctx.lineWidth = 8;
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    const sx = 128 + Math.cos(a) * 24;
    const sy = 128 + Math.sin(a) * 24;
    for (const off of [-0.14, 0.14]) {
      const ex = 128 + Math.cos(a + off) * 84;
      const ey = 128 + Math.sin(a + off) * 84;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(ex, ey);
      ctx.stroke();
    }
  }

  // Center Hub & 5 Lug Nuts
  ctx.fillStyle = '#475569';
  ctx.beginPath();
  ctx.arc(128, 128, 25, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#0f172a';
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + 0.3;
    ctx.beginPath();
    ctx.arc(128 + Math.cos(a) * 14, 128 + Math.sin(a) * 14, 3.2, 0, Math.PI * 2);
    ctx.fill();
  }
  return c;
}

/**
 * Interstate directional overhead highway gantry sign texture ("I-95 SOUTH / DOWNTOWN / BAYSIDE").
 */
export function createHighwaySignTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 128;
  const ctx = c.getContext('2d');
  if (!ctx) return c;

  ctx.fillStyle = '#0d6e43';
  ctx.fillRect(0, 0, 512, 128);
  ctx.strokeStyle = '#f8fafc';
  ctx.lineWidth = 5;
  ctx.strokeRect(6, 6, 500, 116);

  // Interstate shield badge
  ctx.fillStyle = '#1d4ed8';
  ctx.fillRect(24, 22, 64, 50);
  ctx.fillStyle = '#b91c1c';
  ctx.fillRect(24, 22, 64, 14);
  ctx.strokeStyle = '#f8fafc';
  ctx.lineWidth = 2;
  ctx.strokeRect(24, 22, 64, 50);
  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 24px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('95', 56, 54);

  ctx.textAlign = 'left';
  ctx.font = 'bold 30px sans-serif';
  ctx.fillText('DOWNTOWN', 108, 46);
  ctx.font = 'bold 22px sans-serif';
  ctx.fillText('VICE BAYSIDE · EXIT 2 MI', 108, 86);

  // Downward lane arrows
  ctx.fillStyle = '#f8fafc';
  for (const ax of [436, 474]) {
    ctx.fillRect(ax - 3, 28, 6, 48);
    ctx.beginPath();
    ctx.moveTo(ax, 92);
    ctx.lineTo(ax - 12, 72);
    ctx.lineTo(ax + 12, 72);
    ctx.closePath();
    ctx.fill();
  }
  return c;
}

/**
 * Brushed stainless-steel bank safe-deposit lockbox grid wall texture.
 */
export function createVaultWallTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  if (!ctx) return c;

  ctx.fillStyle = '#646d7a';
  ctx.fillRect(0, 0, 256, 256);

  const cols = 4;
  const rows = 8;
  const cw = 256 / cols;
  const rh = 256 / rows;
  for (let r = 0; r < rows; r++) {
    for (let col = 0; col < cols; col++) {
      const x = col * cw + 3;
      const y = r * rh + 3;
      const w = cw - 6;
      const h = rh - 6;
      const g = ctx.createLinearGradient(x, y, x + w, y + h);
      g.addColorStop(0, '#9aa3b0');
      g.addColorStop(0.5, '#7c8594');
      g.addColorStop(1, '#636c7a');
      ctx.fillStyle = g;
      ctx.fillRect(x, y, w, h);
      ctx.strokeStyle = '#2c323c';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(x, y, w, h);
      // Keyholes + small plate label
      ctx.fillStyle = '#1e242c';
      ctx.fillRect(x + w - 14, y + h * 0.5 - 3, 6, 6);
      ctx.fillStyle = '#d1d5db';
      ctx.fillRect(x + 8, y + 7, 14, 4);
    }
  }
  addSurfaceNoise(ctx, 256, 256, 8080, 9);
  return c;
}

function pushSkinnedTri(arr, a, b, c) {
  arr.push(
    a[0], a[1], a[2], a[3], a[4], a[5], a[6], a[7], a[8], a[9], a[10], a[11],
    b[0], b[1], b[2], b[3], b[4], b[5], b[6], b[7], b[8], b[9], b[10], b[11],
    c[0], c[1], c[2], c[3], c[4], c[5], c[6], c[7], c[8], c[9], c[10], c[11]
  );
}

function appendSkinnedTube(out, rings, segs, closedEnds = true) {
  const R = rings.length;
  const ringVerts = [];
  for (let r = 0; r < R; r++) {
    const st = rings[r];
    const cx = st.x, cy = st.y, cz = st.z;
    // Tangent along tube axis for radial frame
    const prev = rings[Math.max(0, r - 1)];
    const next = rings[Math.min(R - 1, r + 1)];
    let tx = next.x - prev.x;
    let ty = next.y - prev.y;
    let tz = next.z - prev.z;
    const tl = Math.hypot(tx, ty, tz) || 1;
    tx /= tl; ty /= tl; tz /= tl;

    // Perpendicular ref vector
    let rx = Math.abs(tx) < 0.8 ? 1 : 0;
    let ry = 0;
    let rz = Math.abs(tx) < 0.8 ? 0 : 1;
    // U = normalize(cross(T, ref)), V = cross(U, T)
    let ux = ty * rz - tz * ry;
    let uy = tz * rx - tx * rz;
    let uz = tx * ry - ty * rx;
    const ul = Math.hypot(ux, uy, uz) || 1;
    ux /= ul; uy /= ul; uz /= ul;
    const vx = uy * tz - uz * ty;
    const vy = uz * tx - ux * tz;
    const vz = ux * ty - uy * tx;

    const pts = [];
    for (let i = 0; i < segs; i++) {
      const a = (i / segs) * Math.PI * 2;
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      const ox = ux * ca * st.rx + vx * sa * st.rz;
      const oy = uy * ca * st.rx + vy * sa * st.rz;
      const oz = uz * ca * st.rx + vz * sa * st.rz;
      const nl = Math.hypot(ox, oy, oz) || 1;
      pts.push([
        cx + ox, cy + oy, cz + oz,
        ox / nl, oy / nl, oz / nl,
        i / segs, r / Math.max(1, R - 1),
        st.b0, st.b1, st.w0, st.w1,
      ]);
    }
    ringVerts.push(pts);
  }

  for (let r = 0; r < R - 1; r++) {
    for (let i = 0; i < segs; i++) {
      const ni = (i + 1) % segs;
      const p00 = ringVerts[r][i];
      const p10 = ringVerts[r][ni];
      const p01 = ringVerts[r + 1][i];
      const p11 = ringVerts[r + 1][ni];
      pushSkinnedTri(out, p00, p10, p11);
      pushSkinnedTri(out, p00, p11, p01);
    }
  }

  if (closedEnds && R >= 2) {
    const cap = (rIdx, flip) => {
      const st = rings[rIdx];
      const rv = ringVerts[rIdx];
      const ny = flip ? -1 : 1;
      const center = [st.x, st.y, st.z, 0, ny, 0, 0.5, 0.5, st.b0, st.b1, st.w0, st.w1];
      for (let i = 0; i < segs; i++) {
        const ni = (i + 1) % segs;
        if (flip) pushSkinnedTri(out, center, rv[ni], rv[i]);
        else pushSkinnedTri(out, center, rv[i], rv[ni]);
      }
    };
    cap(0, true);
    cap(R - 1, false);
  }
}

/**
 * Builds continuous 16-bone skinned humanoid meshes (`torsoAndArms` & `legs`) in bind pose
 * aligned with `BONE_REST_OFFSETS` (12 floats per vertex: px,py,pz, nx,ny,nz, u,v, b0,b1,w0,w1).
 */
export function buildSkinnedHumanoidMesh(lod = 0) {
  const segTorso = lod === 0 ? 14 : 9;
  const segLimb = lod === 0 ? 10 : 7;

  const torsoArr = [];
  const legsArr = [];

  // 1. Sculpted anatomical torso (Pelvis -> Waist -> Ribcage -> Chest -> Neck Collar)
  const jP = BONE_REST_OFFSETS[JOINT.PELVIS];
  const jS = BONE_REST_OFFSETS[JOINT.SPINE];
  const jC = BONE_REST_OFFSETS[JOINT.CHEST];
  const jH = BONE_REST_OFFSETS[JOINT.HEAD];
  appendSkinnedTube(torsoArr, [
    { x: jP[0], y: jP[1] - 0.08, z: jP[2], rx: 0.165, rz: 0.115, b0: JOINT.PELVIS, b1: JOINT.SPINE, w0: 1.0, w1: 0.0 },
    { x: jP[0], y: jP[1] + 0.06, z: jP[2], rx: 0.162, rz: 0.118, b0: JOINT.PELVIS, b1: JOINT.SPINE, w0: 0.65, w1: 0.35 },
    { x: jS[0], y: jS[1],        z: jS[2], rx: 0.185, rz: 0.132, b0: JOINT.SPINE,  b1: JOINT.CHEST, w0: 0.78, w1: 0.22 },
    { x: jC[0], y: (jS[1] + jC[1]) * 0.5, z: jC[2] + 0.01, rx: 0.215, rz: 0.145, b0: JOINT.SPINE, b1: JOINT.CHEST, w0: 0.28, w1: 0.72 },
    { x: jC[0], y: jC[1] + 0.05, z: jC[2] + 0.01, rx: 0.235, rz: 0.138, b0: JOINT.CHEST, b1: JOINT.HEAD, w0: 0.94, w1: 0.06 },
    { x: jH[0], y: jC[1] + 0.13, z: jH[2], rx: 0.085, rz: 0.082, b0: JOINT.CHEST, b1: JOINT.HEAD, w0: 0.55, w1: 0.45 },
  ], segTorso, true);

  // 2. Left & Right Continuous Arms (Shoulder -> Bicep -> Elbow -> Forearm -> Wrist -> Glove)
  const addArm = (jSh, jEl, jWr) => {
    const pS = BONE_REST_OFFSETS[jSh];
    const pE = BONE_REST_OFFSETS[jEl];
    const pW = BONE_REST_OFFSETS[jWr];
    const mx1 = (pS[0] + pE[0]) * 0.5, my1 = (pS[1] + pE[1]) * 0.5, mz1 = (pS[2] + pE[2]) * 0.5;
    const mx2 = (pE[0] + pW[0]) * 0.5, my2 = (pE[1] + pW[1]) * 0.5, mz2 = (pE[2] + pW[2]) * 0.5;
    const dx = pW[0] - pE[0], dy = pW[1] - pE[1], dz = pW[2] - pE[2];
    const dl = Math.hypot(dx, dy, dz) || 1;
    appendSkinnedTube(torsoArr, [
      { x: pS[0], y: pS[1] + 0.02, z: pS[2], rx: 0.082, rz: 0.078, b0: JOINT.CHEST, b1: jSh, w0: 0.35, w1: 0.65 },
      { x: mx1,   y: my1,          z: mz1,   rx: 0.068, rz: 0.066, b0: jSh,         b1: jEl, w0: 0.65, w1: 0.35 },
      { x: pE[0], y: pE[1],        z: pE[2], rx: 0.058, rz: 0.058, b0: jSh,         b1: jEl, w0: 0.18, w1: 0.82 },
      { x: mx2,   y: my2,          z: mz2,   rx: 0.052, rz: 0.052, b0: jEl,         b1: jWr, w0: 0.55, w1: 0.45 },
      { x: pW[0], y: pW[1],        z: pW[2], rx: 0.044, rz: 0.046, b0: jEl,         b1: jWr, w0: 0.12, w1: 0.88 },
      { x: pW[0] + (dx / dl) * 0.08, y: pW[1] + (dy / dl) * 0.08, z: pW[2] + (dz / dl) * 0.08, rx: 0.036, rz: 0.044, b0: jWr, b1: jWr, w0: 1.0, w1: 0.0 },
    ], segLimb, true);
  };
  addArm(JOINT.L_SHOULDER, JOINT.L_ELBOW, JOINT.L_WRIST);
  addArm(JOINT.R_SHOULDER, JOINT.R_ELBOW, JOINT.R_WRIST);

  // 3. Pelvis Saddle + Left & Right Continuous Legs (Hip -> Thigh -> Knee -> Shin -> Ankle -> Boot)
  appendSkinnedTube(legsArr, [
    { x: jP[0], y: jP[1] - 0.11, z: jP[2], rx: 0.175, rz: 0.122, b0: JOINT.PELVIS, b1: JOINT.PELVIS, w0: 1.0, w1: 0.0 },
    { x: jP[0], y: jP[1] + 0.04, z: jP[2], rx: 0.172, rz: 0.120, b0: JOINT.PELVIS, b1: JOINT.SPINE,  w0: 0.9, w1: 0.1 },
  ], segTorso, true);

  const addLeg = (jHip, jKnee, jAnk) => {
    const pH = BONE_REST_OFFSETS[jHip];
    const pK = BONE_REST_OFFSETS[jKnee];
    const pA = BONE_REST_OFFSETS[jAnk];
    const mx1 = (pH[0] + pK[0]) * 0.5, my1 = (pH[1] + pK[1]) * 0.5, mz1 = (pH[2] + pK[2]) * 0.5;
    const mx2 = (pK[0] + pA[0]) * 0.5, my2 = (pK[1] + pA[1]) * 0.5, mz2 = (pK[2] + pA[2]) * 0.5;
    appendSkinnedTube(legsArr, [
      { x: pH[0], y: pH[1] + 0.04, z: pH[2], rx: 0.098, rz: 0.098, b0: JOINT.PELVIS, b1: jHip,  w0: 0.35, w1: 0.65 },
      { x: mx1,   y: my1,          z: mz1,   rx: 0.088, rz: 0.090, b0: jHip,         b1: jKnee, w0: 0.68, w1: 0.32 },
      { x: pK[0], y: pK[1],        z: pK[2], rx: 0.072, rz: 0.076, b0: jHip,         b1: jKnee, w0: 0.18, w1: 0.82 },
      { x: mx2,   y: my2,          z: mz2,   rx: 0.066, rz: 0.068, b0: jKnee,        b1: jAnk,  w0: 0.55, w1: 0.45 },
      { x: pA[0], y: pA[1],        z: pA[2], rx: 0.056, rz: 0.062, b0: jKnee,        b1: jAnk,  w0: 0.10, w1: 0.90 },
      { x: pA[0], y: pA[1] - 0.06, z: pA[2] + 0.05, rx: 0.060, rz: 0.105, b0: jAnk,   b1: jAnk,  w0: 1.0, w1: 0.0 },
    ], segLimb, true);
  };
  addLeg(JOINT.L_HIP, JOINT.L_KNEE, JOINT.L_ANKLE);
  addLeg(JOINT.R_HIP, JOINT.R_KNEE, JOINT.R_ANKLE);

  return {
    torsoAndArms: new Float32Array(torsoArr),
    legs: new Float32Array(legsArr),
  };
}




