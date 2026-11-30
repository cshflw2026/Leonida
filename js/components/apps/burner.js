// App 8: Burner Messenger (Encrypted Chats, Contact Rep, Interactive Choices & Direct Pings)

import { t } from '../../data/i18n.js';
import { BURNER_CONTACT_MAP, BURNER_CONTACTS, BURNER_SCENARIO_MAP } from '../../data/burner.js';
import { formatMoney } from '../../engine/money.js';
import {
  BURNER_PING_COOLDOWN_TICKS,
  markAllBurnerRead,
  pingBurnerContact,
  resolveBurnerChoice,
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

    this.bodyEl.innerHTML = `
      <div class="glass-card" style="padding:var(--sp-3);font-size:var(--text-xs);color:var(--text-secondary)">
        ${t(lang, 'burner.sub')}
      </div>

      <div class="burner-contacts-strip">${contactsHtml}</div>

      ${filterRowHtml}

      <div style="display:flex;flex-direction:column;gap:var(--sp-3)">
        ${threadsHtml}
      </div>
    `;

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
