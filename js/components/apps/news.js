// App 3: News (Chronological headlines feed with tappable affected ticker chips)

import { t } from '../../data/i18n.js';
import { formatMoney, formatPctChange } from '../../engine/money.js';
import { getDayChangeRatio } from '../../engine/market.js';
import { formatNewsBody, formatNewsTitle } from '../shell.js';
import { renderEmptyState } from '../overlays.js';
import { playTap } from '../../audio.js';
import { hapticLight } from '../../haptics.js';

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
    const filters = [
      { id: 'all', label: t(lang, 'news.filterAll') },
      { id: 'live', label: t(lang, 'news.filterLive') },
      { id: 'market', label: t(lang, 'news.filterMarket') },
      { id: 'company', label: t(lang, 'news.filterCompany') },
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
  }
}
