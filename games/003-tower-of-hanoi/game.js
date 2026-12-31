import { initSiteShell } from '../../shared/js/shell.js';
import { settingsStore } from '../../shared/js/settings.js';
import { createTranslator } from '../../shared/js/i18n.js';
import { storage, gameStorageKey } from '../../shared/js/storage.js';
import { GAME_TRANSLATIONS } from './i18n.js';
import {
  MIN_DISKS,
  MAX_DISKS,
  PEG_COUNT,
  createInitialState,
  applyMove,
  undoMove,
  getOptimalNextMove,
} from './rules.js';

const GAME_ID = '003';
const STORAGE_KEY = gameStorageKey(GAME_ID);
const t = createTranslator(GAME_TRANSLATIONS);

function isValidPersisted(val) {
  if (!val || typeof val !== 'object' || Array.isArray(val)) return false;
  if (val.version !== 1) return false;
  if (!Number.isInteger(val.diskCount) || val.diskCount < MIN_DISKS || val.diskCount > MAX_DISKS) {
    return false;
  }
  if (!val.bestMoves || typeof val.bestMoves !== 'object' || Array.isArray(val.bestMoves)) {
    return false;
  }
  return true;
}

function loadSavedData() {
  return storage.readJson(
    STORAGE_KEY,
    {
      version: 1,
      diskCount: 4,
      bestMoves: {},
    },
    isValidPersisted,
  );
}

export function initTowerOfHanoi() {
  const saved = loadSavedData();
  let bestMoves = { ...saved.bestMoves };
  let state = createInitialState({ diskCount: saved.diskCount });
  let selectedPeg = null;
  let hintMove = null;
  let feedback = null; // { kind: 'info'|'error'|'hint', key, params }

  const titleEl = document.getElementById('game-title');
  const subtitleEl = document.getElementById('game-subtitle');
  const rulesSummaryEl = document.getElementById('rules-summary');
  const rulesBodyEl = document.getElementById('rules-body');
  const disksLabelEl = document.getElementById('disks-label');
  const disksSelectEl = document.getElementById('disks-select');
  const undoBtn = document.getElementById('undo-btn');
  const hintBtn = document.getElementById('hint-btn');
  const restartBtn = document.getElementById('restart-btn');
  const movesLabelEl = document.getElementById('moves-label');
  const movesValEl = document.getElementById('moves-val');
  const minLabelEl = document.getElementById('min-label');
  const minValEl = document.getElementById('min-val');
  const bestLabelEl = document.getElementById('best-label');
  const bestValEl = document.getElementById('best-val');
  const statusEl = document.getElementById('game-status');
  const stageEl = document.getElementById('hanoi-stage');

  function persist() {
    storage.writeJson(STORAGE_KEY, {
      version: 1,
      diskCount: state.diskCount,
      bestMoves,
    });
  }

  function recordBestIfWon() {
    if (state.status !== 'won') return;
    const key = String(state.diskCount);
    const prev = bestMoves[key];
    if (!Number.isInteger(prev) || state.moveCount < prev) {
      bestMoves[key] = state.moveCount;
      persist();
    }
  }

  function restartGame(nextDiskCount = state.diskCount) {
    state = createInitialState({ diskCount: nextDiskCount });
    selectedPeg = null;
    hintMove = null;
    feedback = null;
    persist();
    render();
  }

  function handlePegClick(pegIndex) {
    if (state.status !== 'playing') return;
    hintMove = null;

    if (selectedPeg === null) {
      if (state.pegs[pegIndex].length === 0) {
        feedback = { kind: 'error', key: 'statusIllegalEmpty', pegIndex };
        render();
        return;
      }
      selectedPeg = pegIndex;
      feedback = null;
      render();
      return;
    }

    if (selectedPeg === pegIndex) {
      selectedPeg = null;
      feedback = null;
      render();
      return;
    }

    const fromPeg = selectedPeg;
    const movingDisk = state.pegs[fromPeg][state.pegs[fromPeg].length - 1];
    const destPeg = state.pegs[pegIndex];
    const res = applyMove(state, fromPeg, pegIndex);

    if (!res.ok) {
      if (res.reason === 'larger_on_smaller') {
        feedback = {
          kind: 'error',
          key: 'statusIllegalLarger',
          params: { disk: movingDisk, top: destPeg[destPeg.length - 1] },
        };
      }
      selectedPeg = null;
      render();
      return;
    }

    state = res.state;
    selectedPeg = null;
    feedback = null;
    recordBestIfWon();
    render();
  }

  function handleUndo() {
    if (state.history.length === 0) return;
    const res = undoMove(state);
    if (res.ok) {
      state = res.state;
      selectedPeg = null;
      hintMove = null;
      feedback = null;
      render();
    }
  }

  function handleHint() {
    if (state.status !== 'playing') return;
    const opt = getOptimalNextMove(state);
    if (!opt) return;
    selectedPeg = null;
    hintMove = opt;
    feedback = { kind: 'hint', move: opt };
    render();
  }

  function buildStage() {
    if (!stageEl) return;
    stageEl.innerHTML = '';
    for (let p = 0; p < PEG_COUNT; p += 1) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'hanoi-peg';
      btn.dataset.peg = String(p);
      btn.innerHTML = `
        <div class="hanoi-peg__rod" aria-hidden="true"></div>
        <div class="hanoi-peg__stack" data-stack="${p}"></div>
        <div class="hanoi-peg__base" aria-hidden="true"></div>
        <span class="hanoi-peg__label" data-peg-label="${p}"></span>
      `;
      btn.addEventListener('click', () => handlePegClick(p));
      btn.addEventListener('keydown', (e) => {
        if (e.key === 'ArrowRight') {
          e.preventDefault();
          stageEl.querySelector(`[data-peg="${(p + 1) % PEG_COUNT}"]`)?.focus();
        } else if (e.key === 'ArrowLeft') {
          e.preventDefault();
          stageEl.querySelector(`[data-peg="${(p + PEG_COUNT - 1) % PEG_COUNT}"]`)?.focus();
        }
      });
      stageEl.appendChild(btn);
    }
  }

  function getStatusText(lang) {
    const pegShort = GAME_TRANSLATIONS[lang]?.pegShort || GAME_TRANSLATIONS.en.pegShort;
    if (state.status === 'won') {
      if (state.moveCount === state.minMoves) {
        return t(lang, 'statusWinOptimal', { moves: state.moveCount });
      }
      return t(lang, 'statusWin', { moves: state.moveCount, min: state.minMoves });
    }
    if (feedback?.kind === 'hint' && feedback.move) {
      return t(lang, 'statusHint', {
        disk: feedback.move.disk,
        from: pegShort[feedback.move.from],
        to: pegShort[feedback.move.to],
      });
    }
    if (feedback?.kind === 'error') {
      if (feedback.key === 'statusIllegalEmpty') {
        return t(lang, 'statusIllegalEmpty', { peg: pegShort[feedback.pegIndex] });
      }
      return t(lang, feedback.key, feedback.params);
    }
    if (selectedPeg !== null) {
      const stack = state.pegs[selectedPeg];
      const top = stack[stack.length - 1];
      return t(lang, 'statusHolding', { disk: top, peg: pegShort[selectedPeg] });
    }
    return t(lang, 'statusPrompt');
  }

  function render() {
    const { lang } = settingsStore.getState();
    const pegNames = GAME_TRANSLATIONS[lang]?.pegNames || GAME_TRANSLATIONS.en.pegNames;

    document.title = `${t(lang, 'title')} — ${t(lang, 'siteName')}`;
    if (titleEl) titleEl.textContent = t(lang, 'title');
    if (subtitleEl) subtitleEl.textContent = t(lang, 'subtitle');
    if (rulesSummaryEl) rulesSummaryEl.textContent = t(lang, 'rulesHeading');
    if (rulesBodyEl) rulesBodyEl.textContent = t(lang, 'rulesBody');

    if (disksLabelEl) disksLabelEl.textContent = t(lang, 'disksLabel');
    if (disksSelectEl) {
      const optionsHtml = [];
      for (let n = MIN_DISKS; n <= MAX_DISKS; n += 1) {
        optionsHtml.push(`<option value="${n}">${t(lang, 'disksOption', { n })}</option>`);
      }
      disksSelectEl.innerHTML = optionsHtml.join('');
      disksSelectEl.value = String(state.diskCount);
    }

    if (undoBtn) {
      undoBtn.textContent = t(lang, 'undo');
      undoBtn.disabled = state.history.length === 0;
    }
    if (hintBtn) {
      hintBtn.textContent = t(lang, 'hint');
      hintBtn.disabled = state.status !== 'playing';
    }
    if (restartBtn) {
      restartBtn.textContent =
        state.status === 'won' ? t(lang, 'playAgain') : t(lang, 'restart');
    }

    if (movesLabelEl) movesLabelEl.textContent = t(lang, 'movesStat');
    if (movesValEl) movesValEl.textContent = String(state.moveCount);
    if (minLabelEl) minLabelEl.textContent = t(lang, 'minMovesStat');
    if (minValEl) minValEl.textContent = String(state.minMoves);
    if (bestLabelEl) bestLabelEl.textContent = t(lang, 'bestStat', { n: state.diskCount });
    const best = bestMoves[String(state.diskCount)];
    if (bestValEl) bestValEl.textContent = Number.isInteger(best) ? String(best) : t(lang, 'bestNone');

    if (statusEl) {
      statusEl.textContent = getStatusText(lang);
      statusEl.className = 'game-status';
      if (state.status === 'won') statusEl.classList.add('game-status--win');
      else if (feedback?.kind === 'error') statusEl.classList.add('game-status--loss');
      statusEl.dataset.gameStatus = state.status;
    }

    if (stageEl) {
      stageEl.setAttribute('aria-label', t(lang, 'stageAria'));
      for (let p = 0; p < PEG_COUNT; p += 1) {
        const pegBtn = stageEl.querySelector(`[data-peg="${p}"]`);
        const stackEl = stageEl.querySelector(`[data-stack="${p}"]`);
        const labelEl = stageEl.querySelector(`[data-peg-label="${p}"]`);
        const disks = state.pegs[p];
        const top = disks.length > 0 ? disks[disks.length - 1] : null;
        const isSelected = selectedPeg === p;

        if (labelEl) labelEl.textContent = pegNames[p];
        if (pegBtn) {
          pegBtn.classList.toggle('hanoi-peg--selected', isSelected);
          pegBtn.classList.toggle('hanoi-peg--target', p === state.targetPeg);
          pegBtn.classList.toggle('hanoi-peg--hint-from', Boolean(hintMove && hintMove.from === p));
          pegBtn.classList.toggle('hanoi-peg--hint-to', Boolean(hintMove && hintMove.to === p));
          pegBtn.disabled = state.status !== 'playing';
          pegBtn.dataset.diskCount = String(disks.length);
          pegBtn.dataset.topDisk = top === null ? '' : String(top);

          let aria;
          if (disks.length === 0) {
            aria = t(lang, 'pegAriaEmpty', { name: pegNames[p] });
          } else if (isSelected) {
            aria = t(lang, 'pegAriaSelected', { name: pegNames[p], top });
          } else {
            aria = t(lang, 'pegAriaDisks', { name: pegNames[p], count: disks.length, top });
          }
          pegBtn.setAttribute('aria-label', aria);
          pegBtn.setAttribute('aria-pressed', String(isSelected));
        }

        if (stackEl) {
          stackEl.innerHTML = '';
          disks.forEach((size, idx) => {
            const diskEl = document.createElement('div');
            const isTop = idx === disks.length - 1;
            const widthPct = 28 + ((size - 1) / Math.max(1, state.diskCount - 1)) * 64;
            diskEl.className = `hanoi-disk hanoi-disk--${size}`;
            if (isSelected && isTop) diskEl.classList.add('hanoi-disk--lifted');
            diskEl.style.width = `${widthPct.toFixed(1)}%`;
            diskEl.dataset.disk = String(size);
            diskEl.textContent = String(size);
            stackEl.appendChild(diskEl);
          });
        }
      }
    }
  }

  buildStage();

  disksSelectEl?.addEventListener('change', (e) => {
    restartGame(Number(e.target.value));
  });
  undoBtn?.addEventListener('click', handleUndo);
  hintBtn?.addEventListener('click', handleHint);
  restartBtn?.addEventListener('click', () => restartGame());

  window.addEventListener('keydown', (e) => {
    if (e.target && ['INPUT', 'SELECT', 'TEXTAREA'].includes(e.target.tagName)) return;
    if (e.key === '1' || e.key === '2' || e.key === '3') {
      handlePegClick(Number(e.key) - 1);
    } else if (e.key.toLowerCase() === 'z') {
      handleUndo();
    } else if (e.key.toLowerCase() === 'h') {
      handleHint();
    }
  });

  initSiteShell({
    rootPrefix: '../../',
    isGamePage: true,
    onLanguageChange: () => render(),
  });
}
