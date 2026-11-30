// Burner Contacts & Deterministic Branching SMS Scenarios (HR & EN)

export const BURNER_CONTACTS = [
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
    color: '#ff4d8d',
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

// Each scenario supports {stakeRatio} scaled dynamically to player's tier, or fixed min integer stakes,
// with 2 or 3 crisp player reply options:
// - cashDeltaType: 'payout' | 'gamble' | 'tip'
// - winChancePct: deterministic roll (or 100 for guaranteed)
// - repDelta: reputation change (+ or -)
export const BURNER_SCENARIOS = [
  {
    id: 'cal_short_signal',
    contactId: 'cal',
    tickerRef: 'GRP',
    minTierStakeCents: 150_000, // $1,500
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
