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
 * Draws an articulated realistic human character (tactical operative, VCPD officer, SWAT, teller, or civilian)
 * using sculpted torso/head meshes, human skin & hair/headgear, tailored clothing, cowering pose, and firearm.
 */
export function drawCharacter3D(
  renderer,
  {
    x, y = 0, z,
    yaw = 0,
    bodyColor = '#00e5c3',
    accentColor = '#ff4d8d',
    headColor = '#d69e7e',
    skinColor = null,
    hairColor = '#1f1916',
    pantsColor = '#1b2032',
    role = 'combat',
    headgear = null,
    cowering = false,
    hasGlasses = false,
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

  const skin = skinColor || (headColor && headColor !== '#cbd5e1' ? headColor : '#d69e7e');
  const isCiv = role === 'civilian' || role === 'teller';
  const isPolice = role === 'cop' || role === 'swat';
  const resolvedGear = headgear || (hasHood ? 'hood' : hasShield ? 'helmet' : isPolice ? 'cap' : null);
  const effectiveCrouch = crouching || cowering;
  const effectiveWeapon = cowering ? 'none' : weaponId;

  const crouchDrop = effectiveCrouch ? (cowering ? 0.42 : 0.34) * scale : 0;
  const bob = moving ? Math.abs(Math.sin(walkPhase * 2)) * 0.055 * scale : 0;
  const flinchLean = flinch > 0 ? -0.34 * flinch : (cowering ? 0.22 : 0);
  const cy = y - crouchDrop + bob;

  const emissive = flashHit > 0 ? '#ffffff' : accentColor;
  const emMult = flashHit > 0 ? 0.72 * flashHit : (isCiv ? 0.0 : 0.04);

  const sinY = Math.sin(yaw);
  const cosY = Math.cos(yaw);

  // Articulated thighs + shins + knee pads + sculpted boots (continuous segments, zero floating balls)
  const swing = moving ? Math.sin(walkPhase) * 0.36 : 0;
  const kneeBendL = moving ? Math.max(0, Math.cos(walkPhase)) * 0.25 : (effectiveCrouch ? 0.55 : 0.04);
  const kneeBendR = moving ? Math.max(0, -Math.cos(walkPhase)) * 0.25 : (effectiveCrouch ? 0.55 : 0.04);
  const hipY = cy + 0.82 * scale;
  const ankleY = y + 0.09 * scale;
  const kneeBaseY = (hipY + ankleY) * 0.5 + (effectiveCrouch ? 0.06 : 0.02) * scale;

  for (let side = -1; side <= 1; side += 2) {
    const sw = side < 0 ? swing : -swing;
    const kBend = side < 0 ? kneeBendL : kneeBendR;
    const hipLx = side * 0.125 * scale;
    const kneeLz = (sw * 0.26 + kBend * 0.28) * scale;
    const ankleLz = sw * 0.44 * scale;

    const hipX = x + rotX(hipLx, 0, sinY, cosY);
    const hipZ = z + rotZ(hipLx, 0, sinY, cosY);
    const kneeX = x + rotX(hipLx, kneeLz, sinY, cosY);
    const kneeZ = z + rotZ(hipLx, kneeLz, sinY, cosY);
    const ankleX = x + rotX(hipLx, ankleLz, sinY, cosY);
    const ankleZ = z + rotZ(hipLx, ankleLz, sinY, cosY);

    // Thigh segment
    mat4FromSegment(segMat, hipX, hipY, hipZ, kneeX, kneeBaseY, kneeZ, 0.165 * scale);
    renderer.drawMesh('limb', {
      model: segMat,
      color: pantsColor, tex: 'pants', roughness: 0.84, metallic: 0.02,
      emissive, emissiveMult: emMult * 0.2,
    });

    // Shin segment
    mat4FromSegment(segMat, kneeX, kneeBaseY, kneeZ, ankleX, ankleY, ankleZ, 0.132 * scale);
    renderer.drawMesh('limb', {
      model: segMat,
      color: pantsColor, tex: 'pants', roughness: 0.84, metallic: 0.02,
    });

    // Subtle tactical knee pad for officers/operatives
    if (!isCiv) {
      renderer.drawMesh('box', {
        x: kneeX + rotX(0, 0.065 * scale, sinY, cosY),
        y: kneeBaseY,
        z: kneeZ + rotZ(0, 0.065 * scale, sinY, cosY),
        ry: yaw,
        sx: 0.12 * scale, sy: 0.12 * scale, sz: 0.06 * scale,
        color: '#181c24', roughness: 0.52, metallic: 0.2,
      });
    }

    // Sculpted Shoe / Tactical Boot
    renderer.drawMesh('boot', {
      x: ankleX + rotX(0, 0.055 * scale, sinY, cosY),
      y: y + 0.068 * scale,
      z: ankleZ + rotZ(0, 0.055 * scale, sinY, cosY),
      ry: yaw,
      sx: 0.14 * scale, sy: 0.13 * scale, sz: 0.26 * scale,
      color: isCiv ? '#292524' : '#11141c', roughness: 0.56, metallic: 0.08,
    });
  }

  // Tactical Utility Belt & Skin Neck
  const pelvisY = cy + 0.83 * scale;
  renderer.drawMesh('box', {
    x, y: pelvisY, z, ry: yaw, rx: flinchLean * 0.35,
    sx: 0.40 * scale, sy: 0.13 * scale, sz: 0.25 * scale,
    color: '#171920', roughness: 0.58, metallic: 0.14,
  });
  renderer.drawMesh('box', {
    x: x + rotX(0, 0.13 * scale, sinY, cosY),
    y: pelvisY,
    z: z + rotZ(0, 0.13 * scale, sinY, cosY),
    ry: yaw,
    sx: 0.075 * scale, sy: 0.055 * scale, sz: 0.025 * scale,
    color: '#94a3b8', roughness: 0.25, metallic: 0.88,
  });
  renderer.drawMesh('cyl', {
    x, y: cy + 1.40 * scale, z,
    sx: 0.105 * scale, sy: 0.15 * scale, sz: 0.105 * scale,
    color: skin, tex: 'skin', roughness: 0.68, metallic: 0.01,
  });

  // Sculpted Anatomical Human Torso with fabric weave
  const torsoY = cy + 1.15 * scale;
  renderer.drawMesh('torso', {
    x, y: torsoY, z,
    rx: flinchLean - recoil * 0.07, ry: yaw,
    sx: 0.62 * scale, sy: 0.62 * scale, sz: 0.43 * scale,
    color: bodyColor,
    tex: isCiv || isPolice ? 'uniform' : 'kevlar',
    roughness: isCiv ? 0.82 : 0.68,
    metallic: isCiv ? 0.02 : 0.08,
    emissive, emissiveMult: flashHit > 0 ? emMult : 0,
  });

  if (role === 'teller') {
    // Bank teller dress shirt collar & tie
    renderer.drawMesh('box', {
      x: x + rotX(0, 0.155 * scale, sinY, cosY),
      y: torsoY + 0.17 * scale,
      z: z + rotZ(0, 0.155 * scale, sinY, cosY),
      rx: flinchLean, ry: yaw,
      sx: 0.17 * scale, sy: 0.13 * scale, sz: 0.05 * scale,
      color: '#f8fafc', roughness: 0.72,
    });
    renderer.drawMesh('box', {
      x: x + rotX(0, 0.165 * scale, sinY, cosY),
      y: torsoY + 0.02 * scale,
      z: z + rotZ(0, 0.165 * scale, sinY, cosY),
      rx: flinchLean, ry: yaw,
      sx: 0.06 * scale, sy: 0.25 * scale, sz: 0.035 * scale,
      color: '#991b1b', roughness: 0.65,
    });
  } else if (!isCiv) {
    // Kevlar Tactical Plate Carrier Vest, Mag Pouches & Drop-Leg Holster
    renderer.drawMesh('box', {
      x: x + rotX(0, 0.02 * scale, sinY, cosY),
      y: torsoY + 0.03 * scale,
      z: z + rotZ(0, 0.02 * scale, sinY, cosY),
      rx: flinchLean - recoil * 0.07, ry: yaw,
      sx: 0.43 * scale, sy: 0.37 * scale, sz: 0.32 * scale,
      color: '#1b2029', roughness: 0.64, metallic: 0.1, tex: 'kevlar',
    });
    for (let p = -1; p <= 1; p++) {
      renderer.drawMesh('box', {
        x: x + rotX(p * 0.095 * scale, 0.185 * scale, sinY, cosY),
        y: torsoY - 0.08 * scale,
        z: z + rotZ(p * 0.095 * scale, 0.185 * scale, sinY, cosY),
        rx: flinchLean, ry: yaw,
        sx: 0.07 * scale, sy: 0.12 * scale, sz: 0.045 * scale,
        color: '#141820', roughness: 0.72,
      });
    }
    renderer.drawMesh('box', {
      x: x + rotX(0.21 * scale, -0.02 * scale, sinY, cosY),
      y: pelvisY - 0.04 * scale,
      z: z + rotZ(0.21 * scale, -0.02 * scale, sinY, cosY),
      ry: yaw,
      sx: 0.075 * scale, sy: 0.18 * scale, sz: 0.115 * scale,
      color: '#10131a', roughness: 0.58, metallic: 0.18,
    });
    if (isPolice) {
      // Metallic gold/brass police shield badge on left chest
      renderer.drawMesh('box', {
        x: x + rotX(-0.11 * scale, 0.185 * scale, sinY, cosY),
        y: torsoY + 0.11 * scale,
        z: z + rotZ(-0.11 * scale, 0.185 * scale, sinY, cosY),
        rx: flinchLean, ry: yaw,
        sx: 0.07 * scale, sy: 0.082 * scale, sz: 0.028 * scale,
        color: '#eab308', roughness: 0.22, metallic: 0.88,
      });
    } else {
      // Tactical shoulder radio mic
      renderer.drawMesh('box', {
        x: x + rotX(0.11 * scale, 0.185 * scale, sinY, cosY),
        y: torsoY + 0.11 * scale,
        z: z + rotZ(0.11 * scale, 0.185 * scale, sinY, cosY),
        rx: flinchLean, ry: yaw,
        sx: 0.065 * scale, sy: 0.095 * scale, sz: 0.036 * scale,
        color: '#11151d', roughness: 0.42, metallic: 0.3,
      });
    }
    renderer.drawMesh('box', {
      x: x + rotX(0, -0.205 * scale, sinY, cosY),
      y: torsoY + 0.01 * scale,
      z: z + rotZ(0, -0.205 * scale, sinY, cosY),
      rx: flinchLean, ry: yaw,
      sx: 0.28 * scale, sy: 0.34 * scale, sz: 0.13 * scale,
      color: '#141923', roughness: 0.72, tex: 'kevlar',
    });
  }

  // Continuous Articulated Shoulder -> Elbow -> Wrist Arms + Sculpted Hands
  const sleeveColor = isCiv || isPolice ? bodyColor : '#1b2236';
  const forearmTex = isCiv ? 'skin' : 'uniform';
  const forearmCol = isCiv ? skin : sleeveColor;
  const handCol = isCiv ? skin : '#1a1d24';
  const kickBack = recoil * 0.12 * scale;
  const shY = torsoY + 0.20 * scale;

  const drawArmChain = (side, elbLx, elbY, elbLz, wrLx, wrY, wrLz, handYaw = yaw) => {
    const shX = x + rotX(side * 0.26 * scale, 0, sinY, cosY);
    const shZ = z + rotZ(side * 0.26 * scale, 0, sinY, cosY);
    const elbX = x + rotX(elbLx * scale, elbLz * scale, sinY, cosY);
    const elbZ = z + rotZ(elbLx * scale, elbLz * scale, sinY, cosY);
    const wrX = x + rotX(wrLx * scale, wrLz * scale, sinY, cosY);
    const wrZ = z + rotZ(wrLx * scale, wrLz * scale, sinY, cosY);

    mat4FromSegment(segMat, shX, shY, shZ, elbX, elbY, elbZ, 0.125 * scale);
    renderer.drawMesh('limb', {
      model: segMat, color: sleeveColor, tex: 'uniform', roughness: 0.78,
      emissive, emissiveMult: flashHit > 0 ? emMult * 0.3 : 0,
    });
    mat4FromSegment(segMat, elbX, elbY, elbZ, wrX, wrY, wrZ, 0.105 * scale);
    renderer.drawMesh('limb', {
      model: segMat, color: forearmCol, tex: forearmTex, roughness: isCiv ? 0.68 : 0.76,
    });
    // Sculpted palm + fingers box instead of sphere ball
    renderer.drawMesh('box', {
      x: wrX, y: wrY, z: wrZ, ry: handYaw,
      sx: 0.068 * scale, sy: 0.075 * scale, sz: 0.095 * scale,
      color: handCol, tex: isCiv ? 'skin' : null, roughness: isCiv ? 0.68 : 0.64,
    });
  };

  if (cowering) {
    drawArmChain(-1, -0.34, torsoY + 0.16 * scale, 0.14, -0.21, torsoY + 0.43 * scale, 0.25, yaw);
    drawArmChain(1, 0.34, torsoY + 0.16 * scale, 0.14, 0.21, torsoY + 0.43 * scale, 0.25, yaw);
  } else if (effectiveWeapon === 'none') {
    for (let side = -1; side <= 1; side += 2) {
      const armSw = (side < 0 ? -swing : swing) * 0.65;
      drawArmChain(
        side,
        side * 0.31, torsoY - 0.03 * scale, armSw * 0.16,
        side * 0.29, torsoY - 0.26 * scale, armSw * 0.38,
        yaw
      );
    }
  } else {
    // Realistic two-handed shooting stance
    drawArmChain(1, 0.29, torsoY - 0.01 * scale, 0.14 - recoil * 0.06, 0.16, torsoY + 0.06 * scale, 0.40 - recoil * 0.12, yaw);
    drawArmChain(-1, -0.24, torsoY - 0.04 * scale, 0.18 - recoil * 0.06, 0.10, torsoY + 0.06 * scale, 0.50 - recoil * 0.12, yaw);
  }

  // Sculpted Realistic Adult Human Head (1:7.5 ratio) + Face UV Texture + Fitted Hair/Cap/Helmet
  const headY = cy + 1.56 * scale;
  const hOx = rotX(0, -flinchLean * 0.16 * scale, sinY, cosY);
  const hOz = rotZ(0, -flinchLean * 0.16 * scale, sinY, cosY);
  renderer.drawMesh('head', {
    x: x + hOx, y: headY, z: z + hOz,
    ry: yaw, rx: flinchLean * 0.35,
    sx: 0.215 * scale, sy: 0.255 * scale, sz: 0.235 * scale,
    color: skin, tex: 'face', roughness: 0.66, metallic: 0.01,
    emissive: flashHit > 0 ? '#ffffff' : '#000000',
    emissiveMult: flashHit > 0 ? 0.55 * flashHit : 0,
  });

  // Left & Right Proportional Ears
  if (resolvedGear !== 'helmet' && resolvedGear !== 'hood') {
    for (let side = -1; side <= 1; side += 2) {
      renderer.drawMesh('sphere', {
        x: x + hOx + rotX(side * 0.108 * scale, -0.008 * scale, sinY, cosY),
        y: headY - 0.008 * scale,
        z: z + hOz + rotZ(side * 0.108 * scale, -0.008 * scale, sinY, cosY),
        ry: yaw,
        sx: 0.025 * scale, sy: 0.056 * scale, sz: 0.036 * scale,
        color: skin, tex: 'skin', roughness: 0.7,
      });
    }
  }

  if (resolvedGear === 'helmet') {
    // SWAT Ballistic Helmet hugging cranium + Smoked Polycarbonate Visor
    renderer.drawMesh('sphere', {
      x: x + hOx, y: headY + 0.048 * scale, z: z + hOz,
      ry: yaw,
      sx: 0.245 * scale, sy: 0.195 * scale, sz: 0.258 * scale,
      color: '#1d222b', roughness: 0.42, metallic: 0.35,
    });
    renderer.drawMesh('box', {
      x: x + hOx + rotX(0, 0.108 * scale, sinY, cosY),
      y: headY + 0.012 * scale,
      z: z + hOz + rotZ(0, 0.108 * scale, sinY, cosY),
      ry: yaw,
      sx: 0.175 * scale, sy: 0.058 * scale, sz: 0.042 * scale,
      color: '#11161f', roughness: 0.1, metallic: 0.88,
    });
  } else if (resolvedGear === 'hood') {
    // Sniper Tactical Balaclava / Hood + Matte Goggles
    renderer.drawMesh('cone', {
      x: x + hOx, y: headY + 0.065 * scale, z: z + hOz,
      ry: yaw,
      sx: 0.248 * scale, sy: 0.26 * scale, sz: 0.258 * scale,
      color: '#252b34', roughness: 0.78, metallic: 0.04,
    });
    renderer.drawMesh('box', {
      x: x + hOx + rotX(0, 0.106 * scale, sinY, cosY),
      y: headY + 0.012 * scale,
      z: z + hOz + rotZ(0, 0.106 * scale, sinY, cosY),
      ry: yaw,
      sx: 0.168 * scale, sy: 0.052 * scale, sz: 0.042 * scale,
      color: '#0d1016', roughness: 0.1, metallic: 0.88,
    });
  } else if (resolvedGear === 'cap') {
    // Police Peaked Officer Cap + Brim + Brass Cap Shield
    renderer.drawMesh('sphere', {
      x: x + hOx, y: headY + 0.055 * scale, z: z + hOz,
      ry: yaw,
      sx: 0.228 * scale, sy: 0.15 * scale, sz: 0.242 * scale,
      color: '#141a24', roughness: 0.56,
    });
    renderer.drawMesh('box', {
      x: x + hOx + rotX(0, 0.125 * scale, sinY, cosY),
      y: headY + 0.046 * scale,
      z: z + hOz + rotZ(0, 0.125 * scale, sinY, cosY),
      ry: yaw, rx: 0.15,
      sx: 0.175 * scale, sy: 0.02 * scale, sz: 0.105 * scale,
      color: '#0b0e14', roughness: 0.32, metallic: 0.2,
    });
    renderer.drawMesh('box', {
      x: x + hOx + rotX(0, 0.115 * scale, sinY, cosY),
      y: headY + 0.082 * scale,
      z: z + hOz + rotZ(0, 0.115 * scale, sinY, cosY),
      ry: yaw,
      sx: 0.042 * scale, sy: 0.038 * scale, sz: 0.02 * scale,
      color: '#d4a72c', roughness: 0.24, metallic: 0.88,
    });
  } else {
    // Natural Cranium-Hugging Hair
    renderer.drawMesh('sphere', {
      x: x + hOx + rotX(0, -0.015 * scale, sinY, cosY),
      y: headY + 0.062 * scale,
      z: z + hOz + rotZ(0, -0.015 * scale, sinY, cosY),
      ry: yaw,
      sx: 0.218 * scale, sy: 0.14 * scale, sz: 0.23 * scale,
      color: hairColor, roughness: 0.85, metallic: 0.02,
    });
  }

  // Optional Aviator Sunglasses (eyes & brows are rendered cleanly via UV-aligned face texture!)
  if (resolvedGear !== 'helmet' && resolvedGear !== 'hood' && (hasGlasses || role === 'player')) {
    renderer.drawMesh('box', {
      x: x + hOx + rotX(0, 0.106 * scale, sinY, cosY),
      y: headY + 0.016 * scale,
      z: z + hOz + rotZ(0, 0.106 * scale, sinY, cosY),
      ry: yaw,
      sx: 0.155 * scale, sy: 0.038 * scale, sz: 0.032 * scale,
      color: '#0b0e14', roughness: 0.1, metallic: 0.88,
    });
  }

  if (effectiveWeapon === 'none') return;

  // Realistic Gunmetal Firearm Silhouette
  const gunBaseFwd = 0.44 * scale - kickBack;
  const gunLx = 0.16 * scale;
  const gx = x + rotX(gunLx, gunBaseFwd, sinY, cosY);
  const gz = z + rotZ(gunLx, gunBaseFwd, sinY, cosY);
  const gy = torsoY + 0.08 * scale;
  const gunTilt = -recoil * 0.2;

  if (weaponId === 'pistol') {
    renderer.drawMesh('pistolSlide', {
      x: gx, y: gy + 0.02 * scale, z: gz, ry: yaw, rx: gunTilt,
      sx: 0.052 * scale, sy: 0.056 * scale, sz: 0.26 * scale,
      color: '#6b7280', tex: 'gunmetal', roughness: 0.34, metallic: 0.85,
    });
    renderer.drawMesh('box', {
      x: x + rotX(gunLx, gunBaseFwd - 0.05 * scale, sinY, cosY),
      y: gy - 0.04 * scale,
      z: z + rotZ(gunLx, gunBaseFwd - 0.05 * scale, sinY, cosY),
      ry: yaw, rx: 0.22 + gunTilt,
      sx: 0.045 * scale, sy: 0.11 * scale, sz: 0.055 * scale,
      color: '#181c24', roughness: 0.68,
    });
  } else if (weaponId === 'shotgun') {
    renderer.drawMesh('box', {
      x: gx, y: gy, z: gz, ry: yaw, rx: gunTilt,
      sx: 0.075 * scale, sy: 0.105 * scale, sz: 0.56 * scale,
      color: '#374151', tex: 'gunmetal', roughness: 0.38, metallic: 0.78,
    });
    renderer.drawMesh('cyl', {
      x: x + rotX(gunLx, gunBaseFwd + 0.26 * scale, sinY, cosY),
      y: gy + 0.02 * scale,
      z: z + rotZ(gunLx, gunBaseFwd + 0.26 * scale, sinY, cosY),
      rx: Math.PI * 0.5 + gunTilt, ry: yaw,
      sx: 0.048 * scale, sy: 0.44 * scale, sz: 0.048 * scale,
      color: '#4b5563', tex: 'gunmetal', roughness: 0.28, metallic: 0.9,
    });
  } else {
    const isSniper = weaponId === 'sniper';
    const isSmg = weaponId === 'smg';
    const len = (isSniper ? 0.78 : isSmg ? 0.44 : 0.62) * scale;
    renderer.drawMesh('box', {
      x: gx, y: gy, z: gz, ry: yaw, rx: gunTilt,
      sx: 0.072 * scale, sy: 0.105 * scale, sz: len,
      color: '#374151', tex: 'gunmetal', roughness: 0.34, metallic: 0.82,
    });
    renderer.drawMesh('cyl', {
      x: x + rotX(gunLx, gunBaseFwd + len * 0.5, sinY, cosY),
      y: gy + 0.015 * scale,
      z: z + rotZ(gunLx, gunBaseFwd + len * 0.5, sinY, cosY),
      rx: Math.PI * 0.5 + gunTilt, ry: yaw,
      sx: 0.038 * scale, sy: (isSniper ? 0.52 : 0.28) * scale, sz: 0.038 * scale,
      color: '#4b5563', tex: 'gunmetal', roughness: 0.26, metallic: 0.9,
    });
    renderer.drawMesh('box', {
      x: x + rotX(gunLx, gunBaseFwd + 0.04 * scale, sinY, cosY),
      y: gy - 0.11 * scale,
      z: z + rotZ(gunLx, gunBaseFwd + 0.04 * scale, sinY, cosY),
      ry: yaw, rx: 0.18,
      sx: 0.048 * scale, sy: (isSmg ? 0.2 : 0.15) * scale, sz: 0.075 * scale,
      color: '#11161f', roughness: 0.5, metallic: 0.45,
    });
    renderer.drawMesh('cyl', {
      x: gx, y: gy + 0.085 * scale, z: gz,
      rx: Math.PI * 0.5, ry: yaw,
      sx: (isSniper ? 0.06 : 0.045) * scale, sy: (isSniper ? 0.24 : 0.11) * scale, sz: (isSniper ? 0.06 : 0.045) * scale,
      color: '#11161f', roughness: 0.25, metallic: 0.88,
    });
  }

  // Optional 3D Muzzle Flash Starburst at barrel tip during recoil spike
  if (recoil > 0.58) {
    const tipDist = (weaponId === 'sniper' ? 1.15 : weaponId === 'pistol' ? 0.72 : 0.96) * scale;
    const fx = x + rotX(gunLx, tipDist, sinY, cosY);
    const fz = z + rotZ(gunLx, tipDist, sinY, cosY);
    const fScale = (0.16 + (recoil - 0.58) * 0.42) * scale;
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
    renderer.drawMesh('box', {
      x: sxPos, y: cy + 0.65 * scale, z: szPos, ry: yaw,
      sx: 0.78 * scale, sy: 0.85 * scale, sz: 0.08 * scale,
      color: '#1b2029', roughness: 0.42, metallic: 0.65, tex: 'metal',
    });
    for (let wing = -1; wing <= 1; wing += 2) {
      renderer.drawMesh('box', {
        x: x + rotX(shLx + wing * 0.42 * scale, shLz - 0.07 * scale, sinY, cosY),
        y: cy + 0.88 * scale,
        z: z + rotZ(shLx + wing * 0.42 * scale, shLz - 0.07 * scale, sinY, cosY),
        ry: yaw - wing * 0.45,
        sx: 0.18 * scale, sy: 1.24 * scale, sz: 0.06 * scale,
        color: '#12161f', roughness: 0.42, metallic: 0.7,
      });
    }
    renderer.drawMesh('box', {
      x: sxPos, y: cy + 1.44 * scale, z: szPos, ry: yaw,
      sx: 0.78 * scale, sy: 0.14 * scale, sz: 0.09 * scale,
      color: '#11161f', roughness: 0.35, metallic: 0.75,
    });
    renderer.drawMesh('box', {
      x: sxPos, y: cy + 1.22 * scale, z: szPos, ry: yaw,
      sx: 0.62 * scale, sy: 0.3 * scale, sz: 0.05 * scale,
      color: '#475569', roughness: 0.08, metallic: 0.7, alpha: 0.52,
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
 * Draws an articulated 16-joint Verlet ragdoll body using sculpted human torso,
 * continuous clothed limbs, sculpted boots, skin hands, and sculpted human head/hair.
 */
export function drawRagdoll3D(renderer, body) {
  if (!body || !body.active) return;
  const pos = body.pos;
  const px = pos[JOINT.PELVIS * 3];
  const pz = pos[JOINT.PELVIS * 3 + 2];
  renderer.drawShadowBlob(px, pz, 0.72 * body.scale, 0.30 * body.fadeAlpha);

  const skinCol = '#cfa082';
  for (let i = 0; i < RENDER_BONES.length; i++) {
    const [a, b, r] = RENDER_BONES[i];
    const ia = a * 3;
    const ib = b * 3;
    const isTorso = i <= 1;
    const isNeck = i === 2;
    const isLeg = i >= 9;
    const thick = (isTorso ? r * 2.15 : isNeck ? r * 1.45 : r * 1.72) * body.scale;
    mat4FromSegment(
      segMat,
      pos[ia], pos[ia + 1], pos[ia + 2],
      pos[ib], pos[ib + 1], pos[ib + 2],
      thick
    );
    renderer.drawMesh(isTorso ? 'torso' : 'limb', {
      model: segMat,
      color: isTorso ? body.color : isNeck ? skinCol : '#232833',
      tex: isTorso ? 'uniform' : isNeck ? 'skin' : isLeg ? 'pants' : 'uniform',
      roughness: isTorso ? 0.72 : 0.82,
      metallic: isTorso ? 0.08 : 0.02,
      alpha: body.fadeAlpha,
    });
  }

  // Sculpted gloved hands & tactical boots (zero oversized sphere joints)
  for (const wIdx of [JOINT.L_WRIST, JOINT.R_WRIST]) {
    const o = wIdx * 3;
    renderer.drawMesh('box', {
      x: pos[o], y: pos[o + 1], z: pos[o + 2],
      sx: 0.082 * body.scale, sy: 0.072 * body.scale, sz: 0.10 * body.scale,
      color: '#1a1d24', roughness: 0.66, alpha: body.fadeAlpha,
    });
  }
  for (const [kIdx, aIdx] of [[JOINT.L_KNEE, JOINT.L_ANKLE], [JOINT.R_KNEE, JOINT.R_ANKLE]]) {
    const ko = kIdx * 3;
    const ao = aIdx * 3;
    const footYaw = Math.atan2(pos[ao] - pos[ko], pos[ao + 2] - pos[ko + 2]);
    renderer.drawMesh('boot', {
      x: pos[ao], y: pos[ao + 1] - 0.02 * body.scale, z: pos[ao + 2],
      ry: Number.isFinite(footYaw) ? footYaw : 0,
      sx: 0.135 * body.scale, sy: 0.125 * body.scale, sz: 0.24 * body.scale,
      color: '#11141c', roughness: 0.58, alpha: body.fadeAlpha,
    });
  }

  // Sculpted realistic adult human head + UV-aligned face + hair/helmet cap
  const hx = pos[JOINT.HEAD * 3];
  const hy = pos[JOINT.HEAD * 3 + 1];
  const hz = pos[JOINT.HEAD * 3 + 2];
  renderer.drawMesh('head', {
    x: hx, y: hy, z: hz,
    sx: 0.215 * body.scale, sy: 0.25 * body.scale, sz: 0.23 * body.scale,
    color: skinCol, tex: 'face', roughness: 0.66, metallic: 0.01,
    alpha: body.fadeAlpha,
  });
  renderer.drawMesh('sphere', {
    x: hx, y: hy + 0.048 * body.scale, z: hz,
    sx: 0.225 * body.scale, sy: 0.145 * body.scale, sz: 0.23 * body.scale,
    color: '#1b1f29', roughness: 0.62, metallic: 0.16,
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
    isSuv = false,
    isCivilian = false,
    isApc = false,
    openDoors = false,
    sirenPhase = 0,
    scale = 1.0,
  }
) {
  const sinY = Math.sin(yaw);
  const cosY = Math.cos(yaw);
  const w = (isApc ? 2.45 : isSuv ? 2.02 : 1.88) * scale;
  const d = (isApc ? 4.75 : isSuv ? 4.35 : 4.05) * scale;

  renderer.drawShadowBlob(x, z, w * 1.32, 0.42);

  // 4 Wheels (Rubber Torus Tire + Brake Rotor + Alloy Rim)
  const wheelY = (isApc ? 0.48 : isSuv ? 0.39 : 0.34) * scale;
  const wheelS = (isApc ? 1.18 : isSuv ? 0.98 : 0.88) * scale;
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
    renderer.drawMesh('torus', {
      x: wx, y: y + wheelY, z: wz,
      ry: wYaw, rx: wheelSpin,
      sx: wheelS * 0.85, sy: wheelS, sz: wheelS,
      color: '#10131c', roughness: 0.86, metallic: 0.04,
    });
    renderer.drawMesh('cyl', {
      x: wx, y: y + wheelY, z: wz,
      ry: wYaw, rx: wheelSpin, rz: Math.PI * 0.5,
      sx: wheelS * 0.72, sy: 0.18 * scale, sz: wheelS * 0.72,
      color: '#e2e8f0', tex: 'alloyWheel', roughness: 0.26, metallic: 0.85,
    });
  }

  if (isApc) {
    // --- SWAT ARMORED APC BOSS ---
    renderer.drawMesh('box', {
      x, y: y + 1.02 * scale, z, ry: yaw, rz: roll, rx: pitch,
      sx: w, sy: 0.96 * scale, sz: d * 0.78,
      color: '#161b29', roughness: 0.38, metallic: 0.72, tex: 'metal',
    });
    renderer.drawMesh('wedge', {
      x: x + rotX(0, d * 0.44, sinY, cosY),
      y: y + 0.94 * scale,
      z: z + rotZ(0, d * 0.44, sinY, cosY),
      ry: yaw, rz: roll,
      sx: w * 0.96, sy: 0.82 * scale, sz: d * 0.24,
      color: '#1e2538', roughness: 0.35, metallic: 0.78, tex: 'metal',
    });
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
    // --- SCULPTED POLICE SUV / SPORTS GETAWAY / CIVILIAN SEDAN ---
    const bodyMesh = isSuv ? 'suvBody' : 'carBody';
    const cabinMesh = isSuv ? 'suvCabin' : 'carCabin';
    const bodyY = (isSuv ? 0.62 : 0.46) * scale;
    const bodyH = (isSuv ? 0.72 : 0.56) * scale;
    const cabinY = (isSuv ? 1.15 : 0.86) * scale;
    const cabinH = (isSuv ? 0.56 : 0.46) * scale;
    const roofY = (isSuv ? 1.42 : 1.07) * scale;

    renderer.drawMesh(bodyMesh, {
      x, y: y + bodyY, z, ry: yaw, rz: roll, rx: pitch,
      sx: w, sy: bodyH, sz: d,
      color: isPolice ? '#111419' : bodyColor,
      roughness: isCivilian || isPolice ? 0.18 : 0.12,
      metallic: isCivilian ? 0.62 : 0.72,
    });
    // Painted Cabin Body Pillars + Distinct Smoked Glass Windshields & Side Windows
    renderer.drawMesh(cabinMesh, {
      x: x + rotX(0, isSuv ? -d * 0.08 : -d * 0.04, sinY, cosY),
      y: y + cabinY,
      z: z + rotZ(0, isSuv ? -d * 0.08 : -d * 0.04, sinY, cosY),
      ry: yaw, rz: roll, rx: pitch,
      sx: w * (isSuv ? 0.88 : 0.84), sy: cabinH, sz: d * (isSuv ? 0.70 : 0.62),
      color: isPolice ? '#111419' : bodyColor, roughness: 0.18, metallic: 0.62,
    });
    // Sloped Front Windshield + Rear Window + Side Window Strips
    renderer.drawMesh('box', {
      x: x + rotX(0, isSuv ? d * 0.14 : d * 0.14, sinY, cosY),
      y: y + cabinY + 0.03 * scale,
      z: z + rotZ(0, isSuv ? d * 0.14 : d * 0.14, sinY, cosY),
      ry: yaw, rz: roll, rx: pitch - 0.66,
      sx: w * 0.72, sy: cabinH * 0.86, sz: 0.04 * scale,
      color: '#0e1520', roughness: 0.04, metallic: 0.94,
    });
    renderer.drawMesh('box', {
      x: x + rotX(0, isSuv ? -d * 0.34 : -d * 0.25, sinY, cosY),
      y: y + cabinY + 0.03 * scale,
      z: z + rotZ(0, isSuv ? -d * 0.34 : -d * 0.25, sinY, cosY),
      ry: yaw, rz: roll, rx: pitch + 0.68,
      sx: w * 0.70, sy: cabinH * 0.82, sz: 0.04 * scale,
      color: '#0e1520', roughness: 0.04, metallic: 0.94,
    });
    for (let side = -1; side <= 1; side += 2) {
      renderer.drawMesh('box', {
        x: x + rotX(side * w * (isSuv ? 0.40 : 0.38), isSuv ? -d * 0.08 : -d * 0.04, sinY, cosY),
        y: y + cabinY + 0.02 * scale,
        z: z + rotZ(side * w * (isSuv ? 0.40 : 0.38), isSuv ? -d * 0.08 : -d * 0.04, sinY, cosY),
        ry: yaw, rz: roll, rx: pitch,
        sx: 0.05 * scale, sy: cabinH * 0.56, sz: d * (isSuv ? 0.46 : 0.38),
        color: '#0e1520', roughness: 0.04, metallic: 0.94,
      });
    }
    // Painted Roof Cap (Police SUV features crisp white roof panel matching 729 cruiser)
    renderer.drawMesh('box', {
      x: x + rotX(0, isSuv ? -d * 0.08 : -d * 0.05, sinY, cosY),
      y: y + roofY,
      z: z + rotZ(0, isSuv ? -d * 0.08 : -d * 0.05, sinY, cosY),
      ry: yaw, rz: roll,
      sx: w * (isSuv ? 0.66 : 0.56), sy: 0.045 * scale, sz: d * (isSuv ? 0.42 : 0.26),
      color: isPolice ? '#f4f6f8' : bodyColor,
      roughness: 0.18, metallic: 0.55,
    });

    if (isPolice) {
      // Side Door "POLICE 729" Livery Panels on both flanks + push-bar bumper
      for (let side = -1; side <= 1; side += 2) {
        renderer.drawMesh('box', {
          x: x + rotX(side * w * 0.495, 0, sinY, cosY),
          y: y + bodyY - 0.02 * scale,
          z: z + rotZ(side * w * 0.495, 0, sinY, cosY),
          ry: yaw, rz: roll,
          sx: 0.04 * scale, sy: bodyH * 0.74, sz: d * 0.46,
          color: '#ffffff', tex: 'policeLivery', roughness: 0.24, metallic: 0.2,
        });
      }
      renderer.drawMesh('box', {
        x: x + rotX(0, d * 0.51, sinY, cosY),
        y: y + bodyY - 0.12 * scale,
        z: z + rotZ(0, d * 0.51, sinY, cosY),
        ry: yaw,
        sx: w * 0.54, sy: 0.26 * scale, sz: 0.14 * scale,
        color: '#181c24', roughness: 0.35, metallic: 0.85,
      });
      if (openDoors) {
        for (let side = -1; side <= 1; side += 2) {
          const dAng = yaw - side * 0.9;
          const doorX = x + rotX(side * (w * 0.5 + 0.34 * scale), d * 0.06, sinY, cosY);
          const doorZ = z + rotZ(side * (w * 0.5 + 0.34 * scale), d * 0.06, sinY, cosY);
          renderer.drawMesh('box', {
            x: doorX, y: y + 0.58 * scale, z: doorZ, ry: dAng,
            sx: 0.08 * scale, sy: 0.56 * scale, sz: 0.96 * scale,
            color: '#f4f6f8', tex: 'policeLivery', roughness: 0.24, metallic: 0.25,
          });
          renderer.drawMesh('box', {
            x: doorX, y: y + 0.98 * scale, z: doorZ, ry: dAng,
            sx: 0.06 * scale, sy: 0.28 * scale, sz: 0.82 * scale,
            color: '#0f172a', roughness: 0.1, metallic: 0.88, alpha: 0.72,
          });
        }
      }
    }

    // Rear GT Wing Spoiler (player sports getaway car) & Dual Chrome Exhaust Tips (all cars/SUVs)
    if (!isPolice && !isCivilian) {
      renderer.drawMesh('box', {
        x: x + rotX(0, -d * 0.44, sinY, cosY),
        y: y + 0.84 * scale,
        z: z + rotZ(0, -d * 0.44, sinY, cosY),
        ry: yaw, rz: roll,
        sx: w * 0.9, sy: 0.055 * scale, sz: 0.24 * scale,
        color: '#0f172a', roughness: 0.22, metallic: 0.75,
      });
    }
    if (!isCivilian) {
      for (let side = -1; side <= 1; side += 2) {
        renderer.drawMesh('cyl', {
          x: x + rotX(side * w * 0.26, -d * 0.49, sinY, cosY),
          y: y + 0.26 * scale,
          z: z + rotZ(side * w * 0.26, -d * 0.49, sinY, cosY),
          rx: Math.PI * 0.5, ry: yaw,
          sx: 0.13 * scale, sy: 0.16 * scale, sz: 0.13 * scale,
          color: '#cbd5e1', roughness: 0.16, metallic: 0.95,
        });
      }
    }

    // Side Wing Mirrors
    for (let side = -1; side <= 1; side += 2) {
      renderer.drawMesh('box', {
        x: x + rotX(side * w * 0.48, d * 0.12, sinY, cosY),
        y: y + (isSuv ? 0.92 : 0.73) * scale,
        z: z + rotZ(side * w * 0.48, d * 0.12, sinY, cosY),
        ry: yaw,
        sx: 0.15 * scale, sy: 0.085 * scale, sz: 0.13 * scale,
        color: isPolice ? '#f4f6f8' : bodyColor, roughness: 0.2, metallic: 0.6,
      });
    }
    // Front Recessed Radiator Grille + Chrome Trim Slats
    renderer.drawMesh('box', {
      x: x + rotX(0, d * 0.475, sinY, cosY),
      y: y + (isSuv ? 0.52 : 0.38) * scale,
      z: z + rotZ(0, d * 0.475, sinY, cosY),
      ry: yaw,
      sx: w * 0.46, sy: 0.16 * scale, sz: 0.06 * scale,
      color: '#090d16', roughness: 0.4, metallic: 0.65,
    });
    renderer.drawMesh('box', {
      x: x + rotX(0, d * 0.492, sinY, cosY),
      y: y + (isSuv ? 0.52 : 0.38) * scale,
      z: z + rotZ(0, d * 0.492, sinY, cosY),
      ry: yaw,
      sx: w * 0.42, sy: 0.03 * scale, sz: 0.04 * scale,
      color: '#cbd5e1', roughness: 0.22, metallic: 0.9,
    });
    // Rear License Plate Panel
    renderer.drawMesh('box', {
      x: x + rotX(0, -d * 0.49, sinY, cosY),
      y: y + (isSuv ? 0.54 : 0.42) * scale,
      z: z + rotZ(0, -d * 0.49, sinY, cosY),
      ry: yaw,
      sx: 0.42 * scale, sy: 0.16 * scale, sz: 0.03 * scale,
      color: '#e5e7eb', roughness: 0.4,
    });
  }

  // Dual Headlights (+Z front) & Crimson Taillights (-Z back)
  for (let side = -1; side <= 1; side += 2) {
    const hlX = side * w * 0.34;
    renderer.drawMesh('box', {
      x: x + rotX(hlX, d * 0.48, sinY, cosY),
      y: y + (isApc ? 1.1 : isSuv ? 0.68 : 0.5) * scale,
      z: z + rotZ(hlX, d * 0.48, sinY, cosY),
      ry: yaw,
      sx: 0.28 * scale, sy: 0.095 * scale, sz: 0.08 * scale,
      color: '#f8fafc', emissive: '#e0f2fe', emissiveMult: 0.55, roughness: 0.1,
    });
    renderer.drawMesh('box', {
      x: x + rotX(hlX, -d * 0.48, sinY, cosY),
      y: y + (isApc ? 1.05 : isSuv ? 0.74 : 0.53) * scale,
      z: z + rotZ(hlX, -d * 0.48, sinY, cosY),
      ry: yaw,
      sx: 0.34 * scale, sy: 0.105 * scale, sz: 0.075 * scale,
      color: '#b91c1c', emissive: '#dc2626', emissiveMult: 0.65, roughness: 0.12,
    });
  }

  // Police flashing red/blue lightbar with chrome mounting rail
  if (isPolice) {
    const flash = Math.sin(sirenPhase * 15) > 0;
    const barY = y + (isApc ? 1.92 : isSuv ? 1.50 : 1.16) * scale;
    const barZ = isApc ? 0.35 * scale : -d * 0.05;
    renderer.drawMesh('box', {
      x: x + rotX(0, barZ, sinY, cosY),
      y: barY - 0.05 * scale,
      z: z + rotZ(0, barZ, sinY, cosY),
      ry: yaw,
      sx: 1.12 * scale, sy: 0.035 * scale, sz: 0.24 * scale,
      color: '#cbd5e1', roughness: 0.2, metallic: 0.92,
    });
    renderer.drawMesh('box', {
      x: x + rotX(-0.35 * scale, barZ, sinY, cosY),
      y: barY,
      z: z + rotZ(-0.35 * scale, barZ, sinY, cosY),
      ry: yaw,
      sx: 0.44 * scale, sy: 0.11 * scale, sz: 0.22 * scale,
      color: '#ef4444', emissive: '#ef4444', emissiveMult: flash ? 1.5 : 0.15,
    });
    renderer.drawMesh('box', {
      x: x + rotX(0.35 * scale, barZ, sinY, cosY),
      y: barY,
      z: z + rotZ(0.35 * scale, barZ, sinY, cosY),
      ry: yaw,
      sx: 0.44 * scale, sy: 0.11 * scale, sz: 0.22 * scale,
      color: '#3b82f6', emissive: '#3b82f6', emissiveMult: flash ? 0.15 : 1.5,
    });
  }
}

export function drawVehicleShadow(renderer, { x, y = 0, z, yaw = 0, isApc = false, isSuv = false, scale = 1.0 }) {
  const w = (isApc ? 2.45 : isSuv ? 2.02 : 1.88) * scale;
  const h = (isApc ? 1.45 : isSuv ? 1.38 : 0.95) * scale;
  const d = (isApc ? 4.6 : isSuv ? 4.3 : 4.0) * scale;
  renderer.drawShadowMesh('box', {
    x, y: y + h * 0.55, z, ry: yaw, sx: w, sy: h, sz: d,
  });
}

/**
 * Leafy deciduous urban street tree with furrowed bark trunk, branches, and multi-lobed canopy.
 */
export function drawStreetTree3D(renderer, x, z, scale = 1.0) {
  renderer.drawShadowBlob(x, z, 1.8 * scale, 0.32);
  renderer.drawMesh('limb', {
    x, y: 1.55 * scale, z,
    sx: 0.36 * scale, sy: 3.1 * scale, sz: 0.36 * scale,
    color: '#9c836e', tex: 'bark', roughness: 0.94,
  });
  mat4FromSegment(segMat, x, 2.2 * scale, z, x + 0.55 * scale, 3.2 * scale, z + 0.25 * scale, 0.18 * scale);
  renderer.drawMesh('limb', { model: segMat, color: '#9c836e', tex: 'bark', roughness: 0.94 });
  mat4FromSegment(segMat, x, 2.3 * scale, z, x - 0.5 * scale, 3.15 * scale, z - 0.2 * scale, 0.16 * scale);
  renderer.drawMesh('limb', { model: segMat, color: '#9c836e', tex: 'bark', roughness: 0.94 });

  const lobes = [
    [0, 3.9, 0, 2.35, 1.95, 2.35, '#dce8c6'],
    [-0.95, 3.35, 0.45, 1.75, 1.45, 1.75, '#c7dba8'],
    [0.95, 3.45, -0.35, 1.7, 1.5, 1.7, '#d0e2b5'],
    [0.15, 3.4, 0.95, 1.65, 1.4, 1.65, '#bed49e'],
    [-0.25, 4.65, -0.2, 1.65, 1.35, 1.65, '#e2edd0'],
  ];
  for (let i = 0; i < lobes.length; i++) {
    const [lx, ly, lz, sx, sy, sz, col] = lobes[i];
    renderer.drawMesh('foliage', {
      x: x + lx * scale, y: ly * scale, z: z + lz * scale,
      ry: i * 1.1,
      sx: sx * scale, sy: sy * scale, sz: sz * scale,
      color: col, tex: 'foliage', texTile: 1.5, roughness: 0.88,
    });
  }
}

/**
 * Multi-story brick or mint/cream urban apartment/townhouse building with cornice parapet & storefront base.
 */
export function drawUrbanBuilding3D(renderer, { x, z, w, h, d, ry = 0, style = 'brick', color = '#ffffff' }) {
  const sinY = Math.sin(ry);
  const cosY = Math.cos(ry);
  const tile = Math.max(1, Math.round(w / 7));
  renderer.drawMesh('box', {
    x, y: h * 0.5, z, ry,
    sx: w, sy: h, sz: d,
    color, tex: style === 'brick' ? 'brick' : 'plaster', texTile: tile,
    roughness: 0.82, metallic: 0.04,
  });
  // Stone/concrete roof cornice overhang
  renderer.drawMesh('box', {
    x, y: h + 0.16, z, ry,
    sx: w + 0.45, sy: 0.34, sz: d + 0.45,
    color: style === 'brick' ? '#9c9286' : '#8ea19a', roughness: 0.78,
  });
  // Ground sidewalk plinth step
  renderer.drawMesh('box', {
    x: x + rotX(0, d * 0.5 + 0.35, sinY, cosY),
    y: 0.16,
    z: z + rotZ(0, d * 0.5 + 0.35, sinY, cosY),
    ry,
    sx: w * 0.92, sy: 0.32, sz: 0.85,
    color: '#9ca3af', tex: 'concrete', roughness: 0.88,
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

    renderer.drawMesh('box', {
      x, y: h * 0.5 - 1.0, z, ry: -ang,
      sx: w, sy: h, sz: w * 0.9,
      color: '#e2e8f0', tex: 'facade', texTile: 1.0,
      emissive: accent, emissiveMult: 0.08, roughness: 0.25, metallic: 0.65,
    });
    renderer.drawMesh('box', {
      x, y: h + 0.4, z, ry: -ang,
      sx: w * 0.64, sy: 2.2, sz: w * 0.64,
      color: '#111629', emissive: accent, emissiveMult: 0.28, roughness: 0.35, metallic: 0.7,
    });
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
  // Segmented tapered palm trunk with natural slight lean
  renderer.drawMesh('limb', {
    x: x + 0.08 * scale, y: 1.7 * scale, z: z - 0.05 * scale,
    rx: 0.05, rz: -0.06,
    sx: 0.28 * scale, sy: 2.75 * scale, sz: 0.28 * scale,
    color: '#5c4638', roughness: 0.9,
  });
  // Double ring of 8 curved arching feathery palm fronds
  const topX = x + 0.16 * scale;
  const topY = 3.05 * scale;
  const topZ = z - 0.12 * scale;
  for (let f = 0; f < 8; f++) {
    const a = (f / 8) * Math.PI * 2 + Math.sin(swayPhase + f * 0.4) * 0.05;
    const pitchTilt = f % 2 === 0 ? 0.08 : -0.14;
    renderer.drawMesh('palmFrond', {
      x: topX, y: topY, z: topZ,
      ry: a, rx: pitchTilt,
      sx: 0.95 * scale, sy: 0.95 * scale, sz: 1.75 * scale,
      color: f % 2 === 0 ? '#15803d' : '#166534', roughness: 0.62,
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

  // Aerodynamic Teardrop Sculpted Fuselage + Smoked Cockpit Bubble + VCPD Livery
  renderer.drawMesh('heliBody', {
    x, y, z, ry: yaw, rx: pitch, rz: roll,
    sx: 1.7 * scale, sy: 1.4 * scale, sz: 3.3 * scale,
    color: '#0f172a', roughness: 0.2, metallic: 0.72, tex: 'metal',
  });
  renderer.drawMesh('sphere', {
    x: x + rotX(0, 1.05 * scale, sinY, cosY),
    y: y - 0.06 * scale,
    z: z + rotZ(0, 1.05 * scale, sinY, cosY),
    ry: yaw, rx: pitch, rz: roll,
    sx: 1.2 * scale, sy: 0.85 * scale, sz: 1.25 * scale,
    color: '#0f172a', roughness: 0.06, metallic: 0.92,
  });
  // White VCPD livery stripe along fuselage side
  renderer.drawMesh('box', {
    x, y: y - 0.15 * scale, z, ry: yaw, rx: pitch, rz: roll,
    sx: 1.62 * scale, sy: 0.22 * scale, sz: 1.6 * scale,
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
 * Realistic grounded tactical Trauma Medkit Case (zero neon UFO rings).
 */
export function drawMedkit3D(renderer, x, z, timeSec) {
  const bobY = 0.24 + Math.sin(timeSec * 2.8) * 0.03;
  // Olive ammo/supply pallet pad
  renderer.drawMesh('box', {
    x, y: 0.05, z,
    sx: 0.84, sy: 0.1, sz: 0.64,
    color: '#3f4b3b', roughness: 0.85,
  });
  // Clean White Medical Trauma Case
  renderer.drawMesh('box', {
    x, y: bobY, z, ry: 0.25,
    sx: 0.68, sy: 0.32, sz: 0.48,
    color: '#f1f5f9', roughness: 0.35, metallic: 0.18,
  });
  // Crisp Crimson Red Cross emblem
  renderer.drawMesh('box', {
    x, y: bobY + 0.165, z, ry: 0.25,
    sx: 0.28, sy: 0.025, sz: 0.09,
    color: '#dc2626', roughness: 0.4,
  });
  renderer.drawMesh('box', {
    x, y: bobY + 0.165, z, ry: 0.25,
    sx: 0.09, sy: 0.025, sz: 0.28,
    color: '#dc2626', roughness: 0.4,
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

/**
 * Draws a highly detailed, zero-allocation first-person viewmodel (forearms, tactical sleeves,
 * wristwatch, skin/gloved hands, and detailed firearm, cyber-deck tablet, or thermal vault drill)
 * positioned cleanly for both portrait mobile (9:16) and widescreen viewports.
 */
export function drawFirstPersonViewmodel3D(
  renderer,
  {
    eyeX, eyeY, eyeZ,
    yaw = 0,
    pitch = 0,
    weaponId = 'carbine',
    weaponColor = '#334155',
    accentColor = '#00e5c3',
    skinColor = '#d69e7e',
    walkPhase = 0,
    moveAmt = 0,
    recoil = 0,
    reloadFrac = 0,
    adsFrac = 0,
    timeSec = 0,
    flashHit = 0,
  }
) {
  const cp = Math.cos(pitch);
  const sp = Math.sin(pitch);
  const sy = Math.sin(yaw);
  const cy = Math.cos(yaw);

  // Camera view basis (Forward F, Screen-Right R = F x WorldUp, View-Up U = R x F)
  const fx = sy * cp;
  const fy = sp;
  const fz = cy * cp;
  const rx = -cy;
  const rz = sy;
  const ux = -sy * sp;
  const uy = cp;
  const uz = -cy * sp;

  // Motion bob, idle breathing sway, recoil kick, reload tilt, CS-style inward hipfire cant & smooth ADS centering
  const swayDamp = 1 - 0.8 * adsFrac;
  const idleSwayX = Math.sin(timeSec * 1.9) * 0.004 * swayDamp;
  const idleSwayY = Math.cos(timeSec * 2.5) * 0.004 * swayDamp;
  const walkBobX = Math.cos(walkPhase) * 0.013 * moveAmt * swayDamp;
  const walkBobY = Math.abs(Math.sin(walkPhase)) * -0.014 * moveAmt * swayDamp;
  const reloadWave = reloadFrac > 0 ? Math.sin(reloadFrac * Math.PI) : 0;
  const recBack = recoil * (0.065 - adsFrac * 0.025);
  const recUp = recoil * (0.022 - adsFrac * 0.01);
  const tiltUp = recoil * (0.22 - adsFrac * 0.1) - reloadWave * 0.52;
  const dropY = -reloadWave * 0.14;

  const cantYaw = (weaponId === 'pistol' ? 0.052 : 0.068) * (1 - adsFrac);
  const cosC = Math.cos(cantYaw);
  const sinC = Math.sin(cantYaw);
  const gunYaw = yaw + cantYaw;

  const adsTargetU = weaponId === 'pistol' ? -0.044 : -0.058;
  const anchorR = 0.125 * (1 - adsFrac) + idleSwayX + walkBobX;
  const anchorU = -0.142 + (adsTargetU - -0.142) * adsFrac + idleSwayY + walkBobY + recUp + dropY;
  const anchorF = 0.41 - 0.08 * adsFrac - recBack;

  const cosT = Math.cos(tiltUp);
  const sinT = Math.sin(tiltUp);

  const wpX = (lr, lu, lf) => {
    const cr = lr * cosC + lf * sinC;
    const cf = -lr * sinC + lf * cosC;
    const tu = lu * cosT + cf * sinT;
    const tf = -lu * sinT + cf * cosT;
    const rr = anchorR + cr;
    const uu = anchorU + tu;
    const ff = anchorF + tf;
    return eyeX + rr * rx + uu * ux + ff * fx;
  };
  const wpY = (lr, lu, lf) => {
    const cf = -lr * sinC + lf * cosC;
    const tu = lu * cosT + cf * sinT;
    const tf = -lu * sinT + cf * cosT;
    const uu = anchorU + tu;
    const ff = anchorF + tf;
    return eyeY + uu * uy + ff * fy;
  };
  const wpZ = (lr, lu, lf) => {
    const cr = lr * cosC + lf * sinC;
    const cf = -lr * sinC + lf * cosC;
    const tu = lu * cosT + cf * sinT;
    const tf = -lu * sinT + cf * cosT;
    const rr = anchorR + cr;
    const uu = anchorU + tu;
    const ff = anchorF + tf;
    return eyeZ + rr * rz + uu * uz + ff * fz;
  };

  const vpX = (vr, vu, vf) => eyeX + vr * rx + vu * ux + vf * fx;
  const vpY = (vr, vu, vf) => eyeY + vu * uy + vf * fy;
  const vpZ = (vr, vu, vf) => eyeZ + vr * rz + vu * uz + vf * fz;

  const boxRx = -pitch - tiltUp;
  const cylRx = Math.PI * 0.5 - pitch - tiltUp;
  const hitGlow = flashHit > 0 ? '#ff2e55' : '#000000';
  const hitMult = flashHit > 0 ? 0.35 * flashHit : 0;

  if (weaponId === 'hacking') {
    const tabX = vpX(-0.045, -0.095 + idleSwayY * 0.6, 0.41);
    const tabY = vpY(-0.045, -0.095 + idleSwayY * 0.6, 0.41);
    const tabZ = vpZ(-0.045, -0.095 + idleSwayY * 0.6, 0.41);
    renderer.drawMesh('box', {
      x: tabX, y: tabY, z: tabZ,
      rx: -pitch + 0.58, ry: yaw - 0.14,
      sx: 0.17, sy: 0.125, sz: 0.016,
      color: '#1e293b', roughness: 0.25, metallic: 0.85, tex: 'metal',
    });
    renderer.drawMesh('box', {
      x: vpX(-0.045, -0.092 + idleSwayY * 0.6, 0.398),
      y: vpY(-0.045, -0.092 + idleSwayY * 0.6, 0.398),
      z: vpZ(-0.045, -0.092 + idleSwayY * 0.6, 0.398),
      rx: -pitch + 0.58, ry: yaw - 0.14,
      sx: 0.145, sy: 0.098, sz: 0.008,
      color: '#0f172a', emissive: '#38bdf8', emissiveMult: 0.35,
    });
    mat4FromSegment(
      segMat,
      vpX(-0.22, -0.34, 0.12), vpY(-0.22, -0.34, 0.12), vpZ(-0.22, -0.34, 0.12),
      vpX(-0.095, -0.14, 0.38), vpY(-0.095, -0.14, 0.38), vpZ(-0.095, -0.14, 0.38),
      0.076
    );
    renderer.drawMesh('limb', { model: segMat, color: skinColor, tex: 'armSkin', roughness: 0.68 });
    renderer.drawMesh('box', {
      x: vpX(-0.095, -0.135, 0.385), y: vpY(-0.095, -0.135, 0.385), z: vpZ(-0.095, -0.135, 0.385),
      rx: boxRx, ry: yaw, sx: 0.052, sy: 0.046, sz: 0.066, color: '#1a1d24', roughness: 0.66,
    });
  }

  if (weaponId === 'drill') {
    const spin = timeSec * 28;
    renderer.drawMesh('box', {
      x: wpX(0, 0.02, 0.04), y: wpY(0, 0.02, 0.04), z: wpZ(0, 0.02, 0.04),
      rx: boxRx, ry: gunYaw,
      sx: 0.088, sy: 0.096, sz: 0.24,
      color: '#d97706', roughness: 0.38, metallic: 0.55, tex: 'metal',
    });
    renderer.drawMesh('box', {
      x: wpX(0, 0.025, -0.05), y: wpY(0, 0.025, -0.05), z: wpZ(0, 0.025, -0.05),
      rx: boxRx, ry: gunYaw,
      sx: 0.094, sy: 0.072, sz: 0.11,
      color: '#1e293b', roughness: 0.5, metallic: 0.45,
    });
    renderer.drawMesh('cyl', {
      x: wpX(0, 0.02, 0.18), y: wpY(0, 0.02, 0.18), z: wpZ(0, 0.02, 0.18),
      rx: cylRx, ry: gunYaw, rz: spin,
      sx: 0.052, sy: 0.065, sz: 0.052,
      color: '#475569', roughness: 0.22, metallic: 0.94,
    });
    renderer.drawMesh('cyl', {
      x: wpX(0, 0.02, 0.31), y: wpY(0, 0.02, 0.31), z: wpZ(0, 0.02, 0.31),
      rx: cylRx, ry: gunYaw, rz: spin * 1.4,
      sx: 0.024, sy: 0.22, sz: 0.024,
      color: '#cbd5e1', roughness: 0.15, metallic: 0.96,
    });
    renderer.drawMesh('box', {
      x: wpX(0, -0.055, -0.02), y: wpY(0, -0.055, -0.02), z: wpZ(0, -0.055, -0.02),
      rx: boxRx + 0.2, ry: gunYaw,
      sx: 0.044, sy: 0.11, sz: 0.052, color: '#0f172a', roughness: 0.65,
    });
    renderer.drawMesh('cyl', {
      x: wpX(-0.075, -0.01, 0.11), y: wpY(-0.075, -0.01, 0.11), z: wpZ(-0.075, -0.01, 0.11),
      rx: boxRx, ry: gunYaw, rz: Math.PI * 0.5,
      sx: 0.028, sy: 0.1, sz: 0.028, color: '#0f172a', roughness: 0.6,
    });
  } else if (weaponId === 'pistol' || weaponId === 'hacking') {
    // Realistic Tactical 9mm Pistol + Underbarrel Picatinny Flashlight Pod + Chamfered Slide
    const slideBack = recoil * 0.042;
    renderer.drawMesh('box', {
      x: wpX(0, -0.052, -0.022), y: wpY(0, -0.052, -0.022), z: wpZ(0, -0.052, -0.022),
      rx: boxRx + 0.24, ry: gunYaw,
      sx: 0.034, sy: 0.095, sz: 0.048,
      color: '#17191f', roughness: 0.74, metallic: 0.12,
    });
    renderer.drawMesh('box', {
      x: wpX(0, -0.024, 0.026), y: wpY(0, -0.024, 0.026), z: wpZ(0, -0.024, 0.026),
      rx: boxRx, ry: gunYaw,
      sx: 0.014, sy: 0.028, sz: 0.042,
      color: '#17191f', roughness: 0.7,
    });
    // Lower Picatinny Frame + Tactical Weapon Flashlight Module
    renderer.drawMesh('box', {
      x: wpX(0, 0.002, 0.045), y: wpY(0, 0.002, 0.045), z: wpZ(0, 0.002, 0.045),
      rx: boxRx, ry: gunYaw,
      sx: 0.033, sy: 0.022, sz: 0.18,
      color: '#1d2129', roughness: 0.62, metallic: 0.25,
    });
    renderer.drawMesh('cyl', {
      x: wpX(0, -0.016, 0.095), y: wpY(0, -0.016, 0.095), z: wpZ(0, -0.016, 0.095),
      rx: cylRx, ry: gunYaw,
      sx: 0.024, sy: 0.068, sz: 0.024,
      color: '#22262e', roughness: 0.36, metallic: 0.78,
    });
    // Chamfered Reciprocating Gunmetal Slide
    renderer.drawMesh('pistolSlide', {
      x: wpX(0, 0.027, 0.044 - slideBack), y: wpY(0, 0.027, 0.044 - slideBack), z: wpZ(0, 0.027, 0.044 - slideBack),
      rx: boxRx, ry: gunYaw,
      sx: 0.036, sy: 0.034, sz: 0.192,
      color: '#78828f', tex: 'gunmetal', roughness: 0.34, metallic: 0.85,
      emissive: hitGlow, emissiveMult: hitMult,
    });
    // Ejection Port & Steel Barrel Hood
    renderer.drawMesh('box', {
      x: wpX(0.004, 0.038, 0.055 - slideBack * 0.4),
      y: wpY(0.004, 0.038, 0.055 - slideBack * 0.4),
      z: wpZ(0.004, 0.038, 0.055 - slideBack * 0.4),
      rx: boxRx, ry: gunYaw,
      sx: 0.022, sy: 0.01, sz: 0.038,
      color: '#9ca3af', roughness: 0.2, metallic: 0.92,
    });
    // Crisp Micro 3-Dot Iron Sights
    for (let sd = -1; sd <= 1; sd += 2) {
      renderer.drawMesh('box', {
        x: wpX(sd * 0.007, 0.046, -0.042 - slideBack),
        y: wpY(sd * 0.007, 0.046, -0.042 - slideBack),
        z: wpZ(sd * 0.007, 0.046, -0.042 - slideBack),
        rx: boxRx, ry: gunYaw, sx: 0.004, sy: 0.0055, sz: 0.008,
        color: '#e5e7eb', roughness: 0.3,
      });
    }
    renderer.drawMesh('box', {
      x: wpX(0, 0.047, 0.128 - slideBack), y: wpY(0, 0.047, 0.128 - slideBack), z: wpZ(0, 0.047, 0.128 - slideBack),
      rx: boxRx, ry: gunYaw, sx: 0.0038, sy: 0.006, sz: 0.008,
      color: '#f8fafc', roughness: 0.25,
    });
    renderer.drawMesh('cyl', {
      x: wpX(0, 0.024, weaponId === 'hacking' ? 0.205 : 0.145),
      y: wpY(0, 0.024, weaponId === 'hacking' ? 0.205 : 0.145),
      z: wpZ(0, 0.024, weaponId === 'hacking' ? 0.205 : 0.145),
      rx: cylRx, ry: gunYaw,
      sx: weaponId === 'hacking' ? 0.03 : 0.017,
      sy: weaponId === 'hacking' ? 0.14 : 0.032,
      sz: weaponId === 'hacking' ? 0.03 : 0.017,
      color: '#1b1f26', tex: 'gunmetal', roughness: 0.3, metallic: 0.88,
    });
  } else if (weaponId === 'shotgun') {
    renderer.drawMesh('box', {
      x: wpX(0, 0.016, 0.02), y: wpY(0, 0.016, 0.02), z: wpZ(0, 0.016, 0.02),
      rx: boxRx, ry: gunYaw,
      sx: 0.052, sy: 0.068, sz: 0.24,
      color: '#374151', tex: 'gunmetal', roughness: 0.38, metallic: 0.78,
      emissive: hitGlow, emissiveMult: hitMult,
    });
    renderer.drawMesh('box', {
      x: wpX(0, -0.01, -0.14), y: wpY(0, -0.01, -0.14), z: wpZ(0, -0.01, -0.14),
      rx: boxRx + 0.1, ry: gunYaw,
      sx: 0.044, sy: 0.072, sz: 0.15, color: '#14171f', roughness: 0.72,
    });
    renderer.drawMesh('cyl', {
      x: wpX(0, 0.032, 0.27), y: wpY(0, 0.032, 0.27), z: wpZ(0, 0.032, 0.27),
      rx: cylRx, ry: gunYaw, sx: 0.032, sy: 0.34, sz: 0.032,
      color: '#4b5563', tex: 'gunmetal', roughness: 0.28, metallic: 0.9,
    });
    renderer.drawMesh('cyl', {
      x: wpX(0, 0.002, 0.25), y: wpY(0, 0.002, 0.25), z: wpZ(0, 0.002, 0.25),
      rx: cylRx, ry: gunYaw, sx: 0.028, sy: 0.3, sz: 0.028,
      color: '#1e242e', roughness: 0.36, metallic: 0.8,
    });
    renderer.drawMesh('box', {
      x: wpX(0, -0.002, 0.21 - recoil * 0.04), y: wpY(0, -0.002, 0.21 - recoil * 0.04), z: wpZ(0, -0.002, 0.21 - recoil * 0.04),
      rx: boxRx, ry: gunYaw,
      sx: 0.058, sy: 0.048, sz: 0.14, color: '#14171f', roughness: 0.72,
    });
    for (let sh = 0; sh < 4; sh++) {
      renderer.drawMesh('cyl', {
        x: wpX(-0.03, 0.015, -0.02 + sh * 0.024),
        y: wpY(-0.03, 0.015, -0.02 + sh * 0.024),
        z: wpZ(-0.03, 0.015, -0.02 + sh * 0.024),
        rx: boxRx, ry: gunYaw,
        sx: 0.016, sy: 0.042, sz: 0.016,
        color: '#991b1b', roughness: 0.4, metallic: 0.25,
      });
    }
    renderer.drawMesh('box', {
      x: wpX(0, 0.052, 0.42), y: wpY(0, 0.052, 0.42), z: wpZ(0, 0.052, 0.42),
      rx: boxRx, ry: gunYaw, sx: 0.005, sy: 0.008, sz: 0.01,
      color: '#f8fafc', roughness: 0.3,
    });
  } else {
    const isSniper = weaponId === 'sniper';
    const isSmg = weaponId === 'smg';
    const bodyLen = isSniper ? 0.34 : isSmg ? 0.22 : 0.28;
    const bblLen = isSniper ? 0.38 : isSmg ? 0.14 : 0.24;

    // Upper/Lower M4/AR-15 Receiver + Tactical Quad-Rail + Buttstock
    renderer.drawMesh('box', {
      x: wpX(0, 0.015, 0.02), y: wpY(0, 0.015, 0.02), z: wpZ(0, 0.015, 0.02),
      rx: boxRx, ry: gunYaw,
      sx: 0.046, sy: 0.064, sz: bodyLen,
      color: '#2c313a', tex: 'gunmetal', roughness: 0.34, metallic: 0.84,
      emissive: hitGlow, emissiveMult: hitMult,
    });
    renderer.drawMesh('box', {
      x: wpX(0, 0.004, -bodyLen * 0.55), y: wpY(0, 0.004, -bodyLen * 0.55), z: wpZ(0, 0.004, -bodyLen * 0.55),
      rx: boxRx, ry: gunYaw,
      sx: 0.036, sy: 0.072, sz: 0.12,
      color: '#191d24', roughness: 0.64, metallic: 0.2,
    });
    renderer.drawMesh('box', {
      x: wpX(0, 0.022, bodyLen * 0.55), y: wpY(0, 0.022, bodyLen * 0.55), z: wpZ(0, 0.022, bodyLen * 0.55),
      rx: boxRx, ry: gunYaw,
      sx: 0.044, sy: 0.050, sz: bodyLen * 0.65,
      color: '#1c2129', tex: 'gunmetal', roughness: 0.42, metallic: 0.78,
    });
    const bblCenter = bodyLen * 0.85 + bblLen * 0.45;
    renderer.drawMesh('cyl', {
      x: wpX(0, 0.024, bblCenter), y: wpY(0, 0.024, bblCenter), z: wpZ(0, 0.024, bblCenter),
      rx: cylRx, ry: gunYaw,
      sx: 0.024, sy: bblLen, sz: 0.024,
      color: '#4b5563', tex: 'gunmetal', roughness: 0.26, metallic: 0.92,
    });
    renderer.drawMesh('box', {
      x: wpX(0, 0.024, bblCenter + bblLen * 0.5), y: wpY(0, 0.024, bblCenter + bblLen * 0.5), z: wpZ(0, 0.024, bblCenter + bblLen * 0.5),
      rx: boxRx, ry: gunYaw,
      sx: 0.032, sy: 0.032, sz: 0.044,
      color: '#11161f', roughness: 0.3, metallic: 0.88,
    });
    // Pistol Grip + Vertical Foregrip + Curved 2-Segment PMAG
    renderer.drawMesh('box', {
      x: wpX(0, -0.055, -0.06), y: wpY(0, -0.055, -0.06), z: wpZ(0, -0.055, -0.06),
      rx: boxRx + 0.24, ry: gunYaw,
      sx: 0.034, sy: 0.09, sz: 0.044, color: '#14171f', roughness: 0.72,
    });
    renderer.drawMesh('cyl', {
      x: wpX(0, -0.042, 0.145), y: wpY(0, -0.042, 0.145), z: wpZ(0, -0.042, 0.145),
      rx: boxRx, ry: gunYaw,
      sx: 0.028, sy: 0.075, sz: 0.028, color: '#171a22', roughness: 0.68,
    });
    renderer.drawMesh('box', {
      x: wpX(0, -0.055, 0.035), y: wpY(0, -0.055, 0.035), z: wpZ(0, -0.055, 0.035),
      rx: boxRx - 0.12, ry: gunYaw,
      sx: 0.030, sy: isSmg ? 0.08 : 0.065, sz: 0.05,
      color: '#1b1f27', roughness: 0.5, metallic: 0.5,
    });
    renderer.drawMesh('box', {
      x: wpX(0, -0.105, 0.048), y: wpY(0, -0.105, 0.048), z: wpZ(0, -0.105, 0.048),
      rx: boxRx - 0.28, ry: gunYaw,
      sx: 0.029, sy: isSmg ? 0.075 : 0.062, sz: 0.048,
      color: '#191d24', roughness: 0.52, metallic: 0.45,
    });
    // EOTech Holographic Reflex Optic / Precision Scope with dark recessed glass lens
    renderer.drawMesh('box', {
      x: wpX(0, 0.051, 0.01), y: wpY(0, 0.051, 0.01), z: wpZ(0, 0.051, 0.01),
      rx: boxRx, ry: gunYaw,
      sx: 0.042, sy: 0.012, sz: isSniper ? 0.15 : 0.062,
      color: '#11161f', roughness: 0.26, metallic: 0.88,
    });
    if (isSniper) {
      renderer.drawMesh('cyl', {
        x: wpX(0, 0.070, 0.01), y: wpY(0, 0.070, 0.01), z: wpZ(0, 0.070, 0.01),
        rx: cylRx, ry: gunYaw,
        sx: 0.038, sy: 0.155, sz: 0.038,
        color: '#11161f', roughness: 0.24, metallic: 0.9,
      });
    } else {
      for (let sd = -1; sd <= 1; sd += 2) {
        renderer.drawMesh('box', {
          x: wpX(sd * 0.018, 0.068, 0.014), y: wpY(sd * 0.018, 0.068, 0.014), z: wpZ(sd * 0.018, 0.068, 0.014),
          rx: boxRx, ry: gunYaw,
          sx: 0.005, sy: 0.026, sz: 0.048,
          color: '#1e242d', roughness: 0.28, metallic: 0.88,
        });
      }
      renderer.drawMesh('box', {
        x: wpX(0, 0.080, 0.014), y: wpY(0, 0.080, 0.014), z: wpZ(0, 0.080, 0.014),
        rx: boxRx, ry: gunYaw,
        sx: 0.042, sy: 0.005, sz: 0.048,
        color: '#1e242d', roughness: 0.28, metallic: 0.88,
      });
      renderer.drawMesh('box', {
        x: wpX(0, 0.068, 0.022), y: wpY(0, 0.068, 0.022), z: wpZ(0, 0.068, 0.022),
        rx: boxRx, ry: gunYaw,
        sx: 0.030, sy: 0.020, sz: 0.004,
        color: '#090d14', roughness: 0.05, metallic: 0.94, alpha: 0.55,
      });
    }
    renderer.drawMesh('sphere', {
      x: wpX(0, 0.068, 0.024), y: wpY(0, 0.068, 0.024), z: wpZ(0, 0.068, 0.024),
      sx: 0.0024, sy: 0.0024, sz: 0.0024,
      color: '#ef4444', emissive: '#ef4444', emissiveMult: 1.3,
    });
  }

  // First-person Muzzle Flash Starburst during shot spike
  if (recoil > 0.62 && weaponId !== 'drill') {
    const tipFwd = weaponId === 'sniper' ? 0.66 : weaponId === 'shotgun' ? 0.48 : weaponId === 'pistol' ? 0.22 : weaponId === 'smg' ? 0.28 : 0.45;
    const fS = 0.055 + (recoil - 0.62) * 0.13;
    renderer.drawMesh('sphere', {
      x: wpX(0, 0.024, tipFwd), y: wpY(0, 0.024, tipFwd), z: wpZ(0, 0.024, tipFwd),
      sx: fS, sy: fS, sz: fS * 1.9, rx: boxRx, ry: gunYaw,
      color: '#fef3c7', emissive: '#ffedd5', emissiveMult: 2.0, alpha: 0.86,
    });
  }

  // Right Realistic Forearm + Rolled Tactical Sleeve Cuff + Fingerless Glove + Knuckle Guard + Fingers
  const rElbX = vpX(0.22, -0.34, 0.09);
  const rElbY = vpY(0.22, -0.34, 0.09);
  const rElbZ = vpZ(0.22, -0.34, 0.09);
  const rWristX = wpX(0.02, -0.075, -0.075);
  const rWristY = wpY(0.02, -0.075, -0.075);
  const rWristZ = wpZ(0.02, -0.075, -0.075);
  const rGripX = wpX(0.012, -0.052, -0.032);
  const rGripY = wpY(0.012, -0.052, -0.032);
  const rGripZ = wpZ(0.012, -0.052, -0.032);
  mat4FromSegment(segMat, rElbX, rElbY, rElbZ, rWristX, rWristY, rWristZ, 0.080);
  renderer.drawMesh('limb', { model: segMat, color: skinColor, tex: 'armSkin', roughness: 0.68, metallic: 0.01 });
  // Rolled dark tactical sleeve cuff near elbow
  mat4FromSegment(
    segMat,
    rElbX, rElbY, rElbZ,
    rElbX + (rWristX - rElbX) * 0.28, rElbY + (rWristY - rElbY) * 0.28, rElbZ + (rWristZ - rElbZ) * 0.28,
    0.090
  );
  renderer.drawMesh('limb', { model: segMat, color: '#22262e', tex: 'uniform', roughness: 0.8 });
  // Fingerless Tactical Glove Palm, Knuckle Plate & Bare Thumb/Trigger Finger
  renderer.drawMesh('box', {
    x: rGripX, y: rGripY, z: rGripZ, rx: boxRx + 0.18, ry: gunYaw,
    sx: 0.052, sy: 0.058, sz: 0.066,
    color: '#191c22', roughness: 0.68,
  });
  renderer.drawMesh('box', {
    x: wpX(0.024, -0.048, -0.03), y: wpY(0.024, -0.048, -0.03), z: wpZ(0.024, -0.048, -0.03),
    rx: boxRx + 0.18, ry: gunYaw,
    sx: 0.014, sy: 0.042, sz: 0.048,
    color: '#2d323d', roughness: 0.42, metallic: 0.3,
  });
  renderer.drawMesh('box', {
    x: wpX(-0.015, -0.02, -0.038), y: wpY(-0.015, -0.02, -0.038), z: wpZ(-0.015, -0.02, -0.038),
    rx: boxRx, ry: gunYaw,
    sx: 0.016, sy: 0.02, sz: 0.038,
    color: skinColor, tex: 'skin', roughness: 0.68,
  });

  // Left Support Forearm + Sleeve Cuff + Matte Watch + Fingerless Tactical Glove
  if (weaponId !== 'hacking') {
    const lTargetR = weaponId === 'pistol' ? -0.012 : weaponId === 'drill' ? -0.085 : -0.012;
    const lTargetU = weaponId === 'pistol' ? -0.058 : weaponId === 'drill' ? -0.018 : -0.032;
    const lTargetF = weaponId === 'pistol' ? -0.022 : weaponId === 'drill' ? 0.11 : 0.145;
    const lElbX = vpX(-0.20, -0.34, 0.10);
    const lElbY = vpY(-0.20, -0.34, 0.10);
    const lElbZ = vpZ(-0.20, -0.34, 0.10);
    const lGripX = wpX(lTargetR, lTargetU, lTargetF);
    const lGripY = wpY(lTargetR, lTargetU, lTargetF);
    const lGripZ = wpZ(lTargetR, lTargetU, lTargetF);
    mat4FromSegment(segMat, lElbX, lElbY, lElbZ, lGripX, lGripY, lGripZ, 0.074);
    renderer.drawMesh('limb', { model: segMat, color: skinColor, tex: 'armSkin', roughness: 0.68, metallic: 0.01 });
    mat4FromSegment(
      segMat,
      lElbX, lElbY, lElbZ,
      lElbX + (lGripX - lElbX) * 0.26, lElbY + (lGripY - lElbY) * 0.26, lElbZ + (lGripZ - lElbZ) * 0.26,
      0.084
    );
    renderer.drawMesh('limb', { model: segMat, color: '#22262e', tex: 'uniform', roughness: 0.8 });
    // Realistic matte steel wristwatch on left forearm
    const watchX = lElbX + (lGripX - lElbX) * 0.72;
    const watchY = lElbY + (lGripY - lElbY) * 0.72;
    const watchZ = lElbZ + (lGripZ - lElbZ) * 0.72;
    renderer.drawMesh('cyl', {
      x: watchX, y: watchY, z: watchZ, rx: boxRx + 0.5, ry: gunYaw,
      sx: 0.068, sy: 0.024, sz: 0.068,
      color: '#1b2029', roughness: 0.35, metallic: 0.8,
    });
    renderer.drawMesh('box', {
      x: lGripX, y: lGripY, z: lGripZ, rx: boxRx, ry: gunYaw,
      sx: 0.052, sy: 0.048, sz: 0.066,
      color: '#191c22', roughness: 0.68,
    });
  }
}


