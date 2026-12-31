import { initSiteShell } from '../../shared/js/shell.js';
import { settingsStore } from '../../shared/js/settings.js';
import { createTranslator } from '../../shared/js/i18n.js';
import { storage, gameStorageKey } from '../../shared/js/storage.js';
import { createRng } from '../../shared/js/rng.js';
import { GAME_TRANSLATIONS } from './i18n.js';
import {
  ROWS,
  COLS,
  VALID_MODES,
  VALID_DIFFICULTIES,
  createInitialState,
  applyMove,
  chooseAiMove,
} from './rules.js';

const GAME_ID = '002';
const STORAGE_KEY = gameStorageKey(GAME_ID);
const AI_DELAY_MS = 230;

const t = createTranslator(GAME_TRANSLATIONS);

function isValidPersisted(val) {
  return (
    val !== null &&
    typeof val === 'object' &&
    !Array.isArray(val) &&
    val.version === 1 &&
    VALID_MODES.includes(val.mode) &&
    VALID_DIFFICULTIES.includes(val.difficulty) &&
    val.scores &&
    typeof val.scores === 'object' &&
    Number.isInteger(val.scores.R) &&
    Number.isInteger(val.scores.Y) &&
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
      scores: { R: 0, Y: 0, draw: 0 },
    },
    isValidPersisted,
  );
}

function discMotifSvg(mark) {
  if (mark === 'R') {
    // Solid inner dot for Red (non-color cue)
    return `<svg class="c4-disc-motif" viewBox="0 0 32 32" aria-hidden="true">
      <circle cx="16" cy="16" r="6" fill="currentColor" opacity="0.9"/>
    </svg>`;
  }
  if (mark === 'Y') {
    // Hollow inner ring for Yellow (non-color cue)
    return `<svg class="c4-disc-motif" viewBox="0 0 32 32" aria-hidden="true">
      <circle cx="16" cy="16" r="8" fill="none" stroke="currentColor" stroke-width="3.5" opacity="0.85"/>
    </svg>`;
  }
  return '';
}

export function initConnectFour() {
  const saved = loadSavedData();
  let scores = { ...saved.scores };
  let state = createInitialState({
    mode: saved.mode,
    difficulty: saved.difficulty,
    humanSymbol: 'R',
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
  const colButtonsEl = document.getElementById('c4-col-buttons');
  const gridEl = document.getElementById('c4-grid');
  const scoreRLabel = document.getElementById('score-r-label');
  const scoreYLabel = document.getElementById('score-y-label');
  const scoreDrawLabel = document.getElementById('score-draw-label');
  const scoreRVal = document.getElementById('score-r-val');
  const scoreYVal = document.getElementById('score-y-val');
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
    if (nextState.status === 'won' && (nextState.winner === 'R' || nextState.winner === 'Y')) {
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
      const rng = createRng(`c4-${Date.now()}-${moveCounterForSeed++}`);
      const aiCol = chooseAiMove(state, rng);
      if (aiCol === null) {
        render();
        return;
      }
      const res = applyMove(state, aiCol);
      if (res.ok) {
        state = res.state;
        recordOutcomeIfTerminal(state);
      }
      render();
    }, AI_DELAY_MS);
  }

  function handleDrop(col) {
    if (aiPending || isComputerTurn()) return;
    const res = applyMove(state, col);
    if (!res.ok) return;
    state = res.state;
    recordOutcomeIfTerminal(state);
    render();
    scheduleAiIfNeeded();
  }

  function restartGame(overrides = {}) {
    cancelPendingAi();
    state = createInitialState({
      mode: overrides.mode ?? state.mode,
      difficulty: overrides.difficulty ?? state.difficulty,
      humanSymbol: 'R',
    });
    persist();
    render();
    scheduleAiIfNeeded();
  }

  function buildBoard() {
    if (colButtonsEl) {
      colButtonsEl.innerHTML = '';
      for (let c = 0; c < COLS; c += 1) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'c4-drop-btn';
        btn.dataset.col = String(c);
        btn.textContent = `↓ ${c + 1}`;
        btn.addEventListener('click', () => handleDrop(c));
        btn.addEventListener('keydown', (e) => {
          if (e.key === 'ArrowRight') {
            e.preventDefault();
            colButtonsEl.querySelector(`[data-col="${(c + 1) % COLS}"]`)?.focus();
          } else if (e.key === 'ArrowLeft') {
            e.preventDefault();
            colButtonsEl.querySelector(`[data-col="${(c + COLS - 1) % COLS}"]`)?.focus();
          } else if (e.key === 'ArrowDown') {
            e.preventDefault();
            handleDrop(c);
          }
        });
        colButtonsEl.appendChild(btn);
      }
    }

    if (gridEl) {
      gridEl.innerHTML = '';
      for (let r = 0; r < ROWS; r += 1) {
        for (let c = 0; c < COLS; c += 1) {
          const cell = document.createElement('button');
          cell.type = 'button';
          cell.className = 'c4-cell';
          cell.dataset.row = String(r);
          cell.dataset.col = String(c);
          cell.tabIndex = -1;
          cell.addEventListener('click', () => handleDrop(c));
          gridEl.appendChild(cell);
        }
      }
    }
  }

  function playerLabel(lang, symbol) {
    return symbol === 'R' ? t(lang, 'playerR') : t(lang, 'playerY');
  }

  function getStatusText(lang) {
    if (state.status === 'won') {
      const winnerName = playerLabel(lang, state.winner);
      if (state.mode === 'computer') {
        return state.winner === state.humanSymbol
          ? t(lang, 'winHuman', { player: winnerName })
          : t(lang, 'winComputer', { player: winnerName });
      }
      return t(lang, 'winPlayer', { player: winnerName });
    }
    if (state.status === 'draw') {
      return t(lang, 'drawResult');
    }
    const curName = playerLabel(lang, state.currentPlayer);
    if (state.mode === 'computer') {
      return isComputerTurn()
        ? t(lang, 'turnComputer', { player: curName })
        : t(lang, 'turnHuman', { player: curName });
    }
    return t(lang, 'turnPlayer', { player: curName });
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

    if (colButtonsEl) {
      const colBtns = colButtonsEl.querySelectorAll('.c4-drop-btn');
      colBtns.forEach((btn, c) => {
        const full = state.board[0][c] !== null;
        btn.disabled = full || state.status !== 'playing' || aiPending;
        btn.setAttribute(
          'aria-label',
          full ? t(lang, 'colFull', { col: c + 1 }) : t(lang, 'dropCol', { col: c + 1 }),
        );
      });
    }

    if (gridEl) {
      gridEl.setAttribute('aria-label', t(lang, 'boardAria'));
      const winSet = new Set((state.winningCells || []).map(([r, c]) => `${r},${c}`));
      const cells = gridEl.querySelectorAll('.c4-cell');
      cells.forEach((cell) => {
        const r = Number(cell.dataset.row);
        const c = Number(cell.dataset.col);
        const mark = state.board[r][c];
        const colFull = state.board[0][c] !== null;
        cell.dataset.mark = mark || '';
        cell.innerHTML = discMotifSvg(mark);
        cell.classList.toggle('c4-cell--r', mark === 'R');
        cell.classList.toggle('c4-cell--y', mark === 'Y');
        cell.classList.toggle('c4-cell--win', winSet.has(`${r},${c}`));
        cell.classList.toggle(
          'c4-cell--last',
          Boolean(state.lastMove && state.lastMove.row === r && state.lastMove.col === c),
        );
        cell.disabled = colFull || state.status !== 'playing' || aiPending;
        cell.setAttribute(
          'aria-label',
          mark
            ? t(lang, 'slotFilled', { row: r + 1, col: c + 1, player: playerLabel(lang, mark) })
            : t(lang, 'slotEmpty', { row: r + 1, col: c + 1 }),
        );
      });
    }

    if (scoreRLabel) scoreRLabel.textContent = t(lang, 'scoreR');
    if (scoreYLabel) scoreYLabel.textContent = t(lang, 'scoreY');
    if (scoreDrawLabel) scoreDrawLabel.textContent = t(lang, 'scoreDraw');
    if (scoreRVal) scoreRVal.textContent = String(scores.R);
    if (scoreYVal) scoreYVal.textContent = String(scores.Y);
    if (scoreDrawVal) scoreDrawVal.textContent = String(scores.draw);
  }

  buildBoard();

  modeSelectEl?.addEventListener('change', (e) => {
    restartGame({ mode: e.target.value });
  });

  difficultySelectEl?.addEventListener('change', (e) => {
    restartGame({ difficulty: e.target.value });
  });

  restartBtn?.addEventListener('click', () => restartGame());

  resetScoreBtn?.addEventListener('click', () => {
    scores = { R: 0, Y: 0, draw: 0 };
    persist();
    render();
  });

  window.addEventListener('keydown', (e) => {
    if (e.target && ['INPUT', 'SELECT', 'TEXTAREA'].includes(e.target.tagName)) return;
    if (e.key >= '1' && e.key <= '7') {
      handleDrop(Number(e.key) - 1);
    }
  });

  window.addEventListener('pagehide', cancelPendingAi);

  initSiteShell({
    rootPrefix: '../../',
    isGamePage: true,
    onLanguageChange: () => render(),
  });
}
