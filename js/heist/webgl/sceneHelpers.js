// Composite 3D procedural character, articulated Verlet ragdoll, vehicle, and environment prop drawing helpers
// Zero per-frame heap allocations in hot draw paths.

import { mat4Create, mat4FromSegment } from './math.js';
import { JOINT, RENDER_BONES } from '../ragdoll.js';

const segMat = mat4Create();

/**
 * Draws an articulated living character (player, guard, or police archetype)
 * with flinch stagger, cover crouch, weapon barrel, and optional riot shield.
 */
export function drawCharacter3D(
  renderer,
  {
    x, y = 0, z,
    yaw = 0,
    bodyColor = '#00e5c3',
    accentColor = '#ff4d8d',
    headColor = '#e2e8f0',
    scale = 1.0,
    walkPhase = 0,
    moving = false,
    crouching = false,
    flinch = 0,
    hasShield = false,
    flashHit = 0,
    weaponColor = '#334155',
  }
) {
  renderer.drawShadowBlob(x, z, 0.58 * scale, 0.48);

  const crouchDrop = crouching ? 0.34 * scale : 0;
  const bob = moving ? Math.abs(Math.sin(walkPhase * 2)) * 0.06 * scale : 0;
  const flinchLean = flinch > 0 ? -0.36 * flinch : 0;
  const cy = y - crouchDrop + bob;

  const emissive = flashHit > 0 ? '#ffffff' : accentColor;
  const emMult = flashHit > 0 ? 0.75 * flashHit : 0.14;

  const sinY = Math.sin(yaw);
  const cosY = Math.cos(yaw);

  // Legs
  const stride = moving ? Math.sin(walkPhase) * 0.24 * scale : 0;
  const legH = (crouching ? 0.48 : 0.74) * scale;
  const legY = y + legH * 0.5;
  const lx = x - cosY * 0.14 * scale + sinY * stride;
  const lz = z + sinY * 0.14 * scale + cosY * stride;
  const rx = x + cosY * 0.14 * scale - sinY * stride;
  const rz = z - sinY * 0.14 * scale - cosY * stride;

  renderer.drawMesh('box', {
    x: lx, y: legY, z: lz, ry: yaw,
    sx: 0.18 * scale, sy: legH, sz: 0.2 * scale,
    color: '#181c30', emissive, emissiveMult: emMult * 0.4,
  });
  renderer.drawMesh('box', {
    x: rx, y: legY, z: rz, ry: yaw,
    sx: 0.18 * scale, sy: legH, sz: 0.2 * scale,
    color: '#181c30', emissive, emissiveMult: emMult * 0.4,
  });

  // Torso
  const torsoY = cy + 1.04 * scale;
  renderer.drawMesh('box', {
    x, y: torsoY, z,
    rx: flinchLean, ry: yaw,
    sx: 0.52 * scale, sy: 0.64 * scale, sz: 0.32 * scale,
    color: bodyColor, emissive, emissiveMult: emMult,
    tex: 'metal',
  });

  // Neon chest strip
  renderer.drawMesh('box', {
    x: x + sinY * 0.16 * scale,
    y: torsoY + 0.08 * scale,
    z: z + cosY * 0.16 * scale,
    rx: flinchLean, ry: yaw,
    sx: 0.38 * scale, sy: 0.1 * scale, sz: 0.05 * scale,
    color: accentColor, emissive: accentColor, emissiveMult: 0.65,
  });

  // Head / Visor
  const headY = cy + 1.56 * scale;
  renderer.drawMesh('box', {
    x: x - sinY * flinchLean * 0.3,
    y: headY,
    z: z - cosY * flinchLean * 0.3,
    rx: flinchLean * 0.6, ry: yaw,
    sx: 0.3 * scale, sy: 0.32 * scale, sz: 0.3 * scale,
    color: headColor, emissive, emissiveMult: emMult,
  });

  // Neon Visor
  renderer.drawMesh('box', {
    x: x + sinY * 0.15 * scale,
    y: headY + 0.02 * scale,
    z: z + cosY * 0.15 * scale,
    ry: yaw,
    sx: 0.26 * scale, sy: 0.09 * scale, sz: 0.05 * scale,
    color: accentColor, emissive: accentColor, emissiveMult: 0.85,
  });

  // Weapon arm forward
  const gunX = x + sinY * 0.42 * scale + cosY * 0.22 * scale;
  const gunZ = z + cosY * 0.42 * scale - sinY * 0.22 * scale;
  renderer.drawMesh('box', {
    x: gunX, y: torsoY + 0.05 * scale, z: gunZ,
    ry: yaw,
    sx: 0.09 * scale, sy: 0.12 * scale, sz: 0.52 * scale,
    color: weaponColor, emissive: accentColor, emissiveMult: 0.2,
  });

  // Optional SWAT riot shield
  if (hasShield) {
    const sxPos = x + sinY * 0.48 * scale - cosY * 0.14 * scale;
    const szPos = z + cosY * 0.48 * scale + sinY * 0.14 * scale;
    renderer.drawMesh('box', {
      x: sxPos, y: cy + 0.92 * scale, z: szPos,
      ry: yaw,
      sx: 0.72 * scale, sy: 1.25 * scale, sz: 0.09 * scale,
      color: '#1e293b', emissive: '#38bdf8', emissiveMult: 0.32,
      tex: 'metal',
    });
  }
}

/**
 * Draws an articulated 16-joint Verlet ragdoll body directly from its simulated joint Float64Array.
 */
export function drawRagdoll3D(renderer, body) {
  if (!body || !body.active) return;
  const pos = body.pos;
  const px = pos[JOINT.PELVIS * 3];
  const pz = pos[JOINT.PELVIS * 3 + 2];
  renderer.drawShadowBlob(px, pz, 0.72 * body.scale, 0.36 * body.fadeAlpha);

  for (let i = 0; i < RENDER_BONES.length; i++) {
    const [a, b, r] = RENDER_BONES[i];
    const ia = a * 3;
    const ib = b * 3;
    mat4FromSegment(
      segMat,
      pos[ia], pos[ia + 1], pos[ia + 2],
      pos[ib], pos[ib + 1], pos[ib + 2],
      r * 1.45 * body.scale
    );
    const isTorso = i <= 2;
    renderer.drawMesh('box', {
      model: segMat,
      color: isTorso ? body.color : '#1b2038',
      emissive: body.accent,
      emissiveMult: body.sleeping ? 0.06 : 0.22,
      alpha: body.fadeAlpha,
    });
  }

  // Head joint sphere/cube
  const hx = pos[JOINT.HEAD * 3];
  const hy = pos[JOINT.HEAD * 3 + 1];
  const hz = pos[JOINT.HEAD * 3 + 2];
  renderer.drawMesh('box', {
    x: hx, y: hy, z: hz,
    sx: 0.28 * body.scale, sy: 0.28 * body.scale, sz: 0.28 * body.scale,
    color: '#cbd5e1',
    emissive: body.accent,
    emissiveMult: 0.25,
    alpha: body.fadeAlpha,
  });
}

/**
 * Draws a sleek low-poly Leonida sports car or VCPD cruiser with neon underglow.
 */
export function drawVehicle3D(
  renderer,
  {
    x, y = 0, z,
    yaw = 0,
    roll = 0,
    bodyColor = '#ff4d8d',
    glowColor = '#00e5c3',
    isPolice = false,
    isApc = false,
    sirenPhase = 0,
    scale = 1.0,
  }
) {
  const w = (isApc ? 2.45 : 1.78) * scale;
  const h = (isApc ? 1.35 : 0.56) * scale;
  const d = (isApc ? 4.4 : 3.7) * scale;

  renderer.drawShadowBlob(x, z, w * 1.35, 0.55);

  // Chassis
  renderer.drawMesh('box', {
    x, y: y + 0.54 * scale, z,
    ry: yaw, rz: roll,
    sx: w, sy: h, sz: d,
    color: isPolice ? '#0f172a' : bodyColor,
    emissive: glowColor,
    emissiveMult: 0.18,
    tex: 'metal',
  });

  // Cabin / Turret
  renderer.drawMesh('box', {
    x, y: y + (isApc ? 1.42 : 0.96) * scale, z: z + (isApc ? 0 : 0.12 * scale),
    ry: yaw, rz: roll,
    sx: w * 0.76, sy: (isApc ? 0.58 : 0.44) * scale, sz: d * 0.48,
    color: isPolice ? '#f8fafc' : '#111827',
    emissive: glowColor,
    emissiveMult: 0.14,
  });

  // Underglow strip
  renderer.drawMesh('box', {
    x, y: y + 0.16 * scale, z,
    ry: yaw, rz: roll,
    sx: w * 1.02, sy: 0.08 * scale, sz: d * 0.92,
    color: glowColor,
    emissive: glowColor,
    emissiveMult: 0.9,
  });

  // Police flashing lightbar
  if (isPolice) {
    const flash = Math.sin(sirenPhase * 14) > 0;
    const barY = y + (isApc ? 1.78 : 1.24) * scale;
    renderer.drawMesh('box', {
      x: x - 0.32 * scale, y: barY, z,
      ry: yaw,
      sx: 0.45 * scale, sy: 0.12 * scale, sz: 0.22 * scale,
      color: '#ff2e55',
      emissive: '#ff2e55',
      emissiveMult: flash ? 1.2 : 0.2,
    });
    renderer.drawMesh('box', {
      x: x + 0.32 * scale, y: barY, z,
      ry: yaw,
      sx: 0.45 * scale, sy: 0.12 * scale, sz: 0.22 * scale,
      color: '#38bdf8',
      emissive: '#38bdf8',
      emissiveMult: flash ? 0.2 : 1.2,
    });
  }
}

/**
 * Draws neon-sunset perimeter skyline towers around the arena.
 */
export function drawNeonSkylineRing(renderer, palette, radius = 34) {
  const towers = 16;
  for (let i = 0; i < towers; i++) {
    const ang = (i / towers) * Math.PI * 2;
    const x = Math.cos(ang) * radius;
    const z = Math.sin(ang) * radius;
    const h = 10 + ((i * 23) % 14);
    const w = 3.5 + (i % 3) * 1.2;
    const accent = i % 2 === 0 ? palette.primary : palette.secondary;
    renderer.drawMesh('box', {
      x, y: h * 0.5 - 0.5, z,
      ry: -ang,
      sx: w, sy: h, sz: w,
      color: '#111026',
      emissive: accent,
      emissiveMult: 0.16,
    });
    // Roof neon crown
    renderer.drawMesh('box', {
      x, y: h - 0.3, z,
      ry: -ang,
      sx: w * 1.04, sy: 0.35, sz: w * 1.04,
      color: accent,
      emissive: accent,
      emissiveMult: 0.8,
    });
  }
}
