// 32 original news event templates (HR & EN) with placeholders:
// {company}, {ticker}, {sector}

export const EVENT_TEMPLATES = [
  {
    id: 'earnings_beat',
    scope: 'company',
    direction: 1,
    magnitudeBps: 620,
    durationTicks: 8,
    titles: {
      hr: '{company} nadmašio kvartalne prognoze dobiti',
      en: '{company} beats quarterly earnings expectations',
    },
    bodies: {
      hr: 'Izvješće tvrtke {company} ({ticker}) pokazuje neočekivano snažan rast marži i narudžbi.',
      en: '{company} ({ticker}) reported stronger-than-expected margins and rising institutional demand.',
    },
  },
  {
    id: 'earnings_miss',
    scope: 'company',
    direction: -1,
    magnitudeBps: 580,
    durationTicks: 8,
    titles: {
      hr: '{company} razočarao ulagače padom prihoda',
      en: '{company} misses quarterly revenue guidance',
    },
    bodies: {
      hr: 'Troškovi poslovanja pritisnuli su bilancu tvrtke {company} ({ticker}) u ovom tromjesečju.',
      en: 'Rising operating costs weighed heavily on {company} ({ticker}) quarterly results.',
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
      hr: 'Masovni opoziv vozila u sektoru {sector}',
      en: 'Major safety recall hits {sector} manufacturers',
    },
    bodies: {
      hr: 'Inspektori su otkrili softversku grešku kočionog sustava koja pogađa {company} ({ticker}).',
      en: 'Safety regulators flagged a braking firmware defect affecting {company} ({ticker}).',
    },
  },
  {
    id: 'merger_rumour',
    scope: 'company',
    direction: 1,
    magnitudeBps: 760,
    durationTicks: 7,
    titles: {
      hr: 'Glasine o preuzimanju tvrtke {company}',
      en: 'Buyout talks swirl around {company}',
    },
    bodies: {
      hr: 'Kuloari u centru spominju konzorcij investitora spreman ponuditi premiju za {ticker}.',
      en: 'Downtown dealmakers hint a private syndicate is preparing a premium bid for {ticker}.',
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
      hr: 'Tropska oluja zatvorila terminale za {sector}',
      en: 'Tropical storm halts {sector} coastal terminals',
    },
    bodies: {
      hr: 'Snažan ciklon na obali Leonide privremeno zaustavlja tankere i platforme.',
      en: 'A fast-moving coastal storm forced temporary shutdowns across Leonida docks and rigs.',
    },
  },
  {
    id: 'regulator_fine',
    scope: 'company',
    direction: -1,
    magnitudeBps: 500,
    durationTicks: 7,
    titles: {
      hr: 'Regulator kaznio {company} zbog kršenja pravila',
      en: 'Regulators slap heavy fine on {company}',
    },
    bodies: {
      hr: 'Državna agencija izrekla je višemilijunsku kaznu tvrtki {company} ({ticker}).',
      en: 'Compliance authorities issued a steep penalty against {company} ({ticker}).',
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
      hr: 'Drska pljačka trezora potresla {sector}',
      en: 'Daring vault heist rattles {sector} stocks',
    },
    bodies: {
      hr: 'Neidentificirana ekipa probila je osiguranje resorta; osiguravatelji najavljuju revizije.',
      en: 'A coordinated crew breached a flagship resort vault, prompting urgent security audits.',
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
      hr: 'Rekordna turistička sezona puni {sector}',
      en: 'Record tourist wave lifts {sector} outlook',
    },
    bodies: {
      hr: 'Popunjenost luksuznih letova i hotela u Leonidi dosegla je vrhunac godine.',
      en: 'Private charters and beachfront resorts across Leonida report 98% peak occupancy.',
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
      hr: '{company} dobio odobrenje za novi patent',
      en: '{company} secures fast-track patent approval',
    },
    bodies: {
      hr: 'Klinička ispitivanja tvrtke {company} ({ticker}) donijela su zeleno svjetlo regulatora.',
      en: 'Phase-three trial data pushed {company} ({ticker}) past final regulatory hurdles.',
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
      hr: 'Zastoj u laboratoriju koči {company}',
      en: 'Lab trial delay hits {company} shares',
    },
    bodies: {
      hr: 'Dodatni testovi usporavaju izlazak novog proizvoda tvrtke {company} ({ticker}).',
      en: 'Independent reviewers requested extended safety data from {company} ({ticker}).',
    },
  },
  {
    id: 'market_liquidity_boom',
    scope: 'market',
    direction: 1,
    magnitudeBps: 420,
    durationTicks: 10,
    titles: {
      hr: 'Središnja banka ubrizgava likvidnost u burzu',
      en: 'Central liquidity wave sparks broad LEX rally',
    },
    bodies: {
      hr: 'Snižene kamatne stope potiču snažan val kupnji na cijeloj Leonida burzi.',
      en: 'Lower benchmark rates fueled aggressive risk-on buying across all LEX sectors.',
    },
  },
  {
    id: 'market_flash_crash',
    scope: 'market',
    direction: -1,
    magnitudeBps: 480,
    durationTicks: 9,
    titles: {
      hr: 'Panika na tržištu nakon blokade kredita',
      en: 'Credit freeze triggers sharp market sell-off',
    },
    bodies: {
      hr: 'Iznenadna kontrakcija kratkoročnih kredita ruši indekse diljem Leonide.',
      en: 'Sudden tightening in overnight credit lines sparked broad sell orders across LEX.',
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
      hr: 'Zagušenje luka usporava sektor {sector}',
      en: 'Port gridlock squeezes {sector} margins',
    },
    bodies: {
      hr: 'Kontejnerski redovi pred lukom povećavaju troškove goriva i osiguranja.',
      en: 'Weeks-long berth queues are driving up fuel burn and demurrage fees.',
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
      hr: 'Veliki državni ugovor za prijevoz u sektoru {sector}',
      en: 'Mega-corridor contract boosts {sector} operators',
    },
    bodies: {
      hr: 'Novi carinski koridor otvara brže rute i veće naknade za {company} ({ticker}).',
      en: 'A new coastal freight corridor lifts volume forecasts for {company} ({ticker}).',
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
      hr: '{company} osvojio ključne frekvencije nove mreže',
      en: '{company} wins prime next-gen spectrum rights',
    },
    bodies: {
      hr: 'Pobjeda na dražbi daje tvrtki {company} ({ticker}) prednost u brzom prijenosu podataka.',
      en: 'Auction victory gives {company} ({ticker}) a decisive edge in metro coverage.',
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
      hr: 'Prekid sustava ostavio tisuće korisnika bez veze',
      en: 'Grid outage disrupts service across metro district',
    },
    bodies: {
      hr: 'Tehnički kvar na čvorištu izazvao je kritike na račun tvrtke {company} ({ticker}).',
      en: 'A substation failure triggered service credits and scrutiny for {company} ({ticker}).',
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
      hr: '{company} otkrio bogato ležište rijetkih metala',
      en: '{company} uncovers high-grade mineral seam',
    },
    bodies: {
      hr: 'Geolozi potvrđuju rekordnu čistoću rude na koncesiji tvrtke {company} ({ticker}).',
      en: 'Core samples confirmed exceptional ore density at a {company} ({ticker}) site.',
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
      hr: 'Štrajk radnika zaustavio pogone tvrtke {company}',
      en: 'Labor walkout pauses {company} extraction',
    },
    bodies: {
      hr: 'Sindikati traže bolje uvjete rada dok isporuke rude stoje na mjestu.',
      en: 'Union negotiations stalled overnight, halting shipments from key quarries.',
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
      hr: '{company} potpisao milijunski ugovor zaštite luka',
      en: '{company} lands multi-year port security deal',
    },
    bodies: {
      hr: 'Gradska uprava povjerila je nadzor ključnih terminala tvrtki {company} ({ticker}).',
      en: 'Municipal authorities awarded terminal patrol rights to {company} ({ticker}).',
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
      hr: 'Nova generacija pogona diže {company} u vrh',
      en: 'Next-gen drivetrain rollout lifts {company}',
    },
    bodies: {
      hr: 'Prednarudžbe za novi model tvrtke {company} ({ticker}) srušile su lokalne rekorde.',
      en: 'Pre-orders for the flagship chassis from {company} ({ticker}) doubled projections.',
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
      hr: 'Rast cijena sirove nafte puni blagajnu {company}',
      en: 'Crude price surge boosts {company} profits',
    },
    bodies: {
      hr: 'Globalni manjak zaliha diže marže rafinerija u sektoru {sector}.',
      en: 'Tighter regional supply lifted refining spreads across the {sector} sector.',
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
      hr: 'Izvanredna inspekcija prizemljila flotu {company}',
      en: 'Aviation directive grounds part of {company} fleet',
    },
    bodies: {
      hr: 'Uprava za zračni promet naložila je hitan pregled turbina kod {ticker}.',
      en: 'Inspectors ordered mandatory turbine checks across select {ticker} aircraft.',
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
      hr: 'Nova serija tvrtke {company} srušila rekorde gledanosti',
      en: '{company} flagship series breaks streaming records',
    },
    bodies: {
      hr: 'Oglašivači ulažu rekordne iznose u udarne termine mreže {company} ({ticker}).',
      en: 'Ad buyers scrambled for slots after {company} ({ticker}) topped viewer charts.',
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
      hr: 'Veliki oglašivači napuštaju {company}',
      en: 'Major sponsors pull campaigns from {company}',
    },
    bodies: {
      hr: 'Skandal u eteru prisilio je brendove na privremenu obustavu budžeta za {ticker}.',
      en: 'An on-air controversy prompted key advertisers to pause spend with {ticker}.',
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
      hr: 'Državna potpora za modernizaciju mreže {company}',
      en: 'Infrastructure grant awarded to {company}',
    },
    bodies: {
      hr: 'Stabilni prihodi i porezne olakšice jačaju poziciju tvrtke {company} ({ticker}).',
      en: 'Long-term modernization grants strengthen cashflow for {company} ({ticker}).',
    },
  },
  {
    id: 'tax_windfall',
    scope: 'market',
    direction: 1,
    magnitudeBps: 380,
    durationTicks: 8,
    titles: {
      hr: 'Najava poreznih olakšica potiče ulagače na burzi',
      en: 'Corporate tax relief bill lifts market sentiment',
    },
    bodies: {
      hr: 'Skupština Leonide podržala je paket mjera za poticanje domaćih ulaganja.',
      en: 'Lawmakers advanced a business-friendly tax package favoring local equities.',
    },
  },
  {
    id: 'tariff_threat',
    scope: 'market',
    direction: -1,
    magnitudeBps: 410,
    durationTicks: 8,
    titles: {
      hr: 'Nove uvozne carine hlade optimizam na LEX-u',
      en: 'New trade tariffs cool LEX trading floors',
    },
    bodies: {
      hr: 'Strah od skupljih sirovina pritišće industrijske i transportne dionice.',
      en: 'Concerns over higher import duties weighed on industrial and freight names.',
    },
  },
  {
    id: 'insider_buyback',
    scope: 'company',
    direction: 1,
    magnitudeBps: 550,
    durationTicks: 7,
    titles: {
      hr: '{company} pokreće otkup vlastitih dionica',
      en: '{company} announces aggressive share buyback',
    },
    bodies: {
      hr: 'Uprava tvrtke {company} ({ticker}) poručuje da je dionica podcijenjena.',
      en: 'Executives at {company} ({ticker}) authorized a sizable treasury repurchase.',
    },
  },
  {
    id: 'executive_exit',
    scope: 'company',
    direction: -1,
    magnitudeBps: 520,
    durationTicks: 7,
    titles: {
      hr: 'Iznenadni odlazak financijskog direktora u {company}',
      en: 'Sudden CFO departure unsettles {company}',
    },
    bodies: {
      hr: 'Tržište oprezno reagira na neočekivanu promjenu u vrhu tvrtke {company} ({ticker}).',
      en: 'Investors reacted cautiously to unexpected leadership turnover at {company} ({ticker}).',
    },
  },
  {
    id: 'tech_upgrade',
    scope: 'company',
    direction: 1,
    magnitudeBps: 490,
    durationTicks: 7,
    titles: {
      hr: '{company} automatizirao ključne procese i reže troškove',
      en: '{company} automation rollout trims operating costs',
    },
    bodies: {
      hr: 'Analitičari očekuju brži rast neto dobiti za {company} ({ticker}) idući mjesec.',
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
      hr: 'Hakerski napad privremeno zaključao baze {company}',
      en: 'Ransomware breach hits {company} internal systems',
    },
    bodies: {
      hr: 'Stručnjaci za sigurnost saniraju štetu u sustavima tvrtke {company} ({ticker}).',
      en: 'Incident responders are restoring isolated servers at {company} ({ticker}).',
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
      hr: 'Veliki turnir privukao milijunaše u {company}',
      en: 'High-roller championship fills {company} tables',
    },
    bodies: {
      hr: 'Vikend prihodi u lancu {company} ({ticker}) nadmašili su sva predviđanja.',
      en: 'Weekend VIP turnover at {company} ({ticker}) smashed seasonal records.',
    },
  },
];
