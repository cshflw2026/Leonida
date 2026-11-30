// 7 Districts of Leonida — Scaled-Down GTA VI State of Leonida Peninsula Map
// Coordinates live in a 320x370 viewBox representing Port Gellhorn, Lake Leonida,
// Tequesta, Vice Beach, Starfish/Rialto Islands, Vice Port, Grassrivers & Leonida Keys.

export const LEONIDA_COASTLINE_PATH =
  'M 22 44 L 246 28 L 284 72 L 296 196 L 266 266 L 216 284 L 194 316 L 136 334 L 78 338 L 54 318 L 76 282 L 58 242 L 26 202 L 18 118 Z';

export const LAKE_LEONIDA_PATH =
  'M 112 96 C 128 84, 168 88, 174 114 C 178 134, 152 146, 124 142 C 102 138, 98 112, 112 96 Z';

export const HIGHWAY_PATHS = [
  // East coast I-97 / Ocean Drive corridor down to Keys Overseas Hwy
  'M 226 36 L 258 104 L 264 196 L 238 264 L 186 306 L 106 334 L 72 344',
  // Crosstown Rialto Causeway (Port Gellhorn -> Starfish -> Vice Beach)
  'M 54 118 L 128 158 L 176 184 L 256 176',
  // Western Tamiami / Grassrivers Express (Port Gellhorn -> Grassrivers -> Vice Port)
  'M 64 146 L 98 228 L 154 256 L 222 254',
];

export const DISTRICTS = [
  {
    id: 'port_gellhorn',
    color: '#f43f5e',
    glow: 'rgba(244, 63, 94, 0.35)',
    trackId: 'gellhorn_highway',
    properties: ['prop-gellhorn-pawn', 'prop-gellhorn-carwash'],
    landmarks: [],
    requiredInfluence: 2,
    // Northwest Gulf Coast & Port Gellhorn (West of Lake Leonida)
    svgPath: 'M 22 48 L 112 40 L 116 94 L 98 136 L 86 168 L 26 164 L 20 104 Z',
    labelPos: { x: 64, y: 102 },
    pins: [
      { id: 'prop-gellhorn-pawn', x: 52, y: 84 },
      { id: 'prop-gellhorn-carwash', x: 68, y: 132 },
    ],
  },
  {
    id: 'tequesta',
    color: '#fb923c',
    glow: 'rgba(251, 146, 60, 0.35)',
    trackId: 'starfish_blitz',
    properties: ['prop-wynwood-loft', 'prop-coral-golf-club'],
    landmarks: [],
    requiredInfluence: 3,
    // Northern Leonida / Tequesta & Leaf Links (North-East of Lake Leonida)
    svgPath: 'M 118 38 L 244 30 L 278 76 L 224 106 L 172 104 L 120 88 Z',
    labelPos: { x: 194, y: 68 },
    pins: [
      { id: 'prop-wynwood-loft', x: 156, y: 66 },
      { id: 'prop-coral-golf-club', x: 224, y: 74 },
    ],
  },
  {
    id: 'ocean_beach',
    color: '#ff4d8d',
    glow: 'rgba(255, 77, 141, 0.35)',
    trackId: 'ocean_drive',
    properties: ['prop-ocean-boutique', 'prop-bayside-hotel'],
    landmarks: [],
    requiredInfluence: 3,
    // East Coast Barrier Peninsula (Vice Beach & Ocean Drive)
    svgPath: 'M 232 102 L 284 94 L 292 192 L 266 254 L 230 242 L 234 158 Z',
    labelPos: { x: 262, y: 174 },
    pins: [
      { id: 'prop-ocean-boutique', x: 254, y: 136 },
      { id: 'prop-bayside-hotel', x: 262, y: 212 },
    ],
  },
  {
    id: 'starfish_rialto',
    color: '#a855f7',
    glow: 'rgba(168, 85, 247, 0.35)',
    trackId: 'starfish_blitz',
    properties: ['prop-neon-lounge', 'prop-marina-penthouse'],
    landmarks: ['legacy-skyline-tower'],
    requiredInfluence: 3,
    // Downtown Vice City & Starfish / Rialto Causeway Islands
    svgPath: 'M 164 138 L 224 134 L 224 214 L 164 218 L 148 176 Z',
    labelPos: { x: 190, y: 176 },
    pins: [
      { id: 'prop-neon-lounge', x: 176, y: 162 },
      { id: 'prop-marina-penthouse', x: 204, y: 196 },
      { id: 'legacy-skyline-tower', x: 192, y: 144 },
    ],
  },
  {
    id: 'grassrivers',
    color: '#34d399',
    glow: 'rgba(52, 211, 153, 0.35)',
    trackId: 'grassrivers_run',
    properties: ['prop-grassrivers-lab'],
    landmarks: [],
    requiredInfluence: 1,
    // Central-South Everglades Wetlands & Gator Channels
    svgPath: 'M 32 174 L 140 162 L 154 226 L 128 268 L 62 260 L 30 214 Z',
    labelPos: { x: 92, y: 218 },
    pins: [
      { id: 'prop-grassrivers-lab', x: 94, y: 230 },
    ],
  },
  {
    id: 'vice_port',
    color: '#38bdf8',
    glow: 'rgba(56, 189, 248, 0.35)',
    trackId: 'ocean_drive',
    properties: ['prop-harbor-depot', 'prop-sunset-studios', 'prop-cryptorig-farm'],
    landmarks: ['legacy-orbital-port'],
    requiredInfluence: 3,
    // Vice Port Freight Terminals, VCIA & Underground Data Vaults
    svgPath: 'M 136 226 L 222 222 L 226 276 L 144 282 L 128 254 Z',
    labelPos: { x: 180, y: 254 },
    pins: [
      { id: 'prop-harbor-depot', x: 158, y: 244 },
      { id: 'prop-sunset-studios', x: 196, y: 238 },
      { id: 'prop-cryptorig-farm', x: 206, y: 264 },
      { id: 'legacy-orbital-port', x: 166, y: 268 },
    ],
  },
  {
    id: 'leonida_keys',
    color: '#00e5c3',
    glow: 'rgba(0, 229, 195, 0.35)',
    trackId: 'keys_overseas',
    properties: ['prop-bayview-studio', 'prop-key-coral-island'],
    landmarks: ['legacy-solstice-yacht'],
    requiredInfluence: 3,
    // Southern Coral Archipelago & Overseas Highway Mile Zero
    svgPath: 'M 64 316 L 138 298 L 236 290 L 256 322 L 166 346 L 62 346 Z',
    labelPos: { x: 158, y: 320 },
    pins: [
      { id: 'prop-bayview-studio', x: 102, y: 324 },
      { id: 'prop-key-coral-island', x: 214, y: 310 },
      { id: 'legacy-solstice-yacht', x: 158, y: 332 },
    ],
  },
];

export const DISTRICT_MAP = Object.fromEntries(DISTRICTS.map((d) => [d.id, d]));

export const PROPERTY_TO_DISTRICT = {};
for (const d of DISTRICTS) {
  for (const pid of d.properties) {
    PROPERTY_TO_DISTRICT[pid] = d.id;
  }
  for (const lid of d.landmarks) {
    PROPERTY_TO_DISTRICT[lid] = d.id;
  }
}
