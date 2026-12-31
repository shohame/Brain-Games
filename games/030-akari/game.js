import { initSiteShell } from '../../shared/js/shell.js';
import { settingsStore } from '../../shared/js/settings.js';
import { createTranslator } from '../../shared/js/i18n.js';
import { storage, gameStorageKey } from '../../shared/js/storage.js';
import { GAME_TRANSLATIONS } from './i18n.js';
import {
  WHITE,
  EMPTY,
  LAMP,
  CROSS,
  VALID_DIFFICULTIES,
  isNumberedWall,
  createInitialState,
  evaluateBoard,
  setCellMark,
  applyHint,
  undoMove,
  restartCurrentPuzzle,
} from './rules.js';

const GAME_ID = '030';
const STORAGE_KEY = gameStorageKey(GAME_ID);
const t = createTranslator(GAME_TRANSLATIONS);

const LAMP_SVG = `<svg class="ak-lamp-svg" viewBox="0 0 32 32" aria-hidden="true">
  <circle cx="16" cy="14" r="8.5" fill="#f59e0b" stroke="#b45309" stroke-width="2" />
  <circle cx="16" cy="14" r="4" fill="#fef08a" />
  <rect x="12.5" y="23" width="7" height="3.2" rx="1.2" fill="#475569" />
  <line x1="16" y1="2" x2="16" y2="4" stroke="#d97706" stroke-width="2" stroke-linecap="round" />
  <line x1="5" y1="14" x2="3" y2="14" stroke="#d97706" stroke-width="2" stroke-linecap="round" />
  <line x1="27" y1="14" x2="29" y2="14" stroke="#d97706" stroke-width="2" stroke-linecap="round" />
</svg>`;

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

export function initAkari() {
  const saved = loadSavedData();
  let solvedStats = { ...saved.solved };
  let puzzleCounter = 1;
  let state = createInitialState({
    difficulty: saved.difficulty,
    seed: `akari-${saved.difficulty}-${puzzleCounter}`,
  });
  let tool = 'lamp'; // 'lamp' | 'cross'

  const titleEl = document.getElementById('game-title');
  const subtitleEl = document.getElementById('game-subtitle');
  const rulesSummaryEl = document.getElementById('rules-summary');
  const rulesBodyEl = document.getElementById('rules-body');
  const difficultyLabelEl = document.getElementById('difficulty-label');
  const difficultySelectEl = document.getElementById('difficulty-select');
  const newPuzzleBtn = document.getElementById('new-puzzle-btn');
  const restartBtn = document.getElementById('restart-btn');
  const toolLampBtn = document.getElementById('tool-lamp-btn');
  const toolCrossBtn = document.getElementById('tool-cross-btn');
  const undoBtn = document.getElementById('undo-btn');
  const hintBtn = document.getElementById('hint-btn');
  const statusEl = document.getElementById('game-status');
  const litBadgeEl = document.getElementById('lit-badge');
  const wallsBadgeEl = document.getElementById('walls-badge');
  const conflictBadgeEl = document.getElementById('conflict-badge');
  const hintsLabelEl = document.getElementById('hints-label');
  const hintsValEl = document.getElementById('hints-val');
  const solvedLabelEl = document.getElementById('solved-label');
  const solvedValEl = document.getElementById('solved-val');
  const boardEl = document.getElementById('ak-board');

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
    if (state.status !== 'playing' || state.board[r][c] !== WHITE) return;
    const prevStatus = state.status;
    const cur = state.marks[r][c];
    const target =
      mode === 'lamp'
        ? cur === LAMP
          ? EMPTY
          : LAMP
        : cur === CROSS
          ? EMPTY
          : CROSS;
    const res = setCellMark(state, r, c, target);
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
      seed: `akari-${difficulty}-${Date.now()}-${puzzleCounter}`,
    });
    persist();
    render();
  }

  function focusCell(r, c) {
    const el = boardEl?.querySelector(`.ak-cell[data-row="${r}"][data-col="${c}"]`);
    if (el) el.focus({ preventScroll: true });
  }

  function renderBoard(lang, check) {
    if (!boardEl) return;
    const activeEl = document.activeElement;
    const focused =
      activeEl && activeEl.classList && activeEl.classList.contains('ak-cell')
        ? { r: Number(activeEl.dataset.row), c: Number(activeEl.dataset.col) }
        : null;

    boardEl.style.setProperty('--ak-size', String(state.size));
    boardEl.setAttribute('aria-label', t(lang, 'boardAria', { size: state.size }));
    boardEl.innerHTML = '';

    for (let r = 0; r < state.size; r += 1) {
      for (let c = 0; c < state.size; c += 1) {
        const cellVal = state.board[r][c];
        const key = `${r},${c}`;

        if (cellVal !== WHITE) {
          const wallDiv = document.createElement('div');
          wallDiv.className = 'ak-cell ak-cell--wall';
          wallDiv.dataset.row = String(r);
          wallDiv.dataset.col = String(c);
          wallDiv.dataset.wall = 'true';
          if (isNumberedWall(cellVal)) {
            wallDiv.textContent = String(cellVal);
            wallDiv.dataset.clue = String(cellVal);
            if (check.errorWalls.has(key)) wallDiv.classList.add('ak-cell--wall-err');
            else if (check.satisfiedWalls.has(key)) wallDiv.classList.add('ak-cell--wall-ok');
            wallDiv.setAttribute('aria-label', t(lang, 'wallClueAria', { r: r + 1, c: c + 1, clue: cellVal }));
          } else {
            wallDiv.setAttribute('aria-label', t(lang, 'wallAria', { r: r + 1, c: c + 1 }));
          }
          boardEl.appendChild(wallDiv);
          continue;
        }

        const mark = state.marks[r][c];
        const isLit = check.lit[r][c];
        const isConflict = check.conflictLamps.has(key);

        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'ak-cell';
        btn.dataset.row = String(r);
        btn.dataset.col = String(c);
        btn.dataset.wall = 'false';
        btn.dataset.mark = String(mark);
        btn.dataset.lit = isLit ? 'true' : 'false';

        if (isLit) btn.classList.add('ak-cell--lit');
        if (mark === LAMP) {
          btn.classList.add('ak-cell--lamp');
          btn.innerHTML = LAMP_SVG;
        } else if (mark === CROSS) {
          btn.innerHTML = '<span class="ak-cross" aria-hidden="true">×</span>';
        }
        if (isConflict) btn.classList.add('ak-cell--conflict');

        const stateText =
          mark === LAMP
            ? t(lang, 'stateLamp')
            : mark === CROSS
              ? t(lang, 'stateCross')
              : isLit
                ? t(lang, 'stateLit')
                : t(lang, 'stateDark');
        btn.setAttribute('aria-label', t(lang, 'cellAria', { r: r + 1, c: c + 1, state: stateText }));

        btn.addEventListener('click', () => applyToggle(r, c, tool));
        btn.addEventListener('contextmenu', (e) => {
          e.preventDefault();
          applyToggle(r, c, 'cross');
        });
        btn.addEventListener('keydown', (e) => {
          if (e.key === 'x' || e.key === 'X') {
            e.preventDefault();
            applyToggle(r, c, 'cross');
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
    const check = evaluateBoard(state.board, state.marks);
    const hasError = !check.noConflicts || check.errorWalls.size > 0;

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
    if (toolLampBtn) {
      toolLampBtn.textContent = t(lang, 'toolLamp');
      toolLampBtn.classList.toggle('ak-btn--active', tool === 'lamp');
      toolLampBtn.setAttribute('aria-pressed', tool === 'lamp' ? 'true' : 'false');
    }
    if (toolCrossBtn) {
      toolCrossBtn.textContent = t(lang, 'toolCross');
      toolCrossBtn.classList.toggle('ak-btn--active', tool === 'cross');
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

    if (litBadgeEl) {
      litBadgeEl.textContent = `${check.allLit ? '✓' : '•'} ${t(lang, 'litBadge', { lit: check.litWhite, total: check.totalWhite })}`;
      litBadgeEl.className = `ak-pill ${check.allLit ? 'ak-pill--ok' : ''}`;
    }
    if (wallsBadgeEl) {
      wallsBadgeEl.textContent = `${check.allWallsOk ? '✓' : '•'} ${t(lang, 'wallsBadge', { sat: check.satisfiedWalls.size, total: check.totalNumberedWalls })}`;
      wallsBadgeEl.className = `ak-pill ${check.allWallsOk ? 'ak-pill--ok' : check.errorWalls.size > 0 ? 'ak-pill--bad' : ''}`;
    }
    if (conflictBadgeEl) {
      conflictBadgeEl.textContent = `${check.noConflicts ? '✓' : '✕'} ${check.noConflicts ? t(lang, 'conflictsOk') : t(lang, 'conflictsBad')}`;
      conflictBadgeEl.className = `ak-pill ${check.noConflicts ? 'ak-pill--ok' : 'ak-pill--bad'}`;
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
  toolLampBtn?.addEventListener('click', () => {
    tool = 'lamp';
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
