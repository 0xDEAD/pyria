// Pyria Multi-Language (i18n) Runtime & Content Overlay Engine
// Architecture aligned with upstream issue #194:
// - UI catalogs: web/i18n/<locale>.json (and <locale>-builder.json for /builder & /console)
// - Content overlays: content/i18n/<locale>/<file>.json keyed by stable content ids
//   with { src: "<12-hex-sha256>", text: "..." } entries
// - Resolution priority: ?lang= -> save.preferences.locale -> localStorage -> navigator.languages -> en
// - Node.js test compatibility: synchronous EN fallback loaded from web/i18n/en.json

export const DEFAULT_LOCALE = 'en';
export const LOCALE_STORAGE_KEY = 'pyria_locale';

let _manifest = {
  defaultLocale: DEFAULT_LOCALE,
  locales: [{ code: DEFAULT_LOCALE, name: 'English', nativeName: 'English', shortLabel: 'EN' }],
};
let _namespace = 'game'; // 'game' -> <locale>.json | 'builder' -> <locale>-builder.json
let _uiBasePath = '/i18n';
let _contentBasePath = '/content/i18n';
let _locale = DEFAULT_LOCALE;
let _hasQueryParamLocale = false;
let _ready = false;
let _enDict = {};
let _activeDict = {};

const _dictCache = new Map();
const _overlayCache = new Map();
const _listeners = new Set();

// Synchronous Node.js bootstrap so existing Node unit tests (web/js/*.test.mjs)
// get English UI strings immediately without calling initI18n().
if (typeof window === 'undefined' && typeof process !== 'undefined' && process.versions?.node) {
  try {
    const { readFileSync } = await import('node:fs');
    const enUrl = new URL('../i18n/en.json', import.meta.url);
    const parsed = JSON.parse(readFileSync(enUrl, 'utf8'));
    _enDict = parsed;
    _activeDict = parsed;
    _ready = true;
  } catch {
    // Graceful fallback if web/i18n/en.json is not present yet
  }
}

export function normalizeLocaleCode(raw) {
  if (!raw || typeof raw !== 'string') return '';
  return raw.trim().toLowerCase().replace('_', '-').split('-')[0];
}

function getByPath(obj, key) {
  if (!obj || typeof obj !== 'object') return undefined;
  if (Object.prototype.hasOwnProperty.call(obj, key)) return obj[key];
  const parts = String(key).split('.');
  let cur = obj;
  for (const part of parts) {
    if (cur && typeof cur === 'object' && Object.prototype.hasOwnProperty.call(cur, part)) {
      cur = cur[part];
    } else {
      return undefined;
    }
  }
  return cur;
}

export function interpolate(template, params = {}) {
  if (typeof template !== 'string') return String(template ?? '');
  if (!params || typeof params !== 'object') return template;
  return template.replace(/\{([a-zA-Z0-9_]+)\}/g, (match, name) => {
    if (
      Object.prototype.hasOwnProperty.call(params, name) &&
      params[name] !== undefined &&
      params[name] !== null
    ) {
      return String(params[name]);
    }
    return match;
  });
}

export function t(key, params = {}) {
  let val = getByPath(_activeDict, key);
  if (typeof val !== 'string') {
    val = getByPath(_enDict, key);
  }
  if (typeof val !== 'string') {
    return key;
  }
  return interpolate(val, params);
}

export function tObj(key) {
  const val = getByPath(_activeDict, key);
  if (val !== undefined && val !== null) return val;
  return getByPath(_enDict, key);
}

export function getLocale() {
  return _locale;
}

export function getManifest() {
  return _manifest;
}

export function getSupportedLocales() {
  return Array.isArray(_manifest?.locales) ? _manifest.locales : [];
}

export function isSupportedLocale(code) {
  const norm = normalizeLocaleCode(code);
  return getSupportedLocales().some((l) => l.code === norm);
}

export function isLocaleReady() {
  return _ready;
}

export function hasQueryParamLocale() {
  return _hasQueryParamLocale;
}

/**
 * Pure locale resolver matching issue #194 priority:
 *   ?lang= -> save.preferences.locale -> localStorage -> navigator.languages -> defaultLocale
 */
export function resolveLocale({
  queryLang = '',
  saveLocale = '',
  storedLocale = '',
  navigatorLanguages = [],
  supportedCodes = [DEFAULT_LOCALE],
  defaultLocale = DEFAULT_LOCALE,
} = {}) {
  const supported = new Set(supportedCodes.map(normalizeLocaleCode).filter(Boolean));
  const fallback = supported.has(normalizeLocaleCode(defaultLocale))
    ? normalizeLocaleCode(defaultLocale)
    : DEFAULT_LOCALE;

  const q = normalizeLocaleCode(queryLang);
  if (q && supported.has(q)) return q;

  const sv = normalizeLocaleCode(saveLocale);
  if (sv && supported.has(sv)) return sv;

  const st = normalizeLocaleCode(storedLocale);
  if (st && supported.has(st)) return st;

  for (const lang of navigatorLanguages || []) {
    const n = normalizeLocaleCode(lang);
    if (n && supported.has(n)) return n;
  }

  return fallback;
}

function resolveBrowserLocale(saveLocale = '') {
  let queryLang = '';
  let storedLocale = '';
  let navLangs = [];

  if (typeof window !== 'undefined') {
    try {
      const qs = new URLSearchParams(window.location.search);
      queryLang = qs.get('lang') || '';
    } catch {
      // ignore
    }
    try {
      storedLocale = window.localStorage?.getItem(LOCALE_STORAGE_KEY) || '';
    } catch {
      // ignore
    }
    navLangs =
      Array.isArray(navigator?.languages) && navigator.languages.length
        ? navigator.languages
        : navigator?.language
          ? [navigator.language]
          : [];
  }

  const supportedCodes = getSupportedLocales().map((l) => l.code);
  const normQuery = normalizeLocaleCode(queryLang);
  _hasQueryParamLocale = Boolean(normQuery && supportedCodes.includes(normQuery));

  const resolved = resolveLocale({
    queryLang,
    saveLocale,
    storedLocale,
    navigatorLanguages: navLangs,
    supportedCodes,
    defaultLocale: _manifest?.defaultLocale || DEFAULT_LOCALE,
  });

  if (_hasQueryParamLocale && typeof window !== 'undefined') {
    try {
      window.localStorage?.setItem(LOCALE_STORAGE_KEY, resolved);
    } catch {
      // ignore
    }
  }
  return resolved;
}

async function fetchJsonSafe(url) {
  try {
    const res = await fetch(url, { cache: 'no-cache' });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

function uiCatalogFilename(locale, namespace) {
  return namespace === 'builder' ? `${locale}-builder.json` : `${locale}.json`;
}

async function loadUiCatalog(locale, namespace = _namespace, basePath = _uiBasePath) {
  const file = uiCatalogFilename(locale, namespace);
  const cacheKey = `${basePath}:${file}`;
  if (_dictCache.has(cacheKey)) {
    return _dictCache.get(cacheKey);
  }
  const data = await fetchJsonSafe(`${basePath}/${encodeURIComponent(file)}`);
  if (data && typeof data === 'object') {
    _dictCache.set(cacheKey, data);
    return data;
  }
  return null;
}

export async function initI18n({
  namespace = 'game',
  uiBasePath = '/i18n',
  contentBasePath = '/content/i18n',
  saveLocale = '',
} = {}) {
  _namespace = namespace;
  _uiBasePath = uiBasePath.replace(/\/+$/, '');
  _contentBasePath = contentBasePath.replace(/\/+$/, '');

  const manifestData = await fetchJsonSafe(`${_uiBasePath}/manifest.json`);
  if (manifestData && Array.isArray(manifestData.locales) && manifestData.locales.length > 0) {
    _manifest = manifestData;
  }

  const enData = await loadUiCatalog(DEFAULT_LOCALE, _namespace, _uiBasePath);
  if (enData) {
    _enDict = enData;
  }

  _locale = resolveBrowserLocale(saveLocale);

  if (_locale === DEFAULT_LOCALE) {
    _activeDict = _enDict;
  } else {
    const locData = await loadUiCatalog(_locale, _namespace, _uiBasePath);
    _activeDict = locData || _enDict;
  }

  _ready = true;
  if (typeof document !== 'undefined') {
    document.documentElement.lang = _locale;
    applyDomTranslations(document);
    syncAllLocaleSelects();
  }
  return _locale;
}

/**
 * Applies a hero save's preferred locale unless overridden by ?lang= query param.
 */
export async function applySaveLocalePreference(saveLocale) {
  if (_hasQueryParamLocale || !saveLocale) return _locale;
  const norm = normalizeLocaleCode(saveLocale);
  if (!norm || norm === _locale || !isSupportedLocale(norm)) return _locale;
  return setLocale(norm, { persistStorage: true });
}

export function applyDomTranslations(root = typeof document !== 'undefined' ? document : null) {
  if (!root || typeof root.querySelectorAll !== 'function') return;

  root.querySelectorAll('[data-i18n]').forEach((el) => {
    const key = el.getAttribute('data-i18n');
    if (key) el.textContent = t(key);
  });

  root.querySelectorAll('[data-i18n-html]').forEach((el) => {
    const key = el.getAttribute('data-i18n-html');
    if (key) el.innerHTML = t(key);
  });

  root.querySelectorAll('[data-i18n-placeholder]').forEach((el) => {
    const key = el.getAttribute('data-i18n-placeholder');
    if (key) el.setAttribute('placeholder', t(key));
  });

  root.querySelectorAll('[data-i18n-title]').forEach((el) => {
    const key = el.getAttribute('data-i18n-title');
    if (key) el.setAttribute('title', t(key));
  });

  root.querySelectorAll('[data-i18n-aria-label]').forEach((el) => {
    const key = el.getAttribute('data-i18n-aria-label');
    if (key) el.setAttribute('aria-label', t(key));
  });

  root.querySelectorAll('[data-i18n-alt]').forEach((el) => {
    const key = el.getAttribute('data-i18n-alt');
    if (key) el.setAttribute('alt', t(key));
  });

  if (root === document) {
    const titleKey = document.documentElement?.getAttribute('data-i18n-doc-title');
    if (titleKey) {
      document.title = t(titleKey);
    }
  }
}

function syncAllLocaleSelects() {
  if (typeof document === 'undefined') return;
  document.querySelectorAll('select[data-i18n-locale-select]').forEach((sel) => {
    if (sel.value !== _locale) {
      sel.value = _locale;
    }
  });
}

export function populateLocaleSelect(selectEl) {
  if (!selectEl) return;
  selectEl.setAttribute('data-i18n-locale-select', '1');
  const locales = getSupportedLocales();
  selectEl.innerHTML = '';
  for (const loc of locales) {
    const opt = document.createElement('option');
    opt.value = loc.code;
    opt.textContent = loc.nativeName || loc.name || loc.code;
    selectEl.appendChild(opt);
  }
  selectEl.value = _locale;
  if (!selectEl.dataset.i18nBound) {
    selectEl.dataset.i18nBound = '1';
    selectEl.addEventListener('change', (e) => {
      setLocale(e.target.value);
    });
  }
}

export function onLocaleChange(callback) {
  if (typeof callback !== 'function') return () => {};
  _listeners.add(callback);
  return () => _listeners.delete(callback);
}

export async function setLocale(code, { persistStorage = true } = {}) {
  const norm = normalizeLocaleCode(code);
  if (!norm) return _locale;
  if (!isSupportedLocale(norm) && norm !== DEFAULT_LOCALE) return _locale;

  _locale = norm;
  if (persistStorage && typeof window !== 'undefined') {
    try {
      window.localStorage?.setItem(LOCALE_STORAGE_KEY, _locale);
    } catch {
      // ignore
    }
  }

  if (_locale === DEFAULT_LOCALE) {
    _activeDict = _enDict;
  } else {
    const locData = await loadUiCatalog(_locale, _namespace, _uiBasePath);
    _activeDict = locData || _enDict;
  }

  if (typeof document !== 'undefined') {
    document.documentElement.lang = _locale;
    applyDomTranslations(document);
    syncAllLocaleSelects();
  }

  for (const listener of [..._listeners]) {
    try {
      await listener(_locale);
    } catch (err) {
      console.warn('Locale change listener failed:', err);
    }
  }
  return _locale;
}

// ==================== CONTENT OVERLAY LOADERS (Issue #194) ====================

async function loadContentOverlay(fileName, locale = _locale) {
  const norm = normalizeLocaleCode(locale);
  if (!norm || norm === DEFAULT_LOCALE) return null;
  const cacheKey = `${_contentBasePath}:${norm}:${fileName}`;
  if (_overlayCache.has(cacheKey)) {
    return _overlayCache.get(cacheKey);
  }
  const url = `${_contentBasePath}/${encodeURIComponent(norm)}/${encodeURIComponent(fileName)}.json`;
  const data = await fetchJsonSafe(url);
  const normalized = data && typeof data === 'object' ? data : null;
  _overlayCache.set(cacheKey, normalized);
  return normalized;
}

export async function loadGameOverlay(locale = _locale) {
  return loadContentOverlay('game', locale);
}

export async function loadCatalogOverlay(locale = _locale) {
  return loadContentOverlay('catalog', locale);
}

export async function loadEraOverlay(eraId, locale = _locale) {
  if (!eraId) return null;
  return loadContentOverlay(eraId, locale);
}

export async function loadMapsOverlay(locale = _locale) {
  return loadContentOverlay('maps', locale);
}

function getEntryText(entries, key) {
  if (!entries || !Object.prototype.hasOwnProperty.call(entries, key)) return undefined;
  const entry = entries[key];
  if (typeof entry === 'string') return entry;
  if (entry && typeof entry === 'object' && typeof entry.text === 'string') {
    return entry.text;
  }
  return undefined;
}

function applyEntry(obj, field, entries, key) {
  const txt = getEntryText(entries, key);
  if (typeof txt === 'string') {
    obj[field] = txt;
  }
}

// ==================== PURE CONTENT OVERLAY MERGERS ====================

export function localizeGameConfig(rawGame, overlay) {
  if (!rawGame || typeof rawGame !== 'object') return rawGame;
  const out = structuredClone(rawGame);
  const entries = overlay?.entries;
  if (!entries || typeof entries !== 'object') return out;

  applyEntry(out, 'title', entries, 'title');
  applyEntry(out, 'currencyName', entries, 'currencyName');

  if (out.terminology && typeof out.terminology === 'object') {
    for (const k of ['era', 'realm', 'trial']) {
      applyEntry(out.terminology, k, entries, `terminology/${k}`);
    }
  }

  if (Array.isArray(out.npcs)) {
    for (const npc of out.npcs) {
      for (const f of ['name', 'role', 'personality', 'catchphrase']) {
        applyEntry(npc, f, entries, `npcs/${npc.id}/${f}`);
      }
    }
  }

  if (Array.isArray(out.conceptProgression)) {
    for (const c of out.conceptProgression) {
      applyEntry(c, 'label', entries, `conceptProgression/${c.id}/label`);
      applyEntry(c, 'description', entries, `conceptProgression/${c.id}/description`);
    }
  }

  return out;
}

export function localizeCatalog(rawCatalog, overlay) {
  if (!rawCatalog || typeof rawCatalog !== 'object') return rawCatalog;
  const out = structuredClone(rawCatalog);
  const entries = overlay?.entries;
  if (!entries || typeof entries !== 'object') return out;

  if (out.characterCreation && typeof out.characterCreation === 'object') {
    applyEntry(out.characterCreation, 'description', entries, 'characterCreation/description');
    applyEntry(out.characterCreation, 'starterCode', entries, 'characterCreation/starterCode');
    if (Array.isArray(out.characterCreation.functions)) {
      for (const fn of out.characterCreation.functions) {
        applyEntry(fn, 'description', entries, `characterCreation/functions/${fn.name}/description`);
      }
    }
  }

  for (const item of out.unlockables || []) {
    applyEntry(item, 'name', entries, `unlockables/${item.id}/name`);
    applyEntry(item, 'description', entries, `unlockables/${item.id}/description`);
  }

  for (const item of out.consumables || []) {
    applyEntry(item, 'name', entries, `consumables/${item.id}/name`);
    applyEntry(item, 'description', entries, `consumables/${item.id}/description`);
  }

  for (const rec of out.workshopRecipes || []) {
    applyEntry(rec, 'title', entries, `workshopRecipes/${rec.id}/title`);
    applyEntry(rec, 'description', entries, `workshopRecipes/${rec.id}/description`);
    applyEntry(rec, 'starterCode', entries, `workshopRecipes/${rec.id}/starterCode`);
  }

  for (const ch of out.workshopChallenges || []) {
    applyEntry(ch, 'title', entries, `workshopChallenges/${ch.id}/title`);
    applyEntry(ch, 'prompt', entries, `workshopChallenges/${ch.id}/prompt`);
    applyEntry(ch, 'realmHint', entries, `workshopChallenges/${ch.id}/realmHint`);
    applyEntry(ch, 'starterCode', entries, `workshopChallenges/${ch.id}/starterCode`);
  }

  return out;
}

export function localizeEra(rawEra, overlay) {
  if (!rawEra || typeof rawEra !== 'object') return rawEra;
  const out = structuredClone(rawEra);

  // Preserve canonical boss.elementKey so BossArenaRenderer color lookup works in any locale
  for (const realm of out.realms || []) {
    for (const trial of realm.trials || []) {
      if (trial.bossBattle?.boss?.element && !trial.bossBattle.boss.elementKey) {
        trial.bossBattle.boss.elementKey = trial.bossBattle.boss.element;
      }
    }
  }

  const entries = overlay?.entries;
  if (!entries || typeof entries !== 'object') return out;

  applyEntry(out, 'name', entries, 'name');
  applyEntry(out, 'subtitle', entries, 'subtitle');

  for (const act of out.acts || []) {
    applyEntry(act, 'name', entries, `acts/${act.id}/name`);
    applyEntry(act, 'theme', entries, `acts/${act.id}/theme`);
  }

  for (const realm of out.realms || []) {
    const rp = realm.id;
    for (const f of ['name', 'storyIntro', 'storyOutro', 'miniVisualUpgrade']) {
      applyEntry(realm, f, entries, `${rp}/${f}`);
    }

    if (realm.dragon) {
      for (const f of ['name', 'title', 'element', 'rescueDialogue']) {
        applyEntry(realm.dragon, f, entries, `${rp}/dragon/${f}`);
      }
    }

    if (realm.cutscenes) {
      for (const listKey of ['preBoss', 'postBoss']) {
        const list = realm.cutscenes[listKey];
        if (!Array.isArray(list)) continue;
        for (let i = 0; i < list.length; i += 1) {
          applyEntry(list[i], 'speaker', entries, `${rp}/cutscenes/${listKey}/${i}/speaker`);
          applyEntry(list[i], 'text', entries, `${rp}/cutscenes/${listKey}/${i}/text`);
        }
      }
    }

    for (const trial of realm.trials || []) {
      const tp = `${rp}/${trial.id}`;
      for (const f of ['title', 'storyPrompt', 'objective', 'bugSummary']) {
        applyEntry(trial, f, entries, `${tp}/${f}`);
      }

      if (trial.hints) {
        for (const tier of ['tier1_nudge', 'tier2_pattern', 'tier3_walkthrough']) {
          applyEntry(trial.hints, tier, entries, `${tp}/hints/${tier}`);
        }
      }

      if (trial.starterCode && typeof trial.starterCode === 'object') {
        for (const mode of ['explorer', 'standard', 'challenge']) {
          applyEntry(trial.starterCode, mode, entries, `${tp}/starterCode/${mode}`);
        }
      }

      for (const ch of trial.choices || []) {
        applyEntry(ch, 'label', entries, `${tp}/choices/${ch.id}/label`);
        applyEntry(ch, 'explanation', entries, `${tp}/choices/${ch.id}/explanation`);
      }

      if (trial.introChoice) {
        for (const f of ['title', 'prompt', 'question']) {
          applyEntry(trial.introChoice, f, entries, `${tp}/introChoice/${f}`);
        }
        for (const ch of trial.introChoice.choices || []) {
          applyEntry(ch, 'label', entries, `${tp}/introChoice/choices/${ch.id}/label`);
          applyEntry(ch, 'explanation', entries, `${tp}/introChoice/choices/${ch.id}/explanation`);
        }
      }

      if (trial.bonusKitReward) {
        applyEntry(trial.bonusKitReward, 'name', entries, `${tp}/bonusKitReward/name`);
        applyEntry(trial.bonusKitReward, 'description', entries, `${tp}/bonusKitReward/description`);
      }

      if (trial.bossBattle) {
        const bb = trial.bossBattle;
        const bp = `${tp}/bossBattle`;
        if (bb.boss) {
          for (const f of ['name', 'title', 'element', 'introLine', 'defeatLine']) {
            applyEntry(bb.boss, f, entries, `${bp}/boss/${f}`);
          }
        }
        if (bb.skillRecap) {
          applyEntry(bb.skillRecap, 'title', entries, `${bp}/skillRecap/title`);
          for (let i = 0; i < (bb.skillRecap.items || []).length; i += 1) {
            applyEntry(bb.skillRecap.items[i], 'skill', entries, `${bp}/skillRecap/items/${i}/skill`);
            applyEntry(bb.skillRecap.items[i], 'tip', entries, `${bp}/skillRecap/items/${i}/tip`);
          }
        }
        for (let i = 0; i < (bb.apiDocs || []).length; i += 1) {
          applyEntry(bb.apiDocs[i], 'desc', entries, `${bp}/apiDocs/${i}/desc`);
        }
        for (const ph of bb.phases || []) {
          const pp = `${bp}/phases/${ph.id}`;
          for (const f of ['title', 'objective', 'taunt', 'hitReaction', 'failTaunt', 'pipTip']) {
            applyEntry(ph, f, entries, `${pp}/${f}`);
          }
          if (ph.hints) {
            for (const tier of ['tier1_nudge', 'tier2_pattern', 'tier3_walkthrough']) {
              applyEntry(ph.hints, tier, entries, `${pp}/hints/${tier}`);
            }
          }
          if (ph.starterCode && typeof ph.starterCode === 'object') {
            for (const mode of ['explorer', 'standard', 'challenge']) {
              applyEntry(ph.starterCode, mode, entries, `${pp}/starterCode/${mode}`);
            }
          }
        }
      }
    }
  }

  return out;
}

export function localizeMap(rawMap, mapsOverlay) {
  if (!rawMap || typeof rawMap !== 'object') return rawMap;
  const out = structuredClone(rawMap);
  const entries = mapsOverlay?.entries;
  if (!entries || typeof entries !== 'object') return out;

  const rp = rawMap.realmId || rawMap.id;
  if (!rp) return out;

  applyEntry(out, 'name', entries, `${rp}/name`);

  for (const reg of out.regions || []) {
    applyEntry(reg, 'name', entries, `${rp}/regions/${reg.id}/name`);
  }

  for (const ent of out.entities || []) {
    applyEntry(ent, 'label', entries, `${rp}/entities/${ent.id}/label`);
    applyEntry(ent, 'title', entries, `${rp}/entities/${ent.id}/title`);
    applyEntry(ent, 'message', entries, `${rp}/entities/${ent.id}/message`);
  }

  return out;
}

// ==================== SANDBOX MESSAGES & ASSERTION TRANSLATOR ====================

export function getSandboxMessages() {
  const enObj = getByPath(_enDict, 'sandbox') || {};
  const locObj = getByPath(_activeDict, 'sandbox') || {};
  return { ...enObj, ...locObj };
}

/**
 * Translates common English AssertionError messages emitted by testCode
 * while preserving exact expected/actual Python literals.
 */
export function translateAssertionMessage(rawMsg) {
  if (!rawMsg || typeof rawMsg !== 'string' || _locale === DEFAULT_LOCALE) {
    return rawMsg;
  }
  const msg = rawMsg.trim();

  // "Nothing was printed yet! Make sure you call say(...)."
  const mNothingCall = msg.match(/^Nothing was (?:printed|said) yet!\s*Make sure you call\s+(.+?)\.?$/i);
  if (mNothingCall) {
    return t('assertions.nothingPrintedCall', { fn: mNothingCall[1] });
  }
  if (/^Nothing was (?:printed|said) yet!?$/i.test(msg)) {
    return t('assertions.nothingPrinted');
  }

  // "Expected 'X', got 'Y' (check your spelling!)"
  const mExpGotSpell = msg.match(/^Expected\s+(.+?),\s+got\s+(.+?)\s*\(check your spelling!?\)\.?$/i);
  if (mExpGotSpell) {
    return t('assertions.expectedGotSpelling', { expected: mExpGotSpell[1], actual: mExpGotSpell[2] });
  }

  // "Expected <var> to be X, got Y"
  const mExpVar = msg.match(/^Expected\s+([a-zA-Z_][a-zA-Z0-9_.\[\]]*)\s+to be\s+(.+?),\s+got\s+(.+?)\.?$/i);
  if (mExpVar) {
    return t('assertions.expectedVarToBe', {
      name: mExpVar[1],
      expected: mExpVar[2],
      actual: mExpVar[3],
    });
  }

  // "Expected N lines, got M"
  const mExpLines = msg.match(/^Expected\s+(\d+)\s+lines?,\s+got\s+(\d+)\.?$/i);
  if (mExpLines) {
    return t('assertions.expectedLines', { expected: mExpLines[1], actual: mExpLines[2] });
  }

  // "Line N: expected X, got Y"
  const mLineExp = msg.match(/^Line\s+(\d+):\s*expected\s+(.+?),\s+got\s+(.+?)\.?$/i);
  if (mLineExp) {
    return t('assertions.lineExpectedGot', {
      line: mLineExp[1],
      expected: mLineExp[2],
      actual: mLineExp[3],
    });
  }

  // "Almost on line N! Check capitalization: expected X, got Y."
  const mCapLine = msg.match(/^Almost on line\s+(\d+)!\s*Check capitalization[^]*?expected\s+(.+?),\s+got\s+(.+?)\.?$/i);
  if (mCapLine) {
    return t('assertions.almostLineCaps', {
      line: mCapLine[1],
      expected: mCapLine[2],
      actual: mCapLine[3],
    });
  }

  // "Almost! Check your spacing..." / "squished together"
  if (/squished together/i.test(msg)) {
    return t('assertions.wordsSquished');
  }
  if (/^Almost!\s*Check (?:your )?spacing/i.test(msg)) {
    return t('assertions.checkSpacing');
  }
  if (/^Almost!\s*Check capitalization/i.test(msg)) {
    return t('assertions.checkCapitalization');
  }

  // Generic "Expected X, got Y"
  const mExpGot = msg.match(/^Expected\s+(.+?),\s+(?:but\s+)?got\s+(.+?)\.?$/i);
  if (mExpGot) {
    return t('assertions.expectedGot', { expected: mExpGot[1], actual: mExpGot[2] });
  }

  return rawMsg;
}

// ==================== TEST HELPERS ====================

export function setLocaleDataForTest(locale, activeDict, enDict = null) {
  _locale = normalizeLocaleCode(locale) || DEFAULT_LOCALE;
  if (enDict) _enDict = enDict;
  _activeDict = activeDict || _enDict;
  _ready = true;
}

export function resetLocaleForTest() {
  _locale = DEFAULT_LOCALE;
  _activeDict = _enDict;
  _hasQueryParamLocale = false;
  _overlayCache.clear();
  _dictCache.clear();
}
