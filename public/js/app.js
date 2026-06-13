// ───────────────────────────────────────────────────────────────────────────
//  App orchestration — wires the UI to the data + conversion modules.
// ───────────────────────────────────────────────────────────────────────────

import { CURRENCY_META, CONVERTER_ORDER, AUTO_REFRESH_MS } from './config.js';
import { initTelegram, haptic } from './telegram.js';
import { fetchRates, ApiError } from './api.js';
import {
  buildRateTable,
  convert,
  parseAmount,
  formatAmount,
  formatUzsRate,
} from './converter.js';

// ── Element references ───────────────────────────────────────────────────────
const $ = (id) => document.getElementById(id);
const el = {
  updatedAt: $('updatedAt'),
  staleBanner: $('staleBanner'),
  refreshBtn: $('refreshBtn'),

  tabs: document.querySelector('.tabs'),
  tabRates: $('tab-rates'),
  tabConvert: $('tab-convert'),
  viewRates: $('view-rates'),
  viewConvert: $('view-convert'),

  ratesSkeleton: $('ratesSkeleton'),
  ratesList: $('ratesList'),
  ratesError: $('ratesError'),
  ratesErrorText: $('ratesErrorText'),
  retryBtn: $('retryBtn'),

  fromAmount: $('fromAmount'),
  toAmount: $('toAmount'),
  fromCurrency: $('fromCurrency'),
  toCurrency: $('toCurrency'),
  swapBtn: $('swapBtn'),
  convRate: $('convRate'),
};

// ── App state ────────────────────────────────────────────────────────────────
let rateTable = null; // { UZS: 1, USD: ..., ... }
let lastFetchedAt = null;
let autoRefreshTimer = null;

// ── Bootstrap ─────────────────────────────────────────────────────────────────
initTelegram();
buildConverterOptions();
attachEvents();
loadRates();
startAutoRefresh();

// ── Tabs ────────────────────────────────────────────────────────────────────
function attachEvents() {
  el.tabRates.addEventListener('click', () => switchTab('rates'));
  el.tabConvert.addEventListener('click', () => switchTab('convert'));

  el.refreshBtn.addEventListener('click', () => {
    haptic('light');
    loadRates({ force: true });
  });
  el.retryBtn.addEventListener('click', () => loadRates({ force: true }));

  // Converter — instant, no submit button.
  el.fromAmount.addEventListener('input', recompute);
  el.fromCurrency.addEventListener('change', () => {
    syncDisabledOptions();
    recompute();
  });
  el.toCurrency.addEventListener('change', () => {
    syncDisabledOptions();
    recompute();
  });
  el.swapBtn.addEventListener('click', swapCurrencies);

  // Refresh when the Mini App comes back to the foreground (if data is stale).
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      const age = Date.now() - (lastFetchedAt || 0);
      if (age > AUTO_REFRESH_MS) loadRates();
    }
  });
}

function switchTab(name) {
  const isRates = name === 'rates';
  el.tabs.dataset.active = name;

  el.tabRates.classList.toggle('is-active', isRates);
  el.tabConvert.classList.toggle('is-active', !isRates);
  el.tabRates.setAttribute('aria-selected', String(isRates));
  el.tabConvert.setAttribute('aria-selected', String(!isRates));

  el.viewRates.classList.toggle('is-active', isRates);
  el.viewConvert.classList.toggle('is-active', !isRates);
  el.viewRates.hidden = !isRates;
  el.viewConvert.hidden = isRates;
  haptic('light');
}

// ── Loading rates ─────────────────────────────────────────────────────────────
async function loadRates({ force = false } = {}) {
  const firstLoad = !rateTable;
  if (firstLoad) showSkeleton();
  el.refreshBtn.classList.add('is-spinning');

  try {
    const payload = await fetchRates({ force });
    rateTable = buildRateTable(payload);
    lastFetchedAt = Date.now();

    renderRates(payload);
    renderUpdatedAt(payload);
    el.staleBanner.hidden = !payload.meta?.stale;

    recompute(); // refresh converter result with new rates
  } catch (err) {
    if (firstLoad) showError(err);
    // If we already had data, keep showing it; just surface a subtle hint.
    else if (err instanceof ApiError) {
      el.staleBanner.hidden = false;
      el.staleBanner.textContent = err.message;
    }
  } finally {
    el.refreshBtn.classList.remove('is-spinning');
  }
}

function showSkeleton() {
  el.ratesSkeleton.hidden = false;
  el.ratesList.hidden = true;
  el.ratesError.hidden = true;
}

function showError(err) {
  el.ratesSkeleton.hidden = true;
  el.ratesList.hidden = true;
  el.ratesError.hidden = false;
  el.ratesErrorText.textContent =
    err instanceof ApiError ? err.message : 'Something went wrong. Please try again.';
}

// ── Rendering rate cards ───────────────────────────────────────────────────────
function renderRates(payload) {
  el.ratesSkeleton.hidden = true;
  el.ratesError.hidden = true;
  el.ratesList.hidden = false;

  const frag = document.createDocumentFragment();

  for (const c of payload.currencies) {
    const meta = CURRENCY_META[c.code] || { flag: '💱', name: c.nameEn };

    const card = document.createElement('div');
    card.className = 'card';

    const diffAbs = Math.abs(c.diff || 0);
    const diffStr = formatUzsRate(diffAbs);
    const arrow = c.trend === 'up' ? '▲' : c.trend === 'down' ? '▼' : '–';
    const diffLabel = c.trend === 'flat' ? 'No change' : `${arrow} ${diffStr}`;

    card.innerHTML = `
      <div class="card__flag">${meta.flag}</div>
      <div class="card__info">
        <div class="card__code">${c.code}</div>
        <div class="card__name">${escapeHtml(meta.name)}</div>
      </div>
      <div class="card__right">
        <div class="card__rate">${formatUzsRate(c.rate)}<span class="card__unit">UZS</span></div>
        <div class="card__diff card__diff--${c.trend}">${diffLabel}</div>
      </div>
    `;
    frag.appendChild(card);
  }

  el.ratesList.replaceChildren(frag);
}

function renderUpdatedAt(payload) {
  const iso = payload.meta?.fetchedAt;
  const when = iso ? new Date(iso) : new Date();
  const time = when.toLocaleString(undefined, {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
  const datePart = payload.date ? ` · rate date ${formatRateDate(payload.date)}` : '';
  el.updatedAt.textContent = `Updated ${time}${datePart}`;
}

function formatRateDate(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString(undefined, { day: '2-digit', month: 'short', year: 'numeric' });
}

// ── Converter ──────────────────────────────────────────────────────────────────
function buildConverterOptions() {
  const optionsHtml = CONVERTER_ORDER.map((code) => {
    const meta = CURRENCY_META[code];
    return `<option value="${code}">${meta.flag} ${code}</option>`;
  }).join('');

  el.fromCurrency.innerHTML = optionsHtml;
  el.toCurrency.innerHTML = optionsHtml;

  // Sensible defaults: USD → UZS.
  el.fromCurrency.value = 'USD';
  el.toCurrency.value = 'UZS';
  el.fromAmount.value = '1';
  syncDisabledOptions();
}

// Prevent selecting the same currency on both sides.
function syncDisabledOptions() {
  const from = el.fromCurrency.value;
  const to = el.toCurrency.value;
  for (const opt of el.toCurrency.options) {
    opt.disabled = opt.value === from && opt.value !== to;
  }
  for (const opt of el.fromCurrency.options) {
    opt.disabled = opt.value === to && opt.value !== from;
  }
  // If they somehow match, nudge one of them.
  if (from === to) {
    const alt = CONVERTER_ORDER.find((c) => c !== from);
    el.toCurrency.value = alt;
  }
}

function recompute() {
  // Sanitize the input live: keep only digits and a single separator.
  const raw = el.fromAmount.value;
  const sanitized = raw.replace(/[^\d.,]/g, '');
  if (sanitized !== raw) el.fromAmount.value = sanitized;

  const from = el.fromCurrency.value;
  const to = el.toCurrency.value;

  if (!rateTable) {
    el.toAmount.value = '';
    el.convRate.textContent = 'Waiting for rates…';
    return;
  }

  if (sanitized.trim() === '') {
    el.toAmount.value = '';
    el.convRate.textContent = '';
    return;
  }

  const amount = parseAmount(sanitized);
  if (Number.isNaN(amount)) {
    el.toAmount.value = '';
    el.convRate.textContent = 'Enter a valid number';
    return;
  }

  const result = convert(amount, from, to, rateTable);
  if (result === null) {
    el.toAmount.value = '';
    el.convRate.textContent = 'Conversion unavailable';
    return;
  }

  el.toAmount.value = formatAmount(result, to);

  // Show the unit rate (1 from = X to) for transparency.
  const unit = convert(1, from, to, rateTable);
  el.convRate.textContent = `1 ${from} = ${formatAmount(unit, to)} ${to}`;
}

function swapCurrencies() {
  haptic('light');
  const from = el.fromCurrency.value;
  el.fromCurrency.value = el.toCurrency.value;
  el.toCurrency.value = from;
  syncDisabledOptions();
  recompute();
}

// ── Auto-refresh ────────────────────────────────────────────────────────────────
function startAutoRefresh() {
  if (autoRefreshTimer) clearInterval(autoRefreshTimer);
  autoRefreshTimer = setInterval(() => {
    if (document.visibilityState === 'visible') loadRates();
  }, AUTO_REFRESH_MS);
}

// ── Utils ─────────────────────────────────────────────────────────────────────
function escapeHtml(str) {
  return String(str).replace(/[&<>"']/g, (ch) => {
    return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch];
  });
}
