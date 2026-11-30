#!/usr/bin/env node
/**
 * Multi-language (i18n) validator aligned with upstream issue #194.
 *
 * Enforces:
 * 1. Valid manifests in web/i18n/manifest.json and site/i18n/manifest.json.
 * 2. Every static t('...') and data-i18n* reference in web/, web/builder/, and site/
 *    resolves to an existing key in its English catalog.
 * 3. For every non-English locale in web/i18n/manifest.json and site/i18n/manifest.json:
 *    - 100% key parity (no missing or extra keys) across UI catalogs.
 *    - Exact placeholder ({name}) parity, backtick code-span preservation,
 *      bold-marker count parity, and non-empty strings.
 * 4. For every non-English locale in web/i18n/manifest.json:
 *    - Complete content overlays under content/i18n/<locale>/ covering
 *      game, catalog, every era file, and maps (100% key coverage, 0 unknown keys).
 *    - Exact 12-char SHA-256 `src` hash match against canonical English source strings.
 *    - Preserved `backtick` code spans, {placeholders}, and **bold** spans.
 *    - Any translated `starterCode` produces byte-identical Python when `#` comments are stripped.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  extractAllContentSources,
  hashSourceText,
  stripPythonComments,
} from './i18n-extract.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const errors = [];

function fail(scope, msg) {
  errors.push(`[${scope}] ${msg}`);
}

function readJson(rel) {
  const abs = path.join(ROOT, rel);
  if (!fs.existsSync(abs)) {
    fail(rel, 'File does not exist');
    return null;
  }
  try {
    return JSON.parse(fs.readFileSync(abs, 'utf8'));
  } catch (err) {
    fail(rel, `Invalid JSON: ${err.message}`);
    return null;
  }
}

function flattenStrings(node, prefix = '', out = new Map()) {
  if (Array.isArray(node)) {
    node.forEach((item, i) => flattenStrings(item, `${prefix}[${i}]`, out));
  } else if (node && typeof node === 'object') {
    for (const [k, v] of Object.entries(node)) {
      flattenStrings(v, prefix ? `${prefix}.${k}` : k, out);
    }
  } else if (typeof node === 'string') {
    out.set(prefix, node);
  }
  return out;
}

function getByPath(obj, keyPath) {
  if (!obj || typeof obj !== 'object') return undefined;
  if (Object.prototype.hasOwnProperty.call(obj, keyPath)) return obj[keyPath];
  const parts = String(keyPath).split('.');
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

function extractPlaceholders(str) {
  const set = new Set();
  for (const m of String(str).matchAll(/\{([a-zA-Z0-9_]+)\}/g)) {
    set.add(m[1]);
  }
  return [...set].sort();
}

function extractBacktickSpans(str) {
  const spans = [];
  for (const m of String(str).matchAll(/`([^`\n]+)`/g)) {
    spans.push(m[1]);
  }
  return spans.sort();
}

function countBoldPairs(str) {
  const matches = String(str).match(/\*\*/g);
  return matches ? Math.floor(matches.length / 2) : 0;
}

function arraysEqual(a, b) {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

function checkFormattingParity(scope, key, enText, locText, { isCode = false, checkPlaceholders = true } = {}) {
  if (typeof locText !== 'string' || locText.trim().length === 0) {
    fail(scope, `${key}: translation is empty`);
    return;
  }

  if (isCode) {
    const enStripped = stripPythonComments(enText);
    const locStripped = stripPythonComments(locText);
    if (enStripped !== locStripped) {
      fail(
        scope,
        `${key}: translated starterCode modified executable Python code outside # comments`
      );
    }
    return;
  }

  if (checkPlaceholders) {
    const enPh = extractPlaceholders(enText);
    const locPh = extractPlaceholders(locText);
    if (!arraysEqual(enPh, locPh)) {
      fail(
        scope,
        `${key}: placeholder mismatch (en=[${enPh.join(', ')}], loc=[${locPh.join(', ')}])`
      );
    }
  }

  const enTicks = extractBacktickSpans(enText);
  const locTicks = extractBacktickSpans(locText);
  if (!arraysEqual(enTicks, locTicks)) {
    fail(
      scope,
      `${key}: backtick code spans changed (en=${JSON.stringify(enTicks)}, loc=${JSON.stringify(locTicks)})`
    );
  }

  const enBold = countBoldPairs(enText);
  const locBold = countBoldPairs(locText);
  if (enBold !== locBold) {
    fail(scope, `${key}: bold (**...**) count mismatch (en=${enBold}, loc=${locBold})`);
  }
}

function validateManifest(rel) {
  const m = readJson(rel);
  if (!m) return null;
  if (m.defaultLocale !== 'en') {
    fail(rel, `defaultLocale must be "en", got ${JSON.stringify(m.defaultLocale)}`);
  }
  if (!Array.isArray(m.locales) || m.locales.length === 0) {
    fail(rel, 'locales must be a non-empty array');
    return null;
  }
  const seen = new Set();
  for (const loc of m.locales) {
    if (!loc || typeof loc.code !== 'string' || !/^[a-z]{2,3}$/.test(loc.code)) {
      fail(rel, `Invalid locale entry: ${JSON.stringify(loc)}`);
      continue;
    }
    if (seen.has(loc.code)) {
      fail(rel, `Duplicate locale code: ${loc.code}`);
    }
    seen.add(loc.code);
    if (!loc.nativeName || !loc.name || !loc.shortLabel) {
      fail(rel, `Locale ${loc.code} missing name/nativeName/shortLabel`);
    }
  }
  if (!seen.has('en')) {
    fail(rel, 'Manifest must include "en"');
  }
  return m;
}

function checkUiCatalogParity(enRel, locRel) {
  const enData = readJson(enRel);
  const locData = readJson(locRel);
  if (!enData || !locData) return;

  const enFlat = flattenStrings(enData);
  const locFlat = flattenStrings(locData);

  for (const [k, enVal] of enFlat.entries()) {
    if (!locFlat.has(k)) {
      fail(locRel, `Missing key: ${k}`);
      continue;
    }
    // Note: sandbox construct hints like construct_fstring or construct_dict contain literal
    // Python examples like `f'Hello {name}'` or `{key: value}` that are not runtime placeholders,
    // except keys with actual format args. Still check placeholders unless literal Python braces.
    const isPythonBraceExample =
      k === 'sandbox.construct_fstring' || k === 'sandbox.construct_dict';
    checkFormattingParity(locRel, k, enVal, locFlat.get(k), {
      checkPlaceholders: !isPythonBraceExample,
    });
  }

  for (const k of locFlat.keys()) {
    if (!enFlat.has(k)) {
      fail(locRel, `Extra key not in ${enRel}: ${k}`);
    }
  }
}

function checkCodeReferences(catalogRel, files, { isSite = false } = {}) {
  const catalog = readJson(catalogRel);
  if (!catalog) return;

  const keyCalls = /\bt\(\s*['"]([a-zA-Z0-9_.-]+)['"]/g;
  const objCalls = /\btObj\(\s*['"]([a-zA-Z0-9_.-]+)['"]/g;
  const domAttrs = /data-i18n(?:-[a-z-]+)?="([a-zA-Z0-9_.-]+)"/g;

  for (const rel of files) {
    const abs = path.join(ROOT, rel);
    if (!fs.existsSync(abs)) continue;
    const src = fs.readFileSync(abs, 'utf8');

    if (rel.endsWith('.html')) {
      for (const m of src.matchAll(domAttrs)) {
        const key = m[1];
        const val = getByPath(catalog, key);
        if (typeof val !== 'string') {
          fail(rel, `data-i18n key "${key}" not found in ${catalogRel}`);
        }
      }
    } else {
      for (const m of src.matchAll(keyCalls)) {
        const key = m[1];
        const val = getByPath(catalog, key);
        if (typeof val !== 'string') {
          fail(rel, `t("${key}") not found in ${catalogRel}`);
        }
      }
      if (!isSite) {
        for (const m of src.matchAll(objCalls)) {
          const key = m[1];
          const val = getByPath(catalog, key);
          if (val === undefined) {
            fail(rel, `tObj("${key}") not found in ${catalogRel}`);
          }
        }
      }
    }
  }
}

// 1. Validate manifests
const webManifest = validateManifest('web/i18n/manifest.json');
const siteManifest = validateManifest('site/i18n/manifest.json');

// 2. Validate English catalogs & code references
const gameJsFiles = fs
  .readdirSync(path.join(ROOT, 'web/js'))
  .filter((f) => f.endsWith('.js') && !f.endsWith('.test.mjs'))
  .sort()
  .map((f) => `web/js/${f}`);

checkCodeReferences('web/i18n/en.json', ['web/index.html', ...gameJsFiles]);
checkCodeReferences('web/i18n/en-builder.json', ['web/builder/index.html', 'web/builder/builder.js']);
checkCodeReferences('site/i18n/en.json', ['site/index.html', 'site/main.js'], { isSite: true });

// 3. Validate non-English UI catalogs and content overlays
const contentSources = extractAllContentSources(ROOT);
let totalContentEntriesChecked = 0;

if (webManifest) {
  for (const loc of webManifest.locales) {
    if (loc.code === 'en') continue;
    checkUiCatalogParity('web/i18n/en.json', `web/i18n/${loc.code}.json`);
    checkUiCatalogParity('web/i18n/en-builder.json', `web/i18n/${loc.code}-builder.json`);

    for (const [sourceName, sourceEntries] of contentSources.entries()) {
      const ovRel = `content/i18n/${loc.code}/${sourceName}.json`;
      const ov = readJson(ovRel);
      if (!ov) continue;
      if (ov.locale !== loc.code) {
        fail(ovRel, `Expected locale "${loc.code}", got ${JSON.stringify(ov.locale)}`);
      }
      if (!ov.entries || typeof ov.entries !== 'object') {
        fail(ovRel, 'Missing "entries" object');
        continue;
      }

      for (const [key, enText] of sourceEntries.entries()) {
        const entry = ov.entries[key];
        if (!entry || typeof entry !== 'object') {
          fail(ovRel, `Missing overlay entry: ${key}`);
          continue;
        }
        const expectedSrc = hashSourceText(enText);
        if (entry.src !== expectedSrc) {
          fail(ovRel, `${key}: stale src hash (expected ${expectedSrc}, got ${entry.src})`);
        }
        const isStarterCode = key.includes('/starterCode');
        // Content prose rarely uses {placeholder}; Python f-strings inside backticks or starterCode
        // use curly braces, so only enforce placeholder parity for UI strings (or non-code text without f-strings).
        const hasPythonBraces =
          /\{[^}]*\}/.test(enText) &&
          (enText.includes('`') || enText.includes("f'") || enText.includes('f"') || sourceName.startsWith('era-') || sourceName === 'catalog');
        checkFormattingParity(ovRel, key, enText, entry.text, {
          isCode: isStarterCode,
          checkPlaceholders: !hasPythonBraces,
        });
        totalContentEntriesChecked += 1;
      }

      for (const key of Object.keys(ov.entries)) {
        if (!sourceEntries.has(key)) {
          fail(ovRel, `Unknown/stale overlay key not in canonical English content: ${key}`);
        }
      }
    }
  }
}

if (siteManifest) {
  for (const loc of siteManifest.locales) {
    if (loc.code === 'en') continue;
    checkUiCatalogParity('site/i18n/en.json', `site/i18n/${loc.code}.json`);
  }
}

if (errors.length > 0) {
  console.error(`i18n validation failed with ${errors.length} error(s):\n`);
  for (const err of errors.slice(0, 80)) {
    console.error(`  - ${err}`);
  }
  if (errors.length > 80) {
    console.error(`  ... and ${errors.length - 80} more error(s).`);
  }
  process.exit(1);
}

const webLocales = (webManifest?.locales || []).map((l) => l.code).join(', ');
const siteLocales = (siteManifest?.locales || []).map((l) => l.code).join(', ');
console.log(
  `i18n validation passed: web=[${webLocales}], site=[${siteLocales}], ${totalContentEntriesChecked} content overlay entries verified.`
);
