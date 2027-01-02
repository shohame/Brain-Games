import { initSiteShell } from '../../shared/js/shell.js';
import { settingsStore } from '../../shared/js/settings.js';
import { createTranslator } from '../../shared/js/i18n.js';
import { storage, gameStorageKey } from '../../shared/js/storage.js';
import { GAME_TRANSLATIONS } from './i18n.js';
import {
  SIZE,
  VALID_DIFFICULTIES,
  getMovableIndices,
  createInitialState,
  slideTile,
  slideDirection,
  applyHint,
  undoMove,
  restartCurrentPuzzle,
} from './rules.js';

const GAME_ID = '042';
const STORAGE_KEY = gameStorageKey(GAME_ID);
const t = createTranslator(GAME_TRANSLATIONS);

function isValidPersisted(val) {
  return (
    val !== null &&
    typeof val === 'object' &&
    !Array.isArray(val) &&
    val.version === 1 &&
    VALID_DIFFICULTIES.includes(val.difficulty) &&
    val.optimalClears &&
    typeof val.optimalClears === 'object' &&
    Number.isInteger(val.optimalClears.easy) &&
    Number.isInteger(val.optimalClears.medium) &&
    Number.isInteger(val.optimalClears.hard)
  );
}

function loadSavedData() {
  return storage.readJson(
    STORAGE_KEY,
    {
      version: 1,
      difficulty: 'easy',
      optimalClears: { easy: 0, medium: 0, hard: 0 },
    },
    isValidPersisted,
  );
}

export function initEightPuzzle() {
  const saved = loadSavedData();
  let optimalClears = { ...saved.optimalClears };
  let puzzleCounter = 1;
  let state = createInitialState({
    difficulty: saved.difficulty,
    seed: `eight-${saved.difficulty}-${puzzleCounter}`,
  });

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
  const movesLabelEl = document.getElementById('moves-label');
  const movesValEl = document.getElementById('moves-val');
  const parLabelEl = document.getElementById('par-label');
  const parValEl = document.getElementById('par-val');
  const optLabelEl = document.getElementById('opt-label');
  const optValEl = document.getElementById('opt-val');
  const hintsLabelEl = document.getElementById('hints-label');
  const hintsValEl = document.getElementById('hints-val');
  const boardEl = document.getElementById('ep-board');

  function persist() {
    storage.writeJson(STORAGE_KEY, {
      version: 1,
      difficulty: state.difficulty,
      optimalClears,
    });
  }

  function maybeRecordWin(prevStatus, nextState) {
    if (prevStatus !== 'won' && nextState.status === 'won') {
      if (nextState.moves === nextState.optimalMoves) {
        optimalClears[nextState.difficulty] += 1;
        persist();
      }
    }
  }

  function handleSlideIndex(idx) {
    if (state.status !== 'playing') return;
    const prevStatus = state.status;
    const res = slideTile(state, idx);
    if (res.ok) {
      state = res.state;
      maybeRecordWin(prevStatus, state);
      render();
    }
  }

  function handleSlideDir(dir) {
    if (state.status !== 'playing') return;
    const prevStatus = state.status;
    const res = slideDirection(state, dir);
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
      seed: `eight-${difficulty}-${Date.now()}-${puzzleCounter}`,
    });
    persist();
    render();
  }

  function renderBoard(lang) {
    if (!boardEl) return;
    const movable = new Set(state.status === 'playing' ? getMovableIndices(state.tiles) : []);
    boardEl.setAttribute('aria-label', t(lang, 'boardAria'));
    boardEl.innerHTML = '';

    for (let i = 0; i < 9; i += 1) {
      const val = state.tiles[i];
      const r = Math.floor(i / SIZE);
      const c = i % SIZE;

      if (val === 0) {
        const blank = document.createElement('div');
        blank.className = 'ep-blank';
        blank.dataset.index = String(i);
        blank.dataset.value = '0';
        blank.setAttribute('aria-label', t(lang, 'blankAria', { r: r + 1, c: c + 1 }));
        boardEl.appendChild(blank);
        continue;
      }

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'ep-tile';
      btn.dataset.index = String(i);
      btn.dataset.value = String(val);
      btn.dataset.movable = movable.has(i) ? 'true' : 'false';
      btn.textContent = String(val);
      if (movable.has(i)) btn.classList.add('ep-tile--movable');
      if (val === i + 1) btn.classList.add('ep-tile--home');
      btn.setAttribute('aria-label', t(lang, 'tileAria', { num: val, r: r + 1, c: c + 1 }));
      btn.addEventListener('click', () => handleSlideIndex(i));
      boardEl.appendChild(btn);
    }
  }

  function render() {
    const { lang } = settingsStore.getState();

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

    if (movesLabelEl) movesLabelEl.textContent = t(lang, 'movesLabel');
    if (movesValEl) movesValEl.textContent = String(state.moves);
    if (parLabelEl) parLabelEl.textContent = t(lang, 'parLabel');
    if (parValEl) parValEl.textContent = String(state.optimalMoves);
    if (optLabelEl) {
      optLabelEl.textContent = t(lang, 'optClearsLabel', {
        diff: t(lang, `difficulties.${state.difficulty}`),
      });
    }
    if (optValEl) optValEl.textContent = String(optimalClears[state.difficulty]);
    if (hintsLabelEl) hintsLabelEl.textContent = t(lang, 'hintsLabel');
    if (hintsValEl) hintsValEl.textContent = String(state.hintsUsed);

    if (statusEl) {
      statusEl.className = 'game-status';
      if (state.status === 'won') {
        statusEl.textContent =
          state.moves === state.optimalMoves
            ? t(lang, 'statusWonOptimal', { moves: state.moves, par: state.optimalMoves })
            : t(lang, 'statusWonOver', { moves: state.moves, par: state.optimalMoves });
        statusEl.classList.add('game-status--win');
      } else {
        statusEl.textContent = t(lang, 'statusPlaying', { par: state.optimalMoves });
      }
      statusEl.dataset.gameStatus = state.status;
    }

    renderBoard(lang);
  }

  difficultySelectEl?.addEventListener('change', (e) => startNewPuzzle(e.target.value));
  newPuzzleBtn?.addEventListener('click', () => startNewPuzzle());
  restartBtn?.addEventListener('click', () => {
    state = restartCurrentPuzzle(state);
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

  window.addEventListener('keydown', (e) => {
    if (e.target && ['INPUT', 'SELECT', 'TEXTAREA'].includes(e.target.tagName)) return;
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      handleSlideDir('up');
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      handleSlideDir('down');
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      handleSlideDir('left');
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      handleSlideDir('right');
    }
  });

  initSiteShell({
    rootPrefix: '../../',
    isGamePage: true,
    onLanguageChange: () => render(),
  });
}
