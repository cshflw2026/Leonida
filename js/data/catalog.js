// Original Bazaar catalog (52 items across 5 categories, zero Rockstar/GTA IP)
// Every price is stored as integer cents!

export const CATALOG_ITEMS = [
  // =========================================================
  // 1. PHONE UPGRADES & PERKS (17 items, $250 to $500,000)
  // =========================================================
  {
    id: 'theme-sunset-gold',
    category: 'upgrades',
    subcategory: 'theme',
    rarity: 'common',
    priceCents: 25_000, // $250
    resellable: false,
    unique: true,
    themeId: 'sunset-gold',
    art: { type: 'theme', colors: ['#ffb703', '#fb8500', '#1e130c'] },
  },
  {
    id: 'theme-cyber-mint',
    category: 'upgrades',
    subcategory: 'theme',
    rarity: 'rare',
    priceCents: 150_000, // $1,500
    resellable: false,
    unique: true,
    themeId: 'cyber-mint',
    art: { type: 'theme', colors: ['#00f5d4', '#00bbf9', '#081c24'] },
  },
  {
    id: 'theme-midnight-chrome',
    category: 'upgrades',
    subcategory: 'theme',
    rarity: 'epic',
    priceCents: 750_000, // $7,500
    resellable: false,
    unique: true,
    themeId: 'midnight-chrome',
    art: { type: 'theme', colors: ['#e2e8f0', '#94a3b8', '#090d16'] },
  },
  {
    id: 'wall-palm-dusk',
    category: 'upgrades',
    subcategory: 'wallpaper',
    rarity: 'common',
    priceCents: 50_000, // $500
    resellable: false,
    unique: true,
    wallpaperId: 'palm-dusk',
    art: { type: 'wallpaper', colors: ['#ff4d7d', '#ff8a4c', '#180c2e'] },
  },
  {
    id: 'wall-ocean-pulse',
    category: 'upgrades',
    subcategory: 'wallpaper',
    rarity: 'rare',
    priceCents: 250_000, // $2,500
    resellable: false,
    unique: true,
    wallpaperId: 'ocean-pulse',
    art: { type: 'wallpaper', colors: ['#00e5c3', '#3b82f6', '#0a1128'] },
  },
  {
    id: 'wall-obsidian-grid',
    category: 'upgrades',
    subcategory: 'wallpaper',
    rarity: 'epic',
    priceCents: 1_000_000, // $10,000
    resellable: false,
    unique: true,
    wallpaperId: 'obsidian-grid',
    art: { type: 'wallpaper', colors: ['#fbbf24', '#7c5cff', '#05060a'] },
  },
  {
    id: 'ring-vice-arpeggio',
    category: 'upgrades',
    subcategory: 'ringtone',
    rarity: 'common',
    priceCents: 35_000, // $350
    resellable: false,
    unique: true,
    ringtoneId: 'vice-arpeggio',
    art: { type: 'ringtone', colors: ['#ff4d7d', '#7c5cff'] },
  },
  {
    id: 'ring-marina-chime',
    category: 'upgrades',
    subcategory: 'ringtone',
    rarity: 'rare',
    priceCents: 120_000, // $1,200
    resellable: false,
    unique: true,
    ringtoneId: 'marina-chime',
    art: { type: 'ringtone', colors: ['#00e5c3', '#38bdf8'] },
  },
  {
    id: 'ring-chrome-pulse',
    category: 'upgrades',
    subcategory: 'ringtone',
    rarity: 'epic',
    priceCents: 450_000, // $4,500
    resellable: false,
    unique: true,
    ringtoneId: 'chrome-pulse',
    art: { type: 'ringtone', colors: ['#fbbf24', '#f43f5e'] },
  },
  {
    id: 'watchlist-plus-1',
    category: 'upgrades',
    subcategory: 'perk',
    rarity: 'common',
    priceCents: 250_000, // $2,500
    resellable: false,
    unique: true,
    perk: { type: 'watchlist', slots: 8 },
    art: { type: 'perk', icon: 'star', colors: ['#38bdf8', '#7c5cff'] },
  },
  {
    id: 'watchlist-plus-2',
    category: 'upgrades',
    subcategory: 'perk',
    rarity: 'rare',
    priceCents: 2_500_000, // $25,000
    resellable: false,
    unique: true,
    requires: 'watchlist-plus-1',
    perk: { type: 'watchlist', slots: 12 },
    art: { type: 'perk', icon: 'star', colors: ['#00e5c3', '#34d399'] },
  },
  {
    id: 'broker-silver',
    category: 'upgrades',
    subcategory: 'perk',
    rarity: 'rare',
    priceCents: 500_000, // $5,000 -> fee 0.25%
    resellable: false,
    unique: true,
    perk: { type: 'broker_fee', feeBps: 25 },
    art: { type: 'perk', icon: 'shield', colors: ['#94a3b8', '#38bdf8'] },
  },
  {
    id: 'broker-gold',
    category: 'upgrades',
    subcategory: 'perk',
    rarity: 'epic',
    priceCents: 3_500_000, // $35,000 -> fee 0.10%
    resellable: false,
    unique: true,
    requires: 'broker-silver',
    perk: { type: 'broker_fee', feeBps: 10 },
    art: { type: 'perk', icon: 'shield', colors: ['#fbbf24', '#fb923c'] },
  },
  {
    id: 'broker-platinum',
    category: 'upgrades',
    subcategory: 'perk',
    rarity: 'legendary',
    priceCents: 25_000_000, // $250,000 -> fee 0.00%
    resellable: false,
    unique: true,
    requires: 'broker-gold',
    perk: { type: 'broker_fee', feeBps: 0 },
    art: { type: 'perk', icon: 'shield', colors: ['#e2e8f0', '#00e5c3'] },
  },
  {
    id: 'analyst-terminal',
    category: 'upgrades',
    subcategory: 'perk',
    rarity: 'rare',
    priceCents: 1_500_000, // $15,000 -> SMA & RSI overlays
    resellable: false,
    unique: true,
    perk: { type: 'analyst_terminal' },
    art: { type: 'perk', icon: 'chart', colors: ['#00e5c3', '#7c5cff'] },
  },
  {
    id: 'newswire-1',
    category: 'upgrades',
    subcategory: 'perk',
    rarity: 'rare',
    priceCents: 1_200_000, // $12,000 -> +2 ticks early
    resellable: false,
    unique: true,
    perk: { type: 'newswire', level: 1 },
    art: { type: 'perk', icon: 'news', colors: ['#ff8a4c', '#ff4d7d'] },
  },
  {
    id: 'newswire-2',
    category: 'upgrades',
    subcategory: 'perk',
    rarity: 'epic',
    priceCents: 6_500_000, // $65,000 -> +4 ticks early
    resellable: false,
    unique: true,
    requires: 'newswire-1',
    perk: { type: 'newswire', level: 2 },
    art: { type: 'perk', icon: 'news', colors: ['#ff4d7d', '#a855f7'] },
  },
  {
    id: 'newswire-3',
    category: 'upgrades',
    subcategory: 'perk',
    rarity: 'legendary',
    priceCents: 30_000_000, // $300,000 -> +6 ticks early
    resellable: false,
    unique: true,
    requires: 'newswire-2',
    perk: { type: 'newswire', level: 3 },
    art: { type: 'perk', icon: 'news', colors: ['#fbbf24', '#ff4d7d'] },
  },
  {
    id: 'insider-contact',
    category: 'upgrades',
    subcategory: 'perk',
    rarity: 'legendary',
    priceCents: 50_000_000, // $500,000 -> 70% accurate hint of next event
    resellable: false,
    unique: true,
    perk: { type: 'insider_contact' },
    art: { type: 'perk', icon: 'eye', colors: ['#a855f7', '#00e5c3'] },
  },
  // TACTICAL HEIST GEAR (5 items)
  {
    id: 'gear-thermal-drill',
    category: 'upgrades',
    subcategory: 'heist_gear',
    rarity: 'common',
    priceCents: 850_000, // $8,500
    resellable: false,
    unique: true,
    gearSlot: 'tactical',
    tacticalBonusPct: 6,
    haulBonusPct: 8,
    heatReduction: 0,
    art: { type: 'perk', icon: 'drill', colors: ['#fb923c', '#fde047'] },
  },
  {
    id: 'gear-emp-jammer',
    category: 'upgrades',
    subcategory: 'heist_gear',
    rarity: 'rare',
    priceCents: 2_200_000, // $22,000
    resellable: false,
    unique: true,
    gearSlot: 'tactical',
    tacticalBonusPct: 9,
    haulBonusPct: 4,
    heatReduction: 6,
    art: { type: 'perk', icon: 'jammer', colors: ['#38bdf8', '#00e5c3'] },
  },
  {
    id: 'gear-signal-decryptor',
    category: 'upgrades',
    subcategory: 'heist_gear',
    rarity: 'epic',
    priceCents: 4_500_000, // $45,000
    resellable: false,
    unique: true,
    gearSlot: 'tactical',
    tacticalBonusPct: 11,
    haulBonusPct: 10,
    heatReduction: 4,
    art: { type: 'perk', icon: 'decryptor', colors: ['#00e5c3', '#a855f7'] },
  },
  {
    id: 'gear-kevlar-vest',
    category: 'upgrades',
    subcategory: 'heist_gear',
    rarity: 'epic',
    priceCents: 6_500_000, // $65,000
    resellable: false,
    unique: true,
    gearSlot: 'tactical',
    tacticalBonusPct: 13,
    haulBonusPct: 6,
    heatReduction: 10,
    art: { type: 'perk', icon: 'kevlar', colors: ['#94a3b8', '#f43f5e'] },
  },
  {
    id: 'gear-recon-drone',
    category: 'upgrades',
    subcategory: 'heist_gear',
    rarity: 'legendary',
    priceCents: 15_000_000, // $150,000
    resellable: false,
    unique: true,
    gearSlot: 'tactical',
    tacticalBonusPct: 16,
    haulBonusPct: 15,
    heatReduction: 8,
    art: { type: 'perk', icon: 'drone', colors: ['#fbbf24', '#00e5c3'] },
  },

  // =========================================================
  // 2. WARDROBE: OUTFITS, WATCHES & JEWELRY (9 items, $500 to $2M)
  // =========================================================
  {
    id: 'outfit-linen-suit',
    category: 'wardrobe',
    subcategory: 'outfit',
    rarity: 'common',
    priceCents: 120_000, // $1,200
    resellable: true,
    unique: true,
    slot: 'outfit',
    art: { type: 'wardrobe', shape: 'suit', colors: ['#f8fafc', '#38bdf8'] },
  },
  {
    id: 'outfit-velvet-jacket',
    category: 'wardrobe',
    subcategory: 'outfit',
    rarity: 'rare',
    priceCents: 450_000, // $4,500
    resellable: true,
    unique: true,
    slot: 'outfit',
    art: { type: 'wardrobe', shape: 'jacket', colors: ['#ff4d7d', '#7c5cff'] },
  },
  {
    id: 'outfit-silk-tuxedo',
    category: 'wardrobe',
    subcategory: 'outfit',
    rarity: 'epic',
    priceCents: 4_500_000, // $45,000
    resellable: true,
    unique: true,
    slot: 'outfit',
    art: { type: 'wardrobe', shape: 'tux', colors: ['#0f172a', '#fbbf24'] },
  },
  {
    id: 'watch-steel-diver',
    category: 'wardrobe',
    subcategory: 'watch',
    rarity: 'common',
    priceCents: 50_000, // $500
    resellable: true,
    unique: true,
    slot: 'watch',
    art: { type: 'wardrobe', shape: 'watch', colors: ['#94a3b8', '#00e5c3'] },
  },
  {
    id: 'watch-rose-tourbillon',
    category: 'wardrobe',
    subcategory: 'watch',
    rarity: 'epic',
    priceCents: 8_500_000, // $85,000
    resellable: true,
    unique: true,
    slot: 'watch',
    art: { type: 'wardrobe', shape: 'watch', colors: ['#fb923c', '#f43f5e'] },
  },
  {
    id: 'watch-diamond-perpetual',
    category: 'wardrobe',
    subcategory: 'watch',
    rarity: 'legendary',
    priceCents: 75_000_000, // $750,000
    resellable: true,
    unique: true,
    slot: 'watch',
    art: { type: 'wardrobe', shape: 'watch', colors: ['#e0f2fe', '#a855f7'] },
  },
  {
    id: 'jewelry-cuban-link',
    category: 'wardrobe',
    subcategory: 'jewelry',
    rarity: 'rare',
    priceCents: 350_000, // $3,500
    resellable: true,
    unique: true,
    slot: 'jewelry',
    art: { type: 'wardrobe', shape: 'chain', colors: ['#fbbf24', '#f59e0b'] },
  },
  {
    id: 'jewelry-emerald-signet',
    category: 'wardrobe',
    subcategory: 'jewelry',
    rarity: 'epic',
    priceCents: 12_000_000, // $120,000
    resellable: true,
    unique: true,
    slot: 'jewelry',
    art: { type: 'wardrobe', shape: 'ring', colors: ['#34d399', '#fbbf24'] },
  },
  {
    id: 'jewelry-platinum-collar',
    category: 'wardrobe',
    subcategory: 'jewelry',
    rarity: 'legendary',
    priceCents: 200_000_000, // $2,000,000
    resellable: true,
    unique: true,
    slot: 'jewelry',
    art: { type: 'wardrobe', shape: 'chain', colors: ['#f8fafc', '#00e5c3'] },
  },

  // =========================================================
  // 3. VEHICLES (15 vehicles, $8,000 to $15,000,000)
  // =========================================================
  {
    id: 'veh-kuro-compact',
    category: 'vehicles',
    subcategory: 'car',
    rarity: 'common',
    priceCents: 800_000, // $8,000
    resellable: true,
    unique: true,
    specs: { speed: 175, power: 140 },
    art: { type: 'vehicle', shape: 'hatch', colors: ['#38bdf8', '#1e293b'] },
  },
  {
    id: 'veh-solaris-coupe',
    category: 'vehicles',
    subcategory: 'car',
    rarity: 'common',
    priceCents: 2_200_000, // $22,000
    resellable: true,
    unique: true,
    specs: { speed: 215, power: 245 },
    art: { type: 'vehicle', shape: 'coupe', colors: ['#ff8a4c', '#3b0764'] },
  },
  {
    id: 'veh-sandstorm-buggy',
    category: 'vehicles',
    subcategory: 'offroad',
    rarity: 'common',
    priceCents: 3_800_000, // $38,000
    resellable: true,
    unique: true,
    specs: { speed: 190, power: 310 },
    art: { type: 'vehicle', shape: 'buggy', colors: ['#fbbf24', '#7c2d12'] },
  },
  {
    id: 'veh-airboat-swamp',
    category: 'vehicles',
    subcategory: 'boat',
    rarity: 'rare',
    priceCents: 4_800_000, // $48,000
    resellable: true,
    unique: true,
    specs: { speed: 185, power: 460 },
    art: { type: 'vehicle', shape: 'airboat', colors: ['#34d399', '#064e3b'] },
  },
  {
    id: 'veh-bravura-v8',
    category: 'vehicles',
    subcategory: 'muscle',
    rarity: 'rare',
    priceCents: 6_500_000, // $65,000
    resellable: true,
    unique: true,
    specs: { speed: 255, power: 490 },
    art: { type: 'vehicle', shape: 'muscle', colors: ['#f43f5e', '#111827'] },
  },
  {
    id: 'veh-vice-superbike',
    category: 'vehicles',
    subcategory: 'bike',
    rarity: 'epic',
    priceCents: 9_500_000, // $95,000
    resellable: true,
    unique: true,
    specs: { speed: 310, power: 410 },
    art: { type: 'vehicle', shape: 'bike', colors: ['#ff4d8d', '#0f172a'] },
  },
  {
    id: 'veh-veltrix-e-gt',
    category: 'vehicles',
    subcategory: 'sedan',
    rarity: 'rare',
    priceCents: 11_000_000, // $110,000
    resellable: true,
    unique: true,
    specs: { speed: 280, power: 620 },
    art: { type: 'vehicle', shape: 'sedan', colors: ['#00e5c3', '#0f172a'] },
  },
  {
    id: 'veh-kodiak-6x6',
    category: 'vehicles',
    subcategory: 'offroad',
    rarity: 'rare',
    priceCents: 24_000_000, // $240,000
    resellable: true,
    unique: true,
    specs: { speed: 205, power: 780 },
    art: { type: 'vehicle', shape: 'truck', colors: ['#94a3b8', '#1e293b'] },
  },
  {
    id: 'veh-banshee-gt',
    category: 'vehicles',
    subcategory: 'super',
    rarity: 'epic',
    priceCents: 28_500_000, // $285,000
    resellable: true,
    unique: true,
    specs: { speed: 348, power: 880 },
    art: { type: 'vehicle', shape: 'super', colors: ['#38bdf8', '#f8fafc'] },
  },
  {
    id: 'veh-valencia-spider',
    category: 'vehicles',
    subcategory: 'super',
    rarity: 'epic',
    priceCents: 42_000_000, // $420,000
    resellable: true,
    unique: true,
    specs: { speed: 325, power: 760 },
    art: { type: 'vehicle', shape: 'super', colors: ['#ff4d7d', '#fb923c'] },
  },
  {
    id: 'veh-apex-stratos',
    category: 'vehicles',
    subcategory: 'hyper',
    rarity: 'epic',
    priceCents: 135_000_000, // $1,350,000
    resellable: true,
    unique: true,
    specs: { speed: 378, power: 1180 },
    art: { type: 'vehicle', shape: 'hyper', colors: ['#a855f7', '#00e5c3'] },
  },
  {
    id: 'veh-aegis-monolith',
    category: 'vehicles',
    subcategory: 'armored',
    rarity: 'epic',
    priceCents: 210_000_000, // $2,100,000
    resellable: true,
    unique: true,
    specs: { speed: 220, power: 920 },
    art: { type: 'vehicle', shape: 'suv', colors: ['#334155', '#f43f5e'] },
  },
  {
    id: 'veh-maris-catamaran',
    category: 'vehicles',
    subcategory: 'boat',
    rarity: 'legendary',
    priceCents: 450_000_000, // $4,500,000
    resellable: true,
    unique: true,
    specs: { speed: 145, power: 2400 },
    art: { type: 'vehicle', shape: 'boat', colors: ['#38bdf8', '#e2e8f0'] },
  },
  {
    id: 'veh-skylift-v9',
    category: 'vehicles',
    subcategory: 'heli',
    rarity: 'legendary',
    priceCents: 880_000_000, // $8,800,000
    resellable: true,
    unique: true,
    specs: { speed: 310, power: 3200 },
    art: { type: 'vehicle', shape: 'heli', colors: ['#fbbf24', '#0f172a'] },
  },
  {
    id: 'veh-zenith-jet',
    category: 'vehicles',
    subcategory: 'jet',
    rarity: 'legendary',
    priceCents: 1_500_000_000, // $15,000,000
    resellable: true,
    unique: true,
    specs: { speed: 1120, power: 18500 },
    art: { type: 'vehicle', shape: 'jet', colors: ['#f8fafc', '#ff4d7d'] },
  },

  // =========================================================
  // 4. PROPERTIES (14 properties, $60,000 to $250,000,000)
  // =========================================================
  {
    id: 'prop-bayview-studio',
    category: 'properties',
    subcategory: 'residential',
    rarity: 'common',
    priceCents: 6_000_000, // $60,000
    dailyGrossCents: 30_000, // $300/day (0.5%)
    dailyUpkeepCents: 6_000, // $60/day (0.1%)
    resellable: true,
    unique: true,
    art: { type: 'property', shape: 'studio', colors: ['#38bdf8', '#1e293b'] },
  },
  {
    id: 'prop-gellhorn-pawn',
    category: 'properties',
    subcategory: 'commercial',
    rarity: 'common',
    priceCents: 12_000_000, // $120,000
    dailyGrossCents: 62_000,
    dailyUpkeepCents: 12_000,
    resellable: true,
    unique: true,
    art: { type: 'property', shape: 'pawn', colors: ['#f43f5e', '#1e293b'] },
  },
  {
    id: 'prop-wynwood-loft',
    category: 'properties',
    subcategory: 'residential',
    rarity: 'common',
    priceCents: 18_000_000, // $180,000
    dailyGrossCents: 90_000,
    dailyUpkeepCents: 18_000,
    resellable: true,
    unique: true,
    art: { type: 'property', shape: 'loft', colors: ['#ff8a4c', '#2e1065'] },
  },
  {
    id: 'prop-grassrivers-lab',
    category: 'properties',
    subcategory: 'marina',
    rarity: 'rare',
    priceCents: 28_000_000, // $280,000
    dailyGrossCents: 155_000,
    dailyUpkeepCents: 28_000,
    resellable: true,
    unique: true,
    art: { type: 'property', shape: 'marina', colors: ['#34d399', '#064e3b'] },
  },
  {
    id: 'prop-harbor-depot',
    category: 'properties',
    subcategory: 'commercial',
    rarity: 'rare',
    priceCents: 45_000_000, // $450,000
    dailyGrossCents: 225_000,
    dailyUpkeepCents: 45_000,
    resellable: true,
    unique: true,
    art: { type: 'property', shape: 'depot', colors: ['#00e5c3', '#0f172a'] },
  },
  {
    id: 'prop-gellhorn-carwash',
    category: 'properties',
    subcategory: 'commercial',
    rarity: 'epic',
    priceCents: 75_000_000, // $750,000 -> Extra +10% wash bonus & heat reduction
    dailyGrossCents: 390_000,
    dailyUpkeepCents: 75_000,
    launderMaster: true,
    resellable: true,
    unique: true,
    art: { type: 'property', shape: 'carwash', colors: ['#38bdf8', '#f43f5e'] },
  },
  {
    id: 'prop-ocean-boutique',
    category: 'properties',
    subcategory: 'commercial',
    rarity: 'rare',
    priceCents: 120_000_000, // $1,200,000
    dailyGrossCents: 600_000,
    dailyUpkeepCents: 120_000,
    resellable: true,
    unique: true,
    art: { type: 'property', shape: 'boutique', colors: ['#ff4d7d', '#4c1d95'] },
  },
  {
    id: 'prop-cryptorig-farm',
    category: 'properties',
    subcategory: 'tech',
    rarity: 'epic',
    priceCents: 320_000_000, // $3,200,000 -> Boosts ViceCoin mining income
    dailyGrossCents: 1_750_000,
    dailyUpkeepCents: 320_000,
    cryptoMiner: true,
    resellable: true,
    unique: true,
    art: { type: 'property', shape: 'cryptorig', colors: ['#00e5c3', '#1e1b4b'] },
  },
  {
    id: 'prop-neon-lounge',
    category: 'properties',
    subcategory: 'hospitality',
    rarity: 'rare',
    priceCents: 350_000_000, // $3,500,000
    dailyGrossCents: 1_750_000,
    dailyUpkeepCents: 350_000,
    resellable: true,
    unique: true,
    art: { type: 'property', shape: 'club', colors: ['#a855f7', '#ec4899'] },
  },
  {
    id: 'prop-marina-penthouse',
    category: 'properties',
    subcategory: 'residential',
    rarity: 'epic',
    priceCents: 950_000_000, // $9,500,000
    dailyGrossCents: 4_750_000,
    dailyUpkeepCents: 950_000,
    resellable: true,
    unique: true,
    art: { type: 'property', shape: 'penthouse', colors: ['#00e5c3', '#3b82f6'] },
  },
  {
    id: 'prop-sunset-studios',
    category: 'properties',
    subcategory: 'commercial',
    rarity: 'epic',
    priceCents: 2_400_000_000, // $24,000,000
    dailyGrossCents: 12_000_000,
    dailyUpkeepCents: 2_400_000,
    resellable: true,
    unique: true,
    art: { type: 'property', shape: 'studio_complex', colors: ['#fb923c', '#f43f5e'] },
  },
  {
    id: 'prop-bayside-hotel',
    category: 'properties',
    subcategory: 'hospitality',
    rarity: 'epic',
    priceCents: 6_800_000_000, // $68,000,000
    dailyGrossCents: 34_000_000,
    dailyUpkeepCents: 6_800_000,
    resellable: true,
    unique: true,
    art: { type: 'property', shape: 'hotel', colors: ['#fbbf24', '#7c5cff'] },
  },
  {
    id: 'prop-coral-golf-club',
    category: 'properties',
    subcategory: 'resort',
    rarity: 'legendary',
    priceCents: 13_500_000_000, // $135,000,000
    dailyGrossCents: 67_500_000,
    dailyUpkeepCents: 13_500_000,
    resellable: true,
    unique: true,
    art: { type: 'property', shape: 'clubhouse', colors: ['#34d399', '#fbbf24'] },
  },
  {
    id: 'prop-key-coral-island',
    category: 'properties',
    subcategory: 'island',
    rarity: 'legendary',
    priceCents: 25_000_000_000, // $250,000,000
    dailyGrossCents: 125_000_000,
    dailyUpkeepCents: 25_000_000,
    resellable: true,
    unique: true,
    art: { type: 'property', shape: 'island', colors: ['#00e5c3', '#fbbf24'] },
  },

  // =========================================================
  // 5. LEGACY ITEMS (3 ultimate trophies, $100M to $1B)
  // =========================================================
  {
    id: 'legacy-solstice-yacht',
    category: 'legacy',
    subcategory: 'trophy',
    rarity: 'legendary',
    priceCents: 10_000_000_000, // $100,000,000
    resellable: true,
    unique: true,
    isLegacy: true,
    art: { type: 'legacy', shape: 'megayacht', colors: ['#fbbf24', '#00e5c3'] },
  },
  {
    id: 'legacy-skyline-tower',
    category: 'legacy',
    subcategory: 'trophy',
    rarity: 'legendary',
    priceCents: 40_000_000_000, // $400,000,000
    resellable: true,
    unique: true,
    isLegacy: true,
    art: { type: 'legacy', shape: 'tower', colors: ['#ff4d7d', '#fbbf24'] },
  },
  {
    id: 'legacy-orbital-port',
    category: 'legacy',
    subcategory: 'trophy',
    rarity: 'legendary',
    priceCents: 100_000_000_000, // $1,000,000,000
    resellable: true,
    unique: true,
    isLegacy: true,
    art: { type: 'legacy', shape: 'orbit', colors: ['#a855f7', '#fbbf24'] },
  },
  // =========================================================
  // 6. 3D HEIST UNLOCKABLE REWARDS (unlocked via 3D Heist clears)
  // =========================================================
  {
    id: 'gear-neon-rig',
    category: 'upgrades',
    subcategory: 'heist_gear',
    rarity: 'rare',
    priceCents: 3_500_000, // $35,000
    resellable: false,
    unique: true,
    requiresHeistUnlock: 'heist_rialto_vault',
    tacticalBonusPct: 8,
    haulBonusPct: 12,
    heatReduction: 4,
    art: { type: 'perk', icon: 'shield', colors: ['#00e5c3', '#ff4d8d'] },
  },
  {
    id: 'veh-enforcer-suv',
    category: 'vehicles',
    subcategory: 'suv',
    rarity: 'epic',
    priceCents: 28_000_000, // $280,000
    resellable: true,
    unique: true,
    requiresHeistUnlock: 'heist_harbor_armory',
    specs: { speed: 158, power: 460 },
    art: { type: 'vehicle', shape: 'suv', colors: ['#1e293b', '#ff8a4c'] },
  },
  {
    id: 'outfit-neon-phantom',
    category: 'wardrobe',
    subcategory: 'outfit',
    slot: 'outfit',
    rarity: 'epic',
    priceCents: 9_500_000, // $95,000
    resellable: true,
    unique: true,
    requiresHeistUnlock: 'heist_starfish_cage',
    art: { type: 'wardrobe', shape: 'tactical', colors: ['#7c5cff', '#00e5c3'] },
  },
  {
    id: 'legacy-neon-vault-gold',
    category: 'legacy',
    subcategory: 'trophy',
    rarity: 'legendary',
    priceCents: 50_000_000_000, // $500,000,000
    resellable: true,
    unique: true,
    isLegacy: true,
    requiresHeistUnlock: 'heist_fed_reserve',
    art: { type: 'legacy', shape: 'bullion', colors: ['#fbbf24', '#ff4d8d'] },
  },
];

export const CATALOG_MAP = Object.fromEntries(CATALOG_ITEMS.map((item) => [item.id, item]));
