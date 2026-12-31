import { initSiteShell } from '../../shared/js/shell.js';
import { settingsStore } from '../../shared/js/settings.js';
import { createTranslator } from '../../shared/js/i18n.js';
import { storage, gameStorageKey } from '../../shared/js/storage.js';
import { GAME_TRANSLATIONS } from './i18n.js';
import {
  UNMARKED,
  SHADED,
  CIRCLED,
  VALID_DIFFICULTIES,
  createInitialState,
  evaluateBoard,
  setCellMark,
  applyHint,
  undoMove,
  restartCurrentPuzzle,
} from './rules.js';

const GAME_ID = '026';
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

export function initHitori() {
  const saved = loadSavedData();
  let solvedStats = { ...saved.solved };
  let puzzleCounter = 1;
  let state = createInitialState({
    difficulty: saved.difficulty,
    seed: `hitori-${saved.difficulty}-${puzzleCounter}`,
  });
  let tool = 'shade'; // 'shade' | 'circle'
  let focused = [0, 0];

  const titleEl = document.getElementById('game-title');
  const subtitleEl = document.getElementById('game-subtitle');
  const rulesSummaryEl = document.getElementById('rules-summary');
  const rulesBodyEl = document.getElementById('rules-body');
  const difficultyLabelEl = document.getElementById('difficulty-label');
  const difficultySelectEl = document.getElementById('difficulty-select');
  const newPuzzleBtn = document.getElementById('new-puzzle-btn');
  const restartBtn = document.getElementById('restart-btn');
  const toolShadeBtn = document.getElementById('tool-shade-btn');
  const toolCircleBtn = document.getElementById('tool-circle-btn');
  const undoBtn = document.getElementById('undo-btn');
  const hintBtn = document.getElementById('hint-btn');
  const statusEl = document.getElementById('game-status');
  const ruleDupEl = document.getElementById('rule-dup');
  const ruleAdjEl = document.getElementById('rule-adj');
  const ruleConnEl = document.getElementById('rule-conn');
  const hintsLabelEl = document.getElementById('hints-label');
  const hintsValEl = document.getElementById('hints-val');
  const solvedLabelEl = document.getElementById('solved-label');
  const solvedValEl = document.getElementById('solved-val');
  const boardEl = document.getElementById('ht-board');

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
    const cur = state.marks[r][c];
    const targetMark =
      mode === 'shade'
        ? cur === SHADED
          ? UNMARKED
          : SHADED
        : cur === CIRCLED
          ? UNMARKED
          : CIRCLED;
    const res = setCellMark(state, r, c, targetMark);
    if (res.ok) {
      state = res.state;
      focused = [r, c];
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
        btn.className = 'ht-cell';
        btn.dataset.row = String(r);
        btn.dataset.col = String(c);
        btn.textContent = String(state.numbers[r][c]);

        btn.addEventListener('click', () => applyToggle(r, c, tool));
        btn.addEventListener('contextmenu', (e) => {
          e.preventDefault();
          applyToggle(r, c, 'circle');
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
            boardEl.querySelector(`.ht-cell[data-row="${nr}"][data-col="${nc}"]`)?.focus();
            return;
          }
          if (e.key === 'c' || e.key === 'C') {
            e.preventDefault();
            applyToggle(r, c, 'circle');
          } else if (e.key === 'Backspace' || e.key === 'Delete') {
            e.preventDefault();
            const res = setCellMark(state, r, c, UNMARKED);
            if (res.ok) {
              state = res.state;
              render();
            }
          }
        });
        boardEl.appendChild(btn);
      }
    }
  }

  function startNewPuzzle(difficulty = state.difficulty) {
    puzzleCounter += 1;
    state = createInitialState({
      difficulty,
      seed: `hitori-${difficulty}-${Date.now()}-${puzzleCounter}`,
    });
    focused = [0, 0];
    persist();
    buildBoard();
    render();
  }

  function render() {
    const { lang } = settingsStore.getState();
    const check = evaluateBoard(state.numbers, state.marks);
    const noDup = check.duplicateCells.size === 0;
    const noAdj = check.adjacentBlackCells.size === 0;
    const conn = check.whiteConnected;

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
    if (toolShadeBtn) {
      toolShadeBtn.textContent = t(lang, 'toolShade');
      toolShadeBtn.classList.toggle('ht-btn--active', tool === 'shade');
      toolShadeBtn.setAttribute('aria-pressed', tool === 'shade' ? 'true' : 'false');
    }
    if (toolCircleBtn) {
      toolCircleBtn.textContent = t(lang, 'toolCircle');
      toolCircleBtn.classList.toggle('ht-btn--active', tool === 'circle');
      toolCircleBtn.setAttribute('aria-pressed', tool === 'circle' ? 'true' : 'false');
    }
    if (undoBtn) {
      undoBtn.textContent = t(lang, 'undo');
      undoBtn.disabled = state.history.length === 0 || state.status === 'won';
    }
    if (hintBtn) {
      hintBtn.textContent = t(lang, 'hint');
      hintBtn.disabled = state.status === 'won';
    }

    if (ruleDupEl) {
      ruleDupEl.textContent = `${noDup ? '✓' : '•'} ${t(lang, 'ruleNoDup')}`;
      ruleDupEl.className = `ht-rule-badge ${noDup ? 'ht-rule-badge--ok' : ''}`;
    }
    if (ruleAdjEl) {
      ruleAdjEl.textContent = `${noAdj ? '✓' : '✗'} ${t(lang, 'ruleNoAdj')}`;
      ruleAdjEl.className = `ht-rule-badge ${noAdj ? 'ht-rule-badge--ok' : 'ht-rule-badge--bad'}`;
    }
    if (ruleConnEl) {
      ruleConnEl.textContent = `${conn ? '✓' : '✗'} ${t(lang, 'ruleConnected')}`;
      ruleConnEl.className = `ht-rule-badge ${conn ? 'ht-rule-badge--ok' : 'ht-rule-badge--bad'}`;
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
      } else if (!noAdj || !conn) {
        statusEl.textContent = t(lang, 'statusRuleBroken');
        statusEl.classList.add('game-status--loss');
      } else {
        statusEl.textContent = t(lang, 'statusPlaying');
      }
      statusEl.dataset.gameStatus = state.status;
    }

    if (boardEl) {
      boardEl.setAttribute('aria-label', t(lang, 'boardAria', { size: state.size }));
      boardEl.querySelectorAll('.ht-cell').forEach((btn) => {
        const r = Number(btn.dataset.row);
        const c = Number(btn.dataset.col);
        const mark = state.marks[r][c];
        const key = `${r},${c}`;
        const isDup = check.duplicateCells.has(key);
        const isAdjBad = check.adjacentBlackCells.has(key);

        btn.dataset.mark = String(mark);
        btn.classList.toggle('ht-cell--shaded', mark === SHADED);
        btn.classList.toggle('ht-cell--circled', mark === CIRCLED);
        btn.classList.toggle('ht-cell--dup', mark !== SHADED && isDup);
        btn.classList.toggle('ht-cell--adj-bad', isAdjBad);

        const stateStr =
          mark === SHADED
            ? t(lang, 'stateShaded')
            : mark === CIRCLED
              ? t(lang, 'stateCircled')
              : t(lang, 'stateUnmarked');
        btn.setAttribute(
          'aria-label',
          t(lang, 'cellAria', { r: r + 1, c: c + 1, n: state.numbers[r][c], state: stateStr }),
        );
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
  toolShadeBtn?.addEventListener('click', () => {
    tool = 'shade';
    render();
  });
  toolCircleBtn?.addEventListener('click', () => {
    tool = 'circle';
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
