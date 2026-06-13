# 💱 Live Currency Exchange — Uzbekistan

A premium **Telegram Mini App** that shows the **official Central Bank of Uzbekistan (CBU)** exchange rates for **USD, EUR, GBP, RUB, CNY** against the Uzbek So'm (UZS), plus a fast, accurate currency converter.

- ✅ Live official rates from `cbu.uz` (never hardcoded)
- ✅ Up / down / no-change indicators per currency
- ✅ Instant converter (any pair, both directions, foreign↔foreign)
- ✅ Light & dark themes, auto-matched to Telegram
- ✅ Works on slow connections, handles outages gracefully
- ✅ Bot token kept secret on the server (env var, never in the browser)

---

## 📁 Project structure

```
live-currency-uz/
├── .env.example        ← template for your secret config
├── .env                ← YOUR real config (already created; git-ignored)
├── package.json
├── server/             ← backend (Node.js + Express)
│   ├── index.js        ← web server + API routes
│   ├── cbu.js          ← fetches & caches CBU rates
│   └── telegram.js     ← validates Telegram login securely
└── public/             ← frontend (the Mini App UI)
    ├── index.html
    ├── styles.css
    └── js/
        ├── config.js
        ├── telegram.js
        ├── api.js
        ├── converter.js
        └── app.js
```

The **frontend** (`public/`) and **API logic** (`server/`) are fully separated.

---

## 🚀 Setup for a non-developer (step by step)

### 0. Install Node.js (one time)
Download and install the **LTS** version from <https://nodejs.org> (version 18 or newer). After installing, you have everything you need.

### 1. Where to put the bot token
Open the file named **`.env`** in this folder with any text editor. You'll see:

```
TELEGRAM_BOT_TOKEN=...
```

Paste your bot token from **@BotFather** after the `=` sign (no quotes, no spaces). Save the file.

> 🔒 **Important:** This token is your password to the bot. The `.env` file is private and is never uploaded to GitHub or shown in the browser. If your token was ever shared with anyone, open **@BotFather → `/revoke`** to generate a new one and paste the new value here.

### 2. Install dependencies
Open a terminal **in this folder** and run:

```bash
npm install
```

### 3. Start the project
```bash
npm start
```

You'll see:

```
Live Currency Exchange Uzbekistan
▸ Running at  http://localhost:3000
▸ Bot token   loaded from .env ✓
```

Open <http://localhost:3000> in your browser to preview it. 🎉

---

## 🤖 Connect it to your Telegram bot

A Mini App must be reachable on a public **https** URL. Two easy options:

### Option A — Quick test with a tunnel (no deployment)
1. Keep `npm start` running.
2. In a second terminal install and run a tunnel, e.g. [`cloudflared`](https://developers.cloudflare.com/cloudflare-tunnel/):
   ```bash
   cloudflared tunnel --url http://localhost:3000
   ```
   It prints a public `https://....trycloudflare.com` URL.
3. In **@BotFather**: send `/newapp` (or `/myapps` → your bot → **Bot Settings → Menu Button → Edit Menu Button URL**) and paste that https URL.
4. Open your bot in Telegram and tap the menu button — your Mini App appears.

### Option B — Permanent deployment (recommended for production)
See **Deployment** below, then paste your final https URL into @BotFather the same way.

---

## ☁️ Deployment

This is a standard Node.js web app. Any host that runs Node works. Examples:

### Render.com (free tier, beginner-friendly)
1. Push this folder to a GitHub repository (the `.env` file is git-ignored — your token stays private).
2. On <https://render.com> → **New → Web Service** → connect the repo.
3. Settings:
   - **Build command:** `npm install`
   - **Start command:** `npm start`
4. **Environment → Add Environment Variable:**
   - `TELEGRAM_BOT_TOKEN` = *your token*
   - *(optional)* `REQUIRE_TELEGRAM_AUTH` = `true` to only allow access from inside Telegram.
5. Deploy. Render gives you an `https://your-app.onrender.com` URL — paste it into @BotFather.

### Railway / Fly.io / VPS
Same idea: set the `TELEGRAM_BOT_TOKEN` environment variable in the host's dashboard, run `npm install` then `npm start`. Never commit `.env`.

---

## ⚙️ Configuration reference (`.env`)

| Variable | Default | Description |
|---|---|---|
| `TELEGRAM_BOT_TOKEN` | — | Your bot token from @BotFather. Required for Telegram login validation. |
| `PORT` | `3000` | Port the server listens on. |
| `RATES_CACHE_TTL` | `1800` | Seconds to cache rates before re-fetching from CBU. |
| `REQUIRE_TELEGRAM_AUTH` | `false` | If `true`, the rates API only responds to valid Telegram Mini App requests. Keep `false` for browser testing. |

---

## 🔌 How it works

1. **Frontend** loads, initialises the Telegram WebApp SDK, and applies the user's theme.
2. It calls **`/api/rates`** on our own backend (sending Telegram `initData` for verification).
3. The **backend** fetches the official CBU JSON, normalises the 5 currencies (rate + daily change), and **caches** it for 30 minutes so CBU isn't hit on every request.
4. If CBU is temporarily down, the server serves the **last known good** rates and the app shows a small banner.
5. The **converter** works entirely from the fetched rates using UZS-per-unit math, so every pair (including foreign↔foreign) is accurate.

---

## 🛡️ Security notes

- The bot token is read **only on the server** from the environment. It is never bundled into frontend files or sent to the browser.
- `.env` is listed in `.gitignore` and will not be committed.
- Telegram login data is verified with HMAC-SHA256 using the token (see `server/telegram.js`), with replay protection.

---

## 📜 License

MIT. Exchange rates © Central Bank of Uzbekistan (cbu.uz). For reference only.
