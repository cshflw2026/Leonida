// Lazy Stage Asset Manifest & Runtime Warmup Loader
// Ensures fast PWA boot (< 1.5 MB precached) while loading/caching stage-specific PBR packs on entry.

import { resolveMaterialDef } from './materials.js';

export const MAX_TOTAL_ASSET_MB = 60;
export const MAX_STAGE_ASSET_MB = 12;

export const STAGE_ASSET_MANIFEST = Object.freeze({
  core: Object.freeze({
    id: 'core',
    lightingPreset: 'golden_hour',
    materials: ['concrete_cast', 'steel_brushed', 'gunmetal', 'polymer_gun', 'brass_casing', 'smoke_puff', 'blood_decal', 'blood_mist', 'bullet_hole'],
    approxTexBytes: 2.1 * 1024 * 1024,
  }),
  infiltration: Object.freeze({
    id: 'infiltration',
    lightingPreset: 'bank_lobby',
    materials: ['marble_polished', 'wood_varnished', 'glass_clear', 'glass_cracked', 'plaster_worn', 'fabric_uniform', 'skin_tone', 'face', 'foliage_leaf', 'bark_oak'],
    approxTexBytes: 3.4 * 1024 * 1024,
  }),
  vault: Object.freeze({
    id: 'vault',
    lightingPreset: 'vault_subterranean',
    materials: ['vaultWall', 'steel_brushed', 'gold_bullion', 'cash_stack', 'concrete_cast', 'glass_clear', 'fabric_uniform', 'kevlar'],
    approxTexBytes: 2.8 * 1024 * 1024,
  }),
  shootout: Object.freeze({
    id: 'shootout',
    lightingPreset: 'rooftop_dusk',
    materials: ['cobblestone', 'brick_old', 'plaster_worn', 'concrete_chipped', 'barrel_hazard', 'paint_police_bw', 'alloyWheel', 'kevlar', 'fabric_uniform', 'foliage_leaf', 'bark_oak', 'cardboard_crate'],
    approxTexBytes: 4.5 * 1024 * 1024,
  }),
  escape: Object.freeze({
    id: 'escape',
    lightingPreset: 'chase_day',
    materials: ['asphalt_road', 'asphalt_wet', 'concrete_cast', 'paint_police_bw', 'paint_clearcoat', 'alloyWheel', 'highway_sign', 'plaster_worn', 'brick_old', 'foliage_leaf', 'bark_oak', 'glass_clear'],
    approxTexBytes: 4.2 * 1024 * 1024,
  }),
  chase: Object.freeze({
    id: 'chase',
    lightingPreset: 'chase_day',
    materials: ['asphalt_road', 'asphalt_wet', 'concrete_cast', 'paint_police_bw', 'paint_clearcoat', 'alloyWheel', 'highway_sign', 'plaster_worn', 'brick_old', 'foliage_leaf', 'bark_oak', 'glass_clear', 'chrome_trim', 'rubber'],
    approxTexBytes: 4.6 * 1024 * 1024,
  }),
});

export class StageAssetLoader {
  constructor(renderer) {
    this.renderer = renderer;
    this.warmedStages = new Set();
  }

  /**
   * Lazily generates & uploads only the PBR albedo/normal/ORM textures needed for the active stage.
   */
  prepareStage(stageKey) {
    const pack = STAGE_ASSET_MANIFEST[stageKey] || STAGE_ASSET_MANIFEST.core;
    if (this.renderer?.setLightingPreset && pack.lightingPreset) {
      this.renderer.setLightingPreset(pack.lightingPreset);
    }
    if (!this.renderer?.ensureMaterial) return pack;

    const core = STAGE_ASSET_MANIFEST.core.materials;
    for (let i = 0; i < core.length; i++) {
      this.renderer.ensureMaterial(core[i]);
    }
    for (let i = 0; i < pack.materials.length; i++) {
      this.renderer.ensureMaterial(pack.materials[i]);
    }
    this.warmedStages.add(stageKey);
    return pack;
  }

  isStageReady(stageKey) {
    return this.warmedStages.has(stageKey);
  }
}

export function validateStageManifest() {
  for (const [key, pack] of Object.entries(STAGE_ASSET_MANIFEST)) {
    if (!pack || !Array.isArray(pack.materials) || pack.materials.length === 0) {
      return { ok: false, error: `empty_stage_${key}` };
    }
    if (pack.approxTexBytes > MAX_STAGE_ASSET_MB * 1024 * 1024) {
      return { ok: false, error: `stage_over_budget_${key}` };
    }
    for (const matKey of pack.materials) {
      if (!resolveMaterialDef(matKey)) {
        return { ok: false, error: `unknown_material_${matKey}_in_${key}` };
      }
    }
  }
  return { ok: true };
}
