import { initSiteShell } from '../../shared/js/shell.js';
import { settingsStore } from '../../shared/js/settings.js';
import { createTranslator } from '../../shared/js/i18n.js';
import { storage, gameStorageKey } from '../../shared/js/storage.js';
import { createRng } from '../../shared/js/rng.js';
import { GAME_TRANSLATIONS } from './i18n.js';
import {
  VALID_VARIANTS,
  VALID_MODES,
  VALID_DIFFICULTIES,
  isStrongNode,
  posKey,
  countPieces,
  createInitialState,
  getLegalActions,
  applyAction,
  chooseAiAction,
} from './rules.js';

const GAME_ID = '016';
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
    VALID_VARIANTS.includes(val.variant) &&
    val.scores &&
    typeof val.scores === 'object' &&
    Number.isInteger(val.scores.W) &&
    Number.isInteger(val.scores.B) &&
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
      variant: 'dimy',
      scores: { W: 0, B: 0, draw: 0 },
    },
    isValidPersisted,
  );
}

export function initFanorona() {
  const saved = loadSavedData();
  let scores = { ...saved.scores };
  let state = createInitialState({
    mode: saved.mode,
    difficulty: saved.difficulty,
    variant: saved.variant,
    humanSymbol: 'W',
  });

  let selected = null; // [r, c]
  let pendingChoices = null; // [approachAction, withdrawalAction]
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
  const variantLabelEl = document.getElementById('variant-label');
  const variantSelectEl = document.getElementById('variant-select');
  const restartBtn = document.getElementById('restart-btn');
  const resetScoreBtn = document.getElementById('reset-score-btn');
  const statusEl = document.getElementById('game-status');
  const stonesWLabel = document.getElementById('stones-w-label');
  const stonesWVal = document.getElementById('stones-w-val');
  const stonesBLabel = document.getElementById('stones-b-label');
  const stonesBVal = document.getElementById('stones-b-val');
  const endTurnBtn = document.getElementById('end-turn-btn');
  const choiceBarEl = document.getElementById('fn-choice-bar');
  const choiceLabelEl = document.getElementById('fn-choice-label');
  const approachBtn = document.getElementById('fn-approach-btn');
  const withdrawalBtn = document.getElementById('fn-withdrawal-btn');
  const cancelChoiceBtn = document.getElementById('fn-cancel-choice-btn');
  const boardWrapEl = document.getElementById('fn-board-wrap');
  const svgEl = document.getElementById('fn-svg');
  const nodesLayerEl = document.getElementById('fn-nodes-layer');
  const scoreWLabel = document.getElementById('score-w-label');
  const scoreBLabel = document.getElementById('score-b-label');
  const scoreDrawLabel = document.getElementById('score-draw-label');
  const scoreWVal = document.getElementById('score-w-val');
  const scoreBVal = document.getElementById('score-b-val');
  const scoreDrawVal = document.getElementById('score-draw-val');

  function persist() {
    storage.writeJson(STORAGE_KEY, {
      version: 1,
      mode: state.mode,
      difficulty: state.difficulty,
      variant: state.variant,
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
    if (nextState.status === 'won' && (nextState.winner === 'W' || nextState.winner === 'B')) {
      scores[nextState.winner] += 1;
      persist();
    } else if (nextState.status === 'draw') {
      scores.draw += 1;
      persist();
    }
  }

  function executeAction(action) {
    const res = applyAction(state, action);
    if (!res.ok) return false;
    state = res.state;
    pendingChoices = null;
    selected = state.chain ? state.chain.pos.slice() : null;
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
      const rng = createRng(`fn-${Date.now()}-${seedStep++}`);
      const aiAction = chooseAiAction(state, rng);
      if (!aiAction) {
        render();
        return;
      }
      executeAction(aiAction);
    }, AI_DELAY_MS);
  }

  function handleNodeClick(r, c) {
    if (aiPending || isComputerTurn() || state.status !== 'playing') return;
    const legalMoves = getLegalActions(state).filter((a) => a.type === 'move');

    // If a piece is currently selected (or forced by active chain), check if clicking a legal destination
    const activeFrom = state.chain ? state.chain.pos : selected;
    if (activeFrom) {
      const matching = legalMoves.filter(
        (m) => m.from[0] === activeFrom[0] && m.from[1] === activeFrom[1] && m.to[0] === r && m.to[1] === c,
      );
      if (matching.length === 1) {
        executeAction(matching[0]);
        return;
      }
      if (matching.length > 1) {
        pendingChoices = matching;
        render();
        return;
      }
    }

    // Otherwise, if not locked in a chain, allow selecting/deselecting own movable piece
    if (!state.chain) {
      const hasMovesFrom = legalMoves.some((m) => m.from[0] === r && m.from[1] === c);
      if (hasMovesFrom) {
        pendingChoices = null;
        if (selected && selected[0] === r && selected[1] === c) {
          selected = null;
        } else {
          selected = [r, c];
        }
        render();
      }
    }
  }

  function handleNodeKeydown(e, r, c) {
    const dirMap = {
      ArrowUp: [-1, 0],
      ArrowDown: [1, 0],
      ArrowLeft: [0, -1],
      ArrowRight: [0, 1],
    };
    const delta = dirMap[e.key];
    if (!delta) return;
    e.preventDefault();
    const nr = (r + delta[0] + state.rows) % state.rows;
    const nc = (c + delta[1] + state.cols) % state.cols;
    nodesLayerEl?.querySelector(`.fn-node[data-row="${nr}"][data-col="${nc}"]`)?.focus();
  }

  function buildBoardGeometry() {
    if (!svgEl || !nodesLayerEl || !boardWrapEl) return;
    boardWrapEl.classList.toggle('fn-board-wrap--dimy', state.variant === 'dimy');
    boardWrapEl.classList.toggle('fn-board-wrap--tsivy', state.variant === 'tsivy');

    const padX = 50;
    const padY = 50;
    const step = 80;
    const width = padX * 2 + (state.cols - 1) * step;
    const height = padY * 2 + (state.rows - 1) * step;
    svgEl.setAttribute('viewBox', `0 0 ${width} ${height}`);

    const lines = [];
    const dots = [];
    for (let r = 0; r < state.rows; r += 1) {
      for (let c = 0; c < state.cols; c += 1) {
        const x1 = padX + c * step;
        const y1 = padY + r * step;
        dots.push(`<circle class="fn-node-dot" cx="${x1}" cy="${y1}" r="4.5" />`);
        if (c + 1 < state.cols) {
          lines.push(`<line class="fn-line" x1="${x1}" y1="${y1}" x2="${x1 + step}" y2="${y1}" />`);
        }
        if (r + 1 < state.rows) {
          lines.push(`<line class="fn-line" x1="${x1}" y1="${y1}" x2="${x1}" y2="${y1 + step}" />`);
        }
        if (isStrongNode(r, c)) {
          if (r + 1 < state.rows && c + 1 < state.cols) {
            lines.push(`<line class="fn-line" x1="${x1}" y1="${y1}" x2="${x1 + step}" y2="${y1 + step}" />`);
          }
          if (r + 1 < state.rows && c - 1 >= 0) {
            lines.push(`<line class="fn-line" x1="${x1}" y1="${y1}" x2="${x1 - step}" y2="${y1 + step}" />`);
          }
        }
      }
    }
    svgEl.innerHTML = `${lines.join('')}${dots.join('')}`;

    nodesLayerEl.innerHTML = '';
    for (let r = 0; r < state.rows; r += 1) {
      for (let c = 0; c < state.cols; c += 1) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'fn-node';
        btn.dataset.row = String(r);
        btn.dataset.col = String(c);
        btn.style.left = `${((padX + c * step) / width) * 100}%`;
        btn.style.top = `${((padY + r * step) / height) * 100}%`;
        btn.addEventListener('click', () => handleNodeClick(r, c));
        btn.addEventListener('keydown', (e) => handleNodeKeydown(e, r, c));
        nodesLayerEl.appendChild(btn);
      }
    }
  }

  function restartGame(overrides = {}) {
    cancelPendingAi();
    const prevVariant = state.variant;
    state = createInitialState({
      mode: overrides.mode ?? state.mode,
      difficulty: overrides.difficulty ?? state.difficulty,
      variant: overrides.variant ?? state.variant,
      humanSymbol: 'W',
    });
    selected = null;
    pendingChoices = null;
    persist();
    if (state.variant !== prevVariant) {
      buildBoardGeometry();
    }
    render();
    scheduleAiIfNeeded();
  }

  function playerLabel(lang, symbol) {
    return symbol === 'W' ? t(lang, 'playerW') : t(lang, 'playerB');
  }

  function getStatusText(lang) {
    if (state.status === 'won') {
      const winnerName = playerLabel(lang, state.winner);
      if (state.mode === 'computer') {
        return state.winner === state.humanSymbol ? t(lang, 'winHuman') : t(lang, 'winComputer');
      }
      return t(lang, 'winPlayer', { player: winnerName });
    }
    if (state.status === 'draw') {
      return t(lang, 'drawResult');
    }

    const curName = playerLabel(lang, state.currentPlayer);
    let note = '';
    if (state.chain && !isComputerTurn()) {
      note = t(lang, 'chainNote');
    } else if (state.lastAction?.type === 'move' && state.lastAction.captured?.length > 0) {
      note = t(lang, 'capturedNote', { n: state.lastAction.captured.length });
    }

    if (state.mode === 'computer') {
      return isComputerTurn()
        ? `${t(lang, 'turnComputer', { player: curName })}`
        : `${t(lang, 'turnHuman', { player: curName })}${note}`;
    }
    return `${t(lang, 'turnPlayer', { player: curName })}${note}`;
  }

  function render() {
    const { lang } = settingsStore.getState();
    const counts = countPieces(state.board);
    const interactive = !aiPending && !isComputerTurn() && state.status === 'playing';
    const legalMoves = interactive ? getLegalActions(state).filter((a) => a.type === 'move') : [];

    const activeFrom = state.chain ? state.chain.pos : selected;
    const movableFromSet = new Set(legalMoves.map((m) => posKey(m.from[0], m.from[1])));
    const targetSet = new Set(
      activeFrom
        ? legalMoves
            .filter((m) => m.from[0] === activeFrom[0] && m.from[1] === activeFrom[1])
            .map((m) => posKey(m.to[0], m.to[1]))
        : [],
    );
    const visitedSet = new Set(state.chain ? state.chain.visited : []);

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

    if (variantLabelEl) variantLabelEl.textContent = t(lang, 'variantLabel');
    if (variantSelectEl) {
      variantSelectEl.innerHTML = VALID_VARIANTS.map(
        (v) => `<option value="${v}">${t(lang, `variants.${v}`)}</option>`,
      ).join('');
      variantSelectEl.value = state.variant;
    }

    if (restartBtn) {
      restartBtn.textContent =
        state.status === 'playing' ? t(lang, 'restart') : t(lang, 'playAgain');
    }
    if (resetScoreBtn) resetScoreBtn.textContent = t(lang, 'resetScore');

    if (stonesWLabel) stonesWLabel.textContent = t(lang, 'stonesW');
    if (stonesWVal) stonesWVal.textContent = String(counts.W);
    if (stonesBLabel) stonesBLabel.textContent = t(lang, 'stonesB');
    if (stonesBVal) stonesBVal.textContent = String(counts.B);

    if (endTurnBtn) {
      endTurnBtn.hidden = !(interactive && state.chain);
      endTurnBtn.textContent = t(lang, 'endTurn');
    }

    if (choiceBarEl) {
      const showChoices = Boolean(interactive && pendingChoices && pendingChoices.length === 2);
      choiceBarEl.hidden = !showChoices;
      if (showChoices) {
        const app = pendingChoices.find((m) => m.captureType === 'approach');
        const wit = pendingChoices.find((m) => m.captureType === 'withdrawal');
        if (choiceLabelEl) choiceLabelEl.textContent = t(lang, 'chooseCapture');
        if (approachBtn && app) approachBtn.textContent = t(lang, 'approachBtn', { n: app.captured.length });
        if (withdrawalBtn && wit) withdrawalBtn.textContent = t(lang, 'withdrawalBtn', { n: wit.captured.length });
        if (cancelChoiceBtn) cancelChoiceBtn.textContent = t(lang, 'cancelChoice');
      }
    }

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

    if (nodesLayerEl) {
      boardWrapEl?.setAttribute('aria-label', t(lang, 'boardAria'));
      nodesLayerEl.querySelectorAll('.fn-node').forEach((btn) => {
        const r = Number(btn.dataset.row);
        const c = Number(btn.dataset.col);
        const piece = state.board[r][c];
        const key = posKey(r, c);
        const isSel = Boolean(activeFrom && activeFrom[0] === r && activeFrom[1] === c);
        const isTarget = targetSet.has(key);
        const isSelectable = interactive && !state.chain && movableFromSet.has(key);
        const isVisited = visitedSet.has(key) && !isSel;

        btn.dataset.piece = piece || '';
        btn.dataset.target = isTarget ? 'true' : 'false';
        btn.classList.toggle('fn-node--selected', isSel);
        btn.classList.toggle('fn-node--target', isTarget);
        btn.classList.toggle('fn-node--selectable', isSelectable);
        btn.classList.toggle('fn-node--visited', isVisited);
        btn.innerHTML = piece ? `<span class="fn-stone fn-stone--${piece}" aria-hidden="true"></span>` : '';

        const stateLabel = piece ? playerLabel(lang, piece) : t(lang, 'empty');
        btn.setAttribute('aria-label', t(lang, 'nodeAria', { r: r + 1, c: c + 1, state: stateLabel }));
      });
    }

    if (scoreWLabel) scoreWLabel.textContent = t(lang, 'scoreW');
    if (scoreBLabel) scoreBLabel.textContent = t(lang, 'scoreB');
    if (scoreDrawLabel) scoreDrawLabel.textContent = t(lang, 'scoreDraw');
    if (scoreWVal) scoreWVal.textContent = String(scores.W);
    if (scoreBVal) scoreBVal.textContent = String(scores.B);
    if (scoreDrawVal) scoreDrawVal.textContent = String(scores.draw);
  }

  buildBoardGeometry();

  modeSelectEl?.addEventListener('change', (e) => restartGame({ mode: e.target.value }));
  difficultySelectEl?.addEventListener('change', (e) => restartGame({ difficulty: e.target.value }));
  variantSelectEl?.addEventListener('change', (e) => restartGame({ variant: e.target.value }));
  restartBtn?.addEventListener('click', () => restartGame());
  resetScoreBtn?.addEventListener('click', () => {
    scores = { W: 0, B: 0, draw: 0 };
    persist();
    render();
  });

  endTurnBtn?.addEventListener('click', () => {
    if (state.chain && !aiPending && !isComputerTurn()) {
      executeAction({ type: 'end_turn' });
    }
  });

  approachBtn?.addEventListener('click', () => {
    const app = pendingChoices?.find((m) => m.captureType === 'approach');
    if (app) executeAction(app);
  });

  withdrawalBtn?.addEventListener('click', () => {
    const wit = pendingChoices?.find((m) => m.captureType === 'withdrawal');
    if (wit) executeAction(wit);
  });

  cancelChoiceBtn?.addEventListener('click', () => {
    pendingChoices = null;
    render();
  });

  window.addEventListener('pagehide', cancelPendingAi);

  initSiteShell({
    rootPrefix: '../../',
    isGamePage: true,
    onLanguageChange: () => render(),
  });
}
