import { initSiteShell } from '../../shared/js/shell.js';
import { settingsStore } from '../../shared/js/settings.js';
import { createTranslator } from '../../shared/js/i18n.js';
import { storage, gameStorageKey } from '../../shared/js/storage.js';
import { GAME_TRANSLATIONS } from './i18n.js';
import {
  EMPTY,
  ZERO,
  ONE,
  VALID_DIFFICULTIES,
  createInitialState,
  evaluateBoard,
  setCellValue,
  cycleCellValue,
  applyHint,
  undoMove,
  restartCurrentPuzzle,
} from './rules.js';

const GAME_ID = '033';
const STORAGE_KEY = gameStorageKey(GAME_ID);
const t = createTranslator(GAME_TRANSLATIONS);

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

export function initBinaryPuzzle() {
  const saved = loadSavedData();
  let solvedStats = { ...saved.solved };
  let puzzleCounter = 1;
  let state = createInitialState({
    difficulty: saved.difficulty,
    seed: `binary-${saved.difficulty}-${puzzleCounter}`,
  });
  let tool = 'cycle'; // 'cycle' | 'zero' | 'one'

  const titleEl = document.getElementById('game-title');
  const subtitleEl = document.getElementById('game-subtitle');
  const rulesSummaryEl = document.getElementById('rules-summary');
  const rulesBodyEl = document.getElementById('rules-body');
  const difficultyLabelEl = document.getElementById('difficulty-label');
  const difficultySelectEl = document.getElementById('difficulty-select');
  const newPuzzleBtn = document.getElementById('new-puzzle-btn');
  const restartBtn = document.getElementById('restart-btn');
  const toolCycleBtn = document.getElementById('tool-cycle-btn');
  const toolZeroBtn = document.getElementById('tool-zero-btn');
  const toolOneBtn = document.getElementById('tool-one-btn');
  const undoBtn = document.getElementById('undo-btn');
  const hintBtn = document.getElementById('hint-btn');
  const statusEl = document.getElementById('game-status');
  const remLabelEl = document.getElementById('rem-label');
  const remValEl = document.getElementById('rem-val');
  const triplesBadgeEl = document.getElementById('triples-badge');
  const balanceBadgeEl = document.getElementById('balance-badge');
  const uniqueBadgeEl = document.getElementById('unique-badge');
  const hintsLabelEl = document.getElementById('hints-label');
  const hintsValEl = document.getElementById('hints-val');
  const solvedLabelEl = document.getElementById('solved-label');
  const solvedValEl = document.getElementById('solved-val');
  const boardEl = document.getElementById('bp-board');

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

  function applyInteraction(r, c, override = null) {
    if (state.status !== 'playing' || state.givens[r][c] !== EMPTY) return;
    const prevStatus = state.status;
    let res;
    if (override === 'reverse') {
      res = cycleCellValue(state, r, c, true);
    } else if (override === ZERO || override === ONE || override === EMPTY) {
      res = setCellValue(state, r, c, override);
    } else if (tool === 'zero') {
      res = setCellValue(state, r, c, state.grid[r][c] === ZERO ? EMPTY : ZERO);
    } else if (tool === 'one') {
      res = setCellValue(state, r, c, state.grid[r][c] === ONE ? EMPTY : ONE);
    } else {
      res = cycleCellValue(state, r, c, false);
    }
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
      seed: `binary-${difficulty}-${Date.now()}-${puzzleCounter}`,
    });
    persist();
    render();
  }

  function focusCell(r, c) {
    const el = boardEl?.querySelector(`.bp-cell[data-row="${r}"][data-col="${c}"]`);
    if (el) el.focus({ preventScroll: true });
  }

  function renderBoard(lang, check) {
    if (!boardEl) return;
    const activeEl = document.activeElement;
    const focused =
      activeEl && activeEl.classList && activeEl.classList.contains('bp-cell')
        ? { r: Number(activeEl.dataset.row), c: Number(activeEl.dataset.col) }
        : null;

    boardEl.style.setProperty('--bp-size', String(state.size));
    boardEl.setAttribute('aria-label', t(lang, 'boardAria', { size: state.size }));
    boardEl.innerHTML = '';

    for (let r = 0; r < state.size; r += 1) {
      for (let c = 0; c < state.size; c += 1) {
        const val = state.grid[r][c];
        const isGiven = state.givens[r][c] !== EMPTY;
        const isErr =
          check.tripleCells.has(`${r},${c}`) ||
          check.balanceErrorRows.has(r) ||
          check.balanceErrorCols.has(c) ||
          check.duplicateRows.has(r) ||
          check.duplicateCols.has(c);

        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'bp-cell';
        btn.dataset.row = String(r);
        btn.dataset.col = String(c);
        btn.dataset.given = isGiven ? 'true' : 'false';
        btn.dataset.value = String(val);

        if (val === ZERO) {
          btn.classList.add('bp-cell--zero');
          btn.textContent = '0';
        } else if (val === ONE) {
          btn.classList.add('bp-cell--one');
          btn.textContent = '1';
        }
        if (isGiven) btn.classList.add('bp-cell--given');
        if (isErr) btn.classList.add('bp-cell--err');

        if (isGiven) {
          btn.setAttribute('aria-label', t(lang, 'givenAria', { r: r + 1, c: c + 1, val }));
        } else {
          const st = val === EMPTY ? t(lang, 'stateEmpty') : t(lang, 'stateVal', { val });
          btn.setAttribute('aria-label', t(lang, 'cellAria', { r: r + 1, c: c + 1, state: st }));
        }

        btn.addEventListener('click', () => applyInteraction(r, c));
        btn.addEventListener('contextmenu', (e) => {
          e.preventDefault();
          applyInteraction(r, c, 'reverse');
        });
        btn.addEventListener('keydown', (e) => {
          if (e.key === '0') {
            e.preventDefault();
            applyInteraction(r, c, ZERO);
          } else if (e.key === '1') {
            e.preventDefault();
            applyInteraction(r, c, ONE);
          } else if (e.key === 'Backspace' || e.key === 'Delete') {
            e.preventDefault();
            applyInteraction(r, c, EMPTY);
          } else if (e.key === 'ArrowRight') {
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

    if (focused) focusCell(focused.r, focused.c);
  }

  function render() {
    const { lang } = settingsStore.getState();
    const check = evaluateBoard(state.grid);
    const hasError = !check.noTriples || !check.balanced || !check.uniqueLines;

    document.title = `${t(lang, 'title')} — ${t(lang, 'siteName')}`;
    if (titleEl) titleEl.textContent = t(lang, 'title');
    if (subtitleEl) subtitleEl.textContent = t(lang, 'subtitle');
    if (rulesSummaryEl) rulesSummaryEl.textContent = t(lang, 'rulesHeading');
    if (rulesBodyEl) rulesBodyEl.textContent = t(lang, 'rulesBody');

    if (difficultyLabelEl) difficultyLabelEl.textContent = t(lang, 'difficultyLabel');
    if (difficultySelectEl) {
      difficultySelectEl.innerHTML = VALID_DIFFICULTIES.map(
        (d) => `<option value="${d}">${t(lang, `diffLabels.${d}`)}</option>`,
      ).join('');
      difficultySelectEl.value = state.difficulty;
    }

    if (newPuzzleBtn) newPuzzleBtn.textContent = t(lang, 'newPuzzle');
    if (restartBtn) restartBtn.textContent = t(lang, 'restart');
    if (toolCycleBtn) {
      toolCycleBtn.textContent = t(lang, 'toolCycle');
      toolCycleBtn.classList.toggle('bp-btn--active', tool === 'cycle');
      toolCycleBtn.setAttribute('aria-pressed', tool === 'cycle' ? 'true' : 'false');
    }
    if (toolZeroBtn) {
      toolZeroBtn.textContent = t(lang, 'toolZero');
      toolZeroBtn.classList.toggle('bp-btn--active', tool === 'zero');
      toolZeroBtn.setAttribute('aria-pressed', tool === 'zero' ? 'true' : 'false');
    }
    if (toolOneBtn) {
      toolOneBtn.textContent = t(lang, 'toolOne');
      toolOneBtn.classList.toggle('bp-btn--active', tool === 'one');
      toolOneBtn.setAttribute('aria-pressed', tool === 'one' ? 'true' : 'false');
    }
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
    if (triplesBadgeEl) {
      triplesBadgeEl.textContent = `${check.noTriples ? '✓' : '✕'} ${check.noTriples ? t(lang, 'triplesOk') : t(lang, 'triplesBad')}`;
      triplesBadgeEl.className = `bp-pill ${check.noTriples ? 'bp-pill--ok' : 'bp-pill--bad'}`;
    }
    if (balanceBadgeEl) {
      balanceBadgeEl.textContent = `${check.balanced ? '✓' : '✕'} ${check.balanced ? t(lang, 'balanceOk') : t(lang, 'balanceBad')}`;
      balanceBadgeEl.className = `bp-pill ${check.balanced ? 'bp-pill--ok' : 'bp-pill--bad'}`;
    }
    if (uniqueBadgeEl) {
      uniqueBadgeEl.textContent = `${check.uniqueLines ? '✓' : '✕'} ${check.uniqueLines ? t(lang, 'uniqueOk') : t(lang, 'uniqueBad')}`;
      uniqueBadgeEl.className = `bp-pill ${check.uniqueLines ? 'bp-pill--ok' : 'bp-pill--bad'}`;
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
  }

  difficultySelectEl?.addEventListener('change', (e) => startNewPuzzle(e.target.value));
  newPuzzleBtn?.addEventListener('click', () => startNewPuzzle());
  restartBtn?.addEventListener('click', () => {
    state = restartCurrentPuzzle(state);
    render();
  });
  toolCycleBtn?.addEventListener('click', () => {
    tool = 'cycle';
    render();
  });
  toolZeroBtn?.addEventListener('click', () => {
    tool = 'zero';
    render();
  });
  toolOneBtn?.addEventListener('click', () => {
    tool = 'one';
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
    const res = applyHint(state);
    if (res.ok) {
      state = res.state;
      maybeRecordWin(prevStatus, state);
      render();
    }
  });

  initSiteShell({
    rootPrefix: '../../',
    isGamePage: true,
    onLanguageChange: () => render(),
  });
}
