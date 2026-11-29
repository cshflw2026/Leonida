// Cohesive 24px SVG icon system (44+ icons, identical stroke width 1.75 & rounded corners)
// Plus app squircle icons, 12 company SVG logos, 54 Bazaar item artworks, and state illustrations.

const SVG_BASE = 'fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"';

const ICON_PATHS = {
  // Navigation & System (1-12)
  back: '<path d="M15 18l-6-6 6-6"/>',
  home: '<path d="M3 10.5L12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
  close: '<path d="M18 6L6 18"/><path d="M6 6l12 12"/>',
  check: '<path d="M20 6L9 17l-5-5"/>',
  plus: '<path d="M12 5v14"/><path d="M5 12h14"/>',
  minus: '<path d="M5 12h14"/>',
  chevronRight: '<path d="M9 18l6-6-6-6"/>',
  arrowUp: '<path d="M12 19V5"/><path d="M5 12l7-7 7 7"/>',
  arrowDown: '<path d="M12 5v14"/><path d="M19 12l-7 7-7-7"/>',
  signal: '<path d="M4 20v-4"/><path d="M9 20v-8"/><path d="M14 20v-12"/><path d="M19 20V4"/>',
  battery: '<rect x="2" y="7" width="17" height="10" rx="2"/><path d="M21 10v4"/><rect x="4.5" y="9.5" width="11" height="5" rx="1" fill="currentColor" stroke="none"/>',
  wifi: '<path d="M5 12.5a10 10 0 0 1 14 0"/><path d="M8.5 16a5 5 0 0 1 7 0"/><circle cx="12" cy="19" r="1" fill="currentColor" stroke="none"/>',
  lock: '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',

  // App Core Icons (13-22)
  bank: '<path d="M3 10h18"/><path d="M5 10v8"/><path d="M10 10v8"/><path d="M14 10v8"/><path d="M19 10v8"/><path d="M3 20h18"/><path d="M12 3L3 8h18z"/>',
  stocks: '<path d="M3 17l5-5 4 3 7-8"/><path d="M15 7h4v4"/><path d="M3 21h18"/>',
  news: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M7 8h10"/><path d="M7 12h6"/><path d="M7 16h8"/>',
  bazaar: '<path d="M6 8h12l1 12H5z"/><path d="M9 8V6a3 3 0 0 1 6 0v2"/>',
  assets: '<path d="M3 21h18"/><path d="M5 21V8l7-4 7 4v13"/><path d="M9 21v-6h6v6"/>',
  profile: '<circle cx="12" cy="8" r="4"/><path d="M5 20a7 7 0 0 1 14 0"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3h.1a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8v.1a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
  wallet: '<rect x="3" y="6" width="18" height="13" rx="2"/><path d="M16 12h5"/><circle cx="16" cy="12" r="1" fill="currentColor" stroke="none"/>',
  trade: '<path d="M7 16V4"/><path d="M3 8l4-4 4 4"/><path d="M17 8v12"/><path d="M13 16l4 4 4-4"/>',
  chart: '<path d="M4 20V10"/><path d="M10 20V4"/><path d="M16 20v-7"/><path d="M22 20v-4"/>',

  // Commerce, Badges & Actions (23-45)
  star: '<path d="M12 3l2.8 5.7 6.2.9-4.5 4.4 1 6.2L12 17.3 6.5 20.2l1-6.2L3 9.6l6.2-.9z"/>',
  starFilled: '<path d="M12 3l2.8 5.7 6.2.9-4.5 4.4 1 6.2L12 17.3 6.5 20.2l1-6.2L3 9.6l6.2-.9z" fill="currentColor"/>',
  sort: '<path d="M4 7h16"/><path d="M7 12h10"/><path d="M10 17h4"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/>',
  shield: '<path d="M12 3l8 3.5v5.5c0 4.8-3.4 8.3-8 9.5-4.6-1.2-8-4.7-8-9.5V6.5z"/>',
  eye: '<path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6-10-6-10-6z"/><circle cx="12" cy="12" r="2.5"/>',
  coin: '<circle cx="12" cy="12" r="8"/><path d="M12 8v8"/><path d="M9.5 10.2C9.5 9.2 10.6 8.5 12 8.5s2.5.7 2.5 1.7-1 1.6-2.5 1.8-2.5.8-2.5 1.8 1.1 1.7 2.5 1.7 2.5-.7 2.5-1.7"/>',
  profit: '<path d="M12 19V5"/><path d="M7 9l5-4 5 4"/><path d="M5 19h14"/>',
  layers: '<path d="M12 3l9 4.5-9 4.5-9-4.5z"/><path d="M3 12l9 4.5 9-4.5"/><path d="M3 16.5l9 4.5 9-4.5"/>',
  bag: '<path d="M6 7h12l1 13H5z"/><path d="M9 7V5a3 3 0 0 1 6 0v2"/>',
  car: '<path d="M5 13l2-5h10l2 5"/><rect x="3" y="13" width="18" height="5" rx="2"/><circle cx="7" cy="18" r="1.5"/><circle cx="17" cy="18" r="1.5"/>',
  building: '<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M9 7h2"/><path d="M13 7h2"/><path d="M9 11h2"/><path d="M13 11h2"/><path d="M10 21v-5h4v5"/>',
  crown: '<path d="M3 18h18"/><path d="M4 15l2-9 6 5 6-5 2 9z"/>',
  trophy: '<path d="M8 21h8"/><path d="M12 17v4"/><path d="M7 4h10v6a5 5 0 0 1-10 0z"/><path d="M7 6H4v2a3 3 0 0 0 3 3"/><path d="M17 6h3v2a3 3 0 0 1-3 3"/>',
  spark: '<path d="M12 3l2.2 6.8L21 12l-6.8 2.2L12 21l-2.2-6.8L3 12l6.8-2.2z"/>',
  watch: '<rect x="7" y="6" width="10" height="12" rx="3"/><path d="M9 6V3h6v3"/><path d="M9 18v3h6v-3"/><path d="M12 9v3l2 1"/>',
  shirt: '<path d="M8 4l4 2 4-2 4 3-2 4h-2v9H8v-9H6L4 7z"/>',
  gem: '<path d="M6 4h12l4 6-10 11L2 10z"/><path d="M2 10h20"/>',
  volume: '<path d="M11 5L6 9H3v6h3l5 4z"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/><path d="M18.5 6a8.5 8.5 0 0 1 0 12"/>',
  vibrate: '<rect x="8" y="4" width="8" height="16" rx="2"/><path d="M4 8v8"/><path d="M20 8v8"/>',
  download: '<path d="M12 4v11"/><path d="M7 11l5 5 5-5"/><path d="M4 20h16"/>',
  upload: '<path d="M12 16V5"/><path d="M7 9l5-5 5 5"/><path d="M4 20h16"/>',
  trash: '<path d="M4 7h16"/><path d="M9 7V4h6v3"/><path d="M6 7l1 13h10l1-13"/>',
  refresh: '<path d="M20 11a8 8 0 1 0 2 5.3"/><path d="M20 4v7h-7"/>',
  globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18"/><path d="M12 3a14 14 0 0 1 0 18"/><path d="M12 3a14 14 0 0 0 0 18"/>',
  palette: '<circle cx="12" cy="12" r="9"/><circle cx="9" cy="10" r="1.2" fill="currentColor" stroke="none"/><circle cx="14" cy="9" r="1.2" fill="currentColor" stroke="none"/><circle cx="15" cy="14" r="1.2" fill="currentColor" stroke="none"/>',
  alert: '<path d="M12 3L2 20h20z"/><path d="M12 10v4"/><circle cx="12" cy="17" r="1" fill="currentColor" stroke="none"/>',
  backspace: '<path d="M21 6H9l-6 6 6 6h12z"/><path d="M17 9l-5 6"/><path d="M12 9l5 6"/>',
  phone: '<rect x="6" y="2" width="12" height="20" rx="3"/><path d="M10 5h4"/><path d="M10 19h4"/>',
};

export function icon(name, size = 20, cls = '') {
  const path = ICON_PATHS[name] || ICON_PATHS.spark;
  return `<svg class="${cls}" width="${size}" height="${size}" viewBox="0 0 24 24" ${SVG_BASE} aria-hidden="true">${path}</svg>`;
}

export const APP_DEFS = [
  { id: 'bank', icon: 'bank', gradient: 'linear-gradient(135deg, #00e5c3, #0284c7)' },
  { id: 'stocks', icon: 'stocks', gradient: 'linear-gradient(135deg, #ff4d8d, #7c5cff)' },
  { id: 'news', icon: 'news', gradient: 'linear-gradient(135deg, #ff8a4c, #ff4d8d)' },
  { id: 'bazaar', icon: 'bazaar', gradient: 'linear-gradient(135deg, #fbbf24, #f97316)' },
  { id: 'assets', icon: 'assets', gradient: 'linear-gradient(135deg, #34d399, #059669)' },
  { id: 'profile', icon: 'profile', gradient: 'linear-gradient(135deg, #a855f7, #ec4899)' },
  { id: 'settings', icon: 'settings', gradient: 'linear-gradient(135deg, #64748b, #334155)' },
];

export function companyLogoSvg(company) {
  const c1 = company.color;
  const c2 = company.accent;
  const shapes = {
    chevron: `<path d="M6 16l6-8 6 8" stroke="${c1}" stroke-width="2.4" fill="none" stroke-linecap="round"/><path d="M9 19l3-4 3 4" stroke="${c2}" stroke-width="2" fill="none" stroke-linecap="round"/>`,
    sun: `<circle cx="12" cy="12" r="4.5" fill="${c1}"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1" stroke="${c2}" stroke-width="2" stroke-linecap="round"/>`,
    box: `<path d="M12 3l8 4.5v9L12 21l-8-4.5v-9z" stroke="${c1}" stroke-width="2" fill="none"/><path d="M12 12l8-4.5M12 12v9M12 12L4 7.5" stroke="${c2}" stroke-width="1.8"/>`,
    wave: `<path d="M4 15c2-5 5-5 8 0s6 5 8 0" stroke="${c1}" stroke-width="2.4" fill="none" stroke-linecap="round"/><path d="M4 10c2-4 5-4 8 0s6 4 8 0" stroke="${c2}" stroke-width="1.8" fill="none" stroke-linecap="round"/>`,
    helix: `<path d="M7 4c0 6 10 10 10 16" stroke="${c1}" stroke-width="2.2" fill="none" stroke-linecap="round"/><path d="M17 4c0 6-10 10-10 16" stroke="${c2}" stroke-width="2.2" fill="none" stroke-linecap="round"/>`,
    shield: `<path d="M12 3l7 3v6c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9V6z" stroke="${c1}" stroke-width="2" fill="none"/><circle cx="12" cy="11" r="2.2" fill="${c2}"/>`,
    anchor: `<circle cx="12" cy="6" r="2" stroke="${c2}" stroke-width="2" fill="none"/><path d="M12 8v12M7 11h10M6 15c0 3 2.7 5 6 5s6-2 6-5" stroke="${c1}" stroke-width="2" fill="none" stroke-linecap="round"/>`,
    palm: `<path d="M12 20v-8" stroke="${c2}" stroke-width="2.2" stroke-linecap="round"/><path d="M12 12c-3-4-7-3-8-1M12 12c3-4 7-3 8-1M12 12c-2-5 1-8 4-7" stroke="${c1}" stroke-width="2" fill="none" stroke-linecap="round"/>`,
    bolt: `<path d="M13 3L5 14h6l-1 7 9-11h-6z" fill="${c1}" stroke="${c2}" stroke-width="1.2" stroke-linejoin="round"/>`,
    wing: `<path d="M3 16l9-10 9 4-6 3 4 4-7-1z" fill="none" stroke="${c1}" stroke-width="2" stroke-linejoin="round"/>`,
    pulse: `<path d="M3 12h4l2.5-6 4 12 2.5-6H21" stroke="${c1}" stroke-width="2.2" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`,
    crystal: `<path d="M12 3l7 6-7 12-7-12z" stroke="${c1}" stroke-width="2" fill="none"/><path d="M5 9h14" stroke="${c2}" stroke-width="1.6"/>`,
  };
  return `<svg width="26" height="26" viewBox="0 0 24 24" aria-hidden="true">${shapes[company.logoShape] || shapes.crystal}</svg>`;
}

export function itemArtworkSvg(item, size = 48) {
  const [c1, c2] = item.art?.colors || ['#ff4d8d', '#00e5c3'];
  const type = item.art?.type || item.category;
  let glyph = '';

  if (type === 'vehicle') {
    const s = item.art?.shape;
    if (s === 'jet') {
      glyph = `<path d="M12 3l3 7 6 3v2l-6-1v4l2 2v1l-5-1-5 1v-1l2-2v-4l-6 1v-2l6-3z" fill="${c1}" stroke="#fff" stroke-width="1.2"/>`;
    } else if (s === 'heli') {
      glyph = `<path d="M4 7h16M12 7v4M7 11h9l3 3v3H6v-3zM5 19h14" stroke="#fff" stroke-width="1.7" fill="${c1}" stroke-linecap="round"/>`;
    } else if (s === 'boat') {
      glyph = `<path d="M3 15l3-5h12l3 5-9 3z" fill="${c1}" stroke="#fff" stroke-width="1.5"/><path d="M4 20c3-1.5 6 1.5 9 0s5 1.5 7 0" stroke="${c2}" stroke-width="1.6" fill="none"/>`;
    } else {
      glyph = `<path d="M3 14l3-5h11l4 4v3H3z" fill="${c1}" stroke="#fff" stroke-width="1.4"/><circle cx="7.5" cy="17" r="2.2" fill="#090b14" stroke="#fff" stroke-width="1.4"/><circle cx="17" cy="17" r="2.2" fill="#090b14" stroke="#fff" stroke-width="1.4"/>`;
    }
  } else if (type === 'property') {
    const s = item.art?.shape;
    if (s === 'island') {
      glyph = `<path d="M3 17c4-3 14-3 18 0" stroke="#34d399" stroke-width="3" fill="none"/><path d="M12 15V9M12 9c-2.5-3-5.5-2-6.5 0M12 9c2.5-3 5.5-2 6.5 0" stroke="${c2}" stroke-width="1.8" fill="none" stroke-linecap="round"/>`;
    } else {
      glyph = `<rect x="5" y="4" width="14" height="16" rx="2" fill="${c1}" fill-opacity="0.35" stroke="#fff" stroke-width="1.6"/><path d="M9 8h2M13 8h2M9 12h2M13 12h2M10 20v-4h4v4" stroke="#fff" stroke-width="1.6"/>`;
    }
  } else if (type === 'legacy') {
    glyph = `<path d="M12 3l2.6 5.4 6 .8-4.3 4.2 1 6-5.3-2.8L6.7 19.4l1-6L3.4 9.2l6-.8z" fill="${c1}" stroke="#fff" stroke-width="1.4"/>`;
  } else if (type === 'wardrobe') {
    const s = item.art?.shape;
    if (s === 'watch') glyph = ICON_PATHS.watch;
    else if (s === 'chain' || s === 'ring') glyph = ICON_PATHS.gem;
    else glyph = ICON_PATHS.shirt;
    return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" ${SVG_BASE} style="color:#fff" aria-hidden="true">${glyph}</svg>`;
  } else {
    const iconName = item.art?.icon || (type === 'theme' ? 'palette' : type === 'wallpaper' ? 'spark' : 'volume');
    return icon(iconName, size, '');
  }

  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" aria-hidden="true">${glyph}</svg>`;
}

export function illustrationSvg(kind) {
  if (kind === 'no_cash') {
    return `<svg width="96" height="96" viewBox="0 0 96 96" fill="none" aria-hidden="true">
      <circle cx="48" cy="48" r="40" fill="rgba(255,92,119,0.14)" stroke="rgba(255,92,119,0.5)" stroke-width="2"/>
      <rect x="24" y="34" width="48" height="30" rx="6" stroke="#ff5c77" stroke-width="2.5"/>
      <circle cx="48" cy="49" r="6" stroke="#ff8a4c" stroke-width="2.5"/>
      <path d="M30 28l36 42" stroke="#ff5c77" stroke-width="3" stroke-linecap="round"/>
    </svg>`;
  }
  if (kind === 'error') {
    return `<svg width="96" height="96" viewBox="0 0 96 96" fill="none" aria-hidden="true">
      <circle cx="48" cy="48" r="40" fill="rgba(255,184,77,0.14)" stroke="rgba(255,184,77,0.5)" stroke-width="2"/>
      <path d="M48 24L22 68h52z" stroke="#ffb84d" stroke-width="2.5" stroke-linejoin="round"/>
      <path d="M48 40v14" stroke="#ffb84d" stroke-width="3" stroke-linecap="round"/>
      <circle cx="48" cy="61" r="2.2" fill="#ffb84d"/>
    </svg>`;
  }
  if (kind === 'loading') {
    return `<svg width="96" height="96" viewBox="0 0 96 96" fill="none" aria-hidden="true">
      <circle cx="48" cy="48" r="38" stroke="rgba(255,255,255,0.14)" stroke-width="4"/>
      <path d="M48 10a38 38 0 0 1 38 38" stroke="#00e5c3" stroke-width="4" stroke-linecap="round"/>
      <path d="M30 56l12-12 8 6 16-18" stroke="#ff4d8d" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>
    </svg>`;
  }
  return `<svg width="96" height="96" viewBox="0 0 96 96" fill="none" aria-hidden="true">
    <circle cx="48" cy="48" r="40" fill="rgba(124,92,255,0.14)" stroke="rgba(124,92,255,0.4)" stroke-width="2"/>
    <rect x="28" y="28" width="40" height="40" rx="10" stroke="#7c5cff" stroke-width="2.5"/>
    <path d="M36 44h24M36 54h14" stroke="#00e5c3" stroke-width="2.5" stroke-linecap="round"/>
  </svg>`;
}
