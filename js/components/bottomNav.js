// Mobile OS Bottom Navigation Bar Component (Home · Stocks · News)
// Mimics a persistent smartphone OS dock / tab bar with unread news badge and tactile tab switching.

import { t } from '../data/i18n.js';
import { icon } from '../icons.js';
import { playTap } from '../audio.js';
import { hapticLight } from '../haptics.js';

export const BOTTOM_NAV_TABS = ['home', 'stocks', 'news'];

export class BottomNavBar {
  constructor(containerEl, { onSelectTab } = {}) {
    this.containerEl = containerEl;
    this.onSelectTab = onSelectTab;
    this.activeTab = 'home';
    this.lang = document.documentElement.dataset.lang || 'hr';
    this.unreadNews = 0;
    this.render();
  }

  render() {
    if (!this.containerEl) return;
    const navLabel = t(this.lang, 'nav.ariaLabel');

    this.containerEl.innerHTML = `
      <nav class="bottom-nav" role="tablist" aria-label="${navLabel}">
        ${BOTTOM_NAV_TABS.map((tabId) => {
          const isActive = this.activeTab === tabId;
          const label = t(this.lang, `nav.${tabId}`);
          const badgeHtml =
            tabId === 'news'
              ? `<span class="bottom-nav-badge num ${this.unreadNews > 0 ? 'is-visible' : ''}" id="nav-news-badge" aria-hidden="${this.unreadNews > 0 ? 'false' : 'true'}">${this.unreadNews > 9 ? '9+' : this.unreadNews || ''}</span>`
              : '';
          return `
            <button
              type="button"
              class="bottom-nav-item tactile ${isActive ? 'is-active' : ''}"
              data-nav-tab="${tabId}"
              role="tab"
              aria-selected="${isActive ? 'true' : 'false'}"
              aria-label="${label}"
            >
              <span class="bottom-nav-icon-wrap">
                ${icon(tabId, 20)}
                ${badgeHtml}
              </span>
              <span class="bottom-nav-label">${label}</span>
            </button>
          `;
        }).join('')}
      </nav>
    `;

    this.containerEl.querySelectorAll('[data-nav-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const tabId = btn.dataset.navTab;
        playTap();
        hapticLight();
        if (this.onSelectTab) {
          this.onSelectTab(tabId, this.activeTab);
        }
      });
    });
  }

  setActiveTab(tabId) {
    this.activeTab = tabId;
    if (tabId === 'news') {
      this.unreadNews = 0;
    }
    if (!this.containerEl) return;

    this.containerEl.querySelectorAll('[data-nav-tab]').forEach((btn) => {
      const isMatch = btn.dataset.navTab === tabId;
      btn.classList.toggle('is-active', isMatch);
      btn.setAttribute('aria-selected', isMatch ? 'true' : 'false');
    });
    this._syncBadgeDom();
  }

  setLang(lang) {
    if (!lang || lang === this.lang) return;
    this.lang = lang;
    this.render();
  }

  incrementUnreadNews(delta = 1) {
    if (this.activeTab === 'news') return;
    this.unreadNews = Math.min(99, this.unreadNews + Math.max(1, delta));
    this._syncBadgeDom();
  }

  clearUnreadNews() {
    if (this.unreadNews === 0) return;
    this.unreadNews = 0;
    this._syncBadgeDom();
  }

  _syncBadgeDom() {
    const badge = this.containerEl?.querySelector('#nav-news-badge');
    if (!badge) return;
    const hasUnread = this.unreadNews > 0;
    badge.textContent = hasUnread ? (this.unreadNews > 9 ? '9+' : String(this.unreadNews)) : '';
    badge.classList.toggle('is-visible', hasUnread);
    badge.setAttribute('aria-hidden', hasUnread ? 'false' : 'true');
  }
}
