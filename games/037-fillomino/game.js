import { initSiteShell } from '../../shared/js/shell.js';
import { settingsStore } from '../../shared/js/settings.js';
import { createTranslator } from '../../shared/js/i18n.js';
import { storage, gameStorageKey } from '../../shared/js/storage.js';
import { GAME_TRANSLATIONS } from './i18n.js';
import {
  VALID_DIFFICULTIES,
  createInitialState,
  evaluateBoard,
  setCellValue,
  applyHint,
  undoMove,
  restartCurrentPuzzle,
} from './rules.js';

const GAME_ID = '037';
const STORAGE_KEY = gameStorageKey(GAME_ID);
const t = createTranslator(GAME_TRANSLATIONS);

const DIGIT_TINTS = {
  1: 'rgba(148, 163, 184, 0.22)',
  2: 'rgba(59, 130, 246, 0.16)',
  3: 'rgba(16, 185, 129, 0.17)',
  4: 'rgba(245, 158, 11, 0.18)',
  5: 'rgba(168, 85, 247, 0.16)',
  6: 'rgba(6, 182, 212, 0.17)',
  7: 'rgba(236, 72, 153, 0.16)',
};

function isValidPersisted(val) {
  return (
    val !== null &&
    typeof val === 'object' &&
    !Array.isArray(val) &&
    val.version === 1 &&
    VALID_DIFFICULTIES.includes(val.difficulty) &&
    val.solved &&
    typeof val.solved === 'object' &&
    Number.isInteger(val.solved.easy) &&
    Number.isInteger(val.solved.medium) &&
    Number.isInteger(val.solved.hard)
  );
}

function loadSavedData() {
  return storage.readJson(
    STORAGE_KEY,
    {
      version: 1,
      difficulty: 'easy',
      solved: { easy: 0, medium: 0, hard: 0 },
    },
    isValidPersisted,
  );
}

function findFirstOpen(state) {
  for (let r = 0; r < state.size; r += 1) {
    for (let c = 0; c < state.size; c += 1) {
      if (state.givens[r][c] === 0) return [r, c];
    }
  }
  return [0, 0];
}

export function initFillomino() {
  const saved = loadSavedData();
  let solvedStats = { ...saved.solved };
  let puzzleCounter = 1;
  let state = createInitialState({
    difficulty: saved.difficulty,
    seed: `fillomino-${saved.difficulty}-${puzzleCounter}`,
  });
  let selected = findFirstOpen(state);

  const titleEl = document.getElementById('game-title');
  const subtitleEl = document.getElementById('game-subtitle');
  const rulesSummaryEl = document.getElementById('rules-summary');
  const rulesBodyEl = document.getElementById('rules-body');
  const difficultyLabelEl = document.getElementById('difficulty-label');
  const difficultySelectEl = document.getElementById('difficulty-select');
  const newPuzzleBtn = document.getElementById('new-puzzle-btn');
  const restartBtn = document.getElementById('restart-btn');
  const undoBtn = document.getElementById('undo-btn');
  const hintBtn = document.getElementById('hint-btn');
  const statusEl = document.getElementById('game-status');
  const remLabelEl = document.getElementById('rem-label');
  const remValEl = document.getElementById('rem-val');
  const completeBadgeEl = document.getElementById('complete-badge');
  const rulesBadgeEl = document.getElementById('rules-badge');
  const hintsLabelEl = document.getElementById('hints-label');
  const hintsValEl = document.getElementById('hints-val');
  const solvedLabelEl = document.getElementById('solved-label');
  const solvedValEl = document.getElementById('solved-val');
  const boardEl = document.getElementById('fm-board');
  const keypadEl = document.getElementById('fm-keypad');

  function persist() {
    storage.writeJson(STORAGE_KEY, {
      version: 1,
      difficulty: state.difficulty,
      solved: solvedStats,
    });
  }

  function maybeRecordWin(prevStatus, nextState) {
    if (prevStatus !== 'won' && nextState.status === 'won') {
      solvedStats[nextState.difficulty] += 1;
      persist();
    }
  }

  function handleDigitInput(digit) {
    if (!selected || state.status !== 'playing') return;
    const [r, c] = selected;
    if (state.givens[r][c] !== 0) return;
    const prevStatus = state.status;
    const res = setCellValue(state, r, c, digit);
    if (res.ok) {
      state = res.state;
      maybeRecordWin(prevStatus, state);
      render();
    }
  }

  function startNewPuzzle(difficulty = state.difficulty) {
    puzzleCounter += 1;
    state = createInitialState({
      difficulty,
      seed: `fillomino-${difficulty}-${Date.now()}-${puzzleCounter}`,
    });
    selected = findFirstOpen(state);
    persist();
    render();
  }

  function focusCell(r, c) {
    selected = [r, c];
    render();
    const el = boardEl?.querySelector(`.fm-cell[data-row="${r}"][data-col="${c}"]`);
    if (el) el.focus({ preventScroll: true });
  }

  function renderBoard(lang, check) {
    if (!boardEl) return;
    const activeEl = document.activeElement;
    const hadFocus = activeEl && activeEl.classList && activeEl.classList.contains('fm-cell');

    boardEl.style.setProperty('--fm-size', String(state.size));
    boardEl.setAttribute('aria-label', t(lang, 'boardAria', { size: state.size }));
    boardEl.innerHTML = '';

    for (let r = 0; r < state.size; r += 1) {
      for (let c = 0; c < state.size; c += 1) {
        const val = state.grid[r][c];
        const isGiven = state.givens[r][c] !== 0;
        const isSel = selected && selected[0] === r && selected[1] === c;
        const key = `${r},${c}`;
        const isErr = check.overCells.has(key) || check.stuckCells.has(key);

        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'fm-cell';
        btn.dataset.row = String(r);
        btn.dataset.col = String(c);
        btn.dataset.given = isGiven ? 'true' : 'false';
        btn.dataset.value = String(val);

        if (val > 0) {
          btn.textContent = String(val);
          btn.style.setProperty('--fm-bg', DIGIT_TINTS[val] || 'rgba(148, 163, 184, 0.16)');
          if (r > 0 && state.grid[r - 1][c] !== val) btn.classList.add('fm-cell--bt');
          if (r < state.size - 1 && state.grid[r + 1][c] !== val) btn.classList.add('fm-cell--bb');
          if (c > 0 && state.grid[r][c - 1] !== val) btn.classList.add('fm-cell--bl');
          if (c < state.size - 1 && state.grid[r][c + 1] !== val) btn.classList.add('fm-cell--br');
        }
        if (isGiven) btn.classList.add('fm-cell--given');
        if (isSel) btn.classList.add('fm-cell--selected');
        if (isErr) btn.classList.add('fm-cell--err');

        if (isGiven) {
          btn.setAttribute('aria-label', t(lang, 'givenAria', { r: r + 1, c: c + 1, val }));
        } else {
          const st = val > 0 ? t(lang, 'filledState', { val }) : t(lang, 'emptyState');
          btn.setAttribute('aria-label', t(lang, 'cellAria', { r: r + 1, c: c + 1, state: st }));
        }

        btn.addEventListener('click', () => {
          selected = [r, c];
          render();
        });
        btn.addEventListener('keydown', (e) => {
          if (e.key === 'ArrowRight') {
            e.preventDefault();
            focusCell(r, (c + 1) % state.size);
          } else if (e.key === 'ArrowLeft') {
            e.preventDefault();
            focusCell(r, (c - 1 + state.size) % state.size);
          } else if (e.key === 'ArrowDown') {
            e.preventDefault();
            focusCell((r + 1) % state.size, c);
          } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            focusCell((r - 1 + state.size) % state.size, c);
          }
        });

        boardEl.appendChild(btn);
      }
    }

    if (hadFocus && selected) {
      const el = boardEl.querySelector(`.fm-cell[data-row="${selected[0]}"][data-col="${selected[1]}"]`);
      if (el) el.focus({ preventScroll: true });
    }
  }

  function renderKeypad(lang) {
    if (!keypadEl) return;
    keypadEl.setAttribute('aria-label', t(lang, 'keypadAria'));
    keypadEl.innerHTML = '';
    for (let d = 1; d <= state.maxValue; d += 1) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'fm-key';
      btn.dataset.digit = String(d);
      btn.textContent = String(d);
      btn.addEventListener('click', () => handleDigitInput(d));
      keypadEl.appendChild(btn);
    }
    const eraseBtn = document.createElement('button');
    eraseBtn.type = 'button';
    eraseBtn.className = 'fm-key fm-key--erase';
    eraseBtn.dataset.digit = '0';
    eraseBtn.textContent = t(lang, 'erase');
    eraseBtn.addEventListener('click', () => handleDigitInput(0));
    keypadEl.appendChild(eraseBtn);
  }

  function render() {
    const { lang } = settingsStore.getState();
    const check = evaluateBoard(state.grid);
    const hasError = check.overCells.size > 0 || check.stuckCells.size > 0;

    document.title = `${t(lang, 'title')} — ${t(lang, 'siteName')}`;
    if (titleEl) titleEl.textContent = t(lang, 'title');
    if (subtitleEl) subtitleEl.textContent = t(lang, 'subtitle');
    if (rulesSummaryEl) rulesSummaryEl.textContent = t(lang, 'rulesHeading');
    if (rulesBodyEl) rulesBodyEl.textContent = t(lang, 'rulesBody', { max: state.maxValue });

    if (difficultyLabelEl) difficultyLabelEl.textContent = t(lang, 'difficultyLabel');
    if (difficultySelectEl) {
      difficultySelectEl.innerHTML = VALID_DIFFICULTIES.map(
        (d) => `<option value="${d}">${t(lang, `diffLabels.${d}`)}</option>`,
      ).join('');
      difficultySelectEl.value = state.difficulty;
    }

    if (newPuzzleBtn) newPuzzleBtn.textContent = t(lang, 'newPuzzle');
    if (restartBtn) restartBtn.textContent = t(lang, 'restart');
    if (undoBtn) {
      undoBtn.textContent = t(lang, 'undo');
      undoBtn.disabled = state.history.length === 0 || state.status === 'won';
    }
    if (hintBtn) {
      hintBtn.textContent = t(lang, 'hint');
      hintBtn.disabled = state.status === 'won';
    }

    if (remLabelEl) remLabelEl.textContent = t(lang, 'remainingLabel');
    if (remValEl) remValEl.textContent = String(check.emptyCount);
    if (completeBadgeEl) {
      completeBadgeEl.textContent = t(lang, 'completeBadge', { count: check.completeRegions });
      completeBadgeEl.className = `fm-pill ${state.status === 'won' ? 'fm-pill--ok' : ''}`;
    }
    if (rulesBadgeEl) {
      rulesBadgeEl.textContent = `${!hasError ? '✓' : '✕'} ${!hasError ? t(lang, 'rulesOk') : t(lang, 'rulesBad')}`;
      rulesBadgeEl.className = `fm-pill ${!hasError ? 'fm-pill--ok' : 'fm-pill--bad'}`;
    }
    if (hintsLabelEl) hintsLabelEl.textContent = t(lang, 'hintsLabel');
    if (hintsValEl) hintsValEl.textContent = String(state.hintsUsed);
    if (solvedLabelEl) {
      solvedLabelEl.textContent = t(lang, 'solvedLabel', {
        diff: t(lang, `difficulties.${state.difficulty}`),
      });
    }
    if (solvedValEl) solvedValEl.textContent = String(solvedStats[state.difficulty]);

    if (statusEl) {
      statusEl.className = 'game-status';
      if (state.status === 'won') {
        statusEl.textContent = t(lang, 'statusWon');
        statusEl.classList.add('game-status--win');
      } else if (hasError) {
        statusEl.textContent = t(lang, 'statusError');
        statusEl.classList.add('game-status--loss');
      } else {
        statusEl.textContent = t(lang, 'statusPlaying');
      }
      statusEl.dataset.gameStatus = state.status;
    }

    renderBoard(lang, check);
    renderKeypad(lang);
  }

  difficultySelectEl?.addEventListener('change', (e) => startNewPuzzle(e.target.value));
  newPuzzleBtn?.addEventListener('click', () => startNewPuzzle());
  restartBtn?.addEventListener('click', () => {
    state = restartCurrentPuzzle(state);
    selected = findFirstOpen(state);
    render();
  });
  undoBtn?.addEventListener('click', () => {
    const res = undoMove(state);
    if (res.ok) {
      state = res.state;
      render();
    }
  });
  hintBtn?.addEventListener('click', () => {
    const prevStatus = state.status;
    const res = applyHint(state, selected);
    if (res.ok) {
      state = res.state;
      if (res.pos) selected = res.pos;
      maybeRecordWin(prevStatus, state);
      render();
    }
  });

  window.addEventListener('keydown', (e) => {
    if (e.target && ['INPUT', 'SELECT', 'TEXTAREA'].includes(e.target.tagName)) return;
    if (e.key >= '1' && e.key <= String(state.maxValue)) {
      handleDigitInput(Number(e.key));
    } else if (e.key === 'Backspace' || e.key === 'Delete' || e.key === '0') {
      handleDigitInput(0);
    }
  });

  initSiteShell({
    rootPrefix: '../../',
    isGamePage: true,
    onLanguageChange: () => render(),
  });
}
