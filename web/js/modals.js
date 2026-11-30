// Interactive Modals: NPC Dialogue, Chest Pickup, Python Trial, Bram's Workshop, Dragon Rescue

import { audio } from './audio.js?v=20261127i';
import { music } from './music.js?v=20261127j';
import { pyRunner } from './pyRunner.js?v=20261130c';
import { BossArenaRenderer, drawBossPortrait } from './bossArena.js?v=20261130b';
import {
  attachAutocomplete,
  buildTrialSuggestions,
  buildWorkshopSuggestions,
} from './autocomplete.js?v=20261130b';
import { renderQrSvg } from './qr.js?v=20261127n';
import {
  buildChallengeObjectiveHtml,
  renderSafeMarkdown,
  resolveBonusKitEquip,
  resolveDifficulty,
} from './onboarding.js?v=20261130c';
import { t, populateLocaleSelect, onLocaleChange } from './i18n.js?v=20261130a';

export {
  buildChallengeObjectiveHtml,
  renderSafeMarkdown,
  resolveBonusKitEquip,
  resolveDifficulty,
};

function sanitizeAttemptErrorType(raw) {
  if (typeof raw !== 'string') return null;
  const cleaned = raw
    .trim()
    .replace(/[^A-Za-z0-9_.:-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 64);
  return cleaned || null;
}

const VALID_DIFFICULTY_MODES = new Set(['explorer', 'standard', 'challenge']);

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function getDifficultyModeLabel(mode) {
  if (mode === 'explorer') return t('modals.trial.modeExplorer');
  if (mode === 'challenge') return t('modals.trial.modeChallenge');
  return t('modals.trial.modeStandard');
}

function renderTrialBriefHtml({
  trial,
  isMultipleChoice = false,
  isFixBug = false,
  unlockItem = null,
  objectiveHtml = null,
  objectiveId = '',
  bugHtml = null,
  bugId = '',
}) {
  const rawPrompt = String(trial.storyPrompt || '').trim();
  const rawObjective = String(trial.objective || '').trim();
  const primaryText = rawPrompt || rawObjective;
  const primaryNorm = primaryText.toLowerCase();
  const objectiveNorm = rawObjective.toLowerCase();

  // Avoid repeating the objective verbatim when storyPrompt already contains it (e.g., Era 3–4 trials)
  // or when storyPrompt was empty and objective was promoted to the primary text.
  const showGoalRow =
    Boolean(objectiveHtml) ||
    (Boolean(rawObjective) && Boolean(rawPrompt) && !primaryNorm.includes(objectiveNorm));

  const rawBugSummary = isFixBug
    ? String(trial.bugSummary || t('modals.trial.bugDefaultSummary')).trim()
    : '';
  const bugNorm = rawBugSummary.toLowerCase();
  const showBugNote =
    isFixBug &&
    (Boolean(bugHtml) ||
      (Boolean(rawBugSummary) &&
        !primaryNorm.includes(bugNorm) &&
        (!showGoalRow || !objectiveNorm.includes(bugNorm))));

  const showGoalStrip = showGoalRow || Boolean(unlockItem);
  const goalInner =
    objectiveHtml ??
    `<span class="trial-goal-label">${escapeHtml(isMultipleChoice ? t('modals.trial.questionLabel') : t('modals.trial.goalLabel'))}</span> <span class="trial-goal-text">${renderSafeMarkdown(rawObjective)}</span>`;

  return `
    <section class="trial-brief-card${isFixBug ? ' is-fix-bug' : ''}" aria-label="${escapeHtml(t('modals.trial.briefAria'))}">
      <div class="trial-brief-kicker">${escapeHtml(isFixBug ? t('modals.trial.kickerFixBug') : t('modals.trial.kickerChallenge'))}</div>
      ${primaryText ? `<p class="trial-problem-text">${renderSafeMarkdown(primaryText)}</p>` : ''}
      ${
        showBugNote
          ? `<p class="trial-bug-note"><span class="trial-bug-note-label">${escapeHtml(t('modals.trial.bugReportLabel'))}</span> <span${bugId ? ` id="${bugId}"` : ''}>${bugHtml ?? renderSafeMarkdown(rawBugSummary)}</span></p>`
          : ''
      }
      ${
        showGoalStrip
          ? `
            <div class="trial-goal-strip">
              ${showGoalRow ? `<div${objectiveId ? ` id="${objectiveId}"` : ''} class="trial-goal-row">${goalInner}</div>` : ''}
              ${
                unlockItem
                  ? `<div class="trial-unlock-note">${t('modals.trial.unlocksInWorkshopHtml', { name: escapeHtml(unlockItem.name), call: escapeHtml(unlockItem.functionCall) })}</div>`
                  : ''
              }
            </div>
          `
          : ''
      }
    </section>
  `;
}

const BASE_QUICK_KEYS = [
  { labelKey: 'modals.quickKeys.indent', insert: '    ', cursorOffset: 4 },
  { label: '( )', insert: '()', cursorOffset: 1 },
  { label: '" "', insert: '""', cursorOffset: 1 },
  { label: ':', insert: ':', cursorOffset: 1 },
  { label: '=', insert: ' = ', cursorOffset: 3 },
  { label: '==', insert: ' == ', cursorOffset: 4 },
  { label: '_', insert: '_', cursorOffset: 1 },
  { label: '+', insert: ' + ', cursorOffset: 3 },
  { label: '-', insert: ' - ', cursorOffset: 3 },
  { label: '*', insert: ' * ', cursorOffset: 3 },
];

function getQuickKeysForContext({ useTrainingSpells = false } = {}) {
  if (useTrainingSpells) {
    return [
      ...BASE_QUICK_KEYS,
      { label: 'say()', insert: 'say()', cursorOffset: 4 },
      { label: 'shout()', insert: 'shout()', cursorOffset: 6 },
    ];
  }
  return [
    ...BASE_QUICK_KEYS,
    { label: 'print()', insert: 'print()', cursorOffset: 6 },
  ];
}

export const HERO_FORGE_QUICK_KEYS = [
  { label: '" "', insert: '""', cursorOffset: 1 },
  { label: '( )', insert: '()', cursorOffset: 1 },
  { label: '_', insert: '_', cursorOffset: 1 },
  { label: 'set_name()', insert: 'set_name("")', cursorOffset: 10 },
  { label: 'confirm_hero()', insert: 'confirm_hero()', cursorOffset: 14 },
];

export function renderQuickKeysHtml(id, keys) {
  return `
    <div id="${id}" class="py-quick-keys" aria-label="${escapeHtml(t('modals.quickKeys.ariaLabel'))}">
      ${keys.map(
        (k, idx) => {
          const label = k.labelKey ? t(k.labelKey) : k.label;
          return `<button type="button" class="py-qk-btn" data-qk-idx="${idx}">${escapeHtml(label)}</button>`;
        }
      ).join('')}
    </div>
  `;
}

export function wireQuickKeysBar(barEl, textarea, keys) {
  if (!barEl || !textarea) return;
  barEl.querySelectorAll('.py-qk-btn').forEach((btn) => {
    const insertKey = (e) => {
      e.preventDefault();
      const spec = keys[Number(btn.dataset.qkIdx)];
      if (!spec) return;
      textarea.focus();
      const start = textarea.selectionStart ?? textarea.value.length;
      const end = textarea.selectionEnd ?? start;
      const val = textarea.value;
      textarea.value = val.slice(0, start) + spec.insert + val.slice(end);
      const nextPos = start + spec.cursorOffset;
      textarea.selectionStart = textarea.selectionEnd = nextPos;
      textarea.dispatchEvent(new Event('input', { bubbles: true }));
    };
    btn.addEventListener('pointerdown', insertKey);
    btn.addEventListener('contextmenu', (e) => e.preventDefault());
  });
}

export function attachCodeEditorKeys(textarea, onRun) {
  textarea.addEventListener('keydown', (e) => {
    if (e.key === 'Tab') {
      e.preventDefault();
      const start = textarea.selectionStart;
      const end = textarea.selectionEnd;
      const val = textarea.value;
      textarea.value = val.substring(0, start) + '    ' + val.substring(end);
      textarea.selectionStart = textarea.selectionEnd = start + 4;
      textarea.dispatchEvent(new Event('input', { bubbles: true }));
    } else if (e.key === 'Enter' && !e.metaKey && !e.ctrlKey && !e.shiftKey) {
      const start = textarea.selectionStart;
      const end = textarea.selectionEnd;
      const val = textarea.value;
      const lineStart = val.lastIndexOf('\n', start - 1) + 1;
      const currentLine = val.substring(lineStart, start);
      const leadingSpaces = (currentLine.match(/^ */) || [''])[0];
      const trimmed = currentLine.trim();
      const extraIndent = trimmed.endsWith(':') && !trimmed.startsWith('#') ? '    ' : '';
      const nextIndent = leadingSpaces + extraIndent;
      if (nextIndent.length > 0) {
        e.preventDefault();
        const insert = '\n' + nextIndent;
        textarea.value = val.substring(0, start) + insert + val.substring(end);
        textarea.selectionStart = textarea.selectionEnd = start + insert.length;
        textarea.dispatchEvent(new Event('input', { bubbles: true }));
      }
    } else if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
      e.preventDefault();
      if (onRun) onRun();
    }
  });
}

export function attachCodeGutter(textarea, gutterEl, highlightsEl) {
  if (!textarea || !gutterEl || !highlightsEl) {
    return { setMarks: () => {}, update: () => {}, scrollToLine: () => {} };
  }
  let lineMarks = new Map();

  const syncScroll = () => {
    gutterEl.scrollTop = textarea.scrollTop;
    highlightsEl.scrollTop = textarea.scrollTop;
  };

  const render = () => {
    const lines = String(textarea.value || '').split('\n');
    let maxMarked = 0;
    for (const ln of lineMarks.keys()) {
      if (Number(ln) > maxMarked) maxMarked = Number(ln);
    }
    const count = Math.max(lines.length, maxMarked, 6);
    const gutterHtml = [];
    const hlHtml = [];
    for (let i = 1; i <= count; i += 1) {
      const mark = lineMarks.get(i);
      const cls = mark ? ` ${mark.kind}` : '';
      const numLabel = mark?.icon ? `${mark.icon}${i}` : String(i);
      gutterHtml.push(`<div class="code-gutter-line${cls}">${escapeHtml(numLabel)}</div>`);
      const badge = mark?.badge ? `<span class="code-hl-badge">${escapeHtml(mark.badge)}</span>` : '';
      hlHtml.push(`<div class="code-hl-line${cls}">${badge}</div>`);
    }
    gutterEl.innerHTML = gutterHtml.join('');
    highlightsEl.innerHTML = hlHtml.join('');
    syncScroll();
  };

  const scrollToLine = (lineNum) => {
    const n = Number(lineNum);
    if (!n || n < 1) return;
    const targetTop = Math.max(0, (n - 3) * 22);
    if (textarea.scrollHeight > textarea.clientHeight) {
      textarea.scrollTop = targetTop;
      syncScroll();
    }
  };

  textarea.addEventListener('input', render);
  textarea.addEventListener('scroll', syncScroll);
  render();

  return {
    setMarks(marksMap) {
      lineMarks = marksMap instanceof Map ? marksMap : new Map();
      render();
    },
    update: render,
    scrollToLine,
  };
}

export class ModalManager {
  constructor(backdropEl, contentEl, { sprites, onPauseChange }) {
    this.backdrop = backdropEl;
    this.content = contentEl;
    this.content.setAttribute('tabindex', '-1');
    this.sprites = sprites;
    this.onPauseChange = onPauseChange;
    this.cleanupFns = [];
    this.allowBackdropClose = true;

    this.backdrop.addEventListener('click', (e) => {
      if (e.target === this.backdrop && this.allowBackdropClose) {
        this.close();
      }
    });

    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !this.backdrop.classList.contains('hidden') && this.allowBackdropClose) {
        e.preventDefault();
        this.close();
      }
    });
  }

  isOpen() {
    return !this.backdrop.classList.contains('hidden');
  }

  open(html, sizeClass = '', { allowBackdropClose = true } = {}) {
    this.runCleanups();
    this.allowBackdropClose = allowBackdropClose;
    this.content.className = `modal-card ${sizeClass}`.trim();
    this.content.innerHTML = html;
    this.content.scrollTop = 0;
    this.backdrop.classList.remove('hidden');
    this.content.focus({ preventScroll: true });
    if (this.onPauseChange) this.onPauseChange(true);
  }

  close() {
    this.runCleanups();
    this.allowBackdropClose = true;
    this.backdrop.classList.add('hidden');
    this.content.innerHTML = '';
    music.setDucked(false);
    if (this.onPauseChange) this.onPauseChange(false);
  }

  addCleanup(fn) {
    this.cleanupFns.push(fn);
  }

  runCleanups() {
    while (this.cleanupFns.length) {
      try {
        this.cleanupFns.pop()();
      } catch {
        // ignore
      }
    }
  }

  // ==================== NPC DIALOGUE MODAL ====================
  openNpcDialogue({ npc, spriteKey, message, eraKey, extraAction }) {
    audio.playClick();
    this.open(
      `
      <div class="modal-header">
        <div>
          <h2>${escapeHtml(npc.name)}</h2>
          <div class="modal-badges">
            <span class="pill pill-blue">${escapeHtml(npc.role)}</span>
          </div>
        </div>
        <button class="btn btn-sm btn-ghost" data-close aria-label="${escapeHtml(t('common.close'))}">✕</button>
      </div>
      <div class="dialogue-box">
        <canvas id="modal-npc-canvas" width="64" height="64" class="pixel-canvas npc-portrait-canvas"></canvas>
        <div>
          <p class="dialogue-text">${escapeHtml(message)}</p>
          <p class="dialogue-catchphrase">"${escapeHtml(npc.catchphrase)}"</p>
        </div>
      </div>
      <div class="modal-footer">
        ${extraAction ? `<button id="modal-extra-action" class="btn btn-gold">${escapeHtml(extraAction.label)}</button>` : ''}
        <button class="btn btn-primary" data-close>${escapeHtml(t('modals.npc.gotIt'))}</button>
      </div>
      `,
      'modal-compact'
    );

    const npcCanvas = this.content.querySelector('#modal-npc-canvas');
    if (npcCanvas) {
      const is64 = eraKey === '64bit';
      if (is64) {
        npcCanvas.width = 96;
        npcCanvas.height = 96;
        npcCanvas.classList.remove('pixel-canvas');
      }
      let tick = 0;
      const drawPortrait = () => {
        const ctx = npcCanvas.getContext('2d');
        ctx.clearRect(0, 0, npcCanvas.width, npcCanvas.height);
        ctx.imageSmoothingEnabled = is64;
        this.sprites.drawPortraitBackdrop(ctx, npcCanvas.width, npcCanvas.height, eraKey, 'meadow');
        const bob = this.sprites.normalizeEra(eraKey) !== '8bit' ? Math.round(Math.sin(tick * 0.4) * (is64 ? 2 : 1.5)) : 0;
        const pad = is64 ? 6 : 8;
        this.sprites.drawNpc(ctx, spriteKey, eraKey, pad, pad + bob, npcCanvas.width - pad * 2, npcCanvas.height - pad * 2);
        tick += 1;
      };
      drawPortrait();
      const iv = setInterval(drawPortrait, 180);
      this.addCleanup(() => clearInterval(iv));
    }

    this.content.querySelectorAll('[data-close]').forEach((btn) => {
      btn.addEventListener('click', () => this.close());
    });

    if (extraAction) {
      const extraBtn = this.content.querySelector('#modal-extra-action');
      extraBtn?.addEventListener('click', () => {
        this.close();
        extraAction.onClick();
      });
    }
  }

  // ==================== CHEST PICKUP MODAL ====================
  openChestModal({ label, shardReward, totalShards }) {
    audio.playChest();
    this.open(
      `
      <div class="modal-header">
        <div>
          <h2>${escapeHtml(t('modals.chest.title'))}</h2>
          <div class="modal-badges">
            <span class="pill pill-gold">${escapeHtml(label)}</span>
          </div>
        </div>
        <button type="button" class="btn btn-sm btn-ghost" data-close aria-label="${escapeHtml(t('common.close'))}">✕</button>
      </div>
      <div class="dragon-rescue-banner">
        <p class="dialogue-text">
          ${t('modals.chest.foundHtml', { shards: Number(shardReward) || 0 })}
        </p>
        <p class="muted-text">${t('modals.chest.totalHtml', { total: Number(totalShards) || 0 })}</p>
      </div>
      <div class="modal-footer">
        <button type="button" class="btn btn-primary" data-close>${escapeHtml(t('modals.chest.awesome'))}</button>
      </div>
      `,
      'modal-compact'
    );

    this.content.querySelectorAll('[data-close]').forEach((btn) => {
      btn.addEventListener('click', () => this.close());
    });

    const dismissBtn = this.content.querySelector('.modal-footer [data-close]');
    dismissBtn?.focus();
  }

  // ==================== EASTER EGG DISCOVERY MODAL ====================
  openEasterEggModal({ entity, alreadyFound, shardReward, totalEggs, bonusHints }) {
    audio.playSecretFound();
    const toNextHint = totalEggs % 2 === 1 ? 1 : 2;
    const hintLine =
      !alreadyFound && totalEggs % 2 === 0
        ? t('modals.easterEgg.unlockedBonusHintHtml')
        : toNextHint === 1
          ? t('modals.easterEgg.findMoreOneHtml', { bonusHints })
          : t('modals.easterEgg.findMoreManyHtml', { count: toNextHint, bonusHints });

    this.open(
      `
      <div class="modal-header">
        <div>
          <h2>${escapeHtml(t('modals.easterEgg.title'))}</h2>
          <div class="modal-badges">
            <span class="pill pill-violet">${escapeHtml(t('modals.easterEgg.hiddenSecretBadge'))}</span>
            ${
              alreadyFound
                ? `<span class="pill pill-green">${escapeHtml(t('modals.easterEgg.discoveredBadge'))}</span>`
                : `<span class="pill pill-gold">${escapeHtml(t('modals.trial.shardRewardBadge', { shards: shardReward }))}</span>`
            }
          </div>
        </div>
        <button class="btn btn-sm btn-ghost" data-close aria-label="${escapeHtml(t('common.close'))}">✕</button>
      </div>
      <div class="kit-reward-card">
        <h3 style="margin:0; color:var(--accent-gold);">${escapeHtml(entity.title || entity.label)}</h3>
        <p class="dialogue-text">${escapeHtml(entity.message || t('modals.easterEgg.defaultMessage'))}</p>
        <p class="muted-text" style="margin:0;">${hintLine}</p>
      </div>
      <div class="modal-footer">
        <button class="btn btn-primary" data-close>${escapeHtml(t('modals.chest.awesome'))}</button>
      </div>
      `,
      'modal-compact'
    );

    this.content.querySelectorAll('[data-close]').forEach((btn) => {
      btn.addEventListener('click', () => this.close());
    });
  }

  // ==================== PYTHON TRIAL MODAL ====================
  openTrialModal({
    trial,
    realm,
    era,
    gameConfig,
    catalog,
    save,
    alreadySolved,
    unlockNote,
    bonusHints = 0,
    onEquipKitReward,
    savedDraft,
    onDraftChange,
    onDraftFlush,
    onDraftClear,
    onSolved,
    onAttempt,
  }) {
    audio.playClick();
    music.setDucked(true);
    const diff = resolveDifficulty(gameConfig, realm, trial, save);
    let currentMode = VALID_DIFFICULTY_MODES.has(diff.mode) ? diff.mode : 'standard';
    let hintsUsed = 0;
    let workedExampleShown = false;
    let failedAttempts = 0;
    const CHALLENGE_BONUS_SHARDS = 10;
    let trialOpenedAt = Date.now();
    const baseMaxHints = diff.maxHintsAllowed ?? 3;
    const getEffectiveMaxHints = () =>
      currentMode === 'challenge'
        ? Math.min(1, baseMaxHints)
        : Math.min(4, baseMaxHints + (bonusHints > 0 ? bonusHints : 0));
    const maxHints = getEffectiveMaxHints();

    const getHintGateMessage = (nextTierNum, isMc) => {
      if (nextTierNum === 2 && failedAttempts < 1) {
        return isMc
          ? t('modals.trial.hintGate2McHtml')
          : t('modals.trial.hintGate2CodeHtml');
      }
      if (nextTierNum >= 3 && failedAttempts < 2) {
        const remaining = 2 - failedAttempts;
        if (isMc) {
          return remaining === 1
            ? t('modals.trial.hintGate3McOneHtml', { tier: nextTierNum })
            : t('modals.trial.hintGate3McManyHtml', { remaining, tier: nextTierNum });
        }
        return remaining === 1
          ? t('modals.trial.hintGate3CodeOneHtml', { tier: nextTierNum })
          : t('modals.trial.hintGate3CodeManyHtml', { remaining, tier: nextTierNum });
      }
      return null;
    };

    const isTrialSolvedInSave = () =>
      Boolean(
        (Array.isArray(save?.solvedTrials) && save.solvedTrials.includes(trial.id)) ||
          (Array.isArray(save?.completedTrials) && save.completedTrials.includes(trial.id))
      );

    const computeDurationMs = () =>
      Math.max(0, Math.min(86400000, Math.round(Date.now() - trialOpenedAt)));

    const buildTier4SecretHint = () => {
      if (trial.trialType === 'multiple_choice') {
        const right = (trial.choices || []).find((c) => c.id === trial.correctChoiceId);
        if (!right) return t('modals.trial.secretAnswerMcFallback');
        return right.explanation
          ? t('modals.trial.secretAnswerMc', { label: right.label, explanation: right.explanation })
          : t('modals.trial.secretAnswerMcNoExplain', { label: right.label });
      }
      return t('modals.trial.secretSolutionGuide', { solution: trial.referenceSolution || '' });
    };

    const hintTiers = [
      { key: 'tier1_nudge', label: t('modals.trial.hintTier1') },
      { key: 'tier2_pattern', label: t('modals.trial.hintTier2') },
      { key: 'tier3_walkthrough', label: t('modals.trial.hintTier3') },
      { key: 'tier4_secret', label: t('modals.trial.hintTier4'), customText: buildTier4SecretHint() },
    ];

    const renderHintBoxHtml = (tier) => {
      if (tier.key === 'tier4_secret' && trial.trialType !== 'multiple_choice' && trial.referenceSolution) {
        return `
          <div class="hint-box" style="margin-bottom:8px;">
            <div class="hint-box-title">🐉 ${escapeHtml(tier.label)}</div>
            <div style="margin-bottom:6px;">${escapeHtml(t('modals.trial.secretExampleIntro'))}</div>
            <pre class="mc-code-snippet"><code>${escapeHtml(trial.referenceSolution.trim())}</code></pre>
          </div>
        `;
      }
      const text = tier.customText ?? trial.hints?.[tier.key] ?? '';
      return `
        <div class="hint-box" style="margin-bottom:8px;">
          <div class="hint-box-title">🐉 ${escapeHtml(tier.label)}</div>
          <div>${renderSafeMarkdown(text)}</div>
        </div>
      `;
    };

    const buildWorkedExampleHtml = () => {
      if (trial.trialType === 'multiple_choice') {
        const right = (trial.choices || []).find((c) => c.id === trial.correctChoiceId);
        if (!right) return '';
        return `
          <div class="hint-box" style="margin-bottom:8px; border-color: var(--accent-emerald);">
            <div class="hint-box-title">${escapeHtml(t('modals.trial.workedExampleTitle'))}</div>
            <div style="margin-bottom:6px;">${t('modals.trial.workedExampleMcHtml', { label: escapeHtml(right.label) })}</div>
            ${right.code ? `<pre class="mc-code-snippet" style="margin-bottom:6px;"><code>${escapeHtml(right.code)}</code></pre>` : ''}
            <div>${renderSafeMarkdown(right.explanation || '')}</div>
          </div>
        `;
      }
      const sol = (trial.referenceSolution || '').trim();
      if (!sol) return '';
      return `
        <div class="hint-box" style="margin-bottom:8px; border-color: var(--accent-emerald);">
          <div class="hint-box-title">${escapeHtml(t('modals.trial.workedExampleTitle'))}</div>
          <div style="margin-bottom:6px;">${escapeHtml(t('modals.trial.workedExampleCodeIntro'))}</div>
          <pre class="mc-code-snippet"><code>${escapeHtml(sol)}</code></pre>
        </div>
      `;
    };

    const renderBonusHintsPillHtml = () => {
      if (bonusHints <= 0) return '';
      const label =
        bonusHints === 1
          ? t('modals.trial.bonusHintsOne')
          : t('modals.trial.bonusHintsMany', { count: bonusHints });
      return `<span class="pill pill-violet">${escapeHtml(label)}</span>`;
    };

    const unlockItem = trial.unlockId
      ? (catalog.unlockables || []).find((u) => u.id === trial.unlockId)
      : null;

    const conceptLabels = (trial.concepts || []).map((cid) => {
      const found = (gameConfig.conceptProgression || []).find((c) => c.id === cid);
      return found ? found.label : cid;
    });

    const hasIntroChoice = Boolean(
      trial.trialType !== 'multiple_choice' &&
        trial.introChoice &&
        Array.isArray(trial.introChoice.choices) &&
        trial.introChoice.choices.length > 0
    );

    let activeDraft = savedDraft;
    let practiceDraft = null;
    const hasExistingDraft = (() => {
      if (!trial.starterCode || typeof activeDraft !== 'string' || !activeDraft.trim()) return false;
      const starterText = trial.starterCode[currentMode] || trial.starterCode.standard || '';
      return activeDraft !== starterText;
    })();

    const renderCompletedSummary = () => {
      this.open(
        `
        <div class="modal-header">
          <div>
            <h2>✓ ${escapeHtml(trial.title)}</h2>
            <div class="modal-badges">
              <span class="pill pill-green">${escapeHtml(t('modals.trial.completedBadge'))}</span>
              <span class="pill pill-blue">${escapeHtml(realm.name)}</span>
              ${renderBonusHintsPillHtml()}
              ${conceptLabels.map((l) => `<span class="pill pill-concept">${escapeHtml(l)}</span>`).join('')}
            </div>
          </div>
          <button class="btn btn-sm btn-ghost" data-close aria-label="${escapeHtml(t('common.close'))}">✕</button>
        </div>

        <div class="trial-complete-card">
          <div class="trial-complete-icon">✓</div>
          <h3 class="trial-complete-title">${escapeHtml(t('modals.trial.alreadyMasteredTitle'))}</h3>
          <p class="dialogue-text">
            ${t('modals.trial.alreadyMasteredBodyHtml', { shards: trial.shardReward })}
          </p>
          <p class="muted-text" style="margin:0;">
            <strong>${escapeHtml(t('modals.trial.summaryGoalLabel'))}</strong> ${renderSafeMarkdown(trial.objective)}
          </p>
        </div>

        <div class="modal-footer">
          <button id="btn-trial-practice" class="btn btn-ghost">${escapeHtml(t('modals.trial.practiceAgainBtn'))}</button>
          <button class="btn btn-primary" data-close>${escapeHtml(t('common.close'))}</button>
        </div>
        `,
        'modal-compact'
      );

      this.content.querySelectorAll('[data-close]').forEach((btn) => {
        btn.addEventListener('click', () => this.close());
      });
      this.content.querySelector('#btn-trial-practice')?.addEventListener('click', () => {
        audio.playClick();
        trialOpenedAt = Date.now();
        if (trial.trialType === 'multiple_choice') {
          renderMultipleChoiceView(true);
        } else if (trial.trialType === 'boss_battle' && trial.bossBattle) {
          renderBossBattleRecapView(true, false);
        } else if (hasIntroChoice) {
          renderIntroChoiceView(true);
        } else {
          renderEditorView(true);
        }
      });
    };

    const renderCelebrationView = ({ stdout, explanation, isPractice, solvedInChallenge = false }) => {
      const kit = trial.isBonus && trial.bonusKitReward && !isPractice ? trial.bonusKitReward : null;
      const kitEquip = kit ? resolveBonusKitEquip(kit) : null;
      const canEquipKit = Boolean(kitEquip && kitEquip.slot && kitEquip.value);
      const totalAwardedShards = (Number(trial.shardReward) || 0) + (solvedInChallenge ? CHALLENGE_BONUS_SHARDS : 0);

      const completeBadge = isPractice
        ? t('modals.trial.badgePracticeComplete')
        : trial.isBonus
          ? t('modals.trial.badgeBonusComplete')
          : trial.skillRuneFor
            ? t('modals.trial.badgeSkillRuneComplete')
            : t('modals.trial.badgeTrialComplete');

      const celebrateTitle = isPractice
        ? t('modals.trial.celebratePracticeTitle')
        : solvedInChallenge
          ? t('modals.trial.celebrateChallengeTitle')
          : trial.isBonus
            ? t('modals.trial.celebrateBonusTitle')
            : trial.skillRuneFor
              ? t('modals.trial.celebrateSkillRuneTitle')
              : t('modals.trial.celebrateTrialTitle');

      const celebrateBodyHtml = isPractice
        ? escapeHtml(t('modals.trial.celebratePracticeBody'))
        : solvedInChallenge
          ? t('modals.trial.celebrateChallengeBodyHtml', {
              totalShards: totalAwardedShards,
              bonusShards: CHALLENGE_BONUS_SHARDS,
            })
          : t('modals.trial.celebrateNormalBodyHtml', { shards: trial.shardReward });

      this.open(
        `
        <div class="modal-header">
          <div>
            <h2>✓ ${escapeHtml(trial.title)}</h2>
            <div class="modal-badges">
              <span class="pill pill-green">${escapeHtml(completeBadge)}</span>
              ${solvedInChallenge ? `<span class="pill pill-violet">${escapeHtml(t('modals.trial.badgeChallengeMastered', { bonus: CHALLENGE_BONUS_SHARDS }))}</span>` : ''}
              <span class="pill pill-blue">${escapeHtml(realm.name)}</span>
            </div>
          </div>
          <button class="btn btn-sm btn-ghost" data-close aria-label="${escapeHtml(t('common.close'))}">✕</button>
        </div>

        <div class="trial-complete-card">
          <div class="trial-complete-icon">${solvedInChallenge ? '🏆' : '✓'}</div>
          <h3 class="trial-complete-title">${escapeHtml(celebrateTitle)}</h3>
          <p class="dialogue-text">
            ${celebrateBodyHtml}
          </p>
          ${
            kit
              ? `
                <div class="kit-reward-card">
                  <div class="pill pill-violet">${escapeHtml(t('modals.trial.kitRewardBadge'))}</div>
                  <strong style="font-size:16px; color:var(--accent-gold);">${escapeHtml(kit.name)}</strong>
                  <div class="muted-text" style="margin:0;">${renderSafeMarkdown(kit.description || '')}</div>
                  <div class="pill pill-gold">${escapeHtml(t('modals.trial.kitBonusHintBadge'))}</div>
                  ${canEquipKit ? `<button id="btn-equip-kit-now" type="button" class="btn btn-gold btn-sm">${escapeHtml(t('modals.trial.equipNowBtn'))}</button>` : ''}
                </div>
              `
              : ''
          }
          ${explanation ? `<div class="objective-box" style="width:100%; text-align:left;"><strong>${escapeHtml(t('modals.trial.pipExplains'))}</strong> ${renderSafeMarkdown(explanation)}</div>` : ''}
          ${!isPractice && unlockNote ? `<div class="upgrade-callout" style="width:100%;">✨ ${renderSafeMarkdown(unlockNote)}</div>` : ''}
          ${!isPractice && unlockItem ? `<p class="muted-text" style="margin:0;">${t('modals.trial.newBlueprintReadyHtml', { name: escapeHtml(unlockItem.name), call: escapeHtml(unlockItem.functionCall) })}</p>` : ''}
          ${stdout ? `<div class="console-stdout" style="width:100%; text-align:left;">${escapeHtml(t('modals.trial.outputHeading'))}\n${escapeHtml(stdout)}</div>` : ''}
        </div>

        <div class="modal-footer">
          <button class="btn btn-primary btn-lg" data-close>${escapeHtml(t('modals.trial.continueExploringBtn'))}</button>
        </div>
        `,
        'modal-compact'
      );

      if (canEquipKit) {
        const equipBtn = this.content.querySelector('#btn-equip-kit-now');
        equipBtn?.addEventListener('click', () => {
          audio.playForge();
          if (onEquipKitReward) onEquipKitReward(kit);
          equipBtn.textContent = t('modals.trial.equippedBtn');
          equipBtn.disabled = true;
        });
      }

      this.content.querySelectorAll('[data-close]').forEach((btn) => {
        btn.addEventListener('click', () => this.close());
      });
    };

    const renderMultipleChoiceView = (isPractice) => {
      const choices = Array.isArray(trial.choices) ? trial.choices : [];
      const letters = ['A', 'B', 'C', 'D', 'E', 'F'];

      this.open(
        `
        <div class="modal-header">
          <div>
            <h2>${isPractice ? '✓ ' : '🧠 '}${escapeHtml(trial.title)}</h2>
            <div class="modal-badges">
              <span class="pill pill-violet">${escapeHtml(t('modals.trial.predictChooseBadge'))}</span>
              <span class="pill pill-blue">${escapeHtml(realm.name)}</span>
              ${
                isPractice
                  ? `<span class="pill pill-green">${escapeHtml(t('modals.trial.practiceModeNoShardsBadge'))}</span>`
                  : `<span class="pill pill-gold">${escapeHtml(t('modals.trial.shardRewardBadge', { shards: trial.shardReward }))}</span>`
              }
              ${renderBonusHintsPillHtml()}
              ${conceptLabels.map((l) => `<span class="pill pill-concept">${escapeHtml(l)}</span>`).join('')}
            </div>
          </div>
          <button class="btn btn-sm btn-ghost" data-close aria-label="${escapeHtml(t('common.close'))}">✕</button>
        </div>

        ${renderTrialBriefHtml({ trial, isMultipleChoice: true, isFixBug: false, unlockItem })}

        ${trial.codeSnippet ? `<pre class="mc-code-snippet"><code>${escapeHtml(trial.codeSnippet)}</code></pre>` : ''}

        <div id="mc-choices-grid" class="mc-choices-grid">
          ${choices
            .map(
              (c, idx) => `
              <button type="button" class="mc-choice-card" data-choice-id="${escapeHtml(c.id)}">
                <span class="mc-letter">${letters[idx] || idx + 1}</span>
                <div class="mc-choice-body">
                  <div class="mc-choice-label">${escapeHtml(c.label)}</div>
                  ${c.code ? `<pre class="mc-choice-code">${escapeHtml(c.code)}</pre>` : ''}
                </div>
              </button>
            `
            )
            .join('')}
        </div>

        <div class="editor-actions">
          <button id="btn-trial-hint" class="btn btn-gold" ${maxHints === 0 ? 'disabled' : ''}>
            ${escapeHtml(t('modals.trial.askPipHintBtn', { next: 1, max: maxHints }))}
          </button>
        </div>

        <div id="trial-hints-area" class="hidden"></div>

        <div id="trial-output" class="pip-console">
          <div class="pip-console-header">${escapeHtml(t('modals.trial.pipSays'))}</div>
          <div class="pip-console-body">${escapeHtml(t('modals.trial.mcInitialPrompt'))}</div>
        </div>
        `,
        'modal-wide'
      );

      this.content.scrollTop = 0;

      const hintBtn = this.content.querySelector('#btn-trial-hint');
      const hintsArea = this.content.querySelector('#trial-hints-area');
      const outputEl = this.content.querySelector('#trial-output');

      hintBtn?.addEventListener('click', () => {
        const effMax = getEffectiveMaxHints();
        if (hintsUsed >= effMax) {
          if (effMax > 0 && hintsUsed < 4 && !workedExampleShown) {
            audio.playClick();
            workedExampleShown = true;
            const shown = hintTiers.slice(0, hintsUsed).map(renderHintBoxHtml);
            const exampleHtml = buildWorkedExampleHtml();
            if (exampleHtml) shown.push(exampleHtml);
            hintsArea.classList.remove('hidden');
            hintsArea.innerHTML = shown.join('');
            hintBtn.textContent = t('modals.trial.exampleShownBtn');
            hintBtn.disabled = true;
            hintsArea.lastElementChild?.scrollIntoView?.({ behavior: 'smooth', block: 'nearest' });
          }
          return;
        }
        const gateMsg = getHintGateMessage(hintsUsed + 1, true);
        if (gateMsg) {
          audio.playClick();
          outputEl.className = 'pip-console';
          outputEl.innerHTML = `
            <div class="pip-console-header">${escapeHtml(t('modals.trial.pipEncourages'))}</div>
            <div class="pip-console-body">${gateMsg}</div>
          `;
          return;
        }
        audio.playClick();
        hintsUsed += 1;
        hintsArea.classList.remove('hidden');

        const shown = hintTiers.slice(0, hintsUsed).map(renderHintBoxHtml);
        hintsArea.innerHTML = shown.join('');

        if (hintsUsed >= effMax) {
          if (hintsUsed < 4 && buildWorkedExampleHtml()) {
            hintBtn.textContent = t('modals.trial.showExampleBtn');
            hintBtn.disabled = false;
          } else {
            hintBtn.textContent =
              effMax === 1
                ? t('modals.trial.allHintsShownOne')
                : t('modals.trial.allHintsShownMany', { max: effMax });
            hintBtn.disabled = true;
          }
        } else {
          hintBtn.textContent = t('modals.trial.askPipHintBtn', { next: hintsUsed + 1, max: effMax });
        }
      });

      let solvedInView = false;
      this.content.querySelectorAll('.mc-choice-card').forEach((card) => {
        card.addEventListener('click', async () => {
          if (solvedInView || card.classList.contains('wrong')) return;
          const choiceId = card.dataset.choiceId;
          const choice = choices.find((c) => c.id === choiceId);
          if (!choice) return;
          const isCorrect = choice.id === trial.correctChoiceId;
          const attemptIsPractice = Boolean(isPractice || alreadySolved || isTrialSolvedInSave());
          const difficultyMode = VALID_DIFFICULTY_MODES.has(currentMode) ? currentMode : 'standard';
          const errorType = isCorrect ? null : sanitizeAttemptErrorType(`choice:${choice.id}`);
          const durationMs = computeDurationMs();

          if (isCorrect) {
            solvedInView = true;
          }

          if (onAttempt) {
            onAttempt({
              trialId: trial.id,
              passed: isCorrect,
              hintsUsed,
              code: `choice:${choice.id} (${choice.label})`,
              difficultyMode,
              isPractice: attemptIsPractice,
              errorType,
              durationMs,
            });
          }

          if (isCorrect) {
            card.classList.add('correct');
            audio.playSuccess();
            if (onSolved) {
              await onSolved(trial);
            }
            renderCelebrationView({
              stdout: null,
              explanation: choice.explanation || '',
              isPractice,
            });
          } else {
            failedAttempts += 1;
            card.classList.add('wrong');
            audio.playError();
            outputEl.className = 'pip-console error';
            outputEl.innerHTML = `
              <div class="pip-console-header">${escapeHtml(t('modals.trial.mcWrongHeader'))}</div>
              <div class="pip-console-body">${renderSafeMarkdown(choice.explanation || t('modals.trial.mcWrongFallback'))}</div>
            `;
            outputEl.scrollIntoView?.({ behavior: 'smooth', block: 'nearest' });
          }
        });
      });

      this.content.querySelectorAll('[data-close]').forEach((btn) => {
        btn.addEventListener('click', () => this.close());
      });
    };

    const renderIntroChoiceView = (isPractice) => {
      const intro = trial.introChoice;
      const choices = Array.isArray(intro.choices) ? intro.choices : [];
      const letters = ['A', 'B', 'C', 'D'];
      const stepTitle = intro.title
        ? t('modals.trial.introStepTitle', { trialTitle: trial.title, introTitle: intro.title })
        : trial.title;

      this.open(
        `
        <div class="modal-header">
          <div>
            <h2>${isPractice ? '✓ ' : '🧠 '}${escapeHtml(stepTitle)}</h2>
            <div class="modal-badges">
              <span class="pill pill-violet">${escapeHtml(t('modals.trial.introStep1Badge'))}</span>
              <span class="pill pill-blue">${escapeHtml(realm.name)}</span>
              ${
                isPractice
                  ? `<span class="pill pill-green">${escapeHtml(t('modals.trial.practiceModeShortBadge'))}</span>`
                  : `<span class="pill pill-gold">${escapeHtml(t('modals.trial.shardRewardAfterStep2Badge', { shards: trial.shardReward }))}</span>`
              }
              ${conceptLabels.map((l) => `<span class="pill pill-muted">${escapeHtml(l)}</span>`).join('')}
            </div>
          </div>
          <button class="btn btn-sm btn-ghost" data-close aria-label="${escapeHtml(t('common.close'))}">✕</button>
        </div>

        <p class="dialogue-text">${renderSafeMarkdown(intro.prompt)}</p>

        <div class="objective-box">
          <strong>${escapeHtml(t('modals.trial.introQuickCheckLabel'))}</strong> ${renderSafeMarkdown(intro.question)}
        </div>

        ${intro.codeSnippet ? `<pre class="mc-code-snippet"><code>${escapeHtml(intro.codeSnippet)}</code></pre>` : ''}

        <div id="intro-choices-grid" class="mc-choices-grid">
          ${choices
            .map(
              (c, idx) => `
              <button type="button" class="mc-choice-card" data-choice-id="${escapeHtml(c.id)}">
                <span class="mc-letter">${letters[idx] || idx + 1}</span>
                <div class="mc-choice-body">
                  <div class="mc-choice-label">${escapeHtml(c.label)}</div>
                  ${c.code ? `<pre class="mc-choice-code">${escapeHtml(c.code)}</pre>` : ''}
                </div>
              </button>
            `
            )
            .join('')}
        </div>

        <div id="intro-output" class="pip-console">
          <div class="pip-console-header">${escapeHtml(t('modals.trial.pipSays'))}</div>
          <div class="pip-console-body">${escapeHtml(t('modals.trial.introInitialPrompt'))}</div>
        </div>

        <div id="intro-continue-row" class="intro-continue-row hidden">
          <button id="btn-intro-continue" type="button" class="btn btn-primary btn-lg">${escapeHtml(t('modals.trial.introContinueBtn'))}</button>
        </div>
        `,
        'modal-wide'
      );

      const outputEl = this.content.querySelector('#intro-output');
      const continueRow = this.content.querySelector('#intro-continue-row');
      const continueBtn = this.content.querySelector('#btn-intro-continue');
      const cards = Array.from(this.content.querySelectorAll('.mc-choice-card'));

      cards.forEach((card) => {
        card.addEventListener('click', () => {
          const choiceId = card.dataset.choiceId;
          const choice = choices.find((c) => c.id === choiceId);
          if (!choice) return;
          const isCorrect = choice.id === intro.correctChoiceId;

          if (isCorrect) {
            card.classList.add('correct');
            cards.forEach((btn) => {
              btn.disabled = true;
            });
            audio.playSuccess();
            outputEl.className = 'pip-console success';
            outputEl.innerHTML = `
              <div class="pip-console-header">${escapeHtml(t('modals.trial.introCorrectHeader'))}</div>
              <div class="pip-console-body">${renderSafeMarkdown(choice.explanation || t('modals.trial.introCorrectFallback'))}</div>
            `;
            continueRow.classList.remove('hidden');
            continueBtn?.focus();
          } else {
            card.classList.add('wrong');
            audio.playError();
            outputEl.className = 'pip-console error';
            outputEl.innerHTML = `
              <div class="pip-console-header">${escapeHtml(t('modals.trial.mcWrongHeader'))}</div>
              <div class="pip-console-body">${renderSafeMarkdown(choice.explanation || t('modals.trial.introWrongFallback'))}</div>
            `;
            outputEl.scrollIntoView?.({ behavior: 'smooth', block: 'nearest' });
          }
        });
      });

      continueBtn?.addEventListener('click', () => {
        audio.playClick();
        renderEditorView(isPractice);
      });

      this.content.querySelectorAll('[data-close]').forEach((btn) => {
        btn.addEventListener('click', () => this.close());
      });
    };

    const renderEditorView = (isPractice) => {
      const starterText = trial.starterCode[currentMode] || trial.starterCode.standard || '';
      const candidateDraft = isPractice ? practiceDraft : activeDraft;
      const hasRestoredDraft =
        typeof candidateDraft === 'string' &&
        candidateDraft.trim().length > 0 &&
        candidateDraft !== starterText;
      const initialCode = hasRestoredDraft ? candidateDraft : starterText;
      let skipFlushOnClose = false;

      const useTrainingSpells = era?.id === 'era-01-8bit';
      const trialQuickKeys = getQuickKeysForContext({ useTrainingSpells });
      const isFixBug = trial.trialType === 'fix_bug';
      const hasHashComment = (code) => /^\s*#/m.test(code || '');
      const showCommentTip = (Number(realm?.number) || 1) <= 3 && hasHashComment(initialCode);
      const showIndentTip = (trial.concepts || []).some((c) =>
        /^(conditionals|for_loops|while_loops|nested_loops|functions|classes|class_|error_handling)/.test(c)
      );
      const ensureTrailingEditableLine = (code) => {
        if (!code) return '';
        const lines = code.split('\n');
        const last = lines[lines.length - 1];
        if (/^\s*#/.test(last)) return `${code}\n`;
        return code;
      };
      const editableInitialCode = ensureTrailingEditableLine(initialCode);

      const renderBugBannerBody = () => {
        if (currentMode === 'explorer' || failedAttempts >= 1) {
          return renderSafeMarkdown(
            trial.bugSummary || t('modals.trial.bugDefaultCodeSummary')
          );
        }
        return t('modals.trial.bugHiddenClueHtml');
      };

      const renderObjectiveInnerHtml = () => {
        if (currentMode === 'challenge') {
          return `<span class="trial-goal-label">${escapeHtml(t('modals.trial.challengeGoalLabel'))}</span> <span class="trial-goal-text">${buildChallengeObjectiveHtml(trial)}</span>`;
        }
        return `<span class="trial-goal-label">${escapeHtml(t('modals.trial.goalLabel'))}</span> <span class="trial-goal-text">${renderSafeMarkdown(trial.objective)}</span>`;
      };

      const initialMaxHints = getEffectiveMaxHints();

      this.open(
        `
        <div class="modal-header">
          <div>
            <h2>${isPractice ? '✓ ' : isFixBug ? '🐛 ' : '★ '}${escapeHtml(trial.title)}</h2>
            <div class="modal-badges">
              ${hasIntroChoice ? `<span class="pill pill-green">${escapeHtml(t('modals.trial.introStep2Badge'))}</span>` : ''}
              <span class="pill pill-blue">${escapeHtml(realm.name)}</span>
              <span class="pill pill-muted" id="trial-diff-badge">${escapeHtml(t('modals.trial.modeBadge', { mode: getDifficultyModeLabel(currentMode) }))}</span>
              ${
                isPractice
                  ? `<span class="pill pill-green">${escapeHtml(t('modals.trial.practiceModeNoShardsBadge'))}</span>`
                  : `<span class="pill pill-gold">${escapeHtml(t('modals.trial.shardRewardBadge', { shards: trial.shardReward }))}</span>`
              }
              <span id="trial-draft-badge" class="pill pill-gold ${hasRestoredDraft ? '' : 'hidden'}">${escapeHtml(t('modals.trial.restoredDraftBadge'))}</span>
              ${renderBonusHintsPillHtml()}
              ${conceptLabels.map((l) => `<span class="pill pill-concept">${escapeHtml(l)}</span>`).join('')}
            </div>
          </div>
          <button class="btn btn-sm btn-ghost" data-close aria-label="${escapeHtml(t('common.close'))}">✕</button>
        </div>

        ${renderTrialBriefHtml({
          trial,
          isMultipleChoice: false,
          isFixBug,
          unlockItem,
          objectiveHtml: renderObjectiveInnerHtml(),
          objectiveId: 'trial-objective-text',
          bugHtml: isFixBug ? renderBugBannerBody() : null,
          bugId: isFixBug ? 'trial-bug-summary' : '',
        })}

        <div id="trial-challenge-banner" class="challenge-banner ${currentMode === 'challenge' ? '' : 'hidden'}">
          <span>${t('modals.trial.challengeBannerHtml')}</span>
          <span class="pill pill-gold">${escapeHtml(t('modals.trial.challengeBonusPill', { bonus: CHALLENGE_BONUS_SHARDS }))}</span>
        </div>

        <div id="trial-comment-tip" class="comment-tip-banner ${showCommentTip ? '' : 'hidden'}">
          ${t('modals.trial.commentTipHtml')}
        </div>

        ${
          showIndentTip
            ? `
              <div class="comment-tip-banner">
                ${t('modals.trial.indentTipHtml')}
              </div>
            `
            : ''
        }

        <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px;">
          <span class="muted-text">${escapeHtml(t('modals.trial.quickKeysHeading'))}</span>
          <div style="display:flex; gap:6px; align-items:center;">
            <span class="muted-text" style="font-size:12px;">${escapeHtml(t('modals.trial.starterLabel'))}</span>
            <button class="btn btn-sm btn-ghost" data-mode="explorer">${escapeHtml(t('modals.trial.modeExplorer'))}</button>
            <button class="btn btn-sm btn-ghost" data-mode="standard">${escapeHtml(t('modals.trial.modeStandard'))}</button>
            <button class="btn btn-sm btn-ghost" data-mode="challenge">${escapeHtml(t('modals.trial.modeChallenge'))}</button>
          </div>
        </div>

        ${renderQuickKeysHtml('trial-quick-keys', trialQuickKeys)}

        <div class="code-editor-shell">
          <div class="code-editor-bar">
            <span class="code-editor-cta">${escapeHtml(isFixBug ? t('modals.trial.editorCtaFixBug') : t('modals.trial.editorCtaCode'))}</span>
            <span class="code-editor-sub">${escapeHtml(t('modals.trial.editorSub'))}</span>
          </div>
          <div class="code-editor-body">
            <div id="trial-code-gutter" class="code-gutter" aria-hidden="true"></div>
            <div class="code-textarea-wrap">
              <div id="trial-code-highlights" class="code-line-highlights" aria-hidden="true"></div>
              <textarea id="trial-code" class="code-editor" spellcheck="false" autocomplete="off" autocapitalize="off" autocorrect="off" inputmode="text" placeholder="${escapeHtml(t('modals.trial.editorPlaceholder'))}">${escapeHtml(editableInitialCode)}</textarea>
            </div>
          </div>
        </div>

        <div class="editor-actions">
          <button id="btn-trial-run" class="btn btn-primary">${escapeHtml(t('modals.trial.runSpellBtn'))}</button>
          <button id="btn-trial-hint" class="btn btn-gold" ${initialMaxHints === 0 ? 'disabled' : ''}>
            ${escapeHtml(t('modals.trial.askPipHintBtn', { next: 1, max: initialMaxHints }))}
          </button>
          <button id="btn-trial-reset" class="btn btn-ghost">${escapeHtml(t('modals.trial.resetCodeBtn'))}</button>
          ${hasIntroChoice ? `<button id="btn-review-intro" class="btn btn-ghost">${escapeHtml(t('modals.trial.reviewConceptBtn'))}</button>` : ''}
        </div>

        <div id="trial-hints-area" class="hidden"></div>

        <div id="trial-output" class="pip-console">
          <div class="pip-console-header">${escapeHtml(t('modals.trial.pipWatchingHeader'))}</div>
          <div class="pip-console-body">${t('modals.trial.pipWatchingBodyHtml')}</div>
        </div>
        `,
        'modal-wide'
      );

      const codeEl = this.content.querySelector('#trial-code');
      const editorShell = this.content.querySelector('.code-editor-shell');
      const quickKeysBar = this.content.querySelector('#trial-quick-keys');
      const runBtn = this.content.querySelector('#btn-trial-run');
      const hintBtn = this.content.querySelector('#btn-trial-hint');
      const resetBtn = this.content.querySelector('#btn-trial-reset');
      const hintsArea = this.content.querySelector('#trial-hints-area');
      const outputEl = this.content.querySelector('#trial-output');
      const diffBadge = this.content.querySelector('#trial-diff-badge');
      const draftBadge = this.content.querySelector('#trial-draft-badge');
      const commentTipEl = this.content.querySelector('#trial-comment-tip');
      const challengeBannerEl = this.content.querySelector('#trial-challenge-banner');
      const objectiveTextEl = this.content.querySelector('#trial-objective-text');
      const bugSummaryEl = this.content.querySelector('#trial-bug-summary');
      const trialGutter = attachCodeGutter(
        codeEl,
        this.content.querySelector('#trial-code-gutter'),
        this.content.querySelector('#trial-code-highlights')
      );
      codeEl.addEventListener('input', () => trialGutter.setMarks(new Map()));

      const syncCommentTip = (code) => {
        if (!commentTipEl) return;
        const shouldShow = (Number(realm?.number) || 1) <= 3 && hasHashComment(code);
        commentTipEl.classList.toggle('hidden', !shouldShow);
      };

      const renderRevealedHints = () => {
        const effMax = getEffectiveMaxHints();
        const visibleCount = Math.min(hintsUsed, effMax);
        const canOfferWorkedExample =
          effMax > 0 && currentMode !== 'challenge' && visibleCount < 4 && Boolean(buildWorkedExampleHtml());
        const showWorkedExample = workedExampleShown && canOfferWorkedExample && visibleCount >= effMax;

        if (visibleCount <= 0 && !showWorkedExample) {
          hintsArea.classList.add('hidden');
          hintsArea.innerHTML = '';
        } else {
          hintsArea.classList.remove('hidden');
          const shown = hintTiers.slice(0, visibleCount).map(renderHintBoxHtml);
          if (showWorkedExample) {
            shown.push(buildWorkedExampleHtml());
          }
          hintsArea.innerHTML = shown.join('');
        }
        if (effMax === 0) {
          hintBtn.textContent = t('modals.trial.hintsDisabledBtn');
          hintBtn.disabled = true;
        } else if (visibleCount >= effMax) {
          if (canOfferWorkedExample && !workedExampleShown) {
            hintBtn.textContent = t('modals.trial.showExampleBtn');
            hintBtn.disabled = false;
          } else if (showWorkedExample) {
            hintBtn.textContent = t('modals.trial.exampleShownBtn');
            hintBtn.disabled = true;
          } else {
            hintBtn.textContent =
              currentMode === 'challenge'
                ? t('modals.trial.challengeHintShownBtn')
                : effMax === 1
                  ? t('modals.trial.allHintsShownOne')
                  : t('modals.trial.allHintsShownMany', { max: effMax });
            hintBtn.disabled = true;
          }
        } else {
          hintBtn.textContent = t('modals.trial.askPipHintBtn', { next: visibleCount + 1, max: effMax });
          hintBtn.disabled = false;
        }
      };

      const syncDifficultyUi = () => {
        this.content.querySelectorAll('[data-mode]').forEach((b) => {
          b.classList.toggle('btn-sky', b.dataset.mode === currentMode);
          b.classList.toggle('btn-ghost', b.dataset.mode !== currentMode);
        });
        const modeLabel = getDifficultyModeLabel(currentMode);
        diffBadge.textContent =
          currentMode === 'challenge'
            ? t('modals.trial.modeChallengeBadge', { mode: modeLabel })
            : t('modals.trial.modeBadge', { mode: modeLabel });
        challengeBannerEl?.classList.toggle('hidden', currentMode !== 'challenge');
        if (objectiveTextEl) {
          objectiveTextEl.innerHTML = renderObjectiveInnerHtml();
        }
        if (bugSummaryEl) {
          bugSummaryEl.innerHTML = renderBugBannerBody();
        }
        renderRevealedHints();
      };

      // Desktop "Quiet Ready" auto-focus: keep the caret live without scrolling past the brief
      // or lighting up the emerald focus halo until the player clicks in or starts typing.
      this.content.scrollTop = 0;
      if (codeEl && !window.matchMedia?.('(pointer: coarse)')?.matches) {
        editorShell?.classList.add('is-quiet-focus');
        const wakeEditorGlow = () => editorShell?.classList.remove('is-quiet-focus');
        codeEl.addEventListener('pointerdown', wakeEditorGlow, { once: true });
        codeEl.addEventListener('input', wakeEditorGlow, { once: true });
        codeEl.addEventListener('keydown', (e) => {
          if (e.key !== 'Escape') wakeEditorGlow();
        });
        quickKeysBar?.addEventListener('pointerdown', wakeEditorGlow, { once: true });
        requestAnimationFrame(() => {
          codeEl.focus({ preventScroll: true });
          const endPos = codeEl.value.length;
          codeEl.selectionStart = codeEl.selectionEnd = endPos;
          this.content.scrollTop = 0;
        });
      }

      wireQuickKeysBar(quickKeysBar, codeEl, trialQuickKeys);

      const trialSuggestions = buildTrialSuggestions({ realm, era, trial });
      const destroyTrialAc = attachAutocomplete(codeEl, () => trialSuggestions);
      this.addCleanup(destroyTrialAc);

      if (!isPractice) {
        codeEl.addEventListener('input', () => {
          activeDraft = codeEl.value;
          if (onDraftChange) onDraftChange(codeEl.value);
        });
        this.addCleanup(() => {
          if (!skipFlushOnClose && onDraftFlush) {
            activeDraft = codeEl.value;
            onDraftFlush(codeEl.value);
          }
        });
      } else {
        codeEl.addEventListener('input', () => {
          practiceDraft = codeEl.value;
        });
      }

      syncDifficultyUi();

      this.content.querySelectorAll('[data-mode]').forEach((btn) => {
        btn.addEventListener('click', () => {
          currentMode = btn.dataset.mode;
          codeEl.value = ensureTrailingEditableLine(trial.starterCode[currentMode] || '');
          activeDraft = null;
          practiceDraft = null;
          syncCommentTip(codeEl.value);
          trialGutter.setMarks(new Map());
          draftBadge?.classList.add('hidden');
          if (!isPractice && onDraftClear) onDraftClear();
          syncDifficultyUi();
          audio.playClick();
        });
      });

      resetBtn.addEventListener('click', () => {
        codeEl.value = ensureTrailingEditableLine(trial.starterCode[currentMode] || '');
        activeDraft = null;
        practiceDraft = null;
        syncCommentTip(codeEl.value);
        trialGutter.setMarks(new Map());
        draftBadge?.classList.add('hidden');
        if (!isPractice && onDraftClear) onDraftClear();
        audio.playClick();
      });

      hintBtn.addEventListener('click', () => {
        const effMax = getEffectiveMaxHints();
        const visibleCount = Math.min(hintsUsed, effMax);
        if (visibleCount >= effMax) {
          if (effMax > 0 && currentMode !== 'challenge' && visibleCount < 4 && !workedExampleShown) {
            audio.playClick();
            workedExampleShown = true;
            renderRevealedHints();
            hintsArea.lastElementChild?.scrollIntoView?.({ behavior: 'smooth', block: 'nearest' });
          }
          return;
        }
        const nextTierNum = visibleCount + 1;
        const gateMsg = getHintGateMessage(nextTierNum, false);
        if (gateMsg) {
          audio.playClick();
          outputEl.className = 'pip-console';
          outputEl.innerHTML = `
            <div class="pip-console-header">${escapeHtml(t('modals.trial.pipEncourages'))}</div>
            <div class="pip-console-body">${gateMsg}</div>
          `;
          return;
        }
        audio.playClick();
        hintsUsed = nextTierNum;
        renderRevealedHints();
      });

      let solvedInView = false;
      const runSpell = async () => {
        if (runBtn.disabled || solvedInView) return;
        const code = codeEl.value;
        const nonEmptyLines = code.split('\n').map((l) => l.trim()).filter(Boolean);
        if (nonEmptyLines.length === 0 || nonEmptyLines.every((l) => l.startsWith('#'))) {
          audio.playError();
          outputEl.className = 'pip-console error';
          outputEl.innerHTML =
            nonEmptyLines.length === 0
              ? `
                <div class="pip-console-header">${escapeHtml(t('modals.trial.emptyCodeHeader'))}</div>
                <div class="pip-console-body">${t('modals.trial.emptyCodeBodyHtml')}</div>
              `
              : `
                <div class="pip-console-header">${escapeHtml(t('modals.trial.commentOnlyHeader'))}</div>
                <div class="pip-console-body">${t('modals.trial.commentOnlyBodyHtml')}</div>
              `;
          codeEl.focus();
          const endPos = codeEl.value.length;
          codeEl.selectionStart = codeEl.selectionEnd = endPos;
          return;
        }
        runBtn.disabled = true;
        runBtn.textContent = t('modals.trial.runningBtn');
        audio.playCodeRun();

        const result = await pyRunner.runTrial(code, trial.testCode, diff.showRawTracebacks, {
          requiredConstructs: trial.requiredConstructs,
          variants: trial.variants,
          mockInputs: trial.mockInputs || null,
          unlockedSpells: Array.isArray(save?.unlockedSpells) ? save.unlockedSpells : null,
        });
        if (!result.passed) {
          runBtn.disabled = false;
          runBtn.textContent = t('modals.trial.runSpellBtn');
        } else {
          solvedInView = true;
        }

        const attemptIsPractice = Boolean(isPractice || alreadySolved || isTrialSolvedInSave());
        const difficultyMode = VALID_DIFFICULTY_MODES.has(currentMode) ? currentMode : 'standard';
        const errorType = result.passed
          ? null
          : result.timedOut
            ? 'TimeoutError'
            : sanitizeAttemptErrorType(result.errorType || 'Error');
        const durationMs = computeDurationMs();

        if (onAttempt) {
          onAttempt({
            trialId: trial.id,
            passed: result.passed,
            hintsUsed,
            code,
            difficultyMode,
            isPractice: attemptIsPractice,
            errorType,
            durationMs,
          });
        }

        if (result.passed) {
          audio.playSuccess();
          skipFlushOnClose = true;
          if (!isPractice && onDraftClear) {
            onDraftClear({ skipPersist: true });
          }
          const solvedInChallenge = !isPractice && currentMode === 'challenge';
          const solvedPayload = solvedInChallenge
            ? {
                ...trial,
                shardReward: (Number(trial.shardReward) || 0) + CHALLENGE_BONUS_SHARDS,
                solvedInChallengeMode: true,
              }
            : trial;
          // Immediately persist solved state so closing/Escape can never lose progress!
          if (onSolved) {
            await onSolved(solvedPayload);
          }
          renderCelebrationView({ stdout: result.stdout, isPractice, solvedInChallenge });
        } else {
          failedAttempts += 1;
          if (bugSummaryEl) {
            bugSummaryEl.innerHTML = renderBugBannerBody();
          }
          if (result.errorLine) {
            const errLn = Number(result.errorLine);
            trialGutter.setMarks(
              new Map([[errLn, { kind: 'hl-error', icon: '⚠️', badge: t('modals.trial.checkThisLine') }]])
            );
            trialGutter.scrollToLine(errLn);
          } else {
            trialGutter.setMarks(new Map());
          }
          audio.playError();
          const outputLabel = useTrainingSpells
            ? t('modals.trial.spellOutputLabel')
            : t('modals.trial.printOutputLabel');
          outputEl.className = 'pip-console error';
          outputEl.innerHTML = `
            <div class="pip-console-header">${escapeHtml(t('modals.trial.pipClueHeader'))}</div>
            <div class="pip-console-body">${renderSafeMarkdown(result.pipMessage)}</div>
            ${result.stdout ? `<div class="console-stdout">${escapeHtml(outputLabel)}\n${escapeHtml(result.stdout)}</div>` : ''}
            ${result.rawTraceback ? `<div class="console-traceback">${escapeHtml(result.rawTraceback)}</div>` : ''}
          `;
        }
      };

      runBtn.addEventListener('click', runSpell);
      attachCodeEditorKeys(codeEl, runSpell);
      this.content.querySelector('#btn-review-intro')?.addEventListener('click', () => {
        audio.playClick();
        const latestCode = codeEl.value;
        if (isPractice) {
          practiceDraft = latestCode;
        } else {
          activeDraft = latestCode;
          skipFlushOnClose = true;
          if (onDraftFlush) onDraftFlush(latestCode);
        }
        renderIntroChoiceView(isPractice);
      });
      this.content.querySelectorAll('[data-close]').forEach((btn) => {
        btn.addEventListener('click', () => this.close());
      });
    };

    // ==================== BOSS BATTLE MODAL VIEWS ====================
    const bossCfg = trial.trialType === 'boss_battle' && trial.bossBattle ? trial.bossBattle : null;
    const bossPhases = Array.isArray(bossCfg?.phases) ? bossCfg.phases : [];
    const bossSession = {
      activePhaseIdx: 0,
      clearedPhases: new Set(),
      phaseDrafts: new Map(),
      phaseHintsUsed: new Map(),
      phaseFailedAttempts: new Map(),
      speed: 1,
    };

    const getDragonKeyForRealm = () => {
      const raw = String(realm?.dragon?.id || 'spark');
      return raw.replace(/^dragon-/, '');
    };

    const getArenaThemeForRealm = () => {
      const id = String(realm?.id || '');
      if (id.includes('meadow')) return 'meadow';
      if (id.includes('ruins')) return 'ruins';
      if (id.includes('cavern')) return 'cavern';
      if (id.includes('hollow')) return 'hollow';
      if (id.includes('woods')) return 'woods';
      if (id.includes('crypt')) return 'crypt';
      if (id.includes('keep')) return 'keep';
      if (id.includes('citadel')) return 'citadel';
      return 'meadow';
    };

    const renderBossBattleRecapView = (isPractice, returnToBattle = false) => {
      if (!bossCfg) return;
      const boss = bossCfg.boss;
      const recap = bossCfg.skillRecap || { title: t('modals.boss.defaultRecapTitle'), items: [] };
      const dragonName = realm?.dragon?.name || t('modals.boss.theDragonFallback');

      this.open(
        `
        <div class="modal-header boss-modal-header">
          <div>
            <h2>⚔️ ${escapeHtml(boss.name)}: ${escapeHtml(boss.title)}</h2>
            <div class="modal-badges">
              <span class="pill pill-violet">${escapeHtml(t('modals.boss.phasesBadge', { count: bossPhases.length }))}</span>
              <span class="pill pill-blue">${escapeHtml(realm.name)}</span>
              <span class="pill pill-gold">${escapeHtml(t('modals.boss.elementBadge', { element: boss.element }))}</span>
              ${
                isPractice
                  ? `<span class="pill pill-green">${escapeHtml(t('modals.boss.practiceReplayBadge'))}</span>`
                  : `<span class="pill pill-gold">${escapeHtml(t('modals.trial.shardRewardBadge', { shards: trial.shardReward }))}</span>`
              }
            </div>
          </div>
          <button class="btn btn-sm btn-ghost" data-close aria-label="${escapeHtml(t('common.close'))}">✕</button>
        </div>

        <div class="boss-intro-banner">
          <canvas id="boss-recap-portrait" width="72" height="72" class="pixel-canvas boss-recap-canvas"></canvas>
          <div class="boss-intro-copy">
            <div class="boss-intro-name">${escapeHtml(t('modals.boss.guardsDragon', { bossName: boss.name, dragonName }))}</div>
            <p class="boss-intro-quote">"${escapeHtml(boss.introLine)}"</p>
          </div>
        </div>

        <section class="boss-recap-section">
          <h3 class="boss-recap-title">📖 ${escapeHtml(recap.title)}</h3>
          <div class="boss-recap-grid">
            ${(recap.items || [])
              .map(
                (item) => `
              <div class="boss-recap-card">
                <div class="boss-recap-skill">${escapeHtml(item.skill)}</div>
                <pre class="boss-recap-example"><code>${escapeHtml(item.example)}</code></pre>
                <div class="boss-recap-tip">${renderSafeMarkdown(item.tip)}</div>
              </div>
            `
              )
              .join('')}
          </div>
        </section>

        <div class="modal-footer">
          <button class="btn btn-ghost" data-close>${escapeHtml(t('modals.boss.notYetBtn'))}</button>
          <button id="btn-boss-start" class="btn btn-gold btn-lg">
            ${escapeHtml(returnToBattle ? t('modals.boss.backToBattleBtn') : t('modals.boss.startBattleBtn'))}
          </button>
        </div>
        `,
        'modal-wide modal-boss',
        { allowBackdropClose: false }
      );

      const portraitCanvas = this.content.querySelector('#boss-recap-portrait');
      let recapRaf = null;
      const animPortrait = (now) => {
        drawBossPortrait(portraitCanvas, boss, this.sprites, now, 'idle');
        recapRaf = requestAnimationFrame(animPortrait);
      };
      recapRaf = requestAnimationFrame(animPortrait);
      this.addCleanup(() => {
        if (recapRaf) cancelAnimationFrame(recapRaf);
      });

      this.content.querySelector('#btn-boss-start')?.addEventListener('click', () => {
        if (!returnToBattle) {
          audio.playBossIntro();
        } else {
          audio.playClick();
        }
        renderBossBattleView(isPractice);
      });
      this.content.querySelectorAll('[data-close]').forEach((btn) => {
        btn.addEventListener('click', () => this.close());
      });
    };

    const renderBossBattleView = (isPractice) => {
      if (!bossCfg || bossPhases.length === 0) return;
      const boss = bossCfg.boss;
      const phaseIdx = Math.max(0, Math.min(bossSession.activePhaseIdx, bossPhases.length - 1));
      const phase = bossPhases[phaseIdx];
      const totalPhases = bossPhases.length;
      const isFinalPhase = phaseIdx === totalPhases - 1;
      const phaseCleared = bossSession.clearedPhases.has(phase.id);
      const dragonName = realm?.dragon?.name || t('modals.boss.dragonFallback');

      const hpPipsHtml = bossPhases
        .map((p, idx) => {
          const broken = bossSession.clearedPhases.has(p.id);
          const active = idx === phaseIdx && !broken;
          return `<span class="boss-hp-pip${broken ? ' broken' : ''}${active ? ' active' : ''}" title="${escapeHtml(t('modals.boss.phasePipTitle', { num: idx + 1, title: p.title }))}"></span>`;
        })
        .join('');

      const apiDocs = Array.isArray(bossCfg.apiDocs) ? bossCfg.apiDocs : [];
      const phaseHintsUsed = bossSession.phaseHintsUsed.get(phase.id) || 0;
      const phaseFailed = bossSession.phaseFailedAttempts.get(phase.id) || 0;

      const getStarterForPhase = (mode) => {
        if (mode === 'challenge') return phase.starterCode?.challenge || '';
        if (mode === 'explorer') return phase.starterCode?.explorer || phase.starterCode?.standard || '';
        return phase.starterCode?.standard || '';
      };

      const initialCode = bossSession.phaseDrafts.has(phase.id)
        ? bossSession.phaseDrafts.get(phase.id)
        : getStarterForPhase(currentMode);

      const useTrainingSpells = (realm?.number || 1) <= 3;
      const quickKeys = getQuickKeysForContext({ useTrainingSpells });

      this.open(
        `
        <div class="modal-header boss-modal-header">
          <div class="boss-header-main">
            <h2>⚔️ ${escapeHtml(boss.name)}</h2>
            <div class="modal-badges">
              <span class="pill pill-violet">${escapeHtml(t('modals.boss.phaseOfTotal', { num: phaseIdx + 1, total: totalPhases }))}</span>
              <span class="boss-hp-bar" aria-label="${escapeHtml(t('modals.boss.shieldPipsAria'))}">${hpPipsHtml}</span>
              <span class="pill pill-blue">${escapeHtml(phase.title)}</span>
            </div>
          </div>
          <div class="boss-header-actions">
            <button id="btn-boss-recap" type="button" class="btn btn-sm btn-ghost">${escapeHtml(t('modals.boss.skillRecapBtn'))}</button>
            <button class="btn btn-sm btn-ghost" data-close aria-label="${escapeHtml(t('common.close'))}">✕</button>
          </div>
        </div>

        <div class="boss-battle-grid">
          <div class="boss-col-left">
            <div class="boss-arena-stage">
              <canvas id="boss-arena-canvas" class="pixel-canvas boss-arena-canvas"></canvas>
            </div>
            <div class="boss-playback-strip">
              <div class="boss-playback-btns">
                <button id="btn-boss-replay" type="button" class="btn btn-xs btn-ghost" disabled>${escapeHtml(t('modals.boss.replayBtn'))}</button>
                <button id="btn-boss-speed" type="button" class="btn btn-xs btn-ghost">${bossSession.speed}×</button>
              </div>
              <div id="boss-step-readout" class="boss-step-readout">${escapeHtml(t('modals.boss.readyToRun'))}</div>
            </div>

            <div id="boss-dialogue-box" class="boss-dialogue-box state-taunt">
              <canvas id="boss-speaker-canvas" width="48" height="48" class="pixel-canvas boss-speaker-canvas"></canvas>
              <div class="boss-dialogue-copy">
                <div id="boss-speaker-name" class="boss-speaker-name">${escapeHtml(boss.name)}</div>
                <p id="boss-dialogue-text" class="boss-dialogue-text">"${escapeHtml(phase.taunt)}"</p>
                <div class="boss-pip-tip"><strong>${escapeHtml(t('modals.boss.pipLabel'))}</strong> ${renderSafeMarkdown(phase.pipTip)}</div>
              </div>
            </div>
          </div>

          <div class="boss-col-right">
            <div class="boss-objective-box">
              <span class="trial-goal-label">${escapeHtml(t('modals.boss.phaseGoalLabel', { num: phaseIdx + 1 }))}</span>
              <span class="boss-objective-text">${renderSafeMarkdown(phase.objective)}</span>
            </div>

            <div class="boss-api-chips" aria-label="${escapeHtml(t('modals.boss.arenaCommandsAria'))}">
              ${apiDocs
                .map(
                  (doc, idx) => `
                <button type="button" class="boss-api-chip" data-api-idx="${idx}" title="${escapeHtml(doc.desc)}">
                  <code>${escapeHtml(doc.fn)}</code>
                </button>
              `
                )
                .join('')}
            </div>

            <div class="mode-bar">
              <span class="muted-text">${escapeHtml(t('modals.boss.starterModeLabel'))}</span>
              <div class="mode-pills">
                ${['explorer', 'standard', 'challenge']
                  .map(
                    (m) => `
                  <button type="button" class="mode-pill${m === currentMode ? ' active' : ''}" data-boss-mode="${m}">
                    ${escapeHtml(m === 'explorer' ? t('modals.boss.modeExplorer') : m === 'standard' ? t('modals.boss.modeStandard') : t('modals.boss.modeChallenge'))}
                  </button>
                `
                  )
                  .join('')}
              </div>
            </div>

            ${renderQuickKeysHtml('boss-quick-keys', quickKeys)}

            <div class="code-editor-shell boss-editor-shell">
              <div class="code-editor-body">
                <div id="boss-code-gutter" class="code-gutter" aria-hidden="true"></div>
                <div class="code-textarea-wrap">
                  <div id="boss-code-highlights" class="code-line-highlights" aria-hidden="true"></div>
                  <textarea id="boss-code" class="code-editor boss-code-editor" spellcheck="false" autocomplete="off" autocorrect="off" autocapitalize="off">${escapeHtml(initialCode)}</textarea>
                </div>
              </div>
            </div>

            <div class="editor-actions boss-editor-actions">
              <button id="btn-boss-run" type="button" class="btn btn-gold">${escapeHtml(t('modals.boss.castSpellBtn'))}</button>
              <button id="btn-boss-hint" type="button" class="btn btn-ghost">${escapeHtml(t('modals.boss.askPipBtn', { next: Math.min(phaseHintsUsed + 1, 3) }))}</button>
              <button id="btn-boss-reset" type="button" class="btn btn-ghost">${escapeHtml(t('modals.boss.resetBtn'))}</button>
              <button id="btn-boss-next" type="button" class="btn btn-primary${phaseCleared ? '' : ' hidden'}">
                ${escapeHtml(isFinalPhase ? t('modals.boss.freeDragonBtn', { dragonName }) : t('modals.boss.nextPhaseBtn'))}
              </button>
            </div>

            <div id="boss-hint-area" class="boss-hint-area hidden"></div>

            <div id="boss-output-strip" class="boss-output-strip">
              <div id="boss-variant-pills" class="boss-variant-pills hidden"></div>
              <div id="boss-console-msg" class="boss-console-msg">${t('modals.boss.consoleInitialHtml')}</div>
            </div>
          </div>
        </div>
        `,
        'modal-wide modal-boss',
        { allowBackdropClose: false }
      );

      const arenaCanvas = this.content.querySelector('#boss-arena-canvas');
      const speakerCanvas = this.content.querySelector('#boss-speaker-canvas');
      const dialogueBox = this.content.querySelector('#boss-dialogue-box');
      const speakerNameEl = this.content.querySelector('#boss-speaker-name');
      const dialogueTextEl = this.content.querySelector('#boss-dialogue-text');
      const stepReadoutEl = this.content.querySelector('#boss-step-readout');
      const replayBtn = this.content.querySelector('#btn-boss-replay');
      const speedBtn = this.content.querySelector('#btn-boss-speed');
      const codeEl = this.content.querySelector('#boss-code');
      const gutterEl = this.content.querySelector('#boss-code-gutter');
      const hlEl = this.content.querySelector('#boss-code-highlights');
      const runBtn = this.content.querySelector('#btn-boss-run');
      const hintBtn = this.content.querySelector('#btn-boss-hint');
      const resetBtn = this.content.querySelector('#btn-boss-reset');
      const nextBtn = this.content.querySelector('#btn-boss-next');
      const hintArea = this.content.querySelector('#boss-hint-area');
      const variantPillsEl = this.content.querySelector('#boss-variant-pills');
      const consoleMsgEl = this.content.querySelector('#boss-console-msg');

      const renderer = new BossArenaRenderer(arenaCanvas, {
        sprites: this.sprites,
        appearance: save?.appearance || {},
        boss,
        dragonKey: getDragonKeyForRealm(),
        phase,
        phaseIndex: phaseIdx,
        theme: getArenaThemeForRealm(),
      });
      renderer.setSpeed(bossSession.speed);

      let speakerState = 'taunt';
      let speakerRaf = null;
      const animSpeaker = (now) => {
        drawBossPortrait(speakerCanvas, boss, this.sprites, now, speakerState === 'taunt' ? 'taunt' : 'idle');
        speakerRaf = requestAnimationFrame(animSpeaker);
      };
      speakerRaf = requestAnimationFrame(animSpeaker);

      this.addCleanup(() => {
        renderer.destroy();
        if (speakerRaf) cancelAnimationFrame(speakerRaf);
      });

      const gutter = attachCodeGutter(codeEl, gutterEl, hlEl);
      wireQuickKeysBar(this.content.querySelector('#boss-quick-keys'), codeEl, quickKeys);

      // Autocomplete with arena commands
      const baseSuggestions = buildTrialSuggestions({ trial, realm, era });
      const arenaSuggestions = apiDocs.map((doc) => ({
        label: doc.fn,
        insert: doc.insert || doc.fn,
        kind: 'fn',
        detail: doc.desc,
      }));
      const detachAc = attachAutocomplete(codeEl, [...arenaSuggestions, ...baseSuggestions]);
      this.addCleanup(detachAc);

      codeEl.addEventListener('input', () => {
        bossSession.phaseDrafts.set(phase.id, codeEl.value);
      });

      // Clickable apiDocs chips
      this.content.querySelectorAll('.boss-api-chip').forEach((btn) => {
        btn.addEventListener('pointerdown', (e) => {
          e.preventDefault();
          const doc = apiDocs[Number(btn.dataset.apiIdx)];
          if (!doc) return;
          audio.playClick();
          const insertText = doc.insert || doc.fn;
          codeEl.focus();
          const start = codeEl.selectionStart ?? codeEl.value.length;
          const end = codeEl.selectionEnd ?? start;
          const val = codeEl.value;
          const needsNewline = start > 0 && val[start - 1] !== '\n' && val[start - 1] !== ' ' && val[start - 1] !== '(';
          const toInsert = (needsNewline ? '\n' : '') + insertText;
          codeEl.value = val.slice(0, start) + toInsert + val.slice(end);
          let cursorPos = start + toInsert.length;
          const emptyQuoteIdx = toInsert.indexOf('""');
          if (emptyQuoteIdx !== -1) {
            cursorPos = start + emptyQuoteIdx + 1;
          }
          codeEl.selectionStart = codeEl.selectionEnd = cursorPos;
          codeEl.dispatchEvent(new Event('input', { bubbles: true }));
        });
      });

      // Mode switcher
      this.content.querySelectorAll('[data-boss-mode]').forEach((btn) => {
        btn.addEventListener('click', () => {
          audio.playClick();
          currentMode = btn.dataset.bossMode;
          const nextStarter = getStarterForPhase(currentMode);
          codeEl.value = nextStarter;
          bossSession.phaseDrafts.set(phase.id, nextStarter);
          codeEl.dispatchEvent(new Event('input', { bubbles: true }));
          this.content.querySelectorAll('[data-boss-mode]').forEach((b) => {
            b.classList.toggle('active', b.dataset.bossMode === currentMode);
          });
        });
      });

      // Speed toggle
      speedBtn.addEventListener('click', () => {
        audio.playClick();
        bossSession.speed = bossSession.speed === 1 ? 2 : 1;
        speedBtn.textContent = `${bossSession.speed}×`;
        renderer.setSpeed(bossSession.speed);
      });

      const formatActionStep = (act) => {
        if (!act) return '';
        if (act.type === 'move') return `move_${act.dir}()`;
        if (act.type === 'bump') return t('modals.boss.actionBump', { fn: `move_${act.dir}()` });
        if (act.type === 'hazard') return t('modals.boss.actionHazard', { fn: `move_${act.dir}()` });
        if (act.type === 'interact') return act.hit ? t('modals.boss.actionSwitchOn') : 'interact()';
        if (act.type === 'spell') return `cast_spell(${JSON.stringify(act.value)})`;
        return act.type;
      };

      let isRunning = false;

      replayBtn.addEventListener('click', async () => {
        if (isRunning) return;
        isRunning = true;
        replayBtn.disabled = true;
        runBtn.disabled = true;
        await renderer.replay({
          onStep: (idx, total, act) => {
            stepReadoutEl.textContent = t('modals.boss.stepReadout', { idx, total, action: formatActionStep(act) });
          },
          onDone: () => {
            isRunning = false;
            replayBtn.disabled = false;
            runBtn.disabled = false;
          },
        });
      });

      // Progressive 3-tier hints per phase
      const renderPhaseHints = () => {
        const used = bossSession.phaseHintsUsed.get(phase.id) || 0;
        if (used <= 0) {
          hintArea.classList.add('hidden');
          return;
        }
        const tiers = [
          { label: t('modals.trial.hintTier1'), text: phase.hints?.tier1_nudge },
          { label: t('modals.trial.hintTier2'), text: phase.hints?.tier2_pattern },
          { label: t('modals.boss.hintTier3'), text: phase.hints?.tier3_walkthrough },
        ];
        const cards = [];
        for (let i = 0; i < Math.min(used, 3); i += 1) {
          if (tiers[i].text) {
            cards.push(
              `<div class="hint-box"><div class="hint-box-title">💡 ${escapeHtml(tiers[i].label)}</div><div>${renderSafeMarkdown(tiers[i].text)}</div></div>`
            );
          }
        }
        if (used >= 3 && currentMode !== 'challenge' && phase.referenceSolution) {
          cards.push(
            `<div class="hint-box"><div class="hint-box-title">${escapeHtml(t('modals.boss.workedExampleTitle'))}</div><pre class="boss-recap-example"><code>${escapeHtml(phase.referenceSolution)}</code></pre></div>`
          );
        }
        hintArea.innerHTML = cards.join('');
        hintArea.classList.remove('hidden');
        hintBtn.textContent =
          used >= 3 ? t('modals.boss.allHintsShownBtn') : t('modals.boss.askPipBtn', { next: used + 1 });
      };
      renderPhaseHints();

      hintBtn.addEventListener('click', () => {
        audio.playClick();
        const used = bossSession.phaseHintsUsed.get(phase.id) || 0;
        const failed = bossSession.phaseFailedAttempts.get(phase.id) || 0;
        if (used >= 3) {
          renderPhaseHints();
          return;
        }
        if (used === 1 && failed < 1) {
          consoleMsgEl.innerHTML = `<strong>${escapeHtml(t('modals.boss.pipLabel'))}</strong> ${escapeHtml(t('modals.boss.hintGate2'))}`;
          return;
        }
        bossSession.phaseHintsUsed.set(phase.id, used + 1);
        hintsUsed += 1;
        renderPhaseHints();
      });

      resetBtn.addEventListener('click', () => {
        audio.playClick();
        const starter = getStarterForPhase(currentMode);
        codeEl.value = starter;
        bossSession.phaseDrafts.set(phase.id, starter);
        codeEl.dispatchEvent(new Event('input', { bubbles: true }));
        gutter.setMarks(new Map());
        renderer.reset();
        stepReadoutEl.textContent = t('modals.boss.arenaReset');
      });

      const runBossSpell = async () => {
        if (isRunning) return;
        isRunning = true;
        runBtn.disabled = true;
        replayBtn.disabled = true;
        gutter.setMarks(new Map());
        stepReadoutEl.textContent = t('modals.boss.runningSpell');
        variantPillsEl.classList.add('hidden');
        variantPillsEl.innerHTML = '';

        const studentCode = codeEl.value;
        const result = await pyRunner.runBossPhase(studentCode, phase, Boolean(diff.showRawTracebacks));

        if (onAttempt) {
          onAttempt({
            trialId: trial.id,
            passed: Boolean(result.passed && isFinalPhase),
            hintsUsed,
            difficultyMode: currentMode,
            durationMs: computeDurationMs(),
            errorType: sanitizeAttemptErrorType(result.errorType),
          });
        }

        const actions = Array.isArray(result.actions) ? result.actions : [];
        if (actions.length > 0) {
          replayBtn.disabled = false;
        }

        await renderer.playSequence(
          actions,
          { passed: Boolean(result.passed), isFinalPhase },
          {
            onStep: (idx, total, act) => {
              stepReadoutEl.textContent = t('modals.boss.stepReadout', { idx, total, action: formatActionStep(act) });
            },
          }
        );

        // Render variant check pills when present
        if (Array.isArray(result.variantResults) && result.variantResults.length > 0) {
          variantPillsEl.innerHTML = result.variantResults
            .map(
              (v) =>
                `<span class="boss-variant-pill ${v.passed ? 'ok' : 'fail'}">${v.passed ? '✓' : '✕'} ${escapeHtml(v.label)}</span>`
            )
            .join('');
          variantPillsEl.classList.remove('hidden');
        }

        if (result.passed) {
          bossSession.clearedPhases.add(phase.id);
          speakerState = 'hit';
          dialogueBox.className = 'boss-dialogue-box state-hit';
          speakerNameEl.textContent = boss.name;
          dialogueTextEl.textContent = `"${isFinalPhase ? boss.defeatLine : phase.hitReaction}"`;
          stepReadoutEl.textContent = isFinalPhase
            ? t('modals.boss.victoryDefeated')
            : t('modals.boss.phaseCleared', { num: phaseIdx + 1 });
          const outLine =
            result.stdout && result.stdout.trim()
              ? `<div class="boss-stdout">${escapeHtml(t('modals.boss.stdoutLine', { stdout: result.stdout.trim() }))}</div>`
              : '';
          consoleMsgEl.innerHTML = `<strong class="boss-msg-ok">${escapeHtml(t('modals.boss.allChecksPassed'))}</strong> ${escapeHtml(isFinalPhase ? t('modals.boss.youDefeatedBoss', { bossName: boss.name }) : t('modals.boss.pressNextPhase'))}${outLine}`;

          // Update HP pips in header immediately
          this.content.querySelectorAll('.boss-hp-pip').forEach((pipEl, i) => {
            const p = bossPhases[i];
            if (p && bossSession.clearedPhases.has(p.id)) {
              pipEl.classList.add('broken');
              pipEl.classList.remove('active');
            }
          });

          nextBtn.classList.remove('hidden');

          if (isFinalPhase && !isPractice && onSolved) {
            await onSolved(trial);
          }
        } else {
          bossSession.phaseFailedAttempts.set(phase.id, (bossSession.phaseFailedAttempts.get(phase.id) || 0) + 1);
          failedAttempts += 1;
          speakerState = 'taunt';
          dialogueBox.className = 'boss-dialogue-box state-fail';
          speakerNameEl.textContent = boss.name;
          dialogueTextEl.textContent = `"${phase.failTaunt}"`;
          stepReadoutEl.textContent = result.errorType ? `${result.errorType}` : t('modals.boss.spellFizzled');

          if (result.errorLine) {
            gutter.setMarks(
              new Map([[result.errorLine, { kind: 'err', icon: '⚠', badge: result.errorType || t('modals.boss.errorFallback') }]])
            );
            gutter.scrollToLine(result.errorLine);
          }
          const outLine =
            result.stdout && result.stdout.trim()
              ? `<div class="boss-stdout">${escapeHtml(t('modals.boss.stdoutLine', { stdout: result.stdout.trim() }))}</div>`
              : '';
          consoleMsgEl.innerHTML = `<strong class="boss-msg-err">${escapeHtml(t('modals.boss.pipLabel'))}</strong> ${escapeHtml(result.pipMessage || t('modals.boss.checkSpellFallback'))}${outLine}`;
        }

        isRunning = false;
        runBtn.disabled = false;
        if (actions.length > 0) replayBtn.disabled = false;
      };

      runBtn.addEventListener('click', runBossSpell);
      attachCodeEditorKeys(codeEl, runBossSpell);

      nextBtn.addEventListener('click', () => {
        audio.playClick();
        if (isFinalPhase) {
          renderCelebrationView({
            stdout: '',
            explanation: t('modals.boss.defeatedExplanation', { bossName: boss.name, dragonName }),
            isPractice,
            solvedInChallenge: currentMode === 'challenge' && !isPractice,
          });
        } else {
          bossSession.activePhaseIdx = phaseIdx + 1;
          renderBossBattleView(isPractice);
        }
      });

      this.content.querySelector('#btn-boss-recap')?.addEventListener('click', () => {
        audio.playClick();
        renderBossBattleRecapView(isPractice, true);
      });

      this.content.querySelectorAll('[data-close]').forEach((btn) => {
        btn.addEventListener('click', () => this.close());
      });
    };

    if (alreadySolved) {
      renderCompletedSummary();
    } else if (trial.trialType === 'multiple_choice') {
      renderMultipleChoiceView(false);
    } else if (trial.trialType === 'boss_battle' && trial.bossBattle) {
      renderBossBattleRecapView(false, false);
    } else if (hasIntroChoice && !hasExistingDraft) {
      renderIntroChoiceView(false);
    } else {
      renderEditorView(false);
    }
  }

  // ==================== BRAM'S WORKSHOP MODAL ====================
  openWorkshopModal({ catalog, save, eraKey, unlockedRealmIds = null, realmNamesById = {}, onSaveUpdated }) {
    audio.playClick();
    music.setDucked(true);
    let workingSave = structuredClone(save);
    if (!workingSave.stats || typeof workingSave.stats !== 'object') {
      workingSave.stats = { charisma: 0, courage: 0 };
    }
    workingSave.stats.arrows = Number(workingSave.stats.arrows) || 0;
    workingSave.stats.potions = Number(workingSave.stats.potions) || 0;
    if (!Array.isArray(workingSave.stats.customItems)) {
      workingSave.stats.customItems = [];
    }
    if (!Array.isArray(workingSave.stats.completedWorkshopChallenges)) {
      workingSave.stats.completedWorkshopChallenges = [];
    }
    if (!Array.isArray(workingSave.ownedUnlockIds)) {
      workingSave.ownedUnlockIds = [];
    }
    if (workingSave.appearance?.tunic === 'crimson' && !workingSave.ownedUnlockIds.includes('tunic-crimson')) {
      workingSave.ownedUnlockIds.push('tunic-crimson');
    }
    if (workingSave.appearance?.tunic === 'navy' && !workingSave.ownedUnlockIds.includes('tunic-navy')) {
      workingSave.ownedUnlockIds.push('tunic-navy');
    }

    const hasRealmGate = Array.isArray(unlockedRealmIds);
    const unlockedRealmSet = hasRealmGate ? new Set(unlockedRealmIds) : null;
    const isRealmReached = (realmId) => {
      if (!realmId || !unlockedRealmSet) return true;
      return unlockedRealmSet.has(realmId);
    };
    const getRealmLabel = (realmId) =>
      (realmId && realmNamesById && realmNamesById[realmId]) || realmId || t('modals.workshop.laterRealmFallback');

    let previewDirIndex = 0;
    const dirs = ['down', 'right', 'up', 'left'];
    let previewFrame = 0;
    let activeTab = 'gear'; // 'gear' | 'recipes' | 'challenges'
    let activeChallenge = null;

    const consumables = Array.isArray(catalog.consumables) ? catalog.consumables : [];
    const recipes = Array.isArray(catalog.workshopRecipes) ? catalog.workshopRecipes : [];
    const challenges = Array.isArray(catalog.workshopChallenges) ? catalog.workshopChallenges : [];
    const solvedCount = Array.isArray(workingSave.solvedTrials) ? workingSave.solvedTrials.length : 0;

    const normalizeCall = (line) =>
      String(line || '')
        .trim()
        .replace(/'/g, '"')
        .replace(/\s+/g, '');

    const matchConsumableForLine = (line) => {
      const norm = normalizeCall(line);
      if (!norm || norm.startsWith('#')) return null;
      const arrowMatch = norm.match(/^forge_arrows\((\d*)\)$/);
      if (arrowMatch) {
        const qty = Math.max(1, Math.min(50, arrowMatch[1] ? Number(arrowMatch[1]) : 1));
        return {
          id: 'consumable-arrows',
          name: t('modals.workshop.cartArrows', { qty }),
          shardCost: 5 * qty,
          stackable: true,
        };
      }
      const potionMatch = norm.match(/^brew_potion\((\d*)\)$/);
      if (potionMatch) {
        const qty = Math.max(1, Math.min(50, potionMatch[1] ? Number(potionMatch[1]) : 1));
        return {
          id: 'consumable-potions',
          name: t('modals.workshop.cartPotions', { qty }),
          shardCost: 10 * qty,
          stackable: true,
        };
      }
      if (/^forge_custom\(/.test(norm)) {
        return {
          id: 'consumable-custom',
          name: t('modals.workshop.cartCustomRelic'),
          shardCost: 15,
          stackable: true,
        };
      }
      return null;
    };

    const matchUnlockableForLine = (line) => {
      const norm = normalizeCall(line);
      if (!norm || norm.startsWith('#')) return null;
      const unlockables = catalog.unlockables || [];
      const exact = unlockables.find((u) => normalizeCall(u.functionCall) === norm);
      if (exact) return exact;
      if (/^add_charisma\(\d+\)$/.test(norm)) {
        return unlockables.find((u) => u.id === 'stat-charisma-1') || null;
      }
      if (/^add_courage\(\d+\)$/.test(norm)) {
        return unlockables.find((u) => u.id === 'stat-courage-1') || null;
      }
      return matchConsumableForLine(line);
    };

    const estimateCart = (codeText) => {
      const seenOwned = new Set(workingSave.ownedUnlockIds || []);
      const queuedIds = new Set();
      const currentShards = Number(workingSave.byteShards) || 0;
      let totalCost = 0;
      let runningShards = currentShards;
      let firstOverBudget = null;
      const lines = String(codeText || '').split('\n');
      const items = [];
      lines.forEach((rawLine, idx) => {
        const item = matchUnlockableForLine(rawLine);
        if (!item) return;
        const alreadyOwned = !item.stackable && seenOwned.has(item.id);
        if (!alreadyOwned && !item.stackable && !isRealmReached(item.unlockRealmId)) return;
        const lineNumber = idx + 1;
        queuedIds.add(item.id);
        const cost = alreadyOwned ? 0 : Number(item.shardCost) || 0;
        const shardsBefore = runningShards;
        if (!alreadyOwned) {
          if (!item.stackable) seenOwned.add(item.id);
          totalCost += cost;
          runningShards -= cost;
        }
        const wentOverHere = !alreadyOwned && shardsBefore >= 0 && runningShards < 0;
        const overBudget = runningShards < 0;
        const entry = {
          id: item.id,
          name: item.name,
          call: rawLine.trim(),
          lineNumber,
          cost,
          alreadyOwned,
          shardsBefore,
          shardsAfter: runningShards,
          wentOverHere,
          overBudget,
        };
        if (wentOverHere && !firstOverBudget) {
          firstOverBudget = entry;
        }
        items.push(entry);
      });
      return {
        currentShards,
        totalCost,
        remaining: currentShards - totalCost,
        items,
        queuedIds,
        firstOverBudget,
      };
    };

    const renderInventoryHtml = () => {
      const arrows = Number(workingSave.stats?.arrows) || 0;
      const potions = Number(workingSave.stats?.potions) || 0;
      const customCount = Array.isArray(workingSave.stats?.customItems)
        ? workingSave.stats.customItems.length
        : 0;
      const customPreview =
        customCount > 0
          ? ` (${escapeHtml(workingSave.stats.customItems[customCount - 1])})`
          : '';
      const relicsLabel =
        customCount === 1
          ? t('modals.workshop.packRelicsOne')
          : t('modals.workshop.packRelicsMany', { count: customCount });
      return `
        <span>🎒 <strong>${escapeHtml(t('modals.workshop.packLabel'))}</strong></span>
        <span class="pill pill-muted">${escapeHtml(t('modals.workshop.packArrows', { count: arrows }))}</span>
        <span class="pill pill-muted">${escapeHtml(t('modals.workshop.packPotions', { count: potions }))}</span>
        <span class="pill pill-violet">${escapeHtml(relicsLabel)}${customPreview}</span>
      `;
    };

    const renderSpellsBarHtml = () => {
      const spells = Array.isArray(workingSave.unlockedSpells) ? workingSave.unlockedSpells : [];
      if (spells.length === 0) return '';
      const pills = spells
        .map((sp) => {
          const clean = String(sp || '').trim();
          const callText = clean.endsWith('()') ? clean : `${clean}()`;
          return `<button type="button" class="ws-spell-pill" data-spell-call="${escapeHtml(callText)}">✨ ${escapeHtml(callText)}</button>`;
        })
        .join('');
      return `
        <div id="ws-spells-bar" class="ws-spells-bar">
          <span>🐉 <strong>${escapeHtml(t('modals.workshop.secretSpellsLabel'))}</strong></span>
          ${pills}
        </div>
      `;
    };

    const renderGearCatalogHtml = (cart = null) => {
      const owned = new Set(workingSave.ownedUnlockIds || []);
      const currentShards = Number(workingSave.byteShards) || 0;
      const effectiveBudget = cart ? Math.max(0, cart.remaining) : currentShards;
      const queuedIds = cart ? cart.queuedIds : new Set();

      const consumableHtml = consumables
        .map((item) => {
          const cost = Number(item.shardCost) || 0;
          const canAfford = effectiveBudget >= cost;
          const count =
            item.inventoryKey === 'customItems'
              ? (workingSave.stats.customItems || []).length
              : Number(workingSave.stats[item.inventoryKey]) || 0;
          const stateClass = canAfford ? 'affordable' : 'unaffordable';
          const badgeText = escapeHtml(t('modals.workshop.consumableBadge', { cost, count }));
          const badge = canAfford
            ? `<span class="pill pill-gold">${badgeText}</span>`
            : `<span class="pill pill-rose">${badgeText}</span>`;
          return `
            <div class="catalog-item ${stateClass}" data-call="${escapeHtml(item.functionCall)}" data-stackable="1">
              <div>
                <div class="catalog-item-title">${escapeHtml(item.name)}</div>
                <div class="catalog-item-call">${escapeHtml(item.functionCall)}</div>
                <div class="catalog-item-desc">${renderSafeMarkdown(item.description)}</div>
              </div>
              <div class="catalog-item-badge">${badge}</div>
            </div>
          `;
        })
        .join('');

      const gearHtml = (catalog.unlockables || [])
        .map((item) => {
          const isOwned = owned.has(item.id);
          const realmUnlocked = isOwned || isRealmReached(item.unlockRealmId);
          const realmLabel = getRealmLabel(item.unlockRealmId);
          const isQueued = !isOwned && realmUnlocked && queuedIds.has(item.id);
          const cost = Number(item.shardCost) || 0;
          const canAfford = effectiveBudget >= cost;
          const missing = Math.max(0, cost - effectiveBudget);
          const stateClass = isOwned
            ? 'owned'
            : !realmUnlocked
              ? 'locked-realm'
              : isQueued
                ? 'queued'
                : canAfford
                  ? 'affordable'
                  : 'unaffordable';
          const badge = isOwned
            ? `<span class="pill pill-green">${escapeHtml(t('modals.workshop.ownedFreeBadge'))}</span>`
            : !realmUnlocked
              ? `<span class="pill pill-muted">${escapeHtml(t('modals.workshop.lockedRealmCostBadge', { realm: realmLabel, cost }))}</span>`
              : isQueued
                ? `<span class="pill pill-sky">${escapeHtml(t('modals.workshop.inCodeBadge', { cost }))}</span>`
                : canAfford
                  ? `<span class="pill pill-gold">${escapeHtml(t('modals.workshop.readyToForgeBadge', { cost }))}</span>`
                  : `<span class="pill pill-rose">${escapeHtml(t('modals.workshop.needMoreBadge', { cost, missing }))}</span>`;
          return `
            <div class="catalog-item ${stateClass}" data-call="${escapeHtml(item.functionCall)}" ${!realmUnlocked ? `data-locked-realm="${escapeHtml(realmLabel)}"` : ''}>
              <div>
                <div class="catalog-item-title">${escapeHtml(item.name)}</div>
                <div class="catalog-item-call">${realmUnlocked ? escapeHtml(item.functionCall) : escapeHtml(t('modals.workshop.blueprintSealed'))}</div>
                <div class="catalog-item-desc">${renderSafeMarkdown(item.description)}</div>
              </div>
              <div class="catalog-item-badge">${badge}</div>
            </div>
          `;
        })
        .join('');

      return `${consumableHtml}${gearHtml}`;
    };

    const renderRecipesHtml = () => {
      if (recipes.length === 0) {
        return `<div class="muted-text">${escapeHtml(t('modals.workshop.noRecipes'))}</div>`;
      }
      return recipes
        .map((r) => {
          const realmOk = isRealmReached(r.unlockRealmId);
          const trialsOk = solvedCount >= (Number(r.minSolvedTrials) || 0);
          const unlocked = realmOk && trialsOk;
          const lockLabel = !realmOk
            ? t('modals.workshop.recipeLockRealm', { realm: getRealmLabel(r.unlockRealmId) })
            : t('modals.workshop.recipeLockTrials', { required: r.minSolvedTrials, solved: solvedCount });
          return `
            <div class="ws-recipe-card">
              <div class="ws-card-top">
                <strong style="font-size:14px;">${escapeHtml(r.title)}</strong>
                <span class="pill ${unlocked ? 'pill-violet' : 'pill-muted'}">${renderSafeMarkdown(r.concept)}</span>
              </div>
              <div class="catalog-item-desc">${renderSafeMarkdown(r.description)}</div>
              ${
                unlocked
                  ? `<pre class="ws-card-code">${escapeHtml(r.starterCode.trim())}</pre>`
                  : `<div class="ws-locked-note">${escapeHtml(t('modals.workshop.recipeLockedNote', { lockLabel }))}</div>`
              }
              <div style="display:flex; justify-content:space-between; align-items:center; gap:8px;">
                <span class="muted-text" style="font-size:12px; margin:0;">
                  ${unlocked ? escapeHtml(t('modals.workshop.readyToTinker')) : escapeHtml(lockLabel)}
                </span>
                <button type="button" class="btn btn-sm ${unlocked ? 'btn-sky' : 'btn-ghost'}" data-load-recipe="${escapeHtml(r.id)}" ${unlocked ? '' : 'disabled'}>
                  ${escapeHtml(unlocked ? t('modals.workshop.loadRecipeBtn') : t('modals.workshop.lockedBtn'))}
                </button>
              </div>
            </div>
          `;
        })
        .join('');
    };

    const renderChallengesHtml = () => {
      const doneSet = new Set(workingSave.stats.completedWorkshopChallenges || []);
      if (challenges.length === 0) {
        return `<div class="muted-text">${escapeHtml(t('modals.workshop.noChallenges'))}</div>`;
      }
      return challenges
        .map((c) => {
          const isDone = doneSet.has(c.id);
          const realmOk = isDone || isRealmReached(c.unlockRealmId);
          const isSelected = activeChallenge?.id === c.id;
          const realmLabel = getRealmLabel(c.unlockRealmId);
          const actionBtnLabel = !realmOk
            ? t('modals.workshop.reachRealmBtn', { realm: realmLabel })
            : isSelected
              ? t('modals.workshop.activeInEditorBtn')
              : isDone
                ? t('modals.workshop.practiceAgainShortBtn')
                : t('modals.workshop.tryChallengeBtn');
          return `
            <div class="ws-challenge-card ${isDone ? 'completed' : ''}">
              <div class="ws-card-top">
                <strong style="font-size:14px;">${isDone ? '✓ ' : realmOk ? '🎯 ' : '🔒 '}${escapeHtml(c.title)}</strong>
                <span class="pill ${isDone ? 'pill-green' : realmOk ? 'pill-gold' : 'pill-muted'}">
                  ${escapeHtml(isDone ? t('modals.workshop.clearedBadge') : t('modals.workshop.challengeRewardPill', { shards: c.shardReward }))}
                </span>
              </div>
              <div style="display:flex; gap:6px; flex-wrap:wrap;">
                <span class="pill pill-blue">${escapeHtml(c.realmHint || t('modals.workshop.spacedReviewFallback'))}</span>
                <span class="pill pill-muted">${renderSafeMarkdown(c.concept)}</span>
              </div>
              <div class="catalog-item-desc">
                ${
                  realmOk
                    ? renderSafeMarkdown(c.prompt)
                    : t('modals.workshop.challengeLockedHtml', { realm: escapeHtml(realmLabel) })
                }
              </div>
              <div style="display:flex; justify-content:flex-end;">
                <button type="button" class="btn btn-sm ${isSelected ? 'btn-gold' : realmOk ? 'btn-primary' : 'btn-ghost'}" data-load-challenge="${escapeHtml(c.id)}" ${realmOk ? '' : 'disabled'}>
                  ${escapeHtml(actionBtnLabel)}
                </button>
              </div>
            </div>
          `;
        })
        .join('');
    };

    const wsQuickKeys = getQuickKeysForContext({ useTrainingSpells: eraKey === '8bit' });

    this.open(
      `
      <div class="modal-header">
        <div>
          <h2>${escapeHtml(t('modals.workshop.title'))}</h2>
          <div class="modal-badges">
            <span class="pill pill-gold" id="ws-shards-pill">${escapeHtml(t('modals.workshop.shardsPill', { shards: Number(workingSave.byteShards) || 0 }))}</span>
            <span class="pill pill-blue" id="ws-stats-pill">${escapeHtml(t('modals.workshop.statsPill', { charisma: Number(workingSave.stats?.charisma) || 0, courage: Number(workingSave.stats?.courage) || 0 }))}</span>
          </div>
        </div>
        <button class="btn btn-sm btn-ghost" data-close aria-label="${escapeHtml(t('common.close'))}">✕</button>
      </div>

      <p class="muted-text" style="margin-top:-6px;">
        ${t('modals.workshop.bramIntroHtml')}
      </p>

      <div class="workshop-grid">
        <div style="display:flex; flex-direction:column; gap:10px;">
          <div class="preview-stage" style="padding:10px;">
            <canvas id="ws-preview-canvas" width="160" height="104" class="pixel-canvas" style="width:200px; height:130px;"></canvas>
            <div class="preview-controls">
              <button id="ws-turn-btn" class="btn btn-sm btn-ghost">${escapeHtml(t('modals.workshop.turnHeroBtn'))}</button>
            </div>
          </div>
          <div id="ws-balance-banner" class="ws-balance-banner">
            ${escapeHtml(t('modals.workshop.yourShardsLabel'))} <strong id="ws-balance-value">${Number(workingSave.byteShards) || 0}</strong>
          </div>
          <div id="ws-inventory-bar" class="ws-inventory-bar">
            ${renderInventoryHtml()}
          </div>
          ${renderSpellsBarHtml()}
          <div class="ws-tabs" role="tablist">
            <button type="button" class="ws-tab-btn active" data-ws-tab="gear">${escapeHtml(t('modals.workshop.tabGear'))}</button>
            <button type="button" class="ws-tab-btn" data-ws-tab="recipes">${escapeHtml(t('modals.workshop.tabRecipes', { count: recipes.length }))}</button>
            <button type="button" class="ws-tab-btn" data-ws-tab="challenges">${escapeHtml(t('modals.workshop.tabChallenges', { count: challenges.length }))}</button>
          </div>
          <div id="ws-catalog" class="catalog-list">
            ${renderGearCatalogHtml()}
          </div>
        </div>

        <div style="display:flex; flex-direction:column; gap:12px;">
          <div id="ws-challenge-banner" class="challenge-banner hidden"></div>
          <div id="ws-cart-bar" class="ws-cart-bar"></div>
          ${renderQuickKeysHtml('ws-quick-keys', wsQuickKeys)}
          <div class="code-editor-shell">
            <div class="code-editor-bar">
              <span id="ws-editor-cta" class="code-editor-cta">${escapeHtml(t('modals.workshop.editorCtaForge'))}</span>
              <span class="code-editor-sub">${escapeHtml(t('modals.workshop.editorSub'))}</span>
            </div>
            <div class="code-editor-body">
              <div id="ws-code-gutter" class="code-gutter" aria-hidden="true"></div>
              <div class="code-textarea-wrap">
                <div id="ws-code-highlights" class="code-line-highlights" aria-hidden="true"></div>
                <textarea id="ws-code" class="code-editor" spellcheck="false" autocomplete="off" autocapitalize="off" autocorrect="off" inputmode="text" placeholder="${escapeHtml(t('modals.workshop.editorPlaceholder'))}"></textarea>
              </div>
            </div>
          </div>
          <div class="editor-actions">
            <button id="ws-run-btn" class="btn btn-gold">${escapeHtml(t('modals.workshop.runForgeBtn'))}</button>
            <button id="ws-exit-challenge-btn" class="btn btn-ghost hidden">${escapeHtml(t('modals.workshop.backToFreeForgeBtn'))}</button>
            <button id="ws-clear-btn" class="btn btn-ghost">${escapeHtml(t('modals.workshop.clearBtn'))}</button>
          </div>
          <div id="ws-output" class="pip-console">
            <div class="pip-console-header">${escapeHtml(t('modals.workshop.bramSaysHeader'))}</div>
            <div class="pip-console-body">${t('modals.workshop.bramSaysBodyHtml')}</div>
          </div>
        </div>
      </div>
      `,
      'modal-wide'
    );

    const previewCanvas = this.content.querySelector('#ws-preview-canvas');
    if (previewCanvas && eraKey === '64bit') {
      previewCanvas.width = 320;
      previewCanvas.height = 208;
      previewCanvas.classList.remove('pixel-canvas');
    }
    const catalogEl = this.content.querySelector('#ws-catalog');
    const cartBarEl = this.content.querySelector('#ws-cart-bar');
    const inventoryBarEl = this.content.querySelector('#ws-inventory-bar');
    const challengeBannerEl = this.content.querySelector('#ws-challenge-banner');
    const editorCtaEl = this.content.querySelector('#ws-editor-cta');
    const exitChallengeBtn = this.content.querySelector('#ws-exit-challenge-btn');
    const codeEl = this.content.querySelector('#ws-code');
    const wsGutter = attachCodeGutter(
      codeEl,
      this.content.querySelector('#ws-code-gutter'),
      this.content.querySelector('#ws-code-highlights')
    );
    const runBtn = this.content.querySelector('#ws-run-btn');
    const clearBtn = this.content.querySelector('#ws-clear-btn');
    const outputEl = this.content.querySelector('#ws-output');
    const shardsPill = this.content.querySelector('#ws-shards-pill');
    const balanceVal = this.content.querySelector('#ws-balance-value');
    const statsPill = this.content.querySelector('#ws-stats-pill');

    wireQuickKeysBar(this.content.querySelector('#ws-quick-keys'), codeEl, wsQuickKeys);

    const destroyWsAc = attachAutocomplete(codeEl, () => buildWorkshopSuggestions(catalog, workingSave));
    this.addCleanup(destroyWsAc);

    const animInterval = setInterval(() => {
      previewFrame += 1;
      this.sprites.drawHeroAndPipPreview(
        previewCanvas,
        workingSave.appearance,
        eraKey,
        dirs[previewDirIndex],
        previewFrame
      );
    }, 240);
    this.addCleanup(() => clearInterval(animInterval));

    this.sprites.drawHeroAndPipPreview(previewCanvas, workingSave.appearance, eraKey, dirs[previewDirIndex], 0);

    this.content.querySelector('#ws-turn-btn')?.addEventListener('click', () => {
      previewDirIndex = (previewDirIndex + 1) % dirs.length;
      audio.playClick();
    });

    const syncChallengeModeUi = () => {
      if (activeChallenge) {
        challengeBannerEl.classList.remove('hidden');
        challengeBannerEl.innerHTML = `
          <div>
            <strong>${escapeHtml(t('modals.workshop.reviewChallengeBannerTitle', { title: activeChallenge.title }))}</strong>
            <div style="margin-top:3px;">${renderSafeMarkdown(activeChallenge.prompt)}</div>
          </div>
          <span class="pill pill-gold">${escapeHtml(t('modals.workshop.challengeRewardBadge', { shards: activeChallenge.shardReward }))}</span>
        `;
        cartBarEl.classList.add('hidden');
        editorCtaEl.textContent = t('modals.workshop.editorCtaChallenge', { title: activeChallenge.title.toUpperCase() });
        runBtn.textContent = t('modals.workshop.checkChallengeBtn');
        runBtn.className = 'btn btn-primary';
        exitChallengeBtn.classList.remove('hidden');
      } else {
        challengeBannerEl.classList.add('hidden');
        cartBarEl.classList.remove('hidden');
        editorCtaEl.textContent = t('modals.workshop.editorCtaForge');
        runBtn.textContent = t('modals.workshop.runForgeBtn');
        runBtn.className = 'btn btn-gold';
        exitChallengeBtn.classList.add('hidden');
      }
    };

    const renderActiveTabList = (cart = null) => {
      if (activeTab === 'recipes') {
        catalogEl.innerHTML = renderRecipesHtml();
        catalogEl.querySelectorAll('[data-load-recipe]').forEach((btn) => {
          btn.addEventListener('click', () => {
            const recipe = recipes.find((r) => r.id === btn.dataset.loadRecipe);
            if (!recipe) return;
            activeChallenge = null;
            syncChallengeModeUi();
            codeEl.value = recipe.starterCode;
            codeEl.focus();
            refreshCartAndCatalog();
            audio.playClick();
          });
        });
      } else if (activeTab === 'challenges') {
        catalogEl.innerHTML = renderChallengesHtml();
        catalogEl.querySelectorAll('[data-load-challenge]').forEach((btn) => {
          btn.addEventListener('click', () => {
            const chal = challenges.find((c) => c.id === btn.dataset.loadChallenge);
            if (!chal) return;
            activeChallenge = chal;
            syncChallengeModeUi();
            codeEl.value = chal.starterCode || '';
            codeEl.focus();
            wsGutter.setMarks(new Map());
            renderActiveTabList();
            audio.playClick();
          });
        });
      } else {
        catalogEl.innerHTML = renderGearCatalogHtml(cart);
        wireCatalogClicks();
      }
    };

    const refreshCartAndCatalog = () => {
      if (inventoryBarEl) {
        inventoryBarEl.innerHTML = renderInventoryHtml();
      }
      const cart = activeChallenge ? null : estimateCart(codeEl.value);
      const marks = new Map();
      if (cart) {
        for (const it of cart.items) {
          if (it.wentOverHere) {
            const need = Math.max(1, it.cost - Math.max(0, it.shardsBefore));
            marks.set(it.lineNumber, {
              kind: 'hl-error',
              icon: '⚠️',
              badge: t('modals.workshop.gutterOverBudget', { need }),
            });
          } else if (it.overBudget) {
            marks.set(it.lineNumber, {
              kind: 'hl-over-after',
              icon: '🔒',
              badge: t('modals.workshop.gutterOverBudgetAfter'),
            });
          } else if (cart.remaining < 0) {
            marks.set(it.lineNumber, {
              kind: 'hl-ok',
              badge: t('modals.workshop.gutterLeft', { left: it.shardsAfter }),
            });
          }
        }
      }
      wsGutter.setMarks(marks);
      if (cartBarEl && cart) {
        if (cart.items.length === 0) {
          cartBarEl.className = 'ws-cart-bar';
          cartBarEl.innerHTML = `
            <span>${t('modals.workshop.cartHaveHtml', { shards: cart.currentShards })}</span>
            <span class="muted-text">${t('modals.workshop.cartEmptyHintHtml')}</span>
          `;
        } else if (cart.remaining >= 0) {
          cartBarEl.className = 'ws-cart-bar ok';
          cartBarEl.innerHTML = `
            <span>${t('modals.workshop.cartHaveHtml', { shards: cart.currentShards })}</span>
            <span>${t('modals.workshop.cartOrderHtml', { count: cart.items.length, cost: cart.totalCost })}</span>
            <span>${t('modals.workshop.cartLeftAfterHtml', { remaining: cart.remaining })}</span>
          `;
        } else {
          const shortBy = Math.abs(cart.remaining);
          const overLine = cart.firstOverBudget;
          const lineRows = cart.items
            .map((it) => {
              if (it.alreadyOwned) {
                return `<div class="ws-cart-line ok">${escapeHtml(t('modals.workshop.cartLineOwned', { line: it.lineNumber, name: it.name }))}</div>`;
              }
              if (it.wentOverHere) {
                const need = Math.max(1, it.cost - Math.max(0, it.shardsBefore));
                return `<div class="ws-cart-line over-trigger">${t('modals.workshop.cartLineOverTriggerHtml', {
                  line: it.lineNumber,
                  name: escapeHtml(it.name),
                  cost: it.cost,
                  had: Math.max(0, it.shardsBefore),
                  need,
                })}</div>`;
              }
              if (it.overBudget) {
                return `<div class="ws-cart-line over-after">${escapeHtml(t('modals.workshop.cartLineOverAfter', { line: it.lineNumber, name: it.name, cost: it.cost }))}</div>`;
              }
              return `<div class="ws-cart-line ok">${escapeHtml(t('modals.workshop.cartLineOk', { line: it.lineNumber, name: it.name, cost: it.cost, left: it.shardsAfter }))}</div>`;
            })
            .join('');
          cartBarEl.className = 'ws-cart-bar over';
          cartBarEl.innerHTML = `
            <div class="ws-cart-summary">
              <span>${t('modals.workshop.cartHaveHtml', { shards: cart.currentShards })}</span>
              <span>${t('modals.workshop.cartOrderHtml', { count: cart.items.length, cost: cart.totalCost })}</span>
              <span>${t('modals.workshop.cartShortByHtml', { shortBy })}${overLine ? t('modals.workshop.cartOverBudgetOnLineHtml', { line: overLine.lineNumber }) : ''}</span>
            </div>
            <div class="ws-cart-lines">${lineRows}</div>
          `;
        }
      }
      renderActiveTabList(cart);
    };

    const wireCatalogClicks = () => {
      catalogEl.querySelectorAll('.catalog-item').forEach((el) => {
        el.addEventListener('click', () => {
          const lockedRealm = el.dataset.lockedRealm;
          if (lockedRealm) {
            audio.playError();
            outputEl.className = 'pip-console error';
            outputEl.innerHTML = `
              <div class="pip-console-header">${escapeHtml(t('modals.workshop.blueprintSealedHeader'))}</div>
              <div class="pip-console-body">${t('modals.workshop.blueprintSealedBodyHtml', { realm: escapeHtml(lockedRealm) })}</div>
            `;
            return;
          }
          activeChallenge = null;
          syncChallengeModeUi();
          const call = el.dataset.call;
          const isStackable = el.dataset.stackable === '1';
          const current = codeEl.value.trim();
          const lines = current ? current.split('\n').filter((l) => l.trim()) : [];
          if (isStackable || !lines.some((l) => normalizeCall(l) === normalizeCall(call))) {
            lines.push(call);
          }
          codeEl.value = lines.join('\n') + '\n';
          codeEl.focus();
          refreshCartAndCatalog();
          audio.playClick();
        });
      });
    };

    this.content.querySelectorAll('[data-spell-call]').forEach((spellBtn) => {
      spellBtn.addEventListener('click', () => {
        activeChallenge = null;
        syncChallengeModeUi();
        const call = spellBtn.dataset.spellCall;
        const current = codeEl.value.trim();
        const lines = current ? current.split('\n').filter((l) => l.trim()) : [];
        lines.push(call);
        codeEl.value = lines.join('\n') + '\n';
        codeEl.focus();
        refreshCartAndCatalog();
        audio.playClick();
      });
    });

    this.content.querySelectorAll('[data-ws-tab]').forEach((tabBtn) => {
      tabBtn.addEventListener('click', () => {
        activeTab = tabBtn.dataset.wsTab;
        this.content.querySelectorAll('[data-ws-tab]').forEach((b) => {
          b.classList.toggle('active', b.dataset.wsTab === activeTab);
        });
        renderActiveTabList(activeChallenge ? null : estimateCart(codeEl.value));
        audio.playClick();
      });
    });

    exitChallengeBtn.addEventListener('click', () => {
      activeChallenge = null;
      syncChallengeModeUi();
      codeEl.value = '';
      refreshCartAndCatalog();
      audio.playClick();
    });

    codeEl.addEventListener('input', refreshCartAndCatalog);
    syncChallengeModeUi();
    refreshCartAndCatalog();

    clearBtn.addEventListener('click', () => {
      codeEl.value = '';
      codeEl.focus();
      refreshCartAndCatalog();
      audio.playClick();
    });

    const runForge = async () => {
      const code = codeEl.value.trim();
      if (!code) return;

      if (activeChallenge) {
        const chal = activeChallenge;
        runBtn.disabled = true;
        runBtn.textContent = t('modals.workshop.checkingBtn');
        audio.playCodeRun();

        const res = await pyRunner.runTrial(code, chal.testCode, false, {
          requiredConstructs: chal.requiredConstructs,
          mockInputs: chal.mockInputs || null,
          unlockedSpells: Array.isArray(workingSave?.unlockedSpells) ? workingSave.unlockedSpells : null,
        });
        runBtn.disabled = false;
        runBtn.textContent = t('modals.workshop.checkChallengeBtn');

        if (res.passed) {
          audio.playSuccess();
          const doneList = workingSave.stats.completedWorkshopChallenges || [];
          const firstTime = !doneList.includes(chal.id);
          if (firstTime) {
            doneList.push(chal.id);
            workingSave.stats.completedWorkshopChallenges = doneList;
            workingSave.byteShards = (Number(workingSave.byteShards) || 0) + (Number(chal.shardReward) || 0);
            shardsPill.textContent = t('modals.workshop.shardsPill', { shards: workingSave.byteShards });
            if (balanceVal) balanceVal.textContent = String(workingSave.byteShards);
            if (onSaveUpdated) {
              onSaveUpdated(workingSave);
            }
          }
          wsGutter.setMarks(new Map());
          renderActiveTabList();
          outputEl.className = 'pip-console success';
          outputEl.innerHTML = `
            <div class="pip-console-header">${escapeHtml(t('modals.workshop.challengeClearedHeader'))}</div>
            <div class="pip-console-body">
              ${
                firstTime
                  ? t('modals.workshop.challengeFirstClearHtml', {
                      shards: chal.shardReward,
                      title: escapeHtml(chal.title),
                    })
                  : t('modals.workshop.challengePracticeClearHtml', { title: escapeHtml(chal.title) })
              }
              ${res.stdout ? `<div class="console-stdout" style="margin-top:6px;">${escapeHtml(t('modals.trial.outputHeading'))}\n${escapeHtml(res.stdout)}</div>` : ''}
            </div>
          `;
        } else {
          if (res.errorLine) {
            const errLn = Number(res.errorLine);
            wsGutter.setMarks(
              new Map([[errLn, { kind: 'hl-error', icon: '⚠️', badge: t('modals.trial.checkThisLine') }]])
            );
            wsGutter.scrollToLine(errLn);
          }
          audio.playError();
          outputEl.className = 'pip-console error';
          outputEl.innerHTML = `
            <div class="pip-console-header">${escapeHtml(t('modals.workshop.pipChallengeClueHeader'))}</div>
            <div class="pip-console-body">${renderSafeMarkdown(res.pipMessage)}</div>
            ${res.stdout ? `<div class="console-stdout">${escapeHtml(t('modals.trial.outputHeading'))}\n${escapeHtml(res.stdout)}</div>` : ''}
          `;
        }
        return;
      }

      const startShards = Number(workingSave.byteShards) || 0;
      runBtn.disabled = true;
      runBtn.textContent = t('modals.workshop.forgingBtn');
      audio.playCodeRun();

      const workshopSaveInput = {
        ...workingSave,
        inventory: {
          arrows: Number(workingSave.stats?.arrows) || 0,
          potions: Number(workingSave.stats?.potions) || 0,
        },
        customItems: Array.isArray(workingSave.stats?.customItems)
          ? [...workingSave.stats.customItems]
          : [],
        ...(hasRealmGate ? { unlockedRealmIds: [...unlockedRealmSet], realmNamesById } : {}),
      };
      const res = await pyRunner.runWorkshop(code, catalog.unlockables || [], workshopSaveInput);
      runBtn.disabled = false;
      runBtn.textContent = t('modals.workshop.runForgeBtn');

      if (res.passed) {
        workingSave.appearance = { ...workingSave.appearance, ...res.appearance };
        workingSave.stats = {
          ...workingSave.stats,
          ...res.stats,
          arrows: Number(res.inventory?.arrows ?? workingSave.stats?.arrows) || 0,
          potions: Number(res.inventory?.potions ?? workingSave.stats?.potions) || 0,
          customItems: Array.isArray(res.customItems)
            ? [...res.customItems]
            : Array.isArray(workingSave.stats?.customItems)
              ? [...workingSave.stats.customItems]
              : [],
          completedWorkshopChallenges: Array.isArray(workingSave.stats?.completedWorkshopChallenges)
            ? [...workingSave.stats.completedWorkshopChallenges]
            : [],
        };
        workingSave.ownedUnlockIds = [...res.ownedUnlockIds];
        workingSave.byteShards = res.byteShards;

        shardsPill.textContent = t('modals.workshop.shardsPill', { shards: workingSave.byteShards });
        if (balanceVal) balanceVal.textContent = String(workingSave.byteShards);
        statsPill.textContent = t('modals.workshop.statsPill', {
          charisma: workingSave.stats.charisma,
          courage: workingSave.stats.courage,
        });
        codeEl.value = '';
        refreshCartAndCatalog();

        audio.playForge();
        outputEl.className = 'pip-console success';
        outputEl.innerHTML = `
          <div class="pip-console-header">${escapeHtml(t('modals.workshop.bramCheersHeader'))}</div>
          <div class="pip-console-body" style="white-space:pre-line;">${escapeHtml(res.stdout.trim() || t('modals.workshop.gearForgedFallback'))}</div>
        `;

        if (onSaveUpdated) {
          onSaveUpdated(workingSave);
        }
      } else {
        audio.playError();
        const shardMatch = String(res.errorMessage || '').match(
          /Not enough Byte Shards for (.+?)! You need (\d+) Shards, but you have (\d+)/i
        );
        if (shardMatch) {
          const itemName = shardMatch[1];
          const neededCost = Number(shardMatch[2]);
          const leftAtFailure = Number(shardMatch[3]);
          const spentEarlier = Math.max(0, startShards - leftAtFailure);
          const missing = Math.max(1, neededCost - leftAtFailure);
          const lineTag = res.errorLine
            ? t('modals.workshop.onLineTagHtml', { line: Number(res.errorLine) })
            : '';
          if (res.errorLine) {
            const errLn = Number(res.errorLine);
            wsGutter.setMarks(
              new Map([[errLn, { kind: 'hl-error', icon: '⚠️', badge: t('modals.workshop.gutterOverBudget', { need: missing }) }]])
            );
            wsGutter.scrollToLine(errLn);
          }
          const deleteTarget = res.errorLine
            ? t('modals.workshop.overBudgetDeleteLine', { line: Number(res.errorLine) })
            : t('modals.workshop.overBudgetDeleteAny');
          outputEl.className = 'pip-console error ws-insufficient-alert';
          outputEl.innerHTML = `
            <div class="pip-console-header">${t('modals.workshop.overBudgetHeaderHtml', { lineTag })}</div>
            <div class="pip-console-body">
              ${
                spentEarlier > 0
                  ? t('modals.workshop.overBudgetSpentEarlierHtml', {
                      startShards,
                      spentEarlier,
                      leftAtFailure,
                      itemName: escapeHtml(itemName),
                      lineTag,
                      neededCost,
                      missing,
                      deleteTarget: escapeHtml(deleteTarget),
                    })
                  : t('modals.workshop.overBudgetFreshHtml', {
                      startShards,
                      itemName: escapeHtml(itemName),
                      lineTag,
                      neededCost,
                      missing,
                    })
              }
            </div>
          `;
        } else {
          if (res.errorLine) {
            const errLn = Number(res.errorLine);
            wsGutter.setMarks(
              new Map([[errLn, { kind: 'hl-error', icon: '⚠️', badge: t('modals.trial.checkThisLine') }]])
            );
            wsGutter.scrollToLine(errLn);
          }
          outputEl.className = 'pip-console error';
          outputEl.innerHTML = `
            <div class="pip-console-header">${escapeHtml(t('modals.workshop.pipForgeClueHeader'))}</div>
            <div class="pip-console-body">${renderSafeMarkdown(res.pipMessage)}</div>
          `;
        }
      }
    };

    runBtn.addEventListener('click', runForge);
    attachCodeEditorKeys(codeEl, runForge);
    this.content.querySelectorAll('[data-close]').forEach((btn) => {
      btn.addEventListener('click', () => this.close());
    });
  }

  // ==================== DRAGON RESCUE MODAL ====================
  openDragonRescueModal({
    realm,
    spriteKey,
    eraKey,
    alreadyRescued,
    bitsText = null,
    isFinalRealm = false,
    onConfirm,
  }) {
    audio.playDragonRescue();
    const dragon = realm.dragon;
    const confirmLabel = alreadyRescued
      ? t('modals.dragonRescue.continueExploring')
      : isFinalRealm
        ? t('modals.dragonRescue.victoryPortalBtn')
        : bitsText
          ? t('modals.dragonRescue.claimBitsPortalBtn', { bitsText })
          : t('modals.dragonRescue.celebratePortalBtn');
    this.open(
      `
      <div class="modal-header">
        <div>
          <h2>${escapeHtml(t('modals.dragonRescue.title', { name: dragon.name }))}</h2>
          <div class="modal-badges">
            <span class="pill pill-gold">${escapeHtml(dragon.title)}</span>
            <span class="pill pill-blue">${escapeHtml(t('modals.boss.elementBadge', { element: dragon.element }))}</span>
            ${bitsText ? `<span class="pill pill-green">✨ ${escapeHtml(bitsText)}</span>` : ''}
          </div>
        </div>
        <button class="btn btn-sm btn-ghost" data-close aria-label="${escapeHtml(t('common.close'))}">✕</button>
      </div>

      <div class="dragon-rescue-banner">
        <canvas id="dragon-rescue-canvas" width="72" height="72" class="pixel-canvas dragon-rescue-canvas"></canvas>
        <p class="dialogue-text">"${escapeHtml(dragon.rescueDialogue)}"</p>
      </div>

      <div class="upgrade-callout">
        ✨ ${escapeHtml(realm.miniVisualUpgrade)}
      </div>

      <p class="muted-text">${escapeHtml(realm.storyOutro)}</p>

      <div class="modal-footer">
        <button id="btn-dragon-continue" class="btn btn-primary btn-lg">
          ${escapeHtml(confirmLabel)}
        </button>
      </div>
      `,
      'modal-compact'
    );

    const canvas = this.content.querySelector('#dragon-rescue-canvas');
    if (canvas) {
      const is64 = eraKey === '64bit';
      if (is64) {
        canvas.width = 128;
        canvas.height = 128;
        canvas.classList.remove('pixel-canvas');
      }
      let tick = 0;
      const drawDragon = () => {
        const ctx = canvas.getContext('2d');
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.imageSmoothingEnabled = is64;
        this.sprites.drawPortraitBackdrop(ctx, canvas.width, canvas.height, eraKey, 'dragon');
        const scale = is64 ? 2 : 1;
        const pad = is64 ? 10 * scale : 10;
        const bob = Math.round(Math.sin(tick * 0.45) * 3 * scale);
        this.sprites.drawNpc(ctx, spriteKey, eraKey, pad, pad + bob, canvas.width - pad * 2, canvas.height - pad * 2);
        tick += 1;
      };
      drawDragon();
      const iv = setInterval(drawDragon, 140);
      this.addCleanup(() => clearInterval(iv));
    }

    const done = () => {
      this.close();
      if (onConfirm) onConfirm();
    };
    this.content.querySelector('#btn-dragon-continue')?.addEventListener('click', done);
    this.content.querySelectorAll('[data-close]').forEach((btn) => {
      btn.addEventListener('click', done);
    });
  }

  // ==================== 64-BIT VICTORY / HALL OF FAME MODAL ====================
  openVictoryHallOfFameModal({
    save,
    stats,
    cutscenes = [],
    eras = [],
    onReplayCutscene,
    onOpenWorkshop,
    onTravelRealm,
  }) {
    audio.playDragonRescue();
    const heroName = save?.heroName || t('common.codeTamerFallback');
    const shards = Number(save?.byteShards) || 0;
    const dirs = ['down', 'right', 'up', 'left'];
    let dirIdx = 0;
    let frame = 0;

    const cutsceneOpts = cutscenes
      .map((cs) => `<option value="${escapeHtml(cs.id)}">${escapeHtml(cs.label)}</option>`)
      .join('');
    const realmGroups = eras
      .map((era) => {
        const opts = (era.realms || [])
          .map(
            (r) =>
              `<option value="${escapeHtml(r.id)}" ${r.id === save?.realmId ? 'selected' : ''}>${escapeHtml(t('modals.hallOfFame.realmOption', { num: Number(r.number) || 0, name: r.name }))}</option>`
          )
          .join('');
        return `<optgroup label="${escapeHtml(era.name)}">${opts}</optgroup>`;
      })
      .join('');

    this.open(
      `
      <div class="modal-header">
        <div>
          <h2>${escapeHtml(t('modals.hallOfFame.title'))}</h2>
          <div class="modal-badges">
            <span class="pill pill-gold">${escapeHtml(t('modals.hallOfFame.championBadge'))}</span>
            <span class="pill pill-green">🧙 ${escapeHtml(heroName)}</span>
            <span class="pill pill-blue">${escapeHtml(t('modals.workshop.shardsPill', { shards }))}</span>
          </div>
        </div>
        <button class="btn btn-sm btn-ghost" data-close aria-label="${escapeHtml(t('common.close'))}">✕</button>
      </div>

      <div class="hof-hero-row">
        <div class="preview-stage" style="padding:8px; min-width:210px;">
          <canvas id="hof-preview-canvas" width="320" height="208" style="width:200px; height:130px;"></canvas>
          <div class="preview-controls">
            <button id="hof-turn-btn" type="button" class="btn btn-sm btn-ghost">${escapeHtml(t('modals.workshop.turnHeroBtn'))}</button>
          </div>
        </div>
        <div style="flex:1; min-width:220px; display:flex; flex-direction:column; gap:8px;">
          <h3 style="margin:0; color:var(--accent-gold);">${escapeHtml(t('modals.hallOfFame.congratsHeading', { heroName }))}</h3>
          <p class="dialogue-text" style="margin:0;">
            ${escapeHtml(t('modals.hallOfFame.journeyBody'))}
          </p>
          <p class="muted-text" style="margin:0;">
            ${escapeHtml(t('modals.hallOfFame.keepExploringBody'))}
          </p>
        </div>
      </div>

      <div class="hof-stats-grid">
        <div class="hof-stat-card">
          <div class="hof-stat-value">🐉 ${stats.rescuedDragonsCount}/${stats.totalDragons}</div>
          <div class="hof-stat-label">${escapeHtml(t('modals.hallOfFame.statDragons'))}</div>
        </div>
        <div class="hof-stat-card">
          <div class="hof-stat-value">✨ ${stats.restoredBitsCount}/64</div>
          <div class="hof-stat-label">${escapeHtml(t('modals.hallOfFame.statBits'))}</div>
        </div>
        <div class="hof-stat-card">
          <div class="hof-stat-value">★ ${stats.solvedCoreTrials}/${stats.totalCoreTrials}</div>
          <div class="hof-stat-label">${escapeHtml(t('modals.hallOfFame.statCoreTrials'))}</div>
        </div>
        <div class="hof-stat-card">
          <div class="hof-stat-value">✦ ${stats.totalSecrets}</div>
          <div class="hof-stat-label">${escapeHtml(t('modals.hallOfFame.statSecrets', { bonus: stats.solvedBonusCount, eggs: stats.foundEggsCount }))}</div>
        </div>
      </div>

      <div class="hof-controls-grid">
        <div class="hof-control-box">
          <strong style="font-size:13.5px;">${escapeHtml(t('modals.hallOfFame.replayHeading'))}</strong>
          <select id="hof-cutscene-select" class="forge-text-input" aria-label="${escapeHtml(t('modals.hallOfFame.replaySelectAria'))}">
            ${cutsceneOpts}
          </select>
          <button id="btn-hof-replay" type="button" class="btn btn-sky btn-sm">${escapeHtml(t('modals.hallOfFame.watchSceneBtn'))}</button>
        </div>

        <div class="hof-control-box">
          <strong style="font-size:13.5px;">${escapeHtml(t('modals.hallOfFame.exploreHeading'))}</strong>
          <select id="hof-realm-select" class="forge-text-input" aria-label="${escapeHtml(t('modals.hallOfFame.realmSelectAria'))}">
            ${realmGroups}
          </select>
          <button id="btn-hof-travel" type="button" class="btn btn-primary btn-sm">${escapeHtml(t('modals.hallOfFame.travelRealmBtn'))}</button>
        </div>
      </div>

      <div class="modal-footer">
        <button id="btn-hof-workshop" type="button" class="btn btn-gold">${escapeHtml(t('modals.hallOfFame.visitWorkshopBtn'))}</button>
        <button type="button" class="btn btn-primary" data-close>${escapeHtml(t('modals.hallOfFame.keepExploringBtn'))}</button>
      </div>
      `,
      'modal-wide'
    );

    const canvas = this.content.querySelector('#hof-preview-canvas');
    if (canvas && this.sprites) {
      const draw = () => {
        this.sprites.drawHeroAndPipPreview(canvas, save?.appearance || {}, '64bit', dirs[dirIdx], frame);
        frame += 1;
      };
      draw();
      const iv = setInterval(draw, 220);
      this.addCleanup(() => clearInterval(iv));
    }

    this.content.querySelector('#hof-turn-btn')?.addEventListener('click', () => {
      dirIdx = (dirIdx + 1) % dirs.length;
      audio.playClick();
    });

    this.content.querySelector('#btn-hof-replay')?.addEventListener('click', () => {
      const csId = this.content.querySelector('#hof-cutscene-select')?.value;
      if (!csId) return;
      audio.playClick();
      this.close();
      if (onReplayCutscene) onReplayCutscene(csId);
    });

    this.content.querySelector('#btn-hof-travel')?.addEventListener('click', () => {
      const realmId = this.content.querySelector('#hof-realm-select')?.value;
      if (!realmId) return;
      audio.playPortal();
      this.close();
      if (onTravelRealm) onTravelRealm(realmId);
    });

    this.content.querySelector('#btn-hof-workshop')?.addEventListener('click', () => {
      audio.playClick();
      this.close();
      if (onOpenWorkshop) onOpenWorkshop();
    });

    this.content.querySelectorAll('[data-close]').forEach((btn) => {
      btn.addEventListener('click', () => this.close());
    });
  }

  // ==================== HERO CODE DISPLAY MODAL ====================
  openHeroCodeDisplayModal({ heroName, heroCode, parentLinkToken = '', title, subtitle, onPollLinked }) {
    audio.playSuccess();
    const displayHeroName = heroName || t('common.heroFallback');
    const linkUrl = parentLinkToken
      ? `${window.location.origin}/console?link=${encodeURIComponent(parentLinkToken)}`
      : '';
    let qrSvg = '';
    if (linkUrl) {
      try {
        qrSvg = renderQrSvg(linkUrl, {
          size: 168,
          quietZone: 4,
          label: t('modals.heroCode.qrLabel', { heroName: displayHeroName }),
        });
      } catch {
        qrSvg = '';
      }
    }

    this.open(
      `
      <div class="modal-header">
        <div>
          <h2>${escapeHtml(title || t('modals.heroCode.defaultTitle'))}</h2>
          <div class="modal-badges">
            <span class="pill pill-gold">🧙 ${escapeHtml(displayHeroName)}</span>
            <span class="pill pill-green">${escapeHtml(t('modals.heroCode.cloudSaveActiveBadge'))}</span>
          </div>
        </div>
        <button class="btn btn-sm btn-ghost" data-close aria-label="${escapeHtml(t('common.close'))}">✕</button>
      </div>

      <div class="hero-code-zones">
        <div class="hero-code-box">
          <div class="hero-code-zone-label">${escapeHtml(t('modals.heroCode.forYouLabel'))}</div>
          <div id="hero-code-value" class="hero-code-display"></div>
          <button id="btn-copy-hero-code" type="button" class="btn btn-gold">${escapeHtml(t('modals.heroCode.copyCodeBtn'))}</button>
          <p class="muted-text" style="margin:0; font-size:12.5px;">
            ${escapeHtml(subtitle || t('modals.heroCode.defaultSubtitle'))}
          </p>
        </div>

        ${
          linkUrl
            ? `
            <div id="hero-code-parent-zone" class="parent-link-zone">
              <div class="hero-code-zone-label">${escapeHtml(t('modals.heroCode.backupTrackLabel'))}</div>
              <h3>${escapeHtml(t('modals.heroCode.scanToLinkHeading'))}</h3>
              <p class="muted-text" style="margin:0; font-size:12.5px;">
                ${escapeHtml(t('modals.heroCode.scanToLinkBody'))}
              </p>
              ${qrSvg ? `<div class="qr-card">${qrSvg}</div>` : ''}
              <a href="${escapeHtml(linkUrl)}" class="parent-same-device-link">
                ${escapeHtml(t('modals.heroCode.sameDeviceLink'))}
              </a>
            </div>
            `
            : ''
        }
      </div>

      <p class="muted-text" style="margin-top:6px; font-size:12.5px;">
        ${t('modals.heroCode.linkLaterHtml')}
      </p>

      <div class="modal-footer">
        <button class="btn btn-primary" data-close>${escapeHtml(t('modals.heroCode.savedKeepPlayingBtn'))}</button>
      </div>
      `,
      'modal-compact',
      { allowBackdropClose: false }
    );

    const codeEl = this.content.querySelector('#hero-code-value');
    if (codeEl) codeEl.textContent = String(heroCode || '');

    const copyBtn = this.content.querySelector('#btn-copy-hero-code');
    copyBtn?.addEventListener('click', async () => {
      audio.playClick();
      const text = String(heroCode || '');
      try {
        await navigator.clipboard.writeText(text);
        copyBtn.textContent = t('modals.heroCode.copiedBtn');
      } catch {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        try {
          document.execCommand('copy');
          copyBtn.textContent = t('modals.heroCode.copiedBtn');
        } catch {
          copyBtn.textContent = t('modals.heroCode.selectCopyFallback');
        }
        ta.remove();
      }
    });

    if (linkUrl && typeof onPollLinked === 'function') {
      const iv = setInterval(async () => {
        try {
          const linked = await onPollLinked();
          if (linked) {
            clearInterval(iv);
            audio.playSuccess();
            const zone = this.content.querySelector('#hero-code-parent-zone');
            if (zone) {
              zone.classList.add('linked');
              zone.innerHTML = `
                <div class="pill pill-green">${escapeHtml(t('modals.heroCode.linkedBadge'))}</div>
                <h3>${escapeHtml(t('modals.heroCode.connectedHeading', { heroName: heroName || t('modals.heroCode.yourHeroCap') }))}</h3>
                <p class="muted-text" style="margin:0; font-size:12.5px;">
                  ${escapeHtml(t('modals.heroCode.connectedBody'))}
                </p>
              `;
            }
          }
        } catch {
          // ignore transient poll errors
        }
      }, 3000);
      this.addCleanup(() => clearInterval(iv));
    }

    this.content.querySelectorAll('[data-close]').forEach((btn) => {
      btn.addEventListener('click', () => this.close());
    });
  }

  // ==================== LINK TO PARENT LATER MODAL ====================
  openLinkToParentModal({ heroName, parentLinkToken, expiresInSeconds = 900, onPollLinked }) {
    audio.playClick();
    const displayHeroName = heroName || t('common.heroFallback');
    const linkUrl = `${window.location.origin}/console?link=${encodeURIComponent(parentLinkToken || '')}`;
    let qrSvg = '';
    try {
      qrSvg = renderQrSvg(linkUrl, {
        size: 184,
        quietZone: 4,
        label: t('modals.heroCode.qrLabel', { heroName: displayHeroName }),
      });
    } catch {
      qrSvg = '';
    }
    const mins = Math.max(1, Math.round((Number(expiresInSeconds) || 900) / 60));
    const validLabel =
      mins === 1
        ? t('modals.linkParent.validForOne')
        : t('modals.linkParent.validForMany', { mins });

    this.open(
      `
      <div class="modal-header">
        <div>
          <h2>${escapeHtml(t('modals.linkParent.title', { heroName: displayHeroName }))}</h2>
          <div class="modal-badges">
            <span class="pill pill-blue">${escapeHtml(validLabel)}</span>
          </div>
        </div>
        <button class="btn btn-sm btn-ghost" data-close aria-label="${escapeHtml(t('common.close'))}">✕</button>
      </div>

      <div id="link-parent-zone" class="parent-link-zone">
        <h3>${escapeHtml(t('modals.linkParent.scanHeading'))}</h3>
        <p class="muted-text" style="margin:0; font-size:13px;">
          ${escapeHtml(t('modals.linkParent.scanBody'))}
        </p>
        ${qrSvg ? `<div class="qr-card">${qrSvg}</div>` : ''}
        <div style="display:flex; gap:8px; flex-wrap:wrap; justify-content:center; margin-top:4px;">
          <button id="btn-copy-parent-link" type="button" class="btn btn-sm btn-gold">${escapeHtml(t('modals.linkParent.copyLinkBtn'))}</button>
          <a href="${escapeHtml(linkUrl)}" class="btn btn-sm btn-ghost">${escapeHtml(t('modals.linkParent.openOnDeviceBtn'))}</a>
        </div>
      </div>

      <div class="modal-footer">
        <button class="btn btn-primary" data-close>${escapeHtml(t('common.done'))}</button>
      </div>
      `,
      'modal-compact'
    );

    const copyBtn = this.content.querySelector('#btn-copy-parent-link');
    copyBtn?.addEventListener('click', async () => {
      audio.playClick();
      try {
        await navigator.clipboard.writeText(linkUrl);
        copyBtn.textContent = t('modals.linkParent.linkCopiedBtn');
      } catch {
        const ta = document.createElement('textarea');
        ta.value = linkUrl;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        try {
          document.execCommand('copy');
          copyBtn.textContent = t('modals.linkParent.linkCopiedBtn');
        } catch {
          copyBtn.textContent = t('modals.linkParent.copyFailedBtn');
        }
        ta.remove();
      }
    });

    if (typeof onPollLinked === 'function') {
      const iv = setInterval(async () => {
        try {
          const linked = await onPollLinked();
          if (linked) {
            clearInterval(iv);
            audio.playSuccess();
            const zone = this.content.querySelector('#link-parent-zone');
            if (zone) {
              zone.classList.add('linked');
              zone.innerHTML = `
                <div class="pill pill-green" style="font-size:13px;">${escapeHtml(t('modals.heroCode.linkedBadge'))}</div>
                <h3>${escapeHtml(t('modals.linkParent.nowConnectedHeading', { heroName: heroName || t('modals.heroCode.yourHeroCap') }))}</h3>
                <p class="muted-text" style="margin:0; font-size:13px;">
                  ${escapeHtml(t('modals.linkParent.nowConnectedBody'))}
                </p>
              `;
            }
          }
        } catch {
          // ignore transient poll errors
        }
      }, 3000);
      this.addCleanup(() => clearInterval(iv));
    }

    this.content.querySelectorAll('[data-close]').forEach((btn) => {
      btn.addEventListener('click', () => this.close());
    });
  }

  // ==================== ENTER HERO CODE MODAL ====================
  openEnterHeroCodeModal({ onRedeem }) {
    audio.playClick();
    this.open(
      `
      <div class="modal-header">
        <div>
          <h2>${escapeHtml(t('modals.enterCode.title'))}</h2>
          <div class="modal-badges">
            <span class="pill pill-blue">${escapeHtml(t('modals.enterCode.badge'))}</span>
          </div>
        </div>
        <button class="btn btn-sm btn-ghost" data-close aria-label="${escapeHtml(t('common.close'))}">✕</button>
      </div>

      <p class="dialogue-text">
        ${escapeHtml(t('modals.enterCode.prompt'))}
      </p>

      <div style="display:flex; flex-direction:column; gap:10px;">
        <input
          id="input-hero-code"
          type="text"
          class="hero-code-input"
          placeholder="${escapeHtml(t('modals.enterCode.placeholder'))}"
          autocomplete="off"
          autocapitalize="characters"
          spellcheck="false"
          maxlength="40"
        />
        <div class="hero-code-hint">${escapeHtml(t('modals.enterCode.hint'))}</div>
        <div id="hero-code-error" class="forge-error hidden"></div>
      </div>

      <div class="modal-footer">
        <button type="button" class="btn btn-ghost" data-close>${escapeHtml(t('common.cancel'))}</button>
        <button id="btn-submit-hero-code" type="button" class="btn btn-primary">${escapeHtml(t('modals.enterCode.loadHeroBtn'))}</button>
      </div>
      `,
      'modal-compact'
    );

    const inputEl = this.content.querySelector('#input-hero-code');
    const errEl = this.content.querySelector('#hero-code-error');
    const submitBtn = this.content.querySelector('#btn-submit-hero-code');

    const submit = async () => {
      const code = String(inputEl?.value || '').trim().toUpperCase();
      if (!code) {
        if (errEl) {
          errEl.textContent = t('modals.enterCode.emptyError');
          errEl.classList.remove('hidden');
        }
        audio.playError();
        return;
      }
      if (errEl) errEl.classList.add('hidden');
      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.textContent = t('modals.enterCode.loadingHeroBtn');
      }
      try {
        await onRedeem(code);
        this.close();
      } catch (err) {
        audio.playError();
        if (errEl) {
          errEl.textContent = err?.detail || err?.message || t('modals.enterCode.redeemError');
          errEl.classList.remove('hidden');
        }
        if (submitBtn) {
          submitBtn.disabled = false;
          submitBtn.textContent = t('modals.enterCode.loadHeroBtn');
        }
      }
    };

    submitBtn?.addEventListener('click', submit);
    inputEl?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        submit();
      }
    });
    this.content.querySelectorAll('[data-close]').forEach((btn) => {
      btn.addEventListener('click', () => this.close());
    });
    setTimeout(() => inputEl?.focus(), 30);
  }

  // ==================== HERO SESSION EXPIRED MODAL ====================
  openHeroSessionExpiredModal({ heroName, onEnterHeroCode }) {
    audio.playError();
    this.open(
      `
      <div class="modal-header">
        <div>
          <h2>${escapeHtml(t('modals.sessionExpired.title'))}</h2>
          <div class="modal-badges">
            <span class="pill pill-gold">${escapeHtml(t('modals.sessionExpired.badge'))}</span>
          </div>
        </div>
        <button class="btn btn-sm btn-ghost" data-close aria-label="${escapeHtml(t('common.close'))}">✕</button>
      </div>

      <p class="dialogue-text">
        ${t('modals.sessionExpired.bodyHtml', { heroName: escapeHtml(heroName || t('modals.heroCode.yourHeroLower')) })}
      </p>
      <p class="muted-text">
        ${escapeHtml(t('modals.sessionExpired.subtext'))}
      </p>

      <div class="modal-footer">
        <button type="button" class="btn btn-ghost" data-close>${escapeHtml(t('modals.sessionExpired.keepLocalBtn'))}</button>
        <button id="btn-expired-enter-code" type="button" class="btn btn-sky">${escapeHtml(t('modals.enterCode.title'))}</button>
      </div>
      `,
      'modal-compact'
    );

    this.content.querySelector('#btn-expired-enter-code')?.addEventListener('click', () => {
      this.close();
      if (onEnterHeroCode) onEnterHeroCode();
    });
    this.content.querySelectorAll('[data-close]').forEach((btn) => {
      btn.addEventListener('click', () => this.close());
    });
  }

  // ==================== PAUSE / GAME MENU MODAL ====================
  openGameMenuModal(opts) {
    const {
      save,
      realm,
      eraLabel,
      isGuestCloudflare = false,
      musicEnabled = true,
      muted = false,
      onOpenWorkshop,
      onSaveNow,
      onReturnToTitle,
      onToggleMusic,
      onToggleMute,
      onGetHeroCode,
    } = opts || {};

    let curMusicEnabled = musicEnabled;
    let curMuted = muted;

    const heroName = save?.heroName || t('common.codeTamerFallback');
    const realmName = realm?.name || save?.realmId || t('modals.gameMenu.defaultRealmName');
    const shards = Number(save?.byteShards) || 0;
    const dragons = Array.isArray(save?.rescuedDragons) ? save.rescuedDragons.length : 0;

    this.open(
      `
      <div class="modal-header">
        <div>
          <h2>${escapeHtml(t('modals.gameMenu.title'))}</h2>
          <div class="modal-badges">
            <span class="pill pill-blue">${escapeHtml(eraLabel || t('modals.gameMenu.defaultEraLabel'))}</span>
            <span class="pill pill-muted">${escapeHtml(realmName)}</span>
          </div>
        </div>
        <button class="btn btn-sm btn-ghost" data-close aria-label="${escapeHtml(t('modals.gameMenu.closeAria'))}">✕</button>
      </div>

      <div class="game-menu-summary">
        <div class="game-menu-hero-name">${escapeHtml(heroName)}</div>
        <div class="game-menu-stats">
          <span>${escapeHtml(t('modals.gameMenu.shardsStat', { shards }))}</span>
          <span>·</span>
          <span>${escapeHtml(t('modals.gameMenu.dragonsStat', { dragons }))}</span>
        </div>
      </div>

      <div class="game-menu-actions">
        <button id="btn-menu-resume" type="button" class="btn btn-primary btn-lg" data-close>
          ${escapeHtml(t('modals.gameMenu.resumeBtn'))}
        </button>
        <button id="btn-menu-workshop" type="button" class="btn btn-gold">
          ${escapeHtml(t('modals.gameMenu.workshopBtn'))}
        </button>
        ${
          isGuestCloudflare
            ? `<button id="btn-menu-hero-code" type="button" class="btn btn-sky">${escapeHtml(t('modals.gameMenu.heroCodeBtn'))}</button>`
            : ''
        }
        <button id="btn-menu-save" type="button" class="btn btn-ghost">
          ${escapeHtml(t('modals.gameMenu.saveNowBtn'))}
        </button>
        <button id="btn-menu-title" type="button" class="btn btn-ghost game-menu-title-btn">
          ${escapeHtml(t('modals.gameMenu.returnTitleBtn'))}
        </button>
      </div>

      <div class="game-menu-settings">
        <button id="btn-menu-music" type="button" class="btn btn-sm btn-ghost">
          ${escapeHtml(curMusicEnabled ? t('common.musicOn') : t('common.musicOff'))}
        </button>
        <button id="btn-menu-mute" type="button" class="btn btn-sm btn-ghost">
          ${escapeHtml(curMuted ? t('common.sfxOff') : t('common.sfxOn'))}
        </button>
      </div>

      <div class="game-menu-settings game-menu-lang-row">
        <label for="menu-lang-select" class="muted-text" style="margin:0; font-size:13px;">🌐 ${escapeHtml(t('lang.label'))}</label>
        <select id="menu-lang-select" class="lang-select" aria-label="${escapeHtml(t('lang.ariaLabel'))}"></select>
      </div>
      `,
      'modal-compact'
    );

    const menuLangSelect = this.content.querySelector('#menu-lang-select');
    if (menuLangSelect) {
      populateLocaleSelect(menuLangSelect);
    }

    const offLocale = onLocaleChange(() => {
      this.openGameMenuModal({
        ...opts,
        musicEnabled: curMusicEnabled,
        muted: curMuted,
      });
    });
    this.addCleanup(offLocale);

    this.content.querySelector('#btn-menu-workshop')?.addEventListener('click', () => {
      audio.playClick();
      this.close();
      if (onOpenWorkshop) onOpenWorkshop();
    });

    this.content.querySelector('#btn-menu-hero-code')?.addEventListener('click', () => {
      audio.playClick();
      this.close();
      if (onGetHeroCode) onGetHeroCode();
    });

    this.content.querySelector('#btn-menu-save')?.addEventListener('click', async () => {
      audio.playClick();
      const btn = this.content.querySelector('#btn-menu-save');
      if (btn) {
        btn.disabled = true;
        btn.textContent = t('modals.gameMenu.savingBtn');
      }
      try {
        if (onSaveNow) await onSaveNow();
      } finally {
        if (btn && btn.isConnected) {
          btn.disabled = false;
          btn.textContent = t('modals.gameMenu.progressSavedBtn');
        }
      }
    });

    this.content.querySelector('#btn-menu-title')?.addEventListener('click', async () => {
      audio.playClick();
      const btn = this.content.querySelector('#btn-menu-title');
      if (btn) {
        btn.disabled = true;
        btn.textContent = t('common.saving');
      }
      this.close();
      if (onReturnToTitle) await onReturnToTitle();
    });

    this.content.querySelector('#btn-menu-music')?.addEventListener('click', () => {
      const nextOn = onToggleMusic ? onToggleMusic() : music.isEnabled();
      curMusicEnabled = nextOn;
      const btn = this.content.querySelector('#btn-menu-music');
      if (btn) btn.textContent = nextOn ? t('common.musicOn') : t('common.musicOff');
    });

    this.content.querySelector('#btn-menu-mute')?.addEventListener('click', () => {
      const nextMuted = onToggleMute ? onToggleMute() : audio.isMuted();
      curMuted = nextMuted;
      const btn = this.content.querySelector('#btn-menu-mute');
      if (btn) btn.textContent = nextMuted ? t('common.sfxOff') : t('common.sfxOn');
    });

    this.content.querySelectorAll('[data-close]').forEach((btn) => {
      btn.addEventListener('click', () => {
        audio.playClick();
        this.close();
      });
    });
  }

  // ==================== STYLED CONFIRMATION MODAL ====================
  confirmDialog({
    title = t('modals.confirm.defaultTitle'),
    badge = '',
    message = '',
    subtext = '',
    confirmLabel = t('modals.confirm.defaultConfirm'),
    confirmClass = 'btn-primary',
    cancelLabel = t('common.cancel'),
  } = {}) {
    return new Promise((resolve) => {
      let settled = false;
      const finish = (val) => {
        if (settled) return;
        settled = true;
        resolve(Boolean(val));
      };

      this.open(
        `
        <div class="modal-header">
          <div>
            <h2>${escapeHtml(title)}</h2>
            ${badge ? `<div class="modal-badges"><span class="pill pill-gold">${escapeHtml(badge)}</span></div>` : ''}
          </div>
          <button type="button" class="btn btn-sm btn-ghost" data-cancel aria-label="${escapeHtml(t('common.close'))}">✕</button>
        </div>
        ${message ? `<p class="dialogue-text">${escapeHtml(message)}</p>` : ''}
        ${subtext ? `<p class="muted-text" style="margin-top:0;">${escapeHtml(subtext)}</p>` : ''}
        <div class="modal-footer">
          <button type="button" class="btn btn-ghost" data-cancel>${escapeHtml(cancelLabel)}</button>
          <button id="btn-confirm-ok" type="button" class="btn ${escapeHtml(confirmClass)}">${escapeHtml(confirmLabel)}</button>
        </div>
        `,
        'modal-compact'
      );

      this.addCleanup(() => finish(false));

      this.content.querySelector('#btn-confirm-ok')?.addEventListener('click', () => {
        audio.playClick();
        finish(true);
        this.close();
      });
      this.content.querySelectorAll('[data-cancel]').forEach((btn) => {
        btn.addEventListener('click', () => {
          audio.playClick();
          finish(false);
          this.close();
        });
      });
    });
  }

  // ==================== SCAN-TO-PLAY CONFIRMATION MODAL ====================
  openPlayLinkConfirmModal({ heroName, currentHeroName = '', onConfirm }) {
    audio.playClick();
    const displayHeroName = heroName || t('common.heroFallback');
    const isSwitching = Boolean(currentHeroName && currentHeroName !== heroName);
    this.open(
      `
      <div class="modal-header">
        <div>
          <h2>${escapeHtml(isSwitching ? t('modals.playLink.switchTitle') : t('modals.playLink.readyTitle'))}</h2>
          <div class="modal-badges">
            <span class="pill pill-gold">🧙 ${escapeHtml(displayHeroName)}</span>
          </div>
        </div>
        <button type="button" class="btn btn-sm btn-ghost" data-close aria-label="${escapeHtml(t('common.close'))}">✕</button>
      </div>

      <p class="dialogue-text">
        ${
          isSwitching
            ? t('modals.playLink.switchBodyHtml', {
                currentHero: escapeHtml(currentHeroName),
                heroName: escapeHtml(displayHeroName),
              })
            : t('modals.playLink.readyBodyHtml', { heroName: escapeHtml(displayHeroName) })
        }
      </p>
      <p class="muted-text" style="margin-top:0;">
        ${escapeHtml(
          isSwitching
            ? t('modals.playLink.switchSubtext', { currentHero: currentHeroName })
            : t('modals.playLink.readySubtext')
        )}
      </p>
      <div id="play-link-error" class="forge-error hidden"></div>

      <div class="modal-footer">
        <button type="button" class="btn btn-ghost" data-close>${escapeHtml(t('common.cancel'))}</button>
        <button id="btn-confirm-play-link" type="button" class="btn btn-primary">
          ${escapeHtml(isSwitching ? t('modals.playLink.switchBtn') : t('modals.playLink.playNowBtn'))}
        </button>
      </div>
      `,
      'modal-compact'
    );

    const confirmBtn = this.content.querySelector('#btn-confirm-play-link');
    const errEl = this.content.querySelector('#play-link-error');
    confirmBtn?.addEventListener('click', async () => {
      audio.playClick();
      if (errEl) errEl.classList.add('hidden');
      confirmBtn.disabled = true;
      confirmBtn.textContent = t('modals.enterCode.loadingHeroBtn');
      try {
        if (onConfirm) await onConfirm();
        this.close();
      } catch (err) {
        audio.playError();
        if (errEl) {
          errEl.textContent = err?.detail || err?.message || t('modals.playLink.loadError');
          errEl.classList.remove('hidden');
        }
        confirmBtn.disabled = false;
        confirmBtn.textContent = isSwitching ? t('modals.playLink.switchBtn') : t('modals.playLink.playNowBtn');
      }
    });

    this.content.querySelectorAll('[data-close]').forEach((btn) => {
      btn.addEventListener('click', () => this.close());
    });
  }

  // ==================== SCAN-TO-PLAY EXPIRED / INVALID MODAL ====================
  openPlayLinkInvalidModal({ message, onEnterHeroCode }) {
    audio.playError();
    this.open(
      `
      <div class="modal-header">
        <div>
          <h2>${escapeHtml(t('modals.playLinkInvalid.title'))}</h2>
          <div class="modal-badges">
            <span class="pill pill-rose">${escapeHtml(t('modals.playLinkInvalid.badge'))}</span>
          </div>
        </div>
        <button type="button" class="btn btn-sm btn-ghost" data-close aria-label="${escapeHtml(t('common.close'))}">✕</button>
      </div>

      <p class="dialogue-text">
        ${escapeHtml(message || t('modals.playLinkInvalid.defaultMessage'))}
      </p>
      <p class="muted-text" style="margin-top:0;">
        ${escapeHtml(t('modals.playLinkInvalid.subtext'))}
      </p>

      <div class="modal-footer">
        <button type="button" class="btn btn-ghost" data-close>${escapeHtml(t('common.close'))}</button>
        <button id="btn-invalid-enter-code" type="button" class="btn btn-sky">${escapeHtml(t('modals.playLinkInvalid.enterCodeBtn'))}</button>
      </div>
      `,
      'modal-compact'
    );

    this.content.querySelector('#btn-invalid-enter-code')?.addEventListener('click', () => {
      this.close();
      if (onEnterHeroCode) onEnterHeroCode();
    });
    this.content.querySelectorAll('[data-close]').forEach((btn) => {
      btn.addEventListener('click', () => this.close());
    });
  }

  // ==================== RENAME HERO MODAL ====================
  openRenameHeroModal({ currentName, onRename }) {
    audio.playClick();
    const initialName = String(currentName || '').trim();
    this.open(
      `
      <div class="modal-header">
        <div>
          <h2>${escapeHtml(t('modals.rename.title'))}</h2>
          <div class="modal-badges">
            <span class="pill pill-blue">${escapeHtml(t('modals.rename.charRangeBadge'))}</span>
          </div>
        </div>
        <button class="btn btn-sm btn-ghost" data-close aria-label="${escapeHtml(t('common.close'))}">✕</button>
      </div>

      <p class="dialogue-text">
        ${t('modals.rename.promptHtml', { heroName: escapeHtml(initialName || t('modals.heroCode.yourHeroLower')) })}
      </p>

      <div style="display:flex; flex-direction:column; gap:10px;">
        <input
          id="input-rename-hero"
          type="text"
          class="forge-text-input"
          value="${escapeHtml(initialName)}"
          placeholder="${escapeHtml(t('modals.rename.placeholder'))}"
          autocomplete="off"
          minlength="2"
          maxlength="16"
        />
        <div id="rename-hero-error" class="forge-error hidden"></div>
      </div>

      <div class="modal-footer">
        <button type="button" class="btn btn-ghost" data-close>${escapeHtml(t('common.cancel'))}</button>
        <button id="btn-submit-rename-hero" type="button" class="btn btn-primary">${escapeHtml(t('modals.rename.saveNameBtn'))}</button>
      </div>
      `,
      'modal-compact'
    );

    const inputEl = this.content.querySelector('#input-rename-hero');
    const errEl = this.content.querySelector('#rename-hero-error');
    const submitBtn = this.content.querySelector('#btn-submit-rename-hero');

    const submit = async () => {
      const nextName = String(inputEl?.value || '').trim();
      const charCount = Array.from(nextName).length;
      if (charCount < 2 || charCount > 16) {
        if (errEl) {
          errEl.textContent = t('modals.rename.lengthError');
          errEl.classList.remove('hidden');
        }
        audio.playError();
        return;
      }
      if (nextName === initialName) {
        this.close();
        return;
      }
      if (errEl) errEl.classList.add('hidden');
      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.textContent = t('common.saving');
      }
      try {
        await onRename(nextName);
        this.close();
      } catch (err) {
        audio.playError();
        if (errEl) {
          errEl.textContent = err?.detail || err?.message || t('modals.rename.renameError');
          errEl.classList.remove('hidden');
        }
        if (submitBtn) {
          submitBtn.disabled = false;
          submitBtn.textContent = t('modals.rename.saveNameBtn');
        }
      }
    };

    submitBtn?.addEventListener('click', submit);
    inputEl?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        submit();
      }
    });
    this.content.querySelectorAll('[data-close]').forEach((btn) => {
      btn.addEventListener('click', () => this.close());
    });
    setTimeout(() => {
      inputEl?.focus();
      inputEl?.select();
    }, 30);
  }
}
