import { initSiteShell } from '../../shared/js/shell.js';
import { settingsStore } from '../../shared/js/settings.js';
import { createTranslator } from '../../shared/js/i18n.js';
import { storage, gameStorageKey } from '../../shared/js/storage.js';
import { createRng } from '../../shared/js/rng.js';
import { GAME_TRANSLATIONS } from './i18n.js';
import {
  NODE_COUNT,
  VALID_MODES,
  VALID_DIFFICULTIES,
  createInitialState,
  getPhase,
  getLegalActions,
  applyAction,
  chooseAiAction,
} from './rules.js';

const GAME_ID = '010';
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
    return `<svg class="tmm-stone__motif" viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="12" r="4.5" fill="currentColor" opacity="0.88"/>
    </svg>`;
  }
  return `<svg class="tmm-stone__motif" viewBox="0 0 24 24" aria-hidden="true">
    <circle cx="12" cy="12" r="6.5" fill="none" stroke="currentColor" stroke-width="2.5" opacity="0.8"/>
  </svg>`;
}

export function initThreeMensMorris() {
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
  const handEl = document.getElementById('tmm-hand');
  const boardWrapEl = document.getElementById('tmm-board');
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
    selectedNode = null;
    const activeToken = sessionToken;
    render();
    aiTimer = setTimeout(() => {
      aiTimer = null;
      if (activeToken !== sessionToken) return;
      aiPending = false;
      const rng = createRng(`tmm-${Date.now()}-${seedStep++}`);
      const aiAct = chooseAiAction(state, rng);
      if (!aiAct) {
        render();
        return;
      }
      const res = applyAction(state, aiAct);
      if (res.ok) {
        state = res.state;
        recordOutcomeIfTerminal(state);
      }
      render();
    }, AI_DELAY_MS);
  }

  function handleNodeClick(idx) {
    if (aiPending || isComputerTurn() || state.status !== 'playing') return;

    const phase = getPhase(state);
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
      <svg class="tmm-lines" viewBox="0 0 100 100" aria-hidden="true">
        <rect class="tmm-line" x="15" y="15" width="70" height="70"></rect>
        <line class="tmm-line" x1="50" y1="15" x2="50" y2="85"></line>
        <line class="tmm-line" x1="15" y1="50" x2="85" y2="50"></line>
        <line class="tmm-line" x1="15" y1="15" x2="85" y2="85"></line>
        <line class="tmm-line" x1="85" y1="15" x2="15" y2="85"></line>
      </svg>
    `;

    for (let i = 0; i < NODE_COUNT; i += 1) {
      const r = Math.floor(i / 3);
      const c = i % 3;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'tmm-node';
      btn.dataset.node = String(i);
      btn.style.top = `${15 + r * 35}%`;
      btn.style.left = `${15 + c * 35}%`;
      btn.addEventListener('click', () => handleNodeClick(i));
      btn.addEventListener('keydown', (e) => {
        let nr = r;
        let nc = c;
        if (e.key === 'ArrowRight') nc = (c + 1) % 3;
        else if (e.key === 'ArrowLeft') nc = (c + 2) % 3;
        else if (e.key === 'ArrowDown') nr = (r + 1) % 3;
        else if (e.key === 'ArrowUp') nr = (r + 2) % 3;
        else return;
        e.preventDefault();
        boardWrapEl.querySelector(`[data-node="${nr * 3 + nc}"]`)?.focus();
      });
      boardWrapEl.appendChild(btn);
    }
  }

  function playerLabel(lang, symbol) {
    return symbol === 'B' ? t(lang, 'playerB') : t(lang, 'playerW');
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
      return state.drawReason === 'repetition'
        ? t(lang, 'drawRepetition')
        : t(lang, 'drawLimit');
    }
    const curName = playerLabel(lang, state.currentPlayer);
    const phase = getPhase(state) === 'placing' ? t(lang, 'phasePlacing') : t(lang, 'phaseMoving');
    if (state.mode === 'computer') {
      return isComputerTurn()
        ? t(lang, 'turnComputer', { player: curName })
        : t(lang, 'turnHuman', { player: curName, phase });
    }
    return t(lang, 'turnPlayer', { player: curName, phase });
  }

  function render() {
    const { lang } = settingsStore.getState();
    const legal = getLegalActions(state);
    const winSet = new Set(state.winningLine || []);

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
    if (handEl) handEl.textContent = t(lang, 'handInfo', { b: state.unplaced.B, w: state.unplaced.W });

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

    const destSet = new Set(
      !aiPending && !isComputerTurn() && selectedNode !== null
        ? legal.filter((a) => a.type === 'move' && a.from === selectedNode).map((a) => a.to)
        : [],
    );

    if (boardWrapEl) {
      boardWrapEl.setAttribute('aria-label', t(lang, 'boardAria'));
      const nodes = boardWrapEl.querySelectorAll('.tmm-node');
      nodes.forEach((btn) => {
        const idx = Number(btn.dataset.node);
        const r = Math.floor(idx / 3) + 1;
        const c = (idx % 3) + 1;
        const stone = state.board[idx];
        const isSel = selectedNode === idx;
        const isDest = destSet.has(idx);
        const isWin = winSet.has(idx);

        btn.classList.toggle('tmm-node--selected', isSel);
        btn.classList.toggle('tmm-node--dest', isDest);
        btn.classList.toggle('tmm-node--win', isWin);
        btn.dataset.stone = stone || '';
        btn.dataset.legalDest = isDest ? 'true' : 'false';

        if (stone) {
          btn.innerHTML = `<span class="tmm-stone tmm-stone--${stone.toLowerCase()}">${stoneSvg(stone)}</span>`;
        } else {
          btn.innerHTML = '';
        }

        let aria = stone
          ? t(lang, 'nodeStone', { row: r, col: c, player: playerLabel(lang, stone) })
          : t(lang, 'nodeEmpty', { row: r, col: c });
        if (isDest) aria += t(lang, 'nodeLegal');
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
