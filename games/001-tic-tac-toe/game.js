import { initSiteShell } from '../../shared/js/shell.js';
import { settingsStore } from '../../shared/js/settings.js';
import { createTranslator } from '../../shared/js/i18n.js';
import { storage, gameStorageKey } from '../../shared/js/storage.js';
import { createRng } from '../../shared/js/rng.js';
import { GAME_TRANSLATIONS } from './i18n.js';
import {
  createInitialState,
  applyMove,
  chooseAiMove,
  VALID_MODES,
  VALID_DIFFICULTIES,
} from './rules.js';

const GAME_ID = '001';
const STORAGE_KEY = gameStorageKey(GAME_ID);
const AI_DELAY_MS = 220;

const t = createTranslator(GAME_TRANSLATIONS);

function isValidPersistedData(val) {
  return (
    val !== null &&
    typeof val === 'object' &&
    !Array.isArray(val) &&
    val.version === 1 &&
    VALID_MODES.includes(val.mode) &&
    VALID_DIFFICULTIES.includes(val.difficulty) &&
    val.scores &&
    typeof val.scores === 'object' &&
    Number.isInteger(val.scores.X) &&
    Number.isInteger(val.scores.O) &&
    Number.isInteger(val.scores.draw)
  );
}

function loadSavedData() {
  return storage.readJson(
    STORAGE_KEY,
    {
      version: 1,
      mode: 'computer',
      difficulty: 'medium',
      scores: { X: 0, O: 0, draw: 0 },
    },
    isValidPersistedData,
  );
}

function markSvg(mark) {
  if (mark === 'X') {
    return `<svg class="ttt-mark" viewBox="0 0 64 64" aria-hidden="true">
      <line x1="14" y1="14" x2="50" y2="50" stroke="currentColor" stroke-width="8" stroke-linecap="round"/>
      <line x1="50" y1="14" x2="14" y2="50" stroke="currentColor" stroke-width="8" stroke-linecap="round"/>
    </svg>`;
  }
  if (mark === 'O') {
    return `<svg class="ttt-mark" viewBox="0 0 64 64" aria-hidden="true">
      <circle cx="32" cy="32" r="20" fill="none" stroke="currentColor" stroke-width="8"/>
    </svg>`;
  }
  return '';
}

export function initTicTacToe() {
  const saved = loadSavedData();
  let scores = { ...saved.scores };
  let state = createInitialState({
    mode: saved.mode,
    difficulty: saved.difficulty,
    humanSymbol: 'X',
  });

  let sessionToken = 0;
  let aiTimer = null;
  let aiPending = false;
  let moveCounterForSeed = 1;

  const titleEl = document.getElementById('game-title');
  const subtitleEl = document.getElementById('game-subtitle');
  const rulesSummaryEl = document.getElementById('rules-summary');
  const rulesBodyEl = document.getElementById('rules-body');
  const modeLabelEl = document.getElementById('mode-label');
  const modeSelectEl = document.getElementById('mode-select');
  const difficultyGroupEl = document.getElementById('difficulty-group');
  const difficultyLabelEl = document.getElementById('difficulty-label');
  const difficultySelectEl = document.getElementById('difficulty-select');
  const restartBtn = document.getElementById('restart-btn');
  const resetScoreBtn = document.getElementById('reset-score-btn');
  const statusEl = document.getElementById('game-status');
  const boardEl = document.getElementById('ttt-board');
  const scoreXLabel = document.getElementById('score-x-label');
  const scoreOLabel = document.getElementById('score-o-label');
  const scoreDrawLabel = document.getElementById('score-draw-label');
  const scoreXVal = document.getElementById('score-x-val');
  const scoreOVal = document.getElementById('score-o-val');
  const scoreDrawVal = document.getElementById('score-draw-val');

  function persist() {
    storage.writeJson(STORAGE_KEY, {
      version: 1,
      mode: state.mode,
      difficulty: state.difficulty,
      scores,
    });
  }

  function cancelPendingAi() {
    sessionToken += 1;
    aiPending = false;
    if (aiTimer !== null) {
      clearTimeout(aiTimer);
      aiTimer = null;
    }
  }

  function isComputerTurn() {
    return (
      state.mode === 'computer' &&
      state.status === 'playing' &&
      state.currentPlayer !== state.humanSymbol
    );
  }

  function recordOutcomeIfTerminal(nextState) {
    if (nextState.status === 'won' && (nextState.winner === 'X' || nextState.winner === 'O')) {
      scores[nextState.winner] += 1;
      persist();
    } else if (nextState.status === 'draw') {
      scores.draw += 1;
      persist();
    }
  }

  function scheduleAiIfNeeded() {
    if (!isComputerTurn()) return;
    aiPending = true;
    const activeToken = sessionToken;
    render();
    aiTimer = setTimeout(() => {
      aiTimer = null;
      if (activeToken !== sessionToken) return;
      aiPending = false;
      const rng = createRng(`ttt-${Date.now()}-${moveCounterForSeed++}`);
      const aiIndex = chooseAiMove(state, rng);
      if (aiIndex === null) {
        render();
        return;
      }
      const result = applyMove(state, aiIndex);
      if (result.ok) {
        state = result.state;
        recordOutcomeIfTerminal(state);
      }
      render();
    }, AI_DELAY_MS);
  }

  function handleCellAction(index) {
    if (aiPending || isComputerTurn()) return;
    const result = applyMove(state, index);
    if (!result.ok) return;
    state = result.state;
    recordOutcomeIfTerminal(state);
    render();
    scheduleAiIfNeeded();
  }

  function restartGame(overrides = {}) {
    cancelPendingAi();
    state = createInitialState({
      mode: overrides.mode ?? state.mode,
      difficulty: overrides.difficulty ?? state.difficulty,
      humanSymbol: 'X',
    });
    persist();
    render();
    scheduleAiIfNeeded();
  }

  function buildBoardCells() {
    if (!boardEl) return;
    boardEl.innerHTML = '';
    for (let i = 0; i < 9; i += 1) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'ttt-cell';
      btn.dataset.index = String(i);
      btn.addEventListener('click', () => handleCellAction(i));
      btn.addEventListener('keydown', (e) => {
        const row = Math.floor(i / 3);
        const col = i % 3;
        let nextRow = row;
        let nextCol = col;
        if (e.key === 'ArrowRight') nextCol = (col + 1) % 3;
        else if (e.key === 'ArrowLeft') nextCol = (col + 2) % 3;
        else if (e.key === 'ArrowDown') nextRow = (row + 1) % 3;
        else if (e.key === 'ArrowUp') nextRow = (row + 2) % 3;
        else return;
        e.preventDefault();
        const nextIndex = nextRow * 3 + nextCol;
        const nextBtn = boardEl.querySelector(`[data-index="${nextIndex}"]`);
        nextBtn?.focus();
      });
      boardEl.appendChild(btn);
    }
  }

  function getStatusText(lang) {
    if (state.status === 'won') {
      if (state.mode === 'computer') {
        return state.winner === state.humanSymbol
          ? t(lang, 'winHuman', { winner: state.winner })
          : t(lang, 'winComputer', { winner: state.winner });
      }
      return t(lang, 'winPlayer', { winner: state.winner });
    }
    if (state.status === 'draw') {
      return t(lang, 'drawResult');
    }
    if (state.mode === 'computer') {
      return isComputerTurn()
        ? t(lang, 'turnComputer', { player: state.currentPlayer })
        : t(lang, 'turnHuman', { player: state.currentPlayer });
    }
    return t(lang, 'turnPlayer', { player: state.currentPlayer });
  }

  function render() {
    const { lang } = settingsStore.getState();

    document.title = `${t(lang, 'title')} — ${t(lang, 'siteName')}`;
    if (titleEl) titleEl.textContent = t(lang, 'title');
    if (subtitleEl) subtitleEl.textContent = t(lang, 'subtitle');
    if (rulesSummaryEl) rulesSummaryEl.textContent = t(lang, 'rulesHeading');
    if (rulesBodyEl) rulesBodyEl.textContent = t(lang, 'rulesBody');

    if (modeLabelEl) modeLabelEl.textContent = t(lang, 'modeLabel');
    if (modeSelectEl) {
      modeSelectEl.innerHTML = VALID_MODES.map(
        (m) => `<option value="${m}">${t(lang, `modes.${m}`)}</option>`,
      ).join('');
      modeSelectEl.value = state.mode;
    }

    if (difficultyGroupEl) {
      difficultyGroupEl.hidden = state.mode !== 'computer';
    }
    if (difficultyLabelEl) difficultyLabelEl.textContent = t(lang, 'difficultyLabel');
    if (difficultySelectEl) {
      difficultySelectEl.innerHTML = VALID_DIFFICULTIES.map(
        (d) => `<option value="${d}">${t(lang, `difficulties.${d}`)}</option>`,
      ).join('');
      difficultySelectEl.value = state.difficulty;
    }

    if (restartBtn) {
      restartBtn.textContent =
        state.status === 'playing' ? t(lang, 'restart') : t(lang, 'playAgain');
    }
    if (resetScoreBtn) resetScoreBtn.textContent = t(lang, 'resetScore');

    if (statusEl) {
      statusEl.textContent = getStatusText(lang);
      statusEl.className = 'game-status';
      if (state.status === 'won') {
        const lostToAi = state.mode === 'computer' && state.winner !== state.humanSymbol;
        statusEl.classList.add(lostToAi ? 'game-status--loss' : 'game-status--win');
      } else if (state.status === 'draw') {
        statusEl.classList.add('game-status--draw');
      }
      statusEl.dataset.gameStatus = state.status;
    }

    if (boardEl) {
      boardEl.setAttribute('aria-label', t(lang, 'boardAria'));
      const winSet = new Set(state.winningLine || []);
      const buttons = boardEl.querySelectorAll('.ttt-cell');
      buttons.forEach((btn, idx) => {
        const mark = state.board[idx];
        const row = Math.floor(idx / 3) + 1;
        const col = (idx % 3) + 1;
        btn.innerHTML = markSvg(mark);
        btn.classList.toggle('ttt-cell--x', mark === 'X');
        btn.classList.toggle('ttt-cell--o', mark === 'O');
        btn.classList.toggle('ttt-cell--win', winSet.has(idx));
        btn.dataset.mark = mark || '';
        const locked = state.status !== 'playing' || mark !== null || aiPending;
        btn.disabled = locked;
        btn.setAttribute(
          'aria-label',
          mark
            ? t(lang, 'cellOccupied', { row, col, mark })
            : t(lang, 'cellEmpty', { row, col }),
        );
      });
    }

    if (scoreXLabel) scoreXLabel.textContent = t(lang, 'scoreX');
    if (scoreOLabel) scoreOLabel.textContent = t(lang, 'scoreO');
    if (scoreDrawLabel) scoreDrawLabel.textContent = t(lang, 'scoreDraw');
    if (scoreXVal) scoreXVal.textContent = String(scores.X);
    if (scoreOVal) scoreOVal.textContent = String(scores.O);
    if (scoreDrawVal) scoreDrawVal.textContent = String(scores.draw);
  }

  buildBoardCells();

  modeSelectEl?.addEventListener('change', (e) => {
    restartGame({ mode: e.target.value });
  });

  difficultySelectEl?.addEventListener('change', (e) => {
    restartGame({ difficulty: e.target.value });
  });

  restartBtn?.addEventListener('click', () => {
    restartGame();
  });

  resetScoreBtn?.addEventListener('click', () => {
    scores = { X: 0, O: 0, draw: 0 };
    persist();
    render();
  });

  window.addEventListener('pagehide', cancelPendingAi);

  initSiteShell({
    rootPrefix: '../../',
    isGamePage: true,
    onLanguageChange: () => render(),
  });
}
