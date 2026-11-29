// Layered Paper-Doll Character Portrait Generator for ProfileApp
// Dynamically renders equipped outfit, jewelry, watch, and rank aura in pure inline SVG.

export function renderCharacterAvatar(state, rank, size = 84) {
  const eq = state?.equipped || {};
  const outfitId = eq.outfit || 'default';
  const jewelryId = eq.jewelry || null;
  const watchId = eq.watch || null;
  const ringColor = rank?.badgeColor || '#ff4d8d';

  // Backdrop sunset + Vice skyline silhouette
  const backdrop = `
    <defs>
      <linearGradient id="av-sky" x1="0" y1="0" x2="84" y2="84" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stop-color="${ringColor}" stop-opacity="0.32"/>
        <stop offset="55%" stop-color="#1e1b4b"/>
        <stop offset="100%" stop-color="#090b14"/>
      </linearGradient>
      <radialGradient id="av-sun" cx="50%" cy="40%" r="42%">
        <stop offset="0%" stop-color="#ff8a4c" stop-opacity="0.62"/>
        <stop offset="100%" stop-color="#ff4d8d" stop-opacity="0"/>
      </radialGradient>
    </defs>
    <rect width="84" height="84" rx="18" fill="url(#av-sky)"/>
    <circle cx="42" cy="34" r="24" fill="url(#av-sun)"/>
    <path d="M6 60h10V48h8v12h36V44h8v16h10v24H6z" fill="#090b14" fill-opacity="0.55"/>
  `;

  // Outfit layer (shoulders + torso + lapel/collar)
  let outfitLayer = '';
  if (outfitId === 'outfit-linen-suit') {
    outfitLayer = `
      <path d="M12 84c2-18 11-26 30-26s28 8 30 26z" fill="#f8fafc" stroke="#cbd5e1" stroke-width="1.3"/>
      <path d="M32 58l10 22 10-22z" fill="#00e5c3"/>
      <path d="M30 58l9 24M54 58l-9 24" stroke="#94a3b8" stroke-width="1.5"/>
    `;
  } else if (outfitId === 'outfit-velvet-jacket') {
    outfitLayer = `
      <path d="M12 84c2-18 11-26 30-26s28 8 30 26z" fill="#ff4d7d" stroke="#fbcfe8" stroke-width="1.3"/>
      <path d="M33 58h18v26H33z" fill="#7c5cff"/>
      <path d="M42 58v26" stroke="#fff" stroke-width="1.4" stroke-dasharray="2 2"/>
    `;
  } else if (outfitId === 'outfit-silk-tuxedo') {
    outfitLayer = `
      <path d="M12 84c2-18 11-26 30-26s28 8 30 26z" fill="#0f172a" stroke="#fbbf24" stroke-width="1.4"/>
      <path d="M33 58l9 20 9-20z" fill="#f8fafc"/>
      <path d="M30 58l10 22M54 58l-10 22" stroke="#fbbf24" stroke-width="2.2"/>
      <path d="M38 60l4 2 4-2v4l-4-2-4 2z" fill="#fbbf24"/>
    `;
  } else {
    // Casual Vice tee
    outfitLayer = `
      <path d="M13 84c2-17 11-25 29-25s27 8 29 25z" fill="#1e293b" stroke="#475569" stroke-width="1.3"/>
      <path d="M33 59c3 5 15 5 18 0" stroke="#38bdf8" stroke-width="1.8" fill="none"/>
    `;
  }

  // Head + Vice hair + sunglasses
  const headLayer = `
    <rect x="35" y="45" width="14" height="15" rx="5" fill="#e2a886"/>
    <path d="M27 33c0-10 6-16 15-16s15 6 15 16c0 10-6 17-15 17s-15-7-15-17z" fill="#ebb594"/>
    <path d="M26 32c0-12 7-18 17-18 9 0 15 5 15 15-4-4-9-5-16-5-7 0-12 2-16 8z" fill="#1e1512"/>
    <path d="M30 33h10v5a4 4 0 0 1-10 0zM44 33h10v5a4 4 0 0 1-10 0z" fill="#090b14" stroke="#e2e8f0" stroke-width="1.2"/>
    <path d="M40 34h4" stroke="#e2e8f0" stroke-width="1.2"/>
    <path d="M38 43c2.5 1.5 5.5 1.5 8 0" stroke="#9a5b42" stroke-width="1.5" stroke-linecap="round"/>
  `;

  // Jewelry layer (Cuban link / Diamond collar / Emerald signet)
  let jewelryLayer = '';
  if (jewelryId === 'jewelry-cuban-link') {
    jewelryLayer = `
      <path d="M31 56c3 9 19 9 22 0" stroke="#fbbf24" stroke-width="3.6" stroke-linecap="round"/>
      <path d="M31 56c3 9 19 9 22 0" stroke="#fef08a" stroke-width="1.2" stroke-dasharray="2 2.5"/>
      <path d="M42 63l3 4-3 4-3-4z" fill="#fbbf24" stroke="#fff" stroke-width="0.9"/>
    `;
  } else if (jewelryId === 'jewelry-platinum-collar') {
    jewelryLayer = `
      <path d="M31 56c3 8 19 8 22 0" stroke="#f8fafc" stroke-width="3.6" stroke-linecap="round"/>
      <path d="M31 56c3 8 19 8 22 0" stroke="#00e5c3" stroke-width="1.4" stroke-dasharray="1.5 2.5"/>
      <path d="M56 54l1.5 3 3 1.5-3 1.5-1.5 3-1.5-3-3-1.5 3-1.5z" fill="#fff"/>
    `;
  } else if (jewelryId === 'jewelry-emerald-signet') {
    jewelryLayer = `
      <circle cx="62" cy="72" r="4.2" stroke="#fbbf24" stroke-width="2" fill="#090b14"/>
      <rect x="59.8" y="67.5" width="4.4" height="3.2" rx="1" fill="#34d399" stroke="#fff" stroke-width="0.7"/>
    `;
  }

  // Watch layer on lower-left wrist cuff
  let watchLayer = '';
  if (watchId) {
    const strap = watchId === 'watch-rose-tourbillon' ? '#fb923c' : watchId === 'watch-diamond-perpetual' ? '#e2e8f0' : '#00e5c3';
    const dial = watchId === 'watch-diamond-perpetual' ? '#a855f7' : watchId === 'watch-rose-tourbillon' ? '#f43f5e' : '#061318';
    watchLayer = `
      <rect x="13" y="69" width="12" height="9" rx="2.5" fill="${dial}" stroke="${strap}" stroke-width="1.8"/>
      <path d="M19 71.5v2.5l2 1" stroke="#fff" stroke-width="1.2" stroke-linecap="round"/>
    `;
  }

  return `<svg width="${size}" height="${size}" viewBox="0 0 84 84" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
    ${backdrop}
    ${outfitLayer}
    ${headLayer}
    ${jewelryLayer}
    ${watchLayer}
  </svg>`;
}
