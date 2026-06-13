// ───────────────────────────────────────────────────────────────────────────
//  API client
//  Talks to our own backend (/api/rates), which proxies + caches CBU.
//  Adds: request timeout, a short-lived client cache, and Telegram auth header.
// ───────────────────────────────────────────────────────────────────────────

import { getInitData } from './telegram.js';

const CLIENT_CACHE_MS = 60 * 1000; // don't re-hit our server more than once a minute
const REQUEST_TIMEOUT_MS = 10000;

let clientCache = { data: null, at: 0 };
let inflight = null; // de-dupe concurrent requests

/**
 * Fetch the latest rates.
 * @param {{ force?: boolean }} options  force=true bypasses the client cache.
 * @returns {Promise<object>} normalised rates payload (with .meta)
 */
export async function fetchRates({ force = false } = {}) {
  const now = Date.now();

  if (!force && clientCache.data && now - clientCache.at < CLIENT_CACHE_MS) {
    return clientCache.data;
  }

  // Collapse parallel callers onto a single network request.
  if (inflight) return inflight;

  inflight = (async () => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

    try {
      const res = await fetch('/api/rates', {
        signal: controller.signal,
        headers: {
          Accept: 'application/json',
          'X-Telegram-Init-Data': getInitData(),
        },
      });

      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new ApiError(body.message || `Request failed (${res.status})`, res.status);
      }

      const data = await res.json();
      validatePayload(data);

      clientCache = { data, at: Date.now() };
      return data;
    } catch (err) {
      if (err.name === 'AbortError') {
        throw new ApiError('The connection is slow. Please try again.', 0);
      }
      if (err instanceof ApiError) throw err;
      throw new ApiError('No internet connection. Please check your network.', 0);
    } finally {
      clearTimeout(timer);
      inflight = null;
    }
  })();

  return inflight;
}

/** Guards against a malformed payload so the UI never renders garbage/crashes. */
function validatePayload(data) {
  if (!data || !Array.isArray(data.currencies) || data.currencies.length === 0) {
    throw new ApiError('Received unexpected data from the server.', 0);
  }
  for (const c of data.currencies) {
    if (typeof c.code !== 'string' || !Number.isFinite(c.rate) || c.rate <= 0) {
      throw new ApiError('Received invalid rate values from the server.', 0);
    }
  }
}

export class ApiError extends Error {
  constructor(message, status) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}
