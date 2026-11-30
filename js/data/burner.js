// Burner Contacts, Rep Perks, Storyline Chapters, Bleeter Feed & Deterministic SMS Scenarios (HR & EN)

export const BURNER_CONTACTS = [
  {
    id: 'lucia',
    name: 'Lucia Caminos',
    color: '#ff4d8d',
    initials: 'LC',
    role: { hr: 'Partner · Teren & Bijeg', en: 'Partner · Ground & Getaway' },
  },
  {
    id: 'cal',
    name: 'Cal Hampton',
    color: '#00e5c3',
    initials: 'CH',
    role: { hr: 'Radio Skener & BAWSAQ', en: 'Radio Scanner & BAWSAQ' },
  },
  {
    id: 'boobie',
    name: 'Boobie Ike',
    color: '#fb7185',
    initials: 'BI',
    role: { hr: 'Jack of Hearts · Nekretnine', en: 'Jack of Hearts · Real Estate' },
  },
  {
    id: 'drequan',
    name: "Dre'Quan Priest",
    color: '#a855f7',
    initials: 'DP',
    role: { hr: 'Only Raw Records', en: 'Only Raw Records' },
  },
  {
    id: 'raul',
    name: 'Raul Bautista',
    color: '#fbbf24',
    initials: 'RB',
    role: { hr: 'Sindikat Pljačke', en: 'Syndicate Heists' },
  },
  {
    id: 'brian',
    name: 'Brian Heder',
    color: '#38bdf8',
    initials: 'BH',
    role: { hr: 'Leonida Keys · Luka', en: 'Leonida Keys · Docks' },
  },
];

export const BURNER_CONTACT_MAP = Object.fromEntries(BURNER_CONTACTS.map((c) => [c.id, c]));

// Passive mechanical perks unlocked at Rep 25 / 50 / 75 / 100
export const CONTACT_PERK_TIERS = {
  lucia: [
    { rep: 25, key: 'perk_lucia_25', hr: '+4% šanse na pljačkama', en: '+4% Heist odds' },
    { rep: 50, key: 'perk_lucia_50', hr: '-20% Heat na bijegu', en: '-20% Heat gain on getaway' },
    { rep: 75, key: 'perk_lucia_75', hr: '+10% plijena u pljačkama', en: '+10% Heist haul bonus' },
    { rep: 100, key: 'perk_lucia_100', hr: 'Partner Uzimanje: 0% udjela u pljački', en: 'Partner Sync: 0% Crew Cut on Heists' },
  ],
  cal: [
    { rep: 25, key: 'perk_cal_25', hr: '100% točan Weazel fact-check', en: 'Sharper Weazel signal intel' },
    { rep: 50, key: 'perk_cal_50', hr: '-15% trošak DarkWeb Bot Pumpa', en: '-15% DarkWeb Pump fee' },
    { rep: 75, key: 'perk_cal_75', hr: '-25% VCPD cijena mita', en: '-25% VCPD bribe cost' },
    { rep: 100, key: 'perk_cal_100', hr: '+2 ticka kraći Pump cooldown', en: '-2 ticks Pump cooldown' },
  ],
  boobie: [
    { rep: 25, key: 'perk_boobie_25', hr: '+5% prihod nekretnina', en: '+5% Property gross rent' },
    { rep: 50, key: 'perk_boobie_50', hr: '-5% pranje prljavog novca', en: '-5% Street wash cut' },
    { rep: 75, key: 'perk_boobie_75', hr: '+10% prihod nekretnina', en: '+10% Property gross rent' },
    { rep: 100, key: 'perk_boobie_100', hr: '0% provizije na pranje bez lokala', en: '0% Wash fee even without properties' },
  ],
  drequan: [
    { rep: 25, key: 'perk_dre_25', hr: '+6% nagrada uličnih utrka', en: '+6% Street race payouts' },
    { rep: 50, key: 'perk_dre_50', hr: '+15% nagrada dnevnih misija', en: '+15% Hustle mission payout' },
    { rep: 75, key: 'perk_dre_75', hr: '+12% nagrada uličnih utrka', en: '+12% Street race payouts' },
    { rep: 100, key: 'perk_dre_100', hr: '+10% dividende na dionice', en: '+10% BAWSAQ dividend boost' },
  ],
  raul: [
    { rep: 25, key: 'perk_raul_25', hr: '+5% šanse na pljačkama', en: '+5% Heist success odds' },
    { rep: 50, key: 'perk_raul_50', hr: '-25% trošak mita i Heat kazni', en: '-25% Bribe & Heat spike' },
    { rep: 75, key: 'perk_raul_75', hr: '+12% plijena u pljačkama', en: '+12% Heist haul bonus' },
    { rep: 100, key: 'perk_raul_100', hr: '+8% šanse na svim Sindikat Opovima', en: '+8% Global Vice Ops odds' },
  ],
  brian: [
    { rep: 25, key: 'perk_brian_25', hr: '+8% isplata Dark Dropova', en: '+8% Dark Drop payouts' },
    { rep: 50, key: 'perk_brian_50', hr: '-10% troškovi održavanja lokala', en: '-10% Property upkeep discount' },
    { rep: 75, key: 'perk_brian_75', hr: '+15% Tribute iz kvartova', en: '+15% District Tribute payout' },
    { rep: 100, key: 'perk_brian_100', hr: '+2 dodatna Heat pada po ticku', en: '+2 extra Heat decay per tick' },
  ],
};

// Sequential 4-chapter GTA VI inspired Leonida storyline
export const STORY_CHAPTERS = [
  {
    id: 'ch1_gellhorn_shadows',
    minRankIdx: 0,
    contactId: 'lucia',
    title: { hr: 'Poglavlje I · Sjene Port Gellhorna', en: 'Chapter I · Port Gellhorn Shadows' },
    summary: {
      hr: 'Lucia: "Jason, našli smo rupu u rasporedu oklopnih kombija pokraj Uncle Jackove zalagaonice. Uzimamo li brzi keš sad ili čistimo trag za Calov skener?"',
      en: 'Lucia: "Jason, we found a gap in the armored van schedule near Port Gellhorn Pawn. Grab the fast cash now or wire the scanner for Cal?"',
    },
    choices: [
      {
        id: 'ch1_grab',
        label: { hr: 'Brzi prepad (+$3,500, +10 Heat)', en: 'Hit the drop (+$3,500, +10 Heat)' },
        cashDeltaCents: 350_000,
        heatDelta: 10,
        repBoosts: { lucia: 15, raul: 5 },
      },
      {
        id: 'ch1_wire',
        label: { hr: 'Spoji Calov skener (+$1,800, +15 Rep)', en: 'Wire Cal scanner (+$1,800, +15 Rep)' },
        cashDeltaCents: 180_000,
        heatDelta: 0,
        repBoosts: { lucia: 12, cal: 15 },
      },
    ],
  },
  {
    id: 'ch2_grassrivers_crossing',
    minRankIdx: 1,
    contactId: 'brian',
    title: { hr: 'Poglavlje II · Kroz Grassrivers močvaru', en: 'Chapter II · Grassrivers Crossing' },
    summary: {
      hr: 'Brian Heder: "Dva sanduka su zapela u kanalima Grassriversa dok policija kruži helikopterom. Lucia čeka na airboat gatu — tvoja odluka?"',
      en: 'Brian Heder: "Two crates are stuck in the Grassrivers channels with choppers overhead. Lucia is waiting at the airboat dock — your call?"',
    },
    choices: [
      {
        id: 'ch2_run_swamp',
        label: { hr: 'Gliserom kroz trstiku (+$12,000, +12 Heat)', en: 'Run the reeds (+$12,000, +12 Heat)' },
        cashDeltaCents: 1_200_000,
        heatDelta: 12,
        repBoosts: { lucia: 12, brian: 16 },
      },
      {
        id: 'ch2_flip_manifest',
        label: { hr: 'Prodaj koordinate Boobieju (+$7,500, -5 Heat)', en: 'Sell drop coords (+$7,500, -5 Heat)' },
        cashDeltaCents: 750_000,
        heatDelta: -5,
        repBoosts: { boobie: 16, lucia: 10 },
      },
    ],
  },
  {
    id: 'ch3_rialto_protocol',
    minRankIdx: 2,
    contactId: 'raul',
    title: { hr: 'Poglavlje III · Rialto Protokol', en: 'Chapter III · Rialto Protocol' },
    summary: {
      hr: 'Raul Bautista: "Vrijeme je za ozbiljan novac. Svi kanali oko Starfish Islanda i Jack of Heartsa su pod našim nadzorom. Koji je plan?"',
      en: 'Raul Bautista: "Time for real weight. Every bridge around Starfish Island and Jack of Hearts is mapped out. What is the play?"',
    },
    choices: [
      {
        id: 'ch3_vault_breach',
        label: { hr: 'Pritisni Rialto trezor (+$45,000, +18 Heat)', en: 'Crack Rialto vault (+$45,000, +18 Heat)' },
        cashDeltaCents: 4_500_000,
        heatDelta: 18,
        repBoosts: { raul: 18, lucia: 15 },
      },
      {
        id: 'ch3_club_front',
        label: { hr: 'Operi kroz Jack of Hearts (+$28,000, +Rep)', en: 'Wash via club VIP (+$28,000, +Rep)' },
        cashDeltaCents: 2_800_000,
        heatDelta: 2,
        repBoosts: { boobie: 18, drequan: 14, lucia: 10 },
      },
    ],
  },
  {
    id: 'ch4_leonida_legends',
    minRankIdx: 4,
    contactId: 'lucia',
    title: { hr: 'Poglavlje IV · Vladari Leonide', en: 'Chapter IV · Rulers of Leonida' },
    summary: {
      hr: 'Lucia: "Od motela u Keysima do tornjeva Vice Cityja — cijeli poluotok zna naša imena. Kako zatvaramo krug?"',
      en: 'Lucia: "From a Keys motel room to Vice City towers — the whole peninsula knows our names. How do we close the circle?"',
    },
    choices: [
      {
        id: 'ch4_syndicate_crown',
        label: { hr: 'Preuzmi BAWSAQ & Luke (+$150,000)', en: 'Seize BAWSAQ & Ports (+$150,000)' },
        cashDeltaCents: 15_000_000,
        heatDelta: 15,
        repBoosts: { lucia: 25, cal: 15, raul: 15, boobie: 15, drequan: 15, brian: 15 },
      },
      {
        id: 'ch4_ghost_empire',
        label: { hr: 'Čisti izlaz bez traga (+$110,000, -35 Heat)', en: 'Clean ghost exit (+$110,000, -35 Heat)' },
        cashDeltaCents: 11_000_000,
        heatDelta: -35,
        repBoosts: { lucia: 25, cal: 20, brian: 15 },
      },
    ],
  },
];

export const BURNER_SCENARIOS = [
  {
    id: 'cal_short_signal',
    contactId: 'cal',
    tickerRef: 'GRP',
    minTierStakeCents: 150_000,
    prompt: {
      hr: 'Uhvatio sam kodiranu dojavu Obalne straže: {ticker} gubi ugovor za luku. Hoćeš da poguramo glasinu na Bleeteru ili samo uzmeš tihu dojavu?',
      en: 'Caught an encrypted Coast Guard ping: {ticker} is about to lose a harbor contract. Push the rumor on Bleeter or play it quiet?',
    },
    choices: [
      {
        id: 'push',
        label: { hr: 'Plati botove ($1.5k → ~2x)', en: 'Fund Bleeter bots ($1.5k → ~2x)' },
        stakeCents: 150_000,
        payoutCents: 310_000,
        baseWinPct: 74,
        repDelta: 8,
        replyOk: {
          hr: 'Dionica je zatresla u roku minute. Naš short je prošao čisto, evo tvog dijela.',
          en: 'Stock shook within sixty seconds. Our side-bet cleared clean — here is your cut.',
        },
        replyFail: {
          hr: 'Whiz Wireless je blokirao bot račune prije zatvaranja. Ovaj put smo u minusu.',
          en: 'Whiz Wireless flagged the burner bots before close. Took a loss this time.',
        },
      },
      {
        id: 'quiet',
        label: { hr: 'Uzmi tiho (+$450 i +Rep)', en: 'Play quiet (+$450 & +Rep)' },
        stakeCents: 0,
        payoutCents: 45_000,
        baseWinPct: 100,
        repDelta: 10,
        replyOk: {
          hr: 'Pametno. BAWSAQ ti je čist, a ja spremam jaču frekvenciju za kasnije.',
          en: 'Smart move. Staying off the radar keeps us alive — sending a cut for staying sharp.',
        },
      },
    ],
  },
  {
    id: 'lucia_waffles_tip',
    contactId: 'lucia',
    tickerRef: 'JOH',
    minTierStakeCents: 120_000,
    prompt: {
      hr: 'Čekam te iza Hank’s Wafflesa u Port Gellhornu. Noćna smjena mijenja sef u 02:00 — idemo odmah po brzi plijen ili držimo stražu?',
      en: 'Waiting behind Hank’s Waffles in Port Gellhorn. Night shift swaps the safe at 02:00 — hit it fast or cover the perimeter?',
    },
    choices: [
      {
        id: 'breach',
        label: { hr: 'Uleti zajedno ($1.2k → $2.7k)', en: 'Move in together ($1.2k → $2.7k)' },
        stakeCents: 120_000,
        payoutCents: 270_000,
        baseWinPct: 79,
        repDelta: 11,
        replyOk: {
          hr: 'Savršen tajming, Jason! Očistili smo blagajnu i nestali prije prvih sirena.',
          en: 'Perfect timing, Jason! Cleared the register and vanished before the first siren.',
        },
        replyFail: {
          hr: 'VCPD patrola je skrenula u uličicu — morali smo se izvući praznih ruku.',
          en: 'VCPD cruiser turned into the alley — had to bail empty-handed.',
        },
      },
      {
        id: 'wheelman',
        label: { hr: 'Drži upaljen motor (+$550)', en: 'Run getaway car (+$550)' },
        stakeCents: 0,
        payoutCents: 55_000,
        baseWinPct: 100,
        repDelta: 10,
        replyOk: {
          hr: 'Znala sam da mogu računati na tebe za volanom. Evo tvog dijela.',
          en: 'Knew I could count on you behind the wheel. Here is your cut.',
        },
      },
    ],
  },
  {
    id: 'lucia_getaway_sync',
    contactId: 'lucia',
    tickerRef: 'VPD',
    minTierStakeCents: 450_000,
    prompt: {
      hr: 'Našla sam garažu u Tequesti koja mijenja tablice za 90 sekundi. Ulažemo u lažne Vapid papire za idući bijeg?',
      en: 'Found a shop in Tequesta that swaps plates in 90 seconds. Split the fee for clean Vapid papers before our next run?',
    },
    choices: [
      {
        id: 'plates',
        label: { hr: 'Kupi papire ($4.5k → $9.8k)', en: 'Buy clean papers ($4.5k → $9.8k)' },
        stakeCents: 450_000,
        payoutCents: 980_000,
        baseWinPct: 76,
        repDelta: 12,
        replyOk: {
          hr: 'VCPD skeneri nas više uopće ne vide! Preprodali smo višak setova ekipi iz Keysa.',
          en: 'VCPD readers cannot flag us now! Flipped the extra plate sets to a Keys crew.',
        },
        replyFail: {
          hr: 'Majstor je nestao kad je čuo helikopter — propao polog.',
          en: 'Mechanic bolted when a chopper passed — lost the deposit.',
        },
      },
      {
        id: 'stash',
        label: { hr: 'Sakrij auto u Grassrivers (+$900)', en: 'Stash in Grassrivers (+$900)' },
        stakeCents: 0,
        payoutCents: 90_000,
        baseWinPct: 100,
        repDelta: 9,
        replyOk: {
          hr: 'Sigurno i tiho. Vidimo se na večerašnjem poslu.',
          en: 'Safe and quiet. See you on tonight’s job.',
        },
      },
    ],
  },
  {
    id: 'cal_radio_tap',
    contactId: 'cal',
    tickerRef: 'WHZ',
    minTierStakeCents: 400_000,
    prompt: {
      hr: 'Whiz Wireless testira novi repetitor iznad Starfish Islanda. Imam pristup testnom terminalu na 10 minuta.',
      en: 'Whiz Wireless is testing a new relay over Starfish Island. I have root on the test node for 10 minutes.',
    },
    choices: [
      {
        id: 'arbitrage',
        label: { hr: 'Uleti s $4k na arbitražu', en: 'Run $4k arbitrage' },
        stakeCents: 400_000,
        payoutCents: 820_000,
        baseWinPct: 72,
        repDelta: 9,
        replyOk: {
          hr: 'Milisekunda prednosti prije Weazel objave. Čista zarada na računu.',
          en: 'Beat the Weazel wire by milliseconds. Clean profits landed in BuckMe.',
        },
        replyFail: {
          hr: 'Signal je pukao usred prijenosa — morao sam spaliti karticu.',
          en: 'Relay dropped mid-order — had to burn the SIM card.',
        },
      },
      {
        id: 'log',
        label: { hr: 'Zapiši za kasnije (+12 Rep)', en: 'Archive signal (+12 Rep)' },
        stakeCents: 0,
        payoutCents: 30_000,
        baseWinPct: 100,
        repDelta: 12,
        replyOk: {
          hr: 'Pošteno, spremam ključ u bazu. Vidimo se na idućem valu.',
          en: 'Fair enough, logging the cipher. Catch you on the next wave.',
        },
      },
    ],
  },
  {
    id: 'boobie_vip_night',
    contactId: 'boobie',
    tickerRef: 'JOH',
    minTierStakeCents: 500_000,
    prompt: {
      hr: 'U Jack of Heartsu večeras dolaze veliki igrači iz Liberty Cityja. Treba mi partner za VIP ložu i privatno osiguranje.',
      en: 'High-rollers from Liberty City are flying in for Jack of Hearts tonight. Need a silent partner for the VIP room.',
    },
    choices: [
      {
        id: 'sponsor',
        label: { hr: 'Sponzoriraj ložu ($5k → $10.5k)', en: 'Bankroll VIP ($5k → $10.5k)' },
        stakeCents: 500_000,
        payoutCents: 1_050_000,
        baseWinPct: 76,
        repDelta: 10,
        replyOk: {
          hr: 'Ekipa je ispraznila cijeli šank i ostavila bakšu u zlatu. Evo tvog udjela!',
          en: 'They cleared out the top-shelf vault and tipped heavy. Wired your cut!',
        },
        replyFail: {
          hr: 'Izbila je tučnjava na parkingu, murja je zatvorila ulicu sat vremena prerano.',
          en: 'Brawl broke out by valet — VCPD shut the block down an hour early.',
        },
      },
      {
        id: 'guestlist',
        label: { hr: 'Pošalji poznanike (+$800)', en: 'Send VIP referrals (+$800)' },
        stakeCents: 0,
        payoutCents: 80_000,
        baseWinPct: 100,
        repDelta: 8,
        replyOk: {
          hr: 'Vrata su bila puna cijelu noć. Uvijek si dobrodošao u Ocean Beachu.',
          en: 'Door stayed packed all night. Always got a booth for you in Ocean Beach.',
        },
      },
    ],
  },
  {
    id: 'boobie_deed_flip',
    contactId: 'boobie',
    tickerRef: 'LWP',
    minTierStakeCents: 1_200_000,
    prompt: {
      hr: 'Jedan vlasnik lokala uz Ocean Drive mora hitno prodati najam prije inspekcije. Možemo ga stisnuti sad.',
      en: 'A storefront owner off Ocean Drive has to offload lease rights before city inspection. We can squeeze it now.',
    },
    choices: [
      {
        id: 'buyout',
        label: { hr: 'Uloži $12k u preprodaju', en: 'Put $12k into flip' },
        stakeCents: 1_200_000,
        payoutCents: 2_500_000,
        baseWinPct: 70,
        repDelta: 12,
        replyOk: {
          hr: 'Papiri potpisani u 20 minuta, fond odmah otkupio po duploj cijeni.',
          en: 'Deed signed in twenty minutes and resold to a developer at double.',
        },
        replyFail: {
          hr: 'Gradski ured je stavio zabranu na parcelu — novac zapeo u troškovima.',
          en: 'City slapped a freeze on the parcel — deal ate the deposit.',
        },
      },
      {
        id: 'pass',
        label: { hr: 'Proslijedi kontakt (+10 Rep)', en: 'Pass lead (+10 Rep)' },
        stakeCents: 0,
        payoutCents: 60_000,
        baseWinPct: 100,
        repDelta: 10,
        replyOk: {
          hr: 'Cijenim brzu reakciju, javljam čim stigne novi kvartovski posao.',
          en: 'Respect the fast reply — hitting you up next time a block opens.',
        },
      },
    ],
  },
  {
    id: 'drequan_viral_drop',
    contactId: 'drequan',
    tickerRef: 'ORR',
    minTierStakeCents: 250_000,
    prompt: {
      hr: 'Real Dimez imaju novu stvar spremnu za ponoć, ali treba nam budžet za spot u Tequesti prije nego Weazel objavi recenziju.',
      en: 'Real Dimez got a track ready for midnight, need Tequesta video cash before Weazel drops the review.',
    },
    choices: [
      {
        id: 'produce',
        label: { hr: 'Financiraj spot ($2.5k → $5.4k)', en: 'Back the drop ($2.5k → $5.4k)' },
        stakeCents: 250_000,
        payoutCents: 540_000,
        baseWinPct: 75,
        repDelta: 10,
        replyOk: {
          hr: 'Pjesma je #1 na Vice City FM-u! Svi streaming prihodi sjeli na BuckMe.',
          en: 'Track went #1 across Vice City FM! Streaming royalties just hit BuckMe.',
        },
        replyFail: {
          hr: 'Kamera je pala u bazen na Starfishu — morali smo ponavljati snimanje.',
          en: 'Rig went into the pool on Starfish — shoot went over budget.',
        },
      },
      {
        id: 'promo',
        label: { hr: 'Podijeli teaser (+$600)', en: 'Push teaser (+$600)' },
        stakeCents: 0,
        payoutCents: 60_000,
        baseWinPct: 100,
        repDelta: 9,
        replyOk: {
          hr: 'Tequesta gori od dijeljenja. Evo sitnice za marketing.',
          en: 'Tequesta is blowing up the snippet. Sent a promo cut your way.',
        },
      },
    ],
  },
  {
    id: 'raul_convoy_cut',
    contactId: 'raul',
    tickerRef: 'VPD',
    minTierStakeCents: 2_000_000,
    prompt: {
      hr: 'Imam rutu oklopnog vozila preko Rialto mosta u 03:00. Treba mi 20 tisuća za ometače signala — jesi unutra?',
      en: 'Got an armored truck route crossing Rialto Bridge at 03:00. Need $20k for signal jammers — you in?',
    },
    choices: [
      {
        id: 'heist',
        label: { hr: 'Uloži $20k (visoki ulog → $46k)', en: 'Fund $20k (high stakes → $46k)' },
        stakeCents: 2_000_000,
        payoutCents: 4_600_000,
        baseWinPct: 68,
        repDelta: 14,
        replyOk: {
          hr: 'Bez ijednog ispaljenog metka. Očistili sef i zameli trag prema Keysu.',
          en: 'Not a single shot fired. Cleared the vault and vanished toward the Keys.',
        },
        replyFail: {
          hr: 'Patrola je promijenila smjenu ranije — morali smo odbaciti opremu.',
          en: 'Patrol rotated early — had to ditch the gear and scatter.',
        },
      },
      {
        id: 'spotter',
        label: { hr: 'Budi samo izvidnica (+$1.2k)', en: 'Run lookout only (+$1.2k)' },
        stakeCents: 0,
        payoutCents: 120_000,
        baseWinPct: 100,
        repDelta: 7,
        replyOk: {
          hr: 'Čist posao iz sjene. Evo naknade za dojavu patrola.',
          en: 'Clean work from the shadows. Here is your spotter fee.',
        },
      },
    ],
  },
  {
    id: 'brian_harbor_crate',
    contactId: 'brian',
    tickerRef: 'A1A',
    minTierStakeCents: 800_000,
    prompt: {
      hr: 'Dva neoznačena kontejnera A1A Marine upravo su iskrcana u luci. Carina gleda u drugom smjeru još 15 minuta.',
      en: 'Two unmarked A1A Marine crates just hit the docks. Customs is looking the other way for fifteen minutes.',
    },
    choices: [
      {
        id: 'clear',
        label: { hr: 'Kupi teret ($8k → $17k)', en: 'Buy crate ($8k → $17k)' },
        stakeCents: 800_000,
        payoutCents: 1_700_000,
        baseWinPct: 73,
        repDelta: 10,
        replyOk: {
          hr: 'Unutra su bili čisti dijelovi za Grotti i satovi. Sve prodano u roku sata!',
          en: 'Loaded with Grotti parts and Crowex dials. Flipped the whole lot in an hour!',
        },
        replyFail: {
          hr: 'Obalna straža je upalila reflektore na gatu — roba potopljena.',
          en: 'Coast Guard lit up the pier — had to dump the manifest.',
        },
      },
      {
        id: 'broker',
        label: { hr: 'Poveži kupca (+$950)', en: 'Connect buyer (+$950)' },
        stakeCents: 0,
        payoutCents: 95_000,
        baseWinPct: 100,
        repDelta: 9,
        replyOk: {
          hr: 'Tvoj kupac iz Tequeste je platio odmah u gotovini. Evo provizije.',
          en: 'Your Tequesta buyer paid cash on the spot. Wired your finder fee.',
        },
      },
    ],
  },
];

export const BURNER_SCENARIO_MAP = Object.fromEntries(BURNER_SCENARIOS.map((s) => [s.id, s]));

export const BLEETER_AMBIENT_POSTS = [
  {
    handle: '@RealDimezOfficial',
    name: 'Real Dimez',
    color: '#a855f7',
    hr: 'Tequesta je večeras bez struje jer smo digli baseve do daske! #OnlyRaw #ViceCity',
    en: 'Tequesta blew a transformer because we cranked the 808s past redline! #OnlyRaw #ViceCity',
  },
  {
    handle: '@CalHampton_Net',
    name: 'Cal Hampton',
    color: '#00e5c3',
    hr: 'Netko opet pumpa GatorMeme s lažnih IP adresa iz Grassriversa... VCPD već gleda logove.',
    en: 'Someone is pumping GatorMeme from burner relays in Grassrivers again... VCPD already sniffing packets.',
  },
  {
    handle: '@WeazelLeonida',
    name: 'Weazel News',
    color: '#ff4d8d',
    hr: 'PROMETNA UZBUNA: Zatvoren Rialto most zbog jurnjave nepoznatog sportskog auta u neonskoj boji!',
    en: 'TRAFFIC ALERT: Rialto Bridge shut down after a neon-lit street racer outran three VCPD interceptors!',
  },
  {
    handle: '@UncleJackPawn',
    name: "Uncle Jack's",
    color: '#f43f5e',
    hr: 'Port Gellhorn Pawn nudi keš na ruke za satove i nakit. Ne pitamo odakle je ispao.',
    en: 'Port Gellhorn Pawn pays cash on the counter for Crowex watches and chains. No questions asked.',
  },
  {
    handle: '@ViceBeachLife',
    name: 'Ocean Drive VIP',
    color: '#fbbf24',
    hr: 'Jack of Hearts VIP loža večeras rasprodana. Boobie Ike kaže: samo ozbiljni igrači.',
    en: 'Jack of Hearts VIP terrace sold out tonight. Boobie Ike says heavy hitters only.',
  },
];
