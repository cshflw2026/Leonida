// Composite 3D procedural studio characters, articulated capsule Verlet ragdolls,
// multi-part vehicles (with spinning/steering wheels & APC turret), skyscrapers, palms, cameras & vault door.
// Zero per-frame heap allocations in hot draw paths.

import { mat4Compose, mat4Create, mat4FromSegment } from './math.js';
import { JOINT, RENDER_BONES } from '../ragdoll.js';

const segMat = mat4Create();

/**
 * Helper: transforms local (lx, ly, lz) offset around character root (x, y, z) rotated by yaw.
 */
function rotX(lx, lz, sinY, cosY) {
  return lx * cosY + lz * sinY;
}
function rotZ(lx, lz, sinY, cosY) {
  return -lx * sinY + lz * cosY;
}

/**
 * Draws an articulated tactical humanoid character with smooth tapered limbs,
 * armor vest, ballistic helmet/visor, weapon-specific firearm, recoil kick, and curved riot shield.
 */
export function drawCharacter3D(
  renderer,
  {
    x, y = 0, z,
    yaw = 0,
    bodyColor = '#00e5c3',
    accentColor = '#ff4d8d',
    headColor = '#cbd5e1',
    scale = 1.0,
    walkPhase = 0,
    moving = false,
    crouching = false,
    flinch = 0,
    recoil = 0,
    hasShield = false,
    hasHood = false,
    flashHit = 0,
    weaponId = 'carbine',
    weaponColor = '#334155',
    sniperLaserDist = 0,
  }
) {
  renderer.drawShadowBlob(x, z, 0.56 * scale, 0.34);

  const crouchDrop = crouching ? 0.34 * scale : 0;
  const bob = moving ? Math.abs(Math.sin(walkPhase * 2)) * 0.055 * scale : 0;
  const flinchLean = flinch > 0 ? -0.34 * flinch : 0;
  const cy = y - crouchDrop + bob;

  const emissive = flashHit > 0 ? '#ffffff' : accentColor;
  const emMult = flashHit > 0 ? 0.72 * flashHit : 0.1;

  const sinY = Math.sin(yaw);
  const cosY = Math.cos(yaw);

  // Articulated thighs + shins + boots
  const swing = moving ? Math.sin(walkPhase) * 0.36 : 0;
  const kneeBendL = moving ? Math.max(0, Math.cos(walkPhase)) * 0.25 : (crouching ? 0.45 : 0);
  const kneeBendR = moving ? Math.max(0, -Math.cos(walkPhase)) * 0.25 : (crouching ? 0.45 : 0);
  const thighH = (crouching ? 0.34 : 0.44) * scale;
  const shinH = (crouching ? 0.32 : 0.42) * scale;

  for (let side = -1; side <= 1; side += 2) {
    const sgn = side;
    const sw = side < 0 ? swing : -swing;
    const kBend = side < 0 ? kneeBendL : kneeBendR;
    const hipLx = sgn * 0.13 * scale;
    const footLz = sw * 0.42 * scale;

    // Thigh
    const thighY = y + shinH + thighH * 0.45 - crouchDrop * 0.5;
    renderer.drawMesh('limb', {
      x: x + rotX(hipLx, footLz * 0.45, sinY, cosY),
      y: thighY,
      z: z + rotZ(hipLx, footLz * 0.45, sinY, cosY),
      rx: -sw * 0.65 - kBend * 0.4, ry: yaw,
      sx: 0.19 * scale, sy: thighH, sz: 0.19 * scale,
      color: '#1b2032', roughness: 0.78, metallic: 0.05,
      emissive, emissiveMult: emMult * 0.3,
    });

    // Shin + armored knee pad
    const shinY = y + shinH * 0.5;
    renderer.drawMesh('limb', {
      x: x + rotX(hipLx, footLz, sinY, cosY),
      y: shinY,
      z: z + rotZ(hipLx, footLz, sinY, cosY),
      rx: sw * 0.3 + kBend * 0.5, ry: yaw,
      sx: 0.16 * scale, sy: shinH, sz: 0.16 * scale,
      color: '#151928', roughness: 0.72,
    });
    renderer.drawMesh('box', {
      x: x + rotX(hipLx, footLz * 0.72 + 0.08 * scale, sinY, cosY),
      y: y + shinH + 0.02 * scale,
      z: z + rotZ(hipLx, footLz * 0.72 + 0.08 * scale, sinY, cosY),
      ry: yaw,
      sx: 0.14 * scale, sy: 0.12 * scale, sz: 0.09 * scale,
      color: '#232b42', roughness: 0.35, metallic: 0.55,
    });

    // Tactical Boot
    renderer.drawMesh('box', {
      x: x + rotX(hipLx, footLz + 0.05 * scale, sinY, cosY),
      y: y + 0.08 * scale,
      z: z + rotZ(hipLx, footLz + 0.05 * scale, sinY, cosY),
      ry: yaw,
      sx: 0.15 * scale, sy: 0.14 * scale, sz: 0.25 * scale,
      color: '#0d1019', roughness: 0.45, metallic: 0.15,
    });
  }

  // Pelvis & Tactical Belt + Neck
  const pelvisY = cy + 0.84 * scale;
  renderer.drawMesh('box', {
    x, y: pelvisY, z, ry: yaw, rx: flinchLean * 0.4,
    sx: 0.44 * scale, sy: 0.16 * scale, sz: 0.28 * scale,
    color: '#111524', roughness: 0.5, metallic: 0.2,
  });
  renderer.drawMesh('cyl', {
    x, y: cy + 1.44 * scale, z,
    sx: 0.16 * scale, sy: 0.16 * scale, sz: 0.16 * scale,
    color: headColor, roughness: 0.52,
  });

  // Torso core + Tactical Plate Carrier Vest
  const torsoY = cy + 1.15 * scale;
  renderer.drawMesh('limb', {
    x, y: torsoY, z,
    rx: flinchLean - recoil * 0.08, ry: yaw,
    sx: 0.52 * scale, sy: 0.58 * scale, sz: 0.33 * scale,
    color: bodyColor, roughness: 0.42, metallic: 0.35,
    emissive, emissiveMult: emMult, tex: 'metal',
  });
  // Armored Chest Plate front & back
  renderer.drawMesh('box', {
    x: x + rotX(0, 0.02 * scale, sinY, cosY),
    y: torsoY + 0.04 * scale,
    z: z + rotZ(0, 0.02 * scale, sinY, cosY),
    rx: flinchLean - recoil * 0.08, ry: yaw,
    sx: 0.44 * scale, sy: 0.4 * scale, sz: 0.34 * scale,
    color: '#181e30', roughness: 0.36, metallic: 0.55, tex: 'metal',
  });
  // Glowing tactical chest chevron/comms strip
  renderer.drawMesh('box', {
    x: x + rotX(0, 0.18 * scale, sinY, cosY),
    y: torsoY + 0.1 * scale,
    z: z + rotZ(0, 0.18 * scale, sinY, cosY),
    rx: flinchLean, ry: yaw,
    sx: 0.28 * scale, sy: 0.06 * scale, sz: 0.04 * scale,
    color: accentColor, emissive: accentColor, emissiveMult: 0.72, roughness: 0.2,
  });
  // Rear tactical pack
  renderer.drawMesh('box', {
    x: x + rotX(0, -0.22 * scale, sinY, cosY),
    y: torsoY + 0.02 * scale,
    z: z + rotZ(0, -0.22 * scale, sinY, cosY),
    rx: flinchLean, ry: yaw,
    sx: 0.32 * scale, sy: 0.38 * scale, sz: 0.16 * scale,
    color: '#111622', roughness: 0.65,
  });

  // Shoulder Pauldrons + Articulated Shooting Arms
  for (let side = -1; side <= 1; side += 2) {
    const shX = x + rotX(side * 0.3 * scale, 0, sinY, cosY);
    const shZ = z + rotZ(side * 0.3 * scale, 0, sinY, cosY);
    renderer.drawMesh('sphere', {
      x: shX, y: torsoY + 0.2 * scale, z: shZ,
      sx: 0.2 * scale, sy: 0.2 * scale, sz: 0.2 * scale,
      color: bodyColor, roughness: 0.38, metallic: 0.4,
      emissive, emissiveMult: emMult * 0.6,
    });
  }

  // Right gun-arm reaching toward weapon grip + Left support arm
  const kickBack = recoil * 0.14 * scale;
  const rArmX = x + rotX(0.24 * scale, 0.22 * scale - kickBack, sinY, cosY);
  const rArmZ = z + rotZ(0.24 * scale, 0.22 * scale - kickBack, sinY, cosY);
  renderer.drawMesh('limb', {
    x: rArmX, y: torsoY + 0.08 * scale, z: rArmZ,
    rx: Math.PI * 0.46 - flinchLean * 0.5, ry: yaw,
    sx: 0.14 * scale, sy: 0.44 * scale, sz: 0.14 * scale,
    color: '#1b2236', roughness: 0.65,
  });
  const lArmX = x + rotX(-0.14 * scale, 0.26 * scale - kickBack, sinY, cosY);
  const lArmZ = z + rotZ(-0.14 * scale, 0.26 * scale - kickBack, sinY, cosY);
  renderer.drawMesh('limb', {
    x: lArmX, y: torsoY + 0.06 * scale, z: lArmZ,
    rx: Math.PI * 0.42, ry: yaw + 0.42,
    sx: 0.13 * scale, sy: 0.44 * scale, sz: 0.13 * scale,
    color: '#1b2236', roughness: 0.65,
  });

  // Head + Ballistic Helmet / Sniper Cowl + Visor
  const headY = cy + 1.59 * scale;
  const hOx = rotX(0, -flinchLean * 0.25 * scale, sinY, cosY);
  const hOz = rotZ(0, -flinchLean * 0.25 * scale, sinY, cosY);
  // Head sphere
  renderer.drawMesh('sphere', {
    x: x + hOx, y: headY, z: z + hOz,
    sx: 0.3 * scale, sy: 0.33 * scale, sz: 0.31 * scale,
    color: headColor, roughness: 0.48, metallic: 0.1,
    emissive, emissiveMult: emMult * 0.5,
  });
  // Tactical helmet shell
  renderer.drawMesh(hasHood ? 'cone' : 'sphere', {
    x: x + hOx, y: headY + (hasHood ? 0.09 : 0.06) * scale, z: z + hOz,
    ry: yaw,
    sx: (hasHood ? 0.38 : 0.35) * scale,
    sy: (hasHood ? 0.36 : 0.26) * scale,
    sz: (hasHood ? 0.4 : 0.36) * scale,
    color: hasHood ? bodyColor : '#181e2f',
    roughness: 0.32, metallic: hasHood ? 0.15 : 0.6,
  });
  // Curved glowing/tinted ballistic visor
  renderer.drawMesh('box', {
    x: x + rotX(0, 0.14 * scale, sinY, cosY),
    y: headY + 0.01 * scale,
    z: z + rotZ(0, 0.14 * scale, sinY, cosY),
    ry: yaw,
    sx: 0.26 * scale, sy: 0.09 * scale, sz: 0.08 * scale,
    color: accentColor, emissive: accentColor, emissiveMult: 0.9, roughness: 0.12, metallic: 0.8,
  });

  // Weapon Silhouette (pistol / smg / shotgun / carbine / sniper)
  const gunBaseFwd = 0.44 * scale - kickBack;
  const gunLx = 0.16 * scale;
  const gx = x + rotX(gunLx, gunBaseFwd, sinY, cosY);
  const gz = z + rotZ(gunLx, gunBaseFwd, sinY, cosY);
  const gy = torsoY + 0.09 * scale;
  const gunTilt = -recoil * 0.22;

  if (weaponId === 'pistol') {
    renderer.drawMesh('box', {
      x: gx, y: gy, z: gz, ry: yaw, rx: gunTilt,
      sx: 0.06 * scale, sy: 0.09 * scale, sz: 0.28 * scale,
      color: '#1e293b', roughness: 0.25, metallic: 0.85,
    });
    // Suppressor
    renderer.drawMesh('cyl', {
      x: x + rotX(gunLx, gunBaseFwd + 0.22 * scale, sinY, cosY),
      y: gy + 0.01 * scale,
      z: z + rotZ(gunLx, gunBaseFwd + 0.22 * scale, sinY, cosY),
      rx: Math.PI * 0.5 + gunTilt, ry: yaw,
      sx: 0.055 * scale, sy: 0.22 * scale, sz: 0.055 * scale,
      color: '#0f172a', roughness: 0.2, metallic: 0.9,
    });
  } else if (weaponId === 'shotgun') {
    renderer.drawMesh('box', {
      x: gx, y: gy, z: gz, ry: yaw, rx: gunTilt,
      sx: 0.08 * scale, sy: 0.11 * scale, sz: 0.56 * scale,
      color: weaponColor, roughness: 0.35, metallic: 0.75,
    });
    // Long barrel + pump tube
    renderer.drawMesh('cyl', {
      x: x + rotX(gunLx, gunBaseFwd + 0.26 * scale, sinY, cosY),
      y: gy + 0.02 * scale,
      z: z + rotZ(gunLx, gunBaseFwd + 0.26 * scale, sinY, cosY),
      rx: Math.PI * 0.5 + gunTilt, ry: yaw,
      sx: 0.05 * scale, sy: 0.44 * scale, sz: 0.05 * scale,
      color: '#475569', roughness: 0.25, metallic: 0.9,
    });
  } else {
    // Carbine / SMG / Sniper receiver + barrel + optic + mag
    const isSniper = weaponId === 'sniper';
    const isSmg = weaponId === 'smg';
    const len = (isSniper ? 0.78 : isSmg ? 0.44 : 0.62) * scale;
    renderer.drawMesh('box', {
      x: gx, y: gy, z: gz, ry: yaw, rx: gunTilt,
      sx: 0.075 * scale, sy: 0.11 * scale, sz: len,
      color: weaponColor, roughness: 0.3, metallic: 0.8,
    });
    // Barrel
    renderer.drawMesh('cyl', {
      x: x + rotX(gunLx, gunBaseFwd + len * 0.5, sinY, cosY),
      y: gy + 0.015 * scale,
      z: z + rotZ(gunLx, gunBaseFwd + len * 0.5, sinY, cosY),
      rx: Math.PI * 0.5 + gunTilt, ry: yaw,
      sx: 0.04 * scale, sy: (isSniper ? 0.52 : 0.28) * scale, sz: 0.04 * scale,
      color: '#64748b', roughness: 0.22, metallic: 0.92,
    });
    // Vertical Magazine
    renderer.drawMesh('box', {
      x: x + rotX(gunLx, gunBaseFwd + 0.04 * scale, sinY, cosY),
      y: gy - 0.11 * scale,
      z: z + rotZ(gunLx, gunBaseFwd + 0.04 * scale, sinY, cosY),
      ry: yaw, rx: 0.18,
      sx: 0.05 * scale, sy: (isSmg ? 0.2 : 0.15) * scale, sz: 0.08 * scale,
      color: '#0f172a', roughness: 0.4, metallic: 0.6,
    });
    // Holographic / Sniper Scope on rail
    renderer.drawMesh('cyl', {
      x: gx, y: gy + 0.09 * scale, z: gz,
      rx: Math.PI * 0.5, ry: yaw,
      sx: (isSniper ? 0.065 : 0.05) * scale, sy: (isSniper ? 0.24 : 0.12) * scale, sz: (isSniper ? 0.065 : 0.05) * scale,
      color: '#0f172a', emissive: accentColor, emissiveMult: 0.4, roughness: 0.18, metallic: 0.9,
    });
  }

  // Optional 3D Muzzle Flash Starburst at barrel tip during recoil spike
  if (recoil > 0.58) {
    const tipDist = (weaponId === 'sniper' ? 1.15 : weaponId === 'pistol' ? 0.82 : 0.96) * scale;
    const fx = x + rotX(gunLx, tipDist, sinY, cosY);
    const fz = z + rotZ(gunLx, tipDist, sinY, cosY);
    const fScale = (0.18 + (recoil - 0.58) * 0.45) * scale;
    renderer.drawMesh('sphere', {
      x: fx, y: gy + 0.015 * scale, z: fz,
      sx: fScale, sy: fScale, sz: fScale * 1.65, ry: yaw,
      color: '#fef3c7', emissive: '#ffedd5', emissiveMult: 1.9, alpha: 0.88,
    });
  }

  // Optional Sniper Crimson Laser Sight Beam (lock-on telegraph!)
  if (sniperLaserDist > 0.5) {
    const mid = sniperLaserDist * 0.5;
    renderer.drawMesh('box', {
      x: x + rotX(gunLx, gunBaseFwd + mid, sinY, cosY),
      y: gy + 0.01 * scale,
      z: z + rotZ(gunLx, gunBaseFwd + mid, sinY, cosY),
      ry: yaw,
      sx: 0.025, sy: 0.025, sz: sniperLaserDist,
      color: '#ff2e55', emissive: '#ff2e55', emissiveMult: 1.5, alpha: 0.72,
    });
  }

  // Multi-part SWAT Ballistic Riot Shield with armored frame & polycarbonate viewport
  if (hasShield) {
    const shLx = -0.18 * scale;
    const shLz = 0.52 * scale;
    const sxPos = x + rotX(shLx, shLz, sinY, cosY);
    const szPos = z + rotZ(shLx, shLz, sinY, cosY);
    // Lower solid ballistic steel body
    renderer.drawMesh('box', {
      x: sxPos, y: cy + 0.65 * scale, z: szPos, ry: yaw,
      sx: 0.78 * scale, sy: 0.85 * scale, sz: 0.08 * scale,
      color: '#1e293b', roughness: 0.35, metallic: 0.7, tex: 'metal',
    });
    // Side angled shield wings
    for (let wing = -1; wing <= 1; wing += 2) {
      renderer.drawMesh('box', {
        x: x + rotX(shLx + wing * 0.42 * scale, shLz - 0.07 * scale, sinY, cosY),
        y: cy + 0.88 * scale,
        z: z + rotZ(shLx + wing * 0.42 * scale, shLz - 0.07 * scale, sinY, cosY),
        ry: yaw - wing * 0.45,
        sx: 0.18 * scale, sy: 1.24 * scale, sz: 0.06 * scale,
        color: '#0f172a', roughness: 0.35, metallic: 0.75,
      });
    }
    // Top shield brow + strobe light
    renderer.drawMesh('box', {
      x: sxPos, y: cy + 1.44 * scale, z: szPos, ry: yaw,
      sx: 0.78 * scale, sy: 0.14 * scale, sz: 0.09 * scale,
      color: '#0f172a', emissive: '#38bdf8', emissiveMult: 0.45, roughness: 0.3, metallic: 0.75,
    });
    // Smoked glass viewport
    renderer.drawMesh('box', {
      x: sxPos, y: cy + 1.22 * scale, z: szPos, ry: yaw,
      sx: 0.62 * scale, sy: 0.3 * scale, sz: 0.05 * scale,
      color: '#38bdf8', emissive: '#38bdf8', emissiveMult: 0.35, alpha: 0.55, roughness: 0.08, metallic: 0.5,
    });
  }
}

export function drawCharacterShadow(renderer, { x, y = 0, z, scale = 1.0, crouching = false }) {
  const h = (crouching ? 1.25 : 1.75) * scale;
  renderer.drawShadowMesh('limb', {
    x, y: y + h * 0.5, z,
    sx: 0.62 * scale, sy: h, sz: 0.45 * scale,
  });
}

/**
 * Draws an articulated 16-joint Verlet ragdoll body using smooth tapered capsules + spherical joint caps
 * + tactical vest armor & rounded helmeted head.
 */
export function drawRagdoll3D(renderer, body) {
  if (!body || !body.active) return;
  const pos = body.pos;
  const px = pos[JOINT.PELVIS * 3];
  const pz = pos[JOINT.PELVIS * 3 + 2];
  renderer.drawShadowBlob(px, pz, 0.72 * body.scale, 0.28 * body.fadeAlpha);

  for (let i = 0; i < RENDER_BONES.length; i++) {
    const [a, b, r] = RENDER_BONES[i];
    const ia = a * 3;
    const ib = b * 3;
    const isTorso = i <= 1;
    const thick = (isTorso ? r * 2.1 : r * 1.65) * body.scale;
    mat4FromSegment(
      segMat,
      pos[ia], pos[ia + 1], pos[ia + 2],
      pos[ib], pos[ib + 1], pos[ib + 2],
      thick
    );
    renderer.drawMesh('limb', {
      model: segMat,
      color: isTorso ? body.color : '#1b2134',
      emissive: body.accent,
      emissiveMult: body.sleeping ? 0.04 : 0.16,
      roughness: isTorso ? 0.42 : 0.68,
      metallic: isTorso ? 0.4 : 0.1,
      alpha: body.fadeAlpha,
      tex: isTorso ? 'metal' : null,
    });
  }

  // Smooth joint caps at shoulders, elbows, hips, knees so bent ragdoll joints connect cleanly
  const jointCaps = [
    [JOINT.L_SHOULDER, 0.14], [JOINT.R_SHOULDER, 0.14],
    [JOINT.L_ELBOW, 0.11], [JOINT.R_ELBOW, 0.11],
    [JOINT.L_KNEE, 0.13], [JOINT.R_KNEE, 0.13],
    [JOINT.CHEST, 0.2],
  ];
  for (let k = 0; k < jointCaps.length; k++) {
    const [jIdx, rad] = jointCaps[k];
    const o = jIdx * 3;
    const sz = rad * body.scale;
    renderer.drawMesh('sphere', {
      x: pos[o], y: pos[o + 1], z: pos[o + 2],
      sx: sz, sy: sz, sz,
      color: jIdx === JOINT.CHEST ? body.color : '#181e2f',
      roughness: 0.45, metallic: 0.35,
      alpha: body.fadeAlpha,
    });
  }

  // Head + tactical visor accent
  const hx = pos[JOINT.HEAD * 3];
  const hy = pos[JOINT.HEAD * 3 + 1];
  const hz = pos[JOINT.HEAD * 3 + 2];
  renderer.drawMesh('sphere', {
    x: hx, y: hy, z: hz,
    sx: 0.31 * body.scale, sy: 0.33 * body.scale, sz: 0.31 * body.scale,
    color: '#1e2538',
    emissive: body.accent,
    emissiveMult: body.sleeping ? 0.08 : 0.25,
    roughness: 0.32, metallic: 0.55,
    alpha: body.fadeAlpha,
  });
}

export function drawRagdollShadow(renderer, body) {
  if (!body || !body.active) return;
  const pos = body.pos;
  for (let i = 0; i < RENDER_BONES.length; i++) {
    const [a, b, r] = RENDER_BONES[i];
    const ia = a * 3;
    const ib = b * 3;
    mat4FromSegment(
      segMat,
      pos[ia], pos[ia + 1], pos[ia + 2],
      pos[ib], pos[ib + 1], pos[ib + 2],
      r * 1.65 * body.scale
    );
    renderer.drawShadowMesh('limb', { model: segMat });
  }
}

/**
 * Draws a sculpted Leonida sports coupe, VCPD pursuit cruiser, or armored SWAT APC Boss
 * with 4 rotating/steering wheels, sloped windshield & fastback wedges, headlights, taillights, and rotating APC turret.
 */
export function drawVehicle3D(
  renderer,
  {
    x, y = 0, z,
    yaw = 0,
    roll = 0,
    pitch = 0,
    wheelSpin = 0,
    steerAngle = 0,
    turretYaw = null,
    bodyColor = '#ff4d8d',
    glowColor = '#00e5c3',
    isPolice = false,
    isApc = false,
    sirenPhase = 0,
    scale = 1.0,
  }
) {
  const sinY = Math.sin(yaw);
  const cosY = Math.cos(yaw);
  const w = (isApc ? 2.45 : 1.88) * scale;
  const d = (isApc ? 4.75 : 4.05) * scale;

  renderer.drawShadowBlob(x, z, w * 1.32, 0.42);

  // 4 Wheels (Rubber Torus Tire + Alloy Rim)
  const wheelY = (isApc ? 0.48 : 0.34) * scale;
  const wheelS = (isApc ? 1.18 : 0.88) * scale;
  const trackX = w * 0.46;
  const axZFront = d * 0.33;
  const axZBack = -d * 0.33;

  const wheels = [
    [-trackX, axZFront, true],
    [trackX, axZFront, true],
    [-trackX, axZBack, false],
    [trackX, axZBack, false],
  ];
  for (let i = 0; i < wheels.length; i++) {
    const [wlx, wlz, isFront] = wheels[i];
    const wx = x + rotX(wlx, wlz, sinY, cosY);
    const wz = z + rotZ(wlx, wlz, sinY, cosY);
    const wYaw = yaw + (isFront ? steerAngle : 0);
    // Tire
    renderer.drawMesh('torus', {
      x: wx, y: y + wheelY, z: wz,
      ry: wYaw, rx: wheelSpin,
      sx: wheelS * 0.85, sy: wheelS, sz: wheelS,
      color: '#10131c', roughness: 0.85, metallic: 0.05,
    });
    // Alloy wheel rim
    renderer.drawMesh('cyl', {
      x: wx, y: y + wheelY, z: wz,
      ry: wYaw, rz: Math.PI * 0.5,
      sx: wheelS * 0.54, sy: 0.2 * scale, sz: wheelS * 0.54,
      color: '#cbd5e1', roughness: 0.2, metallic: 0.92,
      emissive: isPolice ? '#38bdf8' : glowColor, emissiveMult: 0.1,
    });
  }

  if (isApc) {
    // --- SWAT ARMORED APC BOSS ---
    // Heavy main armored hull
    renderer.drawMesh('box', {
      x, y: y + 1.02 * scale, z, ry: yaw, rz: roll, rx: pitch,
      sx: w, sy: 0.96 * scale, sz: d * 0.78,
      color: '#161b29', roughness: 0.38, metallic: 0.72, tex: 'metal',
    });
    // Sloped front glacis armor plate
    renderer.drawMesh('wedge', {
      x: x + rotX(0, d * 0.44, sinY, cosY),
      y: y + 0.94 * scale,
      z: z + rotZ(0, d * 0.44, sinY, cosY),
      ry: yaw, rz: roll,
      sx: w * 0.96, sy: 0.82 * scale, sz: d * 0.24,
      color: '#1e2538', roughness: 0.35, metallic: 0.78, tex: 'metal',
    });
    // Side reactive armor skirts
    for (let s = -1; s <= 1; s += 2) {
      renderer.drawMesh('box', {
        x: x + rotX(s * w * 0.52, 0, sinY, cosY),
        y: y + 0.82 * scale,
        z: z + rotZ(s * w * 0.52, 0, sinY, cosY),
        ry: yaw,
        sx: 0.14 * scale, sy: 0.52 * scale, sz: d * 0.74,
        color: '#0f1420', roughness: 0.4, metallic: 0.7,
      });
    }
    // Rotating roof gun turret & heavy autocannon
    const tYaw = turretYaw !== null ? turretYaw : yaw;
    const tSin = Math.sin(tYaw);
    const tCos = Math.cos(tYaw);
    renderer.drawMesh('cyl', {
      x, y: y + 1.66 * scale, z, ry: tYaw,
      sx: 1.35 * scale, sy: 0.42 * scale, sz: 1.35 * scale,
      color: '#20283d', roughness: 0.32, metallic: 0.82, tex: 'metal',
    });
    renderer.drawMesh('cyl', {
      x: x + tSin * 1.15 * scale,
      y: y + 1.72 * scale,
      z: z + tCos * 1.15 * scale,
      rx: Math.PI * 0.5, ry: tYaw,
      sx: 0.18 * scale, sy: 1.55 * scale, sz: 0.18 * scale,
      color: '#475569', roughness: 0.22, metallic: 0.94,
    });
  } else {
    // --- SPORTS GETAWAY / VCPD INTERCEPTOR CRUISER ---
    // Lower carbon splitter + underbody
    renderer.drawMesh('box', {
      x, y: y + 0.32 * scale, z, ry: yaw, rz: roll, rx: pitch,
      sx: w * 1.02, sy: 0.16 * scale, sz: d * 0.98,
      color: '#0b0e17', roughness: 0.35, metallic: 0.5,
      emissive: glowColor, emissiveMult: 0.35,
    });
    // Mid sculpted metallic body
    renderer.drawMesh('box', {
      x, y: y + 0.55 * scale, z, ry: yaw, rz: roll, rx: pitch,
      sx: w, sy: 0.36 * scale, sz: d * 0.94,
      color: isPolice ? '#0f172a' : bodyColor,
      roughness: 0.16, metallic: 0.72, tex: 'metal',
    });
    if (isPolice) {
      // VCPD white pursuit doors & roof livery
      renderer.drawMesh('box', {
        x, y: y + 0.56 * scale, z, ry: yaw, rz: roll,
        sx: w * 1.01, sy: 0.34 * scale, sz: d * 0.38,
        color: '#f1f5f9', roughness: 0.22, metallic: 0.35,
      });
      // Front steel ram push-bar
      renderer.drawMesh('box', {
        x: x + rotX(0, d * 0.51, sinY, cosY),
        y: y + 0.45 * scale,
        z: z + rotZ(0, d * 0.51, sinY, cosY),
        ry: yaw,
        sx: w * 0.56, sy: 0.28 * scale, sz: 0.14 * scale,
        color: '#1e293b', roughness: 0.35, metallic: 0.85,
      });
    }
    // Sloped front hood wedge
    renderer.drawMesh('wedge', {
      x: x + rotX(0, d * 0.29, sinY, cosY),
      y: y + 0.72 * scale,
      z: z + rotZ(0, d * 0.29, sinY, cosY),
      ry: yaw, rz: roll,
      sx: w * 0.92, sy: 0.14 * scale, sz: d * 0.32,
      color: isPolice ? '#0f172a' : bodyColor,
      roughness: 0.14, metallic: 0.75,
    });
    // Sloped front glass windshield (wedge pointing forward +Z)
    renderer.drawMesh('wedge', {
      x: x + rotX(0, d * 0.11, sinY, cosY),
      y: y + 0.9 * scale,
      z: z + rotZ(0, d * 0.11, sinY, cosY),
      ry: yaw, rz: roll,
      sx: w * 0.78, sy: 0.36 * scale, sz: d * 0.18,
      color: '#1e293b', roughness: 0.08, metallic: 0.85,
    });
    // Cabin roof
    renderer.drawMesh('box', {
      x: x + rotX(0, -d * 0.05, sinY, cosY),
      y: y + 0.9 * scale,
      z: z + rotZ(0, -d * 0.05, sinY, cosY),
      ry: yaw, rz: roll,
      sx: w * 0.78, sy: 0.36 * scale, sz: d * 0.18,
      color: isPolice ? '#f8fafc' : '#0b0f1c',
      roughness: 0.18, metallic: 0.6,
    });
    // Fastback rear glass wedge (rotated PI so slope faces back -Z)
    renderer.drawMesh('wedge', {
      x: x + rotX(0, -d * 0.23, sinY, cosY),
      y: y + 0.88 * scale,
      z: z + rotZ(0, -d * 0.23, sinY, cosY),
      ry: yaw + Math.PI, rz: -roll,
      sx: w * 0.76, sy: 0.32 * scale, sz: d * 0.22,
      color: '#172033', roughness: 0.08, metallic: 0.85,
    });
      // Rear GT Wing Spoiler & Chrome Dual Exhaust Tips (for player sports car)
    if (!isPolice) {
      renderer.drawMesh('box', {
        x: x + rotX(0, -d * 0.45, sinY, cosY),
        y: y + 0.92 * scale,
        z: z + rotZ(0, -d * 0.45, sinY, cosY),
        ry: yaw, rz: roll,
        sx: w * 0.94, sy: 0.06 * scale, sz: 0.26 * scale,
        color: '#0f172a', roughness: 0.22, metallic: 0.75,
      });
      for (let side = -1; side <= 1; side += 2) {
        renderer.drawMesh('cyl', {
          x: x + rotX(side * w * 0.24, -d * 0.49, sinY, cosY),
          y: y + 0.26 * scale,
          z: z + rotZ(side * w * 0.24, -d * 0.49, sinY, cosY),
          rx: Math.PI * 0.5, ry: yaw,
          sx: 0.14 * scale, sy: 0.16 * scale, sz: 0.14 * scale,
          color: '#cbd5e1', roughness: 0.15, metallic: 0.96,
        });
      }
    }
    // Side Wing Mirrors & Flared Wheel Arch Fenders
    for (let side = -1; side <= 1; side += 2) {
      renderer.drawMesh('box', {
        x: x + rotX(side * w * 0.52, d * 0.12, sinY, cosY),
        y: y + 0.78 * scale,
        z: z + rotZ(side * w * 0.52, d * 0.12, sinY, cosY),
        ry: yaw,
        sx: 0.16 * scale, sy: 0.09 * scale, sz: 0.14 * scale,
        color: isPolice ? '#1e293b' : bodyColor, roughness: 0.2, metallic: 0.7,
      });
      for (const fz of [axZFront, axZBack]) {
        renderer.drawMesh('box', {
          x: x + rotX(side * w * 0.51, fz, sinY, cosY),
          y: y + 0.56 * scale,
          z: z + rotZ(side * w * 0.51, fz, sinY, cosY),
          ry: yaw,
          sx: 0.12 * scale, sy: 0.14 * scale, sz: 0.92 * scale,
          color: '#0f172a', roughness: 0.3, metallic: 0.55,
        });
      }
    }
    // Front Recessed Grille & LED Daytime Running Light Strip
    renderer.drawMesh('box', {
      x: x + rotX(0, d * 0.475, sinY, cosY),
      y: y + 0.4 * scale,
      z: z + rotZ(0, d * 0.475, sinY, cosY),
      ry: yaw,
      sx: w * 0.48, sy: 0.16 * scale, sz: 0.06 * scale,
      color: '#090d16', roughness: 0.4, metallic: 0.65,
    });
  }

  // Dual Glowing Headlights (+Z front) & Crimson Taillights (-Z back)
  for (let side = -1; side <= 1; side += 2) {
    const hlX = side * w * 0.34;
    // Headlights
    renderer.drawMesh('box', {
      x: x + rotX(hlX, d * 0.48, sinY, cosY),
      y: y + (isApc ? 1.1 : 0.56) * scale,
      z: z + rotZ(hlX, d * 0.48, sinY, cosY),
      ry: yaw,
      sx: 0.28 * scale, sy: 0.1 * scale, sz: 0.08 * scale,
      color: '#e0f2fe', emissive: '#e0f2fe', emissiveMult: 1.35, roughness: 0.1,
    });
    // Taillights
    renderer.drawMesh('box', {
      x: x + rotX(hlX, -d * 0.48, sinY, cosY),
      y: y + (isApc ? 1.05 : 0.6) * scale,
      z: z + rotZ(hlX, -d * 0.48, sinY, cosY),
      ry: yaw,
      sx: 0.32 * scale, sy: 0.09 * scale, sz: 0.07 * scale,
      color: '#ff2e55', emissive: '#ff2e55', emissiveMult: 1.2, roughness: 0.1,
    });
  }

  // Underglow pool neon strip
  if (!isPolice) {
    renderer.drawMesh('box', {
      x, y: y + 0.05 * scale, z, ry: yaw,
      sx: w * 1.12, sy: 0.02, sz: d * 1.02,
      color: glowColor, emissive: glowColor, emissiveMult: 0.75, alpha: 0.32,
    });
  }

  // Police flashing red/blue lightbar
  if (isPolice) {
    const flash = Math.sin(sirenPhase * 15) > 0;
    const barY = y + (isApc ? 1.92 : 1.16) * scale;
    const barZ = isApc ? 0.35 * scale : -d * 0.05;
    renderer.drawMesh('box', {
      x: x + rotX(-0.34 * scale, barZ, sinY, cosY),
      y: barY,
      z: z + rotZ(-0.34 * scale, barZ, sinY, cosY),
      ry: yaw,
      sx: 0.44 * scale, sy: 0.11 * scale, sz: 0.22 * scale,
      color: '#ff2e55', emissive: '#ff2e55', emissiveMult: flash ? 1.55 : 0.15,
    });
    renderer.drawMesh('box', {
      x: x + rotX(0.34 * scale, barZ, sinY, cosY),
      y: barY,
      z: z + rotZ(0.34 * scale, barZ, sinY, cosY),
      ry: yaw,
      sx: 0.44 * scale, sy: 0.11 * scale, sz: 0.22 * scale,
      color: '#38bdf8', emissive: '#38bdf8', emissiveMult: flash ? 0.15 : 1.55,
    });
  }
}

export function drawVehicleShadow(renderer, { x, y = 0, z, yaw = 0, isApc = false, scale = 1.0 }) {
  const w = (isApc ? 2.45 : 1.88) * scale;
  const h = (isApc ? 1.45 : 0.95) * scale;
  const d = (isApc ? 4.6 : 4.0) * scale;
  renderer.drawShadowMesh('box', {
    x, y: y + h * 0.55, z, ry: yaw, sx: w, sy: h, sz: d,
  });
}

/**
 * Draws realistic multi-tier Leonida skyscraper skyline ring with lit window grids, setbacks & roof beacons.
 */
export function drawNeonSkylineRing(renderer, palette, radius = 34) {
  const towers = 16;
  for (let i = 0; i < towers; i++) {
    const ang = (i / towers) * Math.PI * 2 + 0.18;
    const x = Math.cos(ang) * radius;
    const z = Math.sin(ang) * radius;
    const h = 14 + ((i * 23) % 18);
    const w = 4.2 + (i % 3) * 1.4;
    const accent = i % 2 === 0 ? palette.primary : palette.secondary;

    // Main glass facade tower
    renderer.drawMesh('box', {
      x, y: h * 0.5 - 1.0, z, ry: -ang,
      sx: w, sy: h, sz: w * 0.9,
      color: '#e2e8f0', tex: 'facade', texTile: 1.0,
      emissive: accent, emissiveMult: 0.08, roughness: 0.25, metallic: 0.65,
    });
    // Setback mechanical penthouse crown
    renderer.drawMesh('box', {
      x, y: h + 0.4, z, ry: -ang,
      sx: w * 0.64, sy: 2.2, sz: w * 0.64,
      color: '#111629', emissive: accent, emissiveMult: 0.28, roughness: 0.35, metallic: 0.7,
    });
    // Glowing architectural crown trim + spire
    renderer.drawMesh('box', {
      x, y: h - 0.8, z, ry: -ang,
      sx: w * 1.04, sy: 0.28, sz: w * 0.94,
      color: accent, emissive: accent, emissiveMult: 0.9,
    });
    if (i % 3 === 0) {
      renderer.drawMesh('cyl', {
        x, y: h + 3.2, z,
        sx: 0.14, sy: 3.6, sz: 0.14,
        color: '#cbd5e1', emissive: '#ff2e55', emissiveMult: 0.6,
      });
    }
  }
}

/**
 * Tropical Vice palm tree inside planter or alongside causeway.
 */
export function drawPalmTree3D(renderer, x, z, scale = 1.0, swayPhase = 0) {
  // Base planter
  renderer.drawMesh('cyl', {
    x, y: 0.24 * scale, z,
    sx: 1.15 * scale, sy: 0.48 * scale, sz: 1.15 * scale,
    color: '#283044', roughness: 0.85, tex: 'concrete',
  });
  // Segmented trunk slight lean
  renderer.drawMesh('cyl', {
    x: x + 0.08 * scale, y: 1.7 * scale, z: z - 0.05 * scale,
    rx: 0.05, rz: -0.06,
    sx: 0.24 * scale, sy: 2.7 * scale, sz: 0.24 * scale,
    color: '#574236', roughness: 0.9,
  });
  // Layered palm fronds
  const topX = x + 0.16 * scale;
  const topY = 3.05 * scale;
  const topZ = z - 0.12 * scale;
  for (let f = 0; f < 6; f++) {
    const a = (f / 6) * Math.PI * 2 + Math.sin(swayPhase) * 0.04;
    renderer.drawMesh('wedge', {
      x: topX + Math.sin(a) * 0.68 * scale,
      y: topY,
      z: topZ + Math.cos(a) * 0.68 * scale,
      ry: a, rx: 0.28,
      sx: 0.42 * scale, sy: 0.14 * scale, sz: 1.35 * scale,
      color: f % 2 === 0 ? '#15803d' : '#166534', roughness: 0.65,
    });
  }
}

/**
 * Highway or Plaza streetlight pole with cantilevered boom arm & luminaire.
 */
export function drawStreetLamp3D(renderer, x, z, dirX = 1, height = 5.4, glowHex = '#fde68a') {
  renderer.drawMesh('cyl', {
    x, y: height * 0.5, z,
    sx: 0.18, sy: height, sz: 0.18,
    color: '#334155', roughness: 0.35, metallic: 0.85,
  });
  renderer.drawMesh('box', {
    x: x + dirX * 0.85, y: height - 0.1, z,
    sx: 1.75, sy: 0.12, sz: 0.14,
    color: '#334155', roughness: 0.35, metallic: 0.85,
  });
  renderer.drawMesh('box', {
    x: x + dirX * 1.55, y: height - 0.2, z,
    sx: 0.55, sy: 0.1, sz: 0.28,
    color: glowHex, emissive: glowHex, emissiveMult: 1.35,
  });
}

/**
 * Articulated ceiling/wall security camera rig.
 */
export function drawSecurityCamera3D(renderer, { x, y, z, yaw, disabled = false }) {
  // Wall mount bracket
  renderer.drawMesh('box', {
    x, y: y + 0.18, z: z - 0.15,
    sx: 0.22, sy: 0.22, sz: 0.35,
    color: '#334155', roughness: 0.3, metallic: 0.85,
  });
  // Camera chassis
  renderer.drawMesh('box', {
    x, y, z, ry: yaw,
    sx: 0.28, sy: 0.24, sz: 0.58,
    color: '#1e293b', roughness: 0.28, metallic: 0.78, tex: 'metal',
  });
  // Optical lens hood + blinking status LED
  renderer.drawMesh('cyl', {
    x: x + Math.sin(yaw) * 0.31, y, z: z + Math.cos(yaw) * 0.31,
    rx: Math.PI * 0.5, ry: yaw,
    sx: 0.18, sy: 0.12, sz: 0.18,
    color: '#0f172a',
    emissive: disabled ? '#64748b' : '#ff2e55',
    emissiveMult: disabled ? 0.15 : 1.15,
  });
}

/**
 * Monumental 3D Circular Titanium Bank Vault Door with 6 retracting steel locking bolts,
 * rotating spoked golden handwheel, and heavy swing hinge arm.
 */
export function drawVaultDoor3D(
  renderer,
  { x, z, tumblersLocked = 0, dialPhase = 0, openAngle = 0, alarmActive = false }
) {
  // Armored Steel Bulkhead Frame
  for (let side = -1; side <= 1; side += 2) {
    renderer.drawMesh('box', {
      x: x + side * 2.55, y: 2.2, z,
      sx: 0.75, sy: 4.4, sz: 1.35,
      color: '#1c2235', roughness: 0.35, metallic: 0.8, tex: 'metal',
    });
  }
  renderer.drawMesh('box', {
    x, y: 4.25, z,
    sx: 5.85, sy: 0.65, sz: 1.4,
    color: '#161c2d', roughness: 0.35, metallic: 0.8, tex: 'metal',
  });

  // Heavy Hinge Pivot at right frame (x + 2.15, z + 0.45)
  const pivX = x + 2.15;
  const pivZ = z + 0.45;
  const cosO = Math.cos(openAngle);
  const sinO = Math.sin(openAngle);
  // Door center is at local (-2.15, 0) from hinge, rotated by ry = openAngle
  const doorCx = pivX + rotX(-2.15, 0, sinO, cosO);
  const doorCz = pivZ + rotZ(-2.15, 0, sinO, cosO);

  // Massive circular steel vault slab
  renderer.drawMesh('cyl', {
    x: doorCx, y: 2.1, z: doorCz,
    rx: Math.PI * 0.5, ry: openAngle,
    sx: 3.9, sy: 0.62, sz: 3.9,
    color: '#2c3654', roughness: 0.24, metallic: 0.9, tex: 'metal',
    emissive: alarmActive ? '#ff2e55' : '#00e5c3', emissiveMult: alarmActive ? 0.28 : 0.08,
  });

  // Inner brass/titanium locking collar
  renderer.drawMesh('torus', {
    x: doorCx + rotX(0, 0.34, sinO, cosO),
    y: 2.1,
    z: doorCz + rotZ(0, 0.34, sinO, cosO),
    ry: openAngle + Math.PI * 0.5,
    sx: 1.15, sy: 2.55, sz: 2.55,
    color: '#94a3b8', roughness: 0.2, metallic: 0.95,
  });

  // 6 Radially Retracting Steel Locking Bolts (pull inward as tumblersLocked increases!)
  const retract = Math.min(1, tumblersLocked / 3) * 0.42;
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.26;
    const rad = 1.88 - retract;
    const lx = Math.cos(a) * rad;
    const ly = 2.1 + Math.sin(a) * rad;
    const bx = doorCx + rotX(lx, 0.14, sinO, cosO);
    const bz = doorCz + rotZ(lx, 0.14, sinO, cosO);
    const locked = i < tumblersLocked * 2;
    renderer.drawMesh('cyl', {
      x: bx, y: ly, z: bz,
      ry: openAngle, rz: a - Math.PI * 0.5,
      sx: 0.18, sy: 0.58, sz: 0.18,
      color: locked ? '#2ee59d' : '#cbd5e1',
      emissive: locked ? '#2ee59d' : '#000000', emissiveMult: locked ? 0.55 : 0,
      roughness: 0.2, metallic: 0.92,
    });
  }

  // Rotating Spoked Gold Vault Handwheel
  const wheelX = doorCx + rotX(0, 0.45, sinO, cosO);
  const wheelZ = doorCz + rotZ(0, 0.45, sinO, cosO);
  renderer.drawMesh('cyl', {
    x: wheelX, y: 2.1, z: wheelZ,
    rx: Math.PI * 0.5, ry: openAngle,
    sx: 0.35, sy: 0.25, sz: 0.35,
    color: '#fbbf24', roughness: 0.18, metallic: 0.95,
    emissive: '#fbbf24', emissiveMult: 0.25,
  });
  for (let s = 0; s < 3; s++) {
    const sa = dialPhase + (s * Math.PI) / 3;
    renderer.drawMesh('box', {
      x: wheelX, y: 2.1, z: wheelZ,
      ry: openAngle, rz: sa,
      sx: 1.25, sy: 0.09, sz: 0.09,
      color: '#fbbf24', roughness: 0.2, metallic: 0.95,
      emissive: '#fbbf24', emissiveMult: 0.22,
    });
  }
}

/**
 * VCPD Tactical Police Chopper with sculpted nose canopy, tail boom, spinning main & tail rotors,
 * twin landing skids, blinking strobes, and volumetric ground-tracking spotlight cone.
 */
export function drawHelicopter3D(
  renderer,
  {
    x, y = 7.5, z,
    yaw = 0,
    pitch = 0.12,
    roll = 0,
    rotorPhase = 0,
    searchlightX = null,
    searchlightZ = null,
    sirenPhase = 0,
    scale = 1.0,
  }
) {
  const sinY = Math.sin(yaw);
  const cosY = Math.cos(yaw);

  // Soft ground shadow directly beneath chopper
  renderer.drawShadowBlob(x, z, 2.8 * scale, 0.24);

  // Main Sculpted Fuselage Cabin + Nose Canopy + Smoked Cockpit Glass
  renderer.drawMesh('box', {
    x, y, z, ry: yaw, rx: pitch, rz: roll,
    sx: 1.45 * scale, sy: 1.15 * scale, sz: 2.85 * scale,
    color: '#0f172a', roughness: 0.22, metallic: 0.72, tex: 'metal',
  });
  renderer.drawMesh('wedge', {
    x: x + rotX(0, 1.85 * scale, sinY, cosY),
    y: y - 0.08 * scale,
    z: z + rotZ(0, 1.85 * scale, sinY, cosY),
    ry: yaw, rx: pitch, rz: roll,
    sx: 1.25 * scale, sy: 0.92 * scale, sz: 1.15 * scale,
    color: '#1e293b', roughness: 0.08, metallic: 0.88,
  });
  // White VCPD livery stripe along fuselage side
  renderer.drawMesh('box', {
    x, y: y - 0.18 * scale, z, ry: yaw, rx: pitch, rz: roll,
    sx: 1.48 * scale, sy: 0.28 * scale, sz: 1.9 * scale,
    color: '#f8fafc', roughness: 0.25, metallic: 0.35,
  });

  // Tail Boom + Vertical Fin + Spinning Tail Rotor
  renderer.drawMesh('cyl', {
    x: x + rotX(0, -2.5 * scale, sinY, cosY),
    y: y + 0.18 * scale,
    z: z + rotZ(0, -2.5 * scale, sinY, cosY),
    rx: Math.PI * 0.5 + pitch, ry: yaw,
    sx: 0.28 * scale, sy: 2.8 * scale, sz: 0.28 * scale,
    color: '#1e293b', roughness: 0.3, metallic: 0.8,
  });
  renderer.drawMesh('wedge', {
    x: x + rotX(0, -3.75 * scale, sinY, cosY),
    y: y + 0.58 * scale,
    z: z + rotZ(0, -3.75 * scale, sinY, cosY),
    ry: yaw + Math.PI,
    sx: 0.14 * scale, sy: 0.9 * scale, sz: 0.68 * scale,
    color: '#0f172a', roughness: 0.3, metallic: 0.75,
  });
  renderer.drawMesh('box', {
    x: x + rotX(0.18 * scale, -3.75 * scale, sinY, cosY),
    y: y + 0.65 * scale,
    z: z + rotZ(0.18 * scale, -3.75 * scale, sinY, cosY),
    ry: yaw, rx: rotorPhase * 1.9,
    sx: 0.04 * scale, sy: 0.82 * scale, sz: 0.12 * scale,
    color: '#cbd5e1', roughness: 0.3, metallic: 0.8, alpha: 0.75,
  });

  // Twin Landing Skids
  for (let side = -1; side <= 1; side += 2) {
    renderer.drawMesh('cyl', {
      x: x + rotX(side * 0.82 * scale, 0.1 * scale, sinY, cosY),
      y: y - 0.85 * scale,
      z: z + rotZ(side * 0.82 * scale, 0.1 * scale, sinY, cosY),
      rx: Math.PI * 0.5, ry: yaw,
      sx: 0.09 * scale, sy: 2.75 * scale, sz: 0.09 * scale,
      color: '#475569', roughness: 0.3, metallic: 0.9,
    });
  }

  // Rotor Mast + Twin Spinning Main Rotor Blades + Blur Disc
  renderer.drawMesh('cyl', {
    x, y: y + 0.72 * scale, z,
    sx: 0.22 * scale, sy: 0.45 * scale, sz: 0.22 * scale,
    color: '#475569', roughness: 0.25, metallic: 0.92,
  });
  for (let b = 0; b < 2; b++) {
    renderer.drawMesh('box', {
      x, y: y + 0.92 * scale, z,
      ry: rotorPhase + (b * Math.PI) * 0.5,
      sx: 6.4 * scale, sy: 0.04 * scale, sz: 0.22 * scale,
      color: '#1e293b', roughness: 0.35, metallic: 0.7,
    });
  }
  renderer.drawMesh('cyl', {
    x, y: y + 0.9 * scale, z,
    sx: 6.2 * scale, sy: 0.02 * scale, sz: 6.2 * scale,
    color: '#94a3b8', alpha: 0.16, roughness: 0.2,
  });

  // Blinking Red/Blue Strobe Beacons under belly
  const strobe = Math.sin(sirenPhase * 16) > 0;
  renderer.drawMesh('sphere', {
    x: x + rotX(-0.55 * scale, -0.4 * scale, sinY, cosY),
    y: y - 0.58 * scale,
    z: z + rotZ(-0.55 * scale, -0.4 * scale, sinY, cosY),
    sx: 0.2 * scale, sy: 0.2 * scale, sz: 0.2 * scale,
    color: '#ff2e55', emissive: '#ff2e55', emissiveMult: strobe ? 1.8 : 0.2,
  });
  renderer.drawMesh('sphere', {
    x: x + rotX(0.55 * scale, -0.4 * scale, sinY, cosY),
    y: y - 0.58 * scale,
    z: z + rotZ(0.55 * scale, -0.4 * scale, sinY, cosY),
    sx: 0.2 * scale, sy: 0.2 * scale, sz: 0.2 * scale,
    color: '#38bdf8', emissive: '#38bdf8', emissiveMult: strobe ? 0.2 : 1.8,
  });

  // Volumetric Searchlight Cone anchored from nose spotlight down onto target ground point
  if (searchlightX !== null && searchlightZ !== null) {
    const gx = searchlightX;
    const gz = searchlightZ;
    const bx = x + rotX(0, 1.35 * scale, sinY, cosY);
    const bz = z + rotZ(0, 1.35 * scale, sinY, cosY);
    mat4FromSegment(segMat, gx, 0.04, gz, bx, y - 0.42 * scale, bz, 3.1 * scale);
    renderer.drawMesh('cone', {
      model: segMat,
      color: '#e0f2fe',
      emissive: '#e0f2fe',
      emissiveMult: 0.65,
      alpha: 0.09,
    });
    renderer.drawMesh('cyl', {
      x: gx, y: 0.025, z: gz,
      sx: 4.8 * scale, sy: 0.015, sz: 4.8 * scale,
      color: '#e0f2fe', emissive: '#e0f2fe', emissiveMult: 0.7, alpha: 0.16,
    });
  }
}

export function drawHelicopterShadow(renderer, { x, z, scale = 1.0 }) {
  renderer.drawShadowMesh('box', {
    x, y: 7.4, z,
    sx: 2.2 * scale, sy: 0.9 * scale, sz: 3.6 * scale,
  });
}

/**
 * Collectible glowing armored Medkit / Trauma Plate crate.
 */
export function drawMedkit3D(renderer, x, z, timeSec) {
  const bobY = 0.42 + Math.sin(timeSec * 4.2) * 0.1;
  const spin = timeSec * 1.8;
  // Ground beacon ring
  renderer.drawMesh('torus', {
    x, y: 0.05, z, rz: Math.PI * 0.5,
    sx: 1.05 + Math.sin(timeSec * 5) * 0.12,
    sy: 1.05 + Math.sin(timeSec * 5) * 0.12,
    sz: 1.05,
    color: '#2ee59d', emissive: '#2ee59d', emissiveMult: 0.9, alpha: 0.55,
  });
  // Armored Trauma Case
  renderer.drawMesh('box', {
    x, y: bobY, z, ry: spin,
    sx: 0.72, sy: 0.44, sz: 0.54,
    color: '#f8fafc', roughness: 0.25, metallic: 0.45, tex: 'metal',
  });
  // Glowing Emerald Cross bars
  renderer.drawMesh('box', {
    x, y: bobY + 0.02, z, ry: spin,
    sx: 0.42, sy: 0.48, sz: 0.16,
    color: '#2ee59d', emissive: '#2ee59d', emissiveMult: 1.25,
  });
  renderer.drawMesh('box', {
    x, y: bobY + 0.02, z, ry: spin,
    sx: 0.16, sy: 0.48, sz: 0.42,
    color: '#2ee59d', emissive: '#2ee59d', emissiveMult: 1.25,
  });
}

/**
 * Tactical glowing lock-on floor ring around aimed target.
 */
export function drawTargetReticle3D(renderer, x, z, radius = 0.95, timeSec = 0, color = '#00e5c3') {
  const pulse = 1.0 + Math.sin(timeSec * 9) * 0.08;
  renderer.drawMesh('torus', {
    x, y: 0.04, z, rz: Math.PI * 0.5, ry: timeSec * 1.8,
    sx: radius * pulse, sy: radius * pulse, sz: radius * pulse,
    color, emissive: color, emissiveMult: 1.25, alpha: 0.75,
  });
}

/**
 * Clean 3D overhead armor/HP bar for heavy shield/boss units or damaged enemies.
 */
export function drawEnemyHpBar3D(renderer, x, y, z, hpRatio, width = 1.15, accentColor = '#ff4d8d') {
  const ratio = Math.max(0.02, Math.min(1, hpRatio));
  renderer.drawMesh('box', {
    x, y, z,
    sx: width + 0.08, sy: 0.12, sz: 0.07,
    color: '#090d16', roughness: 0.5,
  });
  const fillW = width * ratio;
  renderer.drawMesh('box', {
    x: x - (width - fillW) * 0.5, y, z: z + 0.02,
    sx: fillW, sy: 0.075, sz: 0.08,
    color: accentColor, emissive: accentColor, emissiveMult: 1.25,
  });
}

