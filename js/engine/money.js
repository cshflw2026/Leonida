// Pure integer-cent money helpers (no floating-point money stored in state)

export const STARTING_CASH_CENTS = 2_500_000; // $25,000.00
export const RESALE_RATIO_NUM = 60;
export const RESALE_RATIO_DEN = 100;

/**
 * Ensures an integer cent value.
 */
export function toCents(amount) {
  if (!Number.isFinite(amount)) return 0;
  return Math.round(amount);
}

/**
 * Computes trading fee in integer cents from gross cents and fee in basis points (100 bps = 1%).
 * Rounds to nearest integer cent.
 */
export function calcFeeCents(grossCents, feeBps) {
  if (feeBps <= 0 || grossCents <= 0) return 0;
  return Math.round((grossCents * feeBps) / 10000);
}

/**
 * Computes 60% resale value in integer cents.
 */
export function calcResaleCents(priceCents) {
  if (priceCents <= 0) return 0;
  return Math.round((priceCents * RESALE_RATIO_NUM) / RESALE_RATIO_DEN);
}

/**
 * Formats integer cents as currency string ($1,234.56 or $1.23M).
 */
export function formatMoney(cents, lang = 'hr', { compact = false, showCents = true, signed = false } = {}) {
  const neg = cents < 0;
  const absCents = Math.abs(Math.round(cents));
  const dollars = absCents / 100;

  let formatted;
  if (compact && dollars >= 1_000_000_000) {
    formatted = `$${(dollars / 1_000_000_000).toFixed(2)}B`;
  } else if (compact && dollars >= 1_000_000) {
    formatted = `$${(dollars / 1_000_000).toFixed(2)}M`;
  } else if (compact && dollars >= 10_000) {
    formatted = `$${(dollars / 1_000).toFixed(1)}K`;
  } else {
    const whole = Math.floor(absCents / 100);
    const frac = absCents % 100;
    const sep = lang === 'hr' ? '.' : ',';
    const dec = lang === 'hr' ? ',' : '.';
    const wholeStr = String(whole).replace(/\B(?=(\d{3})+(?!\d))/g, sep);
    if (showCents && whole < 100_000) {
      formatted = `$${wholeStr}${dec}${String(frac).padStart(2, '0')}`;
    } else {
      formatted = `$${wholeStr}`;
    }
  }

  if (neg) return `-${formatted}`;
  if (signed && cents > 0) return `+${formatted}`;
  return formatted;
}

/**
 * Formats basis points as percentage string (e.g. 50 -> "0.50%" / "0,50%").
 */
export function formatBpsPercent(bps, lang = 'hr', signed = false) {
  const val = (bps / 100).toFixed(2);
  const localized = lang === 'hr' ? val.replace('.', ',') : val;
  if (signed && bps > 0) return `+${localized}%`;
  return `${localized}%`;
}

/**
 * Formats signed percentage change from ratio (e.g. 0.0345 -> "+3,45%").
 */
export function formatPctChange(ratio, lang = 'hr') {
  const pct = (ratio * 100).toFixed(2);
  const localized = lang === 'hr' ? pct.replace('.', ',') : pct;
  if (ratio > 0) return `+${localized}%`;
  return `${localized}%`;
}
