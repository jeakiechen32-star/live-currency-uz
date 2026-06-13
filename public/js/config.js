// Shared frontend configuration & static metadata for the 5 supported currencies.
// Display-only data (flags, full names). Rates are ALWAYS fetched live — never hardcoded.

export const CURRENCY_META = {
  UZS: { flag: '🇺🇿', name: "Uzbek So'm" },
  USD: { flag: '🇺🇸', name: 'US Dollar' },
  EUR: { flag: '🇪🇺', name: 'Euro' },
  GBP: { flag: '🇬🇧', name: 'British Pound' },
  RUB: { flag: '🇷🇺', name: 'Russian Ruble' },
  CNY: { flag: '🇨🇳', name: 'Chinese Yuan' },
};

// Order shown in dropdowns (UZS first, then foreign currencies).
export const CONVERTER_ORDER = ['UZS', 'USD', 'EUR', 'GBP', 'RUB', 'CNY'];

// Refresh rates in the background at most this often (ms) when the app is visible.
export const AUTO_REFRESH_MS = 5 * 60 * 1000; // 5 minutes
