// Pure integer-cent heist payout calculation, anti-exploit caps, and itemized breakdown (zero DOM/WebGL)

import {
  APPROACHES,
  DIFFICULTIES,
  HEIST_SPECIALIST_MAP,
  getDiminishingReturnsMult,
} from './contracts.js';

export const BAIL_BASE_CENTS = 350_000; // $3,500 base bail on defeat

/**
 * Calculates entry/gear cost in integer cents for starting a heist contract.
 */
export function calculateHeistEntryCostCents(contract, difficultyId = 'standard') {
  const diff = DIFFICULTIES[difficultyId] || DIFFICULTIES.standard;
  return Math.max(100_000, Math.round(contract.entryCostCents * diff.entryCostMult));
}

/**
 * Computes net-worth-aware maximum payout ceiling in integer cents.
 * Prevents low-net-worth accounts from bypassing progression while scaling fairly for late game.
 */
export function getNetWorthPayoutCapCents(contract, netWorthCents) {
  const safeNw = Math.max(0, Math.round(Number(netWorthCents || 0)));
  const scaled = Math.round(contract.baseTakeCents * 1.15 + safeNw * 0.65);
  return Math.max(contract.baseTakeCents, Math.min(contract.maxTakeCents, scaled));
}

/**
 * Computes itemized integer-cent heist settlement breakdown.
 */
export function calculateHeistPayout({
  contract,
  run,
  netWorthCents = 0,
  repeatCount = 0,
  prestigeCount = 0,
  gearCostCents = 0,
  won = true,
}) {
  const diff = DIFFICULTIES[run.difficulty] || DIFFICULTIES.standard;
  const approach = APPROACHES[run.approach] || APPROACHES.tactical;

  const metrics = run.stageMetrics || {};
  const inf = metrics.infiltration || {};
  const vault = metrics.vault || {};
  const shoot = metrics.shootout || {};
  const esc = metrics.escape || {};

  // Crew cut total %
  let crewCutPct = 0;
  const crewBreakdown = [];
  for (const cid of run.crewIds || []) {
    const spec = HEIST_SPECIALIST_MAP[cid];
    if (spec) {
      crewCutPct += spec.cutPct;
      crewBreakdown.push({ id: spec.id, codename: spec.codename, cutPct: spec.cutPct, amountCents: 0 });
    }
  }
  crewCutPct = Math.min(40, crewCutPct);

  if (!won) {
    // On defeat, calculate capped bail fine (no payout take)
    const rawBail = Math.round(BAIL_BASE_CENTS * diff.entryCostMult * (contract.tier === 'apex' ? 2.5 : 1));
    return {
      won: false,
      grossTakeCents: 0,
      stageBonusCents: 0,
      sideLootCents: 0,
      crewCutsCents: 0,
      crewBreakdown,
      gearCostCents: Math.max(0, Math.round(gearCostCents)),
      fineCents: rawBail,
      netPayoutCents: -Math.max(0, Math.round(gearCostCents)) - rawBail,
      bankCreditCents: 0,
      diminishingMult: getDiminishingReturnsMult(repeatCount),
      heatGain: Math.max(6, Math.round(contract.baseHeat * 0.65)),
      score: Math.max(0, Math.round(shoot.styleScore || 0)),
      ghostRun: false,
      tierRank: 'F',
    };
  }

  // Performance multiplier bounded cleanly [0.80 .. 1.48]
  const ghostBonus = inf.ghost && !inf.alarmTriggered ? 0.18 : 0;
  const comboBonus = Math.min(0.16, Math.max(0, shoot.maxCombo || 0) * 0.015);
  const accuracyBonus = Math.min(0.1, Math.max(0, shoot.headshots || 0) * 0.012);
  const damagePenalty = Math.min(0.2, Math.max(0, (shoot.damageTaken || 0) / 800));
  const perfMult = Math.max(0.8, Math.min(1.48, 1.0 + ghostBonus + comboBonus + accuracyBonus - damagePenalty));

  const diminishingMult = getDiminishingReturnsMult(repeatCount);
  const prestigeMult = 1 + Math.min(0.3, Math.max(0, prestigeCount) * 0.05);

  const rawTake = Math.round(
    contract.baseTakeCents *
      diff.payoutMult *
      approach.payoutMult *
      perfMult *
      diminishingMult *
      prestigeMult
  );

  const vaultSideLoot = Math.min(12_000_000, Math.max(0, Math.round((vault.bonusLootCount || 0) * (contract.baseTakeCents * 0.06))));
  const escapeLoot = Math.min(5_000_000, Math.max(0, Math.round(esc.cashPickedCents || 0)));
  const infBonus = Math.min(3_000_000, Math.max(0, Math.round(inf.bonusCents || 0)));
  const sideLootCents = vaultSideLoot + escapeLoot + infBonus;

  const capCents = getNetWorthPayoutCapCents(contract, netWorthCents);
  const cappedGrossCents = Math.min(capCents, Math.max(contract.baseTakeCents * 0.5, rawTake + sideLootCents));
  const grossTakeCents = Math.round(cappedGrossCents);

  let crewCutsCents = 0;
  for (const cb of crewBreakdown) {
    cb.amountCents = Math.round((grossTakeCents * cb.cutPct) / 100);
    crewCutsCents += cb.amountCents;
  }

  const bankCreditCents = Math.max(0, grossTakeCents - crewCutsCents);
  const netPayoutCents = bankCreditCents - Math.max(0, Math.round(gearCostCents));

  let heatMult = 1.0;
  for (const cid of run.crewIds || []) {
    const spec = HEIST_SPECIALIST_MAP[cid];
    if (spec?.perks?.heatMult) heatMult *= spec.perks.heatMult;
  }
  const heatGain = Math.max(
    4,
    Math.round((contract.baseHeat + approach.heatDelta - (inf.ghost ? 6 : 0)) * heatMult)
  );

  const totalScore = Math.max(
    100,
    Math.round(
      (shoot.styleScore || 0) +
        (inf.ghost ? 1500 : 300) +
        (vault.bonusLootCount || 0) * 450 +
        (esc.nearMisses || 0) * 200
    )
  );

  let tierRank = 'B';
  if (inf.ghost && (shoot.maxCombo || 0) >= 6 && (shoot.damageTaken || 0) < 60) tierRank = 'S+';
  else if ((shoot.maxCombo || 0) >= 5 && (shoot.damageTaken || 0) < 100) tierRank = 'S';
  else if ((shoot.damageTaken || 0) < 160) tierRank = 'A';

  return {
    won: true,
    grossTakeCents,
    stageBonusCents: Math.max(0, grossTakeCents - contract.baseTakeCents - sideLootCents),
    sideLootCents,
    crewCutsCents,
    crewBreakdown,
    gearCostCents: Math.max(0, Math.round(gearCostCents)),
    fineCents: 0,
    netPayoutCents,
    bankCreditCents,
    diminishingMult,
    heatGain,
    score: totalScore,
    ghostRun: Boolean(inf.ghost && !inf.alarmTriggered),
    tierRank,
  };
}
