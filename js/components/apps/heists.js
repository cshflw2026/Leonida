// Heists App: Operation Neon Vault (Planning, Crew Roster, Daily Seeded Contract, Loadout & Launch)

import { t } from '../../data/i18n.js';
import { CATALOG_MAP } from '../../data/catalog.js';
import { formatMoney } from '../../engine/money.js';
import { getNetWorthCents, hireHeistSpecialist } from '../../engine/economy.js';
import {
  APPROACHES,
  DIFFICULTIES,
  HEIST_CONTRACTS,
  HEIST_SPECIALISTS,
  HEIST_SPECIALIST_MAP,
  HEIST_WEAPONS,
  generateDailyContract,
  getContractCooldownRemainingMs,
  getContractRepeatCountToday,
  getDiminishingReturnsMult,
} from '../../heist/contracts.js';
import { calculateHeistEntryCostCents, getNetWorthPayoutCapCents } from '../../heist/payout.js';
import { icon } from '../../icons.js';
import { playCashRegister, playCrashAlert, playTap } from '../../audio.js';
import { hapticLight, hapticSuccess } from '../../haptics.js';

export class HeistsApp {
  constructor(ctx) {
    this.ctx = ctx;
    this.bodyEl = null;
    this.selectedContractId = null;
    this.selectedDifficulty = 'standard';
    this.selectedApproach = 'tactical';
    this.selectedCrewIds = [];
    this.selectedWeaponId = 'pistol';
    this.selectedVehicleId = '';
    this.feedbackMsg = null;
    this.launching = false;
  }

  mount(bodyEl) {
    this.bodyEl = bodyEl;
    this.feedbackMsg = null;
    this.refresh();
  }

  refresh() {
    if (!this.bodyEl) return;
    const state = this.ctx.getState();
    const lang = state.settings.lang;
    const nowMs = Date.now();
    this.ctx.shell.setAppHeader(t(lang, 'apps.heists'));

    const h3 = state.heist3d || {};
    const hiredCrew = h3.hiredCrew || {};
    const nw = getNetWorthCents(state);
    const heat = state.heat || 0;
    const heatLocked = heat >= 90;

    // Filter selectedCrewIds to only actually hired specialists
    this.selectedCrewIds = this.selectedCrewIds.filter((cid) => Boolean(hiredCrew[cid])).slice(0, 2);

    const dailyContract = generateDailyContract(state.saveSeed || 1, nowMs);
    const allContracts = [dailyContract, ...HEIST_CONTRACTS];
    if (!this.selectedContractId || !allContracts.some((c) => c.id === this.selectedContractId)) {
      this.selectedContractId = dailyContract.id;
    }
    const selectedContract = allContracts.find((c) => c.id === this.selectedContractId) || dailyContract;

    // Owned vehicles sorted fastest first
    const ownedVehicles = Object.keys(state.ownedItems || {})
      .map((id) => CATALOG_MAP[id])
      .filter((it) => it?.category === 'vehicles')
      .sort((a, b) => (b.specs?.speed || 0) - (a.specs?.speed || 0));

    if (this.selectedVehicleId && !state.ownedItems?.[this.selectedVehicleId]) {
      this.selectedVehicleId = ownedVehicles[0]?.id || '';
    } else if (!this.selectedVehicleId && ownedVehicles.length > 0) {
      this.selectedVehicleId = ownedVehicles[0].id;
    }

    const diffObj = DIFFICULTIES[this.selectedDifficulty] || DIFFICULTIES.standard;
    const appObj = APPROACHES[this.selectedApproach] || APPROACHES.tactical;
    const baseId = selectedContract.baseContractId || selectedContract.id;
    const repeatCount = getContractRepeatCountToday(h3, baseId, nowMs);
    const dimMult = getDiminishingReturnsMult(repeatCount);
    const entryCostCents = calculateHeistEntryCostCents(selectedContract, this.selectedDifficulty);
    const capCents = getNetWorthPayoutCapCents(selectedContract, nw);
    const estGrossCents = Math.min(
      capCents,
      Math.round(selectedContract.baseTakeCents * diffObj.payoutMult * appObj.payoutMult * dimMult)
    );

    let crewCutPct = 0;
    for (const cid of this.selectedCrewIds) {
      crewCutPct += HEIST_SPECIALIST_MAP[cid]?.cutPct || 0;
    }
    crewCutPct = Math.min(40, crewCutPct);

    const selectedCooldownMs = getContractCooldownRemainingMs(h3, selectedContract.id, nowMs);
    const selectedNwLocked = nw < (selectedContract.minNetWorthCents || 0);
    const canAffordEntry = state.cashCents >= entryCostCents;
    const canLaunch = !this.launching && !heatLocked && !selectedNwLocked && selectedCooldownMs <= 0 && canAffordEntry;

    this.bodyEl.innerHTML = `
      <div class="glass-card-raised summary-hero anim-stagger" style="--stagger-i:0;border-color:rgba(255,77,141,0.34)">
        <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:var(--sp-2)">
          <div>
            <div style="font-size:11px;font-weight:700;letter-spacing:0.08em;color:var(--accent-2)">3D NEON VAULT</div>
            <h2 style="margin:2px 0 0;font-size:var(--text-lg)">${t(lang, 'heists.title')}</h2>
          </div>
          <span class="chip num text-accent-2" style="font-size:11px">${icon('trophy', 13)} ${h3.heists3dCompleted || 0}</span>
        </div>
        <p class="text-muted" style="margin:0;font-size:var(--text-xs)">${t(lang, 'heists.subtitle')}</p>
        <div class="num text-muted" style="font-size:11px;font-weight:600">
          ${t(lang, 'heists.careerBest', { score: h3.bestScore || 0, wins: h3.heists3dCompleted || 0 })}
        </div>
      </div>

      ${
        heatLocked
          ? `<div class="glass-card" style="padding:var(--sp-3);border-color:var(--negative);color:var(--negative);font-size:var(--text-xs);font-weight:700">${t(lang, 'heists.heatLocked')}</div>`
          : ''
      }

      ${
        this.feedbackMsg
          ? `<div class="glass-card" style="padding:var(--sp-3);border-color:var(--warning);font-size:var(--text-xs);font-weight:600">${this.feedbackMsg}</div>`
          : ''
      }

      <div class="glass-card heist-stage-card anim-stagger" style="--stagger-i:1">
        <div class="section-header">
          <h3 class="section-title">${t(lang, 'heists.sectionContracts')}</h3>
          <span class="chip text-warn" style="font-size:10px">${t(lang, 'heists.dailyBadge')}</span>
        </div>
        <div class="heist-target-list">
          ${allContracts
            .map((c) => {
              const isSelected = c.id === selectedContract.id;
              const cBaseId = c.baseContractId || c.id;
              const cdMs = getContractCooldownRemainingMs(h3, c.id, nowMs);
              const nwLock = nw < (c.minNetWorthCents || 0);
              const repToday = getContractRepeatCountToday(h3, cBaseId, nowMs);
              const repMultPct = Math.round(getDiminishingReturnsMult(repToday) * 100);
              const cdMin = Math.floor(cdMs / 60000);
              const cdSec = Math.ceil((cdMs % 60000) / 1000);
              return `
                <button type="button" class="heist-choice-btn heist-contract-card tactile ${isSelected ? 'is-selected' : ''} ${c.isDaily ? 'is-daily' : ''}" data-contract-id="${c.id}">
                  <div style="display:flex;justify-content:space-between;align-items:center;gap:var(--sp-2);width:100%">
                    <span style="font-weight:700;font-size:var(--text-sm)">
                      ${c.isDaily ? `<span class="text-warn">[${t(lang, 'heists.dailyBadge')}] </span>` : ''}${t(lang, `heists.contracts.${cBaseId}.name`)}
                    </span>
                    <span class="num text-pos" style="font-size:var(--text-xs);font-weight:700">${formatMoney(c.baseTakeCents, lang, { compact: true })}–${formatMoney(c.maxTakeCents, lang, { compact: true })}</span>
                  </div>
                  <div class="text-muted" style="font-size:11px">${t(lang, `heists.contracts.${cBaseId}.desc`)}</div>
                  <div style="display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin-top:2px">
                    ${c.isDaily && c.modifier ? `<span class="chip text-accent-2" style="font-size:10px">${t(lang, `heists.modifiers.${c.modifier.id}`)}</span>` : ''}
                    ${c.hasApcBoss ? `<span class="chip text-neg" style="font-size:10px">${t(lang, 'heists.apcTag')}</span>` : ''}
                    ${nwLock ? `<span class="num text-neg" style="font-size:10px;font-weight:700">${icon('lock', 11)} ${t(lang, 'heists.nwLocked', { amount: formatMoney(c.minNetWorthCents, lang, { compact: true }) })}</span>` : ''}
                    ${cdMs > 0 ? `<span class="num text-warn" style="font-size:10px;font-weight:700">${t(lang, 'heists.cooldownLabel', { min: cdMin, sec: String(cdSec).padStart(2, '0') })}</span>` : ''}
                    ${repToday > 0 ? `<span class="num text-muted" style="font-size:10px">${t(lang, 'heists.repeatWarn', { pct: repMultPct })}</span>` : ''}
                  </div>
                </button>
              `;
            })
            .join('')}
        </div>
      </div>

      <div class="glass-card heist-stage-card anim-stagger" style="--stagger-i:2">
        <h3 class="section-title">${t(lang, 'heists.sectionDifficulty')}</h3>
        <div class="seg-bar">
          ${Object.keys(DIFFICULTIES)
            .map(
              (dId) =>
                `<button type="button" class="seg-btn ${this.selectedDifficulty === dId ? 'is-active' : ''}" data-diff-id="${dId}">${t(lang, `heists.difficulties.${dId}`)}</button>`
            )
            .join('')}
        </div>
        <h3 class="section-title" style="margin-top:var(--sp-1)">${t(lang, 'heists.sectionApproach')}</h3>
        <div class="heist-approach-row">
          ${Object.keys(APPROACHES)
            .map(
              (aId) =>
                `<button type="button" class="chip chip-btn tactile ${this.selectedApproach === aId ? 'btn-primary' : ''}" data-approach-id="${aId}">${t(lang, `heists.approaches.${aId}`)}</button>`
            )
            .join('')}
        </div>
      </div>

      <div class="glass-card heist-stage-card anim-stagger" style="--stagger-i:3">
        <div class="section-header">
          <h3 class="section-title">${t(lang, 'heists.sectionCrew')}</h3>
          <span class="num text-accent-2" style="font-size:11px;font-weight:700">${this.selectedCrewIds.length}/2</span>
        </div>
        <div class="text-muted" style="font-size:11px">${t(lang, 'heists.crewHint')}</div>
        <div class="heist-crew-grid">
          ${HEIST_SPECIALISTS.map((spec) => {
            const hired = Boolean(hiredCrew[spec.id]);
            const selected = this.selectedCrewIds.includes(spec.id);
            const canHire = state.cashCents >= spec.hireCostCents;
            return `
              <div class="heist-crew-card ${selected ? 'is-selected' : ''} ${hired ? 'is-hired' : ''}" data-crew-card="${spec.id}">
                <div style="display:flex;justify-content:space-between;align-items:center;gap:4px">
                  <span style="font-weight:700;font-size:var(--text-xs);color:${spec.color}">${spec.codename}</span>
                  <span class="num text-muted" style="font-size:10px">${t(lang, 'heists.cutTag', { pct: spec.cutPct })}</span>
                </div>
                <div style="font-size:11px;font-weight:600">${t(lang, `heists.crewRoles.${spec.role}`)}</div>
                <div class="text-muted" style="font-size:10px;line-height:1.3">${t(lang, `heists.crewPerks.${spec.id}`)}</div>
                ${
                  hired
                    ? `<button type="button" class="btn ${selected ? 'btn-primary' : 'btn-ghost'} tactile" style="min-height:32px;font-size:11px;margin-top:auto" data-toggle-crew="${spec.id}">
                        ${selected ? t(lang, 'heists.selectedBadge') : t(lang, 'heists.hiredBadge')}
                      </button>`
                    : `<button type="button" class="btn btn-positive tactile" style="min-height:32px;font-size:11px;margin-top:auto" data-hire-crew="${spec.id}" ${canHire ? '' : 'disabled'}>
                        ${t(lang, 'heists.hireBtn', { amount: formatMoney(spec.hireCostCents, lang, { compact: true }) })}
                      </button>`
                }
              </div>
            `;
          }).join('')}
        </div>
      </div>

      <div class="glass-card heist-stage-card anim-stagger" style="--stagger-i:4">
        <h3 class="section-title">${t(lang, 'heists.sectionLoadout')}</h3>
        <div style="display:flex;flex-direction:column;gap:6px">
          <label class="widget-label" for="heist-weapon-select">${t(lang, 'heists.weaponLabel')}</label>
          <select class="heist-select" id="heist-weapon-select">
            ${HEIST_WEAPONS.map(
              (w) => `<option value="${w.id}" ${this.selectedWeaponId === w.id ? 'selected' : ''}>${t(lang, `heists.weapons.${w.id}`)}</option>`
            ).join('')}
          </select>
        </div>
        <div style="display:flex;flex-direction:column;gap:6px">
          <label class="widget-label" for="heist-vehicle-select">${t(lang, 'heists.vehicleLabel')}</label>
          <select class="heist-select" id="heist-vehicle-select">
            ${
              ownedVehicles.length === 0
                ? `<option value="" selected>${t(lang, 'heists.rentalRide')}</option>`
                : ownedVehicles
                    .map(
                      (v) =>
                        `<option value="${v.id}" ${this.selectedVehicleId === v.id ? 'selected' : ''}>${t(lang, `items.${v.id}.name`)} (${v.specs?.speed || 50} SPD)</option>`
                    )
                    .join('') + `<option value="" ${this.selectedVehicleId === '' ? 'selected' : ''}>${t(lang, 'heists.rentalRide')}</option>`
            }
          </select>
        </div>
      </div>

      <div class="glass-card-raised heist-stage-card anim-stagger" style="--stagger-i:5;border-color:rgba(0,229,195,0.34)">
        <h3 class="section-title">${t(lang, 'heists.sectionSummary')}</h3>
        <div class="metric-grid-2">
          <div class="metric-box">
            <span class="widget-label">${t(lang, 'heists.estTake')}</span>
            <span class="num text-pos" style="font-weight:700">${formatMoney(estGrossCents, lang, { compact: true })}</span>
          </div>
          <div class="metric-box">
            <span class="widget-label">${t(lang, 'heists.entryFee')}</span>
            <span class="num ${canAffordEntry ? 'text-warn' : 'text-neg'}" style="font-weight:700">-${formatMoney(entryCostCents, lang, { compact: true })}</span>
          </div>
        </div>
        <div class="num text-muted" style="font-size:11px;display:flex;justify-content:space-between">
          <span>${t(lang, 'heists.crewShare')}</span>
          <span>-${crewCutPct}%</span>
        </div>
        <button type="button" class="btn btn-primary tactile" id="launch-3d-heist-btn" style="min-height:48px;font-weight:700" ${canLaunch ? '' : 'disabled'}>
          ${t(lang, 'heists.launchBtn', { amount: formatMoney(entryCostCents, lang, { compact: true }) })}
        </button>
      </div>
    `;

    this._bindEvents(state, allContracts);
  }

  _bindEvents(state, allContracts) {
    const lang = state.settings.lang;

    this.bodyEl.querySelectorAll('[data-contract-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        playTap();
        hapticLight();
        this.selectedContractId = btn.dataset.contractId;
        this.feedbackMsg = null;
        this.refresh();
      });
    });

    this.bodyEl.querySelectorAll('[data-diff-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        playTap();
        this.selectedDifficulty = btn.dataset.diffId;
        this.feedbackMsg = null;
        this.refresh();
      });
    });

    this.bodyEl.querySelectorAll('[data-approach-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        playTap();
        this.selectedApproach = btn.dataset.approachId;
        this.feedbackMsg = null;
        this.refresh();
      });
    });

    this.bodyEl.querySelectorAll('[data-hire-crew]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const specId = btn.dataset.hireCrew;
        const res = hireHeistSpecialist(state, specId, Date.now());
        if (!res.ok) {
          playCrashAlert();
          hapticLight();
          this.feedbackMsg = t(lang, 'common.insufficientFunds');
          this.refresh();
          return;
        }
        playCashRegister();
        hapticSuccess();
        if (this.selectedCrewIds.length < 2 && !this.selectedCrewIds.includes(specId)) {
          this.selectedCrewIds.push(specId);
        }
        this.feedbackMsg = null;
        this.ctx.persist();
        this.ctx.shell.updateLiveIsland(state);
        this.ctx.handleProgression(res);
        this.refresh();
      });
    });

    this.bodyEl.querySelectorAll('[data-toggle-crew]').forEach((btn) => {
      btn.addEventListener('click', () => {
        playTap();
        hapticLight();
        const specId = btn.dataset.toggleCrew;
        if (this.selectedCrewIds.includes(specId)) {
          this.selectedCrewIds = this.selectedCrewIds.filter((id) => id !== specId);
        } else if (this.selectedCrewIds.length < 2) {
          this.selectedCrewIds.push(specId);
        } else {
          this.selectedCrewIds = [this.selectedCrewIds[1], specId];
        }
        this.refresh();
      });
    });

    this.bodyEl.querySelector('#heist-weapon-select')?.addEventListener('change', (e) => {
      this.selectedWeaponId = e.target.value;
    });

    this.bodyEl.querySelector('#heist-vehicle-select')?.addEventListener('change', (e) => {
      this.selectedVehicleId = e.target.value;
    });

    this.bodyEl.querySelector('#launch-3d-heist-btn')?.addEventListener('click', async () => {
      if (this.launching) return;
      const contract = allContracts.find((c) => c.id === this.selectedContractId) || allContracts[0];
      if (!contract) return;
      playTap();
      hapticSuccess();
      this.launching = true;
      this.feedbackMsg = null;
      this.refresh();

      const res = await this.ctx.launch3dHeist({
        contract,
        difficulty: this.selectedDifficulty,
        approach: this.selectedApproach,
        crewIds: [...this.selectedCrewIds],
        weaponId: this.selectedWeaponId,
        vehicleId: this.selectedVehicleId || null,
      });

      this.launching = false;
      if (!res?.ok) {
        playCrashAlert();
        if (res?.error === 'heat_too_high') this.feedbackMsg = t(lang, 'heists.heatLocked');
        else if (res?.error === 'net_worth_too_low') {
          this.feedbackMsg = t(lang, 'heists.nwLocked', { amount: formatMoney(res.requiredCents || 0, lang, { compact: true }) });
        } else if (res?.error === 'cooldown') {
          const min = Math.floor((res.remainingMs || 0) / 60000);
          const sec = Math.ceil(((res.remainingMs || 0) % 60000) / 1000);
          this.feedbackMsg = t(lang, 'heists.cooldownLabel', { min, sec: String(sec).padStart(2, '0') });
        } else {
          this.feedbackMsg = t(lang, 'common.insufficientFunds');
        }
      }
      this.refresh();
    });
  }
}
