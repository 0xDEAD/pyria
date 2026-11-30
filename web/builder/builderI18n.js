// Parent & Builder Console i18n wrapper built on top of /js/i18n.js

import {
  DEFAULT_LOCALE,
  SUPPORTED_LOCALES,
  LOCALE_LABELS,
  normalizeLocale,
  resolveLocale,
  readBrowserLocaleSources,
  storeLocale,
  interpolate,
} from '/js/i18n.js?v=20261130c';

let activeLocale = DEFAULT_LOCALE;
let englishCatalog = {};
let activeCatalog = {};
const listeners = new Set();

function lookupPath(obj, key) {
  if (!obj || typeof obj !== 'object') return undefined;
  if (typeof obj[key] === 'string') return obj[key];
  const parts = String(key).split('.');
  let cur = obj;
  for (const part of parts) {
    if (!cur || typeof cur !== 'object' || !(part in cur)) return undefined;
    cur = cur[part];
  }
  return typeof cur === 'string' ? cur : undefined;
}

async function fetchBuilderCatalog(locale) {
  const res = await fetch(`/i18n/${encodeURIComponent(locale)}-builder.json`);
  if (!res.ok) throw new Error(`Missing builder catalog for ${locale}`);
  return res.json();
}

export async function initI18n() {
  const sources = readBrowserLocaleSources();
  const wanted = resolveLocale(sources);
  try {
    englishCatalog = await fetchBuilderCatalog(DEFAULT_LOCALE);
  } catch {
    englishCatalog = {};
  }
  if (wanted !== DEFAULT_LOCALE) {
    try {
      activeCatalog = await fetchBuilderCatalog(wanted);
      activeLocale = wanted;
    } catch {
      activeCatalog = englishCatalog;
      activeLocale = DEFAULT_LOCALE;
    }
  } else {
    activeCatalog = englishCatalog;
    activeLocale = DEFAULT_LOCALE;
  }
  if (sources.query) storeLocale(activeLocale);
  if (typeof document !== 'undefined' && document.documentElement) {
    document.documentElement.lang = activeLocale;
  }
  return activeLocale;
}

export async function setLocale(nextLocale) {
  const wanted = normalizeLocale(nextLocale) || DEFAULT_LOCALE;
  if (wanted === DEFAULT_LOCALE) {
    activeCatalog = englishCatalog;
    activeLocale = DEFAULT_LOCALE;
  } else {
    try {
      activeCatalog = await fetchBuilderCatalog(wanted);
      activeLocale = wanted;
    } catch {
      activeCatalog = englishCatalog;
      activeLocale = DEFAULT_LOCALE;
    }
  }
  storeLocale(activeLocale);
  if (typeof document !== 'undefined' && document.documentElement) {
    document.documentElement.lang = activeLocale;
  }
  for (const fn of listeners) {
    try {
      fn(activeLocale);
    } catch (err) {
      console.warn('builder i18n listener error:', err);
    }
  }
  return activeLocale;
}

export function onLocaleChange(fn) {
  if (typeof fn === 'function') listeners.add(fn);
  return () => listeners.delete(fn);
}

export function t(key, vars = null) {
  const tpl = lookupPath(activeCatalog, key) ?? lookupPath(englishCatalog, key);
  if (typeof tpl !== 'string') return interpolate(String(key), vars);
  return interpolate(tpl, vars);
}

export function applyDomTranslations(root = document) {
  if (!root || typeof root.querySelectorAll !== 'function') return;
  const docTitleKey = document?.documentElement?.getAttribute('data-i18n-doc-title');
  if (docTitleKey) {
    const translatedTitle = lookupPath(activeCatalog, docTitleKey) ?? lookupPath(englishCatalog, docTitleKey);
    if (translatedTitle) document.title = translatedTitle;
  }
  for (const el of root.querySelectorAll('[data-i18n]')) {
    const key = el.getAttribute('data-i18n');
    if (key) el.textContent = t(key);
  }
  for (const el of root.querySelectorAll('[data-i18n-html]')) {
    const key = el.getAttribute('data-i18n-html');
    if (key) el.innerHTML = t(key);
  }
  for (const el of root.querySelectorAll('[data-i18n-title]')) {
    const key = el.getAttribute('data-i18n-title');
    if (key) el.setAttribute('title', t(key));
  }
  for (const el of root.querySelectorAll('[data-i18n-aria-label]')) {
    const key = el.getAttribute('data-i18n-aria-label');
    if (key) el.setAttribute('aria-label', t(key));
  }
  for (const el of root.querySelectorAll('[data-i18n-placeholder]')) {
    const key = el.getAttribute('data-i18n-placeholder');
    if (key) el.setAttribute('placeholder', t(key));
  }
}

export function populateLocaleSelect(selectEl) {
  if (!selectEl) return;
  if (SUPPORTED_LOCALES.length <= 1) {
    selectEl.classList.add('hidden');
    return;
  }
  selectEl.classList.remove('hidden');
  selectEl.innerHTML = '';
  for (const code of SUPPORTED_LOCALES) {
    const opt = document.createElement('option');
    opt.value = code;
    opt.textContent = LOCALE_LABELS[code] || code;
    selectEl.appendChild(opt);
  }
  selectEl.value = activeLocale;
  if (!selectEl.dataset.builderI18nWired) {
    selectEl.dataset.builderI18nWired = '1';
    selectEl.addEventListener('change', (e) => {
      setLocale(e.target.value).catch(() => {});
    });
  }
}
