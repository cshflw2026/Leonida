// App 3: News (Chronological headlines feed, timeline progress bars, & Fact-Check Intel)

import { t } from '../../data/i18n.js';
import { formatMoney, formatPctChange } from '../../engine/money.js';
import { getDayChangeRatio } from '../../engine/market.js';
import {
  getNewsWireLevel,
  syncBleeterFeed,
  verifyWeazelRumor,
  WEAZEL_FACTCHECK_COST_CENTS,
} from '../../engine/economy.js';
import { formatNewsBody, formatNewsTitle } from '../shell.js';
import { renderEmptyState } from '../overlays.js';
import { playCashRegister, playTap } from '../../audio.js';
import { hapticLight, hapticSuccess } from '../../haptics.js';

function formatRelTime(ts, lang) {
  const diffMin = Math.max(0, Math.floor((Date.now() - ts) / 60000));
  if (diffMin < 1) return t(lang, 'common.justNow');
  if (diffMin < 60) return t(lang, 'common.minsAgo', { n: diffMin });
  const diffH = Math.floor(diffMin / 60);
  if (diffH < 24) return t(lang, 'common.hoursAgo', { n: diffH });
  return t(lang, 'common.daysAgo', { n: Math.floor(diffH / 24) });
}

export class NewsApp {
  constructor(ctx) {
    this.ctx = ctx;
    this.filter = 'all'; // 'all' | 'live' | 'market' | 'company'
  }

  mount(bodyEl) {
    this.bodyEl = bodyEl;
    this.refresh();
  }

  refresh() {
    if (!this.bodyEl) return;
    const state = this.ctx.getState();
    const lang = state.settings.lang;
    this.ctx.shell.setAppHeader(t(lang, 'news.title'));

    const news = state.market.news || [];
    if (news.length === 0) {
      this.bodyEl.innerHTML = renderEmptyState(
        'empty',
        t(lang, 'news.empty'),
        t(lang, 'news.emptySub')
      );
      return;
    }

    const curTick = state.market.tickIndex;
    const wireLvl = getNewsWireLevel(state);
    const verifyCost = wireLvl >= 2 ? 0 : WEAZEL_FACTCHECK_COST_CENTS;
    const filters = [
      { id: 'all', label: t(lang, 'news.filterAll') },
      { id: 'live', label: t(lang, 'news.filterLive') },
      { id: 'market', label: t(lang, 'news.filterMarket') },
      { id: 'company', label: t(lang, 'news.filterCompany') },
      { id: 'bleeter', label: t(lang, 'news.filterBleeter') },
    ];

    const filtered = news.filter((entry) => {
      const tickers = entry.affectedTickers || ['BAWSAQ'];
      if (this.filter === 'live') return curTick < entry.impactEndTick;
      if (this.filter === 'market') return tickers.includes('BAWSAQ');
      if (this.filter === 'company') return tickers.some((tk) => tk !== 'BAWSAQ');
      return true;
    });

    const filterBarHtml = `
      <div class="seg-bar" role="tablist">
        ${filters
          .map(
            (f) => `<button type="button" class="seg-btn ${this.filter === f.id ? 'is-active' : ''}" data-news-filter="${f.id}">${f.label}</button>`
          )
          .join('')}
      </div>
    `;

    if (this.filter === 'bleeter') {
      const posts = syncBleeterFeed(state, Date.now());
      this.bodyEl.innerHTML = `
        ${filterBarHtml}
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
                  <span class="text-muted" style="font-size:10px">${formatRelTime(p.ts || Date.now(), lang)}</span>
                </div>
                <div style="font-size:var(--text-xs);line-height:1.45">${p[lang] || p.en || p.hr}</div>
              </div>
            `
            )
            .join('')}
        </div>
      `;
      this.bodyEl.querySelectorAll('[data-news-filter]').forEach((btn) => {
        btn.addEventListener('click', () => {
          playTap();
          hapticLight();
          this.filter = btn.dataset.newsFilter;
          this.refresh();
        });
      });
      return;
    }

    const feedHtml =
      filtered.length === 0
        ? renderEmptyState('empty', t(lang, 'news.empty'), '')
        : filtered
            .map((entry, idx) => {
              const title = formatNewsTitle(entry, lang);
              const body = formatNewsBody(entry, lang);
              const isPending = curTick < entry.impactStartTick;
              const isActive = curTick >= entry.impactStartTick && curTick < entry.impactEndTick;
              const statusText = isPending
                ? `${t(lang, 'news.upcoming')} (${t(lang, 'common.inTicks', { n: entry.impactStartTick - curTick })})`
                : isActive
                  ? t(lang, 'news.activeNow')
                  : formatRelTime(entry.publishedMs || Date.now(), lang);
              const statusCls = isPending ? 'text-warn' : isActive ? 'text-accent' : 'text-muted';

              // Timeline progress bar for pending/active stories
              let timelineHtml = '';
              if (isPending || isActive) {
                const startT = isPending ? entry.announcedAtTick ?? entry.impactStartTick - 6 : entry.impactStartTick;
                const endT = isPending ? entry.impactStartTick : entry.impactEndTick;
                const ratio = Math.max(0.05, Math.min(1, (curTick - startT) / Math.max(1, endT - startT)));
                const barBg = isPending
                  ? 'linear-gradient(90deg, var(--warning), var(--accent))'
                  : 'linear-gradient(90deg, var(--accent-2), var(--positive))';
                timelineHtml = `
                  <div class="progress-track">
                    <div class="progress-fill" style="transform:scaleX(${ratio.toFixed(2)});background:${barBg}"></div>
                  </div>
                `;
              }

              // Interactive Fact-Check / Rumor Verification on upcoming stories
              let intelHtml = '';
              if (isPending) {
                const isVerified = Boolean(state.verifiedRumors?.[entry.id]);
                const tradeTicker = (entry.affectedTickers || []).find((tk) => tk !== 'BAWSAQ');
                if (isVerified) {
                  const isUp = entry.actualDirection >= 0;
                  const swingPct = ((entry.magnitudeBps || 300) / 100).toFixed(1);
                  intelHtml = `
                    <div class="intel-box ${isUp ? 'is-bull' : 'is-bear'}">
                      <div style="display:flex;align-items:center;justify-content:space-between;gap:var(--sp-2)">
                        <span class="chip ${isUp ? 'text-pos' : 'text-neg'}" style="font-size:10px;padding:2px 8px">${t(lang, 'news.verifiedBadge')}</span>
                        ${tradeTicker ? `<button type="button" class="chip chip-btn tactile text-accent-2 num" style="min-height:28px;font-size:11px" data-open-ticker="${tradeTicker}">${t(lang, 'news.tradeNow', { ticker: tradeTicker })}</button>` : ''}
                      </div>
                      <div class="num ${isUp ? 'text-pos' : 'text-neg'}" style="font-size:var(--text-xs);font-weight:700">
                        ${t(lang, isUp ? 'news.intelDirUp' : 'news.intelDirDown', { pct: swingPct })}
                      </div>
                    </div>
                  `;
                } else {
                  const lbl =
                    verifyCost === 0
                      ? t(lang, 'news.verifyFree')
                      : t(lang, 'news.verifyBtn', { cost: formatMoney(verifyCost, lang, { compact: true }) });
                  intelHtml = `
                    <button type="button" class="btn btn-ghost tactile" style="min-height:38px;font-size:var(--text-xs);border-color:rgba(255,184,77,0.45);color:var(--warning)" data-verify-rumor="${entry.id}" ${state.cashCents < verifyCost ? 'disabled' : ''}>
                      ${lbl}
                    </button>
                  `;
                }
              }

              const chips = (entry.affectedTickers || ['BAWSAQ'])
                .map((tk) => {
                  if (tk === 'BAWSAQ') {
                    return `<span class="chip">${tk}</span>`;
                  }
                  const p = state.market.prices?.[tk];
                  const ratio = p ? getDayChangeRatio(state.market, tk) : 0;
                  const isUp = ratio >= 0;
                  const liveMeta = p
                    ? ` <span class="${isUp ? 'text-pos' : 'text-neg'}">${formatMoney(p, lang, { compact: true })} (${formatPctChange(ratio, lang)})</span>`
                    : '';
                  return `<button type="button" class="chip chip-btn tactile text-accent-2 num" data-open-ticker="${tk}"><strong>${tk}</strong>${liveMeta} →</button>`;
                })
                .join('');

              if (this.filter === 'all' && idx === 0) {
                return `
                  <article class="glass-card-raised news-hero-card anim-stagger" style="--stagger-i:0">
                    <div class="news-onair-bar">
                      <span class="news-onair-tag">${t(lang, 'news.onAir')}</span>
                      <span class="${statusCls}" style="font-size:var(--text-xs);font-weight:700">${statusText}</span>
                    </div>
                    <h3 style="margin:0;font-size:var(--text-lg);line-height:1.3">${title}</h3>
                    <p class="text-secondary" style="margin:0;font-size:var(--text-xs);line-height:1.5">${body}</p>
                    ${timelineHtml}
                    ${intelHtml}
                    <div style="display:flex;align-items:center;justify-content:space-between;gap:var(--sp-2);flex-wrap:wrap">
                      <div class="news-chips">${chips}</div>
                      <span class="text-muted" style="font-size:var(--text-xs)">${formatRelTime(entry.publishedMs || Date.now(), lang)}</span>
                    </div>
                  </article>
                `;
              }

              return `
                <article class="glass-card news-card anim-stagger" style="--stagger-i:${Math.min(idx, 10)}">
                  <div style="display:flex;justify-content:space-between;align-items:center;gap:var(--sp-2)">
                    <span class="${statusCls}" style="font-size:var(--text-xs);font-weight:700">${statusText}</span>
                    <span class="text-muted" style="font-size:var(--text-xs)">${formatRelTime(entry.publishedMs || Date.now(), lang)}</span>
                  </div>
                  <h3 style="margin:0;font-size:var(--text-base);line-height:1.35">${title}</h3>
                  <p class="text-muted" style="margin:0;font-size:var(--text-xs);line-height:1.45">${body}</p>
                  ${timelineHtml}
                  ${intelHtml}
                  <div class="news-chips">${chips}</div>
                </article>
              `;
            })
            .join('');

    this.bodyEl.innerHTML = `${filterBarHtml}${feedHtml}`;

    this.bodyEl.querySelectorAll('[data-news-filter]').forEach((btn) => {
      btn.addEventListener('click', () => {
        playTap();
        hapticLight();
        this.filter = btn.dataset.newsFilter;
        this.refresh();
      });
    });

    this.bodyEl.querySelectorAll('[data-open-ticker]').forEach((btn) => {
      btn.addEventListener('click', () => {
        playTap();
        hapticLight();
        this.ctx.shell.openApp('stocks', null, { ticker: btn.dataset.openTicker });
      });
    });

    this.bodyEl.querySelectorAll('[data-verify-rumor]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const res = verifyWeazelRumor(state, btn.dataset.verifyRumor, Date.now());
        if (!res.ok) return;
        playCashRegister();
        hapticSuccess();
        const color = res.actualDirection >= 0 ? ['#2ee59d', '#fbbf24'] : ['#ff5c77', '#fbbf24'];
        this.ctx.fx.burstAtElement(btn, color, 20);
        this.ctx.persist();
        this.ctx.handleProgression(res);
        this.ctx.shell.updateLiveIsland(state);
        this.refresh();
      });
    });
  }
}
