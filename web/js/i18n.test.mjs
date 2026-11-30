import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';

import {
  DEFAULT_LOCALE,
  getLocale,
  interpolate,
  localizeCatalog,
  localizeEra,
  localizeGameConfig,
  localizeMap,
  normalizeLocaleCode,
  resetLocaleForTest,
  resolveLocale,
  setLocaleDataForTest,
  t,
  tObj,
  translateAssertionMessage,
} from './i18n.js';

describe('i18n runtime & overlay engine', () => {
  beforeEach(() => {
    resetLocaleForTest();
  });

  it('normalizes regional locale tags to base codes', () => {
    assert.equal(normalizeLocaleCode('de-DE'), 'de');
    assert.equal(normalizeLocaleCode('fr_CA'), 'fr');
    assert.equal(normalizeLocaleCode(' EN '), 'en');
    assert.equal(normalizeLocaleCode(''), '');
  });

  it('resolves locale priority: ?lang= > save > localStorage > navigator > en', () => {
    const supportedCodes = ['en', 'de', 'fr'];

    assert.equal(
      resolveLocale({
        queryLang: 'fr',
        saveLocale: 'de',
        storedLocale: 'de',
        navigatorLanguages: ['de-DE'],
        supportedCodes,
      }),
      'fr'
    );

    assert.equal(
      resolveLocale({
        queryLang: '',
        saveLocale: 'de',
        storedLocale: 'fr',
        navigatorLanguages: ['fr-FR'],
        supportedCodes,
      }),
      'de'
    );

    assert.equal(
      resolveLocale({
        queryLang: '',
        saveLocale: null,
        storedLocale: 'fr',
        navigatorLanguages: ['de-DE'],
        supportedCodes,
      }),
      'fr'
    );

    assert.equal(
      resolveLocale({
        queryLang: '',
        saveLocale: null,
        storedLocale: null,
        navigatorLanguages: ['es-ES', 'de-AT'],
        supportedCodes,
      }),
      'de'
    );

    assert.equal(
      resolveLocale({
        queryLang: 'xx',
        saveLocale: 'yy',
        storedLocale: 'zz',
        navigatorLanguages: ['ja-JP'],
        supportedCodes,
      }),
      DEFAULT_LOCALE
    );
  });

  it('interpolates placeholders and falls back cleanly to English when a key is missing', () => {
    assert.equal(interpolate('Hello {name}, {count} shards!', { name: 'Pip', count: 5 }), 'Hello Pip, 5 shards!');
    assert.equal(interpolate('Keep {missing}', {}), 'Keep {missing}');

    setLocaleDataForTest(
      'de',
      { greeting: { hello: 'Hallo {name}!' } },
      { greeting: { hello: 'Hello {name}!', bye: 'Goodbye!' } }
    );
    assert.equal(getLocale(), 'de');
    assert.equal(t('greeting.hello', { name: 'Rowan' }), 'Hallo Rowan!');
    assert.equal(t('greeting.bye'), 'Goodbye!');
    assert.equal(t('nonexistent.key'), 'nonexistent.key');
    assert.deepEqual(tObj('greeting'), { hello: 'Hallo {name}!' });
  });

  it('overlays game config without mutating raw input', () => {
    const raw = {
      title: 'Pyria: Return of the Bits',
      currencyName: 'Byte Shards',
      terminology: { era: 'Era', realm: 'Realm', trial: 'Trial' },
      npcs: [{ id: 'elder_ada', name: 'Elder Ada', role: 'Mentor', personality: 'Wise', catchphrase: 'Hello!' }],
      conceptProgression: [{ id: 'variables', label: 'Variables', description: 'Named boxes' }],
    };
    const localized = localizeGameConfig(raw, {
      locale: 'de',
      entries: {
        title: { src: 'abc', text: 'Pyria: Rückkehr der Bits' },
        currencyName: { src: 'abc', text: 'Byte-Splitter' },
        'terminology/realm': { src: 'abc', text: 'Reich' },
        'npcs/elder_ada/role': { src: 'abc', text: 'Lehrmeisterin' },
        'conceptProgression/variables/label': { src: 'abc', text: 'Variablen' },
      },
    });
    assert.equal(raw.title, 'Pyria: Return of the Bits');
    assert.equal(localized.title, 'Pyria: Rückkehr der Bits');
    assert.equal(localized.currencyName, 'Byte-Splitter');
    assert.equal(localized.terminology.realm, 'Reich');
    assert.equal(localized.terminology.era, 'Era');
    assert.equal(localized.npcs[0].role, 'Lehrmeisterin');
    assert.equal(localized.conceptProgression[0].label, 'Variablen');
  });

  it('overlays catalog items, recipes, and challenges without mutating raw input', () => {
    const raw = {
      characterCreation: {
        description: 'Forge your hero',
        starterCode: '# edit\nset_name("Rowan")',
        functions: [{ name: 'set_name', description: 'Set hero name' }],
      },
      unlockables: [{ id: 'hat_explorer', name: 'Explorer Hat', description: 'Classic hat' }],
      consumables: [{ id: 'arrow', name: 'Dragon Arrow', description: 'Sharp' }],
      workshopRecipes: [{ id: 'rec-1', title: 'Hat Forge', description: 'Make a hat', starterCode: '# go\nwear_hat("explorer")' }],
      workshopChallenges: [{ id: 'ch-1', title: 'Loop Test', prompt: 'Loop 3x', realmHint: 'Meadow', starterCode: '# loop\n' }],
    };
    const localized = localizeCatalog(raw, {
      locale: 'fr',
      entries: {
        'characterCreation/description': { src: '1', text: 'Forgez votre héros' },
        'characterCreation/functions/set_name/description': { src: '1', text: 'Choisis ton nom' },
        'unlockables/hat_explorer/name': { src: '1', text: 'Chapeau d’Explorateur' },
        'workshopRecipes/rec-1/title': { src: '1', text: 'Forge à Chapeau' },
        'workshopChallenges/ch-1/prompt': { src: '1', text: 'Fais 3 boucles' },
      },
    });
    assert.equal(raw.unlockables[0].name, 'Explorer Hat');
    assert.equal(localized.characterCreation.description, 'Forgez votre héros');
    assert.equal(localized.characterCreation.functions[0].description, 'Choisis ton nom');
    assert.equal(localized.unlockables[0].name, 'Chapeau d’Explorateur');
    assert.equal(localized.workshopRecipes[0].title, 'Forge à Chapeau');
    assert.equal(localized.workshopChallenges[0].prompt, 'Fais 3 boucles');
  });

  it('overlays era data while preserving canonical boss.elementKey and starterCode comments', () => {
    const rawEra = {
      id: 'era-01-8bit',
      name: '8-Bit Era',
      subtitle: 'NES Days',
      acts: [{ id: 'act-1', name: 'Act 1', theme: 'Basics' }],
      realms: [
        {
          id: 'realm-01-meadow',
          name: 'Whispering Meadow',
          storyIntro: 'Intro',
          dragon: { name: 'Spark', title: 'Tiny Dragon', element: 'Light', rescueDialogue: 'Thanks!' },
          trials: [
            {
              id: 'trial-01-01',
              title: 'First Spell',
              storyPrompt: 'Cast a spell',
              objective: 'Say hi',
              starterCode: { standard: '# write code\nsay("hi")' },
              hints: { tier1_nudge: 'Use say' },
              bossBattle: {
                boss: { name: 'Glitch', title: 'Bug', element: 'Shadow', introLine: 'Haha!', defeatLine: 'No!' },
                phases: [{ id: 'p1', title: 'Phase 1', objective: 'Hit it', taunt: 'Try!' }],
              },
            },
          ],
        },
      ],
    };

    const localized = localizeEra(rawEra, {
      locale: 'de',
      entries: {
        name: { src: '1', text: '8-Bit-Ära' },
        'realm-01-meadow/name': { src: '1', text: 'Flüsterwiese' },
        'realm-01-meadow/trial-01-01/starterCode/standard': { src: '1', text: '# schreib Code\nsay("hi")' },
        'realm-01-meadow/trial-01-01/bossBattle/boss/element': { src: '1', text: 'Schatten' },
        'realm-01-meadow/trial-01-01/bossBattle/phases/p1/taunt': { src: '1', text: 'Versuch es!' },
      },
    });

    assert.equal(localized.name, '8-Bit-Ära');
    assert.equal(localized.realms[0].name, 'Flüsterwiese');
    assert.equal(localized.realms[0].trials[0].starterCode.standard, '# schreib Code\nsay("hi")');
    assert.equal(localized.realms[0].trials[0].bossBattle.boss.element, 'Schatten');
    assert.equal(localized.realms[0].trials[0].bossBattle.boss.elementKey, 'Shadow');
    assert.equal(localized.realms[0].trials[0].bossBattle.phases[0].taunt, 'Versuch es!');
  });

  it('overlays map region names and entity labels cleanly', () => {
    const rawMap = {
      realmId: 'realm-01-meadow',
      name: 'Whispering Meadow',
      regions: [{ id: 'clearing', name: "Elder Ada's Clearing" }],
      entities: [{ id: 'npc-ada', label: 'Elder Ada', title: 'Secret', message: 'Hidden!' }],
    };
    const localized = localizeMap(rawMap, {
      locale: 'de',
      entries: {
        'realm-01-meadow/name': { src: '1', text: 'Flüsterwiese' },
        'realm-01-meadow/regions/clearing/name': { src: '1', text: 'Lichtung der Ältesten Ada' },
        'realm-01-meadow/entities/npc-ada/label': { src: '1', text: 'Älteste Ada' },
      },
    });
    assert.equal(rawMap.name, 'Whispering Meadow');
    assert.equal(localized.name, 'Flüsterwiese');
    assert.equal(localized.regions[0].name, 'Lichtung der Ältesten Ada');
    assert.equal(localized.entities[0].label, 'Älteste Ada');
  });

  it('translates common testCode AssertionError messages in non-EN locales while preserving values', () => {
    setLocaleDataForTest(
      'de',
      {
        assertions: {
          nothingPrinted: 'Es wurde noch nichts ausgegeben!',
          expectedVarToBe: 'Erwartet wurde {name} = {expected}, bekommen: {actual}',
          expectedGot: 'Erwartet: {expected}, bekommen: {actual}',
          lineExpectedGot: 'Zeile {line}: erwartet {expected}, bekommen {actual}',
        },
      },
      {}
    );
    assert.equal(translateAssertionMessage('Nothing was printed yet!'), 'Es wurde noch nichts ausgegeben!');
    assert.equal(
      translateAssertionMessage("Expected crystals to be 5, got 3"),
      'Erwartet wurde crystals = 5, bekommen: 3'
    );
    assert.equal(
      translateAssertionMessage("Line 2: expected 'OPEN', got 'CLOSED'"),
      "Zeile 2: erwartet 'OPEN', bekommen 'CLOSED'"
    );
    assert.equal(translateAssertionMessage("Expected 'HI', got 'BYE'"), "Erwartet: 'HI', bekommen: 'BYE'");
  });
});
