// App 3: News (Chronological headlines feed with tappable affected ticker chips)

import { t } from '../../data/i18n.js';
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
    this.bodyEl.innerHTML = news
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

        const chips = (entry.affectedTickers || ['BAWSAQ'])
          .map((tk) =>
            tk === 'BAWSAQ'
              ? `<span class="chip">${tk}</span>`
              : `<button type="button" class="chip chip-btn tactile text-accent-2" data-open-ticker="${tk}">${tk} →</button>`
          )
          .join('');

        return `
          <article class="glass-card news-card anim-stagger" style="--stagger-i:${Math.min(idx, 10)}">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:var(--sp-2)">
              <span class="${isPending ? 'text-warn' : isActive ? 'text-accent' : 'text-muted'}" style="font-size:var(--text-xs);font-weight:700">${statusText}</span>
              <span class="text-muted" style="font-size:var(--text-xs)">${formatRelTime(entry.publishedMs || Date.now(), lang)}</span>
            </div>
            <h3 style="margin:0;font-size:var(--text-base);line-height:1.35">${title}</h3>
            <p class="text-muted" style="margin:0;font-size:var(--text-xs);line-height:1.45">${body}</p>
            <div class="news-chips">${chips}</div>
          </article>
        `;
      })
      .join('');

    this.bodyEl.querySelectorAll('[data-open-ticker]').forEach((btn) => {
      btn.addEventListener('click', () => {
        playTap();
        hapticLight();
        this.ctx.shell.openApp('stocks', null, { ticker: btn.dataset.openTicker });
      });
    });
  }
}
