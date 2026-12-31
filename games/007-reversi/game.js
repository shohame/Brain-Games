import { initSiteShell } from '../../shared/js/shell.js';
import { settingsStore } from '../../shared/js/settings.js';
import { createTranslator } from '../../shared/js/i18n.js';
import { storage, gameStorageKey } from '../../shared/js/storage.js';
import { createRng } from '../../shared/js/rng.js';
import { GAME_TRANSLATIONS } from './i18n.js';
import {
  BOARD_SIZE,
  VALID_MODES,
  VALID_DIFFICULTIES,
  createInitialState,
  getDiscCounts,
  getLegalMoves,
  applyMove,
  chooseAiMove,
} from './rules.js';

const GAME_ID = '007';
const STORAGE_KEY = gameStorageKey(GAME_ID);
const AI_DELAY_MS = 230;
const FILES = 'abcdefgh';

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
    Number.isInteger(val.scores.B) &&
    Number.isInteger(val.scores.W) &&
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
      scores: { B: 0, W: 0, draw: 0 },
    },
    isValidPersisted,
  );
}

function discMotifSvg(player) {
  if (player === 'B') {
    return `<svg class="rev-disc__motif" viewBox="0 0 32 32" aria-hidden="true">
      <circle cx="16" cy="16" r="5.5" fill="currentColor" opacity="0.88"/>
    </svg>`;
  }
  return `<svg class="rev-disc__motif" viewBox="0 0 32 32" aria-hidden="true">
    <circle cx="16" cy="16" r="8" fill="none" stroke="currentColor" stroke-width="3" opacity="0.82"/>
  </svg>`;
}

export function initReversi() {
  const saved = loadSavedData();
  let scores = { ...saved.scores };
  let state = createInitialState({
    mode: saved.mode,
    difficulty: saved.difficulty,
    humanSymbol: 'B',
  });

  let sessionToken = 0;
  let aiTimer = null;
  let aiPending = false;
  let seedStep = 1;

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
  const discsBEl = document.getElementById('discs-b');
  const discsWEl = document.getElementById('discs-w');
  const boardEl = document.getElementById('rev-board');
  const scoreBLabel = document.getElementById('score-b-label');
  const scoreWLabel = document.getElementById('score-w-label');
  const scoreDrawLabel = document.getElementById('score-draw-label');
  const scoreBVal = document.getElementById('score-b-val');
  const scoreWVal = document.getElementById('score-w-val');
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
    if (nextState.status === 'won' && (nextState.winner === 'B' || nextState.winner === 'W')) {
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
      const rng = createRng(`rev-${Date.now()}-${seedStep++}`);
      const aiMv = chooseAiMove(state, rng);
      if (!aiMv) {
        render();
        return;
      }
      const res = applyMove(state, aiMv.row, aiMv.col);
      if (res.ok) {
        state = res.state;
        recordOutcomeIfTerminal(state);
      }
      render();
      // If human had to pass, AI moves again!
      if (isComputerTurn()) {
        scheduleAiIfNeeded();
      }
    }, AI_DELAY_MS);
  }

  function handleCellClick(r, c) {
    if (aiPending || isComputerTurn() || state.status !== 'playing') return;
    const res = applyMove(state, r, c);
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
      humanSymbol: 'B',
    });
    persist();
    render();
    scheduleAiIfNeeded();
  }

  function buildBoard() {
    if (!boardEl) return;
    boardEl.innerHTML = '';
    for (let r = 0; r < BOARD_SIZE; r += 1) {
      for (let c = 0; c < BOARD_SIZE; c += 1) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'rev-cell';
        btn.dataset.row = String(r);
        btn.dataset.col = String(c);
        btn.addEventListener('click', () => handleCellClick(r, c));
        btn.addEventListener('keydown', (e) => {
          let nr = r;
          let nc = c;
          if (e.key === 'ArrowRight') nc = (c + 1) % BOARD_SIZE;
          else if (e.key === 'ArrowLeft') nc = (c + BOARD_SIZE - 1) % BOARD_SIZE;
          else if (e.key === 'ArrowDown') nr = (r + 1) % BOARD_SIZE;
          else if (e.key === 'ArrowUp') nr = (r + BOARD_SIZE - 1) % BOARD_SIZE;
          else return;
          e.preventDefault();
          boardEl.querySelector(`[data-row="${nr}"][data-col="${nc}"]`)?.focus();
        });
        boardEl.appendChild(btn);
      }
    }
  }

  function playerLabel(lang, symbol) {
    return symbol === 'B' ? t(lang, 'playerB') : t(lang, 'playerW');
  }

  function getStatusText(lang, counts) {
    if (state.status === 'won') {
      const winnerName = playerLabel(lang, state.winner);
      if (state.mode === 'computer') {
        return state.winner === state.humanSymbol
          ? t(lang, 'winHuman', { b: counts.B, w: counts.W })
          : t(lang, 'winComputer', { b: counts.B, w: counts.W });
      }
      return t(lang, 'winPlayer', { player: winnerName, b: counts.B, w: counts.W });
    }
    if (state.status === 'draw') {
      return t(lang, 'drawResult', { b: counts.B, w: counts.W });
    }

    const curName = playerLabel(lang, state.currentPlayer);
    const passPrefix = state.passedPlayer
      ? `${t(lang, 'passedNotice', { passed: playerLabel(lang, state.passedPlayer) })} `
      : '';
    if (state.mode === 'computer') {
      return isComputerTurn()
        ? `${passPrefix}${t(lang, 'turnComputer', { player: curName })}`
        : `${passPrefix}${t(lang, 'turnHuman', { player: curName })}`;
    }
    return `${passPrefix}${t(lang, 'turnPlayer', { player: curName })}`;
  }

  function render() {
    const { lang } = settingsStore.getState();
    const counts = getDiscCounts(state.board);
    const legal = getLegalMoves(state);
    const legalMap = new Map(legal.map((m) => [`${m.row},${m.col}`, m.flips.length]));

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

    if (difficultyGroupEl) difficultyGroupEl.hidden = state.mode !== 'computer';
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

    if (discsBEl) discsBEl.textContent = `${t(lang, 'discsB')}: ${counts.B}`;
    if (discsWEl) discsWEl.textContent = `${t(lang, 'discsW')}: ${counts.W}`;

    if (statusEl) {
      statusEl.textContent = getStatusText(lang, counts);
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
      const cells = boardEl.querySelectorAll('.rev-cell');
      cells.forEach((cell) => {
        const r = Number(cell.dataset.row);
        const c = Number(cell.dataset.col);
        const disc = state.board[r][c];
        const key = `${r},${c}`;
        const flipCount = !aiPending && !isComputerTurn() ? legalMap.get(key) || 0 : 0;
        const isLegal = flipCount > 0;
        const isLast = Boolean(state.lastMove && state.lastMove.row === r && state.lastMove.col === c);

        cell.classList.toggle('rev-cell--legal', isLegal);
        cell.classList.toggle('rev-cell--last', isLast);
        cell.dataset.disc = disc || '';
        cell.dataset.legal = isLegal ? 'true' : 'false';

        if (disc) {
          cell.innerHTML = `<span class="rev-disc rev-disc--${disc.toLowerCase()}">${discMotifSvg(disc)}</span>`;
        } else {
          cell.innerHTML = '';
        }

        const coord = `${FILES[c]}${r + 1}`;
        let aria;
        if (disc) {
          aria = t(lang, 'cellDisc', { coord, player: playerLabel(lang, disc) });
        } else if (isLegal) {
          aria = t(lang, 'cellLegal', { coord, count: flipCount });
        } else {
          aria = t(lang, 'cellEmpty', { coord });
        }
        cell.setAttribute('aria-label', aria);
      });
    }

    if (scoreBLabel) scoreBLabel.textContent = t(lang, 'scoreB');
    if (scoreWLabel) scoreWLabel.textContent = t(lang, 'scoreW');
    if (scoreDrawLabel) scoreDrawLabel.textContent = t(lang, 'scoreDraw');
    if (scoreBVal) scoreBVal.textContent = String(scores.B);
    if (scoreWVal) scoreWVal.textContent = String(scores.W);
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
    scores = { B: 0, W: 0, draw: 0 };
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
