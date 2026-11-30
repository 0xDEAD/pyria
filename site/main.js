(() => {
  "use strict";

  const DEFAULT_LOCALE = "en";
  const LOCALE_STORAGE_KEY = "pyria_locale";

  // Interactive 4-Era Previewer defaults (localized via i18n/<locale>.json -> stage.eras.*)
  const ERA_DEFAULTS = {
    "8bit": {
      src: "assets/gameplay-8bit.png",
      alt: "Pyria 8-Bit NES gameplay in Whispering Meadow showing the hero, Pip the dragon sidekick, minimap, and virtual thumbstick",
      title: "Era 1: 8-Bit NES — Whispering Meadow",
      desc: "Start with flat 8-bit pixels, chiptune music, and friendly Python spells like say(), variables, and loops.",
      caption: "Era 1 (8-Bit NES): Whispering Meadow — crisp 8-bit pixels, chiptune music, and your first Python spells.",
    },
    "16bit": {
      src: "assets/gameplay-16bit.png",
      alt: "Pyria 16-Bit SNES gameplay in Coral Shallows with upgraded 32x32 pixel art sprites",
      title: "Era 2: 16-Bit SNES — Coral Shallows",
      desc: "Restore all 8 Bits to unlock lush 32×32 SNES sprites, 4 themed Acts, lists, functions, and dictionaries.",
      caption: "Era 2 (16-Bit SNES): Coral Shallows — upgraded 32x32 SNES pixel art and multi-voice synth music.",
    },
    "32bit": {
      src: "assets/gameplay-32bit-iso.png",
      alt: "Pyria 32-Bit Isometric 2.5D gameplay in Blockstone Highlands with sculpted 3D characters and isometric minimap",
      title: "Era 3: 32-Bit Isometric 2.5D — Blockstone Highlands",
      desc: "The world tilts into an isometric PS1/GBA world with sculpted 3D avatars, stone terraces, tuples, comprehensions, and sets.",
      caption: "Era 3 (32-Bit Isometric 2.5D): Blockstone Highlands — sculpted 3D avatars, elevated terrain terraces, and an isometric 32-bit minimap.",
    },
    "64bit": {
      src: "assets/gameplay-64bit-n64.png",
      alt: "Pyria 64-Bit Nintendo 64 textured 3D gameplay in Polygon Valley with sculpted 3D characters and N64 radar minimap",
      title: "Era 4: 64-Bit N64 3D — Polygon Valley",
      desc: "Burst into WebGL N64 textured 3D across 12 realms of object-oriented Python—from your first class blueprint and inheritance to the 64-Bit Victory Finale.",
      caption: "Era 4 (64-Bit N64 3D): Polygon Valley — WebGL textured 3D with sculpted 3D characters, a third-person follow camera, and an N64 3D radar minimap.",
    },
  };

  let manifest = {
    defaultLocale: DEFAULT_LOCALE,
    locales: [{ code: "en", name: "English", nativeName: "English", shortLabel: "EN" }],
  };
  let currentLocale = DEFAULT_LOCALE;
  let enDict = {};
  let activeDict = {};
  const dictCache = new Map();

  let currentEra = "8bit";
  const stageTabs = document.querySelectorAll(".stage-tab");
  const stageImage = document.getElementById("stage-image");
  const stageTitle = document.getElementById("stage-title");
  const stageDesc = document.getElementById("stage-desc");
  const stageZoomBtn = document.getElementById("stage-zoom-btn");
  const langSelects = [
    document.getElementById("site-lang-select"),
    document.getElementById("site-lang-select-mobile"),
  ].filter(Boolean);

  function normalizeLocaleCode(raw) {
    if (!raw || typeof raw !== "string") return "";
    return raw.trim().toLowerCase().replace("_", "-").split("-")[0];
  }

  function getByPath(obj, key) {
    if (!obj || typeof obj !== "object") return undefined;
    if (Object.prototype.hasOwnProperty.call(obj, key)) return obj[key];
    const parts = String(key).split(".");
    let cur = obj;
    for (let i = 0; i < parts.length; i += 1) {
      const part = parts[i];
      if (cur && typeof cur === "object" && Object.prototype.hasOwnProperty.call(cur, part)) {
        cur = cur[part];
      } else {
        return undefined;
      }
    }
    return cur;
  }

  function lookupString(key) {
    const activeVal = getByPath(activeDict, key);
    if (typeof activeVal === "string") return activeVal;
    const enVal = getByPath(enDict, key);
    if (typeof enVal === "string") return enVal;
    return null;
  }

  function t(key, fallback) {
    const val = lookupString(key);
    if (val !== null) return val;
    return fallback !== undefined ? fallback : key;
  }

  async function fetchJson(url) {
    try {
      const res = await fetch(url, { cache: "no-cache" });
      if (!res.ok) return null;
      return await res.json();
    } catch {
      return null;
    }
  }

  async function loadLocaleDict(code) {
    if (dictCache.has(code)) {
      return dictCache.get(code);
    }
    const data = await fetchJson(`i18n/${encodeURIComponent(code)}.json`);
    if (data && typeof data === "object") {
      dictCache.set(code, data);
      return data;
    }
    return null;
  }

  function getSupportedLocales() {
    return Array.isArray(manifest.locales) && manifest.locales.length
      ? manifest.locales
      : [{ code: DEFAULT_LOCALE, name: "English", nativeName: "English", shortLabel: "EN" }];
  }

  function resolveInitialLocale() {
    const supportedList = getSupportedLocales();
    const supported = new Set(supportedList.map((l) => normalizeLocaleCode(l.code)).filter(Boolean));
    const fallback = supported.has(normalizeLocaleCode(manifest.defaultLocale))
      ? normalizeLocaleCode(manifest.defaultLocale)
      : DEFAULT_LOCALE;

    let queryLang = "";
    try {
      const qs = new URLSearchParams(window.location.search);
      queryLang = normalizeLocaleCode(qs.get("lang") || "");
    } catch {
      // ignore
    }
    if (queryLang && supported.has(queryLang)) {
      try {
        window.localStorage.setItem(LOCALE_STORAGE_KEY, queryLang);
      } catch {
        // ignore
      }
      return queryLang;
    }

    let storedLang = "";
    try {
      storedLang = normalizeLocaleCode(window.localStorage.getItem(LOCALE_STORAGE_KEY) || "");
    } catch {
      // ignore
    }
    if (storedLang && supported.has(storedLang)) {
      return storedLang;
    }

    const navLangs =
      Array.isArray(navigator.languages) && navigator.languages.length
        ? navigator.languages
        : navigator.language
          ? [navigator.language]
          : [];
    for (let i = 0; i < navLangs.length; i += 1) {
      const candidate = normalizeLocaleCode(navLangs[i]);
      if (candidate && supported.has(candidate)) {
        return candidate;
      }
    }

    return fallback;
  }

  function getEraInfo(eraKey) {
    const base = ERA_DEFAULTS[eraKey];
    if (!base) return null;
    const prefix = `stage.eras.${eraKey}`;
    return {
      src: base.src,
      alt: t(`${prefix}.alt`, base.alt),
      title: t(`${prefix}.title`, base.title),
      desc: t(`${prefix}.desc`, base.desc),
      caption: t(`${prefix}.caption`, base.caption),
    };
  }

  function setEra(eraKey) {
    const info = getEraInfo(eraKey);
    if (!info || !stageImage) return;
    currentEra = eraKey;
    stageImage.src = info.src;
    stageImage.alt = info.alt;
    if (stageTitle) stageTitle.textContent = info.title;
    if (stageDesc) stageDesc.textContent = info.desc;

    stageTabs.forEach((tab) => {
      const isActive = tab.dataset.era === eraKey;
      tab.classList.toggle("active", isActive);
      tab.setAttribute("aria-selected", String(isActive));
    });
  }

  function syncLangSelects() {
    langSelects.forEach((sel) => {
      if (sel.value !== currentLocale) {
        sel.value = currentLocale;
      }
    });
  }

  function populateLangSelects() {
    const locales = getSupportedLocales();
    langSelects.forEach((sel) => {
      sel.innerHTML = "";
      locales.forEach((loc) => {
        const opt = document.createElement("option");
        opt.value = loc.code;
        opt.textContent = loc.nativeName || loc.name || loc.code;
        sel.appendChild(opt);
      });
      sel.value = currentLocale;
    });
  }

  function applyTranslations() {
    document.documentElement.lang = currentLocale;

    const titleText = lookupString("meta.title");
    if (titleText !== null) {
      document.title = titleText;
    }

    const metaDesc = document.querySelector('meta[name="description"]');
    const descText = lookupString("meta.description");
    if (metaDesc && descText !== null) {
      metaDesc.setAttribute("content", descText);
    }

    document.querySelectorAll("[data-i18n]").forEach((el) => {
      const val = lookupString(el.getAttribute("data-i18n"));
      if (val !== null) el.textContent = val;
    });

    document.querySelectorAll("[data-i18n-html]").forEach((el) => {
      const val = lookupString(el.getAttribute("data-i18n-html"));
      if (val !== null) el.innerHTML = val;
    });

    document.querySelectorAll("[data-i18n-aria-label]").forEach((el) => {
      const val = lookupString(el.getAttribute("data-i18n-aria-label"));
      if (val !== null) el.setAttribute("aria-label", val);
    });

    document.querySelectorAll("[data-i18n-alt]").forEach((el) => {
      const val = lookupString(el.getAttribute("data-i18n-alt"));
      if (val !== null) el.setAttribute("alt", val);
    });

    document.querySelectorAll("[data-i18n-lightbox-caption]").forEach((el) => {
      const val = lookupString(el.getAttribute("data-i18n-lightbox-caption"));
      if (val !== null) el.dataset.lightboxCaption = val;
    });

    setEra(currentEra);
  }

  async function setLocale(code, persist = true) {
    const norm = normalizeLocaleCode(code);
    const supported = getSupportedLocales().map((l) => normalizeLocaleCode(l.code));
    if (!norm || (!supported.includes(norm) && norm !== DEFAULT_LOCALE)) return;

    currentLocale = norm;
    if (persist) {
      try {
        window.localStorage.setItem(LOCALE_STORAGE_KEY, currentLocale);
      } catch {
        // ignore
      }
    }

    if (currentLocale === DEFAULT_LOCALE) {
      activeDict = enDict;
    } else {
      const locData = await loadLocaleDict(currentLocale);
      activeDict = locData || enDict;
    }

    syncLangSelects();
    applyTranslations();
  }

  async function initI18n() {
    const loadedManifest = await fetchJson("i18n/manifest.json");
    if (loadedManifest && Array.isArray(loadedManifest.locales) && loadedManifest.locales.length > 0) {
      manifest = loadedManifest;
    }

    const loadedEn = await loadLocaleDict(DEFAULT_LOCALE);
    if (loadedEn) {
      enDict = loadedEn;
    }

    currentLocale = resolveInitialLocale();

    if (currentLocale === DEFAULT_LOCALE) {
      activeDict = enDict;
    } else {
      const loadedLocale = await loadLocaleDict(currentLocale);
      activeDict = loadedLocale || enDict;
    }

    populateLangSelects();
    applyTranslations();
  }

  langSelects.forEach((sel) => {
    sel.addEventListener("change", (event) => {
      setLocale(event.target.value, true);
    });
  });

  stageTabs.forEach((tab) => {
    tab.addEventListener("click", () => setEra(tab.dataset.era));
  });

  // Lightbox Modal
  const lightbox = document.getElementById("lightbox");
  const lightboxImg = document.getElementById("lightbox-img");
  const lightboxCaption = document.getElementById("lightbox-caption");

  function openLightbox(src, caption) {
    if (!lightbox || !lightboxImg) return;
    lightboxImg.src = src;
    lightboxImg.alt = caption || t("lightbox.fallbackAlt", "Pyria screenshot");
    if (lightboxCaption) lightboxCaption.textContent = caption || "";
    lightbox.hidden = false;
    document.body.style.overflow = "hidden";
  }

  function closeLightbox() {
    if (!lightbox) return;
    lightbox.hidden = true;
    document.body.style.overflow = "";
  }

  if (stageZoomBtn) {
    stageZoomBtn.addEventListener("click", () => {
      const info = getEraInfo(currentEra);
      if (info) openLightbox(info.src, info.caption);
    });
  }

  document.querySelectorAll(".shot-trigger").forEach((btn) => {
    btn.addEventListener("click", () => {
      openLightbox(btn.dataset.lightboxSrc, btn.dataset.lightboxCaption);
    });
  });

  document.querySelectorAll("[data-lightbox-close]").forEach((el) => {
    el.addEventListener("click", closeLightbox);
  });

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && lightbox && !lightbox.hidden) {
      closeLightbox();
    }
  });

  // Mobile Menu Toggle
  const navToggle = document.getElementById("nav-toggle");
  const mobileMenu = document.getElementById("mobile-menu");

  if (navToggle && mobileMenu) {
    navToggle.addEventListener("click", () => {
      const expanded = navToggle.getAttribute("aria-expanded") === "true";
      navToggle.setAttribute("aria-expanded", String(!expanded));
      mobileMenu.hidden = expanded;
    });

    mobileMenu.querySelectorAll("a").forEach((link) => {
      link.addEventListener("click", () => {
        navToggle.setAttribute("aria-expanded", "false");
        mobileMenu.hidden = true;
      });
    });
  }

  initI18n();
})();
