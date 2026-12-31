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

const GAME_ID = '024';
const STORAGE_KEY = gameStorageKey(GAME_ID);
const t = createTranslator(GAME_TRANSLATIONS);

const CHEVRON_SVG = {
  hLt: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round" d="M16 5L7 12l9 7"/></svg>',
  hGt: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round" d="M8 5l9 7-9 7"/></svg>',
  vLt: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round" d="M5 16l7-9 7 9"/></svg>',
  vGt: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round" d="M5 8l7 9 7-9"/></svg>',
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

export function initFutoshiki() {
  const saved = loadSavedData();
  let solvedStats = { ...saved.solved };
  let puzzleCounter = 1;
  let state = createInitialState({
    difficulty: saved.difficulty,
    seed: `futoshiki-${saved.difficulty}-${puzzleCounter}`,
  });
  let selected = findFirstEmpty(state) || [0, 0];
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
  const boardEl = document.getElementById('ft-board');
  const numpadEl = document.getElementById('ft-numpad');

  function findFirstEmpty(st) {
    for (let r = 0; r < st.size; r += 1) {
      for (let c = 0; c < st.size; c += 1) {
        if (st.givens[r][c] === 0) return [r, c];
      }
    }
    return [0, 0];
  }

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
    const tracks = [];
    for (let i = 0; i < state.size; i += 1) {
      tracks.push('1fr');
      if (i < state.size - 1) tracks.push('0.42fr');
    }
    const tpl = tracks.join(' ');
    boardEl.style.gridTemplateColumns = tpl;
    boardEl.style.gridTemplateRows = tpl;
    boardEl.innerHTML = '';

    const total = state.size * 2 - 1;
    for (let gr = 0; gr < total; gr += 1) {
      for (let gc = 0; gc < total; gc += 1) {
        const rEven = gr % 2 === 0;
        const cEven = gc % 2 === 0;

        if (rEven && cEven) {
          const r = gr / 2;
          const c = gc / 2;
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'ft-cell';
          btn.dataset.row = String(r);
          btn.dataset.col = String(c);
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
              boardEl.querySelector(`.ft-cell[data-row="${nr}"][data-col="${nc}"]`)?.focus();
            }
          });
          boardEl.appendChild(btn);
        } else if (rEven && !cEven) {
          const r = gr / 2;
          const c = (gc - 1) / 2;
          const sign = state.hSigns[r][c];
          const div = document.createElement('div');
          div.className = 'ft-sign';
          div.dataset.hsign = `${r},${c}`;
          div.setAttribute('aria-hidden', 'true');
          if (sign === '<') div.innerHTML = CHEVRON_SVG.hLt;
          else if (sign === '>') div.innerHTML = CHEVRON_SVG.hGt;
          boardEl.appendChild(div);
        } else if (!rEven && cEven) {
          const r = (gr - 1) / 2;
          const c = gc / 2;
          const sign = state.vSigns[r][c];
          const div = document.createElement('div');
          div.className = 'ft-sign';
          div.dataset.vsign = `${r},${c}`;
          div.setAttribute('aria-hidden', 'true');
          if (sign === '<') div.innerHTML = CHEVRON_SVG.vLt;
          else if (sign === '>') div.innerHTML = CHEVRON_SVG.vGt;
          boardEl.appendChild(div);
        } else {
          const spacer = document.createElement('div');
          spacer.setAttribute('aria-hidden', 'true');
          boardEl.appendChild(spacer);
        }
      }
    }
  }

  function buildNumpad() {
    if (!numpadEl) return;
    numpadEl.innerHTML = '';
    for (let d = 1; d <= state.size; d += 1) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'ft-key';
      btn.dataset.digit = String(d);
      btn.textContent = String(d);
      btn.addEventListener('click', () => handleDigitInput(d));
      numpadEl.appendChild(btn);
    }
    const eraseBtn = document.createElement('button');
    eraseBtn.type = 'button';
    eraseBtn.className = 'ft-key ft-key--erase';
    eraseBtn.dataset.digit = '0';
    eraseBtn.addEventListener('click', () => handleDigitInput(0));
    numpadEl.appendChild(eraseBtn);
  }

  function startNewPuzzle(difficulty = state.difficulty) {
    puzzleCounter += 1;
    state = createInitialState({
      difficulty,
      seed: `futoshiki-${difficulty}-${Date.now()}-${puzzleCounter}`,
    });
    selected = findFirstEmpty(state);
    notesMode = false;
    persist();
    buildBoard();
    buildNumpad();
    render();
  }

  function render() {
    const { lang } = settingsStore.getState();
    const check = getBoardStatus(state.size, state.hSigns, state.vSigns, state.grid);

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
      notesBtn.classList.toggle('ft-btn--active', notesMode);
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

    if (boardEl) {
      boardEl.setAttribute('aria-label', t(lang, 'boardAria', { size: state.size }));
      boardEl.querySelectorAll('.ft-cell').forEach((btn) => {
        const r = Number(btn.dataset.row);
        const c = Number(btn.dataset.col);
        const val = state.grid[r][c];
        const isGiven = state.givens[r][c] !== 0;
        const isSel = r === selR && c === selC;
        const isConflict = check.conflictCells.has(`${r},${c}`);
        const cellNotes = state.notes[r][c];

        btn.dataset.given = isGiven ? 'true' : 'false';
        btn.dataset.value = String(val);
        btn.dataset.conflict = isConflict ? 'true' : 'false';
        btn.dataset.notes = cellNotes.join('');
        btn.classList.toggle('ft-cell--given', isGiven);
        btn.classList.toggle('ft-cell--selected', isSel);
        btn.classList.toggle('ft-cell--conflict', isConflict);

        if (val > 0) {
          btn.textContent = String(val);
        } else if (cellNotes.length > 0) {
          btn.innerHTML = `<span class="ft-notes" aria-hidden="true">${cellNotes.join(' ')}</span>`;
        } else {
          btn.textContent = '';
        }

        const stateStr = isGiven
          ? t(lang, 'givenState', { d: val })
          : val > 0
            ? t(lang, 'filledState', { d: val })
            : t(lang, 'emptyState');
        btn.setAttribute('aria-label', t(lang, 'cellAria', { r: r + 1, c: c + 1, state: stateStr }));
      });

      boardEl.querySelectorAll('.ft-sign[data-hsign]').forEach((el) => {
        el.classList.toggle('ft-sign--bad', check.hBad.has(el.dataset.hsign));
      });
      boardEl.querySelectorAll('.ft-sign[data-vsign]').forEach((el) => {
        el.classList.toggle('ft-sign--bad', check.vBad.has(el.dataset.vsign));
      });
    }

    const eraseKey = numpadEl?.querySelector('.ft-key[data-digit="0"]');
    if (eraseKey) eraseKey.textContent = t(lang, 'erase');
  }

  buildBoard();
  buildNumpad();

  difficultySelectEl?.addEventListener('change', (e) => startNewPuzzle(e.target.value));
  newPuzzleBtn?.addEventListener('click', () => startNewPuzzle());
  restartBtn?.addEventListener('click', () => {
    state = restartCurrentPuzzle(state);
    selected = findFirstEmpty(state);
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
