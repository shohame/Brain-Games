import { initSiteShell } from '../../shared/js/shell.js';
import { settingsStore } from '../../shared/js/settings.js';
import { createTranslator } from '../../shared/js/i18n.js';
import { storage, gameStorageKey } from '../../shared/js/storage.js';
import { GAME_TRANSLATIONS } from './i18n.js';
import {
  EMPTY,
  FILLED,
  CROSSED,
  VALID_DIFFICULTIES,
  createInitialState,
  getLineStatuses,
  setCellState,
  applyHint,
  undoMove,
  restartCurrentPuzzle,
} from './rules.js';

const GAME_ID = '025';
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

export function initNonogram() {
  const saved = loadSavedData();
  let solvedStats = { ...saved.solved };
  let puzzleCounter = 1;
  let state = createInitialState({
    difficulty: saved.difficulty,
    seed: `nonogram-${saved.difficulty}-${puzzleCounter}`,
  });
  let tool = 'fill'; // 'fill' | 'cross'
  let focused = [0, 0];

  const titleEl = document.getElementById('game-title');
  const subtitleEl = document.getElementById('game-subtitle');
  const rulesSummaryEl = document.getElementById('rules-summary');
  const rulesBodyEl = document.getElementById('rules-body');
  const difficultyLabelEl = document.getElementById('difficulty-label');
  const difficultySelectEl = document.getElementById('difficulty-select');
  const newPuzzleBtn = document.getElementById('new-puzzle-btn');
  const restartBtn = document.getElementById('restart-btn');
  const toolFillBtn = document.getElementById('tool-fill-btn');
  const toolCrossBtn = document.getElementById('tool-cross-btn');
  const undoBtn = document.getElementById('undo-btn');
  const hintBtn = document.getElementById('hint-btn');
  const statusEl = document.getElementById('game-status');
  const filledLabelEl = document.getElementById('filled-label');
  const filledValEl = document.getElementById('filled-val');
  const hintsLabelEl = document.getElementById('hints-label');
  const hintsValEl = document.getElementById('hints-val');
  const solvedLabelEl = document.getElementById('solved-label');
  const solvedValEl = document.getElementById('solved-val');
  const colCluesEl = document.getElementById('ng-col-clues');
  const rowCluesEl = document.getElementById('ng-row-clues');
  const gridEl = document.getElementById('ng-grid');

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

  function applyToggle(r, c, mode) {
    if (state.status !== 'playing') return;
    const prevStatus = state.status;
    const cur = state.grid[r][c];
    const targetVal =
      mode === 'fill'
        ? cur === FILLED
          ? EMPTY
          : FILLED
        : cur === CROSSED
          ? EMPTY
          : CROSSED;
    const res = setCellState(state, r, c, targetVal);
    if (res.ok) {
      state = res.state;
      focused = [r, c];
      maybeRecordWin(prevStatus, state);
      render();
    }
  }

  function buildBoard() {
    if (!colCluesEl || !rowCluesEl || !gridEl) return;

    colCluesEl.style.gridTemplateColumns = `repeat(${state.size}, 1fr)`;
    colCluesEl.innerHTML = state.colClues
      .map(
        (clues, c) =>
          `<div class="ng-col-clue" data-col-clue="${c}">${clues.map((n) => `<span>${n}</span>`).join('')}</div>`,
      )
      .join('');

    rowCluesEl.style.gridTemplateRows = `repeat(${state.size}, 1fr)`;
    rowCluesEl.innerHTML = state.rowClues
      .map(
        (clues, r) =>
          `<div class="ng-row-clue" data-row-clue="${r}">${clues.map((n) => `<span>${n}</span>`).join('')}</div>`,
      )
      .join('');

    gridEl.style.gridTemplateColumns = `repeat(${state.size}, 1fr)`;
    gridEl.style.gridTemplateRows = `repeat(${state.size}, 1fr)`;
    gridEl.innerHTML = '';

    for (let r = 0; r < state.size; r += 1) {
      for (let c = 0; c < state.size; c += 1) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'ng-cell';
        btn.dataset.row = String(r);
        btn.dataset.col = String(c);
        if (state.size === 10 && c === 4) btn.classList.add('ng-cell--div-r');
        if (state.size === 10 && r === 4) btn.classList.add('ng-cell--div-b');

        btn.addEventListener('click', () => applyToggle(r, c, tool));
        btn.addEventListener('contextmenu', (e) => {
          e.preventDefault();
          applyToggle(r, c, 'cross');
        });
        btn.addEventListener('focus', () => {
          focused = [r, c];
        });
        btn.addEventListener('keydown', (e) => {
          const dirMap = {
            ArrowUp: [-1, 0],
            ArrowDown: [1, 0],
            ArrowLeft: [0, -1],
            ArrowRight: [0, 1],
          };
          const delta = dirMap[e.key];
          if (delta) {
            e.preventDefault();
            const nr = (r + delta[0] + state.size) % state.size;
            const nc = (c + delta[1] + state.size) % state.size;
            focused = [nr, nc];
            gridEl.querySelector(`.ng-cell[data-row="${nr}"][data-col="${nc}"]`)?.focus();
            return;
          }
          if (e.key === 'x' || e.key === 'X') {
            e.preventDefault();
            applyToggle(r, c, 'cross');
          } else if (e.key === 'Backspace' || e.key === 'Delete') {
            e.preventDefault();
            const res = setCellState(state, r, c, EMPTY);
            if (res.ok) {
              state = res.state;
              render();
            }
          }
        });
        gridEl.appendChild(btn);
      }
    }
  }

  function startNewPuzzle(difficulty = state.difficulty) {
    puzzleCounter += 1;
    state = createInitialState({
      difficulty,
      seed: `nonogram-${difficulty}-${Date.now()}-${puzzleCounter}`,
    });
    focused = [0, 0];
    persist();
    buildBoard();
    render();
  }

  function render() {
    const { lang } = settingsStore.getState();
    const check = getLineStatuses(state.rowClues, state.colClues, state.grid);

    let filledCount = 0;
    let targetFilled = 0;
    for (let r = 0; r < state.size; r += 1) {
      for (let c = 0; c < state.size; c += 1) {
        if (state.grid[r][c] === FILLED) filledCount += 1;
        if (state.solution[r][c] === FILLED) targetFilled += 1;
      }
    }

    const totalLines = state.size * 2;
    const matchedLines =
      check.rowStatus.filter((s) => s === 'matched').length +
      check.colStatus.filter((s) => s === 'matched').length;
    const hasError =
      check.rowStatus.includes('error') || check.colStatus.includes('error');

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
    if (toolFillBtn) {
      toolFillBtn.textContent = t(lang, 'toolFill');
      toolFillBtn.classList.toggle('ng-btn--active', tool === 'fill');
      toolFillBtn.setAttribute('aria-pressed', tool === 'fill' ? 'true' : 'false');
    }
    if (toolCrossBtn) {
      toolCrossBtn.textContent = t(lang, 'toolCross');
      toolCrossBtn.classList.toggle('ng-btn--active', tool === 'cross');
      toolCrossBtn.setAttribute('aria-pressed', tool === 'cross' ? 'true' : 'false');
    }
    if (undoBtn) {
      undoBtn.textContent = t(lang, 'undo');
      undoBtn.disabled = state.history.length === 0 || state.status === 'won';
    }
    if (hintBtn) {
      hintBtn.textContent = t(lang, 'hint');
      hintBtn.disabled = state.status === 'won';
    }

    if (filledLabelEl) filledLabelEl.textContent = t(lang, 'filledLabel');
    if (filledValEl) filledValEl.textContent = `${filledCount} / ${targetFilled}`;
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
        statusEl.textContent = t(lang, 'statusPlaying', { matched: matchedLines, total: totalLines });
      }
      statusEl.dataset.gameStatus = state.status;
    }

    rowCluesEl?.querySelectorAll('.ng-row-clue').forEach((el) => {
      const r = Number(el.dataset.rowClue);
      const st = check.rowStatus[r];
      el.classList.toggle('ng-clue--matched', st === 'matched');
      el.classList.toggle('ng-clue--error', st === 'error');
    });

    colCluesEl?.querySelectorAll('.ng-col-clue').forEach((el) => {
      const c = Number(el.dataset.colClue);
      const st = check.colStatus[c];
      el.classList.toggle('ng-clue--matched', st === 'matched');
      el.classList.toggle('ng-clue--error', st === 'error');
    });

    if (gridEl) {
      gridEl.setAttribute('aria-label', t(lang, 'boardAria', { size: state.size }));
      gridEl.querySelectorAll('.ng-cell').forEach((btn) => {
        const r = Number(btn.dataset.row);
        const c = Number(btn.dataset.col);
        const val = state.grid[r][c];
        btn.dataset.cellState = String(val);
        btn.classList.toggle('ng-cell--filled', val === FILLED);
        btn.classList.toggle('ng-cell--crossed', val === CROSSED);
        const stateStr =
          val === FILLED
            ? t(lang, 'stateFilled')
            : val === CROSSED
              ? t(lang, 'stateCrossed')
              : t(lang, 'stateEmpty');
        btn.setAttribute('aria-label', t(lang, 'cellAria', { r: r + 1, c: c + 1, state: stateStr }));
      });
    }
  }

  buildBoard();

  difficultySelectEl?.addEventListener('change', (e) => startNewPuzzle(e.target.value));
  newPuzzleBtn?.addEventListener('click', () => startNewPuzzle());
  restartBtn?.addEventListener('click', () => {
    state = restartCurrentPuzzle(state);
    render();
  });
  toolFillBtn?.addEventListener('click', () => {
    tool = 'fill';
    render();
  });
  toolCrossBtn?.addEventListener('click', () => {
    tool = 'cross';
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
    const res = applyHint(state, focused);
    if (res.ok) {
      state = res.state;
      focused = res.pos;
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
