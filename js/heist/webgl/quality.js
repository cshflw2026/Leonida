// Quality Tier Presets & Hysteresis Auto-Scaler (zero DOM dependencies)
// Tiers: 'low' | 'medium' | 'high' | 'auto'

export const QUALITY_TIERS = Object.freeze(['low', 'medium', 'high']);

export const TIER_CONFIGS = Object.freeze({
  low: Object.freeze({
    id: 'low',
    dprCap: 1.0,
    renderScale: 0.75,
    shadowRes: 0,
    shadows: false,
    postEnabled: false,
    bloomEnabled: false,
    fxaaEnabled: false,
    dofEnabled: false,
    grainEnabled: false,
    texRes: 256,
    anisotropy: 1,
    lodBias: 1.45,
    maxParticles: 140,
    maxDecals: 32,
  }),
  medium: Object.freeze({
    id: 'medium',
    dprCap: 1.5,
    renderScale: 0.9,
    shadowRes: 1024,
    shadows: true,
    postEnabled: true,
    bloomEnabled: true,
    fxaaEnabled: true,
    dofEnabled: false,
    grainEnabled: false,
    texRes: 512,
    anisotropy: 4,
    lodBias: 1.0,
    maxParticles: 240,
    maxDecals: 64,
  }),
  high: Object.freeze({
    id: 'high',
    dprCap: 2.0,
    renderScale: 1.0,
    shadowRes: 1536,
    shadows: true,
    postEnabled: true,
    bloomEnabled: true,
    fxaaEnabled: true,
    dofEnabled: true,
    grainEnabled: true,
    texRes: 512,
    anisotropy: 8,
    lodBias: 0.78,
    maxParticles: 340,
    maxDecals: 110,
  }),
});

export class QualityController {
  constructor({ mode = 'auto', reducedEffects = false, softwareRenderer = false, onTierChange = null } = {}) {
    this.mode = this._normalizeMode(mode);
    this.reducedEffects = Boolean(reducedEffects);
    this.softwareRenderer = Boolean(softwareRenderer);
    this.onTierChange = onTierChange;

    this.activeTier = this._initialTier();
    this.avgFrameMs = 16.6;
    this.slowFrames = 0;
    this.fastFrames = 0;
    this.cooldownSec = 0;
  }

  _normalizeMode(m) {
    return m === 'low' || m === 'medium' || m === 'high' || m === 'auto' ? m : 'auto';
  }

  _initialTier() {
    if (this.mode !== 'auto') return this.mode;
    if (this.reducedEffects || this.softwareRenderer) return 'low';
    return 'medium';
  }

  setMode(mode, { reducedEffects = this.reducedEffects, softwareRenderer = this.softwareRenderer } = {}) {
    this.mode = this._normalizeMode(mode);
    this.reducedEffects = Boolean(reducedEffects);
    this.softwareRenderer = Boolean(softwareRenderer);
    const prev = this.activeTier;
    this.activeTier = this._initialTier();
    this.slowFrames = 0;
    this.fastFrames = 0;
    this.cooldownSec = 0;
    if (prev !== this.activeTier && this.onTierChange) {
      this.onTierChange(this.activeTier, this.getConfig());
    }
  }

  getConfig() {
    return TIER_CONFIGS[this.activeTier] || TIER_CONFIGS.medium;
  }

  /**
   * Records a frame delta (in ms) and applies hysteresis auto-scaling without oscillation.
   * Returns true if active tier changed.
   */
  recordFrame(frameMs) {
    const clampedMs = Math.max(1, Math.min(200, Number.isFinite(frameMs) ? frameMs : 16.6));
    this.avgFrameMs = this.avgFrameMs * 0.9 + clampedMs * 0.1;

    if (this.mode !== 'auto') return false;

    const dtSec = clampedMs * 0.001;
    if (this.cooldownSec > 0) {
      this.cooldownSec = Math.max(0, this.cooldownSec - dtSec);
    }

    // Downgrade gate: sustained >22ms for ~45 frames (~1.0s of lag)
    if (this.avgFrameMs > 22.0) {
      this.slowFrames++;
      this.fastFrames = 0;
      if (this.slowFrames >= 45 && this.cooldownSec <= 0) {
        const idx = QUALITY_TIERS.indexOf(this.activeTier);
        if (idx > 0) {
          this.activeTier = QUALITY_TIERS[idx - 1];
          this.slowFrames = 0;
          this.fastFrames = 0;
          this.cooldownSec = 10.0;
          if (this.onTierChange) this.onTierChange(this.activeTier, this.getConfig());
          return true;
        }
      }
      return false;
    }

    // Upgrade gate: sustained <13.2ms for ~180 frames (~3s) and cooldown expired
    if (!this.reducedEffects && !this.softwareRenderer && this.avgFrameMs < 13.2) {
      this.fastFrames++;
      this.slowFrames = 0;
      if (this.fastFrames >= 180 && this.cooldownSec <= 0) {
        const idx = QUALITY_TIERS.indexOf(this.activeTier);
        if (idx < QUALITY_TIERS.length - 1) {
          this.activeTier = QUALITY_TIERS[idx + 1];
          this.slowFrames = 0;
          this.fastFrames = 0;
          this.cooldownSec = 12.0;
          if (this.onTierChange) this.onTierChange(this.activeTier, this.getConfig());
          return true;
        }
      }
      return false;
    }

    // Deadband between 13.2ms and 22.0ms prevents oscillation
    this.slowFrames = Math.max(0, this.slowFrames - 1);
    this.fastFrames = Math.max(0, this.fastFrames - 1);
    return false;
  }
}
