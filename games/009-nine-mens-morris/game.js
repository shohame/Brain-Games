import { initSiteShell } from '../../shared/js/shell.js';
import { settingsStore } from '../../shared/js/settings.js';
import { createTranslator } from '../../shared/js/i18n.js';
import { storage, gameStorageKey } from '../../shared/js/storage.js';
import { createRng } from '../../shared/js/rng.js';
import { GAME_TRANSLATIONS } from './i18n.js';
import {
  NODE_COUNT,
  NODE_COORDS,
  VALID_MODES,
  VALID_DIFFICULTIES,
  createInitialState,
  countStonesOnBoard,
  getPlayerPhase,
  getLegalActions,
  applyAction,
  chooseAiTurn,
} from './rules.js';

const GAME_ID = '009';
const STORAGE_KEY = gameStorageKey(GAME_ID);
const AI_STEP_DELAY_MS = 240;

const t = createTranslator(GAME_TRANSLATIONS);

function gridToPct(val) {
  return 10 + (val / 6) * 80;
}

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

function stoneSvg(player) {
  if (player === 'B') {
    return `<svg class="nmm-stone__motif" viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="12" r="4.5" fill="currentColor" opacity="0.88"/>
    </svg>`;
  }
  return `<svg class="nmm-stone__motif" viewBox="0 0 24 24" aria-hidden="true">
    <circle cx="12" cy="12" r="6.5" fill="none" stroke="currentColor" stroke-width="2.5" opacity="0.8"/>
  </svg>`;
}

function findSpatialNeighbor(nodeIdx, dr, dc) {
  const [r0, c0] = NODE_COORDS[nodeIdx];
  let best = null;
  let bestDist = Infinity;
  for (let i = 0; i < NODE_COUNT; i += 1) {
    if (i === nodeIdx) continue;
    const [r, c] = NODE_COORDS[i];
    const diffR = r - r0;
    const diffC = c - c0;
    if (dr !== 0 && Math.sign(diffR) !== dr) continue;
    if (dc !== 0 && Math.sign(diffC) !== dc) continue;
    const primary = dr !== 0 ? Math.abs(diffR) : Math.abs(diffC);
    const secondary = dr !== 0 ? Math.abs(diffC) : Math.abs(diffR);
    const dist = primary * 10 + secondary * 25;
    if (dist < bestDist) {
      bestDist = dist;
      best = i;
    }
  }
  return best;
}

export function initNineMensMorris() {
  const saved = loadSavedData();
  let scores = { ...saved.scores };
  let state = createInitialState({
    mode: saved.mode,
    difficulty: saved.difficulty,
    humanSymbol: 'B',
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
  const difficultyGroupEl = document.getElementById('difficulty-group');
  const difficultyLabelEl = document.getElementById('difficulty-label');
  const difficultySelectEl = document.getElementById('difficulty-select');
  const restartBtn = document.getElementById('restart-btn');
  const resetScoreBtn = document.getElementById('reset-score-btn');
  const statusEl = document.getElementById('game-status');
  const handBEl = document.getElementById('hand-b');
  const handWEl = document.getElementById('hand-w');
  const boardWrapEl = document.getElementById('nmm-board');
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

  function runAiSteps(actions, idx, activeToken) {
    if (activeToken !== sessionToken) return;
    if (idx >= actions.length) {
      aiPending = false;
      render();
      return;
    }
    const res = applyAction(state, actions[idx]);
    if (!res.ok) {
      aiPending = false;
      render();
      return;
    }
    state = res.state;
    recordOutcomeIfTerminal(state);
    render();
    if (idx + 1 < actions.length && state.status === 'playing') {
      aiTimer = setTimeout(() => {
        aiTimer = null;
        runAiSteps(actions, idx + 1, activeToken);
      }, AI_STEP_DELAY_MS);
    } else {
      aiPending = false;
      render();
    }
  }

  function scheduleAiIfNeeded() {
    if (!isComputerTurn()) return;
    aiPending = true;
    selectedNode = null;
    const activeToken = sessionToken;
    render();
    aiTimer = setTimeout(() => {
      aiTimer = null;
      if (activeToken !== sessionToken) return;
      const rng = createRng(`nmm-${Date.now()}-${seedStep++}`);
      const actions = chooseAiTurn(state, rng);
      if (!actions || actions.length === 0) {
        aiPending = false;
        render();
        return;
      }
      runAiSteps(actions, 0, activeToken);
    }, AI_STEP_DELAY_MS);
  }

  function handleNodeClick(idx) {
    if (aiPending || isComputerTurn() || state.status !== 'playing') return;

    if (state.pendingCapture) {
      const res = applyAction(state, { type: 'capture', target: idx });
      if (res.ok) {
        state = res.state;
        selectedNode = null;
        recordOutcomeIfTerminal(state);
        render();
        scheduleAiIfNeeded();
      }
      return;
    }

    const phase = getPlayerPhase(state);
    if (phase === 'placing') {
      const res = applyAction(state, { type: 'place', to: idx });
      if (res.ok) {
        state = res.state;
        selectedNode = null;
        recordOutcomeIfTerminal(state);
        render();
        scheduleAiIfNeeded();
      }
      return;
    }

    // Moving or Flying phase
    if (selectedNode !== null) {
      if (selectedNode === idx) {
        selectedNode = null;
        render();
        return;
      }
      const res = applyAction(state, { type: 'move', from: selectedNode, to: idx });
      if (res.ok) {
        state = res.state;
        selectedNode = null;
        recordOutcomeIfTerminal(state);
        render();
        scheduleAiIfNeeded();
        return;
      }
    }

    if (state.board[idx] === state.currentPlayer) {
      const legal = getLegalActions(state);
      if (legal.some((a) => a.type === 'move' && a.from === idx)) {
        selectedNode = idx;
        render();
      }
    }
  }

  function restartGame(overrides = {}) {
    cancelPendingAi();
    state = createInitialState({
      mode: overrides.mode ?? state.mode,
      difficulty: overrides.difficulty ?? state.difficulty,
      humanSymbol: 'B',
    });
    selectedNode = null;
    persist();
    render();
    scheduleAiIfNeeded();
  }

  function buildBoard() {
    if (!boardWrapEl) return;
    boardWrapEl.innerHTML = `
      <svg class="nmm-lines" viewBox="0 0 100 100" aria-hidden="true">
        <rect class="nmm-line" x="10" y="10" width="80" height="80"></rect>
        <rect class="nmm-line" x="23.33" y="23.33" width="53.34" height="53.34"></rect>
        <rect class="nmm-line" x="36.67" y="36.67" width="26.66" height="26.66"></rect>
        <line class="nmm-line" x1="50" y1="10" x2="50" y2="36.67"></line>
        <line class="nmm-line" x1="50" y1="63.33" x2="50" y2="90"></line>
        <line class="nmm-line" x1="10" y1="50" x2="36.67" y2="50"></line>
        <line class="nmm-line" x1="63.33" y1="50" x2="90" y2="50"></line>
      </svg>
    `;

    for (let i = 0; i < NODE_COUNT; i += 1) {
      const [r, c] = NODE_COORDS[i];
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'nmm-node';
      btn.dataset.node = String(i);
      btn.style.top = `${gridToPct(r)}%`;
      btn.style.left = `${gridToPct(c)}%`;
      btn.addEventListener('click', () => handleNodeClick(i));
      btn.addEventListener('keydown', (e) => {
        let target = null;
        if (e.key === 'ArrowRight') target = findSpatialNeighbor(i, 0, 1);
        else if (e.key === 'ArrowLeft') target = findSpatialNeighbor(i, 0, -1);
        else if (e.key === 'ArrowDown') target = findSpatialNeighbor(i, 1, 0);
        else if (e.key === 'ArrowUp') target = findSpatialNeighbor(i, -1, 0);
        else return;
        e.preventDefault();
        if (target !== null) {
          boardWrapEl.querySelector(`[data-node="${target}"]`)?.focus();
        }
      });
      boardWrapEl.appendChild(btn);
    }
  }

  function playerLabel(lang, symbol) {
    return symbol === 'B' ? t(lang, 'playerB') : t(lang, 'playerW');
  }

  function phaseLabel(lang, phase) {
    if (phase === 'placing') return t(lang, 'phasePlacing');
    if (phase === 'flying') return t(lang, 'phaseFlying');
    return t(lang, 'phaseMoving');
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
    if (state.status === 'draw') return t(lang, 'drawResult');

    const curName = playerLabel(lang, state.currentPlayer);
    if (state.mode === 'computer' && isComputerTurn()) {
      return t(lang, 'turnComputer', { player: curName });
    }
    if (state.pendingCapture) {
      return t(lang, 'capturePrompt', { player: curName });
    }
    const phase = phaseLabel(lang, getPlayerPhase(state));
    if (state.mode === 'computer') {
      return t(lang, 'turnHuman', { player: curName, phase });
    }
    return t(lang, 'turnPlayer', { player: curName, phase });
  }

  function render() {
    const { lang } = settingsStore.getState();
    const legal = getLegalActions(state);
    const onBoardB = countStonesOnBoard(state.board, 'B');
    const onBoardW = countStonesOnBoard(state.board, 'W');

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

    if (handBEl) handBEl.textContent = t(lang, 'handB', { hand: state.unplaced.B, board: onBoardB });
    if (handWEl) handWEl.textContent = t(lang, 'handW', { hand: state.unplaced.W, board: onBoardW });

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
      statusEl.dataset.pendingCapture = String(state.pendingCapture);
    }

    const removableSet = new Set(
      !aiPending && !isComputerTurn() && state.pendingCapture
        ? legal.map((a) => a.target)
        : [],
    );
    const destSet = new Set(
      !aiPending && !isComputerTurn() && !state.pendingCapture && selectedNode !== null
        ? legal.filter((a) => a.type === 'move' && a.from === selectedNode).map((a) => a.to)
        : [],
    );

    if (boardWrapEl) {
      boardWrapEl.setAttribute('aria-label', t(lang, 'boardAria'));
      const nodes = boardWrapEl.querySelectorAll('.nmm-node');
      nodes.forEach((btn) => {
        const idx = Number(btn.dataset.node);
        const stone = state.board[idx];
        const isSel = selectedNode === idx;
        const isDest = destSet.has(idx);
        const isRem = removableSet.has(idx);

        btn.classList.toggle('nmm-node--selected', isSel);
        btn.classList.toggle('nmm-node--dest', isDest);
        btn.classList.toggle('nmm-node--removable', isRem);
        btn.dataset.stone = stone || '';
        btn.dataset.removable = isRem ? 'true' : 'false';
        btn.dataset.legalDest = isDest ? 'true' : 'false';

        if (stone) {
          btn.innerHTML = `<span class="nmm-stone nmm-stone--${stone.toLowerCase()}">${stoneSvg(stone)}</span>`;
        } else {
          btn.innerHTML = '';
        }

        let aria = stone
          ? t(lang, 'nodeStone', { num: idx + 1, player: playerLabel(lang, stone) })
          : t(lang, 'nodeEmpty', { num: idx + 1 });
        if (isRem) aria += t(lang, 'nodeRemovable');
        else if (isDest) aria += t(lang, 'nodeLegal');
        btn.setAttribute('aria-label', aria);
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
