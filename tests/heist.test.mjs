import test from 'node:test';
import assert from 'node:assert/strict';

import {
  CONTRACT_COOLDOWN_MS,
  HEIST_CONTRACTS,
  generateDailyContract,
  getCalendarDayNumber,
  getContractCooldownRemainingMs,
  getContractRepeatCountToday,
  getDiminishingReturnsMult,
} from '../js/heist/contracts.js';
import {
  HEIST_STAGES,
  createHeistRunState,
  transitionHeistStage,
  isTerminalStage,
} from '../js/heist/stateMachine.js';
import {
  calculateHeistEntryCostCents,
  calculateHeistPayout,
  getNetWorthPayoutCapCents,
} from '../js/heist/payout.js';
import {
  ENEMY_ARCHETYPES,
  LEGAL_AI_ACTIONS,
  createEnemyAgent,
  decideEnemyAction,
} from '../js/heist/ai.js';
import {
  JOINT,
  JOINT_COUNT,
  RAGDOLL_MAX_SUBSTEPS,
  RAGDOLL_POOL_SIZE,
  RagdollPool,
  applyBlastImpulse,
  applyPointImpulse,
  getMaxBoneLengthError,
  getRagdollKineticEnergy,
} from '../js/heist/ragdoll.js';

test('H1: daily heist contract is deterministic per saveSeed and calendar day', () => {
  const dayMs1 = 1_750_000_000_000;
  const dayMs2 = dayMs1 + 86_400_000;

  const d1a = generateDailyContract(424242, dayMs1);
  const d1b = generateDailyContract(424242, dayMs1 + 3600_000); // same UTC day
  const d2 = generateDailyContract(424242, dayMs2);
  const dOtherSeed = generateDailyContract(999999, dayMs1);

  assert.equal(d1a.id, d1b.id);
  assert.equal(d1a.dailySeed, d1b.dailySeed);
  assert.equal(d1a.modifier.id, d1b.modifier.id);
  assert.notEqual(d1a.dayNumber, d2.dayNumber);
  assert.notEqual(d1a.dailySeed, dOtherSeed.dailySeed);
  assert.equal(d1a.isDaily, true);
  assert.equal(Number.isInteger(d1a.baseTakeCents), true);
});

test('H1: heist stage state machine enforces valid progression and prevents skipping', () => {
  const contract = HEIST_CONTRACTS[0];
  const run = createHeistRunState({
    contract,
    difficulty: 'standard',
    approach: 'stealth',
    crewIds: ['ghost', 'driller'],
    weaponId: 'pistol',
  });

  assert.equal(run.stage, HEIST_STAGES.PLANNING);

  // Cannot skip directly to VAULT or PAYOUT from PLANNING
  assert.equal(transitionHeistStage(run, HEIST_STAGES.VAULT).ok, false);
  assert.equal(transitionHeistStage(run, HEIST_STAGES.PAYOUT).ok, false);

  // PLANNING -> INFILTRATION
  assert.equal(transitionHeistStage(run, HEIST_STAGES.INFILTRATION).ok, true);

  // In stealth mode without forcedBreach, cannot skip VAULT straight to SHOOTOUT
  assert.equal(transitionHeistStage(run, HEIST_STAGES.SHOOTOUT).ok, false);

  // INFILTRATION -> VAULT -> SHOOTOUT -> ESCAPE -> PAYOUT -> COMPLETED
  assert.equal(
    transitionHeistStage(run, HEIST_STAGES.VAULT, { metrics: { ghost: true, terminalsHacked: 1 } }).ok,
    true
  );
  assert.equal(
    transitionHeistStage(run, HEIST_STAGES.SHOOTOUT, { metrics: { cracked: true, bonusLootCount: 2 } }).ok,
    true
  );
  // Cannot move to ESCAPE unless shootoutCleared is true
  assert.equal(transitionHeistStage(run, HEIST_STAGES.ESCAPE, { shootoutCleared: false }).ok, false);
  assert.equal(
    transitionHeistStage(run, HEIST_STAGES.ESCAPE, { shootoutCleared: true, metrics: { kills: 14, maxCombo: 7 } }).ok,
    true
  );
  assert.equal(
    transitionHeistStage(run, HEIST_STAGES.PAYOUT, { escaped: true, metrics: { escaped: true, cashPickedCents: 400_000 } }).ok,
    true
  );
  assert.equal(transitionHeistStage(run, HEIST_STAGES.COMPLETED).ok, true);
  assert.equal(isTerminalStage(run.stage), true);
  assert.equal(transitionHeistStage(run, HEIST_STAGES.PLANNING).ok, false);
});

test('H1: payout math scales cleanly in integer cents with anti-exploit cooldowns, diminishing returns, and negative clock clamp', () => {
  const now = 1_750_000_000_000;
  const contract = HEIST_CONTRACTS[0]; // Rialto Vault (mid-tier $125k-$260k)
  const run = createHeistRunState({
    contract,
    difficulty: 'veteran',
    approach: 'tactical',
    crewIds: ['ghost', 'enforcer'], // 8% + 12% = 20% crew cut
  });
  run.stageMetrics.infiltration = { ghost: true, alarmTriggered: false, bonusCents: 200_000 };
  run.stageMetrics.vault = { cracked: true, bonusLootCount: 2 };
  run.stageMetrics.shootout = { cleared: true, maxCombo: 6, headshots: 5, damageTaken: 30, styleScore: 3200 };
  run.stageMetrics.escape = { escaped: true, cashPickedCents: 300_000, nearMisses: 3 };

  const gearCost = calculateHeistEntryCostCents(contract, 'veteran');
  const winPayout = calculateHeistPayout({
    contract,
    run,
    netWorthCents: 50_000_000, // $500k NW
    repeatCount: 0,
    prestigeCount: 0,
    gearCostCents: gearCost,
    won: true,
  });

  assert.equal(winPayout.won, true);
  assert.equal(Number.isInteger(winPayout.grossTakeCents), true);
  assert.equal(Number.isInteger(winPayout.crewCutsCents), true);
  assert.equal(Number.isInteger(winPayout.bankCreditCents), true);
  assert.equal(winPayout.bankCreditCents, winPayout.grossTakeCents - winPayout.crewCutsCents);
  assert.equal(winPayout.grossTakeCents <= getNetWorthPayoutCapCents(contract, 50_000_000), true);
  assert.equal(winPayout.ghostRun, true);

  // Diminishing returns lowers payout on repeated clears of same contract
  const repeatPayout = calculateHeistPayout({
    contract,
    run,
    netWorthCents: 50_000_000,
    repeatCount: 3,
    prestigeCount: 0,
    gearCostCents: gearCost,
    won: true,
  });
  assert.equal(repeatPayout.diminishingMult, 0.5);
  assert.equal(repeatPayout.grossTakeCents < winPayout.grossTakeCents, true);

  // Defeat gives 0 bank credit & positive bail fine
  const losePayout = calculateHeistPayout({
    contract,
    run,
    netWorthCents: 50_000_000,
    repeatCount: 0,
    gearCostCents: gearCost,
    won: false,
  });
  assert.equal(losePayout.won, false);
  assert.equal(losePayout.bankCreditCents, 0);
  assert.equal(losePayout.fineCents > 0, true);

  // Negative clock delta clamps to 0 elapsed -> full cooldown remains
  const heistState = {
    contractCooldowns: { [contract.id]: now },
    repeatCounts: { [contract.id]: { day: getCalendarDayNumber(now), count: 2 } },
  };
  assert.equal(getContractCooldownRemainingMs(heistState, contract.id, now - 50_000), CONTRACT_COOLDOWN_MS);
  assert.equal(getContractCooldownRemainingMs(heistState, contract.id, now + CONTRACT_COOLDOWN_MS + 1), 0);
  assert.equal(getContractRepeatCountToday(heistState, contract.id, now), 2);
  assert.equal(getContractRepeatCountToday(heistState, contract.id, now + 86_400_000), 0);
  assert.equal(getDiminishingReturnsMult(0), 1.0);
  assert.equal(getDiminishingReturnsMult(10), 0.5);
});

test('H1: enemy AI covers >=4 archetypes, selects only legal actions, and never deadlocks', () => {
  const archetypes = ['rusher', 'flanker', 'shield', 'sniper', 'apc_boss'];
  for (const a of archetypes) {
    assert.ok(ENEMY_ARCHETYPES[a], `Missing archetype ${a}`);
  }

  const coverNodes = [
    { x: 4, z: 5, halfW: 1.2, halfD: 0.6, height: 1.2, hp: 100 },
    { x: -5, z: 7, halfW: 1.2, halfD: 0.6, height: 1.2, hp: 100 },
  ];
  const playerPos = { x: 0, z: -8 };

  for (let idx = 0; idx < archetypes.length; idx++) {
    const agent = createEnemyAgent({ id: idx + 1, archetypeId: archetypes[idx], x: 3, z: 12 });
    for (let step = 0; step < 180; step++) {
      const dec = decideEnemyAction(agent, playerPos, coverNodes, 1 / 60, step % 3 === 0);
      assert.equal(LEGAL_AI_ACTIONS.includes(dec.action), true);
      assert.equal(Number.isFinite(dec.moveDirX), true);
      assert.equal(Number.isFinite(dec.moveDirZ), true);
    }
    assert.equal(agent.stuckTicks < 75, true);
  }
});

test('H1: pure Verlet ragdoll solver preserves bone lengths, settles to sleep, handles AABB + blast impulses, and caps pool at 12', () => {
  const pool = new RagdollPool(RAGDOLL_POOL_SIZE);
  const colliders = [{ x: 0, y: 0, z: 2, halfW: 1.5, halfD: 0.8, height: 1.4, hp: 100 }];

  // Spawn 15 bodies -> active count must cap at 12 and totalSpawned == 15
  for (let i = 0; i < 15; i++) {
    const b = pool.spawn({
      x: (i % 4) * 2 - 3,
      y: 0,
      z: Math.floor(i / 4) * 2 - 2,
      hitPoint: { x: (i % 4) * 2 - 3, y: 1.65, z: Math.floor(i / 4) * 2 - 2 },
      impulse: { x: 4, y: 2, z: 9 },
    });
    assert.equal(b.pos.length, JOINT_COUNT * 3);
  }
  assert.equal(pool.getActiveCount(), 12);
  assert.equal(pool.totalSpawned, 15);

  // Step simulation and verify catch-up cap & solver stability
  const substepsLargeDt = pool.step(0.5, colliders); // huge lag spike
  assert.equal(substepsLargeDt, RAGDOLL_MAX_SUBSTEPS);

  for (let i = 0; i < 240; i++) {
    pool.step(1 / 60, colliders);
  }

  for (const body of pool.bodies) {
    assert.equal(body.active, true);
    assert.equal(getMaxBoneLengthError(body) < 0.08, true, 'Bone constraints stayed within tolerance');
    for (let j = 0; j < JOINT_COUNT; j++) {
      const y = body.pos[j * 3 + 1];
      assert.equal(Number.isFinite(y), true);
      assert.equal(y >= body.radii[j] - 0.001, true, 'Joint stayed above ground plane');
    }
  }

  // Test sleep convergence on isolated ragdoll
  pool.reset();
  const solo = pool.spawn({ x: 0, y: 0, z: 0 });
  for (let i = 0; i < 240; i++) {
    pool.step(1 / 60, []);
  }
  assert.equal(solo.sleeping, true);
  assert.equal(getRagdollKineticEnergy(solo) < 0.01, true);

  // Post-collapse hit wakes ragdoll with directional velocity at hit joint
  const headBeforeZ = solo.pos[JOINT.HEAD * 3 + 2];
  applyPointImpulse(
    solo,
    { x: solo.pos[JOINT.HEAD * 3], y: solo.pos[JOINT.HEAD * 3 + 1], z: headBeforeZ },
    { x: 0, y: 4, z: 16 },
    0.75
  );
  assert.equal(solo.sleeping, false);
  pool.step(1 / 60, []);
  assert.equal(solo.pos[JOINT.HEAD * 3 + 2] > headBeforeZ, true);

  // Blast impulse pushes nearby sleeping body outward/upward without NaN or infinite energy
  for (let i = 0; i < 240; i++) pool.step(1 / 60, []);
  const pelvisZBefore = solo.pos[JOINT.PELVIS * 3 + 2];
  applyBlastImpulse(solo, { x: solo.pos[JOINT.PELVIS * 3], y: 0.2, z: pelvisZBefore - 2.0 }, 18, 7.5);
  assert.equal(solo.sleeping, false);
  pool.step(1 / 60, []);
  assert.equal(solo.pos[JOINT.PELVIS * 3 + 2] > pelvisZBefore, true);
  assert.equal(getRagdollKineticEnergy(solo) < 8000, true);
});

import {
  SAVE_SCHEMA_VERSION,
  createInitialState,
  migrateSaveState,
  parseAndValidateSaveJson,
} from '../js/engine/state.js';
import {
  buyCatalogItem,
  hireHeistSpecialist,
  start3dHeistRun,
  settle3dHeistRun,
} from '../js/engine/economy.js';
import { ParticlePool } from '../js/heist/particles.js';

test('H5: save schema v3 migrates v2 saves cleanly and strictly validates heist3d imports', () => {
  assert.equal(SAVE_SCHEMA_VERSION, 3);
  const s3 = createInitialState(777, 1_750_000_000_000);
  assert.equal(s3.schemaVersion, 3);
  assert.equal(s3.settings.aimAssist, true);
  assert.ok(s3.heist3d && typeof s3.heist3d === 'object');

  // Simulate v2 save lacking heist3d & settings.aimAssist
  const v2 = createInitialState(555, 1_750_000_000_000);
  v2.schemaVersion = 2;
  v2.cashCents = 12_345_600;
  delete v2.heist3d;
  delete v2.settings.aimAssist;

  const migrated = migrateSaveState(v2);
  assert.equal(migrated.schemaVersion, 3);
  assert.equal(migrated.cashCents, 12_345_600);
  assert.equal(migrated.settings.aimAssist, true);
  assert.equal(migrated.heist3d.bestScore, 0);

  // Round-trip export/import valid
  const okImport = parseAndValidateSaveJson(JSON.stringify(migrated));
  assert.equal(okImport.ok, true);
  assert.equal(okImport.state.cashCents, 12_345_600);

  // Invalid heist3d fields rejected
  const badSave = structuredClone(migrated);
  badSave.heist3d.bestScore = -100;
  assert.equal(parseAndValidateSaveJson(JSON.stringify(badSave)).ok, false);
});

test('H5: 3D heist crew hire, start fee, win/loss ledger settlement, Bazaar lock, and achievements work atomically', () => {
  const now = 1_750_000_000_000;
  const state = createInitialState(888, now);
  state.cashCents = 150_000_000; // $1,500,000

  // Locked Bazaar reward cannot be purchased before clearing its contract
  const lockedBuy = buyCatalogItem(state, 'gear-neon-rig', now);
  assert.equal(lockedBuy.ok, false);
  assert.equal(lockedBuy.error, 'heist_locked');

  // Hire all 4 specialists -> unlocks heist3d_crew_full
  for (const cid of ['ghost', 'driller', 'enforcer', 'driver']) {
    const hRes = hireHeistSpecialist(state, cid, now);
    assert.equal(hRes.ok, true);
  }
  assert.equal(Boolean(state.achievements.heist3d_crew_full), true);

  // Launch Daily Contract
  const daily = generateDailyContract(state.saveSeed, now);
  const startRes = start3dHeistRun(state, { contract: daily, difficulty: 'standard' }, now);
  assert.equal(startRes.ok, true);

  // Cannot immediately relaunch same contract during cooldown
  const cdRes = start3dHeistRun(state, { contract: daily, difficulty: 'standard' }, now + 5000);
  assert.equal(cdRes.ok, false);
  assert.equal(cdRes.error, 'cooldown');

  // Complete full run with ghost + 8x combo + ragdolls
  const run = createHeistRunState({
    contract: daily,
    difficulty: 'standard',
    approach: 'stealth',
    crewIds: ['ghost', 'driller'],
  });
  run.stageMetrics.infiltration = { ghost: true, alarmTriggered: false, bonusCents: 100_000 };
  run.stageMetrics.vault = { cracked: true, bonusLootCount: 2 };
  run.stageMetrics.shootout = { cleared: true, maxCombo: 8, headshots: 6, damageTaken: 20, styleScore: 4500, ragdollsSpawned: 52 };
  run.stageMetrics.escape = { escaped: true, cashPickedCents: 250_000, nearMisses: 2 };

  const settleWin = settle3dHeistRun(
    state,
    { run, contract: daily, gearCostCents: startRes.gearCostCents, won: true, aborted: false },
    now + 60_000
  );
  assert.equal(settleWin.ok, true);
  assert.equal(settleWin.won, true);
  assert.equal(state.heist3d.heists3dCompleted, 1);
  assert.equal(state.heist3d.ghostRuns, 1);
  assert.equal(Boolean(state.achievements.heist3d_first), true);
  assert.equal(Boolean(state.achievements.heist3d_ghost), true);
  assert.equal(Boolean(state.achievements.heist3d_combo_8), true);
  assert.equal(Boolean(state.achievements.heist3d_daily), true);
  assert.equal(Boolean(state.achievements.heist3d_ragdoll_50), true);

  // Contract reward unlocked in Bazaar and can now be purchased
  if (daily.bazaarUnlockId) {
    assert.equal(Boolean(state.heist3d.unlockedRewards[daily.bazaarUnlockId]), true);
    state.cashCents = 60_000_000_000; // $600M covers even Apex Legacy trophy
    const unlockedBuy = buyCatalogItem(state, daily.bazaarUnlockId, now + 61_000);
    assert.equal(unlockedBuy.ok, true);
  }

  // Defeat bail fine never drives cash negative
  const broke = createInitialState(999, now);
  broke.cashCents = 10_000; // $100
  const loseRun = createHeistRunState({ contract: HEIST_CONTRACTS[0], difficulty: 'standard' });
  const settleLose = settle3dHeistRun(
    broke,
    { run: loseRun, contract: HEIST_CONTRACTS[0], gearCostCents: 0, won: false, aborted: false },
    now
  );
  assert.equal(settleLose.ok, true);
  assert.equal(broke.cashCents >= 0, true);
  assert.equal(settleLose.payout.fineCents <= 10_000, true);
});

test('H6: ragdoll and particle pools support 20 consecutive mount/reset cycles cleanly', () => {
  const ragPool = new RagdollPool(RAGDOLL_POOL_SIZE);
  const partPool = new ParticlePool(120);

  for (let cycle = 0; cycle < 20; cycle++) {
    ragPool.reset();
    partPool.reset();
    for (let i = 0; i < 16; i++) {
      ragPool.spawn({ x: i - 8, y: 0, z: 2, impulse: { x: 2, y: 3, z: 5 } });
      partPool.spawnBurst(0, 1, 0, '#ff4d8d', 12, { speed: 6, life: 0.4 });
    }
    ragPool.step(1 / 60, []);
    partPool.step(1 / 60);
    assert.equal(ragPool.getActiveCount(), RAGDOLL_POOL_SIZE);
    assert.equal(partPool.items.length, 120);
  }

  ragPool.reset();
  partPool.reset();
  assert.equal(ragPool.getActiveCount(), 0);
  assert.equal(partPool.items.some((p) => p.active), false);
});

import { angleDiff, dampAngle, mat4Create, mat4Ortho, raycastBoxes2D } from '../js/heist/webgl/math.js';
import { writeOccludedVisionFan } from '../js/heist/webgl/meshes.js';

test('H7: occluded vision cone raycasting, angle damping, shadow ortho matrix, and shell/smoke/scorch FX behave accurately', () => {
  // Raycast hits pillar at z=3 (halfD=1 -> minZ=2)
  const boxes = [{ x: 0, z: 3, halfW: 1, halfD: 1 }];
  const hitDist = raycastBoxes2D(0, 0, 0, 1, 10, boxes);
  assert.equal(Math.abs(hitDist - 2) < 1e-4, true);

  // Misses pillar off to the side -> returns maxRange
  const missDist = raycastBoxes2D(0, 0, 1, 0, 10, boxes);
  assert.equal(missDist, 10);

  // Dynamic vision fan writes exact vertex floats with zero overrun
  const fanBuf = new Float32Array(26 * 3 * 8);
  const floatsWritten = writeOccludedVisionFan(0, 0, 0, 0.45, 9, boxes, fanBuf, 26);
  assert.equal(floatsWritten, 26 * 3 * 8);

  // Angle wrap-around shortest path
  const d = angleDiff(Math.PI - 0.1, -Math.PI + 0.1);
  assert.equal(Math.abs(d - 0.2) < 1e-6, true);
  const damped = dampAngle(0, 1.0, 10, 0.1);
  assert.equal(damped > 0.5 && damped < 1.0, true);

  // Ortho matrix valid finite entries
  const ortho = mat4Ortho(mat4Create(), -15, 15, -15, 15, 1, 60);
  assert.equal(ortho.every((n) => Number.isFinite(n)), true);

  // Shell casing, smoke, & scorch decals
  const fx = new ParticlePool(32);
  fx.spawnShellCasing(1, 1.2, 2, 0.5);
  fx.spawnSmoke(0, 0.5, 0, '#94a3b8', 3);
  fx.spawnScorchDecal(2, 2, 2.5, 5);
  fx.step(1 / 60);
  assert.equal(fx.items.some((p) => p.active && p.kind === 3), true);
  assert.equal(fx.items.some((p) => p.active && p.kind === 4), true);
  assert.equal(fx.items.some((p) => p.active && p.kind === 5), true);
});

import { ShootoutStage } from '../js/heist/stages/shootoutStage.js';

test('H8: shootout rebalance grants fair armor, strong cover mitigation, medkits, wave-clear heal, and generous aim assist', () => {
  assert.equal(ENEMY_ARCHETYPES.apc_boss.maxHp, 380);
  assert.equal(ENEMY_ARCHETYPES.rusher.damage <= 6, true);

  const mockCamera = {
    startSweep() {}, follow() {}, addTrauma() {}, triggerHitStop() {}, triggerKillCam() {},
  };
  const particles = new ParticlePool(64);
  const run = createHeistRunState({
    contract: HEIST_CONTRACTS[0],
    difficulty: 'standard',
    approach: 'tactical',
    crewIds: [],
    weaponId: 'carbine',
  });
  const stage = new ShootoutStage({
    contract: HEIST_CONTRACTS[0],
    run,
    lang: 'hr',
    camera: mockCamera,
    particles,
    music: null,
    aimAssist: true,
  });

  assert.equal(stage.player.maxHp >= 165, true);
  assert.equal(stage.medkits.filter((m) => m.active).length, 2);

  // Medkit heals damaged player
  stage.player.hp = 90;
  stage.player.x = stage.medkits[0].x;
  stage.player.z = stage.medkits[0].z;
  const dummyInput = { getMoveVector: () => ({ x: 0, z: 0 }), aimActive: false, isFiring: () => false };
  stage.update(1 / 60, dummyInput);
  assert.equal(stage.player.hp, 135);
  assert.equal(stage.medkits[0].active, false);

  // Aim assist finds front-cone enemy
  const lock = stage._findAimAssistTarget(Math.PI, 36, 0.05);
  assert.ok(lock && lock.enemy && lock.enemy.alive);

  // Wave clear restores HP (+40% maxHp) and reactivates courtyard medkits
  stage.player.hp = 60;
  for (const en of stage.enemies) en.alive = false;
  stage.update(1 / 60, dummyInput);
  assert.equal(stage.waveIndex, 1);
  assert.equal(stage.player.hp > 60, true);
  assert.equal(stage.medkits[0].active, true);
});
import {
  buildBootGeometry,
  buildCarBodyGeometry,
  buildCarCabinGeometry,
  buildFoliageClusterGeometry,
  buildHumanTorsoGeometry,
  buildHumanHeadGeometry,
  buildHelicopterBodyGeometry,
  buildPalmFrondGeometry,
  buildPistolSlideGeometry,
  buildJerseyBarrierGeometry,
  buildSuvBodyGeometry,
  buildSuvCabinGeometry,
} from '../js/heist/webgl/meshes.js';
import { InfiltrationStage } from '../js/heist/stages/infiltrationStage.js';

test('H9: sculpted 3D geometry builders, arterial blood FX, and living civilians/tellers/bystanders work cleanly', () => {
  const builders = [
    buildBootGeometry,
    buildCarBodyGeometry,
    buildCarCabinGeometry,
    buildFoliageClusterGeometry,
    buildHumanTorsoGeometry,
    buildHumanHeadGeometry,
    buildHelicopterBodyGeometry,
    buildPalmFrondGeometry,
    buildPistolSlideGeometry,
    buildJerseyBarrierGeometry,
    buildSuvBodyGeometry,
    buildSuvCabinGeometry,
  ];
  for (const fn of builders) {
    const buf = fn();
    assert.equal(buf instanceof Float32Array, true);
    assert.equal(buf.length > 0, true);
    assert.equal(buf.length % 24, 0, `${fn.name} must contain whole triangles (24 floats each)`);
    assert.equal(buf.every((n) => Number.isFinite(n)), true, `${fn.name} must contain finite floats`);
  }

  // Blood splatter droplets, aerosol mist (kind 8), concrete impact dust & crimson pools
  const fx = new ParticlePool(64);
  fx.spawnBloodSplatter(1.0, 1.2, 2.0, 0.5, 0.2, -0.8, 12);
  fx.spawnBloodPool(1.2, 1.8, 1.25, 10.0);
  fx.spawnImpactDust(0, 0.8, 1.0, 4);
  assert.equal(fx.items.some((p) => p.active && p.kind === 8), true, 'Blood splatter must spawn aerosol bloodMist (kind 8)');
  assert.equal(fx.items.some((p) => p.active && p.kind === 0), true, 'Impact dust must spawn concrete debris chips');
  for (let s = 0; s < 30; s++) fx.step(1 / 60);
  assert.equal(fx.items.some((p) => p.active && p.kind === 6 && p.y <= 0.03), true);
  assert.equal(fx.items.some((p) => p.active && p.kind === 7), true);

  // InfiltrationStage tellers & civilians + ShootoutStage bystanders step cleanly headless
  const mockCamera = {
    startSweep() {}, follow() {}, addTrauma() {}, triggerHitStop() {}, triggerKillCam() {},
  };
  const dummyInput = { getMoveVector: () => ({ x: 0, z: 0 }), aimActive: false, isFiring: () => false };
  const run = createHeistRunState({
    contract: HEIST_CONTRACTS[0],
    difficulty: 'standard',
    approach: 'tactical',
    crewIds: [],
    weaponId: 'carbine',
  });

  const infStage = new InfiltrationStage({
    contract: HEIST_CONTRACTS[0],
    run,
    lang: 'hr',
    camera: mockCamera,
    particles: fx,
    music: null,
  });
  assert.equal(infStage.tellers.length >= 2, true);
  assert.equal(infStage.civilians.length >= 4, true);
  infStage.update(1 / 60, dummyInput);

  const shootStage = new ShootoutStage({
    contract: HEIST_CONTRACTS[0],
    run,
    lang: 'hr',
    camera: mockCamera,
    particles: fx,
    music: null,
    aimAssist: true,
  });
  assert.equal(shootStage.bystanders.length >= 4, true);
  const firstCop = shootStage.enemies.find((e) => e.alive);
  shootStage._damageEnemy(firstCop, 999, { x: firstCop.x, y: 1.2, z: firstCop.z }, 0, 1, -8, false);
  assert.equal(fx.items.some((p) => p.active && p.kind === 7), true);
});

import { VaultStage } from '../js/heist/stages/vaultStage.js';
import { HeistCamera } from '../js/heist/webgl/camera.js';
import { drawFirstPersonViewmodel3D } from '../js/heist/webgl/sceneHelpers.js';

test('H10: on-foot heist stages run in first-person with look deltas, camera-relative movement, 3D pitch shooting, and viewmodels', () => {
  const cam = new HeistCamera();
  cam.setReducedMotion(true);
  cam.followFirstPerson(1.0, 1.66, 2.0, Math.PI, 0.1, 0.5, 68, 30);
  assert.equal(Math.abs(cam.y - 1.66) < 0.05, true);
  assert.equal(cam.ty > cam.y, true);
  assert.equal(cam.tz < cam.z, true);

  const fx = new ParticlePool(64);
  const run = createHeistRunState({
    contract: HEIST_CONTRACTS[0],
    difficulty: 'standard',
    approach: 'tactical',
    crewIds: [],
    weaponId: 'carbine',
  });

  let dx = 100;
  let dy = -40;
  const fpsInput = {
    getMoveVector: () => ({ x: 0, z: -1 }), // forward along camera yaw
    consumeLookDelta: () => {
      const out = { dx, dy };
      dx = 0;
      dy = 0;
      return out;
    },
    aimActive: false,
    isFiring: () => false,
  };

  // Infiltration FPS
  const inf = new InfiltrationStage({ contract: HEIST_CONTRACTS[0], run, lang: 'hr', camera: cam, particles: fx, music: null });
  const infStartZ = inf.player.z;
  inf.update(0.1, fpsInput);
  assert.notEqual(inf.player.yaw, Math.PI);
  assert.equal(inf.player.pitch > 0, true);
  assert.equal(inf.player.z < infStartZ, true);
  assert.equal(inf.getHudState().showCrosshair, true);
  assert.equal(inf.getHudState().showLookStick, true);

  // Vault FPS
  const vault = new VaultStage({ contract: HEIST_CONTRACTS[0], run, lang: 'hr', camera: cam, particles: fx, music: null });
  dx = 50;
  dy = -20;
  const vaultStartZ = vault.player.z;
  vault.update(0.1, fpsInput);
  assert.notEqual(vault.player.yaw, Math.PI);
  assert.equal(vault.player.pitch > 0, true);
  assert.equal(vault.player.z < vaultStartZ, true);
  assert.equal(vault.getHudState().showCrosshair, true);
  assert.equal(vault.getHudState().showLookStick, true);

  // Shootout FPS 3D over-cover shooting & hit-marker
  const shoot = new ShootoutStage({ contract: HEIST_CONTRACTS[0], run, lang: 'hr', camera: cam, particles: fx, music: null, aimAssist: false });
  const target = shoot.enemies.find((e) => e.alive);
  const barrier = shoot.covers[2]; // center barrier at x=0, z=2.2, height=1.2
  shoot.player.x = 0;
  shoot.player.z = 5.0;
  target.x = 0;
  target.z = -1.5;
  const hpBefore = target.hp;
  // Aim over the 1.2m concrete barrier from eye height 1.66m straight at enemy chest (y ~ 1.3m)
  shoot.player.yaw = Math.atan2(target.x - shoot.player.x, target.z - shoot.player.z);
  shoot.player.pitch = Math.atan2(1.35 - 1.66, Math.hypot(target.x - shoot.player.x, target.z - shoot.player.z));
  const barrierHpBefore = barrier.hp;
  shoot._tryFire(false);
  assert.equal(target.hp < hpBefore, true, 'Standing FPS shot aimed at enemy chest should clear 1.2m cover and hit enemy');
  assert.equal(barrier.hp, barrierHpBefore, 'Barrier below sightline should not block over-cover FPS shot');
  assert.equal(shoot.getHudState().hitMarker, true);
  assert.equal(shoot.getHudState().showCrosshair, true);

  // Viewmodel renderer exercises all weapon types cleanly without throwing
  const draws = [];
  const mockRenderer = {
    drawMesh(key, opts) {
      draws.push({ key, opts });
    },
  };
  for (const wId of ['pistol', 'smg', 'shotgun', 'carbine', 'sniper', 'drill', 'hacking']) {
    draws.length = 0;
    drawFirstPersonViewmodel3D(mockRenderer, {
      eyeX: 0, eyeY: 1.66, eyeZ: 5,
      yaw: Math.PI, pitch: 0.05,
      weaponId: wId, recoil: 0.8, reloadFrac: 0.2, moveAmt: 1, walkPhase: 1.5, timeSec: 2.0,
    });
    assert.equal(draws.length >= 6, true, `Viewmodel ${wId} must emit composite weapon & arm meshes`);
    for (const d of draws) {
      if (d.opts.x !== undefined) assert.equal(Number.isFinite(d.opts.x), true);
    }
  }
});

import { EscapeStage } from '../js/heist/stages/escapeStage.js';

test('H11: AAA FPS spring recoil, ADS zoom, grounded ragdoll travel, and continuous escape steering', () => {
  const cam = new HeistCamera();
  cam.setReducedMotion(true);
  const fx = new ParticlePool(64);
  const run = createHeistRunState({
    contract: HEIST_CONTRACTS[0],
    difficulty: 'standard',
    approach: 'tactical',
    crewIds: [],
    weaponId: 'carbine',
  });

  // 1. Spring recoil recovers cleanly without permanent pitch climb
  const shoot = new ShootoutStage({
    contract: HEIST_CONTRACTS[0],
    run,
    lang: 'hr',
    camera: cam,
    particles: fx,
    music: null,
    aimAssist: false,
  });
  const basePitch = 0.02;
  shoot.player.pitch = basePitch;
  shoot._tryFire(false);
  assert.equal(shoot.player.recoilPitch > 0.01, true, 'Firing kicks temporary visual recoilPitch');
  const idleInput = {
    getMoveVector: () => ({ x: 0, z: 0 }),
    consumeLookDelta: () => ({ dx: 0, dy: 0 }),
    isAds: () => false,
    isFiring: () => false,
    aimActive: false,
  };
  for (let i = 0; i < 30; i++) shoot.update(1 / 60, idleInput);
  assert.equal(shoot.player.recoilPitch < 0.005, true, 'Visual recoilPitch springs back smoothly to rest');
  assert.equal(Math.abs(shoot.player.pitch - basePitch) < 0.02, true, 'Permanent player.pitch does not drift excessively');

  // 2. ADS mode interpolates adsFrac and zooms camera FOV below 55 deg
  const adsInput = {
    ...idleInput,
    isAds: () => true,
  };
  for (let i = 0; i < 30; i++) shoot.update(1 / 60, adsInput);
  assert.equal(shoot.player.adsFrac > 0.8, true, 'ADS blends adsFrac cleanly toward 1.0');
  assert.equal(cam.fov < (55 * Math.PI) / 180, true, 'ADS zooms camera FOV below 55 degrees');

  // 3. Lethal hit spawns grounded ragdoll that settles within < 3.5m of spawn origin
  shoot.ragdolls.reset();
  const enemy = shoot.enemies.find((e) => e.alive && !ENEMY_ARCHETYPES[e.archetypeId]?.isBoss);
  const spawnX = enemy.x;
  const spawnZ = enemy.z;
  shoot._damageEnemy(enemy, 999, { x: spawnX, y: 1.2, z: spawnZ }, 0, 0.35, -5.0, false);
  const body = shoot.ragdolls.bodies[0];
  assert.equal(body.active, true);
  for (let i = 0; i < 150; i++) shoot.ragdolls.step(1 / 60, shoot.covers, 16);
  const pelvisX = body.pos[JOINT.PELVIS * 3];
  const pelvisZ = body.pos[JOINT.PELVIS * 3 + 2];
  assert.equal(Math.hypot(pelvisX - spawnX, pelvisZ - spawnZ) < 3.5, true, 'Ragdoll crumples realistically instead of flying away');

  // 4. EscapeStage continuous analog steering (left strictly decreases carX, right strictly increases carX)
  const esc = new EscapeStage({
    contract: HEIST_CONTRACTS[0],
    run,
    lang: 'hr',
    camera: cam,
    particles: fx,
    music: null,
  });
  const leftInput = {
    getMoveVector: () => ({ x: 0, z: 0 }),
    consumeLookDelta: () => ({ dx: 0, dy: 0 }),
    isSteerLeft: () => true,
    isSteerRight: () => false,
    isFiring: () => false,
    aimActive: false,
  };
  for (let i = 0; i < 24; i++) esc.update(1 / 60, leftInput);
  assert.equal(esc.carX < -0.5, true, 'Holding Left steers carX smoothly negative (left)');
  assert.equal(esc.carYaw > Math.PI, true, 'Left steer angles car chassis left');

  const rightInput = {
    ...leftInput,
    isSteerLeft: () => false,
    isSteerRight: () => true,
  };
  for (let i = 0; i < 48; i++) esc.update(1 / 60, rightInput);
  assert.equal(esc.carX > 0.5, true, 'Holding Right steers carX smoothly positive (right)');
  assert.equal(esc.carYaw < Math.PI, true, 'Right steer angles car chassis right');
  assert.equal(esc.getHudState().showSteerBtns, true);
  assert.equal(esc.getHudState().hideMoveStick, true);
});

import fs from 'node:fs';
import { HeistInputController } from '../js/heist/input.js';
import { drawCharacter3D, drawStreetTree3D, drawUrbanBuilding3D, drawVehicle3D } from '../js/heist/webgl/sceneHelpers.js';

function createMockDomElement() {
  const listeners = new Map();
  return {
    style: {},
    classList: {
      set: new Set(),
      add(...cls) { for (const c of cls) this.set.add(c); },
      remove(...cls) { for (const c of cls) this.set.delete(c); },
      toggle(cls, force) {
        if (force === undefined) {
          if (this.set.has(cls)) this.set.delete(cls);
          else this.set.add(cls);
        } else if (force) this.set.add(cls);
        else this.set.delete(cls);
      },
      contains(cls) { return this.set.has(cls); },
    },
    addEventListener(ev, fn) {
      if (!listeners.has(ev)) listeners.set(ev, []);
      listeners.get(ev).push(fn);
    },
    removeEventListener(ev, fn) {
      const arr = listeners.get(ev);
      if (!arr) return;
      const idx = arr.indexOf(fn);
      if (idx >= 0) arr.splice(idx, 1);
    },
    setPointerCapture() {},
    getBoundingClientRect() { return { left: 0, top: 0, width: 100, height: 100 }; },
    dispatch(ev, payload = {}) {
      const event = { preventDefault() {}, stopPropagation() {}, pointerId: 1, clientX: 50, clientY: 50, ...payload };
      for (const fn of listeners.get(ev) || []) fn(event);
    },
  };
}

test('H12: mobile fire latch, ADS button toggle, CSS pointer-events, and realistic courtyard/highway stage renders work cleanly', () => {
  const fireBtnEl = createMockDomElement();
  const adsBtnEl = createMockDomElement();
  const stageEl = createMockDomElement();
  const actions = [];

  const ctrl = new HeistInputController({
    stageEl,
    fireBtnEl,
    adsBtnEl,
    onAction: (act) => actions.push(act),
  });

  // Quick touch tap: pointerdown + immediate pointerup within the same frame still latches 1 shot
  fireBtnEl.dispatch('pointerdown', { pointerId: 7, clientX: 20, clientY: 20 });
  fireBtnEl.dispatch('pointerup', { pointerId: 7, clientX: 20, clientY: 20 });
  assert.equal(ctrl.isFiring(), true, 'Quick mobile tap on fire button must latch isFiring() for the frame');
  ctrl.clearFrameLatches();
  assert.equal(ctrl.isFiring(), false, 'clearFrameLatches() clears buffered tap latch after frame update');

  // ADS button tap toggles ADS cleanly
  assert.equal(ctrl.isAds(), false);
  adsBtnEl.dispatch('pointerdown', { pointerId: 8 });
  assert.equal(ctrl.isAds(), true);
  assert.equal(actions.includes('ads_toggle'), true);
  adsBtnEl.dispatch('pointerdown', { pointerId: 9 });
  assert.equal(ctrl.isAds(), false);
  ctrl.dispose();

  // CSS contract check: mobile fire/ADS/action buttons must explicitly accept pointer-events
  const appsCss = fs.readFileSync(new URL('../css/apps.css', import.meta.url), 'utf8');
  assert.match(appsCss, /\.heist-ads-btn[\s\S]*?pointer-events:\s*auto;/);
  assert.match(appsCss, /\.heist-fire-btn[\s\S]*?pointer-events:\s*auto;/);
  assert.match(appsCss, /\.heist-act-btn[\s\S]*?pointer-events:\s*auto;/);

  // Full render smoke check across ShootoutStage, EscapeStage, Police SUV, Street Tree, and Townhouse
  const rendered = [];
  const mockRenderer = {
    atmosphere: null,
    setAtmosphere(fog, density) { this.atmosphere = { fog, density }; },
    addPointLight() {},
    drawShadowBlob() {},
    drawDynamicFan() {},
    drawMesh(key, opts) { rendered.push({ key, opts }); },
    beginGlowPass() {},
    drawGlowSprite() {},
    endGlowPass() {},
  };

  drawVehicle3D(mockRenderer, { x: 0, z: 0, yaw: Math.PI, isPolice: true, isSuv: true, openDoors: true });
  assert.equal(rendered.some((d) => d.key === 'suvBody'), true);
  assert.equal(rendered.some((d) => d.opts?.tex === 'policeLivery'), true);
  assert.equal(rendered.some((d) => d.opts?.tex === 'alloyWheel'), true);

  rendered.length = 0;
  drawCharacter3D(mockRenderer, { x: 0, z: 0, yaw: 0, role: 'cop' });
  assert.equal(rendered.some((d) => d.opts?.tex === 'face'), true);

  rendered.length = 0;
  drawStreetTree3D(mockRenderer, 0, 0, 1.0);
  assert.equal(rendered.some((d) => d.opts?.tex === 'bark'), true);
  assert.equal(rendered.some((d) => d.key === 'foliage' && d.opts?.tex === 'foliage'), true);

  rendered.length = 0;
  drawUrbanBuilding3D(mockRenderer, { x: 0, z: 0, w: 12, h: 10, d: 8, style: 'brick' });
  assert.equal(rendered.some((d) => d.opts?.tex === 'brick'), true);

  const cam = new HeistCamera();
  const fx = new ParticlePool(64);
  const run = createHeistRunState({
    contract: HEIST_CONTRACTS[0],
    difficulty: 'standard',
    approach: 'tactical',
    crewIds: [],
    weaponId: 'pistol',
  });

  const inf = new InfiltrationStage({ contract: HEIST_CONTRACTS[0], run, lang: 'hr', camera: cam, particles: fx, music: null });
  cam.cutsceneTimer = 0;
  rendered.length = 0;
  inf.render(mockRenderer);
  assert.equal(mockRenderer.atmosphere.fog, '#c6d5e3');
  assert.equal(rendered.some((d) => d.opts?.tex === 'marble'), true);

  const vault = new VaultStage({ contract: HEIST_CONTRACTS[0], run, lang: 'hr', camera: cam, particles: fx, music: null });
  rendered.length = 0;
  vault.render(mockRenderer);
  assert.equal(rendered.some((d) => d.opts?.tex === 'vaultWall'), true);

  const shoot = new ShootoutStage({ contract: HEIST_CONTRACTS[0], run, lang: 'hr', camera: cam, particles: fx, music: null });
  cam.cutsceneTimer = 0;
  rendered.length = 0;
  shoot.render(mockRenderer);
  assert.equal(rendered.some((d) => d.opts?.tex === 'cobble'), true);
  assert.equal(rendered.some((d) => d.key === 'pistolSlide'), true);
  assert.equal(mockRenderer.atmosphere.fog, '#b8cde0');

  const esc = new EscapeStage({ contract: HEIST_CONTRACTS[0], run, lang: 'hr', camera: cam, particles: fx, music: null });
  esc.entities.push({ kind: 'cop', lane: 1, z: -12 });
  rendered.length = 0;
  esc.render(mockRenderer);
  assert.equal(rendered.some((d) => d.key === 'suvBody'), true);
  assert.equal(rendered.some((d) => d.opts?.tex === 'plaster'), true);
  assert.equal(rendered.some((d) => d.opts?.tex === 'highwaySign'), true);
  assert.equal(mockRenderer.atmosphere.fog, '#bfd2e2');
});

import { HEIST_WEAPONS } from '../js/heist/contracts.js';
import { MATERIAL_REGISTRY, resolveMaterialDef } from '../js/heist/webgl/materials.js';
import { STAGE_ASSET_MANIFEST, StageAssetLoader, validateStageManifest } from '../js/heist/webgl/assetLoader.js';
import { QUALITY_TIERS, QualityController, TIER_CONFIGS } from '../js/heist/webgl/quality.js';
import {
  ANIM_STATES,
  BONE_REST_OFFSETS,
  computeRagdollBoneMatrices,
  evaluateCharacterBones,
} from '../js/heist/webgl/animation.js';
import { buildSkinnedHumanoidMesh } from '../js/heist/webgl/meshes.js';
import { StreetRaceModal } from '../js/components/raceGame.js';

test('H13: PBR material registry and stage asset manifest are complete and within budget', () => {
  const matEntries = Object.values(MATERIAL_REGISTRY);
  assert.equal(matEntries.length >= 25, true);
  for (const m of matEntries) {
    assert.equal(m.roughness >= 0 && m.roughness <= 1, true, `Bad roughness on ${m.id}`);
    assert.equal(m.metalness >= 0 && m.metalness <= 1, true, `Bad metalness on ${m.id}`);
    assert.equal(m.ao >= 0 && m.ao <= 1, true, `Bad ao on ${m.id}`);
  }

  for (const alias of ['brick', 'marble', 'concreteChipped', 'crackedGlass', 'wetAsphalt', 'gold', 'cash', 'bulletHole']) {
    assert.ok(resolveMaterialDef(alias), `Missing material alias: ${alias}`);
  }

  assert.deepEqual(validateStageManifest(), { ok: true });
  assert.ok(STAGE_ASSET_MANIFEST.chase);

  const ensured = [];
  let activePreset = null;
  const loader = new StageAssetLoader({
    ensureMaterial: (k) => ensured.push(k),
    setLightingPreset: (p) => { activePreset = p; },
  });
  loader.prepareStage('shootout');
  assert.equal(activePreset, 'rooftop_dusk');
  assert.equal(loader.isStageReady('shootout'), true);
  assert.equal(ensured.includes('cobblestone'), true);
});

test('H14: QualityController handles tiers, manual overrides, and hysteresis auto-downgrade without oscillation', () => {
  assert.deepEqual(QUALITY_TIERS, ['low', 'medium', 'high']);
  assert.equal(TIER_CONFIGS.low.shadows, false);
  assert.equal(TIER_CONFIGS.high.dofEnabled, true);

  let changes = 0;
  const qc = new QualityController({ mode: 'auto', onTierChange: () => { changes++; } });
  assert.equal(qc.activeTier, 'medium');

  // Alternating jitter inside deadband should not oscillate tier
  for (let i = 0; i < 60; i++) {
    qc.recordFrame(i % 2 === 0 ? 15 : 20);
  }
  assert.equal(qc.activeTier, 'medium');
  assert.equal(changes, 0);

  // Sustained >24ms slow frames trigger clean downgrade to low
  for (let i = 0; i < 65; i++) {
    qc.recordFrame(28);
  }
  assert.equal(qc.activeTier, 'low');
  assert.equal(changes, 1);

  qc.setMode('high');
  assert.equal(qc.activeTier, 'high');
  assert.equal(qc.getConfig().shadowRes, 1536);
});

test('H15: 16-bone procedural character animation states and GPU skinning meshes evaluate cleanly', () => {
  assert.equal(ANIM_STATES.length >= 15, true);
  assert.equal(BONE_REST_OFFSETS.length, 16);

  const mats = new Float32Array(16 * 16);
  const joints = new Float32Array(16 * 3);

  for (const st of ANIM_STATES) {
    evaluateCharacterBones({ state: st, prevState: 'idle', blend: 0.5, phase: 1.25, aimPitch: 0.12, recoil: 0.4 }, mats, joints);
    for (let i = 0; i < mats.length; i++) {
      assert.equal(Number.isFinite(mats[i]), true, `Non-finite bone matrix in state ${st}`);
    }
    for (let j = 0; j < joints.length; j++) {
      assert.equal(Number.isFinite(joints[j]), true, `Non-finite joint in state ${st}`);
    }
  }

  const pool = new RagdollPool(2);
  const body = pool.spawn({ x: 1, y: 0, z: -2, impulse: { x: 2, y: 1, z: -1 } });
  pool.step(1 / 60, []);
  computeRagdollBoneMatrices(body, mats);
  for (let i = 0; i < mats.length; i++) {
    assert.equal(Number.isFinite(mats[i]), true);
  }

  for (const lod of [0, 1]) {
    const sk = buildSkinnedHumanoidMesh(lod);
    for (const part of [sk.torsoAndArms, sk.legs]) {
      assert.equal(part instanceof Float32Array, true);
      assert.equal(part.length > 0 && part.length % 12 === 0, true);
      const vCount = part.length / 12;
      for (let v = 0; v < vCount; v++) {
        const b0 = part[v * 12 + 8];
        const b1 = part[v * 12 + 9];
        const w0 = part[v * 12 + 10];
        const w1 = part[v * 12 + 11];
        assert.equal(b0 >= 0 && b0 < 16 && b1 >= 0 && b1 < 16, true);
        assert.equal(Math.abs(w0 + w1 - 1.0) < 0.05, true);
      }
    }
  }
});

test('H16: ParticlePool bloodMode toggles & decal caps work, and HEIST_WEAPONS includes sniper', () => {
  assert.equal(HEIST_WEAPONS.some((w) => w.id === 'sniper' && w.range >= 45), true);

  const fx = new ParticlePool(320);
  fx.setBloodMode('off');
  fx.spawnBloodSplatter(0, 1, 0, 1, 0, 1, 18);
  fx.spawnBloodPool(0, 0, 1.2, 12);
  assert.equal(fx.items.some((p) => p.active && (p.kind === 6 || p.kind === 7 || p.kind === 8)), false);

  fx.reset();
  fx.setBloodMode('reduced');
  fx.spawnBloodSplatter(0, 1, 0, 1, 0, 1, 16);
  fx.spawnBloodPool(0, 0, 1.2, 12);
  assert.equal(fx.items.some((p) => p.active && p.kind === 7), false);
  const reducedBloodCount = fx.items.filter((p) => p.active && (p.kind === 6 || p.kind === 8)).length;
  assert.equal(reducedBloodCount > 0, true);

  fx.reset();
  fx.setBloodMode('full');
  for (let i = 0; i < 65; i++) {
    fx.spawnBloodPool(i * 0.1, 0, 1.0, 10);
    fx.spawnBulletHole(i * 0.1, 0.02, 0, 0, 0.1, 12);
  }
  assert.equal(fx.items.filter((p) => p.active && p.kind === 7).length <= 12, true);
  assert.equal(fx.items.filter((p) => p.active && p.kind === 9).length <= 48, true);
});

test('H17: save state v2->v3 migration and JSON validator normalize graphicsTier and bloodMode', () => {
  const fresh = createInitialState(777);
  assert.equal(fresh.settings.graphicsTier, 'auto');
  assert.equal(fresh.settings.bloodMode, 'full');

  const migrated = migrateSaveState({
    schemaVersion: 2,
    settings: { sound: true, graphicsTier: 'ultra_invalid', bloodMode: 'gore_invalid' },
  });
  assert.equal(migrated.schemaVersion, SAVE_SCHEMA_VERSION);
  assert.equal(migrated.settings.graphicsTier, 'auto');
  assert.equal(migrated.settings.bloodMode, 'full');

  const json = JSON.stringify({
    ...fresh,
    settings: { ...fresh.settings, graphicsTier: 'high', bloodMode: 'reduced' },
  });
  const parsed = parseAndValidateSaveJson(json);
  assert.equal(parsed.ok, true);
  assert.equal(parsed.state.settings.graphicsTier, 'high');
  assert.equal(parsed.state.settings.bloodMode, 'reduced');
});

test('H18: StreetRaceModal headless import, Escape weather presets, Shootout sniper, and 20x pool stress work', () => {
  assert.equal(typeof StreetRaceModal, 'function');

  const presets = [];
  const draws = [];
  const mockR = {
    atmosphere: { fog: '' },
    setAtmosphere: (f) => { mockR.atmosphere.fog = f; },
    setLightingPreset: (p) => presets.push(p),
    addPointLight: () => {},
    drawMesh: (key, opts) => draws.push({ key, opts }),
    drawShadowBlob: () => {},
    drawDynamicFan: () => {},
    beginGlowPass: () => {},
    drawGlowSprite: () => {},
    endGlowPass: () => {},
  };

  const cam = new HeistCamera();
  const fx = new ParticlePool(320);

  // Escape biome presets: night contract & gellhorn storm
  const nightContract = HEIST_CONTRACTS.find((c) => c.id === 'heist_starfish_cage');
  const rainContract = HEIST_CONTRACTS.find((c) => c.biome === 'gellhorn');
  const run = createHeistRunState({
    contract: rainContract,
    difficulty: 'standard',
    approach: 'tactical',
    crewIds: [],
    weaponId: 'sniper',
  });

  const escNight = new EscapeStage({ contract: nightContract, run, lang: 'hr', camera: cam, particles: fx, music: null });
  escNight.render(mockR);
  assert.equal(presets.includes('chase_night'), true);

  presets.length = 0;
  draws.length = 0;
  const escRain = new EscapeStage({ contract: rainContract, run, lang: 'hr', camera: cam, particles: fx, music: null });
  escRain.render(mockR);
  assert.equal(presets.includes('chase_rain'), true);
  assert.equal(draws.some((d) => d.opts?.tex === 'wetAsphalt'), true);

  // Shootout sniper & 20x pool churn stress
  const shoot = new ShootoutStage({
    contract: nightContract,
    run,
    lang: 'hr',
    camera: cam,
    particles: fx,
    music: null,
    bloodMode: 'reduced',
  });
  assert.equal(shoot.getActiveWeapon().id, 'sniper');
  shoot._tryFire(false);
  assert.equal(shoot.ammoByWeapon.sniper, 5);
  shoot.render(mockR);

  const ragPool = new RagdollPool(12);
  for (let cycle = 0; cycle < 20; cycle++) {
    ragPool.reset();
    fx.reset();
    const b = ragPool.spawn({ x: 0, y: 0, z: 0, impulse: { x: 3, y: 2, z: -2 } });
    ragPool.step(1 / 60, []);
    fx.spawnExplosionFireball(0, 0.4, 0, 5.5);
    fx.step(1 / 60);
    assert.equal(Number.isFinite(b.pos[0]), true);
  }
});

import { drawRagdoll3D } from '../js/heist/webgl/sceneHelpers.js';

test('H19: GPU-skinned Shootout Waves 1-4 (shield officer, sniper, apc_boss, ragdolls, all weapons, LOD 0-2) render without throwing', () => {
  let lodCycle = 0;
  const skinnedDraws = [];
  const staticDraws = [];
  const shadowDraws = [];
  const ensuredMats = new Set();

  const mockSkinnedRenderer = {
    skinnedMeshes: {},
    registerSkinnedMesh(key, floatData) {
      if (!this.skinnedMeshes[key]) this.skinnedMeshes[key] = { count: floatData.length / 12 };
    },
    drawSkinnedMesh(key, boneMatrices, opts = {}) {
      assert.equal(Boolean(this.skinnedMeshes[key]), true, `Unregistered skinned mesh: ${key}`);
      assert.equal(boneMatrices instanceof Float32Array && boneMatrices.length === 256, true);
      for (let i = 0; i < boneMatrices.length; i++) {
        assert.equal(Number.isFinite(boneMatrices[i]), true, `Non-finite bone matrix entry on ${key}[${i}]`);
      }
      if (opts.y !== undefined) assert.equal(Number.isFinite(opts.y), true, `Non-finite y on skinned ${key}`);
      skinnedDraws.push({ key, opts });
    },
    getLodLevel() {
      return lodCycle;
    },
    isSphereVisible: () => true,
    ensureMaterial(key) { ensuredMats.add(key); },
    setAtmosphere() {},
    setLightingPreset() {},
    clearPointLights() {},
    addPointLight() {},
    canCastShadows: () => true,
    beginShadowPass: () => true,
    drawShadowMesh(key, opts) { shadowDraws.push({ key, opts }); },
    endShadowPass() {},
    drawMesh(key, opts = {}) {
      if (opts.x !== undefined) assert.equal(Number.isFinite(opts.x), true, `Non-finite x on ${key}`);
      if (opts.y !== undefined) assert.equal(Number.isFinite(opts.y), true, `Non-finite y on ${key}`);
      if (opts.z !== undefined) assert.equal(Number.isFinite(opts.z), true, `Non-finite z on ${key}`);
      staticDraws.push({ key, opts });
    },
    drawShadowBlob() {},
    drawDynamicFan() {},
    beginGlowPass() {},
    drawGlowSprite() {},
    endGlowPass() {},
  };

  // Direct drawCharacter3D coverage across all archetypes, crouching, shield, sniper laser, and LOD 0/1/2
  const charConfigs = [
    { role: 'swat', hasShield: true, crouching: false },
    { role: 'swat', hasShield: true, crouching: true },
    { role: 'swat', hasHood: true, sniperLaserDist: 14, aimPitch: -0.1 },
    { role: 'cop', moving: true, walkPhase: 1.4, muzzleFlash: 0.8 },
    { role: 'cop', crouching: true, flashHit: 0.9 },
    { role: 'civilian', cowering: true, crouching: true },
  ];

  for (const lod of [0, 1, 2]) {
    lodCycle = lod;
    for (const cfg of charConfigs) {
      drawCharacter3D(mockSkinnedRenderer, { x: 1.5, y: 0, z: -6, yaw: 0.4, ...cfg });
    }
  }
  assert.equal(skinnedDraws.some((d) => d.key === 'humanTorsoLod0'), true);
  assert.equal(skinnedDraws.some((d) => d.key === 'humanTorsoLod1'), true);
  assert.equal(staticDraws.some((d) => d.key === 'box' && d.opts?.color === '#1b2029' && d.opts?.tex === 'metal'), true);
  assert.equal(staticDraws.some((d) => d.key === 'box' && d.opts?.emissive === '#ff2e55'), true);

  // Full ShootoutStage simulation across Waves 1-4 (including Wave 2 shield + sniper, Wave 4 APC boss, ragdolls, all 5 weapons)
  const cam = new HeistCamera();
  cam.setReducedMotion(true);
  const fx = new ParticlePool(320);
  const eliteContract = HEIST_CONTRACTS.find((c) => c.id === 'heist_starfish_cage') || HEIST_CONTRACTS[0];
  const run = createHeistRunState({
    contract: eliteContract,
    difficulty: 'elite',
    approach: 'loud',
    crewIds: [],
    weaponId: 'carbine',
  });

  const shoot = new ShootoutStage({
    contract: eliteContract,
    run,
    lang: 'hr',
    camera: cam,
    particles: fx,
    music: null,
    bloodMode: 'full',
  });
  cam.cutsceneTimer = 0;

  const dummyInput = {
    getMoveVector: () => ({ x: 0, z: 0 }),
    consumeLookDelta: () => ({ dx: 0, dy: 0 }),
    aimActive: false,
    isFiring: () => false,
    consumeReload: () => false,
  };

  for (let w = 0; w < 4; w++) {
    if (w > 0) shoot._spawnWave(w);
    // Kill one enemy per wave to generate skinned ragdoll bodies too
    const target = shoot.enemies.find((e) => e.alive);
    if (target) {
      shoot._damageEnemy(target, 9999, { x: target.x, y: 1.1, z: target.z }, 0, 1.5, -9, false);
    }
    shoot.update(1 / 60, dummyInput);
    for (const lod of [0, 1]) {
      lodCycle = lod;
      shoot.renderShadowCasters(mockSkinnedRenderer);
      shoot.render(mockSkinnedRenderer);
    }
  }

  // Exercise skinned ragdoll helper & all 5 weapon viewmodels
  const activeRagdoll = shoot.ragdolls.bodies.find((b) => b.active);
  assert.ok(activeRagdoll, 'Expected at least one active ragdoll across Waves 1-4');
  lodCycle = 0;
  drawRagdoll3D(mockSkinnedRenderer, activeRagdoll);

  for (let wi = 0; wi < HEIST_WEAPONS.length; wi++) {
    shoot.weaponIndex = wi;
    shoot.fireCooldown = 0;
    shoot.reloadTimer = 0;
    shoot._tryFire(false);
    shoot.render(mockSkinnedRenderer);
  }
  assert.equal(shadowDraws.length > 0, true);
  assert.equal(skinnedDraws.some((d) => d.key === 'humanLegsLod0'), true);
});




