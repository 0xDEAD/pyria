#!/usr/bin/env node
/**
 * Shared canonical English content extractor and Python comment-stripper
 * aligned with web/js/i18n.js overlay keys and upstream issue #194.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export function hashSourceText(text) {
  return crypto.createHash('sha256').update(String(text), 'utf8').digest('hex').slice(0, 12);
}

/**
 * Strips Python `# ...` comments outside single/double/triple-quoted strings,
 * preserving newlines and trailing code structure for byte-equality checks.
 */
export function stripPythonComments(source) {
  const s = String(source ?? '');
  let out = '';
  let i = 0;
  let quote = null; // "'", '"', "'''", '"""'
  const len = s.length;

  while (i < len) {
    if (quote) {
      if (s[i] === '\\' && i + 1 < len) {
        out += s[i] + s[i + 1];
        i += 2;
        continue;
      }
      if (s.startsWith(quote, i)) {
        out += quote;
        i += quote.length;
        quote = null;
        continue;
      }
      out += s[i];
      i += 1;
      continue;
    }

    if (s.startsWith("'''", i) || s.startsWith('"""', i)) {
      quote = s.slice(i, i + 3);
      out += quote;
      i += 3;
      continue;
    }
    if (s[i] === "'" || s[i] === '"') {
      quote = s[i];
      out += quote;
      i += 1;
      continue;
    }
    if (s[i] === '#') {
      // Trim spaces immediately preceding an inline comment before stripping
      out = out.replace(/[ \t]+$/, '');
      while (i < len && s[i] !== '\n') i += 1;
      continue;
    }
    out += s[i];
    i += 1;
  }
  return out;
}

export function hasPythonComment(source) {
  if (typeof source !== 'string' || !source.includes('#')) return false;
  return stripPythonComments(source) !== source;
}

function addIfNonEmpty(map, key, val) {
  if (typeof val === 'string' && val.length > 0) {
    map.set(key, val);
  }
}

function addStarterIfCommented(map, key, val) {
  if (typeof val === 'string' && hasPythonComment(val)) {
    map.set(key, val);
  }
}

export function extractGameEntries(rawGame) {
  const entries = new Map();
  if (!rawGame || typeof rawGame !== 'object') return entries;

  addIfNonEmpty(entries, 'title', rawGame.title);
  addIfNonEmpty(entries, 'currencyName', rawGame.currencyName);

  if (rawGame.terminology && typeof rawGame.terminology === 'object') {
    for (const k of ['era', 'realm', 'trial']) {
      addIfNonEmpty(entries, `terminology/${k}`, rawGame.terminology[k]);
    }
  }

  for (const npc of rawGame.npcs || []) {
    for (const f of ['name', 'role', 'personality', 'catchphrase']) {
      addIfNonEmpty(entries, `npcs/${npc.id}/${f}`, npc[f]);
    }
  }

  for (const c of rawGame.conceptProgression || []) {
    addIfNonEmpty(entries, `conceptProgression/${c.id}/label`, c.label);
    addIfNonEmpty(entries, `conceptProgression/${c.id}/description`, c.description);
  }

  return entries;
}

export function extractCatalogEntries(rawCatalog) {
  const entries = new Map();
  if (!rawCatalog || typeof rawCatalog !== 'object') return entries;

  if (rawCatalog.characterCreation && typeof rawCatalog.characterCreation === 'object') {
    addIfNonEmpty(entries, 'characterCreation/description', rawCatalog.characterCreation.description);
    addStarterIfCommented(entries, 'characterCreation/starterCode', rawCatalog.characterCreation.starterCode);
    for (const fn of rawCatalog.characterCreation.functions || []) {
      addIfNonEmpty(entries, `characterCreation/functions/${fn.name}/description`, fn.description);
    }
  }

  for (const item of rawCatalog.unlockables || []) {
    addIfNonEmpty(entries, `unlockables/${item.id}/name`, item.name);
    addIfNonEmpty(entries, `unlockables/${item.id}/description`, item.description);
  }

  for (const item of rawCatalog.consumables || []) {
    addIfNonEmpty(entries, `consumables/${item.id}/name`, item.name);
    addIfNonEmpty(entries, `consumables/${item.id}/description`, item.description);
  }

  for (const rec of rawCatalog.workshopRecipes || []) {
    addIfNonEmpty(entries, `workshopRecipes/${rec.id}/title`, rec.title);
    addIfNonEmpty(entries, `workshopRecipes/${rec.id}/description`, rec.description);
    addStarterIfCommented(entries, `workshopRecipes/${rec.id}/starterCode`, rec.starterCode);
  }

  for (const ch of rawCatalog.workshopChallenges || []) {
    addIfNonEmpty(entries, `workshopChallenges/${ch.id}/title`, ch.title);
    addIfNonEmpty(entries, `workshopChallenges/${ch.id}/prompt`, ch.prompt);
    addIfNonEmpty(entries, `workshopChallenges/${ch.id}/realmHint`, ch.realmHint);
    addStarterIfCommented(entries, `workshopChallenges/${ch.id}/starterCode`, ch.starterCode);
  }

  return entries;
}

export function extractEraEntries(rawEra) {
  const entries = new Map();
  if (!rawEra || typeof rawEra !== 'object') return entries;

  addIfNonEmpty(entries, 'name', rawEra.name);
  addIfNonEmpty(entries, 'subtitle', rawEra.subtitle);

  for (const act of rawEra.acts || []) {
    addIfNonEmpty(entries, `acts/${act.id}/name`, act.name);
    addIfNonEmpty(entries, `acts/${act.id}/theme`, act.theme);
  }

  for (const realm of rawEra.realms || []) {
    const rp = realm.id;
    for (const f of ['name', 'storyIntro', 'storyOutro', 'miniVisualUpgrade']) {
      addIfNonEmpty(entries, `${rp}/${f}`, realm[f]);
    }

    if (realm.dragon) {
      for (const f of ['name', 'title', 'element', 'rescueDialogue']) {
        addIfNonEmpty(entries, `${rp}/dragon/${f}`, realm.dragon[f]);
      }
    }

    if (realm.cutscenes) {
      for (const listKey of ['preBoss', 'postBoss']) {
        const list = realm.cutscenes[listKey];
        if (!Array.isArray(list)) continue;
        for (let i = 0; i < list.length; i += 1) {
          addIfNonEmpty(entries, `${rp}/cutscenes/${listKey}/${i}/speaker`, list[i]?.speaker);
          addIfNonEmpty(entries, `${rp}/cutscenes/${listKey}/${i}/text`, list[i]?.text);
        }
      }
    }

    for (const trial of realm.trials || []) {
      const tp = `${rp}/${trial.id}`;
      for (const f of ['title', 'storyPrompt', 'objective', 'bugSummary']) {
        addIfNonEmpty(entries, `${tp}/${f}`, trial[f]);
      }

      if (trial.hints) {
        for (const tier of ['tier1_nudge', 'tier2_pattern', 'tier3_walkthrough']) {
          addIfNonEmpty(entries, `${tp}/hints/${tier}`, trial.hints[tier]);
        }
      }

      if (trial.starterCode && typeof trial.starterCode === 'object') {
        for (const mode of ['explorer', 'standard', 'challenge']) {
          addStarterIfCommented(entries, `${tp}/starterCode/${mode}`, trial.starterCode[mode]);
        }
      }

      for (const ch of trial.choices || []) {
        addIfNonEmpty(entries, `${tp}/choices/${ch.id}/label`, ch.label);
        addIfNonEmpty(entries, `${tp}/choices/${ch.id}/explanation`, ch.explanation);
      }

      if (trial.introChoice) {
        for (const f of ['title', 'prompt', 'question']) {
          addIfNonEmpty(entries, `${tp}/introChoice/${f}`, trial.introChoice[f]);
        }
        for (const ch of trial.introChoice.choices || []) {
          addIfNonEmpty(entries, `${tp}/introChoice/choices/${ch.id}/label`, ch.label);
          addIfNonEmpty(entries, `${tp}/introChoice/choices/${ch.id}/explanation`, ch.explanation);
        }
      }

      if (trial.bonusKitReward) {
        addIfNonEmpty(entries, `${tp}/bonusKitReward/name`, trial.bonusKitReward.name);
        addIfNonEmpty(entries, `${tp}/bonusKitReward/description`, trial.bonusKitReward.description);
      }

      if (trial.bossBattle) {
        const bb = trial.bossBattle;
        const bp = `${tp}/bossBattle`;
        if (bb.boss) {
          for (const f of ['name', 'title', 'element', 'introLine', 'defeatLine']) {
            addIfNonEmpty(entries, `${bp}/boss/${f}`, bb.boss[f]);
          }
        }
        if (bb.skillRecap) {
          addIfNonEmpty(entries, `${bp}/skillRecap/title`, bb.skillRecap.title);
          for (let i = 0; i < (bb.skillRecap.items || []).length; i += 1) {
            addIfNonEmpty(entries, `${bp}/skillRecap/items/${i}/skill`, bb.skillRecap.items[i]?.skill);
            addIfNonEmpty(entries, `${bp}/skillRecap/items/${i}/tip`, bb.skillRecap.items[i]?.tip);
          }
        }
        for (let i = 0; i < (bb.apiDocs || []).length; i += 1) {
          addIfNonEmpty(entries, `${bp}/apiDocs/${i}/desc`, bb.apiDocs[i]?.desc);
        }
        for (const ph of bb.phases || []) {
          const pp = `${bp}/phases/${ph.id}`;
          for (const f of ['title', 'objective', 'taunt', 'hitReaction', 'failTaunt', 'pipTip']) {
            addIfNonEmpty(entries, `${pp}/${f}`, ph[f]);
          }
          if (ph.hints) {
            for (const tier of ['tier1_nudge', 'tier2_pattern', 'tier3_walkthrough']) {
              addIfNonEmpty(entries, `${pp}/hints/${tier}`, ph.hints[tier]);
            }
          }
          if (ph.starterCode && typeof ph.starterCode === 'object') {
            for (const mode of ['explorer', 'standard', 'challenge']) {
              addStarterIfCommented(entries, `${pp}/starterCode/${mode}`, ph.starterCode[mode]);
            }
          }
        }
      }
    }
  }

  return entries;
}

export function extractMapsEntries(rawMaps) {
  const entries = new Map();
  for (const rawMap of rawMaps) {
    if (!rawMap || typeof rawMap !== 'object') continue;
    const rp = rawMap.realmId || rawMap.id;
    if (!rp) continue;

    addIfNonEmpty(entries, `${rp}/name`, rawMap.name);

    for (const reg of rawMap.regions || []) {
      addIfNonEmpty(entries, `${rp}/regions/${reg.id}/name`, reg.name);
    }

    for (const ent of rawMap.entities || []) {
      addIfNonEmpty(entries, `${rp}/entities/${ent.id}/label`, ent.label);
      addIfNonEmpty(entries, `${rp}/entities/${ent.id}/title`, ent.title);
      addIfNonEmpty(entries, `${rp}/entities/${ent.id}/message`, ent.message);
    }
  }
  return entries;
}

export function extractAllContentSources(rootDir) {
  const readJson = (rel) => JSON.parse(fs.readFileSync(path.join(rootDir, rel), 'utf8'));
  const sources = new Map();

  sources.set('game', extractGameEntries(readJson('content/game.json')));
  sources.set('catalog', extractCatalogEntries(readJson('content/catalog.json')));

  const eraFiles = fs
    .readdirSync(path.join(rootDir, 'content/eras'))
    .filter((f) => f.endsWith('.json'))
    .sort();
  for (const f of eraFiles) {
    const eraId = f.replace(/\.json$/, '');
    sources.set(eraId, extractEraEntries(readJson(`content/eras/${f}`)));
  }

  const mapFiles = fs
    .readdirSync(path.join(rootDir, 'content/maps'))
    .filter((f) => f.endsWith('.json') && f !== 'schema.json')
    .sort();
  const rawMaps = mapFiles.map((f) => readJson(`content/maps/${f}`));
  sources.set('maps', extractMapsEntries(rawMaps));

  return sources;
}
