// Named PBR Material Registry & Procedural Albedo + Tangent Normal + Packed ORM Texture Synthesis
// ORM layout: R = Ambient Occlusion, G = Roughness, B = Metalness, A = Height/Mask

export const MATERIAL_REGISTRY = Object.freeze({
  brick_old: {
    id: 'brick_old', baseHex: '#8b4634', roughness: 0.86, metalness: 0.02, ao: 0.9, normalScale: 1.35, clearcoat: 0.0, tile: 1.0, generator: 'brick',
  },
  plaster_worn: {
    id: 'plaster_worn', baseHex: '#d5c7b2', roughness: 0.82, metalness: 0.0, ao: 0.78, normalScale: 0.85, clearcoat: 0.0, tile: 1.0, generator: 'plaster',
  },
  limestone_trim: {
    id: 'limestone_trim', baseHex: '#c8bfb0', roughness: 0.74, metalness: 0.02, ao: 0.8, normalScale: 0.75, clearcoat: 0.05, tile: 1.0, generator: 'concrete',
  },
  concrete_cast: {
    id: 'concrete_cast', baseHex: '#8d9299', roughness: 0.88, metalness: 0.04, ao: 0.86, normalScale: 1.05, clearcoat: 0.0, tile: 1.0, generator: 'concrete',
  },
  concrete_chipped: {
    id: 'concrete_chipped', baseHex: '#787d84', roughness: 0.93, metalness: 0.05, ao: 0.95, normalScale: 1.45, clearcoat: 0.0, tile: 1.0, generator: 'concrete_chipped',
  },
  asphalt_road: {
    id: 'asphalt_road', baseHex: '#2c3038', roughness: 0.72, metalness: 0.02, ao: 0.82, normalScale: 1.1, clearcoat: 0.06, tile: 1.0, generator: 'asphalt',
  },
  asphalt_wet: {
    id: 'asphalt_wet', baseHex: '#1f252e', roughness: 0.24, metalness: 0.06, ao: 0.84, normalScale: 0.65, clearcoat: 0.62, tile: 1.0, generator: 'asphalt_wet',
  },
  cobblestone: {
    id: 'cobblestone', baseHex: '#6d7076', roughness: 0.64, metalness: 0.04, ao: 0.92, normalScale: 1.45, clearcoat: 0.14, tile: 1.0, generator: 'cobble',
  },
  marble_polished: {
    id: 'marble_polished', baseHex: '#dedad2', roughness: 0.16, metalness: 0.04, ao: 0.6, normalScale: 0.28, clearcoat: 0.68, tile: 1.0, generator: 'marble',
  },
  wood_varnished: {
    id: 'wood_varnished', baseHex: '#74482a', roughness: 0.34, metalness: 0.02, ao: 0.72, normalScale: 0.7, clearcoat: 0.38, tile: 1.0, generator: 'wood',
  },
  steel_brushed: {
    id: 'steel_brushed', baseHex: '#9aa4b0', roughness: 0.32, metalness: 0.92, ao: 0.76, normalScale: 0.7, clearcoat: 0.12, tile: 1.0, generator: 'metal',
  },
  steel_painted: {
    id: 'steel_painted', baseHex: '#334155', roughness: 0.42, metalness: 0.48, ao: 0.75, normalScale: 0.55, clearcoat: 0.24, tile: 1.0, generator: 'metal',
  },
  gunmetal: {
    id: 'gunmetal', baseHex: '#343942', roughness: 0.28, metalness: 0.90, ao: 0.78, normalScale: 0.65, clearcoat: 0.18, tile: 1.0, generator: 'gunmetal',
  },
  polymer_gun: {
    id: 'polymer_gun', baseHex: '#1b1e24', roughness: 0.58, metalness: 0.08, ao: 0.85, normalScale: 0.95, clearcoat: 0.06, tile: 1.0, generator: 'kevlar',
  },
  brass_casing: {
    id: 'brass_casing', baseHex: '#d4a63a', roughness: 0.22, metalness: 0.96, ao: 0.65, normalScale: 0.3, clearcoat: 0.2, tile: 1.0, generator: 'metal',
  },
  chrome_trim: {
    id: 'chrome_trim', baseHex: '#e2e8f0', roughness: 0.10, metalness: 1.0, ao: 0.5, normalScale: 0.15, clearcoat: 0.4, tile: 1.0, generator: 'metal',
  },
  gold_bullion: {
    id: 'gold_bullion', baseHex: '#eab308', roughness: 0.18, metalness: 1.0, ao: 0.62, normalScale: 0.35, clearcoat: 0.25, tile: 1.0, generator: 'gold',
  },
  rubber: {
    id: 'rubber', baseHex: '#17191d', roughness: 0.88, metalness: 0.02, ao: 0.92, normalScale: 0.95, clearcoat: 0.0, tile: 1.0, generator: 'kevlar',
  },
  glass_clear: {
    id: 'glass_clear', baseHex: '#a8cde8', roughness: 0.06, metalness: 0.12, ao: 0.2, normalScale: 0.08, clearcoat: 0.95, opacity: 0.36, transparent: true, tile: 1.0, generator: 'glass',
  },
  glass_cracked: {
    id: 'glass_cracked', baseHex: '#b9d8ee', roughness: 0.34, metalness: 0.08, ao: 0.4, normalScale: 1.6, clearcoat: 0.5, opacity: 0.55, transparent: true, tile: 1.0, generator: 'glass_cracked',
  },
  leather: {
    id: 'leather', baseHex: '#26201c', roughness: 0.48, metalness: 0.03, ao: 0.85, normalScale: 0.88, clearcoat: 0.1, tile: 1.0, generator: 'kevlar',
  },
  fabric_uniform: {
    id: 'fabric_uniform', baseHex: '#1f2b3d', roughness: 0.84, metalness: 0.02, ao: 0.88, normalScale: 0.92, clearcoat: 0.0, tile: 1.0, generator: 'uniform',
  },
  kevlar: {
    id: 'kevlar', baseHex: '#252b34', roughness: 0.72, metalness: 0.06, ao: 0.9, normalScale: 1.15, clearcoat: 0.0, tile: 1.0, generator: 'kevlar',
  },
  skin_tone: {
    id: 'skin_tone', baseHex: '#d49e7c', roughness: 0.64, metalness: 0.0, ao: 0.68, normalScale: 0.4, clearcoat: 0.04, tile: 1.0, generator: 'skin',
  },
  face: {
    id: 'face', baseHex: '#d8a280', roughness: 0.62, metalness: 0.0, ao: 0.7, normalScale: 0.45, clearcoat: 0.04, tile: 1.0, generator: 'face',
  },
  foliage_leaf: {
    id: 'foliage_leaf', baseHex: '#4b6b37', roughness: 0.66, metalness: 0.0, ao: 0.88, normalScale: 0.85, clearcoat: 0.05, tile: 1.0, generator: 'foliage',
  },
  bark_oak: {
    id: 'bark_oak', baseHex: '#594230', roughness: 0.94, metalness: 0.0, ao: 0.94, normalScale: 1.5, clearcoat: 0.0, tile: 1.0, generator: 'bark',
  },
  paint_police_bw: {
    id: 'paint_police_bw', baseHex: '#ffffff', roughness: 0.18, metalness: 0.22, ao: 0.75, normalScale: 0.25, clearcoat: 0.92, tile: 1.0, generator: 'policeLivery',
  },
  paint_clearcoat: {
    id: 'paint_clearcoat', baseHex: '#d97706', roughness: 0.16, metalness: 0.28, ao: 0.68, normalScale: 0.2, clearcoat: 0.95, tile: 1.0, generator: 'paint',
  },
  highway_sign: {
    id: 'highway_sign', baseHex: '#ffffff', roughness: 0.42, metalness: 0.24, ao: 0.7, normalScale: 0.3, clearcoat: 0.22, tile: 1.0, generator: 'highwaySign',
  },
  vaultWall: {
    id: 'vaultWall', baseHex: '#697482', roughness: 0.36, metalness: 0.84, ao: 0.88, normalScale: 1.1, clearcoat: 0.1, tile: 1.0, generator: 'vaultWall',
  },
  barrel_hazard: {
    id: 'barrel_hazard', baseHex: '#b91c1c', roughness: 0.46, metalness: 0.62, ao: 0.82, normalScale: 0.9, clearcoat: 0.15, tile: 1.0, generator: 'barrel',
  },
  alloyWheel: {
    id: 'alloyWheel', baseHex: '#ffffff', roughness: 0.28, metalness: 0.75, ao: 0.85, normalScale: 1.0, clearcoat: 0.3, tile: 1.0, generator: 'alloyWheel',
  },
  cardboard_crate: {
    id: 'cardboard_crate', baseHex: '#a38058', roughness: 0.9, metalness: 0.0, ao: 0.86, normalScale: 0.95, clearcoat: 0.0, tile: 1.0, generator: 'wood',
  },
  cash_stack: {
    id: 'cash_stack', baseHex: '#4f8656', roughness: 0.78, metalness: 0.0, ao: 0.8, normalScale: 0.7, clearcoat: 0.0, tile: 1.0, generator: 'cash',
  },
  facade: {
    id: 'facade', baseHex: '#cbd5e1', roughness: 0.56, metalness: 0.2, ao: 0.8, normalScale: 0.75, clearcoat: 0.2, tile: 1.0, generator: 'facade',
  },
  floor: {
    id: 'floor', baseHex: '#64748b', roughness: 0.6, metalness: 0.1, ao: 0.82, normalScale: 0.8, clearcoat: 0.1, tile: 1.0, generator: 'floor',
  },
  blood_decal: {
    id: 'blood_decal', baseHex: '#ffffff', roughness: 0.08, metalness: 0.04, ao: 0.4, normalScale: 0.4, clearcoat: 0.85, transparent: true, tile: 1.0, generator: 'bloodDecal',
  },
  blood_mist: {
    id: 'blood_mist', baseHex: '#ffffff', roughness: 0.9, metalness: 0.0, ao: 0.3, normalScale: 0.0, clearcoat: 0.0, transparent: true, tile: 1.0, generator: 'bloodMist',
  },
  smoke_puff: {
    id: 'smoke_puff', baseHex: '#ffffff', roughness: 0.95, metalness: 0.0, ao: 0.4, normalScale: 0.0, clearcoat: 0.0, transparent: true, tile: 1.0, generator: 'smokePuff',
  },
  bullet_hole: {
    id: 'bullet_hole', baseHex: '#ffffff', roughness: 0.92, metalness: 0.05, ao: 0.95, normalScale: 1.6, clearcoat: 0.0, transparent: true, tile: 1.0, generator: 'bulletHole',
  },
});

export const MATERIAL_ALIASES = Object.freeze({
  brick: 'brick_old',
  plaster: 'plaster_worn',
  concrete: 'concrete_cast',
  concreteChipped: 'concrete_chipped',
  asphalt: 'asphalt_road',
  wetAsphalt: 'asphalt_wet',
  water: 'asphalt_wet',
  cobble: 'cobblestone',
  marble: 'marble_polished',
  wood: 'wood_varnished',
  metal: 'steel_brushed',
  paintedSteel: 'steel_painted',
  polymer: 'polymer_gun',
  brass: 'brass_casing',
  chrome: 'chrome_trim',
  gold: 'gold_bullion',
  glass: 'glass_clear',
  crackedGlass: 'glass_cracked',
  uniform: 'fabric_uniform',
  pants: 'fabric_uniform',
  skin: 'skin_tone',
  armSkin: 'skin_tone',
  bark: 'bark_oak',
  foliage: 'foliage_leaf',
  policeLivery: 'paint_police_bw',
  barrel: 'barrel_hazard',
  bloodDecal: 'blood_decal',
  bloodMist: 'blood_mist',
  smokePuff: 'smoke_puff',
  bulletHole: 'bullet_hole',
  crate: 'cardboard_crate',
  cash: 'cash_stack',
});

export function resolveMaterialDef(keyOrAlias) {
  if (!keyOrAlias) return null;
  const canonical = MATERIAL_ALIASES[keyOrAlias] || keyOrAlias;
  return MATERIAL_REGISTRY[canonical] || null;
}

function hash2d(x, y, seed = 17) {
  const n = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453123;
  return n - Math.floor(n);
}

/**
 * Generates paired Tangent-Space Normal Map and Packed ORM Map (R=AO, G=Roughness, B=Metalness)
 * from an albedo canvas/height estimate plus material physical defaults.
 * Zero external network; runs offline in browser `<canvas>`.
 */
export function buildNormalAndOrmFromAlbedo(albedoCanvas, matDef) {
  if (typeof document === 'undefined' || !albedoCanvas) return null;
  const w = albedoCanvas.width || 256;
  const h = albedoCanvas.height || 256;

  const srcCtx = albedoCanvas.getContext('2d');
  if (!srcCtx) return null;
  const srcData = srcCtx.getImageData(0, 0, w, h).data;

  const normCanvas = document.createElement('canvas');
  normCanvas.width = w;
  normCanvas.height = h;
  const normCtx = normCanvas.getContext('2d');
  const normImg = normCtx.createImageData(w, h);
  const nd = normImg.data;

  const ormCanvas = document.createElement('canvas');
  ormCanvas.width = w;
  ormCanvas.height = h;
  const ormCtx = ormCanvas.getContext('2d');
  const ormImg = ormCtx.createImageData(w, h);
  const od = ormImg.data;

  const lumAt = (x, y) => {
    const cx = ((x % w) + w) % w;
    const cy = ((y % h) + h) % h;
    const idx = (cy * w + cx) * 4;
    return (srcData[idx] * 0.299 + srcData[idx + 1] * 0.587 + srcData[idx + 2] * 0.114) / 255;
  };

  const strength = Math.max(0.2, (matDef?.normalScale ?? 0.8) * 2.4);
  const baseRough = matDef?.roughness ?? 0.65;
  const baseMetal = matDef?.metalness ?? 0.05;
  const aoStrength = matDef?.ao ?? 0.75;

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const idx = (y * w + x) * 4;
      const hL = lumAt(x - 1, y);
      const hR = lumAt(x + 1, y);
      const hU = lumAt(x, y - 1);
      const hD = lumAt(x, y + 1);
      const hC = lumAt(x, y);

      let nx = (hL - hR) * strength;
      let ny = (hU - hD) * strength;
      let nz = 1.0;
      const len = Math.hypot(nx, ny, nz);
      nx /= len; ny /= len; nz /= len;

      nd[idx] = Math.round((nx * 0.5 + 0.5) * 255);
      nd[idx + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      nd[idx + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      nd[idx + 3] = 255;

      // Ambient Occlusion: darker crevices get stronger cavity AO
      const cavity = Math.max(0.25, Math.min(1.0, 1.0 - (1.0 - hC) * 0.55 * aoStrength));
      // Roughness variation: crevices slightly rougher, exposed ridges slightly smoother
      const microVar = (hash2d(x, y) - 0.5) * 0.06;
      const rVal = Math.max(0.04, Math.min(0.98, baseRough + (0.5 - hC) * 0.14 + microVar));
      const mVal = Math.max(0.0, Math.min(1.0, baseMetal));

      od[idx] = Math.round(cavity * 255);
      od[idx + 1] = Math.round(rVal * 255);
      od[idx + 2] = Math.round(mVal * 255);
      od[idx + 3] = Math.round(hC * 255);
    }
  }

  normCtx.putImageData(normImg, 0, 0);
  ormCtx.putImageData(ormImg, 0, 0);
  return { normalCanvas: normCanvas, ormCanvas };
}

/**
 * Generates additional high-craft procedural albedo textures not yet covered in meshes.js
 * (e.g., chipped concrete with rebar hints, cracked glass, gold bullion, stacked cash, bullet holes).
 */
export function createExtraProceduralAlbedo(generatorId, size = 256) {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  if (!ctx) return c;

  if (generatorId === 'concrete_chipped') {
    ctx.fillStyle = '#848a92';
    ctx.fillRect(0, 0, size, size);
    for (let i = 0; i < 650; i++) {
      const x = hash2d(i, 1, 3) * size;
      const y = hash2d(i, 2, 7) * size;
      const r = 1 + hash2d(i, 3, 11) * 4;
      ctx.fillStyle = i % 3 === 0 ? 'rgba(42,46,52,0.45)' : 'rgba(190,196,204,0.28)';
      ctx.fillRect(x, y, r, r);
    }
    // Exposed rusted rebar pits
    ctx.fillStyle = '#474b52';
    ctx.fillRect(size * 0.18, size * 0.3, size * 0.34, size * 0.18);
    ctx.fillStyle = '#7c3f26';
    for (let b = 0; b < 3; b++) {
      ctx.fillRect(size * 0.18, size * (0.33 + b * 0.05), size * 0.34, 3);
    }
    return c;
  }

  if (generatorId === 'asphalt_wet') {
    ctx.fillStyle = '#1e242d';
    ctx.fillRect(0, 0, size, size);
    for (let i = 0; i < 900; i++) {
      const x = hash2d(i, 5, 19) * size;
      const y = hash2d(i, 6, 23) * size;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(15,19,25,0.45)' : 'rgba(65,75,92,0.24)';
      ctx.fillRect(x, y, 2, 2);
    }
    return c;
  }

  if (generatorId === 'glass' || generatorId === 'glass_cracked') {
    const grad = ctx.createLinearGradient(0, 0, size, size);
    grad.addColorStop(0, '#bfe0f5');
    grad.addColorStop(0.5, '#8bb8d9');
    grad.addColorStop(1, '#cde6f7');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
    if (generatorId === 'glass_cracked') {
      ctx.strokeStyle = 'rgba(245, 250, 255, 0.85)';
      ctx.lineWidth = 1.5;
      const cx = size * 0.5;
      const cy = size * 0.5;
      for (let a = 0; a < 14; a++) {
        const ang = (a / 14) * Math.PI * 2 + hash2d(a, 1) * 0.3;
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(cx + Math.cos(ang) * size * 0.48, cy + Math.sin(ang) * size * 0.48);
        ctx.stroke();
      }
      for (let r = 1; r <= 4; r++) {
        ctx.beginPath();
        ctx.arc(cx, cy, r * (size * 0.1), 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    return c;
  }

  if (generatorId === 'gold') {
    const grad = ctx.createLinearGradient(0, 0, size, size);
    grad.addColorStop(0, '#ca8a04');
    grad.addColorStop(0.45, '#fde047');
    grad.addColorStop(1, '#a16207');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
    ctx.strokeStyle = 'rgba(120, 53, 15, 0.35)';
    ctx.lineWidth = 3;
    ctx.strokeRect(8, 8, size - 16, size - 16);
    return c;
  }

  if (generatorId === 'cash') {
    ctx.fillStyle = '#3f6e46';
    ctx.fillRect(0, 0, size, size);
    ctx.strokeStyle = '#6da475';
    ctx.lineWidth = 2;
    for (let y = 10; y < size; y += 22) {
      ctx.strokeRect(8, y, size - 16, 16);
    }
    ctx.fillStyle = '#d6b668';
    ctx.fillRect(size * 0.4, 0, size * 0.2, size);
    return c;
  }

  if (generatorId === 'paint') {
    ctx.fillStyle = '#e5e7eb';
    ctx.fillRect(0, 0, size, size);
    return c;
  }

  if (generatorId === 'bulletHole') {
    ctx.clearRect(0, 0, size, size);
    const cx = size * 0.5;
    const cy = size * 0.5;
    const grd = ctx.createRadialGradient(cx, cy, 2, cx, cy, size * 0.42);
    grd.addColorStop(0, 'rgba(10, 10, 12, 0.96)');
    grd.addColorStop(0.32, 'rgba(35, 36, 40, 0.82)');
    grd.addColorStop(0.65, 'rgba(95, 96, 102, 0.28)');
    grd.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = grd;
    ctx.fillRect(0, 0, size, size);
    return c;
  }

  return null;
}
