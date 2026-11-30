// App 6: Profile (Avatar card with equipped style, editable alias, 9 ranks, 22 achievements, Prestige at $100M)

import { t } from '../../data/i18n.js';
import { RANKS, ACHIEVEMENTS } from '../../data/ranks.js';
import { CATALOG_MAP } from '../../data/catalog.js';
import { formatMoney } from '../../engine/money.js';
import {
  claimAllAchievementBounties,
  getAchievementBountyCents,
  getAchievementBountyStatus,
  getNetWorthCents,
  getRankForNetWorth,
  PRESTIGE_THRESHOLD_CENTS,
  triggerPrestige,
} from '../../engine/economy.js';
import { icon, itemArtworkSvg } from '../../icons.js';
import { renderCharacterAvatar } from '../../avatar.js';
import { playCoinChime, playFanfare, playTap } from '../../audio.js';
import { hapticHeavy, hapticSuccess } from '../../haptics.js';
import { attachHoloTilt } from '../../motion.js';

export class ProfileApp {
  constructor(ctx) {
    this.ctx = ctx;
  }

  mount(bodyEl) {
    this.bodyEl = bodyEl;
    this.refresh();
  }

  refresh() {
    if (!this.bodyEl) return;
    const state = this.ctx.getState();
    const lang = state.settings.lang;
    this.ctx.shell.setAppHeader(t(lang, 'profile.title'));

    const nw = getNetWorthCents(state);
    const rankIdx = getRankForNetWorth(nw);
    const rank = RANKS[rankIdx];
    const nextRank = RANKS[rankIdx + 1] || null;
    const progress = nextRank
      ? Math.max(0, Math.min(1, (nw - rank.thresholdCents) / (nextRank.thresholdCents - rank.thresholdCents)))
      : 1;

    const eqIds = ['outfit', 'watch', 'jewelry'].map((slot) => state.equipped[slot]).filter(Boolean);
    const eqItems = eqIds.map((id) => CATALOG_MAP[id]).filter(Boolean);
    const eqHtml =
      eqItems.length === 0
        ? `<span class="text-muted" style="font-size:var(--text-xs)">${t(lang, 'profile.noneEquipped')}</span>`
        : eqItems
            .map((it) => `<span class="chip">${itemArtworkSvg(it, 20)}<span>${t(lang, `items.${it.id}.name`)}</span></span>`)
            .join('');

    const canPrestige = nw >= PRESTIGE_THRESHOLD_CENTS;
    const prestigeCount = state.prestigeCount || 0;
    const bountyStatus = getAchievementBountyStatus(state);
    const stats = state.stats || {};

    this.bodyEl.innerHTML = `
      <div class="glass-card-raised avatar-stage anim-stagger" style="--stagger-i:0">
        <div class="avatar-frame" style="border-color:${rank.badgeColor};overflow:hidden">
          ${renderCharacterAvatar(state, rank, 84)}
        </div>
        <div style="flex:1;min-width:0;display:flex;flex-direction:column;gap:var(--sp-1)">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:var(--sp-2)">
            <h2 style="margin:0;font-size:var(--text-xl);white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${state.alias}</h2>
            <button type="button" class="chip chip-btn tactile" id="edit-alias-btn">${t(lang, 'common.edit')}</button>
          </div>
          <div style="color:${rank.badgeColor};font-weight:700;font-size:var(--text-sm)">${t(lang, `ranks.${rank.id}`)}</div>
          <div class="progress-track"><div class="progress-fill" style="transform:scaleX(${progress.toFixed(3)})"></div></div>
          <div class="text-muted num" style="font-size:var(--text-xs)">
            ${nextRank ? `${t(lang, 'profile.nextRank')}: ${t(lang, `ranks.${nextRank.id}`)} (${formatMoney(nextRank.thresholdCents, lang, { compact: true })})` : t(lang, 'profile.maxRank')}
          </div>
        </div>
      </div>

      <div class="glass-card" style="padding:var(--sp-3);display:flex;flex-direction:column;gap:var(--sp-2)">
        <div class="section-title">${t(lang, 'profile.careerTitle')}</div>
        <div class="career-grid">
          <div class="career-stat">
            <span class="widget-label">${t(lang, 'profile.statTrades')}</span>
            <span class="num" style="font-weight:700;font-size:var(--text-base)">${stats.totalTrades || 0}</span>
          </div>
          <div class="career-stat">
            <span class="widget-label">${t(lang, 'profile.statRaces')}</span>
            <span class="num" style="font-weight:700;font-size:var(--text-base)">${stats.racesWon || 0}</span>
          </div>
          <div class="career-stat">
            <span class="widget-label">${t(lang, 'profile.statHeists')}</span>
            <span class="num" style="font-weight:700;font-size:var(--text-base)">${stats.heistsWon || 0}</span>
          </div>
          <div class="career-stat">
            <span class="widget-label">${t(lang, 'profile.statOps')}</span>
            <span class="num" style="font-weight:700;font-size:var(--text-base)">${stats.opsWon || 0}</span>
          </div>
          <div class="career-stat">
            <span class="widget-label">${t(lang, 'profile.statHeistScore')}</span>
            <span class="num" style="font-weight:700;font-size:var(--text-base)">${state.heist3d?.bestScore || 0}</span>
          </div>
          <div class="career-stat">
            <span class="widget-label">${t(lang, 'profile.statGhostRuns')}</span>
            <span class="num" style="font-weight:700;font-size:var(--text-base)">${state.heist3d?.ghostRuns || 0}</span>
          </div>
        </div>
      </div>

      <div class="glass-card" style="padding:var(--sp-3);display:flex;flex-direction:column;gap:var(--sp-2)">
        <div class="section-title">${t(lang, 'profile.equippedTitle')}</div>
        <div style="display:flex;flex-wrap:wrap;gap:var(--sp-2)">${eqHtml}</div>
      </div>

      <div class="glass-card" style="padding:var(--sp-4);display:flex;flex-direction:column;gap:var(--sp-2)">
        <div style="display:flex;justify-content:space-between;align-items:center">
          <div style="font-weight:700">${t(lang, 'profile.prestigeTitle')}</div>
          <span class="chip text-warn num">${t(lang, 'profile.prestigeCount', { n: prestigeCount })}</span>
        </div>
        <p class="text-muted" style="margin:0;font-size:var(--text-xs)">${t(lang, 'profile.prestigeDesc')}</p>
        <div class="text-accent-2 num" style="font-size:var(--text-xs);font-weight:600">
          ${t(lang, 'profile.prestigeBonus', { inc: prestigeCount * 10, fee: (prestigeCount * 0.05).toFixed(2) })}
        </div>
        <button type="button" class="btn ${canPrestige ? 'btn-primary' : 'btn-ghost'} tactile" id="prestige-btn" ${canPrestige ? '' : 'disabled'}>
          ${canPrestige ? t(lang, 'profile.prestigeBtn') : t(lang, 'profile.prestigeLocked')}
        </button>
      </div>

      <div class="section-header">
        <h2 class="section-title">${t(lang, 'profile.achievementsTitle')}</h2>
        <span class="num text-muted" style="font-size:var(--text-xs)">${Object.keys(state.achievements).length}/${ACHIEVEMENTS.length}</span>
      </div>

      ${
        bountyStatus.totalClaimableCents > 0
          ? `<button type="button" class="btn btn-positive tactile" id="claim-bounties-btn" style="width:100%">
              ${t(lang, 'profile.claimBounties', { amount: formatMoney(bountyStatus.totalClaimableCents, lang, { compact: true }) })}
            </button>`
          : ''
      }

      <div class="ach-grid">
        ${ACHIEVEMENTS.map((a, idx) => {
          const unlocked = Boolean(state.achievements[a.id]);
          const claimed = Boolean(state.claimedAchievements?.[a.id]);
          const bountyCents = getAchievementBountyCents(state, a.id);
          const bountyLabel = claimed
            ? `✓ ${t(lang, 'profile.bountyClaimed')}`
            : `+${formatMoney(bountyCents, lang, { compact: true })}`;
          return `
            <div class="glass-card ach-card ${unlocked ? '' : 'is-locked'} anim-stagger" style="--stagger-i:${Math.min(idx, 10)}">
              <div style="display:flex;align-items:center;justify-content:space-between;gap:var(--sp-1)">
                <span class="${unlocked ? 'text-warn' : 'text-muted'}">${icon(a.icon, 18)}</span>
                <span class="num ${unlocked && !claimed ? 'text-pos' : 'text-muted'}" style="font-size:11px;font-weight:700">${bountyLabel}</span>
              </div>
              <div style="font-weight:700;font-size:var(--text-xs)">${t(lang, `achievements.${a.id}.name`)}</div>
              <div class="text-muted" style="font-size:var(--text-xs)">${t(lang, `achievements.${a.id}.desc`)}</div>
            </div>
          `;
        }).join('')}
      </div>
    `;

    const stageEl = this.bodyEl.querySelector('.avatar-stage');
    if (stageEl) attachHoloTilt(stageEl, 6);

    document.getElementById('claim-bounties-btn')?.addEventListener('click', (e) => {
      const res = claimAllAchievementBounties(state, Date.now());
      if (!res.ok) return;
      playCoinChime();
      hapticSuccess();
      this.ctx.fx.burstAtElement(e.currentTarget, ['#2ee59d', '#fbbf24', '#00e5c3'], 28);
      this.ctx.persist();
      this.ctx.shell.updateLiveIsland(state);
      this.ctx.handleProgression(res);
      this.refresh();
    });

    document.getElementById('edit-alias-btn')?.addEventListener('click', () => {
      playTap();
      this.ctx.sheet.open(`
        <h3 style="margin:0;font-size:var(--text-lg)">${t(lang, 'profile.editAlias')}</h3>
        <input id="alias-input" type="text" maxlength="20" value="${state.alias}" style="width:100%;padding:var(--sp-3);border-radius:var(--radius-sm);background:var(--surface-raised);border:1px solid var(--border-strong);color:var(--text)" />
        <button type="button" class="btn btn-primary tactile" id="alias-save-btn">${t(lang, 'common.save')}</button>
      `, {
        onMount: (el) => {
          const input = el.querySelector('#alias-input');
          input?.focus();
          el.querySelector('#alias-save-btn')?.addEventListener('click', () => {
            const val = (input?.value || '').trim().slice(0, 20);
            if (val) {
              state.alias = val;
              this.ctx.persist();
            }
            this.ctx.sheet.close();
            this.refresh();
          });
        },
      });
    });

    document.getElementById('prestige-btn')?.addEventListener('click', () => {
      if (!canPrestige) return;
      playTap();
      this.ctx.sheet.open(`
        <h3 style="margin:0;font-size:var(--text-lg)">${t(lang, 'profile.prestigeTitle')}</h3>
        <p class="text-muted" style="margin:0;font-size:var(--text-sm)">${t(lang, 'profile.prestigeConfirm')}</p>
        <div class="metric-grid-2">
          <button type="button" class="btn btn-ghost tactile" id="prestige-cancel">${t(lang, 'common.cancel')}</button>
          <button type="button" class="btn btn-primary tactile" id="prestige-confirm">${t(lang, 'common.confirm')}</button>
        </div>
      `, {
        onMount: (el) => {
          el.querySelector('#prestige-cancel')?.addEventListener('click', () => this.ctx.sheet.close());
          el.querySelector('#prestige-confirm')?.addEventListener('click', () => {
            const res = triggerPrestige(state, Date.now());
            if (!res.ok) return;
            playFanfare();
            hapticHeavy();
            this.ctx.sheet.close();
            this.ctx.shell.applyThemeAndEffects(state.settings);
            this.ctx.persist();
            this.ctx.handleProgression(res);
            this.refresh();
          });
        },
      });
    });
  }
}
