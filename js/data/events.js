// 32 GTA 6 / Leonida Weazel News event templates (HR & EN) with placeholders:
// {company}, {ticker}, {sector}

export const EVENT_TEMPLATES = [
  {
    id: 'earnings_beat',
    scope: 'company',
    direction: 1,
    magnitudeBps: 620,
    durationTicks: 8,
    titles: {
      hr: '{company} nadmašio prognoze zarade u Vice Cityju',
      en: '{company} beats Vice City quarterly earnings',
    },
    bodies: {
      hr: 'Izvješće tvrtke {company} ({ticker}) pokazuje rekordne marže i snažnu potražnju diljem Leonide.',
      en: '{company} ({ticker}) posted stronger-than-expected margins across Leonida.',
    },
  },
  {
    id: 'earnings_miss',
    scope: 'company',
    direction: -1,
    magnitudeBps: 580,
    durationTicks: 8,
    titles: {
      hr: '{company} razočarao burzu padom prihoda',
      en: '{company} misses quarterly revenue guidance',
    },
    bodies: {
      hr: 'Rast troškova osiguranja u Vice Cityju pritisnuo je bilancu tvrtke {company} ({ticker}).',
      en: 'Rising operating and insurance costs weighed on {company} ({ticker}) results.',
    },
  },
  {
    id: 'auto_recall',
    scope: 'sector',
    targetSectors: ['automotive'],
    direction: -1,
    magnitudeBps: 540,
    durationTicks: 9,
    titles: {
      hr: 'Rideout Customs otkrio serijski kvar u sektoru {sector}',
      en: 'Rideout Customs flags major defect in {sector}',
    },
    bodies: {
      hr: 'Mehaničari u Tequesti prijavili su grešku kočnica na modelima tvrtke {company} ({ticker}).',
      en: 'Leonida mechanics flagged a braking defect affecting {company} ({ticker}) chassis.',
    },
  },
  {
    id: 'merger_rumour',
    scope: 'company',
    direction: 1,
    magnitudeBps: 760,
    durationTicks: 7,
    titles: {
      hr: 'Glasine o preuzimanju tvrtke {company} s Ocean Beacha',
      en: 'Buyout talks swirl around {company}',
    },
    bodies: {
      hr: 'Izvori bliski Starfish Islandu tvrde da konzorcij priprema ponudu za {ticker}.',
      en: 'Starfish Island financiers hint a syndicate is preparing a premium bid for {ticker}.',
    },
  },
  {
    id: 'tropical_storm',
    scope: 'sector',
    targetSectors: ['energy', 'shipping'],
    direction: -1,
    magnitudeBps: 650,
    durationTicks: 10,
    titles: {
      hr: 'Tropska oluja nad Key Lentom zatvorila terminale',
      en: 'Tropical storm off Key Lento halts {sector}',
    },
    bodies: {
      hr: 'Snažan ciklon preko Grassriversa i obale Leonide zaustavlja brodove i cisterne.',
      en: 'A coastal cyclone across the Leonida Keys forced emergency shutdowns at docks and depots.',
    },
  },
  {
    id: 'regulator_fine',
    scope: 'company',
    direction: -1,
    magnitudeBps: 500,
    durationTicks: 7,
    titles: {
      hr: 'Država Leonida kaznila {company} zbog utaje',
      en: 'Leonida regulators slap heavy fine on {company}',
    },
    bodies: {
      hr: 'Inspekcija je izrekla višemilijunsku kaznu tvrtki {company} ({ticker}).',
      en: 'State compliance officers issued a steep penalty against {company} ({ticker}).',
    },
  },
  {
    id: 'vault_heist',
    scope: 'sector',
    targetSectors: ['private_security', 'hospitality_gaming'],
    direction: -1,
    magnitudeBps: 700,
    durationTicks: 9,
    titles: {
      hr: 'Raul Bautista i ekipa izveli drsku pljačku trezora',
      en: 'Daring vault heist rattles {sector} in Vice City',
    },
    bodies: {
      hr: 'Maskirani pljačkaši probili su osiguranje u zoni Ocean Beach; dionice {ticker} tonu.',
      en: 'A veteran heist crew breached a flagship Ocean Beach vault, shaking {ticker} investors.',
    },
  },
  {
    id: 'tourism_boom',
    scope: 'sector',
    targetSectors: ['hospitality_gaming', 'air_charter'],
    direction: 1,
    magnitudeBps: 600,
    durationTicks: 9,
    titles: {
      hr: 'Rekordna sezona na Ocean Beachu i VCIA aerodromu',
      en: 'Record tourist wave packs Ocean Beach and VCIA',
    },
    bodies: {
      hr: 'Letovi za Vice City i klubovi oko Rialto Islandsa bilježe rekordnu zaradu.',
      en: 'Private charters into VCIA and Ocean Beach nightlife hit 98% peak capacity.',
    },
  },
  {
    id: 'patent_breakthrough',
    scope: 'sector',
    targetSectors: ['pharma'],
    direction: 1,
    magnitudeBps: 820,
    durationTicks: 8,
    titles: {
      hr: '{company} lansirao novi hit-lijek na tržište Leonide',
      en: '{company} wins fast-track approval for new formula',
    },
    bodies: {
      hr: 'Novi preparat tvrtke {company} ({ticker}) rasprodan je u svim 24/7 i Bodega 305 trgovinama.',
      en: 'New trial results pushed {company} ({ticker}) into every 24/7 across Leonida.',
    },
  },
  {
    id: 'clinical_setback',
    scope: 'sector',
    targetSectors: ['pharma'],
    direction: -1,
    magnitudeBps: 780,
    durationTicks: 8,
    titles: {
      hr: 'Zastoj u laboratoriju ruši dionice {company}',
      en: 'Lab trial setback hits {company} shares',
    },
    bodies: {
      hr: 'Dodatne provjere zaustavile su distribuciju proizvoda tvrtke {company} ({ticker}).',
      en: 'Safety reviewers ordered extended testing for {company} ({ticker}).',
    },
  },
  {
    id: 'market_liquidity_boom',
    scope: 'market',
    direction: 1,
    magnitudeBps: 420,
    durationTicks: 10,
    titles: {
      hr: 'BuckMe i banke spuštaju kamate — euforija na BAWSAQ-u',
      en: 'Cheap credit sparks broad BAWSAQ Leonida rally',
    },
    bodies: {
      hr: 'Snažan priljev kapitala u Vice City podiže sve indekse na BAWSAQ burzi.',
      en: 'Lower lending rates fueled aggressive buying across all BAWSAQ Leonida sectors.',
    },
  },
  {
    id: 'market_flash_crash',
    scope: 'market',
    direction: -1,
    magnitudeBps: 480,
    durationTicks: 9,
    titles: {
      hr: 'Panika na BAWSAQ-u nakon blokade bankovnih transakcija',
      en: 'Liquidity freeze triggers sharp BAWSAQ sell-off',
    },
    bodies: {
      hr: 'Naglo zamrzavanje kreditnih linija izazvalo je rasprodaju diljem Leonide.',
      en: 'Sudden tightening in regional credit sparked broad sell orders across BAWSAQ.',
    },
  },
  {
    id: 'port_congestion',
    scope: 'sector',
    targetSectors: ['logistics', 'shipping'],
    direction: -1,
    magnitudeBps: 460,
    durationTicks: 8,
    titles: {
      hr: 'Zastoj u luci Vice City usporava sektor {sector}',
      en: 'Vice City Harbor gridlock squeezes {sector}',
    },
    bodies: {
      hr: 'Kontejnerski redovi pred lukom povećavaju troškove goriva i ležarine za {ticker}.',
      en: 'Berth queues at Vice City Harbor are driving up fuel burn and delays for {ticker}.',
    },
  },
  {
    id: 'freight_contract',
    scope: 'sector',
    targetSectors: ['logistics', 'shipping'],
    direction: 1,
    magnitudeBps: 510,
    durationTicks: 8,
    titles: {
      hr: 'Novi koridor kroz Leonida Keys puni prihode za {company}',
      en: 'Keys freight corridor contract boosts {company}',
    },
    bodies: {
      hr: 'Ekskluzivna dostava za hotele i Burger Shot lance diže promet tvrtke {company} ({ticker}).',
      en: 'Exclusive coastal supply routes lift volume forecasts for {company} ({ticker}).',
    },
  },
  {
    id: 'spectrum_auction',
    scope: 'sector',
    targetSectors: ['telecom', 'media'],
    direction: 1,
    magnitudeBps: 530,
    durationTicks: 7,
    titles: {
      hr: '{company} preuzeo 5G repetitore diljem Vice Cityja',
      en: '{company} wins prime Vice City metro spectrum',
    },
    bodies: {
      hr: 'Nova mreža daje tvrtki {company} ({ticker}) potpunu dominaciju signala u Leonidi.',
      en: 'Spectrum victory gives {company} ({ticker}) unbeatable coverage across Leonida.',
    },
  },
  {
    id: 'network_outage',
    scope: 'sector',
    targetSectors: ['telecom', 'utilities'],
    direction: -1,
    magnitudeBps: 470,
    durationTicks: 7,
    titles: {
      hr: 'Nestanak struje i signala pogodio Tequestu i Ocean Beach',
      en: 'Grid & signal outage hits Ocean Beach',
    },
    bodies: {
      hr: 'Kvar na trafostanici izazvao je val pritužbi protiv tvrtke {company} ({ticker}).',
      en: 'A substation failure triggered outages and scrutiny for {company} ({ticker}).',
    },
  },
  {
    id: 'mineral_vein',
    scope: 'sector',
    targetSectors: ['mining'],
    direction: 1,
    magnitudeBps: 690,
    durationTicks: 8,
    titles: {
      hr: '{company} pronašao bogata nalazišta na rubu Grassriversa',
      en: '{company} strikes rich deposits near Grassrivers',
    },
    bodies: {
      hr: 'Geolozi potvrđuju rekordne zalihe na koncesiji tvrtke {company} ({ticker}).',
      en: 'Surveyors confirmed massive reserves at a {company} ({ticker}) site.',
    },
  },
  {
    id: 'mine_strike',
    scope: 'sector',
    targetSectors: ['mining'],
    direction: -1,
    magnitudeBps: 560,
    durationTicks: 8,
    titles: {
      hr: 'Štrajk vozača kamiona zaustavio {company}',
      en: 'Hauler walkout pauses {company} operations',
    },
    bodies: {
      hr: 'Cisterne i teški kamioni stoje pred pogonima tvrtke {company} ({ticker}).',
      en: 'Labor negotiations stalled overnight, halting shipments for {company} ({ticker}).',
    },
  },
  {
    id: 'security_contract',
    scope: 'sector',
    targetSectors: ['private_security'],
    direction: 1,
    magnitudeBps: 640,
    durationTicks: 8,
    titles: {
      hr: '{company} dobio ugovor čuvanja Leaf Links i banaka',
      en: '{company} lands Leaf Links & bank patrol deal',
    },
    bodies: {
      hr: 'Oklopna vozila tvrtke {company} ({ticker}) preuzimaju zaštitu najbogatijih četvrti.',
      en: 'Armored units from {company} ({ticker}) won multi-year escort contracts.',
    },
  },
  {
    id: 'ev_breakthrough',
    scope: 'sector',
    targetSectors: ['automotive'],
    direction: 1,
    magnitudeBps: 610,
    durationTicks: 8,
    titles: {
      hr: 'Novi V8 i sportski modeli dižu {company} u vrh prodaje',
      en: 'New flagship lineup lifts {company} showroom sales',
    },
    bodies: {
      hr: 'Autosaloni u Vice Cityju bilježe liste čekanja za modele tvrtke {company} ({ticker}).',
      en: 'Dealerships across Vice City report record pre-orders for {company} ({ticker}).',
    },
  },
  {
    id: 'fuel_spike',
    scope: 'sector',
    targetSectors: ['energy'],
    direction: 1,
    magnitudeBps: 590,
    durationTicks: 8,
    titles: {
      hr: 'Cijene goriva na pumpama pune blagajnu {company}',
      en: 'Pump price surge boosts {company} margins',
    },
    bodies: {
      hr: 'Zbog obveznog točenja goriva diljem Leonide, prihodi {company} ({ticker}) snažno rastu.',
      en: 'Higher state fuel demand lifted station margins across {company} ({ticker}).',
    },
  },
  {
    id: 'jet_inspection',
    scope: 'sector',
    targetSectors: ['air_charter'],
    direction: -1,
    magnitudeBps: 570,
    durationTicks: 8,
    titles: {
      hr: 'Kontrola u bazi Mile Zero prizemljila dio flote {company}',
      en: 'Mile Zero inspection grounds part of {company} fleet',
    },
    bodies: {
      hr: 'Zračna kontrola na VCIA naložila je hitan pregled letjelica {ticker}.',
      en: 'Aviation inspectors at VCIA ordered turbine checks on {ticker} aircraft.',
    },
  },
  {
    id: 'viral_hit',
    scope: 'sector',
    targetSectors: ['media'],
    direction: 1,
    magnitudeBps: 840,
    durationTicks: 7,
    titles: {
      hr: 'Real Dimez i Dre’Quan srušili rekorde za {company}',
      en: 'Real Dimez viral drop smashes records for {company}',
    },
    bodies: {
      hr: 'Novi singl dua Real Dimez (Bae-Luxe & Roxy) donosi milijunske preglede za {company} ({ticker}).',
      en: 'Dre’Quan Priest and Real Dimez topped Vice City charts under {company} ({ticker}).',
    },
  },
  {
    id: 'ad_boycott',
    scope: 'sector',
    targetSectors: ['media'],
    direction: -1,
    magnitudeBps: 660,
    durationTicks: 8,
    titles: {
      hr: 'Sponzori poput Bean Machinea povlače reklame iz {company}',
      en: 'Sponsors like Bean Machine pull ads from {company}',
    },
    bodies: {
      hr: 'Skandal uživo na radiju prisilio je brendove na privremenu obustavu oglasa za {ticker}.',
      en: 'An on-air scandal prompted Bean Machine and Burger Shot to pause {ticker} deals.',
    },
  },
  {
    id: 'grid_subsidy',
    scope: 'sector',
    targetSectors: ['utilities'],
    direction: 1,
    magnitudeBps: 360,
    durationTicks: 9,
    titles: {
      hr: 'Državna potpora za obnovu mreže tvrtke {company}',
      en: 'State infrastructure grant awarded to {company}',
    },
    bodies: {
      hr: 'Stabilni prihodi i ulaganja u mrežu jačaju poziciju tvrtke {company} ({ticker}).',
      en: 'Modernization grants strengthen steady cashflow for {company} ({ticker}).',
    },
  },
  {
    id: 'tax_windfall',
    scope: 'market',
    direction: 1,
    magnitudeBps: 380,
    durationTicks: 8,
    titles: {
      hr: 'Porezne olakšice u Leonidi potiču rast BAWSAQ indeksa',
      en: 'Leonida tax relief bill lifts BAWSAQ sentiment',
    },
    bodies: {
      hr: 'Vlasti Leonide podržale su paket mjera za poticanje lokalnih ulaganja.',
      en: 'Lawmakers backed a corporate tax break favoring Vice City equities.',
    },
  },
  {
    id: 'tariff_threat',
    scope: 'market',
    direction: -1,
    magnitudeBps: 410,
    durationTicks: 8,
    titles: {
      hr: 'Nove carine u luci hlade optimizam na BAWSAQ-u',
      en: 'Port tariffs cool BAWSAQ trading floors',
    },
    bodies: {
      hr: 'Skuplji uvoz pritišće trgovce poput Phil’s Ammu-Nationa i prijevoznike.',
      en: 'Higher import duties weighed on retailers like Ammu-Nation and haulers.',
    },
  },
  {
    id: 'insider_buyback',
    scope: 'company',
    direction: 1,
    magnitudeBps: 550,
    durationTicks: 7,
    titles: {
      hr: 'Boobie Ike i uprava najavljuju otkup dionica {company}',
      en: '{company} announces aggressive share buyback',
    },
    bodies: {
      hr: 'Uprava tvrtke {company} ({ticker}) poručuje da je dionica snažno podcijenjena.',
      en: 'Executives at {company} ({ticker}) authorized a major treasury buyback.',
    },
  },
  {
    id: 'executive_exit',
    scope: 'company',
    direction: -1,
    magnitudeBps: 520,
    durationTicks: 7,
    titles: {
      hr: 'Iznenadna racija i odlazak direktora u {company}',
      en: 'Surprise raid & CFO exit unsettles {company}',
    },
    bodies: {
      hr: 'Cal Hampton javlja s radio-veze da su inspektori posjetili sjedište {company} ({ticker}).',
      en: 'Chatter on Coast Guard scanners hints at leadership turmoil at {company} ({ticker}).',
    },
  },
  {
    id: 'tech_upgrade',
    scope: 'company',
    direction: 1,
    magnitudeBps: 490,
    durationTicks: 7,
    titles: {
      hr: '{company} integrira WAiNK sustav i reže troškove',
      en: '{company} integrates WAiNK tech to cut costs',
    },
    bodies: {
      hr: 'Analitičari očekuju veći profit za {company} ({ticker}) u sljedećem ciklusu.',
      en: 'Analysts raised forward margin targets for {company} ({ticker}).',
    },
  },
  {
    id: 'cyber_breach',
    scope: 'company',
    direction: -1,
    magnitudeBps: 630,
    durationTicks: 8,
    titles: {
      hr: 'Hakerski napad zaključao servere tvrtke {company}',
      en: 'Cyber breach hits {company} internal systems',
    },
    bodies: {
      hr: 'Stručnjaci u Vice Cityju hitno krpaju sigurnosne rupe tvrtke {company} ({ticker}).',
      en: 'Incident teams are restoring isolated servers at {company} ({ticker}).',
    },
  },
  {
    id: 'vip_gala',
    scope: 'sector',
    targetSectors: ['hospitality_gaming'],
    direction: 1,
    magnitudeBps: 580,
    durationTicks: 7,
    titles: {
      hr: 'VIP noć u klubu {company} srušila sve rekorde prometa',
      en: 'VIP gala night at {company} smashes turnover records',
    },
    bodies: {
      hr: 'Boobie Ike slavi rekordni vikend u klubu {company} ({ticker}) na Ocean Beachu.',
      en: 'Boobie Ike celebrated record weekend VIP turnover at {company} ({ticker}).',
    },
  },
];
