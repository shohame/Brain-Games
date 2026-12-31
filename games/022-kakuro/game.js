import { initSiteShell } from '../../shared/js/shell.js';
import { settingsStore } from '../../shared/js/settings.js';
import { createTranslator } from '../../shared/js/i18n.js';
import { storage, gameStorageKey } from '../../shared/js/storage.js';
import { GAME_TRANSLATIONS } from './i18n.js';
import {
  VALID_DIFFICULTIES,
  createInitialState,
  getRunStatus,
  setCellValue,
  toggleCellNote,
  applyHint,
  undoMove,
  restartCurrentPuzzle,
} from './rules.js';

const GAME_ID = '022';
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

export function initKakuro() {
  const saved = loadSavedData();
  let solvedStats = { ...saved.solved };
  let puzzleCounter = 1;
  let state = createInitialState({
    difficulty: saved.difficulty,
    seed: `kakuro-${saved.difficulty}-${puzzleCounter}`,
  });
  let selected = findFirstPlayable(state);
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
  const runHelperEl = document.getElementById('kk-run-helper');
  const boardEl = document.getElementById('kk-board');
  const numpadEl = document.getElementById('kk-numpad');

  function findFirstPlayable(st) {
    for (let r = 0; r < st.rows; r += 1) {
      for (let c = 0; c < st.cols; c += 1) {
        if (st.layout[r][c] === '.') return [r, c];
      }
    }
    return [1, 1];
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

  function moveFocusInDir(r, c, dr, dc) {
    let nr = r;
    let nc = c;
    for (let step = 0; step < Math.max(state.rows, state.cols); step += 1) {
      nr = (nr + dr + state.rows) % state.rows;
      nc = (nc + dc + state.cols) % state.cols;
      if (state.layout[nr][nc] === '.') {
        selected = [nr, nc];
        render();
        boardEl?.querySelector(`.kk-cell[data-row="${nr}"][data-col="${nc}"]`)?.focus();
        break;
      }
    }
  }

  function buildBoard() {
    if (!boardEl) return;
    boardEl.style.gridTemplateColumns = `repeat(${state.cols}, 1fr)`;
    boardEl.style.gridTemplateRows = `repeat(${state.rows}, 1fr)`;
    boardEl.innerHTML = '';

    for (let r = 0; r < state.rows; r += 1) {
      for (let c = 0; c < state.cols; c += 1) {
        if (state.layout[r][c] !== '.') {
          const div = document.createElement('div');
          div.className = 'kk-block';
          const clue = state.clues[r][c];
          if (clue && (clue.right || clue.down)) {
            div.innerHTML = `
              <svg class="kk-clue-svg" viewBox="0 0 100 100" aria-hidden="true">
                <line class="kk-clue-diag" x1="0" y1="0" x2="100" y2="100" />
                ${clue.right ? `<text class="kk-clue-text" x="72" y="38" text-anchor="middle">${clue.right}</text>` : ''}
                ${clue.down ? `<text class="kk-clue-text" x="30" y="84" text-anchor="middle">${clue.down}</text>` : ''}
              </svg>
            `;
          }
          boardEl.appendChild(div);
        } else {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'kk-cell';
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
              moveFocusInDir(r, c, delta[0], delta[1]);
            }
          });
          boardEl.appendChild(btn);
        }
      }
    }
  }

  function buildNumpad() {
    if (!numpadEl) return;
    numpadEl.innerHTML = '';
    for (let d = 1; d <= 9; d += 1) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'kk-key';
      btn.dataset.digit = String(d);
      btn.textContent = String(d);
      btn.addEventListener('click', () => handleDigitInput(d));
      numpadEl.appendChild(btn);
    }
    const eraseBtn = document.createElement('button');
    eraseBtn.type = 'button';
    eraseBtn.className = 'kk-key kk-key--erase';
    eraseBtn.dataset.digit = '0';
    eraseBtn.addEventListener('click', () => handleDigitInput(0));
    numpadEl.appendChild(eraseBtn);
  }

  function startNewPuzzle(difficulty = state.difficulty) {
    puzzleCounter += 1;
    state = createInitialState({
      difficulty,
      seed: `kakuro-${difficulty}-${Date.now()}-${puzzleCounter}`,
    });
    selected = findFirstPlayable(state);
    notesMode = false;
    persist();
    buildBoard();
    render();
  }

  function render() {
    const { lang } = settingsStore.getState();
    const runStatus = getRunStatus(state.runs, state.grid);

    let emptyCount = 0;
    for (let r = 0; r < state.rows; r += 1) {
      for (let c = 0; c < state.cols; c += 1) {
        if (state.layout[r][c] === '.' && state.grid[r][c] === 0) emptyCount += 1;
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
        (d) => `<option value="${d}">${t(lang, `difficulties.${d}`)}</option>`,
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
      notesBtn.classList.toggle('kk-btn--active', notesMode);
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
      } else if (runStatus.conflictCells.size > 0) {
        statusEl.textContent = t(lang, 'statusConflict');
        statusEl.classList.add('game-status--loss');
      } else {
        statusEl.textContent = t(lang, 'statusPlaying', { empty: emptyCount });
      }
      statusEl.dataset.gameStatus = state.status;
    }

    const [selR, selC] = selected || [-1, -1];
    const activeRuns = state.runs.filter((run) =>
      run.cells.some(([rr, cc]) => rr === selR && cc === selC),
    );
    const activeRunCells = new Set();
    for (const run of activeRuns) {
      for (const [rr, cc] of run.cells) activeRunCells.add(`${rr},${cc}`);
    }

    if (runHelperEl) {
      const across = activeRuns.find((run) => run.dir === 'across');
      const down = activeRuns.find((run) => run.dir === 'down');
      const badges = [];
      if (across) {
        const cur = across.cells.reduce((acc, [rr, cc]) => acc + state.grid[rr][cc], 0);
        badges.push(`<span class="kk-run-badge">${t(lang, 'acrossHelper', { cur, target: across.sum })}</span>`);
      }
      if (down) {
        const cur = down.cells.reduce((acc, [rr, cc]) => acc + state.grid[rr][cc], 0);
        badges.push(`<span class="kk-run-badge">${t(lang, 'downHelper', { cur, target: down.sum })}</span>`);
      }
      runHelperEl.innerHTML = badges.join('');
    }

    if (boardEl) {
      boardEl.setAttribute('aria-label', t(lang, 'boardAria', { rows: state.rows, cols: state.cols }));
      boardEl.querySelectorAll('.kk-cell').forEach((btn) => {
        const r = Number(btn.dataset.row);
        const c = Number(btn.dataset.col);
        const val = state.grid[r][c];
        const key = `${r},${c}`;
        const isSel = r === selR && c === selC;
        const isInRun = !isSel && activeRunCells.has(key);
        const isConflict = runStatus.conflictCells.has(key);
        const cellNotes = state.notes[r][c];

        btn.dataset.value = String(val);
        btn.dataset.conflict = isConflict ? 'true' : 'false';
        btn.dataset.notes = cellNotes.join('');
        btn.classList.toggle('kk-cell--selected', isSel);
        btn.classList.toggle('kk-cell--run', isInRun);
        btn.classList.toggle('kk-cell--conflict', isConflict);

        if (val > 0) {
          btn.textContent = String(val);
        } else if (cellNotes.length > 0) {
          let html = '<span class="kk-notes" aria-hidden="true">';
          for (let d = 1; d <= 9; d += 1) {
            html += `<span class="kk-note-digit">${cellNotes.includes(d) ? d : ''}</span>`;
          }
          html += '</span>';
          btn.innerHTML = html;
        } else {
          btn.textContent = '';
        }

        const stateStr = val > 0 ? t(lang, 'filledState', { d: val }) : t(lang, 'emptyState');
        btn.setAttribute('aria-label', t(lang, 'cellAria', { r: r + 1, c: c + 1, state: stateStr }));
      });
    }

    const eraseKey = numpadEl?.querySelector('.kk-key[data-digit="0"]');
    if (eraseKey) eraseKey.textContent = t(lang, 'erase');
  }

  buildBoard();
  buildNumpad();

  difficultySelectEl?.addEventListener('change', (e) => startNewPuzzle(e.target.value));
  newPuzzleBtn?.addEventListener('click', () => startNewPuzzle());
  restartBtn?.addEventListener('click', () => {
    state = restartCurrentPuzzle(state);
    selected = findFirstPlayable(state);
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
