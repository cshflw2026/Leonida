// Pure police shootout enemy archetype & tactical AI controller (zero DOM/WebGL)

export const ENEMY_ARCHETYPES = Object.freeze({
  rusher: {
    id: 'rusher',
    maxHp: 60,
    speed: 4.5,
    preferredRange: 4.8,
    fireCooldown: 1.15,
    burstCount: 2,
    damage: 6,
    accuracy: 0.56,
    scoreValue: 150,
    color: '#1b2840',
    accent: '#94a3b8',
    scale: 1.0,
    hasShield: false,
  },
  flanker: {
    id: 'flanker',
    maxHp: 72,
    speed: 4.2,
    preferredRange: 9.5,
    fireCooldown: 0.98,
    burstCount: 2,
    damage: 5,
    accuracy: 0.60,
    scoreValue: 220,
    color: '#222938',
    accent: '#64748b',
    scale: 1.0,
    hasShield: false,
  },
  shield: {
    id: 'shield',
    maxHp: 145,
    speed: 2.4,
    preferredRange: 7.2,
    fireCooldown: 1.35,
    burstCount: 2,
    damage: 7,
    accuracy: 0.58,
    scoreValue: 320,
    color: '#171d29',
    accent: '#38bdf8',
    scale: 1.12,
    hasShield: true,
  },
  sniper: {
    id: 'sniper',
    maxHp: 56,
    speed: 2.9,
    preferredRange: 19.5,
    fireCooldown: 2.75,
    burstCount: 1,
    damage: 14,
    accuracy: 0.78,
    scoreValue: 280,
    color: '#27302a',
    accent: '#9ca3af',
    scale: 0.96,
    hasShield: false,
  },
  apc_boss: {
    id: 'apc_boss',
    maxHp: 380,
    speed: 1.75,
    preferredRange: 13.5,
    fireCooldown: 0.88,
    burstCount: 3,
    damage: 7,
    accuracy: 0.62,
    scoreValue: 1200,
    color: '#171c26',
    accent: '#38bdf8',
    scale: 1.6,
    hasShield: true,
    isBoss: true,
  },
});

export const LEGAL_AI_ACTIONS = Object.freeze([
  'advance',
  'take_cover',
  'flank',
  'suppress',
  'retreat',
  'reload',
  'throw_flash',
]);

export function createEnemyAgent({ id, archetypeId, x, z, hpMult = 1 }) {
  const arch = ENEMY_ARCHETYPES[archetypeId] || ENEMY_ARCHETYPES.rusher;
  const maxHp = Math.max(25, Math.round(arch.maxHp * hpMult));
  return {
    id,
    archetypeId: arch.id,
    x,
    y: 0,
    z,
    vx: 0,
    vz: 0,
    yaw: 0,
    hp: maxHp,
    maxHp,
    alive: true,
    action: 'advance',
    stateTimer: 0,
    fireTimer: 0.9 + (id % 5) * 0.2,
    ammo: arch.burstCount * 2,
    flinchTimer: 0,
    flinchDirX: 0,
    flinchDirZ: 0,
    coverId: null,
    flankSign: id % 2 === 0 ? 1 : -1,
    flashCooldown: 7.0,
    stuckTicks: 0,
    lastDistToTarget: 999,
  };
}

function dist2D(ax, az, bx, bz) {
  return Math.hypot(bx - ax, bz - az);
}

/**
 * Pure tactical decision step for an enemy agent.
 * Guarantees legal actions and detects/breaks cover or obstacle deadlocks.
 */
export function decideEnemyAction(agent, playerPos, coverNodes = [], dt = 1 / 60, underPlayerFire = false) {
  if (!agent.alive) return { action: 'dead', moveDirX: 0, moveDirZ: 0, wantsFire: false, wantsFlash: false };

  const arch = ENEMY_ARCHETYPES[agent.archetypeId] || ENEMY_ARCHETYPES.rusher;
  const dx = playerPos.x - agent.x;
  const dz = playerPos.z - agent.z;
  const dist = Math.max(0.001, Math.hypot(dx, dz));
  const nx = dx / dist;
  const nz = dz / dist;

  agent.yaw = Math.atan2(nx, nz);
  agent.stateTimer = Math.max(0, agent.stateTimer - dt);
  agent.fireTimer = Math.max(0, agent.fireTimer - dt);
  agent.flashCooldown = Math.max(0, agent.flashCooldown - dt);
  if (agent.flinchTimer > 0) {
    agent.flinchTimer = Math.max(0, agent.flinchTimer - dt);
    return {
      action: agent.action,
      moveDirX: agent.flinchDirX * 0.35,
      moveDirZ: agent.flinchDirZ * 0.35,
      wantsFire: false,
      wantsFlash: false,
    };
  }

  // Reload if magazine empty (gives player clear tactical counter-attack window)
  if (agent.ammo <= 0) {
    if (agent.action !== 'reload') {
      agent.action = 'reload';
      agent.stateTimer = arch.isBoss ? 2.1 : 1.75;
    }
    if (agent.stateTimer <= 0) {
      agent.ammo = arch.burstCount * 2;
      agent.action = 'suppress';
    }
    return { action: 'reload', moveDirX: -nx * 0.25, moveDirZ: -nz * 0.25, wantsFire: false, wantsFlash: false };
  }

  // Low-HP tactical retreat for non-boss/non-shield units
  const hpRatio = agent.hp / agent.maxHp;
  if (!arch.isBoss && agent.archetypeId !== 'shield' && hpRatio < 0.3 && dist < 12) {
    agent.action = 'retreat';
  } else if (agent.archetypeId === 'sniper') {
    if (dist < 13) agent.action = 'retreat';
    else if (underPlayerFire && coverNodes.length > 0) agent.action = 'take_cover';
    else agent.action = 'suppress';
  } else if (agent.archetypeId === 'flanker') {
    if (underPlayerFire && hpRatio < 0.65 && coverNodes.length > 0) {
      agent.action = 'take_cover';
    } else if (dist > 7.5) {
      agent.action = 'flank';
    } else {
      agent.action = 'suppress';
    }
  } else if (agent.archetypeId === 'shield' || arch.isBoss) {
    if (dist > arch.preferredRange + 1.5) agent.action = 'advance';
    else agent.action = 'suppress';
  } else {
    // rusher
    if (underPlayerFire && hpRatio < 0.55 && coverNodes.length > 0) {
      agent.action = 'take_cover';
    } else if (dist > arch.preferredRange) {
      agent.action = 'advance';
    } else if (agent.flashCooldown <= 0 && dist < 10 && dist > 4) {
      agent.action = 'throw_flash';
      agent.flashCooldown = 9.0;
    } else {
      agent.action = 'suppress';
    }
  }

  // Anti-deadlock guard: if stuck trying to move for > 1.2s, flip flank direction or switch to suppress
  if (Math.abs(agent.lastDistToTarget - dist) < 0.004 && (agent.action === 'advance' || agent.action === 'flank' || agent.action === 'take_cover')) {
    agent.stuckTicks += 1;
    if (agent.stuckTicks > 70) {
      agent.flankSign *= -1;
      agent.action = 'suppress';
      agent.stuckTicks = 0;
    }
  } else {
    agent.stuckTicks = 0;
  }
  agent.lastDistToTarget = dist;

  let moveDirX = 0;
  let moveDirZ = 0;
  let wantsFire = false;
  let wantsFlash = false;

  if (agent.action === 'advance') {
    moveDirX = nx;
    moveDirZ = nz;
    wantsFire = dist < arch.preferredRange * 2.2 && agent.fireTimer <= 0;
  } else if (agent.action === 'flank') {
    const perpX = -nz * agent.flankSign;
    const perpZ = nx * agent.flankSign;
    moveDirX = perpX * 0.78 + nx * 0.52;
    moveDirZ = perpZ * 0.78 + nz * 0.52;
    const mLen = Math.hypot(moveDirX, moveDirZ) || 1;
    moveDirX /= mLen;
    moveDirZ /= mLen;
    wantsFire = agent.fireTimer <= 0 && dist < 19;
  } else if (agent.action === 'take_cover') {
    let bestCover = null;
    let bestScore = Infinity;
    for (let i = 0; i < coverNodes.length; i++) {
      const c = coverNodes[i];
      if (c.hp !== undefined && c.hp <= 0) continue;
      // Stand behind cover relative to player
      const cToP = dist2D(c.x, c.z, playerPos.x, playerPos.z);
      if (cToP < 4.5) continue;
      const dSelf = dist2D(agent.x, agent.z, c.x, c.z);
      if (dSelf < bestScore) {
        bestScore = dSelf;
        bestCover = c;
      }
    }
    if (bestCover) {
      const pdx = bestCover.x - playerPos.x;
      const pdz = bestCover.z - playerPos.z;
      const plen = Math.hypot(pdx, pdz) || 1;
      const goalX = bestCover.x + (pdx / plen) * 1.15;
      const goalZ = bestCover.z + (pdz / plen) * 1.15;
      const gx = goalX - agent.x;
      const gz = goalZ - agent.z;
      const gd = Math.hypot(gx, gz);
      if (gd > 0.35) {
        moveDirX = gx / gd;
        moveDirZ = gz / gd;
      } else {
        wantsFire = agent.fireTimer <= 0;
      }
    } else {
      agent.action = 'suppress';
      wantsFire = agent.fireTimer <= 0;
    }
  } else if (agent.action === 'retreat') {
    moveDirX = -nx * 0.85 - nz * agent.flankSign * 0.35;
    moveDirZ = -nz * 0.85 + nx * agent.flankSign * 0.35;
    const len = Math.hypot(moveDirX, moveDirZ) || 1;
    moveDirX /= len;
    moveDirZ /= len;
    wantsFire = agent.fireTimer <= 0 && dist < 24;
  } else if (agent.action === 'throw_flash') {
    wantsFlash = true;
    agent.action = 'suppress';
  } else {
    // suppress
    const strafe = Math.sin((agent.id * 1.7 + agent.stateTimer) * 2.0) * 0.35;
    moveDirX = -nz * strafe;
    moveDirZ = nx * strafe;
    wantsFire = agent.fireTimer <= 0;
  }

  if (wantsFire) {
    agent.fireTimer = arch.fireCooldown;
    agent.ammo = Math.max(0, agent.ammo - 1);
  }

  return {
    action: agent.action,
    moveDirX,
    moveDirZ,
    wantsFire,
    wantsFlash,
  };
}
