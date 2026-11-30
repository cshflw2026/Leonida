// App 8: Burner Messenger (Encrypted Chats, Contact Rep, Interactive Choices & Direct Pings)

import { t } from '../../data/i18n.js';
import {
  BURNER_CONTACT_MAP,
  BURNER_CONTACTS,
  BURNER_SCENARIO_MAP,
  CONTACT_PERK_TIERS,
} from '../../data/burner.js';
import { formatMoney } from '../../engine/money.js';
import {
  BURNER_PING_COOLDOWN_TICKS,
  getActiveStoryChapter,
  markAllBurnerRead,
  pingBurnerContact,
  resolveBurnerChoice,
  resolveStoryChoice,
  syncBleeterFeed,
  syncBurnerMessages,
} from '../../engine/economy.js';
import { icon } from '../../icons.js';
import { renderEmptyState } from '../overlays.js';
import { playBurnerPing, playCoinChime, playTap } from '../../audio.js';
import { hapticHeavy, hapticLight, hapticSuccess } from '../../haptics.js';

export class BurnerApp {
  constructor(ctx) {
    this.ctx = ctx;
    this.selectedContact = 'all'; // 'all' | contactId
    this.viewMode = 'inbox'; // 'inbox' | 'story' | 'bleeter'
    this.freshPingUid = null;
  }

  mount(bodyEl, params = {}) {
    this.bodyEl = bodyEl;
    if (params.contactId && BURNER_CONTACT_MAP[params.contactId]) {
      this.selectedContact = params.contactId;
    }
    const state = this.ctx.getState();
    syncBurnerMessages(state, Date.now());
    markAllBurnerRead(state);
    this.ctx.persist();
    this.refresh();
  }

  refresh() {
    if (!this.bodyEl) return;
    const state = this.ctx.getState();
    const lang = state.settings.lang;
    const tick = state.market?.tickIndex || 0;

    this.ctx.shell.setAppHeader(
      t(lang, 'burner.title'),
      `<span class="chip num" style="font-size:var(--text-xs)">${formatMoney(state.cashCents, lang, { compact: true })}</span>`
    );

    const contactsHtml = BURNER_CONTACTS.map((c) => {
      const rep = state.burner?.rep?.[c.id] || 0;
      const lastPing = state.burner?.lastPingTick?.[c.id] ?? -999;
      const cd = Math.max(0, lastPing + BURNER_PING_COOLDOWN_TICKS - tick);
      const isSelected = this.selectedContact === c.id;

      return `
        <div class="glass-card burner-contact-card ${isSelected ? 'is-selected' : ''}" data-filter-contact="${c.id}">
          <div style="display:flex;align-items:center;gap:var(--sp-2)">
            <div class="burner-avatar" style="background:${c.color}24;border-color:${c.color};color:${c.color}">${c.initials}</div>
            <div style="min-width:0;flex:1">
              <div style="font-size:var(--text-xs);font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${c.name}</div>
              <div class="text-muted num" style="font-size:10px">${t(lang, 'burner.rep', { n: rep })}</div>
            </div>
          </div>
          <button type="button" class="btn btn-primary tactile" style="min-height:30px;font-size:11px;padding:4px 8px;width:100%" data-ping-contact="${c.id}" ${cd > 0 ? 'disabled' : ''}>
            ${cd > 0 ? t(lang, 'burner.pingCooldown', { n: cd }) : t(lang, 'burner.ping')}
          </button>
        </div>
      `;
    }).join('');

    const allMsgs = state.burner?.messages || [];
    const msgs =
      this.selectedContact === 'all'
        ? allMsgs
        : allMsgs.filter((m) => m.contactId === this.selectedContact);

    const filterRowHtml = `
      <div class="bazaar-tabs">
        <button type="button" class="chip chip-btn tactile ${this.selectedContact === 'all' ? 'btn-primary' : 'text-muted'}" data-select-contact="all">${t(lang, 'common.all')} (${allMsgs.length})</button>
        ${BURNER_CONTACTS.map((c) => {
          const cnt = allMsgs.filter((m) => m.contactId === c.id && !m.resolved).length;
          return `<button type="button" class="chip chip-btn tactile ${this.selectedContact === c.id ? 'btn-primary' : 'text-muted'}" data-select-contact="${c.id}">${c.name.split(' ')[0]}${cnt ? ` · ${cnt}` : ''}</button>`;
        }).join('')}
      </div>
    `;

    const threadsHtml =
      msgs.length === 0
        ? renderEmptyState('empty', t(lang, 'burner.inbox'), t(lang, 'burner.empty'))
        : msgs.map((m, idx) => this._renderThread(state, m, lang, idx)).join('');

    const viewTabsHtml = `
      <div class="seg-bar" role="tablist">
        <button type="button" class="seg-btn ${this.viewMode === 'inbox' ? 'is-active' : ''}" data-burner-view="inbox">${t(lang, 'burner.viewInbox')}</button>
        <button type="button" class="seg-btn ${this.viewMode === 'story' ? 'is-active' : ''}" data-burner-view="story">${t(lang, 'burner.viewStory')}</button>
        <button type="button" class="seg-btn ${this.viewMode === 'bleeter' ? 'is-active' : ''}" data-burner-view="bleeter">${t(lang, 'burner.viewBleeter')}</button>
      </div>
    `;

    let modeBodyHtml = '';
    if (this.viewMode === 'story') {
      const storyInfo = getActiveStoryChapter(state);
      const ch = storyInfo.chapter;
      const storyCardHtml = storyInfo.completed
        ? `
          <div class="glass-card-raised story-card">
            <div class="chip text-pos" style="align-self:flex-start;font-size:10px">${t(lang, 'burner.storyDoneBadge')}</div>
            <h3 style="margin:0;font-size:var(--text-base)">${t(lang, 'burner.storyCompleteTitle')}</h3>
            <p class="text-muted" style="margin:0;font-size:var(--text-xs)">${t(lang, 'burner.storyCompleteSub')}</p>
          </div>
        `
        : `
          <div class="glass-card-raised story-card">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:var(--sp-2)">
              <span class="chip text-accent-2 num" style="font-size:10px">${t(lang, 'burner.storyProgress', { cur: storyInfo.progress + 1, total: storyInfo.total })}</span>
              <span class="text-muted" style="font-size:11px">${BURNER_CONTACT_MAP[ch.contactId]?.name || ''}</span>
            </div>
            <h3 style="margin:0;font-size:var(--text-base)">${ch.title[lang] || ch.title.en}</h3>
            <p style="margin:0;font-size:var(--text-xs);line-height:1.45">${ch.summary[lang] || ch.summary.en}</p>
            ${
              storyInfo.lockedByRank
                ? `<div class="chip text-warn" style="font-size:11px;align-self:flex-start">${icon('lock', 12)}<span>${t(lang, 'burner.storyRankLock', { rank: storyInfo.requiredRankName })}</span></div>`
                : `<div style="display:flex;flex-direction:column;gap:var(--sp-2);margin-top:var(--sp-1)">
                    ${ch.choices
                      .map(
                        (c) => `
                        <button type="button" class="btn btn-primary tactile" style="justify-content:space-between;text-align:left;min-height:42px;padding:var(--sp-2) var(--sp-3)" data-story-choice="${c.id}">
                          <span style="font-size:var(--text-xs);font-weight:700">${c.label[lang] || c.label.en}</span>
                          ${icon('chevronRight', 15)}
                        </button>
                      `
                      )
                      .join('')}
                  </div>`
            }
          </div>
        `;

      const perksContact = this.selectedContact !== 'all' && CONTACT_PERK_TIERS[this.selectedContact]
        ? this.selectedContact
        : BURNER_CONTACTS[0].id;
      const contactMeta = BURNER_CONTACT_MAP[perksContact];
      const curRep = state.burner?.rep?.[perksContact] || 0;
      const tiers = CONTACT_PERK_TIERS[perksContact] || [];

      const perksCardHtml = `
        <div class="glass-card" style="padding:var(--sp-3);display:flex;flex-direction:column;gap:var(--sp-2)">
          <div style="display:flex;justify-content:space-between;align-items:center">
            <span style="font-weight:700;font-size:var(--text-sm)">${t(lang, 'burner.perksTitle', { name: contactMeta.name })}</span>
            <span class="chip num text-accent-2" style="font-size:10px">${t(lang, 'burner.rep', { n: curRep })}</span>
          </div>
          <div style="display:flex;flex-direction:column;gap:6px">
            ${tiers
              .map((tier) => {
                const unlocked = curRep >= tier.rep;
                return `
                  <div class="perk-tier-row ${unlocked ? 'is-unlocked' : ''}">
                    <span class="chip num ${unlocked ? 'text-pos' : 'text-muted'}" style="font-size:10px;padding:1px 6px">REP ${tier.rep}</span>
                    <span style="font-size:var(--text-xs);flex:1">${tier[lang] || tier.en}</span>
                    <span class="${unlocked ? 'text-pos' : 'text-muted'}">${icon(unlocked ? 'check' : 'lock', 13)}</span>
                  </div>
                `;
              })
              .join('')}
          </div>
        </div>
      `;

      modeBodyHtml = `${storyCardHtml}${perksCardHtml}`;
    } else if (this.viewMode === 'bleeter') {
      const posts = syncBleeterFeed(state, Date.now());
      modeBodyHtml = `
        <div style="display:flex;flex-direction:column;gap:var(--sp-2)">
          ${posts
            .map(
              (p, idx) => `
              <div class="glass-card bleeter-post anim-stagger" style="--stagger-i:${Math.min(idx, 8)}">
                <div style="display:flex;justify-content:space-between;align-items:center;gap:var(--sp-2)">
                  <div style="display:flex;align-items:center;gap:var(--sp-2)">
                    <span style="font-weight:700;font-size:var(--text-xs);color:${p.color}">${p.name}</span>
                    <span class="text-muted" style="font-size:11px">${p.handle}</span>
                  </div>
                  <span class="chip text-muted" style="font-size:9px">BLEETER</span>
                </div>
                <div style="font-size:var(--text-xs);line-height:1.45">${p[lang] || p.en || p.hr}</div>
              </div>
            `
            )
            .join('')}
        </div>
      `;
    } else {
      modeBodyHtml = `
        ${filterRowHtml}
        <div style="display:flex;flex-direction:column;gap:var(--sp-3)">
          ${threadsHtml}
        </div>
      `;
    }

    this.bodyEl.innerHTML = `
      <div class="glass-card" style="padding:var(--sp-3);font-size:var(--text-xs);color:var(--text-secondary)">
        ${t(lang, 'burner.sub')}
      </div>

      ${viewTabsHtml}

      <div class="burner-contacts-strip">${contactsHtml}</div>

      ${modeBodyHtml}
    `;

    this.bodyEl.querySelectorAll('[data-burner-view]').forEach((btn) => {
      btn.addEventListener('click', () => {
        playTap();
        hapticLight();
        this.viewMode = btn.dataset.burnerView;
        this.refresh();
      });
    });

    this.bodyEl.querySelectorAll('[data-story-choice]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const res = resolveStoryChoice(state, btn.dataset.storyChoice, Date.now());
        if (!res.ok) return;
        playCoinChime();
        hapticSuccess();
        this.ctx.fx.burstAtElement(btn, ['#ff4d8d', '#fbbf24', '#00e5c3'], 28);
        this.ctx.persist();
        this.ctx.handleProgression(res);
        this.ctx.shell.updateLiveIsland(state);
        this.refresh();
      });
    });

    this.bodyEl.querySelectorAll('[data-select-contact]').forEach((btn) => {
      btn.addEventListener('click', () => {
        playTap();
        hapticLight();
        this.selectedContact = btn.dataset.selectContact;
        this.refresh();
      });
    });

    this.bodyEl.querySelectorAll('[data-filter-contact]').forEach((card) => {
      card.addEventListener('click', () => {
        playTap();
        hapticLight();
        const cid = card.dataset.filterContact;
        this.selectedContact = this.selectedContact === cid ? 'all' : cid;
        this.refresh();
      });
    });

    this.bodyEl.querySelectorAll('[data-ping-contact]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const res = pingBurnerContact(state, btn.dataset.pingContact, Date.now());
        if (!res.ok) return;
        playBurnerPing();
        hapticLight();
        this.freshPingUid = res.message?.uid || null;
        this.selectedContact = btn.dataset.pingContact;
        this.ctx.persist();
        this.refresh();
      });
    });

    this.bodyEl.querySelectorAll('[data-burner-ticker]').forEach((btn) => {
      btn.addEventListener('click', () => {
        playTap();
        this.ctx.shell.openApp('stocks', null, { ticker: btn.dataset.burnerTicker });
      });
    });

    this.bodyEl.querySelectorAll('[data-choice-uid]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const uid = btn.dataset.choiceUid;
        const cid = btn.dataset.choiceId;
        const res = resolveBurnerChoice(state, uid, cid, Date.now());
        if (!res.ok) return;
        if (res.won) {
          playCoinChime();
          hapticSuccess();
          if (res.payoutCents > 0) {
            this.ctx.fx.burstAtElement(btn, ['#2ee59d', '#00e5c3', '#fbbf24'], 26);
          }
        } else {
          hapticHeavy();
        }
        this.ctx.persist();
        this.ctx.handleProgression(res);
        this.refresh();
      });
    });
  }

  _renderThread(state, msg, lang, idx) {
    const contact = BURNER_CONTACT_MAP[msg.contactId] || BURNER_CONTACTS[0];
    const scenario = BURNER_SCENARIO_MAP[msg.scenarioId];
    if (!scenario) return '';

    const promptText = (scenario.prompt[lang] || scenario.prompt.en).replace(
      '{ticker}',
      msg.tickerRef || 'BAWSAQ'
    );

    let footerHtml = '';
    if (!msg.resolved) {
      footerHtml = `
        <div style="display:flex;flex-direction:column;gap:var(--sp-2);margin-top:var(--sp-1)">
          ${msg.choices
            .map((ch) => {
              const scChoice = scenario.choices.find((x) => x.id === ch.id);
              const rawLbl = scChoice?.label?.[lang] || scChoice?.label?.en || ch.id;
              const disabled = ch.stakeCents > state.cashCents;
              return `
                <button type="button" class="btn ${ch.stakeCents > 0 ? 'btn-primary' : 'btn-ghost'} tactile" style="justify-content:space-between;text-align:left;padding:var(--sp-2) var(--sp-3);min-height:42px" data-choice-uid="${msg.uid}" data-choice-id="${ch.id}" ${disabled ? 'disabled' : ''}>
                  <span style="font-size:var(--text-xs);font-weight:700">${rawLbl}</span>
                  <span class="num text-accent-2" style="font-size:11px;flex-shrink:0">${t(lang, 'burner.chanceTag', { pct: ch.winPct })}</span>
                </button>
              `;
            })
            .join('')}
        </div>
      `;
    } else if (msg.outcome) {
      const scChoice = scenario.choices.find((x) => x.id === msg.outcome.choiceId);
      const chosenLbl = scChoice?.label?.[lang] || scChoice?.label?.en || msg.outcome.choiceId;
      const replyRaw = msg.outcome.won
        ? scChoice?.replyOk?.[lang] || scChoice?.replyOk?.en || ''
        : scChoice?.replyFail?.[lang] || scChoice?.replyFail?.en || '';
      const net = msg.outcome.netCents || 0;

      footerHtml = `
        <div class="burner-reply-out">${chosenLbl}</div>
        <div class="burner-bubble-in" style="border-color:${msg.outcome.won ? 'rgba(46,229,157,0.4)' : 'rgba(255,92,119,0.4)'}">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px">
            <span class="${msg.outcome.won ? 'text-pos' : 'text-neg'}" style="font-size:10px;font-weight:700">${t(lang, msg.outcome.won ? 'burner.winBadge' : 'burner.loseBadge')}</span>
            <span class="num ${net >= 0 ? 'text-pos' : 'text-neg'}" style="font-size:11px;font-weight:700">${formatMoney(net, lang, { signed: true, compact: true })}</span>
          </div>
          <div style="font-size:var(--text-xs)">${replyRaw}</div>
        </div>
      `;
    }

    return `
      <div class="glass-card burner-thread anim-stagger" style="--stagger-i:${Math.min(idx, 8)}">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:var(--sp-2)">
          <div style="display:flex;align-items:center;gap:var(--sp-2)">
            <div class="burner-avatar" style="background:${contact.color}24;border-color:${contact.color};color:${contact.color}">${contact.initials}</div>
            <div>
              <div style="font-weight:700;font-size:var(--text-sm)">${contact.name}</div>
              <div class="text-muted" style="font-size:10px">${contact.role[lang] || contact.role.en}</div>
            </div>
          </div>
          <div style="display:flex;align-items:center;gap:var(--sp-1);flex-wrap:wrap;justify-content:flex-end">
            ${this.freshPingUid === msg.uid ? `<span class="chip text-pos burner-ping-live" style="font-size:9px;padding:2px 6px">${t(lang, 'burner.signalLocked')}</span>` : ''}
            ${msg.tickerRef ? `<button type="button" class="chip chip-btn tactile text-accent-2 num" style="font-size:10px;min-height:28px" data-burner-ticker="${msg.tickerRef}">${t(lang, 'burner.checkTicker', { ticker: msg.tickerRef })}</button>` : ''}
            <span class="chip ${msg.resolved ? 'text-muted' : 'text-warn'}" style="font-size:10px">${t(lang, msg.resolved ? 'burner.completed' : 'burner.openDeal')}</span>
          </div>
        </div>

        <div class="burner-bubble-in" style="font-size:var(--text-xs);line-height:1.45">${promptText}</div>

        ${footerHtml}
      </div>
    `;
  }
}
