// ───────────────────────────────────────────────────────────────────────────
//  Live Currency Exchange Uzbekistan — server
//  - Serves the Mini App static frontend.
//  - Proxies + caches the official CBU exchange rates (also fixes CORS).
//  - Validates Telegram WebApp login data using the bot token (server-side only).
// ───────────────────────────────────────────────────────────────────────────

import 'dotenv/config';
import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { getRates } from './cbu.js';
import { validateInitData } from './telegram.js';
import { recordVisit, getAnalytics, getUserDetails } from './analytics.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = path.join(__dirname, '..', 'public');

const PORT = Number(process.env.PORT) || 3000;
const BOT_TOKEN = process.env.TELEGRAM_BOT_TOKEN || '';
const REQUIRE_AUTH = String(process.env.REQUIRE_TELEGRAM_AUTH).toLowerCase() === 'true';

const app = express();
app.disable('x-powered-by');

// ── Request logging middleware ────────────────────────────────────────────────
app.use((req, res, next) => {
  // Record every visit for analytics
  const visit = recordVisit(req);
  console.log(`[${visit.timestamp}] ${visit.method} ${visit.path} — ${visit.ip}`);
  if (visit.telegramUser) {
    console.log(`  → Telegram user: ${visit.telegramUser.first_name} (ID: ${visit.telegramUser.id})`);
  }
  next();
});

// ── Static frontend ─────────────────────────────────────────────────────────
app.use(
  express.static(PUBLIC_DIR, {
    extensions: ['html'],
    // No long max-age: rely on ETags so redeploys serve fresh assets immediately
    // (avoids stale CSS/JS) while still returning cheap 304s for unchanged files.
    etag: true,
    lastModified: true,
    maxAge: 0,
  }),
);

// ── Health check ─────────────────────────────────────────────────────────────
app.get('/api/health', (_req, res) => {
  res.json({ ok: true, botConfigured: Boolean(BOT_TOKEN), requireAuth: REQUIRE_AUTH });
});

// ── Analytics endpoints ──────────────────────────────────────────────────────
app.get('/api/analytics', (_req, res) => {
  const analytics = getAnalytics();
  res.json(analytics);
});

app.get('/api/analytics/user/:userId', (req, res) => {
  const userId = parseInt(req.params.userId);
  if (isNaN(userId)) {
    return res.status(400).json({ error: 'invalid_user_id' });
  }
  const details = getUserDetails(userId);
  res.json({ userId, visits: details });
});

// ── Telegram auth middleware (optional) ──────────────────────────────────────
// The Mini App sends its initData via the `X-Telegram-Init-Data` header.
// When REQUIRE_TELEGRAM_AUTH=true, requests without valid data are rejected.
function telegramAuth(req, res, next) {
  const initData = req.get('X-Telegram-Init-Data') || '';

  if (!REQUIRE_AUTH) {
    // Still validate if data was provided (so we can attach the user), but never block.
    if (initData && BOT_TOKEN) {
      const result = validateInitData(initData, BOT_TOKEN);
      if (result.ok) req.telegramUser = result.user;
    }
    return next();
  }

  const result = validateInitData(initData, BOT_TOKEN);
  if (!result.ok) {
    return res.status(401).json({ error: 'unauthorized', reason: result.reason });
  }
  req.telegramUser = result.user;
  next();
}

// ── Exchange rates endpoint ──────────────────────────────────────────────────
app.get('/api/rates', telegramAuth, async (_req, res) => {
  try {
    const { data, cached, stale, fetchedAt } = await getRates();
    // Let the browser/CDN cache briefly; our own server cache is the real guard.
    res.set('Cache-Control', 'public, max-age=60');
    res.json({
      ...data,
      meta: {
        cached,
        stale, // true => upstream is down and we're serving last-known-good data
        fetchedAt: new Date(fetchedAt).toISOString(),
      },
    });
  } catch (err) {
    res.status(502).json({
      error: 'rates_unavailable',
      message: 'Could not reach the Central Bank of Uzbekistan. Please try again shortly.',
    });
    console.error('[rates] failed:', err.message);
  }
});

// ── 404 for unknown API routes ───────────────────────────────────────────────
app.use('/api', (_req, res) => res.status(404).json({ error: 'not_found' }));

// ── SPA fallback: serve index.html for any other GET ─────────────────────────
app.get('*', (_req, res) => {
  res.sendFile(path.join(PUBLIC_DIR, 'index.html'));
});

app.listen(PORT, () => {
  console.log(`\n  Live Currency Exchange Uzbekistan`);
  console.log(`  ▸ Running at  http://localhost:${PORT}`);
  console.log(`  ▸ Bot token   ${BOT_TOKEN ? 'loaded from .env ✓' : 'NOT set — add it to .env'}`);
  console.log(`  ▸ Auth mode   ${REQUIRE_AUTH ? 'strict (Telegram required)' : 'open (browser-friendly)'}\n`);
});
