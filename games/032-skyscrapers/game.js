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
  toggleNote,
  applyHint,
  undoMove,
  restartCurrentPuzzle,
} from './rules.js';

const GAME_ID = '032';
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

export function initSkyscrapers() {
  const saved = loadSavedData();
  let solvedStats = { ...saved.solved };
  let puzzleCounter = 1;
  let state = createInitialState({
    difficulty: saved.difficulty,
    seed: `skyscrapers-${saved.difficulty}-${puzzleCounter}`,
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
  const notesBtn = document.getElementById('notes-btn');
  const undoBtn = document.getElementById('undo-btn');
  const hintBtn = document.getElementById('hint-btn');
  const statusEl = document.getElementById('game-status');
  const remLabelEl = document.getElementById('rem-label');
  const remValEl = document.getElementById('rem-val');
  const latinBadgeEl = document.getElementById('latin-badge');
  const visBadgeEl = document.getElementById('vis-badge');
  const hintsLabelEl = document.getElementById('hints-label');
  const hintsValEl = document.getElementById('hints-val');
  const solvedLabelEl = document.getElementById('solved-label');
  const solvedValEl = document.getElementById('solved-val');
  const boardEl = document.getElementById('sk-board');
  const keypadEl = document.getElementById('sk-keypad');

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
    const prevStatus = state.status;
    let res;
    if (digit === 0) {
      res = setCellValue(state, r, c, 0);
    } else if (notesMode) {
      res = toggleNote(state, r, c, digit);
    } else {
      res = setCellValue(state, r, c, digit);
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
      seed: `skyscrapers-${difficulty}-${Date.now()}-${puzzleCounter}`,
    });
    selected = [0, 0];
    notesMode = false;
    persist();
    render();
  }

  function focusCell(r, c) {
    selected = [r, c];
    render();
    const el = boardEl?.querySelector(`.sk-cell[data-row="${r}"][data-col="${c}"]`);
    if (el) el.focus({ preventScroll: true });
  }

  function makeClueEl(lang, side, idx, val, status) {
    const div = document.createElement('div');
    div.className = `sk-clue${status === 'ok' ? ' sk-clue--ok' : status === 'err' ? ' sk-clue--err' : ''}`;
    if (val > 0) {
      div.textContent = String(val);
      div.setAttribute(
        'aria-label',
        t(lang, 'clueAria', { side: t(lang, `sides.${side}`), index: idx + 1, clue: val }),
      );
    }
    return div;
  }

  function renderBoard(lang, check) {
    if (!boardEl) return;
    const activeEl = document.activeElement;
    const hadFocus = activeEl && activeEl.classList && activeEl.classList.contains('sk-cell');

    boardEl.style.setProperty('--sk-size', String(state.size));
    boardEl.setAttribute('aria-label', t(lang, 'boardAria', { size: state.size }));
    boardEl.innerHTML = '';

    // Top row: corner + top clues + corner
    const tl = document.createElement('div');
    tl.className = 'sk-corner';
    boardEl.appendChild(tl);
    for (let c = 0; c < state.size; c += 1) {
      boardEl.appendChild(makeClueEl(lang, 'top', c, state.clues.top[c], check.topStatus[c]));
    }
    const tr = document.createElement('div');
    tr.className = 'sk-corner';
    boardEl.appendChild(tr);

    // Middle rows: left clue + cells + right clue
    for (let r = 0; r < state.size; r += 1) {
      boardEl.appendChild(makeClueEl(lang, 'left', r, state.clues.left[r], check.leftStatus[r]));

      for (let c = 0; c < state.size; c += 1) {
        const val = state.grid[r][c];
        const cellNotes = state.notes[r][c];
        const isSel = selected && selected[0] === r && selected[1] === c;
        const isConflict = check.duplicateCells.has(`${r},${c}`);

        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'sk-cell';
        btn.dataset.row = String(r);
        btn.dataset.col = String(c);
        btn.dataset.value = String(val);
        btn.dataset.notes = cellNotes.join(',');

        if (isSel) btn.classList.add('sk-cell--selected');
        if (isConflict) btn.classList.add('sk-cell--conflict');

        if (val > 0) {
          const pct = Math.round((val / state.size) * 100);
          btn.innerHTML = `<span class="sk-bar" style="height:${pct}%" aria-hidden="true"></span><span class="sk-digit">${val}</span>`;
        } else if (cellNotes.length > 0) {
          let html = '<span class="sk-notes" aria-hidden="true">';
          for (let d = 1; d <= state.size; d += 1) {
            html += `<span>${cellNotes.includes(d) ? d : ''}</span>`;
          }
          html += '</span>';
          btn.innerHTML = html;
        }

        const stateText = val > 0 ? t(lang, 'filledState', { d: val }) : t(lang, 'emptyState');
        btn.setAttribute('aria-label', t(lang, 'cellAria', { r: r + 1, c: c + 1, state: stateText }));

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

      boardEl.appendChild(makeClueEl(lang, 'right', r, state.clues.right[r], check.rightStatus[r]));
    }

    // Bottom row: corner + bottom clues + corner
    const bl = document.createElement('div');
    bl.className = 'sk-corner';
    boardEl.appendChild(bl);
    for (let c = 0; c < state.size; c += 1) {
      boardEl.appendChild(makeClueEl(lang, 'bottom', c, state.clues.bottom[c], check.bottomStatus[c]));
    }
    const br = document.createElement('div');
    br.className = 'sk-corner';
    boardEl.appendChild(br);

    if (hadFocus && selected) {
      const el = boardEl.querySelector(`.sk-cell[data-row="${selected[0]}"][data-col="${selected[1]}"]`);
      if (el) el.focus({ preventScroll: true });
    }
  }

  function renderKeypad(lang) {
    if (!keypadEl) return;
    keypadEl.setAttribute('aria-label', t(lang, 'keypadAria'));
    keypadEl.innerHTML = '';
    for (let d = 1; d <= state.size; d += 1) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'sk-key';
      btn.dataset.digit = String(d);
      btn.textContent = String(d);
      btn.addEventListener('click', () => handleDigitInput(d));
      keypadEl.appendChild(btn);
    }
    const eraseBtn = document.createElement('button');
    eraseBtn.type = 'button';
    eraseBtn.className = 'sk-key sk-key--erase';
    eraseBtn.dataset.digit = '0';
    eraseBtn.textContent = t(lang, 'erase');
    eraseBtn.addEventListener('click', () => handleDigitInput(0));
    keypadEl.appendChild(eraseBtn);
  }

  function render() {
    const { lang } = settingsStore.getState();
    const check = evaluateBoard(state.size, state.clues, state.grid);
    const hasError = !check.latinOk || check.hasClueError;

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
    if (notesBtn) {
      notesBtn.textContent = notesMode ? t(lang, 'notesOn') : t(lang, 'notesOff');
      notesBtn.classList.toggle('sk-btn--active', notesMode);
      notesBtn.setAttribute('aria-pressed', notesMode ? 'true' : 'false');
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
    if (latinBadgeEl) {
      latinBadgeEl.textContent = `${check.latinOk ? '✓' : '✕'} ${check.latinOk ? t(lang, 'latinOk') : t(lang, 'latinBad')}`;
      latinBadgeEl.className = `sk-pill ${check.latinOk ? 'sk-pill--ok' : 'sk-pill--bad'}`;
    }
    if (visBadgeEl) {
      visBadgeEl.textContent = `${check.allCluesOk ? '✓' : check.hasClueError ? '✕' : '•'} ${
        check.allCluesOk ? t(lang, 'visOk') : check.hasClueError ? t(lang, 'visBad') : t(lang, 'visOpen')
      }`;
      visBadgeEl.className = `sk-pill ${
        check.allCluesOk ? 'sk-pill--ok' : check.hasClueError ? 'sk-pill--bad' : ''
      }`;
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
        statusEl.textContent = t(lang, 'statusPlaying', { size: state.size });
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
    selected = [0, 0];
    notesMode = false;
    render();
  });
  notesBtn?.addEventListener('click', () => {
    notesMode = !notesMode;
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
    if (e.key >= '1' && e.key <= String(state.size)) {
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
