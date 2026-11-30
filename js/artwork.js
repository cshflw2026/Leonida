// Bespoke multi-layered SVG artwork library: unique custom illustration for every single catalog item (53 items)
// Zero external images or network requests; lightweight and crisp at any DPI.

function sceneWrap(gid, bg1, bg2, accent, inner, size, view = '0 0 64 64') {
  return `<svg width="${size}" height="${size}" viewBox="${view}" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
    <defs>
      <linearGradient id="bg-${gid}" x1="0" y1="0" x2="64" y2="64" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stop-color="${bg1}" stop-opacity="0.42"/>
        <stop offset="100%" stop-color="${bg2}" stop-opacity="0.92"/>
      </linearGradient>
      <radialGradient id="glow-${gid}" cx="50%" cy="42%" r="54%">
        <stop offset="0%" stop-color="${accent}" stop-opacity="0.42"/>
        <stop offset="100%" stop-color="${accent}" stop-opacity="0"/>
      </radialGradient>
      <linearGradient id="rim-${gid}" x1="0" y1="0" x2="0" y2="64" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stop-color="#ffffff" stop-opacity="0.28"/>
        <stop offset="45%" stop-color="#ffffff" stop-opacity="0"/>
      </linearGradient>
    </defs>
    <rect x="0" y="0" width="64" height="64" rx="14" fill="url(#bg-${gid})"/>
    <circle cx="32" cy="27" r="24" fill="url(#glow-${gid})"/>
    <rect x="0.75" y="0.75" width="62.5" height="62.5" rx="13.25" stroke="url(#rim-${gid})" stroke-width="1.2"/>
    ${inner}
  </svg>`;
}

function drawVehicleArtwork(item, gid, c1, c2) {
  const floor = `<ellipse cx="32" cy="49" rx="22" ry="3.5" fill="#000" fill-opacity="0.48"/>
    <path d="M8 51h48" stroke="${c1}" stroke-opacity="0.25" stroke-width="1" stroke-linecap="round"/>`;

  switch (item.id) {
    case 'veh-kuro-compact':
      // Dinka Blista Kanjo — boxy JDM hot hatch with wing & alloy wheels
      return floor + `
        <path d="M12 36l4-11h17l7 6 10 3v8H12z" fill="${c1}" stroke="#f8fafc" stroke-width="1.5" stroke-linejoin="round"/>
        <path d="M11 25h6l-1.5 3h-4.5z" fill="#0f172a" stroke="#f8fafc" stroke-width="1.2"/>
        <path d="M18 27h12l5 4H18z" fill="#0b1324" stroke="#93c5fd" stroke-width="1"/>
        <path d="M13 38h36" stroke="#f8fafc" stroke-opacity="0.55" stroke-width="1.2"/>
        <circle cx="20" cy="43" r="5" fill="#090b14" stroke="#e2e8f0" stroke-width="1.8"/>
        <circle cx="20" cy="43" r="1.8" fill="${c1}"/>
        <circle cx="44" cy="43" r="5" fill="#090b14" stroke="#e2e8f0" stroke-width="1.8"/>
        <circle cx="44" cy="43" r="1.8" fill="${c1}"/>
        <circle cx="49" cy="36" r="1.5" fill="#fef08a"/>`;

    case 'veh-solaris-coupe':
      // Vapid Ganado — sleek fastback sport coupe
      return floor + `
        <path d="M9 39l5-8 9-6h16l8 7 8 2.5v6.5H9z" fill="${c1}" stroke="#fff" stroke-width="1.5" stroke-linejoin="round"/>
        <path d="M22 27h14l6 5H19z" fill="#090d16" stroke="#fbcfe8" stroke-width="1"/>
        <path d="M12 37l18-1 22 1" stroke="#fff" stroke-opacity="0.45" stroke-width="1.2"/>
        <circle cx="20" cy="42" r="5" fill="#090b14" stroke="#f8fafc" stroke-width="1.8"/>
        <circle cx="20" cy="42" r="2" fill="${c1}"/>
        <circle cx="45" cy="42" r="5" fill="#090b14" stroke="#f8fafc" stroke-width="1.8"/>
        <circle cx="45" cy="42" r="2" fill="${c1}"/>
        <rect x="52" y="36" width="3" height="2" rx="1" fill="#fde047"/>`;

    case 'veh-sandstorm-buggy':
      // BF Injection — open roll-cage dune buggy with roof lightbar & big tires
      return floor + `
        <path d="M16 38l5-12h15l7 7 8 4v3H16z" fill="${c1}" stroke="#fff" stroke-width="1.4" stroke-linejoin="round"/>
        <path d="M22 26l4-5h9l4 5" stroke="#fde68a" stroke-width="1.8" stroke-linecap="round"/>
        <circle cx="29" cy="20" r="1.6" fill="#fef08a"/>
        <circle cx="33" cy="20" r="1.6" fill="#fef08a"/>
        <circle cx="19" cy="42" r="6.2" fill="#090b14" stroke="#e2e8f0" stroke-width="2"/>
        <circle cx="19" cy="42" r="2.2" fill="${c1}"/>
        <circle cx="45" cy="43" r="5.4" fill="#090b14" stroke="#e2e8f0" stroke-width="2"/>
        <circle cx="45" cy="43" r="2" fill="${c1}"/>`;

    case 'veh-bravura-v8':
      // '72 Declasse Tulip — classic Vice muscle with blower & racing stripes
      return floor + `
        <path d="M9 36h44l2 6H8z" fill="${c1}" stroke="#fff" stroke-width="1.5" stroke-linejoin="round"/>
        <path d="M17 36l5-9h15l6 9" fill="${c1}" stroke="#fff" stroke-width="1.5" stroke-linejoin="round"/>
        <rect x="41" y="31" width="6" height="4" rx="1" fill="#cbd5e1" stroke="#fff" stroke-width="1"/>
        <path d="M22 29h13l4 5H20z" fill="#090d16"/>
        <path d="M9 39h46" stroke="#f8fafc" stroke-width="1.8"/>
        <circle cx="19" cy="43" r="5.2" fill="#090b14" stroke="#f8fafc" stroke-width="1.8"/>
        <circle cx="19" cy="43" r="2" fill="#cbd5e1"/>
        <circle cx="45" cy="43" r="5.2" fill="#090b14" stroke="#f8fafc" stroke-width="1.8"/>
        <circle cx="45" cy="43" r="2" fill="#cbd5e1"/>`;

    case 'veh-veltrix-e-gt':
      // Bravado Buffalo STX — modern widebody performance sedan
      return floor + `
        <path d="M8 38l5-6 9-6h18l8 6 7 3v6H8z" fill="${c1}" stroke="#fff" stroke-width="1.5" stroke-linejoin="round"/>
        <path d="M20 28h17l6 5H17z" fill="#090b14" stroke="#67e8f9" stroke-width="1"/>
        <path d="M10 38h44" stroke="#090b14" stroke-width="1.4"/>
        <path d="M51 35h4" stroke="#22d3ee" stroke-width="2" stroke-linecap="round"/>
        <circle cx="19" cy="42" r="5" fill="#090b14" stroke="#fff" stroke-width="1.8"/>
        <circle cx="19" cy="42" r="2" fill="#22d3ee"/>
        <circle cx="45" cy="42" r="5" fill="#090b14" stroke="#fff" stroke-width="1.8"/>
        <circle cx="45" cy="42" r="2" fill="#22d3ee"/>`;

    case 'veh-kodiak-6x6':
      // Vapid Stanier 6x6 Custom — lifted 3-axle beast
      return floor + `
        <path d="M9 32h16v-8h14l6 8h10v8H9z" fill="${c1}" stroke="#fff" stroke-width="1.5" stroke-linejoin="round"/>
        <path d="M27 26h10l4 5H27z" fill="#090d16"/>
        <path d="M25 22h11" stroke="#fbbf24" stroke-width="2" stroke-linecap="round"/>
        <circle cx="15" cy="42" r="4.8" fill="#090b14" stroke="#fff" stroke-width="1.7"/>
        <circle cx="27" cy="42" r="4.8" fill="#090b14" stroke="#fff" stroke-width="1.7"/>
        <circle cx="47" cy="42" r="4.8" fill="#090b14" stroke="#fff" stroke-width="1.7"/>`;

    case 'veh-valencia-spider':
      // Grotti Cheetah Classic — iconic 80s wedge supercar with side strakes
      return floor + `
        <path d="M8 40l10-10 14-5h11l6 7 7 4v5H8z" fill="${c1}" stroke="#fff" stroke-width="1.5" stroke-linejoin="round"/>
        <path d="M24 27h13l5 5H21z" fill="#090b14" stroke="#fda4af" stroke-width="1"/>
        <path d="M22 36h15M24 38.5h13" stroke="#fff" stroke-width="1.2" stroke-linecap="round"/>
        <circle cx="18" cy="42" r="5" fill="#090b14" stroke="#fff" stroke-width="1.8"/>
        <circle cx="18" cy="42" r="2" fill="${c2}"/>
        <circle cx="46" cy="42" r="5" fill="#090b14" stroke="#fff" stroke-width="1.8"/>
        <circle cx="46" cy="42" r="2" fill="${c2}"/>`;

    case 'veh-apex-stratos':
      // Truffade Thrax — hypercar with aero canopy & carbon rear wing
      return floor + `
        <path d="M9 39l7-7 11-7h12l8 6 9 4v5H9z" fill="${c1}" stroke="#fff" stroke-width="1.5" stroke-linejoin="round"/>
        <path d="M8 28h7l-2 4H9z" fill="#0f172a" stroke="${c2}" stroke-width="1.3"/>
        <path d="M24 27h13l5 5H20z" fill="#05070e" stroke="${c2}" stroke-width="1.2"/>
        <path d="M11 38h42" stroke="${c2}" stroke-width="1.5"/>
        <circle cx="19" cy="42" r="5.2" fill="#090b14" stroke="${c2}" stroke-width="1.8"/>
        <circle cx="46" cy="42" r="5.2" fill="#090b14" stroke="${c2}" stroke-width="1.8"/>`;

    case 'veh-aegis-monolith':
      // Declasse Cavalcade XL Armored — heavy tactical armored SUV
      return floor + `
        <path d="M9 39V26l4-4h26l8 7 8 3v8H9z" fill="${c1}" stroke="#fff" stroke-width="1.6" stroke-linejoin="round"/>
        <path d="M16 25h8v5h-8zM27 25h9l5 5H27z" fill="#090b14" stroke="#94a3b8" stroke-width="1"/>
        <path d="M53 33h3v6h-3" stroke="${c2}" stroke-width="1.8"/>
        <circle cx="19" cy="42" r="5.4" fill="#090b14" stroke="#fff" stroke-width="2"/>
        <circle cx="19" cy="42" r="2" fill="${c2}"/>
        <circle cx="46" cy="42" r="5.4" fill="#090b14" stroke="#fff" stroke-width="2"/>
        <circle cx="46" cy="42" r="2" fill="${c2}"/>`;

    case 'veh-maris-catamaran':
      // A1A Marine Catamaran 72 — sleek luxury yacht cutting Leonida waves
      return `
        <path d="M7 44c5-3 10 3 15 0s10 3 15 0 10 3 15 0 6 1 7 0" stroke="#00e5c3" stroke-width="2" stroke-linecap="round"/>
        <path d="M10 38l6-7h28l11 4-4 5H10z" fill="${c2}" stroke="#fff" stroke-width="1.5" stroke-linejoin="round"/>
        <path d="M19 31l5-7h14l5 7z" fill="${c1}" stroke="#fff" stroke-width="1.3"/>
        <path d="M26 24v-5l6 2" stroke="#fff" stroke-width="1.5" stroke-linecap="round"/>
        <path d="M21 35h22" stroke="${c1}" stroke-width="1.8" stroke-linecap="round"/>`;

    case 'veh-skylift-v9':
      // Buckingham Swift Deluxe — executive twin-turbine helicopter
      return `
        <path d="M10 18h44" stroke="#f8fafc" stroke-width="2.4" stroke-linecap="round"/>
        <path d="M32 18v7" stroke="#f8fafc" stroke-width="2.2"/>
        <path d="M10 34l10-3 6-6h13l8 6 2 5H23l-13-2z" fill="${c1}" stroke="#fff" stroke-width="1.5" stroke-linejoin="round"/>
        <path d="M34 27h7l4 5h-11z" fill="#090b14" stroke="#fde68a" stroke-width="1.1"/>
        <path d="M25 43h21M29 36v7M41 36v7" stroke="#e2e8f0" stroke-width="1.8" stroke-linecap="round"/>
        <circle cx="11" cy="34" r="3" stroke="#fff" stroke-width="1.4"/>`;

    case 'veh-airboat-swamp':
      // Grassrivers Swamp Fan Airboat — flat hull + twin stern turbine fan cage
      return `
        <path d="M8 46c6-2 12 2 18 0s12 2 18 0 6 1 12 0" stroke="${c1}" stroke-width="2" stroke-linecap="round"/>
        <path d="M12 40l8-6h26l8 5-3 4H12z" fill="${c2}" stroke="#fff" stroke-width="1.4" stroke-linejoin="round"/>
        <circle cx="19" cy="27" r="7" fill="#090b14" stroke="${c1}" stroke-width="2"/>
        <path d="M19 20v14M12 27h14" stroke="#f8fafc" stroke-width="1.4"/>
        <rect x="29" y="29" width="9" height="5" rx="1.5" fill="${c1}" stroke="#fff" stroke-width="1.1"/>`;

    case 'veh-vice-superbike':
      // Nagasaki Shinobi Vice Superbike — aggressive crouched sportbike
      return floor + `
        <path d="M18 41l10-12 14-3 7 8-7 5H18z" fill="${c1}" stroke="#fff" stroke-width="1.5" stroke-linejoin="round"/>
        <path d="M27 27l7-4 6 4" stroke="#38bdf8" stroke-width="1.5" stroke-linecap="round"/>
        <circle cx="17" cy="42" r="5.6" fill="#090b14" stroke="#f8fafc" stroke-width="2"/>
        <circle cx="17" cy="42" r="2.2" fill="${c1}"/>
        <circle cx="46" cy="42" r="5.6" fill="#090b14" stroke="#f8fafc" stroke-width="2"/>
        <circle cx="46" cy="42" r="2.2" fill="${c1}"/>
        <path d="M47 31l4 2" stroke="#fef08a" stroke-width="2" stroke-linecap="round"/>`;

    case 'veh-banshee-gt':
      // Bravado Banshee 900R GT — widebody twin-stripe roadster
      return floor + `
        <path d="M8 39l6-8 10-5h14l9 6 9 3v5H8z" fill="${c1}" stroke="#fff" stroke-width="1.5" stroke-linejoin="round"/>
        <path d="M23 27h12l5 5H20z" fill="#090d16" stroke="#bae6fd" stroke-width="1.1"/>
        <path d="M11 36h42" stroke="${c2}" stroke-width="2"/>
        <circle cx="19" cy="42" r="5.2" fill="#090b14" stroke="#fff" stroke-width="1.8"/>
        <circle cx="19" cy="42" r="2" fill="${c1}"/>
        <circle cx="45" cy="42" r="5.2" fill="#090b14" stroke="#fff" stroke-width="1.8"/>
        <circle cx="45" cy="42" r="2" fill="${c1}"/>`;

    case 'veh-enforcer-suv':
      // Armored Enforcer SUV — stealth matte armored chassis with orange-neon grille
      return floor + `
        <path d="M8 38l5-12h28l11 6 4 6H8z" fill="${c1}" stroke="#fff" stroke-width="1.6" stroke-linejoin="round"/>
        <path d="M17 28h19l6 5H15z" fill="#090d16" stroke="${c2}" stroke-width="1.2"/>
        <path d="M12 35h40" stroke="${c2}" stroke-width="2" stroke-linecap="round"/>
        <circle cx="19" cy="42" r="5.5" fill="#090b14" stroke="#fff" stroke-width="1.9"/>
        <circle cx="19" cy="42" r="2.2" fill="${c2}"/>
        <circle cx="45" cy="42" r="5.5" fill="#090b14" stroke="#fff" stroke-width="1.9"/>
        <circle cx="45" cy="42" r="2.2" fill="${c2}"/>`;

    case 'veh-zenith-jet':
    default:
      // Buckingham Private Jet — swept-wing VIP jet climbing through dusk
      return `
        <path d="M9 48c10-6 20-12 31-18" stroke="${c2}" stroke-opacity="0.45" stroke-width="2" stroke-dasharray="3 3" stroke-linecap="round"/>
        <path d="M11 36l17-5 7-13 5-1-3 14 14-4 4 2-14 6 6 12-5 1-8-11-15 4-4-5z" fill="${c1}" stroke="#fff" stroke-width="1.5" stroke-linejoin="round"/>
        <path d="M35 28l9-3" stroke="${c2}" stroke-width="2" stroke-linecap="round"/>`;
  }
}

function drawWardrobeArtwork(item, gid, c1, c2) {
  switch (item.id) {
    case 'outfit-linen-suit':
      // Binco White Linen Suit — crisp blazer + Vice cyan inner shirt
      return `
        <path d="M19 16l7 4h12l7-4 8 8-4 10-5-2v18H20V32l-5 2-4-10z" fill="#f8fafc" stroke="#cbd5e1" stroke-width="1.4" stroke-linejoin="round"/>
        <path d="M27 20l5 15 5-15z" fill="${c2}"/>
        <path d="M26 20l4 16M38 20l-4 16" stroke="#94a3b8" stroke-width="1.3"/>
        <rect x="36" y="31" width="5" height="2.2" rx="1" fill="${c2}"/>`;

    case 'outfit-velvet-jacket':
      // Bayside Neon Bomber — 80s neon pink/purple bomber jacket
      return `
        <path d="M20 15l6 4h12l6-4 9 9-4 10-5-2v17H20V32l-5 2-4-10z" fill="${c1}" stroke="#fff" stroke-width="1.4" stroke-linejoin="round"/>
        <path d="M26 19h12v30H26z" fill="${c2}" fill-opacity="0.5"/>
        <path d="M32 20v29" stroke="#fff" stroke-width="1.5" stroke-dasharray="2 2"/>
        <path d="M20 46h24" stroke="#f8fafc" stroke-width="2.4" stroke-linecap="round"/>`;

    case 'outfit-neon-phantom':
      // Neon Phantom Tactical Rig — midnight stealth armor coat with glowing cyan collar
      return `
        <path d="M18 15l7 4h14l7-4 8 9-4 10-5-2v18H19V32l-5 2-4-10z" fill="#0f172a" stroke="${c2}" stroke-width="1.6" stroke-linejoin="round"/>
        <path d="M25 20h14v24H25z" fill="${c1}" fill-opacity="0.45"/>
        <path d="M25 23l7 6 7-6M25 32h14" stroke="${c2}" stroke-width="1.8" stroke-linecap="round"/>
        <circle cx="32" cy="39" r="2.5" fill="${c2}"/>`;

    case 'outfit-silk-tuxedo':
      // Goodtime Gear Gold Tuxedo — midnight tailored tux with golden lapels & bow tie
      return `
        <path d="M19 16l7 4h12l7-4 8 8-4 10-5-2v18H20V32l-5 2-4-10z" fill="#0f172a" stroke="${c2}" stroke-width="1.5" stroke-linejoin="round"/>
        <path d="M27 20l5 14 5-14z" fill="#f8fafc"/>
        <path d="M25 20l5 15M39 20l-5 15" stroke="${c2}" stroke-width="2.2"/>
        <path d="M29 22l3 1.5 3-1.5v3l-3-1.5-3 1.5z" fill="${c2}"/>`;

    case 'watch-steel-diver':
      // iFruit Watch Ultra — rugged titanium square/cushion smart diver
      return `
        <rect x="25" y="10" width="14" height="10" rx="2" fill="#475569" stroke="#cbd5e1" stroke-width="1.3"/>
        <rect x="25" y="44" width="14" height="10" rx="2" fill="#475569" stroke="#cbd5e1" stroke-width="1.3"/>
        <rect x="19" y="18" width="26" height="28" rx="7" fill="#1e293b" stroke="#e2e8f0" stroke-width="2"/>
        <rect x="23" y="22" width="18" height="20" rx="4" fill="#061318" stroke="${c2}" stroke-width="1.4"/>
        <path d="M32 26v6l4 2" stroke="${c2}" stroke-width="2" stroke-linecap="round"/>
        <rect x="45" y="28" width="2.5" height="8" rx="1" fill="#fb923c"/>`;

    case 'watch-rose-tourbillon':
      // Crowex Chrono Rose — rose gold skeleton dial with gears
      return `
        <rect x="25" y="10" width="14" height="10" rx="2" fill="#7c2d12" stroke="${c1}" stroke-width="1.3"/>
        <rect x="25" y="44" width="14" height="10" rx="2" fill="#7c2d12" stroke="${c1}" stroke-width="1.3"/>
        <circle cx="32" cy="32" r="14" fill="#1c1117" stroke="${c1}" stroke-width="2.4"/>
        <circle cx="32" cy="32" r="10.5" stroke="${c2}" stroke-opacity="0.55" stroke-width="1"/>
        <circle cx="32" cy="36" r="3.5" stroke="${c1}" stroke-width="1.4"/>
        <path d="M32 25v7l5-2" stroke="#fff" stroke-width="1.8" stroke-linecap="round"/>`;

    case 'watch-diamond-perpetual':
      // Crowex Diamond Perpetual — iced platinum bezel with faceted gems
      return `
        <rect x="24" y="10" width="16" height="9" rx="2" fill="#cbd5e1" stroke="#fff" stroke-width="1.2"/>
        <rect x="24" y="45" width="16" height="9" rx="2" fill="#cbd5e1" stroke="#fff" stroke-width="1.2"/>
        <circle cx="32" cy="32" r="14.5" fill="#1e1b4b" stroke="#f8fafc" stroke-width="2.5"/>
        <circle cx="32" cy="32" r="11" stroke="${c2}" stroke-width="1.3" stroke-dasharray="2 2"/>
        <path d="M32 24v8l4.5 3" stroke="#fff" stroke-width="1.8" stroke-linecap="round"/>
        <path d="M44 16l1.5 3 3 1.5-3 1.5-1.5 3-1.5-3-3-1.5 3-1.5z" fill="#fff"/>`;

    case 'jewelry-cuban-link':
      // Boobie Ike Cuban Chain — thick interlocking gold Cuban links + pendant
      return `
        <path d="M17 16c0 16 6 22 15 22s15-6 15-22" stroke="${c1}" stroke-width="6" stroke-linecap="round"/>
        <path d="M17 16c0 16 6 22 15 22s15-6 15-22" stroke="#fef08a" stroke-width="2" stroke-dasharray="3 4" stroke-linecap="round"/>
        <path d="M32 37l6 7-6 8-6-8z" fill="${c1}" stroke="#fff" stroke-width="1.4" stroke-linejoin="round"/>
        <circle cx="32" cy="44" r="2" fill="#fff"/>`;

    case 'jewelry-emerald-signet':
      // Leonida Emerald Signet — gold signet ring with glowing emerald stone
      return `
        <ellipse cx="32" cy="36" rx="14" ry="11" stroke="${c1}" stroke-width="5"/>
        <ellipse cx="32" cy="36" rx="14" ry="11" stroke="#fef08a" stroke-width="1.2"/>
        <rect x="24" y="17" width="16" height="12" rx="3" fill="${c1}" stroke="#fff" stroke-width="1.3"/>
        <rect x="27" y="19.5" width="10" height="7" rx="1.5" fill="${c2}" stroke="#fff" stroke-width="1"/>
        <path d="M29 21l3 2-3 2" stroke="#fff" stroke-opacity="0.7" stroke-width="1"/>`;

    case 'jewelry-platinum-collar':
    default:
      // Real Dimez Platinum Collar — double-row diamond VVS iced choker
      return `
        <path d="M14 21c4 14 11 19 18 19s14-5 18-19" stroke="#e2e8f0" stroke-width="5.5" stroke-linecap="round"/>
        <path d="M16 20c4 11 10 15 16 15s12-4 16-15" stroke="${c2}" stroke-width="2" stroke-dasharray="2 3" stroke-linecap="round"/>
        <path d="M32 39l4 5-4 6-4-6z" fill="#fff" stroke="${c2}" stroke-width="1.4"/>
        <path d="M46 15l1.3 2.5 2.5 1.3-2.5 1.3L46 22.6l-1.3-2.5-2.5-1.3 2.5-1.3z" fill="#fff"/>`;
  }
}

function drawPropertyArtwork(item, gid, c1, c2) {
  switch (item.id) {
    case 'prop-bayview-studio':
      // Leonida Keys Motel Room — pastel keys motel strip & palm
      return `
        <path d="M10 49h44" stroke="#00e5c3" stroke-opacity="0.4" stroke-width="1.5"/>
        <rect x="13" y="28" width="38" height="21" rx="2" fill="${c2}" stroke="#fff" stroke-width="1.4"/>
        <path d="M11 28l4-6h34l4 6z" fill="${c1}" stroke="#fff" stroke-width="1.3"/>
        <rect x="18" y="35" width="7" height="14" fill="${c1}" fill-opacity="0.5" stroke="#fff" stroke-width="1.2"/>
        <rect x="29" y="34" width="7" height="6" fill="#fde047" stroke="#fff" stroke-width="1.1"/>
        <rect x="39" y="34" width="7" height="6" fill="#38bdf8" stroke="#fff" stroke-width="1.1"/>
        <rect x="22" y="14" width="20" height="6" rx="2" fill="#ff4d8d" stroke="#fff" stroke-width="1"/>`;

    case 'prop-wynwood-loft':
      // Tequesta Loft — industrial glass + rooftop deck
      return `
        <rect x="15" y="18" width="34" height="32" rx="2" fill="${c2}" stroke="#fff" stroke-width="1.4"/>
        <path d="M15 18h34M21 18v-4h22v4" stroke="${c1}" stroke-width="1.8" stroke-linecap="round"/>
        <rect x="20" y="23" width="10" height="10" fill="${c1}" fill-opacity="0.45" stroke="#fff" stroke-width="1.1"/>
        <rect x="34" y="23" width="10" height="10" fill="#fde047" fill-opacity="0.7" stroke="#fff" stroke-width="1.1"/>
        <rect x="20" y="37" width="24" height="8" fill="#38bdf8" fill-opacity="0.35" stroke="#fff" stroke-width="1.1"/>`;

    case 'prop-harbor-depot':
      // Alpha Mail Harbor Depot — cargo bay + crane + containers
      return `
        <path d="M10 49h44" stroke="#38bdf8" stroke-width="1.5"/>
        <path d="M12 49V29l20-8 20 8v20z" fill="${c2}" stroke="#fff" stroke-width="1.5" stroke-linejoin="round"/>
        <rect x="18" y="35" width="12" height="14" fill="${c1}" fill-opacity="0.45" stroke="#fff" stroke-width="1.2"/>
        <rect x="34" y="35" width="12" height="14" fill="${c1}" fill-opacity="0.25" stroke="#fff" stroke-width="1.2"/>
        <path d="M22 25h20" stroke="${c1}" stroke-width="2" stroke-linecap="round"/>`;

    case 'prop-ocean-boutique':
      // Stock 305 Ocean Beach — Vice Art-Deco storefront + awning
      return `
        <rect x="14" y="18" width="36" height="31" rx="4" fill="${c2}" stroke="#fff" stroke-width="1.5"/>
        <path d="M26 12h12v6H26z" fill="${c1}" stroke="#fff" stroke-width="1.2"/>
        <path d="M12 31h40l-2 5H14z" fill="${c1}" stroke="#fff" stroke-width="1.3"/>
        <rect x="19" y="37" width="11" height="12" fill="#f8fafc" fill-opacity="0.25" stroke="#fff" stroke-width="1.2"/>
        <rect x="34" y="37" width="11" height="12" fill="#fde047" fill-opacity="0.65" stroke="#fff" stroke-width="1.2"/>`;

    case 'prop-neon-lounge':
      // Jack of Hearts Club — glowing neon lounge + marquee
      return `
        <rect x="13" y="20" width="38" height="29" rx="3" fill="#180a29" stroke="${c1}" stroke-width="1.6"/>
        <path d="M32 11c2.5 0 4.5 2 4.5 4.2 0 3.2-4.5 5.8-4.5 5.8s-4.5-2.6-4.5-5.8C27.5 13 29.5 11 32 11z" fill="${c2}" stroke="#fff" stroke-width="1.2"/>
        <path d="M18 28h28M22 33h20" stroke="${c2}" stroke-width="1.8" stroke-linecap="round"/>
        <rect x="26" y="38" width="12" height="11" fill="${c1}" fill-opacity="0.55" stroke="#fff" stroke-width="1.2"/>`;

    case 'prop-marina-penthouse':
      // Starfish Island Penthouse — cantilevered glass sky-villa + pool
      return `
        <rect x="14" y="16" width="36" height="33" rx="3" fill="${c2}" stroke="#fff" stroke-width="1.4"/>
        <rect x="10" y="24" width="44" height="9" rx="2" fill="${c1}" fill-opacity="0.45" stroke="#fff" stroke-width="1.3"/>
        <rect x="18" y="36" width="28" height="4" rx="1.5" fill="#00e5c3"/>
        <path d="M18 19h28" stroke="#fde047" stroke-width="1.5" stroke-linecap="round"/>`;

    case 'prop-sunset-studios':
      // Only Raw Records Studio — soundstage + glowing EQ marquee
      return `
        <rect x="13" y="20" width="38" height="29" rx="3" fill="${c2}" stroke="#fff" stroke-width="1.5"/>
        <path d="M21 35v-7M26 35V24M31 35v-9M36 35V22M41 35v-6M45 35v-4" stroke="${c1}" stroke-width="2.4" stroke-linecap="round"/>
        <rect x="25" y="40" width="14" height="9" fill="#090b14" stroke="#fff" stroke-width="1.2"/>`;

    case 'prop-bayside-hotel':
      // Ocean Beach Grand Hotel — tall Art-Deco oceanfront spire
      return `
        <path d="M18 50V22l14-11 14 11v28z" fill="${c2}" stroke="#fff" stroke-width="1.5" stroke-linejoin="round"/>
        <path d="M32 7v4" stroke="${c1}" stroke-width="2.2" stroke-linecap="round"/>
        <path d="M24 26h4v4h-4zM36 26h4v4h-4zM24 34h4v4h-4zM36 34h4v4h-4z" fill="${c1}"/>
        <rect x="28" y="41" width="8" height="9" fill="#00e5c3" stroke="#fff" stroke-width="1.2"/>`;

    case 'prop-coral-golf-club':
      // Leaf Links Country Club — emerald green, flagstick & clubhouse
      return `
        <path d="M10 46c8-8 36-8 44 0z" fill="#10b981" stroke="#6ee7b7" stroke-width="1.4"/>
        <rect x="16" y="26" width="20" height="14" rx="2" fill="#f8fafc" fill-opacity="0.22" stroke="#fff" stroke-width="1.3"/>
        <path d="M14 26l12-6 12 6z" fill="${c1}" stroke="#fff" stroke-width="1.3"/>
        <path d="M44 43V18" stroke="#fff" stroke-width="1.6" stroke-linecap="round"/>
        <path d="M44 18l8 3.5-8 3.5z" fill="${c2}"/>`;

    case 'prop-gellhorn-pawn':
      // Uncle Jack's Pawn & Loan — Port Gellhorn neon pawn sign & barred storefront
      return `
        <rect x="14" y="21" width="36" height="28" rx="2" fill="${c2}" stroke="#fff" stroke-width="1.5"/>
        <rect x="18" y="12" width="28" height="7" rx="2" fill="${c1}" stroke="#fff" stroke-width="1.2"/>
        <circle cx="24" cy="15.5" r="1.8" fill="#fde047"/>
        <circle cx="32" cy="15.5" r="1.8" fill="#fde047"/>
        <circle cx="40" cy="15.5" r="1.8" fill="#fde047"/>
        <rect x="19" y="31" width="11" height="10" fill="#fde047" fill-opacity="0.35" stroke="#fff" stroke-width="1.1"/>
        <rect x="35" y="33" width="9" height="16" fill="${c1}" fill-opacity="0.5" stroke="#fff" stroke-width="1.2"/>`;

    case 'prop-grassrivers-lab':
      // Grassrivers Airboat Marina — stilt shack on swamp dock + reeds
      return `
        <path d="M9 47h46M16 47v-6M48 47v-6" stroke="#34d399" stroke-width="2" stroke-linecap="round"/>
        <rect x="16" y="25" width="32" height="16" rx="2" fill="${c2}" stroke="#fff" stroke-width="1.4"/>
        <path d="M13 25l19-9 19 9z" fill="${c1}" stroke="#fff" stroke-width="1.4" stroke-linejoin="round"/>
        <rect x="27" y="31" width="10" height="10" fill="#fde047" fill-opacity="0.55" stroke="#fff" stroke-width="1.1"/>`;

    case 'prop-gellhorn-carwash':
      // Hands-Free Car Wash — neon wash arch + foam bubbles
      return `
        <path d="M10 49h44" stroke="${c1}" stroke-width="2" stroke-linecap="round"/>
        <path d="M16 49V23a5 5 0 0 1 5-5h22a5 5 0 0 1 5 5v26" stroke="#fff" stroke-width="2" fill="${c2}" fill-opacity="0.7"/>
        <path d="M22 25h20" stroke="${c1}" stroke-width="3" stroke-linecap="round"/>
        <circle cx="25" cy="35" r="3" fill="#bae6fd"/>
        <circle cx="33" cy="39" r="3.5" fill="#fff"/>
        <circle cx="39" cy="33" r="2.5" fill="${c1}"/>`;

    case 'prop-cryptorig-farm':
      // Vice Port Underground GPU Rig — stacked neon server blades & cooler
      return `
        <rect x="14" y="14" width="36" height="36" rx="3" fill="${c2}" stroke="${c1}" stroke-width="1.6"/>
        <rect x="19" y="19" width="26" height="6" rx="1.5" fill="#090b14" stroke="#fff" stroke-width="1.1"/>
        <rect x="19" y="29" width="26" height="6" rx="1.5" fill="#090b14" stroke="#fff" stroke-width="1.1"/>
        <rect x="19" y="39" width="26" height="6" rx="1.5" fill="#090b14" stroke="#fff" stroke-width="1.1"/>
        <circle cx="23" cy="22" r="1.4" fill="${c1}"/>
        <circle cx="23" cy="32" r="1.4" fill="#a855f7"/>
        <circle cx="23" cy="42" r="1.4" fill="#fbbf24"/>`;

    case 'prop-key-coral-island':
    default:
      // Key Lento Private Island — coral atoll, villa, palms & turquoise water
      return `
        <path d="M8 46c6-3 12 2 18 0s12 2 18 0 8 1 12 0" stroke="#00e5c3" stroke-width="2" stroke-linecap="round"/>
        <path d="M12 42c6-9 34-9 40 0z" fill="#fbbf24" fill-opacity="0.45" stroke="#fde68a" stroke-width="1.4"/>
        <rect x="24" y="28" width="16" height="10" rx="2" fill="#f8fafc" fill-opacity="0.3" stroke="#fff" stroke-width="1.3"/>
        <path d="M18 39V25M18 25c-3-3-6-2-7 0M18 25c3-3 6-2 7 0" stroke="#34d399" stroke-width="1.8" stroke-linecap="round"/>`;
  }
}

function drawLegacyArtwork(item, gid, c1, c2) {
  switch (item.id) {
    case 'legacy-solstice-yacht':
      // Brian's Boat Works Mega-Yacht — triple-deck gold & teal superyacht
      return `
        <path d="M7 46c6-3 11 3 17 0s11 3 17 0 11 3 16 0" stroke="${c2}" stroke-width="2" stroke-linecap="round"/>
        <path d="M9 40l8-7h34l6 4-4 5H9z" fill="#f8fafc" stroke="${c1}" stroke-width="1.5" stroke-linejoin="round"/>
        <path d="M18 33l5-6h20l5 6z" fill="${c1}" stroke="#fff" stroke-width="1.3"/>
        <path d="M24 27l3-5h11l3 5z" fill="${c2}" stroke="#fff" stroke-width="1.2"/>
        <path d="M32 22v-5" stroke="#fff" stroke-width="1.6" stroke-linecap="round"/>`;

    case 'legacy-skyline-tower':
      // Rialto Islands Tower — Vice supertall spire piercing golden clouds
      return `
        <path d="M32 7v8" stroke="${c2}" stroke-width="2" stroke-linecap="round"/>
        <path d="M23 52l4-37h10l4 37z" fill="${c1}" fill-opacity="0.35" stroke="#fff" stroke-width="1.5"/>
        <path d="M29 15v37M35 15v37M25 27h14M24 37h16" stroke="${c2}" stroke-width="1.3"/>
        <path d="M13 46c5-3 10-3 15 0M38 42c5-3 10-3 14 0" stroke="#fff" stroke-opacity="0.5" stroke-width="1.8" stroke-linecap="round"/>`;

    case 'legacy-neon-vault-gold':
      // Sovereign Bullion Vault — stacked neon-lit gold bars inside open vault ring
      return `
        <circle cx="32" cy="32" r="19" fill="#090b14" stroke="${c1}" stroke-width="2.2"/>
        <path d="M17 42l4-8h22l4 8z" fill="${c1}" stroke="#fff" stroke-width="1.3" stroke-linejoin="round"/>
        <path d="M21 34l3-7h16l3 7z" fill="#fde047" stroke="#fff" stroke-width="1.3" stroke-linejoin="round"/>
        <path d="M25 27l2-6h10l2 6z" fill="${c2}" stroke="#fff" stroke-width="1.2" stroke-linejoin="round"/>`;

    case 'legacy-orbital-port':
    default:
      // VCIA & Mile Zero Private Complex — aerospace launch gantry & shuttle
      return `
        <path d="M12 50h40" stroke="${c2}" stroke-width="1.8" stroke-linecap="round"/>
        <path d="M18 50V18l4-4v36" stroke="#cbd5e1" stroke-width="1.5"/>
        <path d="M36 14l6 14v16H30V28z" fill="#f8fafc" stroke="${c1}" stroke-width="1.4" stroke-linejoin="round"/>
        <path d="M28 42l4-6h8l4 6z" fill="${c2}"/>
        <circle cx="36" cy="26" r="2.5" fill="${c1}"/>`;
  }
}

function drawUpgradeArtwork(item, gid, c1, c2) {
  if (item.subcategory === 'theme') {
    const bg3 = item.art?.colors?.[2] || '#090b14';
    return `
      <rect x="20" y="10" width="24" height="44" rx="5" fill="${bg3}" stroke="#fff" stroke-width="1.6"/>
      <rect x="28" y="13" width="8" height="2" rx="1" fill="#fff" fill-opacity="0.5"/>
      <rect x="24" y="19" width="16" height="10" rx="2.5" fill="${c1}"/>
      <rect x="24" y="32" width="7" height="7" rx="2" fill="${c2}"/>
      <rect x="33" y="32" width="7" height="7" rx="2" fill="${c1}" fill-opacity="0.6"/>
      <rect x="24" y="43" width="16" height="3" rx="1.5" fill="#fff" fill-opacity="0.35"/>`;
  }

  if (item.subcategory === 'wallpaper') {
    const bg3 = item.art?.colors?.[2] || '#090b14';
    if (item.id === 'wall-palm-dusk') {
      return `
        <rect x="14" y="12" width="36" height="40" rx="6" fill="${bg3}" stroke="#fff" stroke-width="1.5"/>
        <circle cx="32" cy="28" r="9" fill="${c2}"/>
        <path d="M14 38h36v8a6 6 0 0 1-6 6H20a6 6 0 0 1-6-6z" fill="${c1}" fill-opacity="0.4"/>
        <path d="M27 44V28M27 28c-4-3-7-2-8 1M27 28c4-3 7-2 8 1" stroke="#090b14" stroke-width="2" stroke-linecap="round"/>`;
    }
    if (item.id === 'wall-ocean-pulse') {
      return `
        <rect x="14" y="12" width="36" height="40" rx="6" fill="${bg3}" stroke="#fff" stroke-width="1.5"/>
        <path d="M16 32c5-6 11-6 16 0s11 6 16 0" stroke="${c1}" stroke-width="2.4" stroke-linecap="round"/>
        <path d="M16 40c5-5 11-5 16 0s11 5 16 0" stroke="${c2}" stroke-width="2" stroke-linecap="round"/>
        <circle cx="38" cy="21" r="4" fill="${c1}"/>`;
    }
    return `
      <rect x="14" y="12" width="36" height="40" rx="6" fill="${bg3}" stroke="${c1}" stroke-width="1.5"/>
      <path d="M16 28h32M16 36h32M26 20l-6 26M38 20l6 26" stroke="${c1}" stroke-opacity="0.7" stroke-width="1.3"/>
      <circle cx="32" cy="24" r="5" fill="${c2}"/>`;
  }

  if (item.subcategory === 'ringtone') {
    return `
      <circle cx="32" cy="32" r="18" fill="#090b14" stroke="${c1}" stroke-width="1.8"/>
      <path d="M21 34v-4M26 38V26M32 42V22M38 38V26M43 34v-4" stroke="${c2}" stroke-width="2.6" stroke-linecap="round"/>`;
  }

  // Perks (Watchlist, Broker Licenses, Analyst Terminal, News Wire, Insider Contact)
  if (item.perk?.type === 'watchlist') {
    const count = item.perk.slots === 12 ? 3 : 2;
    return `
      <rect x="14" y="16" width="36" height="32" rx="5" fill="#090b14" stroke="${c1}" stroke-width="1.6"/>
      <path d="M22 25l1.6 3.2 3.5.5-2.5 2.5.6 3.5-3.2-1.7-3.2 1.7.6-3.5-2.5-2.5 3.5-.5z" fill="${c2}"/>
      <path d="M31 27h13M31 33h10M21 40h23" stroke="#fff" stroke-width="1.8" stroke-linecap="round"/>
      ${count === 3 ? `<circle cx="44" cy="18" r="5" fill="${c2}"/><path d="M44 15.5v5M41.5 18h5" stroke="#090b14" stroke-width="1.5" stroke-linecap="round"/>` : ''}`;
  }

  if (item.perk?.type === 'broker_fee') {
    return `
      <path d="M32 12l16 6v12c0 10-6.8 17.5-16 21-9.2-3.5-16-11-16-21V18z" fill="#090b14" stroke="${c1}" stroke-width="2"/>
      <path d="M32 17l11 4.2v8.8c0 7-4.5 12.2-11 15-6.5-2.8-11-8-11-15v-8.8z" fill="${c2}" fill-opacity="0.28"/>
      <path d="M27 32l3.5 3.5 7-8" stroke="#fff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>`;
  }

  if (item.perk?.type === 'analyst_terminal') {
    return `
      <rect x="13" y="16" width="38" height="28" rx="4" fill="#090b14" stroke="${c1}" stroke-width="1.8"/>
      <path d="M18 37l6-7 5 3 8-10 6 4" stroke="${c1}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>
      <path d="M18 31h25" stroke="#ffb84d" stroke-width="1.4" stroke-dasharray="3 3"/>
      <path d="M26 48h12" stroke="#fff" stroke-width="2" stroke-linecap="round"/>`;
  }

  if (item.perk?.type === 'newswire') {
    const lvl = item.perk.level || 1;
    return `
      <rect x="14" y="17" width="36" height="30" rx="4" fill="#090b14" stroke="${c1}" stroke-width="1.8"/>
      <path d="M20 25h14M20 31h22M20 37h16" stroke="#fff" stroke-width="2" stroke-linecap="round"/>
      <circle cx="44" cy="23" r="4.5" fill="${c2}"/>
      ${lvl >= 2 ? `<path d="M38 14c5 0 9 4 9 9" stroke="${c1}" stroke-width="1.6" stroke-linecap="round"/>` : ''}
      ${lvl >= 3 ? `<path d="M38 10c7.5 0 13 5.5 13 13" stroke="${c2}" stroke-width="1.6" stroke-linecap="round"/>` : ''}`;
  }

  if (item.subcategory === 'heist_gear') {
    switch (item.id) {
      case 'gear-thermal-drill':
        return `
          <path d="M15 26h20v11H15z" fill="#090b14" stroke="${c1}" stroke-width="1.8"/>
          <path d="M35 30h14l4 1.5-4 1.5H35z" fill="${c2}" stroke="#fff" stroke-width="1.2"/>
          <path d="M20 37v11h6V37" fill="${c1}" stroke="#fff" stroke-width="1.3"/>
          <circle cx="51" cy="31.5" r="2.2" fill="#fef08a"/>`;
      case 'gear-emp-jammer':
        return `
          <rect x="18" y="22" width="28" height="24" rx="4" fill="#090b14" stroke="${c1}" stroke-width="1.8"/>
          <path d="M26 22v-8M38 22v-10" stroke="#fff" stroke-width="2" stroke-linecap="round"/>
          <path d="M25 34c2-4 5-4 7 0s5 4 7 0" stroke="${c2}" stroke-width="2.2" stroke-linecap="round"/>`;
      case 'gear-signal-decryptor':
        return `
          <rect x="19" y="13" width="26" height="38" rx="4" fill="#090b14" stroke="${c1}" stroke-width="1.8"/>
          <rect x="23" y="18" width="18" height="14" rx="2" fill="${c1}" fill-opacity="0.28" stroke="${c2}" stroke-width="1.2"/>
          <path d="M26 25l4 4 6-7" stroke="#fff" stroke-width="2" stroke-linecap="round"/>
          <path d="M24 38h16M24 43h11" stroke="${c2}" stroke-width="2" stroke-linecap="round"/>`;
      case 'gear-kevlar-vest':
        return `
          <path d="M21 15h7l4 5 4-5h7l3 10-4 2v21H22V27l-4-2z" fill="#1e293b" stroke="${c1}" stroke-width="1.8" stroke-linejoin="round"/>
          <rect x="26" y="27" width="12" height="14" rx="2" fill="${c2}" fill-opacity="0.35" stroke="${c2}" stroke-width="1.3"/>`;
      case 'gear-neon-rig':
        return `
          <rect x="17" y="16" width="30" height="32" rx="5" fill="#090b14" stroke="${c1}" stroke-width="1.8"/>
          <path d="M23 24h18M23 32h18M23 40h12" stroke="${c2}" stroke-width="2.2" stroke-linecap="round"/>
          <circle cx="41" cy="40" r="3" fill="${c1}"/>`;
      case 'gear-recon-drone':
      default:
        return `
          <path d="M17 20l30 24M47 20L17 44" stroke="#cbd5e1" stroke-width="2.2" stroke-linecap="round"/>
          <circle cx="17" cy="20" r="5" stroke="${c1}" stroke-width="1.6"/>
          <circle cx="47" cy="20" r="5" stroke="${c1}" stroke-width="1.6"/>
          <circle cx="17" cy="44" r="5" stroke="${c2}" stroke-width="1.6"/>
          <circle cx="47" cy="44" r="5" stroke="${c2}" stroke-width="1.6"/>
          <rect x="26" y="27" width="12" height="10" rx="3" fill="${c1}" stroke="#fff" stroke-width="1.4"/>`;
    }
  }

  // Insider contact (Cal Hampton)
  return `
    <circle cx="32" cy="32" r="17" fill="#090b14" stroke="${c1}" stroke-width="1.6"/>
    <path d="M18 32s5.5-9 14-9 14 9 14 9-5.5 9-14 9-14-9-14-9z" stroke="${c2}" stroke-width="2"/>
    <circle cx="32" cy="32" r="4" fill="${c1}"/>`;
}

export function renderCatalogArtwork(item, size = 48) {
  const colors = item.art?.colors || ['#ff4d8d', '#00e5c3'];
  const c1 = colors[0];
  const c2 = colors[1] || '#0f172a';
  const gid = item.id.replace(/[^a-z0-9]/gi, '');

  let inner = '';
  if (item.category === 'vehicles') inner = drawVehicleArtwork(item, gid, c1, c2);
  else if (item.category === 'wardrobe') inner = drawWardrobeArtwork(item, gid, c1, c2);
  else if (item.category === 'properties') inner = drawPropertyArtwork(item, gid, c1, c2);
  else if (item.category === 'legacy') inner = drawLegacyArtwork(item, gid, c1, c2);
  else inner = drawUpgradeArtwork(item, gid, c1, c2);

  return sceneWrap(gid, c1, '#090b14', c2, inner, size);
}
