// 12 original fictional companies traded on Leonida Exchange (LEX)
// Zero Rockstar/GTA IP — completely original world-building.

export const SECTORS = [
  'automotive',
  'energy',
  'logistics',
  'telecom',
  'pharma',
  'private_security',
  'shipping',
  'hospitality_gaming',
  'utilities',
  'air_charter',
  'media',
  'mining',
];

export const COMPANIES = [
  {
    ticker: 'VLT',
    name: 'Veltrix Motors',
    sector: 'automotive',
    startPriceCents: 6850,     // $68.50
    volatility: 0.0115,
    drift: 0.00012,
    meanReversion: 0.0045,
    color: '#ff4d7d',
    accent: '#ff8a4c',
    logoShape: 'chevron',
  },
  {
    ticker: 'SLR',
    name: 'Solara Petrochem',
    sector: 'energy',
    startPriceCents: 11400,    // $114.00
    volatility: 0.0105,
    drift: 0.00010,
    meanReversion: 0.0040,
    color: '#ff8a4c',
    accent: '#ffd166',
    logoShape: 'sun',
  },
  {
    ticker: 'CRG',
    name: 'CargoVibe Logistics',
    sector: 'logistics',
    startPriceCents: 4220,     // $42.20
    volatility: 0.0095,
    drift: 0.00009,
    meanReversion: 0.0050,
    color: '#00e5c3',
    accent: '#38bdf8',
    logoShape: 'box',
  },
  {
    ticker: 'PLX',
    name: 'PulsaCom Networks',
    sector: 'telecom',
    startPriceCents: 8940,     // $89.40
    volatility: 0.0085,
    drift: 0.00011,
    meanReversion: 0.0048,
    color: '#7c5cff',
    accent: '#38bdf8',
    logoShape: 'wave',
  },
  {
    ticker: 'BIO',
    name: 'BioCura Labs',
    sector: 'pharma',
    startPriceCents: 15600,    // $156.00
    volatility: 0.0145,
    drift: 0.00015,
    meanReversion: 0.0038,
    color: '#34d399',
    accent: '#00e5c3',
    logoShape: 'helix',
  },
  {
    ticker: 'AEG',
    name: 'Aegis Tactical Group',
    sector: 'private_security',
    startPriceCents: 7480,     // $74.80
    volatility: 0.0120,
    drift: 0.00012,
    meanReversion: 0.0042,
    color: '#f43f5e',
    accent: '#a855f7',
    logoShape: 'shield',
  },
  {
    ticker: 'MRN',
    name: 'Maris Freight Lines',
    sector: 'shipping',
    startPriceCents: 2160,     // $21.60
    volatility: 0.0110,
    drift: 0.00008,
    meanReversion: 0.0046,
    color: '#38bdf8',
    accent: '#00e5c3',
    logoShape: 'anchor',
  },
  {
    ticker: 'PLM',
    name: 'Palms & Velvet Resorts',
    sector: 'hospitality_gaming',
    startPriceCents: 12850,    // $128.50
    volatility: 0.0130,
    drift: 0.00014,
    meanReversion: 0.0040,
    color: '#ec4899',
    accent: '#f59e0b',
    logoShape: 'palm',
  },
  {
    ticker: 'LPU',
    name: 'Leonida Grid & Water',
    sector: 'utilities',
    startPriceCents: 5400,     // $54.00
    volatility: 0.0042,        // Low volatility anchor
    drift: 0.00006,
    meanReversion: 0.0080,
    color: '#22d3ee',
    accent: '#6366f1',
    logoShape: 'bolt',
  },
  {
    ticker: 'SKY',
    name: 'Skylift Charter',
    sector: 'air_charter',
    startPriceCents: 21500,    // $215.00
    volatility: 0.0125,
    drift: 0.00013,
    meanReversion: 0.0042,
    color: '#a855f7',
    accent: '#ec4899',
    logoShape: 'wing',
  },
  {
    ticker: 'VOX',
    name: 'VoxWave Media',
    sector: 'media',
    startPriceCents: 890,      // $8.90 (low-price speculative)
    volatility: 0.0165,
    drift: 0.00016,
    meanReversion: 0.0036,
    color: '#fb7185',
    accent: '#fb923c',
    logoShape: 'pulse',
  },
  {
    ticker: 'ORX',
    name: 'Orexis Resources',
    sector: 'mining',
    startPriceCents: 34000,    // $340.00 (blue-chip near $400)
    volatility: 0.0098,
    drift: 0.00011,
    meanReversion: 0.0044,
    color: '#fbbf24',
    accent: '#f97316',
    logoShape: 'crystal',
  },
];

export const COMPANY_MAP = Object.fromEntries(COMPANIES.map((c) => [c.ticker, c]));
