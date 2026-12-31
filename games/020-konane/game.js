import { initSiteShell } from '../../shared/js/shell.js';
import { settingsStore } from '../../shared/js/settings.js';
import { createTranslator } from '../../shared/js/i18n.js';
import { storage, gameStorageKey } from '../../shared/js/storage.js';
import { createRng } from '../../shared/js/rng.js';
import { GAME_TRANSLATIONS } from './i18n.js';
import {
  VALID_SIZES,
  VALID_MODES,
  VALID_DIFFICULTIES,
  countStones,
  createInitialState,
  getLegalActions,
  applyAction,
  chooseAiAction,
} from './rules.js';

const GAME_ID = '020';
const STORAGE_KEY = gameStorageKey(GAME_ID);
const AI_DELAY_MS = 260;

const t = createTranslator(GAME_TRANSLATIONS);

function isValidPersisted(val) {
  return (
    val !== null &&
    typeof val === 'object' &&
    !Array.isArray(val) &&
    val.version === 1 &&
    VALID_MODES.includes(val.mode) &&
    VALID_DIFFICULTIES.includes(val.difficulty) &&
    VALID_SIZES.includes(val.size) &&
    val.scores &&
    typeof val.scores === 'object' &&
    Number.isInteger(val.scores.B) &&
    Number.isInteger(val.scores.W)
  );
}

function loadSavedData() {
  return storage.readJson(
    STORAGE_KEY,
    {
      version: 1,
      mode: 'computer',
      difficulty: 'medium',
      size: 6,
      scores: { B: 0, W: 0 },
    },
    isValidPersisted,
  );
}

function posKey(r, c) {
  return `${r},${c}`;
}

export function initKonane() {
  const saved = loadSavedData();
  let scores = { ...saved.scores };
  let state = createInitialState({
    mode: saved.mode,
    difficulty: saved.difficulty,
    size: saved.size,
    humanSymbol: 'B',
  });

  let selected = null;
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
  const sizeLabelEl = document.getElementById('size-label');
  const sizeSelectEl = document.getElementById('size-select');
  const restartBtn = document.getElementById('restart-btn');
  const resetScoreBtn = document.getElementById('reset-score-btn');
  const statusEl = document.getElementById('game-status');
  const stonesBLabel = document.getElementById('stones-b-label');
  const stonesBVal = document.getElementById('stones-b-val');
  const stonesWLabel = document.getElementById('stones-w-label');
  const stonesWVal = document.getElementById('stones-w-val');
  const boardEl = document.getElementById('kn-board');
  const scoreBLabel = document.getElementById('score-b-label');
  const scoreWLabel = document.getElementById('score-w-label');
  const scoreBVal = document.getElementById('score-b-val');
  const scoreWVal = document.getElementById('score-w-val');

  function persist() {
    storage.writeJson(STORAGE_KEY, {
      version: 1,
      mode: state.mode,
      difficulty: state.difficulty,
      size: state.size,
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
    }
  }

  function executeAction(action) {
    const res = applyAction(state, action);
    if (!res.ok) return false;
    state = res.state;
    selected = null;
    recordOutcomeIfTerminal(state);
    render();
    scheduleAiIfNeeded();
    return true;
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
      const rng = createRng(`kn-${Date.now()}-${seedStep++}`);
      const aiAction = chooseAiAction(state, rng);
      if (!aiAction) {
        render();
        return;
      }
      executeAction(aiAction);
    }, AI_DELAY_MS);
  }

  function handleCellClick(r, c) {
    if (aiPending || isComputerTurn() || state.status !== 'playing') return;
    const legal = getLegalActions(state);

    if (state.phase !== 'play') {
      const rem = legal.find((a) => a.type === 'remove' && a.pos[0] === r && a.pos[1] === c);
      if (rem) executeAction(rem);
      return;
    }

    if (selected) {
      const jump = legal.find(
        (a) =>
          a.type === 'jump' &&
          a.from[0] === selected[0] &&
          a.from[1] === selected[1] &&
          a.to[0] === r &&
          a.to[1] === c,
      );
      if (jump) {
        executeAction(jump);
        return;
      }
    }

    const movable = legal.some((a) => a.type === 'jump' && a.from[0] === r && a.from[1] === c);
    if (movable) {
      if (selected && selected[0] === r && selected[1] === c) {
        selected = null;
      } else {
        selected = [r, c];
      }
      render();
    }
  }

  function handleCellKeydown(e, r, c) {
    const dirMap = {
      ArrowUp: [-1, 0],
      ArrowDown: [1, 0],
      ArrowLeft: [0, -1],
      ArrowRight: [0, 1],
    };
    const delta = dirMap[e.key];
    if (!delta) return;
    e.preventDefault();
    const nr = (r + delta[0] + state.size) % state.size;
    const nc = (c + delta[1] + state.size) % state.size;
    boardEl?.querySelector(`.kn-cell[data-row="${nr}"][data-col="${nc}"]`)?.focus();
  }

  function buildBoard() {
    if (!boardEl) return;
    boardEl.style.gridTemplateColumns = `repeat(${state.size}, 1fr)`;
    boardEl.innerHTML = '';
    for (let r = 0; r < state.size; r += 1) {
      for (let c = 0; c < state.size; c += 1) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'kn-cell';
        btn.dataset.row = String(r);
        btn.dataset.col = String(c);
        btn.addEventListener('click', () => handleCellClick(r, c));
        btn.addEventListener('keydown', (e) => handleCellKeydown(e, r, c));
        boardEl.appendChild(btn);
      }
    }
  }

  function restartGame(overrides = {}) {
    cancelPendingAi();
    const prevSize = state.size;
    state = createInitialState({
      mode: overrides.mode ?? state.mode,
      difficulty: overrides.difficulty ?? state.difficulty,
      size: overrides.size ?? state.size,
      humanSymbol: 'B',
    });
    selected = null;
    persist();
    if (state.size !== prevSize) {
      buildBoard();
    }
    render();
    scheduleAiIfNeeded();
  }

  function playerLabel(lang, symbol) {
    return symbol === 'B' ? t(lang, 'playerB') : t(lang, 'playerW');
  }

  function getStatusText(lang, legal) {
    if (state.status === 'won') {
      const winnerName = playerLabel(lang, state.winner);
      if (state.mode === 'computer') {
        return state.winner === state.humanSymbol ? t(lang, 'winHuman') : t(lang, 'winComputer');
      }
      return t(lang, 'winPlayer', { player: winnerName });
    }

    const curName = playerLabel(lang, state.currentPlayer);
    if (state.mode === 'computer' && isComputerTurn()) {
      return t(lang, 'turnComputer', { player: curName });
    }
    if (state.phase === 'remove_black') {
      return t(lang, 'phaseRemoveBlack', { player: curName });
    }
    if (state.phase === 'remove_white') {
      return t(lang, 'phaseRemoveWhite', { player: curName });
    }

    const moves = legal.length;
    if (state.mode === 'computer') {
      return t(lang, 'turnHuman', { player: curName, moves });
    }
    return t(lang, 'turnPlayer', { player: curName, moves });
  }

  function render() {
    const { lang } = settingsStore.getState();
    const counts = countStones(state.board);
    const interactive = !aiPending && !isComputerTurn() && state.status === 'playing';
    const legal = interactive ? getLegalActions(state) : [];

    const removeSet = new Set(
      state.phase !== 'play' ? legal.map((a) => posKey(a.pos[0], a.pos[1])) : [],
    );
    const movableSet = new Set(
      state.phase === 'play' ? legal.map((a) => posKey(a.from[0], a.from[1])) : [],
    );
    const targetSet = new Set(
      selected && state.phase === 'play'
        ? legal
            .filter((a) => a.from[0] === selected[0] && a.from[1] === selected[1])
            .map((a) => posKey(a.to[0], a.to[1]))
        : [],
    );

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

    if (sizeLabelEl) sizeLabelEl.textContent = t(lang, 'sizeLabel');
    if (sizeSelectEl) {
      sizeSelectEl.innerHTML = VALID_SIZES.map(
        (s) => `<option value="${s}">${s}×${s}</option>`,
      ).join('');
      sizeSelectEl.value = String(state.size);
    }

    if (restartBtn) {
      restartBtn.textContent =
        state.status === 'playing' ? t(lang, 'restart') : t(lang, 'playAgain');
    }
    if (resetScoreBtn) resetScoreBtn.textContent = t(lang, 'resetScore');

    if (stonesBLabel) stonesBLabel.textContent = t(lang, 'stonesB');
    if (stonesBVal) stonesBVal.textContent = String(counts.B);
    if (stonesWLabel) stonesWLabel.textContent = t(lang, 'stonesW');
    if (stonesWVal) stonesWVal.textContent = String(counts.W);

    if (statusEl) {
      statusEl.textContent = getStatusText(lang, legal);
      statusEl.className = 'game-status';
      if (state.status === 'won') {
        const lostToAi = state.mode === 'computer' && state.winner !== state.humanSymbol;
        statusEl.classList.add(lostToAi ? 'game-status--loss' : 'game-status--win');
      }
      statusEl.dataset.gameStatus = state.status;
    }

    if (boardEl) {
      boardEl.setAttribute('aria-label', t(lang, 'boardAria', { size: state.size }));
      boardEl.querySelectorAll('.kn-cell').forEach((btn) => {
        const r = Number(btn.dataset.row);
        const c = Number(btn.dataset.col);
        const piece = state.board[r][c];
        const key = posKey(r, c);
        const isRemove = removeSet.has(key);
        const isSel = Boolean(selected && selected[0] === r && selected[1] === c);
        const isTarget = targetSet.has(key);
        const isSelectable = interactive && (isRemove || movableSet.has(key));

        btn.dataset.piece = piece || '';
        btn.dataset.target = isTarget ? 'true' : 'false';
        btn.dataset.removable = isRemove ? 'true' : 'false';
        btn.classList.toggle('kn-cell--remove', isRemove);
        btn.classList.toggle('kn-cell--selected', isSel);
        btn.classList.toggle('kn-cell--target', isTarget);
        btn.classList.toggle('kn-cell--selectable', isSelectable);
        btn.innerHTML = piece ? `<span class="kn-stone kn-stone--${piece}" aria-hidden="true"></span>` : '';

        const stateLabel = piece ? playerLabel(lang, piece) : t(lang, 'empty');
        btn.setAttribute('aria-label', t(lang, 'cellAria', { r: r + 1, c: c + 1, state: stateLabel }));
      });
    }

    if (scoreBLabel) scoreBLabel.textContent = t(lang, 'scoreB');
    if (scoreWLabel) scoreWLabel.textContent = t(lang, 'scoreW');
    if (scoreBVal) scoreBVal.textContent = String(scores.B);
    if (scoreWVal) scoreWVal.textContent = String(scores.W);
  }

  buildBoard();

  modeSelectEl?.addEventListener('change', (e) => restartGame({ mode: e.target.value }));
  difficultySelectEl?.addEventListener('change', (e) => restartGame({ difficulty: e.target.value }));
  sizeSelectEl?.addEventListener('change', (e) => restartGame({ size: Number(e.target.value) }));
  restartBtn?.addEventListener('click', () => restartGame());
  resetScoreBtn?.addEventListener('click', () => {
    scores = { B: 0, W: 0 };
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
