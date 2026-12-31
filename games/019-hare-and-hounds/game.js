import { initSiteShell } from '../../shared/js/shell.js';
import { settingsStore } from '../../shared/js/settings.js';
import { createTranslator } from '../../shared/js/i18n.js';
import { storage, gameStorageKey } from '../../shared/js/storage.js';
import { createRng } from '../../shared/js/rng.js';
import { GAME_TRANSLATIONS } from './i18n.js';
import {
  NODES,
  ADJACENCY,
  MAX_STALL_MOVES,
  VALID_SIDES,
  VALID_MODES,
  VALID_DIFFICULTIES,
  createInitialState,
  getLegalMoves,
  applyMove,
  chooseAiMove,
} from './rules.js';

const GAME_ID = '019';
const STORAGE_KEY = gameStorageKey(GAME_ID);
const AI_DELAY_MS = 260;

const t = createTranslator(GAME_TRANSLATIONS);

const HOUND_SVG =
  '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M5 7l3-3 3 3h2l3-3 3 3v7c0 3-2.5 5-7 5s-7-2-7-5V7zm4.5 5a1.2 1.2 0 100 2.4 1.2 1.2 0 000-2.4zm5 0a1.2 1.2 0 100 2.4 1.2 1.2 0 000-2.4z"/></svg>';

const HARE_SVG =
  '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M8.5 3c1.2 0 2.2 2.4 2.4 5.5h2.2C13.3 5.4 14.3 3 15.5 3c1 0 1.6 2 1.2 5.2l-.4 2.3A5.5 5.5 0 0112 20a5.5 5.5 0 01-4.3-9.5l-.4-2.3C6.9 5 7.5 3 8.5 3z"/></svg>';

function isValidPersisted(val) {
  return (
    val !== null &&
    typeof val === 'object' &&
    !Array.isArray(val) &&
    val.version === 1 &&
    VALID_MODES.includes(val.mode) &&
    VALID_DIFFICULTIES.includes(val.difficulty) &&
    VALID_SIDES.includes(val.humanSymbol) &&
    val.scores &&
    typeof val.scores === 'object' &&
    Number.isInteger(val.scores.D) &&
    Number.isInteger(val.scores.H)
  );
}

function loadSavedData() {
  return storage.readJson(
    STORAGE_KEY,
    {
      version: 1,
      mode: 'computer',
      difficulty: 'medium',
      humanSymbol: 'D',
      scores: { D: 0, H: 0 },
    },
    isValidPersisted,
  );
}

export function initHareAndHounds() {
  const saved = loadSavedData();
  let scores = { ...saved.scores };
  let state = createInitialState({
    mode: saved.mode,
    difficulty: saved.difficulty,
    humanSymbol: saved.humanSymbol,
  });

  let selectedNode = null;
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
  const sideGroupEl = document.getElementById('side-group');
  const sideLabelEl = document.getElementById('side-label');
  const sideSelectEl = document.getElementById('side-select');
  const difficultyGroupEl = document.getElementById('difficulty-group');
  const difficultyLabelEl = document.getElementById('difficulty-label');
  const difficultySelectEl = document.getElementById('difficulty-select');
  const restartBtn = document.getElementById('restart-btn');
  const resetScoreBtn = document.getElementById('reset-score-btn');
  const statusEl = document.getElementById('game-status');
  const stallLabelEl = document.getElementById('stall-label');
  const stallValEl = document.getElementById('stall-val');
  const boardWrapEl = document.getElementById('hh-board-wrap');
  const svgEl = document.getElementById('hh-svg');
  const nodesEl = document.getElementById('hh-nodes');
  const scoreDLabel = document.getElementById('score-d-label');
  const scoreHLabel = document.getElementById('score-h-label');
  const scoreDVal = document.getElementById('score-d-val');
  const scoreHVal = document.getElementById('score-h-val');

  function persist() {
    storage.writeJson(STORAGE_KEY, {
      version: 1,
      mode: state.mode,
      difficulty: state.difficulty,
      humanSymbol: state.humanSymbol,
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
    if (nextState.status === 'won' && (nextState.winner === 'D' || nextState.winner === 'H')) {
      scores[nextState.winner] += 1;
      persist();
    }
  }

  function executeMove(move) {
    const res = applyMove(state, move);
    if (!res.ok) return false;
    state = res.state;
    selectedNode = null;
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
      const rng = createRng(`hh-${Date.now()}-${seedStep++}`);
      const aiMove = chooseAiMove(state, rng);
      if (!aiMove) {
        render();
        return;
      }
      executeMove(aiMove);
    }, AI_DELAY_MS);
  }

  function handleNodeClick(id) {
    if (aiPending || isComputerTurn() || state.status !== 'playing') return;
    const legal = getLegalMoves(state);
    const activeFrom = state.currentPlayer === 'H' ? state.hare : selectedNode;

    if (activeFrom !== null) {
      const target = legal.find((m) => m.from === activeFrom && m.to === id);
      if (target) {
        executeMove(target);
        return;
      }
    }

    if (state.currentPlayer === 'D') {
      const movable = legal.some((m) => m.from === id);
      if (movable) {
        selectedNode = selectedNode === id ? null : id;
        render();
      }
    }
  }

  function handleNodeKeydown(e, id) {
    const dirMap = {
      ArrowUp: [-1, 0],
      ArrowDown: [1, 0],
      ArrowLeft: [0, -1],
      ArrowRight: [0, 1],
    };
    const delta = dirMap[e.key];
    if (!delta) return;
    e.preventDefault();
    const cur = NODES[id];
    let best = null;
    let bestDist = Infinity;
    for (const node of NODES) {
      if (node.id === id) continue;
      const dr = node.row - cur.row;
      const dc = node.col - cur.col;
      const aligned =
        (delta[0] !== 0 && Math.sign(dr) === delta[0]) ||
        (delta[1] !== 0 && Math.sign(dc) === delta[1]);
      if (!aligned) continue;
      const penalty = delta[0] !== 0 ? Math.abs(dc) * 3 : Math.abs(dr) * 3;
      const dist = Math.abs(dr) + Math.abs(dc) + penalty;
      if (dist < bestDist) {
        bestDist = dist;
        best = node.id;
      }
    }
    if (best !== null) {
      nodesEl?.querySelector(`.hh-node[data-node="${best}"]`)?.focus();
    }
  }

  function buildBoard() {
    if (!svgEl || !nodesEl) return;
    const padX = 56;
    const padY = 52;
    const stepX = 110;
    const stepY = 100;
    const width = padX * 2 + 4 * stepX;
    const height = padY * 2 + 2 * stepY;
    svgEl.setAttribute('viewBox', `0 0 ${width} ${height}`);

    const coords = NODES.map((n) => ({ x: padX + n.col * stepX, y: padY + n.row * stepY }));
    const lines = [];
    for (let u = 0; u < NODES.length; u += 1) {
      for (const v of ADJACENCY[u]) {
        if (v > u) {
          lines.push(
            `<line class="hh-line" x1="${coords[u].x}" y1="${coords[u].y}" x2="${coords[v].x}" y2="${coords[v].y}" />`,
          );
        }
      }
    }
    const circles = coords.map(
      (pt) => `<circle class="hh-point-bg" cx="${pt.x}" cy="${pt.y}" r="18" />`,
    );
    svgEl.innerHTML = `${lines.join('')}${circles.join('')}`;

    nodesEl.innerHTML = '';
    NODES.forEach((n, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'hh-node';
      btn.dataset.node = String(n.id);
      btn.style.left = `${(coords[idx].x / width) * 100}%`;
      btn.style.top = `${(coords[idx].y / height) * 100}%`;
      btn.addEventListener('click', () => handleNodeClick(n.id));
      btn.addEventListener('keydown', (e) => handleNodeKeydown(e, n.id));
      nodesEl.appendChild(btn);
    });
  }

  function restartGame(overrides = {}) {
    cancelPendingAi();
    state = createInitialState({
      mode: overrides.mode ?? state.mode,
      difficulty: overrides.difficulty ?? state.difficulty,
      humanSymbol: overrides.humanSymbol ?? state.humanSymbol,
    });
    selectedNode = null;
    persist();
    render();
    scheduleAiIfNeeded();
  }

  function playerLabel(lang, symbol) {
    return symbol === 'D' ? t(lang, 'playerD') : t(lang, 'playerH');
  }

  function getStatusText(lang) {
    if (state.status === 'won') {
      if (state.winner === 'D') return t(lang, 'winD');
      return state.endReason === 'hound_stall' ? t(lang, 'winHStall') : t(lang, 'winHEscape');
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
    const interactive = !aiPending && !isComputerTurn() && state.status === 'playing';
    const legal = interactive ? getLegalMoves(state) : [];

    const activeFrom = interactive && state.currentPlayer === 'H' ? state.hare : selectedNode;
    const movableSet = new Set(legal.map((m) => m.from));
    const targetSet = new Set(
      activeFrom !== null ? legal.filter((m) => m.from === activeFrom).map((m) => m.to) : [],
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

    if (sideGroupEl) sideGroupEl.hidden = state.mode !== 'computer';
    if (sideLabelEl) sideLabelEl.textContent = t(lang, 'sideLabel');
    if (sideSelectEl) {
      sideSelectEl.innerHTML = VALID_SIDES.map(
        (s) => `<option value="${s}">${t(lang, `sides.${s}`)}</option>`,
      ).join('');
      sideSelectEl.value = state.humanSymbol;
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

    if (stallLabelEl) stallLabelEl.textContent = t(lang, 'stallLabel');
    if (stallValEl) stallValEl.textContent = `${state.stallCount} / ${MAX_STALL_MOVES}`;

    if (statusEl) {
      statusEl.textContent = getStatusText(lang);
      statusEl.className = 'game-status';
      if (state.status === 'won') {
        const lostToAi = state.mode === 'computer' && state.winner !== state.humanSymbol;
        statusEl.classList.add(lostToAi ? 'game-status--loss' : 'game-status--win');
      }
      statusEl.dataset.gameStatus = state.status;
    }

    if (nodesEl) {
      boardWrapEl?.setAttribute('aria-label', t(lang, 'boardAria'));
      nodesEl.querySelectorAll('.hh-node').forEach((btn) => {
        const id = Number(btn.dataset.node);
        const piece = state.hare === id ? 'H' : state.hounds.includes(id) ? 'D' : '';
        const isSel = activeFrom === id;
        const isTarget = targetSet.has(id);
        const isSelectable = interactive && state.currentPlayer === 'D' && movableSet.has(id);

        btn.dataset.piece = piece;
        btn.dataset.target = isTarget ? 'true' : 'false';
        btn.classList.toggle('hh-node--selected', isSel);
        btn.classList.toggle('hh-node--target', isTarget);
        btn.classList.toggle('hh-node--selectable', isSelectable);
        btn.innerHTML = piece
          ? `<span class="hh-token hh-token--${piece}" aria-hidden="true">${piece === 'D' ? HOUND_SVG : HARE_SVG}</span>`
          : '';

        const stateLabel = piece ? playerLabel(lang, piece) : t(lang, 'empty');
        btn.setAttribute('aria-label', t(lang, 'nodeAria', { id: id + 1, state: stateLabel }));
      });
    }

    if (scoreDLabel) scoreDLabel.textContent = t(lang, 'scoreD');
    if (scoreHLabel) scoreHLabel.textContent = t(lang, 'scoreH');
    if (scoreDVal) scoreDVal.textContent = String(scores.D);
    if (scoreHVal) scoreHVal.textContent = String(scores.H);
  }

  buildBoard();

  modeSelectEl?.addEventListener('change', (e) => restartGame({ mode: e.target.value }));
  sideSelectEl?.addEventListener('change', (e) => restartGame({ humanSymbol: e.target.value }));
  difficultySelectEl?.addEventListener('change', (e) => restartGame({ difficulty: e.target.value }));
  restartBtn?.addEventListener('click', () => restartGame());
  resetScoreBtn?.addEventListener('click', () => {
    scores = { D: 0, H: 0 };
    persist();
    render();
  });

  window.addEventListener('pagehide', cancelPendingAi);

  initSiteShell({
    rootPrefix: '../../',
    isGamePage: true,
    onLanguageChange: () => render(),
  });

  scheduleAiIfNeeded();
}
