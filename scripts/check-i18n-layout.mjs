#!/usr/bin/env node
/**
 * Automated headless Chrome layout & i18n audit across EN, DE, FR and
 * desktop/standard/mobile viewports (1280x800, 1024x608, 390x844).
 *
 * Checks every screen & modal for:
 *  1. Horizontal page overflow (scrollWidth > innerWidth)
 *  2. Text / control overflow outside its container or clipping (scrollWidth > clientWidth)
 *  3. Sibling element overlap inside bars, headers, toolbars, tabs, and action rows
 *  4. Untranslated key leaks or unresolved {placeholders}
 *
 * Usage:
 *   node scripts/check-i18n-layout.mjs [--locales=en,de,fr] [--shots=/tmp/shots]
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const args = process.argv.slice(2);
const localesArg = args.find((a) => a.startsWith('--locales='));
const shotsArg = args.find((a) => a.startsWith('--shots='));
const LOCALES = localesArg ? localesArg.split('=')[1].split(',') : ['en', 'de', 'fr'];
const SHOTS_DIR = shotsArg ? shotsArg.split('=')[1] : null;
if (SHOTS_DIR) fs.mkdirSync(SHOTS_DIR, { recursive: true });

const VIEWPORTS = [
  { name: 'desktop', width: 1280, height: 800, mobile: false },
  { name: 'standard', width: 1024, height: 608, mobile: false },
  { name: 'mobile', width: 390, height: 844, mobile: true },
];

const CHROMES = [
  process.env.CHROME_PATH,
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
].filter(Boolean);

function findChrome() {
  for (const p of CHROMES) {
    try {
      fs.accessSync(p, fs.constants.X_OK);
      return p;
    } catch {
      // keep searching
    }
  }
  throw new Error('No Chrome binary found.');
}

function freePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.on('error', reject);
    srv.listen(0, '127.0.0.1', () => {
      const { port } = srv.address();
      srv.close(() => resolve(port));
    });
  });
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function until(label, fn, { timeout = 30000, every = 120 } = {}) {
  const deadline = Date.now() + timeout;
  let last;
  for (;;) {
    try {
      last = await fn();
      if (last) return last;
    } catch (err) {
      last = err.message;
    }
    if (Date.now() > deadline) {
      throw new Error(`Timed out waiting for ${label}` + (last ? ` (last: ${last})` : ''));
    }
    await sleep(every);
  }
}

async function startGameServer() {
  const port = await freePort();
  const dbDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pyria-layout-'));
  const proc = spawn(
    'python3',
    ['server/app.py', '--host', '127.0.0.1', '--port', String(port), '--dev', '--db', path.join(dbDir, 'layout.sqlite3')],
    { cwd: ROOT, stdio: ['ignore', 'pipe', 'pipe'] }
  );
  let log = '';
  proc.stdout.on('data', (d) => { log += d; });
  proc.stderr.on('data', (d) => { log += d; });
  const base = `http://127.0.0.1:${port}`;
  await until('game server health', async () => {
    if (proc.exitCode !== null) throw new Error(`server exited (${proc.exitCode}):\n${log}`);
    const res = await fetch(`${base}/api/health`).catch(() => null);
    return res?.ok;
  });
  const seedSave = async (payload) => {
    const res = await fetch(`${base}/api/saves`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    return res.json();
  };
  const rowanPayload = {
    heroName: 'Rowan',
    eraId: 'era-01-8bit',
    realmId: 'realm-01-meadow',
    visualEra: '8bit',
    byteShards: 250,
    solvedTrials: ['trial-01-01'],
    completedTrials: ['trial-01-01'],
    seenCutscenes: ['opening'],
    rescuedDragons: [],
    position: { realmId: 'realm-01-meadow', x: 10, y: 36 },
    appearance: { skin: 'warm_tan', hair: 'spiky', tunic: 'emerald' },
  };
  const rowanCreated = await seedSave(rowanPayload);
  const rowanId = rowanCreated?.save?.id || rowanCreated?.id;
  await seedSave({
    heroName: 'Lyra',
    eraId: 'era-01-8bit',
    realmId: 'realm-01-meadow',
    visualEra: '8bit',
    byteShards: 80,
    solvedTrials: [],
    completedTrials: [],
    seenCutscenes: ['opening'],
    rescuedDragons: [],
    position: { realmId: 'realm-01-meadow', x: 21, y: 24 },
    appearance: { skin: 'light_peach', hair: 'braids', tunic: 'royal' },
  });
  await seedSave({
    heroName: 'Kael',
    eraId: 'era-01-8bit',
    realmId: 'realm-01-meadow',
    visualEra: '8bit',
    byteShards: 120,
    solvedTrials: ['trial-01-01'],
    completedTrials: ['trial-01-01'],
    seenCutscenes: ['opening'],
    rescuedDragons: [],
    position: { realmId: 'realm-01-meadow', x: 28, y: 24 },
    appearance: { skin: 'deep_brown', hair: 'curly', tunic: 'crimson' },
  });
  return {
    base,
    async resetRowan() {
      if (!rowanId) return;
      await fetch(`${base}/api/saves/${rowanId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(rowanPayload),
      });
    },
    stop() {
      proc.kill('SIGTERM');
      fs.rmSync(dbDir, { recursive: true, force: true });
    },
  };
}

async function startSiteServer() {
  const port = await freePort();
  const proc = spawn('python3', ['-m', 'http.server', String(port), '--bind', '127.0.0.1', '--directory', 'site'], {
    cwd: ROOT,
    stdio: ['ignore', 'ignore', 'ignore'],
  });
  const base = `http://127.0.0.1:${port}`;
  await until('site server', async () => {
    const res = await fetch(`${base}/index.html`).catch(() => null);
    return res?.ok;
  });
  return {
    base,
    stop() {
      proc.kill('SIGTERM');
    },
  };
}

class Chrome {
  #ws;
  #next = 1;
  #pending = new Map();

  constructor(ws, proc, profileDir) {
    this.#ws = ws;
    this.proc = proc;
    this.profileDir = profileDir;
    ws.addEventListener('message', (ev) => {
      const msg = JSON.parse(ev.data);
      if (msg.id && this.#pending.has(msg.id)) {
        const { resolve, reject } = this.#pending.get(msg.id);
        this.#pending.delete(msg.id);
        if (msg.error) reject(new Error(`${msg.error.message}`));
        else resolve(msg.result);
      }
    });
  }

  static async launch() {
    const bin = findChrome();
    const port = await freePort();
    const profileDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pyria-chrome-layout-'));
    const proc = spawn(
      bin,
      [
        '--headless=new',
        `--remote-debugging-port=${port}`,
        `--user-data-dir=${profileDir}`,
        '--window-size=1280,800',
        '--no-first-run',
        '--no-default-browser-check',
        '--disable-extensions',
        '--mute-audio',
        '--force-device-scale-factor=1',
        '--use-angle=swiftshader',
        '--enable-unsafe-swiftshader',
        'about:blank',
      ],
      { stdio: ['ignore', 'ignore', 'pipe'] }
    );
    const version = await until('Chrome debug port', async () => {
      const res = await fetch(`http://127.0.0.1:${port}/json/version`).catch(() => null);
      return res?.ok ? res.json() : null;
    });
    const ws = new WebSocket(version.webSocketDebuggerUrl);
    await new Promise((resolve, reject) => {
      ws.addEventListener('open', resolve, { once: true });
      ws.addEventListener('error', () => reject(new Error('WS failed')), { once: true });
    });
    return new Chrome(ws, proc, profileDir);
  }

  send(method, params = {}, sessionId) {
    const id = this.#next++;
    return new Promise((resolve, reject) => {
      this.#pending.set(id, { resolve, reject });
      this.#ws.send(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) }));
    });
  }

  async newPage() {
    const { targetId } = await this.send('Target.createTarget', { url: 'about:blank' });
    const { sessionId } = await this.send('Target.attachToTarget', { targetId, flatten: true });
    const page = new Page(this, sessionId, targetId);
    await page.send('Page.enable');
    await page.send('Runtime.enable');
    return page;
  }

  async close() {
    try { this.#ws.close(); } catch {}
    const exited = new Promise((r) => this.proc.once('exit', r));
    this.proc.kill('SIGTERM');
    await Promise.race([exited, sleep(4000)]);
    try {
      fs.rmSync(this.profileDir, { recursive: true, force: true, maxRetries: 10, retryDelay: 150 });
    } catch {
      // Ignore transient Chrome profile flush races on exit
    }
  }
}

class Page {
  constructor(chrome, sessionId, targetId) {
    this.chrome = chrome;
    this.sessionId = sessionId;
    this.targetId = targetId;
  }
  send(method, params) {
    return this.chrome.send(method, params, this.sessionId);
  }
  async setViewport({ width, height, mobile }) {
    await this.send('Emulation.setDeviceMetricsOverride', {
      width,
      height,
      deviceScaleFactor: 1,
      mobile: Boolean(mobile),
    });
  }
  async goto(url) {
    await this.send('Page.navigate', { url });
    await until(`load ${url}`, async () => await this.eval('document.readyState === "complete"'));
    await sleep(450);
  }
  async eval(expression) {
    const { result, exceptionDetails } = await this.send('Runtime.evaluate', {
      expression,
      returnByValue: true,
      awaitPromise: true,
    });
    if (exceptionDetails) {
      throw new Error(exceptionDetails.exception?.description || exceptionDetails.text);
    }
    return result.value;
  }
  async screenshot(filePath) {
    const { data } = await this.send('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(filePath, Buffer.from(data, 'base64'));
  }
  async close() {
    await this.chrome.send('Target.closeTarget', { targetId: this.targetId }).catch(() => {});
  }
}

const AUDIT_EXPRESSION = `(() => {
  const issues = [];
  const vw = window.innerWidth;
  const vh = window.innerHeight;

  function isVisible(el) {
    if (!el || el.nodeType !== 1) return false;
    const style = getComputedStyle(el);
    if (style.display === 'none' || style.visibility === 'hidden' || parseFloat(style.opacity) === 0) return false;
    if (el.classList.contains('sr-only')) return false;
    const r = el.getBoundingClientRect();
    return r.width > 0.5 && r.height > 0.5;
  }

  function desc(el) {
    const id = el.id ? '#' + el.id : '';
    const cls = typeof el.className === 'string' && el.className.trim()
      ? '.' + el.className.trim().split(/\\s+/).slice(0, 2).join('.')
      : '';
    const txt = (el.textContent || '').trim().replace(/\\s+/g, ' ').slice(0, 36);
    return el.tagName.toLowerCase() + id + cls + (txt ? ' "' + txt + '"' : '');
  }

  // 1. Page-level horizontal overflow
  const docOverflow = document.documentElement.scrollWidth - vw;
  if (docOverflow > 2) {
    issues.push({ type: 'page-x-overflow', detail: 'scrollWidth=' + document.documentElement.scrollWidth + ' > vw=' + vw });
  }

  // 2. Check visible text controls, buttons, pills, headings, labels, badges, tabs, links for overflow/clipping
  const checkSelectors = [
    'button', 'a.btn', 'a.nav-link', 'select', 'h1', 'h2', 'h3', 'h4',
    '.pill', '.hud-stat', '.hud-trials-progress', '.hud-secrets-pill', '.hud-realm-name',
    '.hud-hero-name', '.region-banner', '.interact-prompt', '.pip-tip',
    '.tab-btn', '.nav-links a', '.era-tab', '.kpi-label', '.kpi-value',
    '.forge-label', '.panel-header h2', '.modal-header h2', '.modal-header h3'
  ].join(',');

  const modalOpen = (() => {
    const mb = document.querySelector('#modal-backdrop');
    return mb && isVisible(mb);
  })();

  const scopeRoot = modalOpen ? document.querySelector('#modal-content') || document.body : document.body;

  for (const el of scopeRoot.querySelectorAll(checkSelectors)) {
    if (!isVisible(el)) continue;
    if (el.closest('pre, code, textarea, .code-editor-shell')) continue;
    const style = getComputedStyle(el);
    const r = el.getBoundingClientRect();

    // Check right edge viewport spill (unless inside a horizontal scroll wrapper)
    let scrollableAncestor = false;
    let p = el.parentElement;
    while (p && p !== document.body) {
      const ps = getComputedStyle(p);
      if (ps.overflowX === 'auto' || ps.overflowX === 'scroll') {
        scrollableAncestor = true;
        break;
      }
      p = p.parentElement;
    }

    if (!scrollableAncestor && r.right > vw + 2) {
      issues.push({ type: 'viewport-right-spill', el: desc(el), detail: 'right=' + Math.round(r.right) + ' > vw=' + vw });
    }
    if (!scrollableAncestor && r.left < -2) {
      issues.push({ type: 'viewport-left-spill', el: desc(el), detail: 'left=' + Math.round(r.left) });
    }

    // Check internal horizontal text overflow on non-scrolling controls (ignore text-overflow: ellipsis if intentional)
    const isSelect = el.tagName === 'SELECT';
    if (!isSelect && style.overflowX !== 'auto' && style.overflowX !== 'scroll' && style.textOverflow !== 'ellipsis') {
      if (el.scrollWidth > el.clientWidth + 3 && el.clientWidth > 0) {
        issues.push({
          type: 'text-x-overflow',
          el: desc(el),
          detail: 'scrollWidth=' + el.scrollWidth + ' > clientWidth=' + el.clientWidth,
        });
      }
    }

    // Check vertical text clipping when overflow-y is hidden
    if (style.overflowY === 'hidden' && el.scrollHeight > el.clientHeight + 3 && el.clientHeight > 0) {
      issues.push({
        type: 'text-y-clip',
        el: desc(el),
        detail: 'scrollHeight=' + el.scrollHeight + ' > clientHeight=' + el.clientHeight,
      });
    }
  }

  // 3. Check sibling overlaps inside flex/grid bars and toolbars
  const containerSelectors = [
    '.title-top-row', '.title-account-bar', '.title-actions', '.panel-header',
    '.screen-topbar', '.forge-mode-header', '.editor-actions',
    '.hud-bar', '.hud-left', '.hud-center', '.hud-right', '.bottom-bar',
    '.modal-header', '.modal-actions', '.workshop-tabs', '.workshop-header',
    '.trial-actions', '.mode-bar', '.stage-caption',
    '.topbar', '.topbar-left', '.topbar-right', '.tabs-bar',
    '.nav-inner', '.nav-links', '.nav-actions', '.hero-cta', '.era-tabs'
  ].join(',');

  for (const box of scopeRoot.querySelectorAll(containerSelectors)) {
    if (!isVisible(box)) continue;
    const children = [...box.children].filter(isVisible);
    for (let i = 0; i < children.length; i += 1) {
      for (let j = i + 1; j < children.length; j += 1) {
        const a = children[i].getBoundingClientRect();
        const b = children[j].getBoundingClientRect();
        const ox = Math.min(a.right, b.right) - Math.max(a.left, b.left);
        const oy = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
        if (ox > 2 && oy > 2) {
          issues.push({
            type: 'sibling-overlap',
            container: desc(box),
            detail: desc(children[i]) + ' overlaps ' + desc(children[j]) + ' by ' + Math.round(ox) + 'x' + Math.round(oy) + 'px',
          });
        }
      }
    }
  }

  // 4. Check for leaked raw i18n keys or unresolved {placeholders} in visible text
  const rawKeyRe = /\\b(?:main|modals|hud|title|charcreate|topbar|calibration|tracker|controls|hero|nav|faq|safety|eras)\\.[a-zA-Z0-9_]+\\b/;
  const walker = document.createTreeWalker(scopeRoot, NodeFilter.SHOW_TEXT);
  let node;
  while ((node = walker.nextNode())) {
    const parent = node.parentElement;
    if (!parent || !isVisible(parent)) continue;
    if (parent.closest('pre, code, textarea, script, style')) continue;
    const text = (node.nodeValue || '').trim();
    if (!text) continue;
    if (rawKeyRe.test(text)) {
      issues.push({ type: 'raw-key-leak', el: desc(parent), detail: text.slice(0, 80) });
    }
    const phMatch = text.match(/\\{[a-zA-Z0-9_]+\\}/);
    if (phMatch && !text.includes('f"') && !text.includes("f'")) {
      issues.push({ type: 'unresolved-placeholder', el: desc(parent), detail: phMatch[0] + ' in "' + text.slice(0, 60) + '"' });
    }
  }

  return issues;
})()`;

async function runAudit(page, label, allFindings, shotName = null) {
  await sleep(250);
  const issues = await page.eval(AUDIT_EXPRESSION);
  if (shotName && SHOTS_DIR) {
    await page.screenshot(path.join(SHOTS_DIR, `${shotName}.png`));
  }
  if (issues.length > 0) {
    for (const iss of issues) {
      allFindings.push({ label, ...iss });
    }
  }
  return issues.length;
}

const findings = [];
const gameSrv = await startGameServer();
const siteSrv = await startSiteServer();
const chrome = await Chrome.launch();

try {
  for (const locale of LOCALES) {
    for (const vp of VIEWPORTS) {
      await gameSrv.resetRowan();
      const page = await chrome.newPage();
      await page.setViewport(vp);

      // 1. Game Title Screen
      await page.goto(`${gameSrv.base}/?lang=${locale}`);
      await until('saves rendered', async () =>
        page.eval('document.querySelectorAll("#saves-list .save-card").length > 0')
      );
      await runAudit(page, `${locale}/${vp.name}/game-title`, findings, vp.name === 'standard' ? `${locale}-title` : null);

      // 2. Hero Forge (Visual Mode)
      await page.eval('document.querySelector("#btn-new-adventure").click()');
      await until('charcreate visible', async () =>
        page.eval('document.querySelector("#screen-charcreate").classList.contains("active")')
      );
      await runAudit(page, `${locale}/${vp.name}/charcreate-visual`, findings, vp.name === 'standard' ? `${locale}-charcreate` : null);

      // 3. Hero Forge (Advanced Python Mode)
      await page.eval('document.querySelector("#btn-charcreate-advanced").click()');
      await sleep(200);
      await runAudit(page, `${locale}/${vp.name}/charcreate-advanced`, findings);

      // Back to title and enter seeded save cleanly
      await page.eval('document.querySelector("#btn-charcreate-back").click()');
      await until('title active', async () =>
        page.eval('document.querySelector("#screen-title").classList.contains("active")')
      );
      const enterHeroByName = async (heroName) => {
        await until('save cards visible', async () =>
          page.eval(`(() => {
            const cards = [...document.querySelectorAll("#saves-list .save-card")];
            return cards.some((c) => c.textContent.includes(${JSON.stringify(heroName)}));
          })()`)
        );
        await page.eval(`(() => {
          const card = [...document.querySelectorAll("#saves-list .save-card")].find((c) =>
            c.textContent.includes(${JSON.stringify(heroName)})
          );
          card?.querySelector(".btn-card-continue")?.click();
        })()`);
        await until(`overworld active for ${heroName}`, async () =>
          page.eval(`(() => {
            const game = document.querySelector("#screen-game");
            const mb = document.querySelector("#modal-backdrop");
            const hn = document.querySelector("#hud-hero-name");
            return game?.classList.contains("active")
              && mb?.classList.contains("hidden")
              && (hn?.textContent || "").trim() === ${JSON.stringify(heroName)};
          })()`)
        );
        await sleep(900);
      };

      await enterHeroByName('Rowan');

      // 4. Overworld HUD (8-Bit Era)
      await runAudit(page, `${locale}/${vp.name}/overworld-hud-8bit`, findings, vp.name !== 'desktop' ? `${locale}-${vp.name}-hud` : null);

      const closeModal = async () => {
        await page.eval('document.querySelector("#modal-content [data-close]")?.click()');
        await until('modal closed', async () =>
          page.eval('document.querySelector("#modal-backdrop").classList.contains("hidden")')
        );
        await sleep(120);
      };

      // 4a. NPC Dialogue Modal (Rowan spawns 1 tile from Elder Ada)
      await until('elder ada interact prompt visible', async () =>
        page.eval('!document.querySelector("#interact-prompt").classList.contains("hidden")'),
        { timeout: 6000, every: 100 }
      );
      await page.eval('document.querySelector("#interact-prompt").click()');
      await until('npc modal open', async () =>
        page.eval('!document.querySelector("#modal-backdrop").classList.contains("hidden")')
      );
      await runAudit(page, `${locale}/${vp.name}/modal-npc`, findings);
      await closeModal();

      // 4b. Check HUD in 16-Bit, 32-Bit, and 64-Bit Eras via admin realm jump (standard & mobile)
      if (vp.name !== 'desktop') {
        for (const [eraTag, realmId] of [['16bit', 'realm-16-01-shallows'], ['32bit', 'realm-32-01-highlands'], ['64bit', 'realm-64-01-valley']]) {
          await page.eval(`(() => {
            const sel = document.querySelector('#hud-admin-realm-jump');
            if (sel) { sel.value = ${JSON.stringify(realmId)}; sel.dispatchEvent(new Event('change', { bubbles: true })); }
          })()`);
          await sleep(600);
          await runAudit(page, `${locale}/${vp.name}/overworld-hud-${eraTag}`, findings);
        }
        // Return to 8-bit meadow
        await page.eval(`(() => {
          const sel = document.querySelector('#hud-admin-realm-jump');
          if (sel) { sel.value = 'realm-01-meadow'; sel.dispatchEvent(new Event('change', { bubbles: true })); }
        })()`);
        await sleep(500);
      }

      // 5. Game Menu Modal
      await page.eval('document.querySelector("#btn-hud-menu").click()');
      await until('modal open', async () =>
        page.eval('!document.querySelector("#modal-backdrop").classList.contains("hidden")')
      );
      await runAudit(page, `${locale}/${vp.name}/modal-menu`, findings, vp.name === 'standard' ? `${locale}-menu` : null);
      await closeModal();

      // 6. Rename Hero Modal
      await page.eval('document.querySelector("#btn-hud-rename").click()');
      await until('rename modal open', async () =>
        page.eval('!document.querySelector("#modal-backdrop").classList.contains("hidden")')
      );
      await runAudit(page, `${locale}/${vp.name}/modal-rename`, findings);
      await closeModal();

      // 7. Bram's Workshop Modal (all 3 tabs)
      await page.eval('document.querySelector("#btn-hud-workshop").click()');
      await until('workshop modal open', async () =>
        page.eval('!document.querySelector("#modal-backdrop").classList.contains("hidden")')
      );
      await runAudit(page, `${locale}/${vp.name}/modal-workshop-gear`, findings, vp.name === 'standard' ? `${locale}-workshop` : null);
      for (const tabIdx of [1, 2]) {
        await page.eval(`document.querySelectorAll('#modal-content .workshop-tab-btn')[${tabIdx}]?.click()`);
        await sleep(180);
        await runAudit(page, `${locale}/${vp.name}/modal-workshop-tab${tabIdx}`, findings);
      }
      await closeModal();

      // 8. Cutscene Overlay (via admin cutscene preview)
      if (vp.name === 'standard') {
        await page.eval(`(() => {
          const sel = document.querySelector('#hud-admin-cutscene-preview');
          if (sel && sel.options.length > 1) {
            sel.selectedIndex = 1;
            sel.dispatchEvent(new Event('change', { bubbles: true }));
          }
        })()`);
        await sleep(450);
        await runAudit(page, `${locale}/${vp.name}/cutscene-overlay`, findings, `${locale}-cutscene`);
        await page.eval('document.querySelector("#cutscene-skip-btn")?.click()');
        await until('cutscene closed', async () =>
          page.eval('!document.querySelector("#cutscene-skip-btn")')
        );
        await sleep(250);
      }

      // 8b. Multiple-Choice Trial Modal (Lyra spawns 1 tile from trial-01-01) + Code/Fix-Bug Trial Modal (Kael spawns 1 tile from trial-01-02)
      if (vp.name !== 'desktop') {
        for (const [heroName, tag] of [['Lyra', 'trial-mc'], ['Kael', 'trial-code']]) {
          await page.eval('document.querySelector("#btn-hud-title")?.click()');
          await until('back on title screen', async () =>
            page.eval('document.querySelector("#screen-title").classList.contains("active")')
          );
          await enterHeroByName(heroName);
          await until(`${tag} interact prompt visible`, async () =>
            page.eval('!document.querySelector("#interact-prompt").classList.contains("hidden")'),
            { timeout: 6000, every: 100 }
          );
          await page.eval('document.querySelector("#interact-prompt").click()');
          await until(`${tag} modal opened`, async () =>
            page.eval('!document.querySelector("#modal-backdrop").classList.contains("hidden")'),
            { timeout: 5000, every: 100 }
          );
          await sleep(250);
          await runAudit(page, `${locale}/${vp.name}/modal-${tag}`, findings, `${locale}-${vp.name}-${tag}`);
          const hasHintBtn = await page.eval('!!document.querySelector("#modal-content #btn-hint, #modal-content #btn-mc-hint")');
          if (hasHintBtn) {
            await page.eval('document.querySelector("#modal-content #btn-hint, #modal-content #btn-mc-hint")?.click()');
            await sleep(200);
            await runAudit(page, `${locale}/${vp.name}/modal-${tag}-hint`, findings);
          }
          await closeModal();
        }
      }

      await page.close();

      // 9. Builder / Parent Console
      const bPage = await chrome.newPage();
      await bPage.setViewport(vp);
      await bPage.goto(`${gameSrv.base}/builder?lang=${locale}`);
      await until('builder loaded', async () =>
        bPage.eval('document.querySelectorAll(".tab-btn").length > 0')
      );
      await sleep(400);
      await runAudit(bPage, `${locale}/${vp.name}/builder-live`, findings, vp.name !== 'desktop' ? `${locale}-${vp.name}-builder` : null);
      for (const tabName of ['calibration', 'story', 'health']) {
        await bPage.eval(`document.querySelector('.tab-btn[data-tab="${tabName}"]')?.click()`);
        await sleep(300);
        await runAudit(bPage, `${locale}/${vp.name}/builder-${tabName}`, findings);
      }
      await bPage.close();

      // 10. Marketing Site (plus mobile menu drawer on mobile)
      const sPage = await chrome.newPage();
      await sPage.setViewport(vp);
      await sPage.goto(`${siteSrv.base}/index.html?lang=${locale}`);
      await sleep(500);
      await runAudit(sPage, `${locale}/${vp.name}/site`, findings, vp.name !== 'desktop' ? `${locale}-${vp.name}-site` : null);
      if (vp.mobile) {
        await sPage.eval('document.querySelector("#menu-toggle")?.click()');
        await sleep(250);
        await runAudit(sPage, `${locale}/${vp.name}/site-mobile-menu`, findings);
      }
      await sPage.close();
    }
  }
} finally {
  await chrome.close();
  gameSrv.stop();
  siteSrv.stop();
}

if (findings.length > 0) {
  console.error(`Layout audit FAILED with ${findings.length} issue(s):\n`);
  for (const f of findings) {
    console.error(`  [${f.label}] ${f.type}${f.el ? ` (${f.el})` : ''}${f.container ? ` in ${f.container}` : ''}: ${f.detail}`);
  }
  process.exit(1);
}
console.log(`Layout audit PASSED: 0 overlaps, 0 overflows, 0 key leaks across locales=[${LOCALES.join(',')}] x viewports=[${VIEWPORTS.map((v) => v.name).join(',')}].`);
