import { initSiteShell } from '../../shared/js/shell.js';
import { settingsStore } from '../../shared/js/settings.js';
import { createTranslator } from '../../shared/js/i18n.js';
import { storage, gameStorageKey } from '../../shared/js/storage.js';
import { createRng } from '../../shared/js/rng.js';
import { GAME_TRANSLATIONS } from './i18n.js';
import {
  SIZE,
  VALID_MODES,
  VALID_DIFFICULTIES,
  isStrongNode,
  countPieces,
  createInitialState,
  getLegalMoves,
  applyMove,
  chooseAiMove,
} from './rules.js';

const GAME_ID = '017';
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
    val.scores &&
    typeof val.scores === 'object' &&
    Number.isInteger(val.scores.L) &&
    Number.isInteger(val.scores.D) &&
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
      scores: { L: 0, D: 0, draw: 0 },
    },
    isValidPersisted,
  );
}

function posKey(r, c) {
  return `${r},${c}`;
}

export function initAlquerque() {
  const saved = loadSavedData();
  let scores = { ...saved.scores };
  let state = createInitialState({
    mode: saved.mode,
    difficulty: saved.difficulty,
    humanSymbol: 'L',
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
  const restartBtn = document.getElementById('restart-btn');
  const resetScoreBtn = document.getElementById('reset-score-btn');
  const statusEl = document.getElementById('game-status');
  const stonesLLabel = document.getElementById('stones-l-label');
  const stonesLVal = document.getElementById('stones-l-val');
  const stonesDLabel = document.getElementById('stones-d-label');
  const stonesDVal = document.getElementById('stones-d-val');
  const boardWrapEl = document.getElementById('aq-board-wrap');
  const svgEl = document.getElementById('aq-svg');
  const nodesEl = document.getElementById('aq-nodes');
  const scoreLLabel = document.getElementById('score-l-label');
  const scoreDLabel = document.getElementById('score-d-label');
  const scoreDrawLabel = document.getElementById('score-draw-label');
  const scoreLVal = document.getElementById('score-l-val');
  const scoreDVal = document.getElementById('score-d-val');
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
    if (nextState.status === 'won' && (nextState.winner === 'L' || nextState.winner === 'D')) {
      scores[nextState.winner] += 1;
      persist();
    } else if (nextState.status === 'draw') {
      scores.draw += 1;
      persist();
    }
  }

  function executeMove(move) {
    const res = applyMove(state, move);
    if (!res.ok) return false;
    state = res.state;
    selected = state.mustContinueFrom ? state.mustContinueFrom.slice() : null;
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
      const rng = createRng(`aq-${Date.now()}-${seedStep++}`);
      const aiMove = chooseAiMove(state, rng);
      if (!aiMove) {
        render();
        return;
      }
      executeMove(aiMove);
    }, AI_DELAY_MS);
  }

  function handleNodeClick(r, c) {
    if (aiPending || isComputerTurn() || state.status !== 'playing') return;
    const legal = getLegalMoves(state);
    const activeFrom = state.mustContinueFrom || selected;

    if (activeFrom) {
      const targetMove = legal.find(
        (m) => m.from[0] === activeFrom[0] && m.from[1] === activeFrom[1] && m.to[0] === r && m.to[1] === c,
      );
      if (targetMove) {
        executeMove(targetMove);
        return;
      }
    }

    if (!state.mustContinueFrom) {
      const movable = legal.some((m) => m.from[0] === r && m.from[1] === c);
      if (movable) {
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
    const nr = (r + delta[0] + SIZE) % SIZE;
    const nc = (c + delta[1] + SIZE) % SIZE;
    nodesEl?.querySelector(`.aq-node[data-row="${nr}"][data-col="${nc}"]`)?.focus();
  }

  function buildBoard() {
    if (!svgEl || !nodesEl) return;
    const pad = 48;
    const step = 80;
    const dim = pad * 2 + (SIZE - 1) * step;
    svgEl.setAttribute('viewBox', `0 0 ${dim} ${dim}`);

    const lines = [];
    const dots = [];
    for (let r = 0; r < SIZE; r += 1) {
      for (let c = 0; c < SIZE; c += 1) {
        const x = pad + c * step;
        const y = pad + r * step;
        dots.push(`<circle class="aq-dot" cx="${x}" cy="${y}" r="4.5" />`);
        if (c + 1 < SIZE) lines.push(`<line class="aq-line" x1="${x}" y1="${y}" x2="${x + step}" y2="${y}" />`);
        if (r + 1 < SIZE) lines.push(`<line class="aq-line" x1="${x}" y1="${y}" x2="${x}" y2="${y + step}" />`);
        if (isStrongNode(r, c)) {
          if (r + 1 < SIZE && c + 1 < SIZE) {
            lines.push(`<line class="aq-line" x1="${x}" y1="${y}" x2="${x + step}" y2="${y + step}" />`);
          }
          if (r + 1 < SIZE && c - 1 >= 0) {
            lines.push(`<line class="aq-line" x1="${x}" y1="${y}" x2="${x - step}" y2="${y + step}" />`);
          }
        }
      }
    }
    svgEl.innerHTML = `${lines.join('')}${dots.join('')}`;

    nodesEl.innerHTML = '';
    for (let r = 0; r < SIZE; r += 1) {
      for (let c = 0; c < SIZE; c += 1) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'aq-node';
        btn.dataset.row = String(r);
        btn.dataset.col = String(c);
        btn.style.left = `${((pad + c * step) / dim) * 100}%`;
        btn.style.top = `${((pad + r * step) / dim) * 100}%`;
        btn.addEventListener('click', () => handleNodeClick(r, c));
        btn.addEventListener('keydown', (e) => handleNodeKeydown(e, r, c));
        nodesEl.appendChild(btn);
      }
    }
  }

  function restartGame(overrides = {}) {
    cancelPendingAi();
    state = createInitialState({
      mode: overrides.mode ?? state.mode,
      difficulty: overrides.difficulty ?? state.difficulty,
      humanSymbol: 'L',
    });
    selected = null;
    persist();
    render();
    scheduleAiIfNeeded();
  }

  function playerLabel(lang, symbol) {
    return symbol === 'L' ? t(lang, 'playerL') : t(lang, 'playerD');
  }

  function getStatusText(lang, legal) {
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
    if (!isComputerTurn()) {
      if (state.mustContinueFrom) {
        note = t(lang, 'multiJumpNote');
      } else if (legal.some((m) => m.captured)) {
        note = t(lang, 'mustJumpNote');
      }
    }

    if (state.mode === 'computer') {
      return isComputerTurn()
        ? t(lang, 'turnComputer', { player: curName })
        : `${t(lang, 'turnHuman', { player: curName })}${note}`;
    }
    return `${t(lang, 'turnPlayer', { player: curName })}${note}`;
  }

  function render() {
    const { lang } = settingsStore.getState();
    const counts = countPieces(state.board);
    const interactive = !aiPending && !isComputerTurn() && state.status === 'playing';
    const legal = interactive ? getLegalMoves(state) : [];

    const activeFrom = state.mustContinueFrom || selected;
    const movableSet = new Set(legal.map((m) => posKey(m.from[0], m.from[1])));
    const targetSet = new Set(
      activeFrom
        ? legal
            .filter((m) => m.from[0] === activeFrom[0] && m.from[1] === activeFrom[1])
            .map((m) => posKey(m.to[0], m.to[1]))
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

    if (restartBtn) {
      restartBtn.textContent =
        state.status === 'playing' ? t(lang, 'restart') : t(lang, 'playAgain');
    }
    if (resetScoreBtn) resetScoreBtn.textContent = t(lang, 'resetScore');

    if (stonesLLabel) stonesLLabel.textContent = t(lang, 'stonesL');
    if (stonesLVal) stonesLVal.textContent = String(counts.L);
    if (stonesDLabel) stonesDLabel.textContent = t(lang, 'stonesD');
    if (stonesDVal) stonesDVal.textContent = String(counts.D);

    if (statusEl) {
      statusEl.textContent = getStatusText(lang, legal);
      statusEl.className = 'game-status';
      if (state.status === 'won') {
        const lostToAi = state.mode === 'computer' && state.winner !== state.humanSymbol;
        statusEl.classList.add(lostToAi ? 'game-status--loss' : 'game-status--win');
      } else if (state.status === 'draw') {
        statusEl.classList.add('game-status--draw');
      }
      statusEl.dataset.gameStatus = state.status;
    }

    if (nodesEl) {
      boardWrapEl?.setAttribute('aria-label', t(lang, 'boardAria'));
      nodesEl.querySelectorAll('.aq-node').forEach((btn) => {
        const r = Number(btn.dataset.row);
        const c = Number(btn.dataset.col);
        const piece = state.board[r][c];
        const key = posKey(r, c);
        const isSel = Boolean(activeFrom && activeFrom[0] === r && activeFrom[1] === c);
        const isTarget = targetSet.has(key);
        const isSelectable = interactive && !state.mustContinueFrom && movableSet.has(key);

        btn.dataset.piece = piece || '';
        btn.dataset.target = isTarget ? 'true' : 'false';
        btn.classList.toggle('aq-node--selected', isSel);
        btn.classList.toggle('aq-node--target', isTarget);
        btn.classList.toggle('aq-node--selectable', isSelectable);
        btn.innerHTML = piece ? `<span class="aq-stone aq-stone--${piece}" aria-hidden="true"></span>` : '';

        const stateLabel = piece ? playerLabel(lang, piece) : t(lang, 'empty');
        btn.setAttribute('aria-label', t(lang, 'nodeAria', { r: r + 1, c: c + 1, state: stateLabel }));
      });
    }

    if (scoreLLabel) scoreLLabel.textContent = t(lang, 'scoreL');
    if (scoreDLabel) scoreDLabel.textContent = t(lang, 'scoreD');
    if (scoreDrawLabel) scoreDrawLabel.textContent = t(lang, 'scoreDraw');
    if (scoreLVal) scoreLVal.textContent = String(scores.L);
    if (scoreDVal) scoreDVal.textContent = String(scores.D);
    if (scoreDrawVal) scoreDrawVal.textContent = String(scores.draw);
  }

  buildBoard();

  modeSelectEl?.addEventListener('change', (e) => restartGame({ mode: e.target.value }));
  difficultySelectEl?.addEventListener('change', (e) => restartGame({ difficulty: e.target.value }));
  restartBtn?.addEventListener('click', () => restartGame());
  resetScoreBtn?.addEventListener('click', () => {
    scores = { L: 0, D: 0, draw: 0 };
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
