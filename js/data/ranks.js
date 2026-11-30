// Net-worth ranks (9 ranks) and achievements (22 achievements)

export const RANKS = [
  { id: 'rank_1', thresholdCents: 0, badgeColor: '#94a3b8' },
  { id: 'rank_2', thresholdCents: 5_000_000, badgeColor: '#38bdf8' },        // $50k
  { id: 'rank_3', thresholdCents: 25_000_000, badgeColor: '#00e5c3' },       // $250k
  { id: 'rank_4', thresholdCents: 100_000_000, badgeColor: '#34d399' },      // $1M
  { id: 'rank_5', thresholdCents: 500_000_000, badgeColor: '#a855f7' },      // $5M
  { id: 'rank_6', thresholdCents: 2_500_000_000, badgeColor: '#ff4d7d' },    // $25M
  { id: 'rank_7', thresholdCents: 10_000_000_000, badgeColor: '#fb923c' },   // $100M
  { id: 'rank_8', thresholdCents: 50_000_000_000, badgeColor: '#fbbf24' },   // $500M
  { id: 'rank_9', thresholdCents: 100_000_000_000, badgeColor: '#f43f5e' },  // $1B
];

export const ACHIEVEMENTS = [
  { id: 'first_trade', icon: 'trade', tier: 'common' },
  { id: 'ten_trades', icon: 'chart', tier: 'common' },
  { id: 'fifty_trades', icon: 'chart', tier: 'rare' },
  { id: 'profit_10k', icon: 'profit', tier: 'common' },
  { id: 'profit_250k', icon: 'profit', tier: 'rare' },
  { id: 'profit_5m', icon: 'profit', tier: 'epic' },
  { id: 'diversified_5', icon: 'layers', tier: 'common' },
  { id: 'diversified_all', icon: 'layers', tier: 'epic' },
  { id: 'first_bazaar', icon: 'bag', tier: 'common' },
  { id: 'first_vehicle', icon: 'car', tier: 'common' },
  { id: 'five_vehicles', icon: 'car', tier: 'rare' },
  { id: 'first_property', icon: 'building', tier: 'common' },
  { id: 'five_properties', icon: 'building', tier: 'epic' },
  { id: 'claim_income', icon: 'coin', tier: 'common' },
  { id: 'zero_fee_broker', icon: 'shield', tier: 'epic' },
  { id: 'insider_club', icon: 'eye', tier: 'epic' },
  { id: 'nw_100k', icon: 'star', tier: 'common' },
  { id: 'nw_1m', icon: 'star', tier: 'rare' },
  { id: 'nw_10m', icon: 'crown', tier: 'epic' },
  { id: 'nw_100m', icon: 'crown', tier: 'legendary' },
  { id: 'legacy_owner', icon: 'trophy', tier: 'legendary' },
  { id: 'prestige_1', icon: 'spark', tier: 'legendary' },
  { id: 'heist3d_first', icon: 'shield', tier: 'common' },
  { id: 'heist3d_ghost', icon: 'eye', tier: 'rare' },
  { id: 'heist3d_combo_8', icon: 'flame', tier: 'rare' },
  { id: 'heist3d_apc', icon: 'alert', tier: 'epic' },
  { id: 'heist3d_daily', icon: 'star', tier: 'rare' },
  { id: 'heist3d_crew_full', icon: 'profile', tier: 'rare' },
  { id: 'heist3d_apex', icon: 'crown', tier: 'legendary' },
  { id: 'heist3d_ragdoll_50', icon: 'trophy', tier: 'epic' },
];
