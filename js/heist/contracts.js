// Pure deterministic heist contracts, crew roster, weapons, and daily contract generator (zero DOM/WebGL)

import { hashSeed, createPrng } from '../engine/prng.js';

export const DAY_MS = 86_400_000;
export const CONTRACT_COOLDOWN_MS = 300_000; // 5 minutes per contract

export const DIFFICULTIES = {
  standard: {
    id: 'standard',
    enemyMult: 1.0,
    payoutMult: 1.0,
    entryCostMult: 1.0,
    armorMult: 1.0,
  },
  veteran: {
    id: 'veteran',
    enemyMult: 1.25,
    payoutMult: 1.38,
    entryCostMult: 1.2,
    armorMult: 0.9,
  },
  elite: {
    id: 'elite',
    enemyMult: 1.55,
    payoutMult: 1.82,
    entryCostMult: 1.45,
    armorMult: 0.8,
  },
};

export const APPROACHES = {
  stealth: {
    id: 'stealth',
    guardAlertMult: 0.82,
    vaultTimeBonusSec: 8,
    shootoutWavesDelta: -1,
    heatDelta: -8,
    payoutMult: 1.12,
  },
  tactical: {
    id: 'tactical',
    guardAlertMult: 1.0,
    vaultTimeBonusSec: 4,
    shootoutWavesDelta: 0,
    heatDelta: 0,
    payoutMult: 1.0,
  },
  loud: {
    id: 'loud',
    guardAlertMult: 1.25,
    vaultTimeBonusSec: 0,
    shootoutWavesDelta: 1,
    heatDelta: 12,
    payoutMult: 1.18,
  },
};

export const HEIST_SPECIALISTS = [
  {
    id: 'ghost',
    codename: 'Ghost',
    fullName: 'Elena "Ghost" Vega',
    role: 'infiltrator',
    hireCostCents: 1_200_000, // $12,000
    cutPct: 8,
    perks: { visionConeMult: 0.75, extraDecoys: 1 },
    color: '#00e5c3',
  },
  {
    id: 'driller',
    codename: 'Spark',
    fullName: 'Marco "Spark" Kovac',
    role: 'tech',
    hireCostCents: 1_800_000, // $18,000
    cutPct: 10,
    perks: { vaultZoneMult: 1.28, laserSpeedMult: 0.8 },
    color: '#7c5cff',
  },
  {
    id: 'enforcer',
    codename: 'Tank',
    fullName: 'Dante "Tank" Mercer',
    role: 'heavy',
    hireCostCents: 2_200_000, // $22,000
    cutPct: 12,
    perks: { bonusArmor: 35, extraGrenades: 1, damageMult: 1.15 },
    color: '#ff4d8d',
  },
  {
    id: 'driver',
    codename: 'Nitro',
    fullName: 'Sienna "Nitro" Cruz',
    role: 'wheelwoman',
    hireCostCents: 1_500_000, // $15,000
    cutPct: 9,
    perks: { escapeSpeedMult: 1.18, extraEscapeShield: 1, heatMult: 0.75 },
    color: '#ff8a4c',
  },
];

export const HEIST_SPECIALIST_MAP = Object.fromEntries(HEIST_SPECIALISTS.map((c) => [c.id, c]));

export const HEIST_WEAPONS = [
  {
    id: 'pistol',
    fireIntervalSec: 0.22,
    damage: 36,
    spreadRad: 0.018,
    recoil: 0.20,
    pellets: 1,
    magSize: 15,
    reloadSec: 1.0,
    range: 30,
    impulse: 3.8,
    tracerColor: '#fde68a',
    suppressed: true,
  },
  {
    id: 'smg',
    fireIntervalSec: 0.085,
    damage: 20,
    spreadRad: 0.048,
    recoil: 0.14,
    pellets: 1,
    magSize: 32,
    reloadSec: 1.3,
    range: 26,
    impulse: 3.1,
    tracerColor: '#fcd34d',
    suppressed: false,
  },
  {
    id: 'shotgun',
    fireIntervalSec: 0.60,
    damage: 19,
    spreadRad: 0.115,
    recoil: 0.46,
    pellets: 6,
    magSize: 8,
    reloadSec: 1.5,
    range: 18,
    impulse: 5.6,
    tracerColor: '#fbbf24',
    suppressed: false,
  },
  {
    id: 'carbine',
    fireIntervalSec: 0.12,
    damage: 32,
    spreadRad: 0.024,
    recoil: 0.22,
    pellets: 1,
    magSize: 28,
    reloadSec: 1.35,
    range: 36,
    impulse: 4.4,
    tracerColor: '#fef08a',
    suppressed: false,
  },
  {
    id: 'sniper',
    fireIntervalSec: 0.92,
    damage: 88,
    spreadRad: 0.004,
    recoil: 0.42,
    pellets: 1,
    magSize: 6,
    reloadSec: 1.7,
    range: 52,
    impulse: 6.2,
    tracerColor: '#fef08a',
    suppressed: false,
  },
];

export const HEIST_WEAPON_MAP = Object.fromEntries(HEIST_WEAPONS.map((w) => [w.id, w]));

export const HEIST_CONTRACTS = [
  {
    id: 'heist_rialto_vault',
    tier: 'mid',
    minNetWorthCents: 0,
    entryCostCents: 800_000, // $8,000
    baseTakeCents: 12_500_000, // $125,000
    maxTakeCents: 26_000_000, // $260,000
    baseHeat: 22,
    shootoutWaves: 3,
    hasApcBoss: false,
    biome: 'starfish',
    escapeDurationSec: 18,
    bazaarUnlockId: 'gear-neon-rig',
    palette: { primary: '#ff4d8d', secondary: '#00e5c3', fog: '#1a0e35' },
  },
  {
    id: 'heist_harbor_armory',
    tier: 'mid',
    minNetWorthCents: 5_000_000, // $50,000
    entryCostCents: 1_500_000, // $15,000
    baseTakeCents: 21_000_000, // $210,000
    maxTakeCents: 42_000_000, // $420,000
    baseHeat: 28,
    shootoutWaves: 3,
    hasApcBoss: false,
    biome: 'vice_beach',
    escapeDurationSec: 20,
    bazaarUnlockId: 'veh-enforcer-suv',
    palette: { primary: '#ff8a4c', secondary: '#00e5c3', fog: '#1b142c' },
  },
  {
    id: 'heist_starfish_cage',
    tier: 'high',
    minNetWorthCents: 20_000_000, // $200,000
    entryCostCents: 2_800_000, // $28,000
    baseTakeCents: 32_000_000, // $320,000
    maxTakeCents: 58_000_000, // $580,000
    baseHeat: 34,
    shootoutWaves: 4,
    hasApcBoss: true,
    biome: 'starfish',
    escapeDurationSec: 22,
    bazaarUnlockId: 'outfit-neon-phantom',
    palette: { primary: '#7c5cff', secondary: '#ff4d8d', fog: '#150d2e' },
  },
  {
    id: 'heist_fed_reserve',
    tier: 'apex',
    minNetWorthCents: 100_000_000, // $1,000,000
    entryCostCents: 9_000_000, // $90,000
    baseTakeCents: 95_000_000, // $950,000
    maxTakeCents: 240_000_000, // $2,400,000
    baseHeat: 44,
    shootoutWaves: 4,
    hasApcBoss: true,
    biome: 'gellhorn',
    escapeDurationSec: 25,
    bazaarUnlockId: 'legacy-neon-vault-gold',
    palette: { primary: '#fbbf24', secondary: '#ff4d8d', fog: '#240f1d' },
  },
];

export const HEIST_CONTRACT_MAP = Object.fromEntries(HEIST_CONTRACTS.map((c) => [c.id, c]));

export const DAILY_MODIFIERS = [
  { id: 'double_bullion', payoutMult: 1.25, enemyMult: 1.15, guardSpeedMult: 1.05, laserSpeedMult: 1.0 },
  { id: 'blackout_grid', payoutMult: 1.15, enemyMult: 1.0, guardSpeedMult: 0.88, laserSpeedMult: 0.9 },
  { id: 'swat_surge', payoutMult: 1.32, enemyMult: 1.28, guardSpeedMult: 1.1, laserSpeedMult: 1.08 },
  { id: 'ghost_protocol', payoutMult: 1.22, enemyMult: 0.95, guardSpeedMult: 1.15, laserSpeedMult: 1.12 },
  { id: 'armored_convoy', payoutMult: 1.28, enemyMult: 1.2, guardSpeedMult: 1.0, laserSpeedMult: 1.0 },
  { id: 'laser_overdrive', payoutMult: 1.24, enemyMult: 1.08, guardSpeedMult: 1.05, laserSpeedMult: 1.28 },
];

export function getCalendarDayNumber(nowMs = Date.now()) {
  const safeMs = Number.isFinite(nowMs) && nowMs >= 0 ? nowMs : 0;
  return Math.floor(safeMs / DAY_MS);
}

/**
 * Generates a deterministic daily heist contract from saveSeed + calendar day number.
 */
export function generateDailyContract(saveSeed, nowMs = Date.now()) {
  const dayNumber = getCalendarDayNumber(nowMs);
  const seed = hashSeed('leonida_daily_heist_v1', saveSeed >>> 0, dayNumber);
  const rng = createPrng(seed);

  const baseIdx = Math.floor(rng() * HEIST_CONTRACTS.length);
  const modIdx = Math.floor(rng() * DAILY_MODIFIERS.length);
  const diffPool = ['standard', 'veteran', 'elite'];
  const recDiff = diffPool[Math.floor(rng() * diffPool.length)];
  const base = HEIST_CONTRACTS[baseIdx];
  const mod = DAILY_MODIFIERS[modIdx];

  return {
    ...base,
    id: `daily_${dayNumber}_${base.id}`,
    baseContractId: base.id,
    isDaily: true,
    dayNumber,
    dailySeed: seed,
    modifier: mod,
    recommendedDifficulty: recDiff,
    baseTakeCents: Math.round(base.baseTakeCents * mod.payoutMult),
    maxTakeCents: Math.round(base.maxTakeCents * mod.payoutMult),
    entryCostCents: Math.round(base.entryCostCents * 0.85), // Discounted entry for daily run
    minNetWorthCents: 0, // Daily contract always playable
  };
}

export function getContractCooldownRemainingMs(heistState, contractId, nowMs) {
  const lastAt = heistState?.contractCooldowns?.[contractId];
  if (!Number.isFinite(lastAt)) return 0;
  // Clamp negative clock deltas cleanly to 0 so rewinding clock cannot bypass cooldowns
  const elapsedMs = Math.max(0, nowMs - lastAt);
  return Math.max(0, CONTRACT_COOLDOWN_MS - elapsedMs);
}

export function getContractRepeatCountToday(heistState, contractId, nowMs) {
  const day = getCalendarDayNumber(nowMs);
  const entry = heistState?.repeatCounts?.[contractId];
  if (!entry || entry.day !== day) return 0;
  return Math.max(0, Math.floor(entry.count || 0));
}

export function getDiminishingReturnsMult(repeatCount) {
  const n = Math.max(0, Math.floor(repeatCount || 0));
  if (n === 0) return 1.0;
  if (n === 1) return 0.8;
  if (n === 2) return 0.65;
  return 0.5;
}
