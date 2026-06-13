// ───────────────────────────────────────────────────────────────────────────
//  Telegram WebApp initData validation
//  Verifies the signed `initData` string that Telegram passes to the Mini App,
//  using the bot token (kept server-side only). This is how you securely know
//  the request really came from a Telegram user opening YOUR bot's Mini App.
//
//  Reference: https://core.telegram.org/bots/webapps#validating-data-received-via-the-mini-app
// ───────────────────────────────────────────────────────────────────────────

import crypto from 'node:crypto';

/**
 * Validate a Telegram WebApp initData string.
 *
 * @param {string} initData  The raw initData query string from Telegram.WebApp.initData
 * @param {string} botToken  Your bot token (from process.env.TELEGRAM_BOT_TOKEN)
 * @param {number} maxAgeSeconds  Reject data older than this (replay protection). 0 = no check.
 * @returns {{ ok: boolean, user?: object, reason?: string }}
 */
export function validateInitData(initData, botToken, maxAgeSeconds = 86400) {
  if (!initData || typeof initData !== 'string') {
    return { ok: false, reason: 'missing initData' };
  }
  if (!botToken) {
    return { ok: false, reason: 'server bot token not configured' };
  }

  const params = new URLSearchParams(initData);
  const providedHash = params.get('hash');
  if (!providedHash) {
    return { ok: false, reason: 'missing hash' };
  }

  // Build the data-check-string: every field except `hash`, sorted, joined by \n.
  params.delete('hash');
  const dataCheckString = [...params.entries()]
    .map(([key, value]) => `${key}=${value}`)
    .sort()
    .join('\n');

  // secret_key = HMAC-SHA256("WebAppData", bot_token)
  const secretKey = crypto.createHmac('sha256', 'WebAppData').update(botToken).digest();
  const computedHash = crypto.createHmac('sha256', secretKey).update(dataCheckString).digest('hex');

  // Constant-time comparison to avoid timing attacks.
  const a = Buffer.from(computedHash, 'hex');
  const b = Buffer.from(providedHash, 'hex');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return { ok: false, reason: 'hash mismatch' };
  }

  // Optional freshness / replay check.
  if (maxAgeSeconds > 0) {
    const authDate = Number(params.get('auth_date'));
    if (Number.isFinite(authDate)) {
      const ageSeconds = Math.floor(Date.now() / 1000) - authDate;
      if (ageSeconds > maxAgeSeconds) {
        return { ok: false, reason: 'initData expired' };
      }
    }
  }

  let user;
  try {
    const userRaw = params.get('user');
    if (userRaw) user = JSON.parse(userRaw);
  } catch {
    // Non-fatal: signature already validated; user JSON is just convenience.
  }

  return { ok: true, user };
}
