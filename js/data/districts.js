// 5 Districts of Leonida for the Interactive Turf Map & Monopoly Bonuses
// Balanced 2 properties per district + optional Legacy Landmarks

export const DISTRICTS = [
  {
    id: 'ocean_beach',
    color: '#ff4d8d',
    glow: 'rgba(255, 77, 141, 0.35)',
    properties: ['prop-ocean-boutique', 'prop-bayside-hotel'],
    landmarks: [],
    requiredInfluence: 3,
    // Stylized coastal east Vice Beach polygon in a 320x380 viewBox
    svgPath: 'M 222 86 L 278 96 L 288 188 L 266 254 L 224 238 L 230 156 Z',
    labelPos: { x: 256, y: 172 },
    pins: [
      { id: 'prop-ocean-boutique', x: 248, y: 136 },
      { id: 'prop-bayside-hotel', x: 258, y: 212 },
    ],
  },
  {
    id: 'starfish_rialto',
    color: '#a855f7',
    glow: 'rgba(168, 85, 247, 0.35)',
    properties: ['prop-neon-lounge', 'prop-marina-penthouse'],
    landmarks: ['legacy-skyline-tower'],
    requiredInfluence: 3,
    // Central islands & downtown bridge
    svgPath: 'M 136 146 L 208 142 L 214 218 L 146 226 L 126 184 Z',
    labelPos: { x: 172, y: 184 },
    pins: [
      { id: 'prop-neon-lounge', x: 158, y: 168 },
      { id: 'prop-marina-penthouse', x: 192, y: 202 },
      { id: 'legacy-skyline-tower', x: 176, y: 150 },
    ],
  },
  {
    id: 'tequesta',
    color: '#fb923c',
    glow: 'rgba(251, 146, 60, 0.35)',
    properties: ['prop-wynwood-loft', 'prop-coral-golf-club'],
    landmarks: [],
    requiredInfluence: 3,
    // Northern Leonida / Tequesta & Leaf Links
    svgPath: 'M 64 38 L 236 32 L 264 82 L 208 128 L 122 132 L 66 96 Z',
    labelPos: { x: 154, y: 80 },
    pins: [
      { id: 'prop-wynwood-loft', x: 108, y: 74 },
      { id: 'prop-coral-golf-club', x: 204, y: 78 },
    ],
  },
  {
    id: 'vice_port',
    color: '#38bdf8',
    glow: 'rgba(56, 189, 248, 0.35)',
    properties: ['prop-harbor-depot', 'prop-sunset-studios'],
    landmarks: ['legacy-orbital-port'],
    requiredInfluence: 3,
    // West docks, VCIA & Vice Harbor
    svgPath: 'M 32 114 L 116 142 L 132 238 L 76 266 L 28 214 Z',
    labelPos: { x: 78, y: 196 },
    pins: [
      { id: 'prop-harbor-depot', x: 96, y: 218 },
      { id: 'prop-sunset-studios', x: 74, y: 154 },
      { id: 'legacy-orbital-port', x: 48, y: 192 },
    ],
  },
  {
    id: 'leonida_keys',
    color: '#00e5c3',
    glow: 'rgba(0, 229, 195, 0.35)',
    properties: ['prop-bayview-studio', 'prop-key-coral-island'],
    landmarks: ['legacy-solstice-yacht'],
    requiredInfluence: 3,
    // Southern tropical island chain across Key Lento & Mile Zero
    svgPath: 'M 72 288 L 148 264 L 246 276 L 274 334 L 178 352 L 64 336 Z',
    labelPos: { x: 170, y: 314 },
    pins: [
      { id: 'prop-bayview-studio', x: 112, y: 304 },
      { id: 'prop-key-coral-island', x: 224, y: 318 },
      { id: 'legacy-solstice-yacht', x: 168, y: 334 },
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
