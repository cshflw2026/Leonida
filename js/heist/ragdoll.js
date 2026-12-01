// Pure Verlet Ragdoll Physics Engine (16 joints, distance + angle constraints, AABB collision, sleep state, 12-body pool)
// ZERO DOM or WebGL access. Deterministic fixed-timestep solver with max catch-up step cap.

export const RAGDOLL_FIXED_DT = 1 / 60;
export const RAGDOLL_MAX_SUBSTEPS = 4;
export const RAGDOLL_POOL_SIZE = 12;
export const RAGDOLL_SOLVER_ITERATIONS = 5;
export const RAGDOLL_MAX_SPEED = 11.5;
export const RAGDOLL_GRAVITY = -23.5;
export const RAGDOLL_SLEEP_SPEED_THRESHOLD = 0.36;
export const RAGDOLL_SLEEP_DURATION_SEC = 0.38;

// 16 anatomical joints
export const JOINT = Object.freeze({
  PELVIS: 0,
  SPINE: 1,
  CHEST: 2,
  HEAD: 3,
  L_SHOULDER: 4,
  L_ELBOW: 5,
  L_WRIST: 6,
  R_SHOULDER: 7,
  R_ELBOW: 8,
  R_WRIST: 9,
  L_HIP: 10,
  L_KNEE: 11,
  L_ANKLE: 12,
  R_HIP: 13,
  R_KNEE: 14,
  R_ANKLE: 15,
});

export const JOINT_COUNT = 16;

// Local rest offsets relative to ground root (meters, Y-up)
const REST_OFFSETS = [
  [0.0, 0.96, 0.0],    // 0: pelvis
  [0.0, 1.18, 0.0],    // 1: spine
  [0.0, 1.44, 0.0],    // 2: chest
  [0.0, 1.72, 0.0],    // 3: head
  [-0.22, 1.43, 0.0],  // 4: lShoulder
  [-0.44, 1.18, 0.05], // 5: lElbow
  [-0.58, 0.94, 0.1],  // 6: lWrist
  [0.22, 1.43, 0.0],   // 7: rShoulder
  [0.44, 1.18, 0.05],  // 8: rElbow
  [0.58, 0.94, 0.1],   // 9: rWrist
  [-0.13, 0.92, 0.0],  // 10: lHip
  [-0.15, 0.5, 0.04],  // 11: lKnee
  [-0.15, 0.08, 0.0],  // 12: lAnkle
  [0.13, 0.92, 0.0],   // 13: rHip
  [0.15, 0.5, 0.04],   // 14: rKnee
  [0.15, 0.08, 0.0],   // 15: rAnkle
];

const JOINT_RADII = [
  0.14, 0.13, 0.15, 0.14,
  0.09, 0.075, 0.065,
  0.09, 0.075, 0.065,
  0.1, 0.085, 0.075,
  0.1, 0.085, 0.075,
];

// Primary bone sticks (rendered as articulated segments) + structural braces
export const RENDER_BONES = Object.freeze([
  [JOINT.PELVIS, JOINT.SPINE, 0.11],
  [JOINT.SPINE, JOINT.CHEST, 0.13],
  [JOINT.CHEST, JOINT.HEAD, 0.08],
  [JOINT.CHEST, JOINT.L_SHOULDER, 0.08],
  [JOINT.L_SHOULDER, JOINT.L_ELBOW, 0.065],
  [JOINT.L_ELBOW, JOINT.L_WRIST, 0.055],
  [JOINT.CHEST, JOINT.R_SHOULDER, 0.08],
  [JOINT.R_SHOULDER, JOINT.R_ELBOW, 0.065],
  [JOINT.R_ELBOW, JOINT.R_WRIST, 0.055],
  [JOINT.PELVIS, JOINT.L_HIP, 0.08],
  [JOINT.L_HIP, JOINT.L_KNEE, 0.075],
  [JOINT.L_KNEE, JOINT.L_ANKLE, 0.06],
  [JOINT.PELVIS, JOINT.R_HIP, 0.08],
  [JOINT.R_HIP, JOINT.R_KNEE, 0.075],
  [JOINT.R_KNEE, JOINT.R_ANKLE, 0.06],
]);

// Structural constraints (primary bones + torso/hip cross-braces with stiffness)
const BASE_CONSTRAINTS = (() => {
  const list = [];
  const add = (a, b, stiffness = 1.0) => {
    const dx = REST_OFFSETS[b][0] - REST_OFFSETS[a][0];
    const dy = REST_OFFSETS[b][1] - REST_OFFSETS[a][1];
    const dz = REST_OFFSETS[b][2] - REST_OFFSETS[a][2];
    list.push({ a, b, restLen: Math.hypot(dx, dy, dz), stiffness });
  };
  for (const [a, b] of RENDER_BONES) add(a, b, 1.0);
  // Cross-braces prevent ribcage/pelvis collapse
  add(JOINT.L_SHOULDER, JOINT.R_SHOULDER, 0.92);
  add(JOINT.L_HIP, JOINT.R_HIP, 0.95);
  add(JOINT.PELVIS, JOINT.CHEST, 0.85);
  add(JOINT.L_SHOULDER, JOINT.SPINE, 0.72);
  add(JOINT.R_SHOULDER, JOINT.SPINE, 0.72);
  return list;
})();

// Angular flexion limits (parent -> mid -> child) preventing unnatural hyperextension
const ANGLE_LIMITS = [
  // Spine/neck cannot fold completely onto itself
  { a: JOINT.PELVIS, b: JOINT.SPINE, c: JOINT.CHEST, minDot: 0.25 },
  { a: JOINT.SPINE, b: JOINT.CHEST, c: JOINT.HEAD, minDot: 0.15 },
  // Arms & legs min cosine (approx max ~135deg bend)
  { a: JOINT.L_SHOULDER, b: JOINT.L_ELBOW, c: JOINT.L_WRIST, minDot: -0.75 },
  { a: JOINT.R_SHOULDER, b: JOINT.R_ELBOW, c: JOINT.R_WRIST, minDot: -0.75 },
  { a: JOINT.L_HIP, b: JOINT.L_KNEE, c: JOINT.L_ANKLE, minDot: -0.72 },
  { a: JOINT.R_HIP, b: JOINT.R_KNEE, c: JOINT.R_ANKLE, minDot: -0.72 },
];

export function createRagdollBody(slotIdx) {
  return {
    slotIdx,
    active: false,
    sleeping: false,
    sleepTimer: 0,
    age: 0,
    fadeAlpha: 1,
    color: '#1b2840',
    accent: '#64748b',
    scale: 1,
    // Flat Float64Arrays for zero allocation in hot solver
    pos: new Float64Array(JOINT_COUNT * 3),
    prev: new Float64Array(JOINT_COUNT * 3),
    radii: new Float64Array(JOINT_COUNT),
    constraints: BASE_CONSTRAINTS.map((c) => ({ ...c })),
  };
}

export function initRagdollPose(body, x, y, z, yaw = 0, scale = 1, color = '#1b2840', accent = '#64748b') {
  body.active = true;
  body.sleeping = false;
  body.sleepTimer = 0;
  body.age = 0;
  body.fadeAlpha = 1;
  body.scale = scale;
  body.color = color;
  body.accent = accent;

  const cosY = Math.cos(yaw);
  const sinY = Math.sin(yaw);

  for (let i = 0; i < JOINT_COUNT; i++) {
    const ox = REST_OFFSETS[i][0] * scale;
    const oy = REST_OFFSETS[i][1] * scale;
    const oz = REST_OFFSETS[i][2] * scale;
    const wx = x + ox * cosY + oz * sinY;
    const wy = y + oy;
    const wz = z - ox * sinY + oz * cosY;
    const idx = i * 3;
    body.pos[idx] = wx;
    body.pos[idx + 1] = wy;
    body.pos[idx + 2] = wz;
    body.prev[idx] = wx;
    body.prev[idx + 1] = wy;
    body.prev[idx + 2] = wz;
    body.radii[i] = JOINT_RADII[i] * scale;
  }

  for (let i = 0; i < BASE_CONSTRAINTS.length; i++) {
    body.constraints[i].restLen = BASE_CONSTRAINTS[i].restLen * scale;
    body.constraints[i].stiffness = BASE_CONSTRAINTS[i].stiffness;
  }
}

export function applyPointImpulse(body, point, impulseVec, radius = 0.72) {
  if (!body || !body.active) return;
  body.sleeping = false;
  body.sleepTimer = 0;
  const r2 = Math.max(0.05, radius * radius);
  const dtScale = RAGDOLL_FIXED_DT;

  for (let i = 0; i < JOINT_COUNT; i++) {
    const idx = i * 3;
    const dx = body.pos[idx] - point.x;
    const dy = body.pos[idx + 1] - point.y;
    const dz = body.pos[idx + 2] - point.z;
    const d2 = dx * dx + dy * dy + dz * dz;
    // Tight localized impulse so hit limb/torso snaps realistically while feet remain grounded
    const w = d2 <= r2 ? (1.0 - d2 / r2) * 0.92 : 0.06 / (1 + d2 * 2.5);
    const vx = clampSpeed((impulseVec.x * w) * dtScale);
    const vy = clampSpeed((impulseVec.y * w) * dtScale);
    const vz = clampSpeed((impulseVec.z * w) * dtScale);
    body.prev[idx] -= vx;
    body.prev[idx + 1] -= vy;
    body.prev[idx + 2] -= vz;
  }
}

export function applyBlastImpulse(body, origin, peakImpulse = 10.5, blastRadius = 6.5) {
  if (!body || !body.active) return;
  const cx = body.pos[JOINT.PELVIS * 3];
  const cy = body.pos[JOINT.PELVIS * 3 + 1];
  const cz = body.pos[JOINT.PELVIS * 3 + 2];
  const dx = cx - origin.x;
  const dy = cy - origin.y;
  const dz = cz - origin.z;
  const dist = Math.hypot(dx, dy, dz);
  if (dist >= blastRadius) return;

  body.sleeping = false;
  body.sleepTimer = 0;
  const falloff = Math.pow(1 - dist / blastRadius, 1.65);
  const nx = dist > 0.001 ? dx / dist : 0;
  const nz = dist > 0.001 ? dz / dist : 1;

  for (let i = 0; i < JOINT_COUNT; i++) {
    const idx = i * 3;
    const mag = peakImpulse * falloff * RAGDOLL_FIXED_DT;
    body.prev[idx] -= clampSpeed(nx * mag);
    body.prev[idx + 1] -= clampSpeed((0.38 + Math.abs(dy) * 0.08) * mag);
    body.prev[idx + 2] -= clampSpeed(nz * mag);
  }
}

function clampSpeed(delta) {
  const maxStep = RAGDOLL_MAX_SPEED * RAGDOLL_FIXED_DT;
  if (delta > maxStep) return maxStep;
  if (delta < -maxStep) return -maxStep;
  return delta;
}

function resolveAABB(pos, idx, radius, box) {
  const minX = box.x - box.halfW - radius;
  const maxX = box.x + box.halfW + radius;
  const minY = (box.y || 0) - radius;
  const maxY = (box.y || 0) + box.height + radius;
  const minZ = box.z - box.halfD - radius;
  const maxZ = box.z + box.halfD + radius;

  const px = pos[idx];
  const py = pos[idx + 1];
  const pz = pos[idx + 2];

  if (px > minX && px < maxX && py > minY && py < maxY && pz > minZ && pz < maxZ) {
    const penLeft = px - minX;
    const penRight = maxX - px;
    const penTop = maxY - py;
    const penFront = pz - minZ;
    const penBack = maxZ - pz;

    let minPen = penTop;
    let axis = 0; // 0:top, 1:left, 2:right, 3:front, 4:back
    if (penLeft < minPen) { minPen = penLeft; axis = 1; }
    if (penRight < minPen) { minPen = penRight; axis = 2; }
    if (penFront < minPen) { minPen = penFront; axis = 3; }
    if (penBack < minPen) { axis = 4; }

    if (axis === 0) pos[idx + 1] = maxY;
    else if (axis === 1) pos[idx] = minX;
    else if (axis === 2) pos[idx] = maxX;
    else if (axis === 3) pos[idx + 2] = minZ;
    else pos[idx + 2] = maxZ;
    return true;
  }
  return false;
}

export function stepRagdollBody(body, dt, colliders = [], boundsHalfExtent = 26) {
  if (!body.active) return;
  body.age += dt;
  if (body.sleeping) return;

  const pos = body.pos;
  const prev = body.prev;
  const damping = 0.96;
  const gravStep = RAGDOLL_GRAVITY * dt * dt;

  // 1. Verlet integration
  for (let i = 0; i < JOINT_COUNT; i++) {
    const idx = i * 3;
    const x = pos[idx];
    const y = pos[idx + 1];
    const z = pos[idx + 2];

    const vx = clampSpeed((x - prev[idx]) * damping);
    const vy = clampSpeed((y - prev[idx + 1]) * damping);
    const vz = clampSpeed((z - prev[idx + 2]) * damping);

    prev[idx] = x;
    prev[idx + 1] = y;
    prev[idx + 2] = z;

    pos[idx] = x + vx;
    pos[idx + 1] = y + vy + gravStep;
    pos[idx + 2] = z + vz;
  }

  // 2. Iterative constraint & collision resolution
  for (let iter = 0; iter < RAGDOLL_SOLVER_ITERATIONS; iter++) {
    // Distance constraints
    for (let c = 0; c < body.constraints.length; c++) {
      const con = body.constraints[c];
      const ia = con.a * 3;
      const ib = con.b * 3;
      const dx = pos[ib] - pos[ia];
      const dy = pos[ib + 1] - pos[ia + 1];
      const dz = pos[ib + 2] - pos[ia + 2];
      const dist = Math.hypot(dx, dy, dz);
      if (dist > 1e-6) {
        const diff = ((dist - con.restLen) / dist) * 0.5 * con.stiffness;
        const ox = dx * diff;
        const oy = dy * diff;
        const oz = dz * diff;
        pos[ia] += ox;
        pos[ia + 1] += oy;
        pos[ia + 2] += oz;
        pos[ib] -= ox;
        pos[ib + 1] -= oy;
        pos[ib + 2] -= oz;
      }
    }

    // Angular limits (soft projection separating A & C when dot < minDot)
    if (iter === RAGDOLL_SOLVER_ITERATIONS - 1) {
      for (let k = 0; k < ANGLE_LIMITS.length; k++) {
        const lim = ANGLE_LIMITS[k];
        const ia = lim.a * 3;
        const ib = lim.b * 3;
        const ic = lim.c * 3;
        const v1x = pos[ib] - pos[ia];
        const v1y = pos[ib + 1] - pos[ia + 1];
        const v1z = pos[ib + 2] - pos[ia + 2];
        const v2x = pos[ic] - pos[ib];
        const v2y = pos[ic + 1] - pos[ib + 1];
        const v2z = pos[ic + 2] - pos[ib + 2];
        const l1 = Math.hypot(v1x, v1y, v1z);
        const l2 = Math.hypot(v2x, v2y, v2z);
        if (l1 > 1e-4 && l2 > 1e-4) {
          const dot = (v1x * v2x + v1y * v2y + v1z * v2z) / (l1 * l2);
          if (dot < lim.minDot) {
            const push = (lim.minDot - dot) * 0.14;
            pos[ic] += (v1x / l1) * push * l2;
            pos[ic + 1] += (v1y / l1) * push * l2;
            pos[ic + 2] += (v1z / l1) * push * l2;
          }
        }
      }
    }

    // Ground, arena bounds, & static AABB cover colliders
    for (let i = 0; i < JOINT_COUNT; i++) {
      const idx = i * 3;
      const r = body.radii[i];

      if (pos[idx + 1] < r) {
        pos[idx + 1] = r;
        // Ground asphalt friction prevents bodies sliding far after impact
        pos[idx] = prev[idx] + (pos[idx] - prev[idx]) * 0.56;
        pos[idx + 2] = prev[idx + 2] + (pos[idx + 2] - prev[idx + 2]) * 0.56;
      }

      if (pos[idx] < -boundsHalfExtent + r) pos[idx] = -boundsHalfExtent + r;
      else if (pos[idx] > boundsHalfExtent - r) pos[idx] = boundsHalfExtent - r;
      if (pos[idx + 2] < -boundsHalfExtent + r) pos[idx + 2] = -boundsHalfExtent + r;
      else if (pos[idx + 2] > boundsHalfExtent - r) pos[idx + 2] = boundsHalfExtent - r;

      for (let b = 0; b < colliders.length; b++) {
        const box = colliders[b];
        if (box.hp !== undefined && box.hp <= 0) continue;
        resolveAABB(pos, idx, r, box);
      }
    }
  }

  // 3. Sleep energy check
  let maxSpeedSq = 0;
  const invDt = 1 / dt;
  for (let i = 0; i < JOINT_COUNT; i++) {
    const idx = i * 3;
    const vx = (pos[idx] - prev[idx]) * invDt;
    const vy = (pos[idx + 1] - prev[idx + 1]) * invDt;
    const vz = (pos[idx + 2] - prev[idx + 2]) * invDt;
    const s2 = vx * vx + vy * vy + vz * vz;
    if (s2 > maxSpeedSq) maxSpeedSq = s2;
  }

  if (maxSpeedSq < RAGDOLL_SLEEP_SPEED_THRESHOLD * RAGDOLL_SLEEP_SPEED_THRESHOLD) {
    body.sleepTimer += dt;
    if (body.sleepTimer >= RAGDOLL_SLEEP_DURATION_SEC) {
      body.sleeping = true;
      for (let i = 0; i < JOINT_COUNT * 3; i++) {
        prev[i] = pos[i];
      }
    }
  } else {
    body.sleepTimer = 0;
  }
}

export function getRagdollKineticEnergy(body) {
  if (!body || !body.active) return 0;
  let sum = 0;
  const invDt = 1 / RAGDOLL_FIXED_DT;
  for (let i = 0; i < JOINT_COUNT; i++) {
    const idx = i * 3;
    const vx = (body.pos[idx] - body.prev[idx]) * invDt;
    const vy = (body.pos[idx + 1] - body.prev[idx + 1]) * invDt;
    const vz = (body.pos[idx + 2] - body.prev[idx + 2]) * invDt;
    sum += 0.5 * (vx * vx + vy * vy + vz * vz);
  }
  return sum;
}

export function getMaxBoneLengthError(body) {
  let maxErr = 0;
  for (let c = 0; c < body.constraints.length; c++) {
    const con = body.constraints[c];
    if (con.stiffness < 0.99) continue; // check primary rigid bones
    const ia = con.a * 3;
    const ib = con.b * 3;
    const d = Math.hypot(
      body.pos[ib] - body.pos[ia],
      body.pos[ib + 1] - body.pos[ia + 1],
      body.pos[ib + 2] - body.pos[ia + 2]
    );
    const err = Math.abs(d - con.restLen);
    if (err > maxErr) maxErr = err;
  }
  return maxErr;
}

export class RagdollPool {
  constructor(capacity = RAGDOLL_POOL_SIZE) {
    this.capacity = capacity;
    this.bodies = Array.from({ length: capacity }, (_, i) => createRagdollBody(i));
    this.accumulator = 0;
    this.totalSpawned = 0;
  }

  reset() {
    this.accumulator = 0;
    for (let i = 0; i < this.bodies.length; i++) {
      this.bodies[i].active = false;
      this.bodies[i].sleeping = false;
    }
  }

  getActiveCount() {
    let n = 0;
    for (let i = 0; i < this.bodies.length; i++) {
      if (this.bodies[i].active) n++;
    }
    return n;
  }

  spawn({ x, y = 0, z, yaw = 0, scale = 1, color = '#1b2840', accent = '#64748b', hitPoint = null, impulse = null }) {
    let target = null;
    for (let i = 0; i < this.bodies.length; i++) {
      if (!this.bodies[i].active) {
        target = this.bodies[i];
        break;
      }
    }
    if (!target) {
      // Recycle oldest sleeping body first, else oldest active body
      let bestScore = -1;
      for (let i = 0; i < this.bodies.length; i++) {
        const b = this.bodies[i];
        const score = b.age + (b.sleeping ? 1000 : 0);
        if (score > bestScore) {
          bestScore = score;
          target = b;
        }
      }
    }
    initRagdollPose(target, x, y, z, yaw, scale, color, accent);
    if (hitPoint && impulse) {
      applyPointImpulse(target, hitPoint, impulse, 0.75);
    }
    this.totalSpawned++;
    return target;
  }

  applyBlast(origin, peakImpulse = 10.5, blastRadius = 6.5) {
    for (let i = 0; i < this.bodies.length; i++) {
      if (this.bodies[i].active) {
        applyBlastImpulse(this.bodies[i], origin, peakImpulse, blastRadius);
      }
    }
  }

  /**
   * Advances ragdoll simulation with fixed timestep accumulator & catch-up step cap.
   */
  step(frameDt, colliders = [], boundsHalfExtent = 26) {
    const safeDt = Math.max(0, Math.min(0.1, Number.isFinite(frameDt) ? frameDt : 0));
    this.accumulator += safeDt;
    let substeps = 0;
    while (this.accumulator >= RAGDOLL_FIXED_DT && substeps < RAGDOLL_MAX_SUBSTEPS) {
      for (let i = 0; i < this.bodies.length; i++) {
        stepRagdollBody(this.bodies[i], RAGDOLL_FIXED_DT, colliders, boundsHalfExtent);
      }
      this.accumulator -= RAGDOLL_FIXED_DT;
      substeps++;
    }
    if (substeps === RAGDOLL_MAX_SUBSTEPS && this.accumulator > RAGDOLL_FIXED_DT) {
      // Drop excess backlog to prevent spiral of death
      this.accumulator = 0;
    }
    return substeps;
  }
}
