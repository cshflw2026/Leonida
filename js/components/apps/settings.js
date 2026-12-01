// App 7: Settings (Language HR/EN, Sound, Haptics, Visual Effects Full/Reduced, Themes, Wallpapers,
// Export/Import JSON with validation, 2-step Reset, Version, and IP Disclaimer Footer)

import { t } from '../../data/i18n.js';
import { APP_VERSION, createInitialState, parseAndValidateSaveJson } from '../../engine/state.js';
import { setSoundEnabled, playRingtone, playTap } from '../../audio.js';
import { setHapticsEnabled, hapticLight, hapticSuccess } from '../../haptics.js';
import { icon } from '../../icons.js';
import { clearSavedState, saveNow } from '../../storage.js';

const THEME_DEFS = [
  { id: 'neon-sunset', req: null },
  { id: 'sunset-gold', req: 'theme-sunset-gold' },
  { id: 'cyber-mint', req: 'theme-cyber-mint' },
  { id: 'midnight-chrome', req: 'theme-midnight-chrome' },
];

const WALLPAPER_DEFS = [
  { id: 'default', req: null },
  { id: 'palm-dusk', req: 'wall-palm-dusk' },
  { id: 'ocean-pulse', req: 'wall-ocean-pulse' },
  { id: 'obsidian-grid', req: 'wall-obsidian-grid' },
];

const RINGTONE_DEFS = [
  { id: 'default', req: null },
  { id: 'vice-arpeggio', req: 'ring-vice-arpeggio' },
  { id: 'marina-chime', req: 'ring-marina-chime' },
  { id: 'chrome-pulse', req: 'ring-chrome-pulse' },
];

export class SettingsApp {
  constructor(ctx) {
    this.ctx = ctx;
    this.statusMsg = null;
  }

  mount(bodyEl) {
    this.bodyEl = bodyEl;
    this.statusMsg = null;
    this.refresh();
  }

  refresh() {
    if (!this.bodyEl) return;
    const state = this.ctx.getState();
    const s = state.settings;
    const lang = s.lang;
    this.ctx.shell.setAppHeader(t(lang, 'settings.title'));

    const lowPerfHtml = this.ctx.isLowPerfDetected() && s.visualEffects === 'full'
      ? `
        <div class="glass-card" style="padding:var(--sp-3);border-color:var(--warning);display:flex;flex-direction:column;gap:var(--sp-2)">
          <div class="text-warn" style="font-size:var(--text-xs);font-weight:600">${t(lang, 'settings.perfBanner')}</div>
          <button type="button" class="btn btn-ghost tactile" id="switch-reduced-btn">${t(lang, 'settings.switchReduced')}</button>
        </div>
      `
      : '';

    this.bodyEl.innerHTML = `
      ${lowPerfHtml}
      ${this.statusMsg ? `<div class="glass-card" style="padding:var(--sp-3);font-size:var(--text-xs);border-color:var(--accent-2)">${this.statusMsg}</div>` : ''}

      <div class="setting-group">
        <h2 class="section-title">${t(lang, 'settings.language')}</h2>
        <div class="seg-bar">
          <button type="button" class="seg-btn ${lang === 'hr' ? 'is-active' : ''}" data-lang="hr">${t(lang, 'settings.langHr')}</button>
          <button type="button" class="seg-btn ${lang === 'en' ? 'is-active' : ''}" data-lang="en">${t(lang, 'settings.langEn')}</button>
        </div>
      </div>

      <div class="setting-group">
        <h2 class="section-title">${t(lang, 'settings.audioHaptics')}</h2>
        <div class="glass-card setting-row">
          <div style="display:flex;align-items:center;gap:var(--sp-2)">${icon('volume', 18)}<span>${t(lang, 'settings.sound')}</span></div>
          <button type="button" class="switch-btn ${s.sound ? 'is-on' : ''}" id="toggle-sound" role="switch" aria-checked="${s.sound}" aria-label="${t(lang, 'settings.sound')}">
            <span class="switch-knob"></span>
          </button>
        </div>
        <div class="glass-card setting-row">
          <div style="display:flex;align-items:center;gap:var(--sp-2)">${icon('vibrate', 18)}<span>${t(lang, 'settings.haptics')}</span></div>
          <button type="button" class="switch-btn ${s.haptics ? 'is-on' : ''}" id="toggle-haptics" role="switch" aria-checked="${s.haptics}" aria-label="${t(lang, 'settings.haptics')}">
            <span class="switch-knob"></span>
          </button>
        </div>
        <div class="glass-card setting-row">
          <div style="display:flex;flex-direction:column;gap:2px;min-width:0">
            <div style="display:flex;align-items:center;gap:var(--sp-2)">${icon('heists', 18)}<span>${t(lang, 'settings.aimAssist')}</span></div>
            <span class="text-muted" style="font-size:11px">${t(lang, 'settings.aimAssistDesc')}</span>
          </div>
          <button type="button" class="switch-btn ${s.aimAssist !== false ? 'is-on' : ''}" id="toggle-aim-assist" role="switch" aria-checked="${s.aimAssist !== false}" aria-label="${t(lang, 'settings.aimAssist')}">
            <span class="switch-knob"></span>
          </button>
        </div>
        <div class="glass-card" style="padding:var(--sp-3);display:flex;flex-direction:column;gap:var(--sp-2)">
          <div style="display:flex;justify-content:space-between;align-items:center">
            <span style="font-size:var(--text-sm)">${t(lang, 'settings.ringtone')}</span>
            <button type="button" class="chip chip-btn tactile" id="test-ringtone-btn">${t(lang, 'settings.testRingtone')}</button>
          </div>
          <div style="display:flex;flex-wrap:wrap;gap:var(--sp-2)">
            ${RINGTONE_DEFS.map((r) => {
              const unlocked = !r.req || Boolean(state.ownedItems[r.req]);
              return `<button type="button" class="chip chip-btn tactile ${s.ringtone === r.id ? 'btn-primary' : ''}" data-ring="${r.id}" ${unlocked ? '' : 'disabled'}>${unlocked ? '' : `${icon('lock', 12)} `}${t(lang, `ringtones.${r.id}`)}</button>`;
            }).join('')}
          </div>
        </div>
      </div>

      <div class="setting-group">
        <h2 class="section-title">${t(lang, 'settings.appearance')}</h2>
        <div class="glass-card" style="padding:var(--sp-3);display:flex;flex-direction:column;gap:var(--sp-2)">
          <span style="font-size:var(--text-sm)">${t(lang, 'settings.visualEffects')}</span>
          <div class="seg-bar">
            <button type="button" class="seg-btn ${s.visualEffects === 'full' ? 'is-active' : ''}" data-fx="full">${t(lang, 'settings.effectsFull')}</button>
            <button type="button" class="seg-btn ${s.visualEffects === 'reduced' ? 'is-active' : ''}" data-fx="reduced">${t(lang, 'settings.effectsReduced')}</button>
          </div>
        </div>

        <div class="glass-card" style="padding:var(--sp-3);display:flex;flex-direction:column;gap:var(--sp-2)">
          <span style="font-size:var(--text-sm)">${t(lang, 'settings.graphicsTier')}</span>
          <div class="seg-bar">
            ${['auto', 'low', 'medium', 'high'].map((tier) =>
              `<button type="button" class="seg-btn ${(s.graphicsTier || 'auto') === tier ? 'is-active' : ''}" data-tier="${tier}">${t(lang, `settings.tier_${tier}`)}</button>`
            ).join('')}
          </div>
        </div>

        <div class="glass-card" style="padding:var(--sp-3);display:flex;flex-direction:column;gap:var(--sp-2)">
          <span style="font-size:var(--text-sm)">${t(lang, 'settings.bloodMode')}</span>
          <div class="seg-bar">
            ${['off', 'reduced', 'full'].map((bm) =>
              `<button type="button" class="seg-btn ${(s.bloodMode || 'full') === bm ? 'is-active' : ''}" data-blood="${bm}">${t(lang, `settings.blood_${bm}`)}</button>`
            ).join('')}
          </div>
        </div>

        <div class="glass-card" style="padding:var(--sp-3);display:flex;flex-direction:column;gap:var(--sp-2)">
          <span style="font-size:var(--text-sm)">${t(lang, 'settings.theme')}</span>
          <div style="display:flex;flex-wrap:wrap;gap:var(--sp-2)">
            ${THEME_DEFS.map((th) => {
              const unlocked = !th.req || Boolean(state.ownedItems[th.req]);
              return `<button type="button" class="chip chip-btn tactile ${s.theme === th.id ? 'btn-primary' : ''}" data-theme-id="${th.id}" ${unlocked ? '' : 'disabled'}>${unlocked ? '' : `${icon('lock', 12)} `}${t(lang, `themes.${th.id}`)}</button>`;
            }).join('')}
          </div>
        </div>

        <div class="glass-card" style="padding:var(--sp-3);display:flex;flex-direction:column;gap:var(--sp-2)">
          <span style="font-size:var(--text-sm)">${t(lang, 'settings.wallpaper')}</span>
          <div style="display:flex;flex-wrap:wrap;gap:var(--sp-2)">
            ${WALLPAPER_DEFS.map((wp) => {
              const unlocked = !wp.req || Boolean(state.ownedItems[wp.req]);
              return `<button type="button" class="chip chip-btn tactile ${s.wallpaper === wp.id ? 'btn-primary' : ''}" data-wp-id="${wp.id}" ${unlocked ? '' : 'disabled'}>${unlocked ? '' : `${icon('lock', 12)} `}${t(lang, `wallpapers.${wp.id}`)}</button>`;
            }).join('')}
          </div>
        </div>
      </div>

      <div class="setting-group">
        <h2 class="section-title">${t(lang, 'settings.dataSection')}</h2>
        ${(() => {
          const pwa = this.ctx.getPwaInstall ? this.ctx.getPwaInstall() : null;
          if (!pwa || pwa.isStandalone) return '';
          if (pwa.canPrompt || pwa.isIOS) {
            return `<button type="button" class="btn btn-primary tactile" id="pwa-install-btn">${icon('download', 16)}<span>${t(lang, 'home.installApp')}</span></button>`;
          }
          return '';
        })()}
        <div class="metric-grid-2">
          <button type="button" class="btn btn-ghost tactile" id="export-save-btn">${icon('download', 16)}<span>${t(lang, 'settings.exportSave')}</span></button>
          <button type="button" class="btn btn-ghost tactile" id="import-save-btn">${icon('upload', 16)}<span>${t(lang, 'settings.importSave')}</span></button>
        </div>
        <input type="file" id="import-file-input" accept="application/json,.json" class="sr-only" />
        <button type="button" class="btn btn-ghost tactile" id="replay-onboarding-btn">${icon('spark', 16)}<span>${t(lang, 'settings.replayOnboarding')}</span></button>
        <button type="button" class="btn btn-danger-outline tactile" id="reset-save-btn">${icon('trash', 16)}<span>${t(lang, 'settings.resetSave')}</span></button>
      </div>

      <div class="glass-card setting-row">
        <span class="text-muted" style="font-size:var(--text-xs)">${t(lang, 'settings.version')}</span>
        <span class="num" style="font-size:var(--text-xs);font-weight:600">v${APP_VERSION}</span>
      </div>

      <footer class="disclaimer-footer">
        ${t(lang, 'settings.disclaimer')}
      </footer>
    `;

    this._bindEvents(state);
  }

  _bindEvents(state) {
    const s = state.settings;
    const lang = s.lang;

    this.bodyEl.querySelectorAll('[data-lang]').forEach((btn) => {
      btn.addEventListener('click', () => {
        playTap();
        hapticLight();
        s.lang = btn.dataset.lang;
        document.documentElement.lang = s.lang;
        document.documentElement.dataset.lang = s.lang;
        this.ctx.persist();
        this.ctx.shell.renderHome(state, false);
        this.refresh();
      });
    });

    document.getElementById('toggle-sound')?.addEventListener('click', () => {
      s.sound = !s.sound;
      setSoundEnabled(s.sound);
      if (s.sound) playTap();
      this.ctx.persist();
      this.refresh();
    });

    document.getElementById('toggle-haptics')?.addEventListener('click', () => {
      s.haptics = !s.haptics;
      setHapticsEnabled(s.haptics);
      if (s.haptics) hapticSuccess();
      this.ctx.persist();
      this.refresh();
    });

    document.getElementById('toggle-aim-assist')?.addEventListener('click', () => {
      playTap();
      s.aimAssist = !(s.aimAssist !== false);
      this.ctx.persist();
      this.refresh();
    });

    document.getElementById('test-ringtone-btn')?.addEventListener('click', () => {
      playRingtone(s.ringtone, true);
    });

    this.bodyEl.querySelectorAll('[data-ring]').forEach((btn) => {
      btn.addEventListener('click', () => {
        s.ringtone = btn.dataset.ring;
        playRingtone(s.ringtone, true);
        this.ctx.persist();
        this.refresh();
      });
    });

    this.bodyEl.querySelectorAll('[data-fx]').forEach((btn) => {
      btn.addEventListener('click', () => {
        playTap();
        s.visualEffects = btn.dataset.fx;
        this.ctx.shell.applyThemeAndEffects(s);
        this.ctx.persist();
        this.refresh();
      });
    });

    this.bodyEl.querySelectorAll('[data-tier]').forEach((btn) => {
      btn.addEventListener('click', () => {
        playTap();
        s.graphicsTier = btn.dataset.tier;
        this.ctx.persist();
        this.refresh();
      });
    });

    this.bodyEl.querySelectorAll('[data-blood]').forEach((btn) => {
      btn.addEventListener('click', () => {
        playTap();
        s.bloodMode = btn.dataset.blood;
        this.ctx.persist();
        this.refresh();
      });
    });

    document.getElementById('switch-reduced-btn')?.addEventListener('click', () => {
      s.visualEffects = 'reduced';
      this.ctx.shell.applyThemeAndEffects(s);
      this.ctx.persist();
      this.refresh();
    });

    this.bodyEl.querySelectorAll('[data-theme-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        playTap();
        s.theme = btn.dataset.themeId;
        this.ctx.shell.applyThemeAndEffects(s);
        this.ctx.persist();
        this.refresh();
      });
    });

    this.bodyEl.querySelectorAll('[data-wp-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        playTap();
        s.wallpaper = btn.dataset.wpId;
        this.ctx.shell.applyThemeAndEffects(s);
        this.ctx.persist();
        this.refresh();
      });
    });

    document.getElementById('pwa-install-btn')?.addEventListener('click', async () => {
      playTap();
      const pwa = this.ctx.getPwaInstall();
      if (pwa.canPrompt) {
        await pwa.promptInstall();
        this.refresh();
      } else if (pwa.isIOS) {
        this.ctx.sheet.open(`
          <h3 style="margin:0;font-size:var(--text-lg)">${t(lang, 'home.installIosTitle')}</h3>
          <p class="text-muted" style="margin:0;font-size:var(--text-sm)">${t(lang, 'home.installIosSteps')}</p>
          <button type="button" class="btn btn-primary tactile" id="ios-install-close">${t(lang, 'common.close')}</button>
        `, {
          onMount: (el) => el.querySelector('#ios-install-close')?.addEventListener('click', () => this.ctx.sheet.close()),
        });
      }
    });

    document.getElementById('export-save-btn')?.addEventListener('click', () => {
      playTap();
      const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `leonida-phone-save-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    });

    const fileInput = document.getElementById('import-file-input');
    document.getElementById('import-save-btn')?.addEventListener('click', () => {
      playTap();
      fileInput?.click();
    });

    fileInput?.addEventListener('change', async () => {
      const file = fileInput.files?.[0];
      if (!file) return;
      try {
        const text = await file.text();
        const res = parseAndValidateSaveJson(text);
        if (!res.ok) {
          this.statusMsg = t(lang, 'settings.importError');
          this.refresh();
          return;
        }
        this.ctx.replaceState(res.state);
        this.statusMsg = t(res.state.settings.lang, 'settings.importSuccess');
        this.refresh();
      } catch {
        this.statusMsg = t(lang, 'settings.importError');
        this.refresh();
      }
    });

    document.getElementById('replay-onboarding-btn')?.addEventListener('click', () => {
      playTap();
      hapticLight();
      this.ctx.startOnboarding?.({ replay: true });
    });

    // Two-step Reset confirmation
    document.getElementById('reset-save-btn')?.addEventListener('click', () => {
      playTap();
      this.ctx.sheet.open(`
        <h3 style="margin:0;font-size:var(--text-lg)">${t(lang, 'settings.resetSave')}</h3>
        <p class="text-muted" style="margin:0;font-size:var(--text-sm)">${t(lang, 'settings.resetStep1')}</p>
        <div class="metric-grid-2">
          <button type="button" class="btn btn-ghost tactile" id="reset-cancel-1">${t(lang, 'common.cancel')}</button>
          <button type="button" class="btn btn-negative tactile" id="reset-next-1">${t(lang, 'common.confirm')}</button>
        </div>
      `, {
        onMount: (el) => {
          el.querySelector('#reset-cancel-1')?.addEventListener('click', () => this.ctx.sheet.close());
          el.querySelector('#reset-next-1')?.addEventListener('click', () => {
            this.ctx.sheet.open(`
              <h3 style="margin:0;font-size:var(--text-lg)" class="text-neg">${t(lang, 'settings.resetSave')}</h3>
              <p class="text-muted" style="margin:0;font-size:var(--text-sm)">${t(lang, 'settings.resetStep2')}</p>
              <div class="metric-grid-2">
                <button type="button" class="btn btn-ghost tactile" id="reset-cancel-2">${t(lang, 'common.cancel')}</button>
                <button type="button" class="btn btn-negative tactile" id="reset-confirm-final">${t(lang, 'settings.resetSave')}</button>
              </div>
            `, {
              onMount: (el2) => {
                el2.querySelector('#reset-cancel-2')?.addEventListener('click', () => this.ctx.sheet.close());
                el2.querySelector('#reset-confirm-final')?.addEventListener('click', () => {
                  clearSavedState();
                  const fresh = createInitialState((Date.now() ^ Math.floor(Math.random() * 0xffffffff)) >>> 0, Date.now());
                  saveNow(fresh);
                  this.ctx.sheet.close();
                  this.ctx.replaceState(fresh);
                  this.refresh();
                });
              },
            });
          });
        },
      });
    });
  }
}
