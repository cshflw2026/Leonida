// Procedural 16-Bone Character Animation State Machine & Ragdoll Skinning Binder
// Zero DOM / Zero WebGL dependencies. Zero hot-path heap allocations.

import { JOINT, JOINT_COUNT } from '../ragdoll.js';
import { clamp } from './math.js';

export const ANIM_STATES = Object.freeze([
  'idle',
  'walk',
  'run',
  'strafe',
  'crouch',
  'cover_peek',
  'aim',
  'fire',
  'reload',
  'throw',
  'hit_flinch',
  'climb',
  'interact',
  'surrender',
  'death',
]);

// Local rest offsets matching ragdoll.js REST_OFFSETS (meters, Y-up, +Z forward)
export const BONE_REST_OFFSETS = Object.freeze([
  [0.0, 0.96, 0.0],    // 0: pelvis
  [0.0, 1.18, 0.0],    // 1: spine
  [0.0, 1.44, 0.0],    // 2: chest
  [0.0, 1.72, 0.0],    // 3: head
  [-0.22, 1.43, 0.0],  // 4: lShoulder
  [-0.44, 1.18, 0.05], // 5: lElbow
  [-0.58, 0.94, 0.10], // 6: lWrist
  [0.22, 1.43, 0.0],   // 7: rShoulder
  [0.44, 1.18, 0.05],  // 8: rElbow
  [0.58, 0.94, 0.10],  // 9: rWrist
  [-0.13, 0.92, 0.0],  // 10: lHip
  [-0.15, 0.50, 0.04], // 11: lKnee
  [-0.15, 0.08, 0.0],  // 12: lAnkle
  [0.13, 0.92, 0.0],   // 13: rHip
  [0.15, 0.50, 0.04],  // 14: rKnee
  [0.15, 0.08, 0.0],   // 15: rAnkle
]);

function normalize3(x, y, z) {
  const l = Math.hypot(x, y, z);
  if (l < 1e-6) return [0, 1, 0];
  return [x / l, y / l, z / l];
}

// Precomputed rest unit directions for limb bones
const REST_DIR_L_UPPER_ARM = normalize3(
  BONE_REST_OFFSETS[JOINT.L_ELBOW][0] - BONE_REST_OFFSETS[JOINT.L_SHOULDER][0],
  BONE_REST_OFFSETS[JOINT.L_ELBOW][1] - BONE_REST_OFFSETS[JOINT.L_SHOULDER][1],
  BONE_REST_OFFSETS[JOINT.L_ELBOW][2] - BONE_REST_OFFSETS[JOINT.L_SHOULDER][2]
);
const REST_DIR_L_FORE_ARM = normalize3(
  BONE_REST_OFFSETS[JOINT.L_WRIST][0] - BONE_REST_OFFSETS[JOINT.L_ELBOW][0],
  BONE_REST_OFFSETS[JOINT.L_WRIST][1] - BONE_REST_OFFSETS[JOINT.L_ELBOW][1],
  BONE_REST_OFFSETS[JOINT.L_WRIST][2] - BONE_REST_OFFSETS[JOINT.L_ELBOW][2]
);
const REST_DIR_R_UPPER_ARM = normalize3(
  BONE_REST_OFFSETS[JOINT.R_ELBOW][0] - BONE_REST_OFFSETS[JOINT.R_SHOULDER][0],
  BONE_REST_OFFSETS[JOINT.R_ELBOW][1] - BONE_REST_OFFSETS[JOINT.R_SHOULDER][1],
  BONE_REST_OFFSETS[JOINT.R_ELBOW][2] - BONE_REST_OFFSETS[JOINT.R_SHOULDER][2]
);
const REST_DIR_R_FORE_ARM = normalize3(
  BONE_REST_OFFSETS[JOINT.R_WRIST][0] - BONE_REST_OFFSETS[JOINT.R_ELBOW][0],
  BONE_REST_OFFSETS[JOINT.R_WRIST][1] - BONE_REST_OFFSETS[JOINT.R_ELBOW][1],
  BONE_REST_OFFSETS[JOINT.R_WRIST][2] - BONE_REST_OFFSETS[JOINT.R_ELBOW][2]
);
const REST_DIR_L_THIGH = normalize3(
  BONE_REST_OFFSETS[JOINT.L_KNEE][0] - BONE_REST_OFFSETS[JOINT.L_HIP][0],
  BONE_REST_OFFSETS[JOINT.L_KNEE][1] - BONE_REST_OFFSETS[JOINT.L_HIP][1],
  BONE_REST_OFFSETS[JOINT.L_KNEE][2] - BONE_REST_OFFSETS[JOINT.L_HIP][2]
);
const REST_DIR_L_SHIN = normalize3(
  BONE_REST_OFFSETS[JOINT.L_ANKLE][0] - BONE_REST_OFFSETS[JOINT.L_KNEE][0],
  BONE_REST_OFFSETS[JOINT.L_ANKLE][1] - BONE_REST_OFFSETS[JOINT.L_KNEE][1],
  BONE_REST_OFFSETS[JOINT.L_ANKLE][2] - BONE_REST_OFFSETS[JOINT.L_KNEE][2]
);
const REST_DIR_R_THIGH = normalize3(
  BONE_REST_OFFSETS[JOINT.R_KNEE][0] - BONE_REST_OFFSETS[JOINT.R_HIP][0],
  BONE_REST_OFFSETS[JOINT.R_KNEE][1] - BONE_REST_OFFSETS[JOINT.R_HIP][1],
  BONE_REST_OFFSETS[JOINT.R_KNEE][2] - BONE_REST_OFFSETS[JOINT.R_HIP][2]
);
const REST_DIR_R_SHIN = normalize3(
  BONE_REST_OFFSETS[JOINT.R_ANKLE][0] - BONE_REST_OFFSETS[JOINT.R_KNEE][0],
  BONE_REST_OFFSETS[JOINT.R_ANKLE][1] - BONE_REST_OFFSETS[JOINT.R_KNEE][1],
  BONE_REST_OFFSETS[JOINT.R_ANKLE][2] - BONE_REST_OFFSETS[JOINT.R_KNEE][2]
);

// Pre-allocated scratch buffers (zero heap churn)
const poseA = new Float32Array(JOINT_COUNT * 3);
const poseB = new Float32Array(JOINT_COUNT * 3);
const poseFinal = new Float32Array(JOINT_COUNT * 3);
const basisScratch = new Float32Array(9);

export function createCharacterAnimState(initial = 'idle') {
  return {
    state: initial,
    prevState: initial,
    blend: 1.0,
    phase: 0,
    stateTimer: 0,
  };
}

export function resolveCharacterAnimState({
  alive = true,
  cowering = false,
  flinch = 0,
  recoil = 0,
  reloadFrac = 0,
  throwing = false,
  climbing = false,
  interacting = false,
  crouching = false,
  moving = false,
  running = false,
  strafing = false,
  weaponId = 'carbine',
} = {}) {
  if (!alive) return 'death';
  if (cowering) return 'surrender';
  if (flinch > 0.08) return 'hit_flinch';
  if (throwing) return 'throw';
  if (reloadFrac > 0.02) return 'reload';
  if (climbing) return 'climb';
  if (interacting) return 'interact';
  if (recoil > 0.15) return 'fire';
  if (crouching && recoil > 0.02) return 'cover_peek';
  if (crouching) return 'crouch';
  if (moving) return strafing ? 'strafe' : running ? 'run' : 'walk';
  if (weaponId && weaponId !== 'none') return 'aim';
  return 'idle';
}

export function stepCharacterAnimState(animState, targetState, dt = 1 / 60, phaseStep = 0) {
  if (!animState) return;
  const safeDt = Math.max(0, Math.min(0.1, dt));
  animState.phase += phaseStep;
  animState.stateTimer += safeDt;
  if (targetState && targetState !== animState.state) {
    animState.prevState = animState.state;
    animState.state = targetState;
    animState.blend = 0;
    animState.stateTimer = 0;
  }
  if (animState.blend < 1) {
    animState.blend = Math.min(1, animState.blend + safeDt * 9.5);
  }
}

function setJoint(buf, j, x, y, z) {
  const o = j * 3;
  buf[o] = x;
  buf[o + 1] = y;
  buf[o + 2] = z;
}

function writeRestPose(buf) {
  for (let i = 0; i < JOINT_COUNT; i++) {
    setJoint(buf, i, BONE_REST_OFFSETS[i][0], BONE_REST_OFFSETS[i][1], BONE_REST_OFFSETS[i][2]);
  }
}

/**
 * Evaluates a single named animation state into `outBuf` (48 floats in local character space).
 */
function sampleSingleStatePose(state, { phase = 0, aimPitch = 0, flinch = 0, recoil = 0, reloadFrac = 0, weaponId = 'carbine' }, outBuf) {
  writeRestPose(outBuf);
  const breathe = Math.sin(phase * 0.45) * 0.012;
  const pitchOffset = clamp(aimPitch, -0.55, 0.55);

  let dropY = 0;
  let leanZ = 0;
  let leanX = 0;
  let torsoYawBias = 0;

  // Base locomotion stride
  const isMovingState = state === 'walk' || state === 'run' || state === 'strafe' || state === 'climb';
  if (isMovingState) {
    const stride = state === 'run' ? 0.48 : state === 'strafe' ? 0.28 : 0.36;
    const lift = state === 'run' ? 0.14 : 0.08;
    const bob = Math.abs(Math.sin(phase)) * (state === 'run' ? 0.065 : 0.038);
    const sw = Math.sin(phase);
    const cw = Math.cos(phase);

    dropY = -bob;
    leanZ = state === 'run' ? 0.11 : 0.04;

    if (state === 'strafe') {
      setJoint(outBuf, JOINT.L_KNEE, -0.17 + sw * 0.08, 0.50 + Math.max(0, cw) * 0.05, 0.05);
      setJoint(outBuf, JOINT.L_ANKLE, -0.18 + sw * 0.22, 0.08 + Math.max(0, cw) * lift, 0.0);
      setJoint(outBuf, JOINT.R_KNEE, 0.17 - sw * 0.08, 0.50 + Math.max(0, -cw) * 0.05, 0.05);
      setJoint(outBuf, JOINT.R_ANKLE, 0.18 - sw * 0.22, 0.08 + Math.max(0, -cw) * lift, 0.0);
    } else if (state === 'climb') {
      const altL = Math.max(0, sw);
      const altR = Math.max(0, -sw);
      setJoint(outBuf, JOINT.L_KNEE, -0.16, 0.56 + altL * 0.22, 0.22 + altL * 0.12);
      setJoint(outBuf, JOINT.L_ANKLE, -0.16, 0.16 + altL * 0.24, 0.12);
      setJoint(outBuf, JOINT.R_KNEE, 0.16, 0.56 + altR * 0.22, 0.22 + altR * 0.12);
      setJoint(outBuf, JOINT.R_ANKLE, 0.16, 0.16 + altR * 0.24, 0.12);
      setJoint(outBuf, JOINT.L_ELBOW, -0.26, 1.56 + altR * 0.18, 0.24);
      setJoint(outBuf, JOINT.L_WRIST, -0.20, 1.82 + altR * 0.22, 0.28);
      setJoint(outBuf, JOINT.R_ELBOW, 0.26, 1.56 + altL * 0.18, 0.24);
      setJoint(outBuf, JOINT.R_WRIST, 0.20, 1.82 + altL * 0.22, 0.28);
      return;
    } else {
      setJoint(outBuf, JOINT.L_KNEE, -0.14, 0.50 + Math.max(0, cw) * 0.06, 0.04 + sw * stride * 0.55 + Math.max(0, cw) * 0.1);
      setJoint(outBuf, JOINT.L_ANKLE, -0.15, 0.08 + Math.max(0, cw) * lift, sw * stride);
      setJoint(outBuf, JOINT.R_KNEE, 0.14, 0.50 + Math.max(0, -cw) * 0.06, 0.04 - sw * stride * 0.55 + Math.max(0, -cw) * 0.1);
      setJoint(outBuf, JOINT.R_ANKLE, 0.15, 0.08 + Math.max(0, -cw) * lift, -sw * stride);
    }
  } else if (state === 'crouch' || state === 'cover_peek') {
    const isPeek = state === 'cover_peek';
    dropY = isPeek ? -0.22 : -0.36;
    leanZ = isPeek ? 0.09 : 0.14;
    setJoint(outBuf, JOINT.L_KNEE, -0.17, 0.42 + (isPeek ? 0.08 : 0), 0.24);
    setJoint(outBuf, JOINT.L_ANKLE, -0.17, 0.08, 0.06);
    setJoint(outBuf, JOINT.R_KNEE, 0.17, 0.42 + (isPeek ? 0.08 : 0), -0.04);
    setJoint(outBuf, JOINT.R_ANKLE, 0.17, 0.08, -0.18);
  } else if (state === 'surrender') {
    dropY = -0.34;
    leanZ = 0.16;
    setJoint(outBuf, JOINT.L_KNEE, -0.20, 0.34, 0.20);
    setJoint(outBuf, JOINT.L_ANKLE, -0.20, 0.08, -0.05);
    setJoint(outBuf, JOINT.R_KNEE, 0.20, 0.34, 0.20);
    setJoint(outBuf, JOINT.R_ANKLE, 0.20, 0.08, -0.05);
  } else if (state === 'hit_flinch') {
    const fl = clamp(flinch || 0.7, 0.2, 1.0);
    leanZ = -0.18 * fl;
    leanX = 0.08 * fl;
    dropY = -0.06 * fl;
  } else if (state === 'death') {
    dropY = -0.78;
    leanZ = -0.45;
  }

  // Spine & Chest Articulation
  setJoint(outBuf, JOINT.PELVIS, leanX * 0.2, 0.96 + dropY, 0.0 + leanZ * 0.2);
  setJoint(outBuf, JOINT.SPINE, leanX * 0.5, 1.18 + dropY + breathe * 0.5, 0.0 + leanZ * 0.55);
  setJoint(outBuf, JOINT.CHEST, leanX, 1.44 + dropY + breathe, 0.0 + leanZ);
  setJoint(outBuf, JOINT.HEAD, leanX * 1.1, 1.72 + dropY + breathe * 1.1, 0.01 + leanZ * 1.15 - Math.sin(pitchOffset) * 0.03);
  setJoint(outBuf, JOINT.L_HIP, -0.13 + leanX * 0.2, 0.92 + dropY, 0.0 + leanZ * 0.2);
  setJoint(outBuf, JOINT.R_HIP, 0.13 + leanX * 0.2, 0.92 + dropY, 0.0 + leanZ * 0.2);

  const shY = 1.43 + dropY + breathe;
  setJoint(outBuf, JOINT.L_SHOULDER, -0.22 + leanX - torsoYawBias * 0.04, shY, leanZ + 0.02);
  setJoint(outBuf, JOINT.R_SHOULDER, 0.22 + leanX + torsoYawBias * 0.04, shY, leanZ - 0.02);

  // Arms by state
  if (state === 'surrender') {
    setJoint(outBuf, JOINT.L_ELBOW, -0.34, shY - 0.05, 0.18 + leanZ);
    setJoint(outBuf, JOINT.L_WRIST, -0.20, shY + 0.22, 0.28 + leanZ);
    setJoint(outBuf, JOINT.R_ELBOW, 0.34, shY - 0.05, 0.18 + leanZ);
    setJoint(outBuf, JOINT.R_WRIST, 0.20, shY + 0.22, 0.28 + leanZ);
  } else if (state === 'interact') {
    const reach = Math.sin(phase * 1.5) * 0.06;
    setJoint(outBuf, JOINT.L_ELBOW, -0.25, shY - 0.14, 0.20 + reach);
    setJoint(outBuf, JOINT.L_WRIST, -0.11, shY - 0.05, 0.44 + reach);
    setJoint(outBuf, JOINT.R_ELBOW, 0.25, shY - 0.14, 0.20 - reach);
    setJoint(outBuf, JOINT.R_WRIST, 0.11, shY - 0.05, 0.44 - reach);
  } else if (state === 'throw') {
    const throwWind = Math.sin(clamp((phase % 3.14), 0, Math.PI));
    setJoint(outBuf, JOINT.R_ELBOW, 0.34, shY + 0.14, 0.06 + throwWind * 0.22);
    setJoint(outBuf, JOINT.R_WRIST, 0.26, shY + 0.32, 0.18 + throwWind * 0.34);
    setJoint(outBuf, JOINT.L_ELBOW, -0.28, shY - 0.12, 0.18);
    setJoint(outBuf, JOINT.L_WRIST, -0.12, shY - 0.02, 0.38);
  } else if (weaponId === 'none' || state === 'idle' && weaponId === 'none') {
    const armSw = isMovingState ? Math.sin(phase) * 0.32 : 0;
    setJoint(outBuf, JOINT.L_ELBOW, -0.28, shY - 0.23, -armSw * 0.25 + 0.04);
    setJoint(outBuf, JOINT.L_WRIST, -0.27, shY - 0.46, -armSw * 0.48 + 0.08);
    setJoint(outBuf, JOINT.R_ELBOW, 0.28, shY - 0.23, armSw * 0.25 + 0.04);
    setJoint(outBuf, JOINT.R_WRIST, 0.27, shY - 0.46, armSw * 0.48 + 0.08);
  } else if (state === 'reload') {
    const dip = Math.sin(clamp(reloadFrac, 0, 1) * Math.PI);
    setJoint(outBuf, JOINT.R_ELBOW, 0.27, shY - 0.18, 0.14 + leanZ);
    setJoint(outBuf, JOINT.R_WRIST, 0.13, shY - 0.12 - dip * 0.06, 0.36 + leanZ);
    setJoint(outBuf, JOINT.L_ELBOW, -0.24, shY - 0.22 - dip * 0.08, 0.16 + leanZ);
    setJoint(outBuf, JOINT.L_WRIST, -0.02 + dip * 0.1, shY - 0.24 - dip * 0.14, 0.32 + leanZ);
  } else {
    // Combat aiming / firing / walk-with-gun two-handed tactical rifle/pistol grip
    const kick = (state === 'fire' ? Math.max(0.25, recoil) : recoil) * 0.10;
    const pitchY = Math.sin(pitchOffset) * 0.22;
    const flOffset = state === 'hit_flinch' ? -0.10 : 0;
    setJoint(outBuf, JOINT.R_ELBOW, 0.28, shY - 0.18 + pitchY * 0.4, 0.15 - kick * 0.5 + flOffset + leanZ);
    setJoint(outBuf, JOINT.R_WRIST, 0.14, shY - 0.10 + pitchY, 0.40 - kick + flOffset + leanZ);
    setJoint(outBuf, JOINT.L_ELBOW, -0.22, shY - 0.20 + pitchY * 0.4, 0.20 - kick * 0.5 + flOffset + leanZ);
    setJoint(outBuf, JOINT.L_WRIST, 0.07, shY - 0.10 + pitchY, 0.49 - kick + flOffset + leanZ);
  }
}

/**
 * Computes orthonormal 3x3 basis rotating unit vector `u` onto `v`, stored column-major in `out9`.
 */
function basisFromTo(out9, ux, uy, uz, vx, vy, vz) {
  const dot = clamp(ux * vx + uy * vy + uz * vz, -1, 1);
  if (dot > 0.9998) {
    out9[0] = 1; out9[1] = 0; out9[2] = 0;
    out9[3] = 0; out9[4] = 1; out9[5] = 0;
    out9[6] = 0; out9[7] = 0; out9[8] = 1;
    return;
  }
  let ax, ay, az;
  let c, s;
  if (dot < -0.9995) {
    // 180 degree flip around stable perpendicular axis
    const rx = Math.abs(ux) < 0.8 ? 1 : 0;
    const rz = Math.abs(ux) < 0.8 ? 0 : 1;
    ax = uy * rz - uz * 0;
    ay = uz * rx - ux * rz;
    az = ux * 0 - uy * rx;
    const al = Math.hypot(ax, ay, az) || 1;
    ax /= al; ay /= al; az /= al;
    c = -1;
    s = 0;
  } else {
    ax = uy * vz - uz * vy;
    ay = uz * vx - ux * vz;
    az = ux * vy - uy * vx;
    const sinA = Math.hypot(ax, ay, az);
    if (sinA < 1e-6) {
      out9[0] = 1; out9[1] = 0; out9[2] = 0;
      out9[3] = 0; out9[4] = 1; out9[5] = 0;
      out9[6] = 0; out9[7] = 0; out9[8] = 1;
      return;
    }
    ax /= sinA; ay /= sinA; az /= sinA;
    c = dot;
    s = sinA;
  }

  const ic = 1 - c;
  // Rodrigues' rotation matrix stored column-major
  out9[0] = c + ax * ax * ic;
  out9[1] = ay * ax * ic + az * s;
  out9[2] = az * ax * ic - ay * s;

  out9[3] = ax * ay * ic - az * s;
  out9[4] = c + ay * ay * ic;
  out9[5] = az * ay * ic + ax * s;

  out9[6] = ax * az * ic + ay * s;
  out9[7] = ay * az * ic - ax * s;
  out9[8] = c + az * az * ic;
}

/**
 * Builds orthonormal 3x3 basis from upward Y axis and approximate right vector X_approx.
 */
function basisFromUpRight(out9, yx, yy, yz, rx, ry, rz) {
  const yl = Math.hypot(yx, yy, yz) || 1;
  yx /= yl; yy /= yl; yz /= yl;

  // Z = normalize(cross(X_approx, Y))
  let zx = ry * yz - rz * yy;
  let zy = rz * yx - rx * yz;
  let zz = rx * yy - ry * yx;
  let zl = Math.hypot(zx, zy, zz);
  if (zl < 1e-5) {
    zx = 0; zy = 0; zz = 1;
    zl = 1;
  }
  zx /= zl; zy /= zl; zz /= zl;

  // X = normalize(cross(Y, Z))
  let xx = yy * zz - yz * zy;
  let xy = yz * zx - yx * zz;
  let xz = yx * zy - yy * zx;
  const xl = Math.hypot(xx, xy, xz) || 1;
  xx /= xl; xy /= xl; xz /= xl;

  out9[0] = xx; out9[1] = xy; out9[2] = xz;
  out9[3] = yx; out9[4] = yy; out9[5] = yz;
  out9[6] = zx; out9[7] = zy; out9[8] = zz;
}

/**
 * Writes skinning matrix `M = T(P) * R * S(scale) * T(-B)` into `outMatrices` at slot `boneIdx`.
 */
function writeSkinMatrix(outMatrices, boneIdx, px, py, pz, b9, scale = 1.0) {
  const rest = BONE_REST_OFFSETS[boneIdx];
  const bx = rest[0], by = rest[1], bz = rest[2];
  const o = boneIdx * 16;

  const m0 = b9[0] * scale, m1 = b9[1] * scale, m2 = b9[2] * scale;
  const m4 = b9[3] * scale, m5 = b9[4] * scale, m6 = b9[5] * scale;
  const m8 = b9[6] * scale, m9 = b9[7] * scale, m10 = b9[8] * scale;

  outMatrices[o] = m0;      outMatrices[o + 1] = m1;      outMatrices[o + 2] = m2;      outMatrices[o + 3] = 0;
  outMatrices[o + 4] = m4;      outMatrices[o + 5] = m5;      outMatrices[o + 6] = m6;      outMatrices[o + 7] = 0;
  outMatrices[o + 8] = m8;      outMatrices[o + 9] = m9;      outMatrices[o + 10] = m10;    outMatrices[o + 11] = 0;
  outMatrices[o + 12] = px - (m0 * bx + m4 * by + m8 * bz);
  outMatrices[o + 13] = py - (m1 * bx + m5 * by + m9 * bz);
  outMatrices[o + 14] = pz - (m2 * bx + m6 * by + m10 * bz);
  outMatrices[o + 15] = 1;
}

/**
 * Converts any live 16-joint position buffer (`Float32Array` or `Float64Array` of 48 coords)
 * into 16 GPU skinning matrices stored in `outMatrices` (`Float32Array(256)`).
 */
export function buildSkinMatricesFromJoints(jointBuf, outMatrices, scale = 1.0) {
  const jx = (j) => jointBuf[j * 3];
  const jy = (j) => jointBuf[j * 3 + 1];
  const jz = (j) => jointBuf[j * 3 + 2];

  // Lateral vectors for torso orientation
  const hipRx = jx(JOINT.R_HIP) - jx(JOINT.L_HIP);
  const hipRy = jy(JOINT.R_HIP) - jy(JOINT.L_HIP);
  const hipRz = jz(JOINT.R_HIP) - jz(JOINT.L_HIP);

  const shRx = jx(JOINT.R_SHOULDER) - jx(JOINT.L_SHOULDER);
  const shRy = jy(JOINT.R_SHOULDER) - jy(JOINT.L_SHOULDER);
  const shRz = jz(JOINT.R_SHOULDER) - jz(JOINT.L_SHOULDER);

  // 0: PELVIS
  basisFromUpRight(
    basisScratch,
    jx(JOINT.SPINE) - jx(JOINT.PELVIS),
    jy(JOINT.SPINE) - jy(JOINT.PELVIS),
    jz(JOINT.SPINE) - jz(JOINT.PELVIS),
    hipRx, hipRy, hipRz
  );
  writeSkinMatrix(outMatrices, JOINT.PELVIS, jx(JOINT.PELVIS), jy(JOINT.PELVIS), jz(JOINT.PELVIS), basisScratch, scale);

  // 1: SPINE
  basisFromUpRight(
    basisScratch,
    jx(JOINT.CHEST) - jx(JOINT.SPINE),
    jy(JOINT.CHEST) - jy(JOINT.SPINE),
    jz(JOINT.CHEST) - jz(JOINT.SPINE),
    (hipRx + shRx) * 0.5, (hipRy + shRy) * 0.5, (hipRz + shRz) * 0.5
  );
  writeSkinMatrix(outMatrices, JOINT.SPINE, jx(JOINT.SPINE), jy(JOINT.SPINE), jz(JOINT.SPINE), basisScratch, scale);

  // 2: CHEST
  basisFromUpRight(
    basisScratch,
    jx(JOINT.HEAD) - jx(JOINT.SPINE),
    jy(JOINT.HEAD) - jy(JOINT.SPINE),
    jz(JOINT.HEAD) - jz(JOINT.SPINE),
    shRx, shRy, shRz
  );
  writeSkinMatrix(outMatrices, JOINT.CHEST, jx(JOINT.CHEST), jy(JOINT.CHEST), jz(JOINT.CHEST), basisScratch, scale);

  // 3: HEAD
  basisFromUpRight(
    basisScratch,
    jx(JOINT.HEAD) - jx(JOINT.CHEST),
    jy(JOINT.HEAD) - jy(JOINT.CHEST),
    jz(JOINT.HEAD) - jz(JOINT.CHEST),
    shRx, shRy, shRz
  );
  writeSkinMatrix(outMatrices, JOINT.HEAD, jx(JOINT.HEAD), jy(JOINT.HEAD), jz(JOINT.HEAD), basisScratch, scale);

  // Limb chains via shortest-arc orientation from rest segment
  const bindLimb = (jStart, jEnd, restDir, jTerminal = -1) => {
    const [dx, dy, dz] = normalize3(jx(jEnd) - jx(jStart), jy(jEnd) - jy(jStart), jz(jEnd) - jz(jStart));
    basisFromTo(basisScratch, restDir[0], restDir[1], restDir[2], dx, dy, dz);
    writeSkinMatrix(outMatrices, jStart, jx(jStart), jy(jStart), jz(jStart), basisScratch, scale);
    if (jTerminal >= 0) {
      writeSkinMatrix(outMatrices, jTerminal, jx(jTerminal), jy(jTerminal), jz(jTerminal), basisScratch, scale);
    }
  };

  bindLimb(JOINT.L_SHOULDER, JOINT.L_ELBOW, REST_DIR_L_UPPER_ARM);
  bindLimb(JOINT.L_ELBOW, JOINT.L_WRIST, REST_DIR_L_FORE_ARM, JOINT.L_WRIST);
  bindLimb(JOINT.R_SHOULDER, JOINT.R_ELBOW, REST_DIR_R_UPPER_ARM);
  bindLimb(JOINT.R_ELBOW, JOINT.R_WRIST, REST_DIR_R_FORE_ARM, JOINT.R_WRIST);

  bindLimb(JOINT.L_HIP, JOINT.L_KNEE, REST_DIR_L_THIGH);
  bindLimb(JOINT.L_KNEE, JOINT.L_ANKLE, REST_DIR_L_SHIN, JOINT.L_ANKLE);
  bindLimb(JOINT.R_HIP, JOINT.R_KNEE, REST_DIR_R_THIGH);
  bindLimb(JOINT.R_KNEE, JOINT.R_ANKLE, REST_DIR_R_SHIN, JOINT.R_ANKLE);

  return outMatrices;
}

/**
 * Evaluates procedural character animation (with optional crossfade from `prevState`) into `outMatrices`.
 * Optionally fills `outJoints` (48 floats) with local joint positions for attaching headgear & weapons.
 */
export function evaluateCharacterBones(params, outMatrices, outJoints = null) {
  const {
    state = 'aim',
    prevState = null,
    blend = 1.0,
  } = params || {};

  sampleSingleStatePose(state, params || {}, poseA);
  if (prevState && prevState !== state && blend < 0.999) {
    sampleSingleStatePose(prevState, params || {}, poseB);
    const t = clamp(blend, 0, 1);
    const inv = 1 - t;
    for (let i = 0; i < JOINT_COUNT * 3; i++) {
      poseFinal[i] = poseB[i] * inv + poseA[i] * t;
    }
  } else {
    poseFinal.set(poseA);
  }

  if (outJoints) {
    outJoints.set(poseFinal);
  }
  return buildSkinMatricesFromJoints(poseFinal, outMatrices, 1.0);
}

/**
 * Binds a live 16-joint Verlet ragdoll body directly into GPU skinning matrices (`outMatrices`),
 * allowing continuous skinned humanoid deformation across all 16 physical joints.
 */
export function computeRagdollBoneMatrices(body, outMatrices) {
  if (!body || !body.pos) return outMatrices;
  return buildSkinMatricesFromJoints(body.pos, outMatrices, body.scale || 1.0);
}
