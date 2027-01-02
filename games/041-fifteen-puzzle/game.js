import { initSiteShell } from '../../shared/js/shell.js';
import { settingsStore } from '../../shared/js/settings.js';
import { createTranslator } from '../../shared/js/i18n.js';
import { storage, gameStorageKey } from '../../shared/js/storage.js';
import { GAME_TRANSLATIONS } from './i18n.js';
import {
  SIZE,
  VALID_DIFFICULTIES,
  countInPlace,
  getMovableIndices,
  createInitialState,
  slideTile,
  slideDirection,
  applyHint,
  undoMove,
  restartCurrentPuzzle,
} from './rules.js';

const GAME_ID = '041';
const STORAGE_KEY = gameStorageKey(GAME_ID);
const t = createTranslator(GAME_TRANSLATIONS);

function isValidPersisted(val) {
  return (
    val !== null &&
    typeof val === 'object' &&
    !Array.isArray(val) &&
    val.version === 1 &&
    VALID_DIFFICULTIES.includes(val.difficulty) &&
    val.bestMoves &&
    typeof val.bestMoves === 'object'
  );
}

function loadSavedData() {
  return storage.readJson(
    STORAGE_KEY,
    {
      version: 1,
      difficulty: 'easy',
      bestMoves: { easy: null, medium: null, hard: null },
    },
    isValidPersisted,
  );
}

export function initFifteenPuzzle() {
  const saved = loadSavedData();
  let bestMoves = {
    easy: saved.bestMoves.easy ?? null,
    medium: saved.bestMoves.medium ?? null,
    hard: saved.bestMoves.hard ?? null,
  };
  let puzzleCounter = 1;
  let state = createInitialState({
    difficulty: saved.difficulty,
    seed: `fifteen-${saved.difficulty}-${puzzleCounter}`,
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
  const inPlaceBadgeEl = document.getElementById('inplace-badge');
  const bestLabelEl = document.getElementById('best-label');
  const bestValEl = document.getElementById('best-val');
  const hintsLabelEl = document.getElementById('hints-label');
  const hintsValEl = document.getElementById('hints-val');
  const boardEl = document.getElementById('fp-board');

  function persist() {
    storage.writeJson(STORAGE_KEY, {
      version: 1,
      difficulty: state.difficulty,
      bestMoves,
    });
  }

  function maybeRecordWin(prevStatus, nextState) {
    if (prevStatus !== 'won' && nextState.status === 'won') {
      const curBest = bestMoves[nextState.difficulty];
      if (curBest === null || nextState.moves < curBest) {
        bestMoves[nextState.difficulty] = nextState.moves;
      }
      persist();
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
      seed: `fifteen-${difficulty}-${Date.now()}-${puzzleCounter}`,
    });
    persist();
    render();
  }

  function renderBoard(lang) {
    if (!boardEl) return;
    const movable = new Set(state.status === 'playing' ? getMovableIndices(state.tiles) : []);
    boardEl.setAttribute('aria-label', t(lang, 'boardAria'));
    boardEl.innerHTML = '';

    for (let i = 0; i < 16; i += 1) {
      const val = state.tiles[i];
      const r = Math.floor(i / SIZE);
      const c = i % SIZE;

      if (val === 0) {
        const blank = document.createElement('div');
        blank.className = 'fp-blank';
        blank.dataset.index = String(i);
        blank.dataset.value = '0';
        blank.setAttribute('aria-label', t(lang, 'blankAria', { r: r + 1, c: c + 1 }));
        boardEl.appendChild(blank);
        continue;
      }

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'fp-tile';
      btn.dataset.index = String(i);
      btn.dataset.value = String(val);
      btn.dataset.movable = movable.has(i) ? 'true' : 'false';
      btn.textContent = String(val);
      if (movable.has(i)) btn.classList.add('fp-tile--movable');
      if (val === i + 1) btn.classList.add('fp-tile--home');
      btn.setAttribute('aria-label', t(lang, 'tileAria', { num: val, r: r + 1, c: c + 1 }));
      btn.addEventListener('click', () => handleSlideIndex(i));
      boardEl.appendChild(btn);
    }
  }

  function render() {
    const { lang } = settingsStore.getState();
    const inPlace = countInPlace(state.tiles);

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
    if (inPlaceBadgeEl) {
      inPlaceBadgeEl.textContent = t(lang, 'inPlaceBadge', { cnt: inPlace });
      inPlaceBadgeEl.className = `fp-pill ${inPlace === 15 ? 'fp-pill--ok' : ''}`;
    }
    if (bestLabelEl) {
      bestLabelEl.textContent = t(lang, 'bestLabel', {
        diff: t(lang, `difficulties.${state.difficulty}`),
      });
    }
    if (bestValEl) {
      const b = bestMoves[state.difficulty];
      bestValEl.textContent = b === null ? '—' : String(b);
    }
    if (hintsLabelEl) hintsLabelEl.textContent = t(lang, 'hintsLabel');
    if (hintsValEl) hintsValEl.textContent = String(state.hintsUsed);

    if (statusEl) {
      statusEl.className = 'game-status';
      if (state.status === 'won') {
        statusEl.textContent = t(lang, 'statusWon', { moves: state.moves });
        statusEl.classList.add('game-status--win');
      } else {
        statusEl.textContent = t(lang, 'statusPlaying');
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
