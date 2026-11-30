// Pure multi-stage heist state machine (zero DOM or WebGL dependencies)

export const HEIST_STAGES = Object.freeze({
  PLANNING: 'PLANNING',
  INFILTRATION: 'INFILTRATION',
  VAULT: 'VAULT',
  SHOOTOUT: 'SHOOTOUT',
  ESCAPE: 'ESCAPE',
  PAYOUT: 'PAYOUT',
  COMPLETED: 'COMPLETED',
  FAILED: 'FAILED',
  ABORTED: 'ABORTED',
});

const ALLOWED_TRANSITIONS = Object.freeze({
  [HEIST_STAGES.PLANNING]: [HEIST_STAGES.INFILTRATION, HEIST_STAGES.ABORTED],
  [HEIST_STAGES.INFILTRATION]: [HEIST_STAGES.VAULT, HEIST_STAGES.SHOOTOUT, HEIST_STAGES.FAILED, HEIST_STAGES.ABORTED],
  [HEIST_STAGES.VAULT]: [HEIST_STAGES.SHOOTOUT, HEIST_STAGES.FAILED, HEIST_STAGES.ABORTED],
  [HEIST_STAGES.SHOOTOUT]: [HEIST_STAGES.ESCAPE, HEIST_STAGES.FAILED, HEIST_STAGES.ABORTED],
  [HEIST_STAGES.ESCAPE]: [HEIST_STAGES.PAYOUT, HEIST_STAGES.FAILED, HEIST_STAGES.ABORTED],
  [HEIST_STAGES.PAYOUT]: [HEIST_STAGES.COMPLETED],
  [HEIST_STAGES.COMPLETED]: [],
  [HEIST_STAGES.FAILED]: [],
  [HEIST_STAGES.ABORTED]: [],
});

export function createHeistRunState({
  contract,
  difficulty = 'standard',
  approach = 'tactical',
  crewIds = [],
  weaponId = 'pistol',
  vehicleId = null,
}) {
  return {
    stage: HEIST_STAGES.PLANNING,
    history: [HEIST_STAGES.PLANNING],
    contractId: contract.id,
    baseContractId: contract.baseContractId || contract.id,
    isDaily: Boolean(contract.isDaily),
    difficulty,
    approach,
    crewIds: [...crewIds].slice(0, 2),
    weaponId,
    vehicleId,
    stageMetrics: {
      infiltration: {
        ghost: true,
        alarmTriggered: false,
        terminalsHacked: 0,
        guardsNeutralized: 0,
        timeSec: 0,
        bonusCents: 0,
      },
      vault: {
        cracked: false,
        bonusLootCount: 0,
        alarmHits: 0,
        timeSec: 0,
        bonusCents: 0,
      },
      shootout: {
        cleared: false,
        kills: 0,
        headshots: 0,
        maxCombo: 0,
        styleScore: 0,
        damageTaken: 0,
        ragdollsSpawned: 0,
      },
      escape: {
        escaped: false,
        nearMisses: 0,
        cashPickedCents: 0,
        shieldsLeft: 0,
      },
    },
    failureReason: null,
    settled: false,
  };
}

export function canTransitionStage(fromStage, toStage) {
  const allowed = ALLOWED_TRANSITIONS[fromStage];
  return Array.isArray(allowed) && allowed.includes(toStage);
}

export function transitionHeistStage(run, nextStage, payload = {}) {
  if (!run || !canTransitionStage(run.stage, nextStage)) {
    return {
      ok: false,
      error: 'illegal_transition',
      from: run?.stage || null,
      to: nextStage,
    };
  }

  // Enforce sequential stage completion invariants
  if (nextStage === HEIST_STAGES.SHOOTOUT && run.stage === HEIST_STAGES.INFILTRATION) {
    // Only allowed from infiltration if loud approach or infiltration alarm forced early breach after terminal
    if (run.approach !== 'loud' && !payload.forcedBreach) {
      return { ok: false, error: 'vault_stage_required' };
    }
  }
  if (nextStage === HEIST_STAGES.ESCAPE && !payload.shootoutCleared) {
    return { ok: false, error: 'shootout_not_cleared' };
  }
  if (nextStage === HEIST_STAGES.PAYOUT && !payload.escaped) {
    return { ok: false, error: 'escape_not_cleared' };
  }

  if (payload.metrics) {
    const key = run.stage.toLowerCase();
    if (run.stageMetrics[key]) {
      Object.assign(run.stageMetrics[key], payload.metrics);
    }
  }

  if (nextStage === HEIST_STAGES.FAILED) {
    run.failureReason = payload.reason || 'mission_failed';
  }

  run.stage = nextStage;
  run.history.push(nextStage);
  return { ok: true, stage: nextStage };
}

export function isTerminalStage(stage) {
  return (
    stage === HEIST_STAGES.COMPLETED ||
    stage === HEIST_STAGES.FAILED ||
    stage === HEIST_STAGES.ABORTED
  );
}
