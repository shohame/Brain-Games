import { initSiteShell } from '../../shared/js/shell.js';
import { settingsStore } from '../../shared/js/settings.js';
import { createTranslator } from '../../shared/js/i18n.js';
import { storage, gameStorageKey } from '../../shared/js/storage.js';
import { GAME_TRANSLATIONS } from './i18n.js';
import {
  VALID_DIFFICULTIES,
  createInitialState,
  getBoardStatus,
  setCellValue,
  toggleCellNote,
  applyHint,
  undoMove,
  restartCurrentPuzzle,
} from './rules.js';

const GAME_ID = '023';
const STORAGE_KEY = gameStorageKey(GAME_ID);
const t = createTranslator(GAME_TRANSLATIONS);

function formatClue(cage) {
  if (cage.op === '=') return String(cage.target);
  const sym = cage.op === '*' ? '×' : cage.op === '/' ? '÷' : cage.op === '-' ? '−' : '+';
  return `${cage.target}${sym}`;
}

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

export function initArithmeticGrid() {
  const saved = loadSavedData();
  let solvedStats = { ...saved.solved };
  let puzzleCounter = 1;
  let state = createInitialState({
    difficulty: saved.difficulty,
    seed: `arith-${saved.difficulty}-${puzzleCounter}`,
  });
  let selected = [0, 0];
  let notesMode = false;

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
  const notesBtn = document.getElementById('notes-btn');
  const statusEl = document.getElementById('game-status');
  const remLabelEl = document.getElementById('rem-label');
  const remValEl = document.getElementById('rem-val');
  const hintsLabelEl = document.getElementById('hints-label');
  const hintsValEl = document.getElementById('hints-val');
  const solvedLabelEl = document.getElementById('solved-label');
  const solvedValEl = document.getElementById('solved-val');
  const boardEl = document.getElementById('ag-board');
  const numpadEl = document.getElementById('ag-numpad');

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
    if (state.status !== 'playing' || !selected) return;
    if (digit > state.size) return;
    const [r, c] = selected;
    const prevStatus = state.status;

    if (digit === 0) {
      const res = setCellValue(state, r, c, 0);
      if (res.ok) {
        state = res.state;
        render();
      }
      return;
    }

    if (notesMode && state.grid[r][c] === 0) {
      const res = toggleCellNote(state, r, c, digit);
      if (res.ok) {
        state = res.state;
        render();
      }
      return;
    }

    const res = setCellValue(state, r, c, digit);
    if (res.ok) {
      state = res.state;
      maybeRecordWin(prevStatus, state);
      render();
    }
  }

  function buildBoard() {
    if (!boardEl) return;
    boardEl.style.gridTemplateColumns = `repeat(${state.size}, 1fr)`;
    boardEl.style.gridTemplateRows = `repeat(${state.size}, 1fr)`;
    boardEl.innerHTML = '';

    for (let r = 0; r < state.size; r += 1) {
      for (let c = 0; c < state.size; c += 1) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'ag-cell';
        btn.dataset.row = String(r);
        btn.dataset.col = String(c);

        const cid = state.cellCage[r][c];
        if (r === 0 || state.cellCage[r - 1][c] !== cid) btn.classList.add('ag-cell--bt');
        if (c === state.size - 1 || state.cellCage[r][c + 1] !== cid) btn.classList.add('ag-cell--br');
        if (r === state.size - 1 || state.cellCage[r + 1][c] !== cid) btn.classList.add('ag-cell--bb');
        if (c === 0 || state.cellCage[r][c - 1] !== cid) btn.classList.add('ag-cell--bl');

        btn.addEventListener('click', () => {
          selected = [r, c];
          render();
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
            selected = [nr, nc];
            render();
            boardEl.querySelector(`.ag-cell[data-row="${nr}"][data-col="${nc}"]`)?.focus();
          }
        });
        boardEl.appendChild(btn);
      }
    }
  }

  function buildNumpad() {
    if (!numpadEl) return;
    numpadEl.innerHTML = '';
    for (let d = 1; d <= state.size; d += 1) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'ag-key';
      btn.dataset.digit = String(d);
      btn.textContent = String(d);
      btn.addEventListener('click', () => handleDigitInput(d));
      numpadEl.appendChild(btn);
    }
    const eraseBtn = document.createElement('button');
    eraseBtn.type = 'button';
    eraseBtn.className = 'ag-key ag-key--erase';
    eraseBtn.dataset.digit = '0';
    eraseBtn.addEventListener('click', () => handleDigitInput(0));
    numpadEl.appendChild(eraseBtn);
  }

  function startNewPuzzle(difficulty = state.difficulty) {
    puzzleCounter += 1;
    state = createInitialState({
      difficulty,
      seed: `arith-${difficulty}-${Date.now()}-${puzzleCounter}`,
    });
    selected = [0, 0];
    notesMode = false;
    persist();
    buildBoard();
    buildNumpad();
    render();
  }

  function render() {
    const { lang } = settingsStore.getState();
    const check = getBoardStatus(state.size, state.cages, state.grid);

    let emptyCount = 0;
    for (let r = 0; r < state.size; r += 1) {
      for (let c = 0; c < state.size; c += 1) {
        if (state.grid[r][c] === 0) emptyCount += 1;
      }
    }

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
    if (undoBtn) {
      undoBtn.textContent = t(lang, 'undo');
      undoBtn.disabled = state.history.length === 0 || state.status === 'won';
    }
    if (hintBtn) {
      hintBtn.textContent = t(lang, 'hint');
      hintBtn.disabled = state.status === 'won';
    }
    if (notesBtn) {
      notesBtn.textContent = notesMode ? t(lang, 'notesOn') : t(lang, 'notesOff');
      notesBtn.classList.toggle('ag-btn--active', notesMode);
      notesBtn.setAttribute('aria-pressed', notesMode ? 'true' : 'false');
    }

    if (remLabelEl) remLabelEl.textContent = t(lang, 'remainingLabel');
    if (remValEl) remValEl.textContent = String(emptyCount);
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
      } else if (check.conflictCells.size > 0) {
        statusEl.textContent = t(lang, 'statusConflict');
        statusEl.classList.add('game-status--loss');
      } else {
        statusEl.textContent = t(lang, 'statusPlaying', { size: state.size, empty: emptyCount });
      }
      statusEl.dataset.gameStatus = state.status;
    }

    const [selR, selC] = selected || [-1, -1];
    const selCageId = selR >= 0 ? state.cellCage[selR][selC] : -1;

    // Precompute anchor cell (top-leftmost cell) for each cage
    const clueByPos = new Map();
    for (const cage of state.cages) {
      const [ar, ac] = cage.cells[0];
      clueByPos.set(`${ar},${ac}`, formatClue(cage));
    }

    if (boardEl) {
      boardEl.setAttribute('aria-label', t(lang, 'boardAria', { size: state.size }));
      boardEl.querySelectorAll('.ag-cell').forEach((btn) => {
        const r = Number(btn.dataset.row);
        const c = Number(btn.dataset.col);
        const val = state.grid[r][c];
        const key = `${r},${c}`;
        const cid = state.cellCage[r][c];
        const cage = state.cages[cid];
        const clueText = clueByPos.get(key) || '';
        const isSel = r === selR && c === selC;
        const isInCage = !isSel && cid === selCageId;
        const isConflict = check.conflictCells.has(key);
        const cellNotes = state.notes[r][c];

        btn.dataset.value = String(val);
        btn.dataset.conflict = isConflict ? 'true' : 'false';
        btn.dataset.notes = cellNotes.join('');
        btn.classList.toggle('ag-cell--selected', isSel);
        btn.classList.toggle('ag-cell--cage', isInCage);
        btn.classList.toggle('ag-cell--conflict', isConflict);

        const clueHtml = clueText ? `<span class="ag-clue" aria-hidden="true">${clueText}</span>` : '';
        let bodyHtml = '';
        if (val > 0) {
          bodyHtml = `<span class="ag-val">${val}</span>`;
        } else if (cellNotes.length > 0) {
          bodyHtml = `<span class="ag-notes" aria-hidden="true">${cellNotes.join(' ')}</span>`;
        }
        btn.innerHTML = `${clueHtml}${bodyHtml}`;

        const stateStr = val > 0 ? t(lang, 'filledState', { d: val }) : t(lang, 'emptyState');
        btn.setAttribute(
          'aria-label',
          t(lang, 'cellAria', { r: r + 1, c: c + 1, clue: formatClue(cage), state: stateStr }),
        );
      });
    }

    const eraseKey = numpadEl?.querySelector('.ag-key[data-digit="0"]');
    if (eraseKey) eraseKey.textContent = t(lang, 'erase');
  }

  buildBoard();
  buildNumpad();

  difficultySelectEl?.addEventListener('change', (e) => startNewPuzzle(e.target.value));
  newPuzzleBtn?.addEventListener('click', () => startNewPuzzle());
  restartBtn?.addEventListener('click', () => {
    state = restartCurrentPuzzle(state);
    selected = [0, 0];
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
      selected = res.pos;
      maybeRecordWin(prevStatus, state);
      render();
    }
  });
  notesBtn?.addEventListener('click', () => {
    notesMode = !notesMode;
    render();
  });

  window.addEventListener('keydown', (e) => {
    if (e.target && ['INPUT', 'SELECT', 'TEXTAREA'].includes(e.target.tagName)) return;
    if (e.key >= '1' && e.key <= '9') {
      handleDigitInput(Number(e.key));
    } else if (e.key === 'Backspace' || e.key === 'Delete' || e.key === '0') {
      handleDigitInput(0);
    } else if (e.key === 'n' || e.key === 'N') {
      notesMode = !notesMode;
      render();
    }
  });

  initSiteShell({
    rootPrefix: '../../',
    isGamePage: true,
    onLanguageChange: () => render(),
  });
}
