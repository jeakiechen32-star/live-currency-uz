// ───────────────────────────────────────────────────────────────────────────
//  Telegram WebApp integration
//  Wraps window.Telegram.WebApp so the rest of the app stays clean and also
//  works when opened in a normal browser (graceful no-op fallbacks).
// ───────────────────────────────────────────────────────────────────────────

const tg = window.Telegram?.WebApp;

/** True if the Telegram client supports at least the given Bot API version. */
function supports(version) {
  try {
    return Boolean(tg?.isVersionAtLeast?.(version));
  } catch {
    return false;
  }
}

/**
 * Initialise the Mini App: signal readiness, expand to full height, apply the
 * current Telegram theme, and keep it in sync if the user switches theme.
 */
export function initTelegram() {
  if (!tg) {
    // Plain browser — apply a sensible light/dark default from the OS.
    applyBrowserThemeFallback();
    return null;
  }

  tg.ready();
  tg.expand();

  // Some clients support disabling vertical swipe-to-close while scrolling (7.7+).
  if (supports('7.7') && typeof tg.disableVerticalSwipes === 'function') {
    tg.disableVerticalSwipes();
  }

  applyTelegramTheme();
  tg.onEvent('themeChanged', applyTelegramTheme);

  return tg;
}

// Default palettes used when a client doesn't supply full themeParams.
const PALETTE = {
  light: {
    'bg-color': '#f3f4f6',
    'secondary-bg-color': '#ffffff',
    'text-color': '#0e1116',
    'hint-color': '#6b7280',
    'button-color': '#2563eb',
    'button-text-color': '#ffffff',
    'link-color': '#2563eb',
  },
  dark: {
    'bg-color': '#0e0f13',
    'secondary-bg-color': '#181a20',
    'text-color': '#f2f4f8',
    'hint-color': '#8b909a',
    'button-color': '#3b82f6',
    'button-text-color': '#ffffff',
    'link-color': '#5aa6ff',
  },
};

/**
 * Apply a theme to :root. Telegram theme params take priority; any colour the
 * client omits is filled from our default palette for the active scheme, so the
 * UI is always coherent (some clients report a scheme but no/partial params).
 */
function applyScheme(scheme, params = {}) {
  const root = document.documentElement;
  const defaults = PALETTE[scheme] || PALETTE.dark;

  for (const [key, value] of Object.entries(defaults)) {
    const tgKey = key.replace(/-/g, '_'); // bg-color -> bg_color
    const provided = params[tgKey];
    const color = typeof provided === 'string' && provided ? provided : value;
    root.style.setProperty(`--tg-theme-${key}`, color);
  }

  root.style.colorScheme = scheme;
  root.dataset.theme = scheme;
}

/** Sync the UI to the current Telegram theme (and chrome where supported). */
function applyTelegramTheme() {
  if (!tg) return;
  const params = tg.themeParams || {};
  const scheme = tg.colorScheme === 'light' ? 'light' : 'dark';
  applyScheme(scheme, params);

  // Match the header/background chrome to our surface where supported (6.1+).
  if (supports('6.1')) {
    const chrome = params.bg_color || PALETTE[scheme]['bg-color'];
    tg.setHeaderColor?.(chrome);
    tg.setBackgroundColor?.(chrome);
  }
}

/** Outside Telegram, follow the OS light/dark preference and keep it in sync. */
function applyBrowserThemeFallback() {
  const mq = window.matchMedia?.('(prefers-color-scheme: light)');
  const set = () => applyScheme(mq && mq.matches ? 'light' : 'dark');
  set();
  mq?.addEventListener?.('change', set);
}

/** Raw initData string used by the server to validate the request. */
export function getInitData() {
  return tg?.initData || '';
}

/** Light haptic feedback helper (no-op outside Telegram or on clients < 6.1). */
export function haptic(type = 'light') {
  if (!supports('6.1')) return;
  try {
    tg?.HapticFeedback?.impactOccurred(type);
  } catch {
    /* ignore */
  }
}
