// ───────────────────────────────────────────────────────────────────────────
//  CBU rates service
//  Fetches official exchange rates from the Central Bank of Uzbekistan,
//  normalises them, and caches the result to avoid hammering the upstream API.
// ───────────────────────────────────────────────────────────────────────────

// Official CBU open data endpoint (returns ALL currencies as a JSON array).
const CBU_API_URL = 'https://cbu.uz/uz/arkhiv-kursov-valyut/json/';

// The five currencies this app supports, in display order.
export const SUPPORTED_CURRENCIES = ['USD', 'EUR', 'GBP', 'RUB', 'CNY'];

// Network timeout for the upstream request (ms). Keeps the app responsive on
// slow connections instead of hanging forever.
const FETCH_TIMEOUT_MS = 8000;

const CACHE_TTL_MS = (Number(process.env.RATES_CACHE_TTL) || 1800) * 1000;

// In-memory cache. For a single-instance deployment this is plenty; swap for
// Redis if you scale horizontally.
let cache = {
  data: null, // last successfully normalised payload
  fetchedAt: 0, // timestamp (ms) of the last successful fetch
};

/**
 * Fetch with a hard timeout so a slow/hanging upstream never blocks the server.
 */
async function fetchWithTimeout(url) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) {
      throw new Error(`CBU API responded with HTTP ${res.status}`);
    }
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Convert the CBU "DD.MM.YYYY" date string into an ISO date (YYYY-MM-DD).
 */
function cbuDateToISO(dateStr) {
  if (typeof dateStr !== 'string') return null;
  const [dd, mm, yyyy] = dateStr.split('.');
  if (!dd || !mm || !yyyy) return null;
  return `${yyyy}-${mm}-${dd}`;
}

/**
 * Normalise the raw CBU array into the shape our frontend expects.
 * Only the supported currencies are kept, in our preferred order.
 */
function normalise(rawArray) {
  if (!Array.isArray(rawArray)) {
    throw new Error('Unexpected CBU response: not an array');
  }

  const byCode = new Map(rawArray.map((item) => [item.Ccy, item]));
  const currencies = [];

  for (const code of SUPPORTED_CURRENCIES) {
    const item = byCode.get(code);
    if (!item) continue; // skip silently if upstream omits a currency

    const nominal = Number(item.Nominal) || 1;
    const rawRate = Number(item.Rate);
    const diff = Number(item.Diff); // CBU's change vs the previous published rate

    if (!Number.isFinite(rawRate) || rawRate <= 0) continue;

    // Rate per single unit of the currency (CBU rates are usually per 1 unit,
    // but dividing by nominal makes us robust if that ever changes).
    const rate = rawRate / nominal;

    let trend = 'flat';
    if (Number.isFinite(diff)) {
      if (diff > 0) trend = 'up';
      else if (diff < 0) trend = 'down';
    }

    currencies.push({
      code, // e.g. "USD"
      nameEn: item.CcyNm_EN || code, // e.g. "US Dollar"
      rate, // UZS per 1 unit
      diff: Number.isFinite(diff) ? diff / nominal : 0, // absolute change in UZS
      trend, // "up" | "down" | "flat"
      date: cbuDateToISO(item.Date), // ISO date of this rate
    });
  }

  if (currencies.length === 0) {
    throw new Error('CBU response contained none of the supported currencies');
  }

  return {
    base: 'UZS',
    date: currencies[0].date,
    currencies,
  };
}

/**
 * Get the latest rates, using the cache when it is still fresh.
 * Returns { data, cached, stale, fetchedAt }.
 *
 * - On a successful fetch the cache is refreshed.
 * - If the upstream fails but we have a previous (stale) value, we return that
 *   instead of erroring out, so a brief CBU outage doesn't break the app.
 * - Only if there is no cached value at all does this throw.
 */
export async function getRates() {
  const now = Date.now();
  const isFresh = cache.data && now - cache.fetchedAt < CACHE_TTL_MS;

  if (isFresh) {
    return { data: cache.data, cached: true, stale: false, fetchedAt: cache.fetchedAt };
  }

  try {
    const raw = await fetchWithTimeout(CBU_API_URL);
    const data = normalise(raw);
    cache = { data, fetchedAt: now };
    return { data, cached: false, stale: false, fetchedAt: now };
  } catch (err) {
    // Upstream failed. Fall back to stale cache if we have one.
    if (cache.data) {
      return { data: cache.data, cached: true, stale: true, fetchedAt: cache.fetchedAt };
    }
    // No data at all — surface the error to the caller.
    throw err;
  }
}
