// ───────────────────────────────────────────────────────────────────────────
//  Conversion logic (pure functions — fully unit-testable, no DOM).
//  Everything is expressed in UZS-per-unit so any pair works, including
//  foreign→foreign and either direction against UZS.
// ───────────────────────────────────────────────────────────────────────────

/**
 * Build a lookup of UZS per 1 unit of each currency from the API payload.
 * UZS itself is 1. Returns a plain object: { UZS: 1, USD: 12150.5, ... }.
 */
export function buildRateTable(payload) {
  const table = { UZS: 1 };
  for (const c of payload.currencies) {
    table[c.code] = c.rate; // already UZS per single unit
  }
  return table;
}

/**
 * Convert an amount from one currency to another.
 * @returns {number|null} the converted amount, or null if inputs are invalid.
 */
export function convert(amount, from, to, rateTable) {
  if (!Number.isFinite(amount)) return null;
  const fromRate = rateTable[from];
  const toRate = rateTable[to];
  if (!Number.isFinite(fromRate) || !Number.isFinite(toRate) || toRate <= 0) return null;

  const inUzs = amount * fromRate;
  return inUzs / toRate;
}

/**
 * Parse a user-typed amount string into a number.
 * Accepts both "," and "." as decimal separators and ignores spaces / grouping.
 * Rejects negatives and anything non-numeric. Returns NaN for invalid input.
 */
export function parseAmount(raw) {
  if (typeof raw !== 'string') return NaN;
  const cleaned = raw
    .trim()
    .replace(/\s/g, '')
    .replace(/,/g, '.');
  if (cleaned === '') return NaN;
  // Allow only digits and a single decimal point.
  if (!/^\d*\.?\d*$/.test(cleaned)) return NaN;
  const n = Number(cleaned);
  return Number.isFinite(n) && n >= 0 ? n : NaN;
}

/**
 * Format a numeric result for display. UZS shows no decimals (it's a large
 * number); foreign currencies show up to 4 significant decimals.
 */
export function formatAmount(value, currency) {
  if (!Number.isFinite(value)) return '';
  const decimals = currency === 'UZS' ? 2 : 4;
  return new Intl.NumberFormat('en-US', {
    minimumFractionDigits: 0,
    maximumFractionDigits: decimals,
  }).format(value);
}

/** Format a UZS rate for the rate cards (grouped thousands, no decimals shown). */
export function formatUzsRate(value) {
  return new Intl.NumberFormat('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value);
}
