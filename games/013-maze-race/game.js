import { initSiteShell } from '../../shared/js/shell.js';
import { settingsStore } from '../../shared/js/settings.js';
import { createTranslator } from '../../shared/js/i18n.js';
import { storage, gameStorageKey } from '../../shared/js/storage.js';
import { createRng } from '../../shared/js/rng.js';
import { GAME_TRANSLATIONS } from './i18n.js';
import {
  BOARD_SIZE,
  WALL_GRID,
  VALID_MODES,
  VALID_DIFFICULTIES,
  createInitialState,
  getLegalPawnMoves,
  canPlaceWall,
  applyAction,
  chooseAiAction,
} from './rules.js';

const GAME_ID = '013';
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
    Number.isInteger(val.scores.P1) &&
    Number.isInteger(val.scores.P2)
  );
}

function loadSavedData() {
  return storage.readJson(
    STORAGE_KEY,
    {
      version: 1,
      mode: 'computer',
      difficulty: 'medium',
      scores: { P1: 0, P2: 0 },
    },
    isValidPersisted,
  );
}

function pawnSvg(player) {
  if (player === 'P1') {
    return `<svg class="mr-pawn__motif" viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="12" r="5" fill="currentColor" opacity="0.9"/>
    </svg>`;
  }
  return `<svg class="mr-pawn__motif" viewBox="0 0 24 24" aria-hidden="true">
    <circle cx="12" cy="12" r="6.5" fill="none" stroke="currentColor" stroke-width="2.8" opacity="0.9"/>
  </svg>`;
}

export function initMazeRace() {
  const saved = loadSavedData();
  let scores = { ...saved.scores };
  let state = createInitialState({
    mode: saved.mode,
    difficulty: saved.difficulty,
    humanSymbol: 'P1',
  });

  let activeTool = 'move'; // 'move' | 'h' | 'v'
  let errorKey = null;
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
  const wallsP1El = document.getElementById('walls-p1');
  const wallsP2El = document.getElementById('walls-p2');
  const toolMoveBtn = document.getElementById('tool-move');
  const toolHBtn = document.getElementById('tool-h');
  const toolVBtn = document.getElementById('tool-v');
  const gridEl = document.getElementById('mr-grid');
  const wallsLayerEl = document.getElementById('mr-walls-layer');
  const anchorsLayerEl = document.getElementById('mr-anchors-layer');
  const scoreP1Label = document.getElementById('score-p1-label');
  const scoreP2Label = document.getElementById('score-p2-label');
  const scoreP1Val = document.getElementById('score-p1-val');
  const scoreP2Val = document.getElementById('score-p2-val');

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
    if (nextState.status === 'won' && (nextState.winner === 'P1' || nextState.winner === 'P2')) {
      scores[nextState.winner] += 1;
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
      const rng = createRng(`mr-${Date.now()}-${seedStep++}`);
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

  function handleMoveClick(r, c) {
    if (aiPending || isComputerTurn() || state.status !== 'playing') return;
    const res = applyAction(state, { type: 'move', to: [r, c] });
    if (!res.ok) return;
    state = res.state;
    errorKey = null;
    activeTool = 'move';
    recordOutcomeIfTerminal(state);
    render();
    scheduleAiIfNeeded();
  }

  function handleWallClick(r, c) {
    if (aiPending || isComputerTurn() || state.status !== 'playing') return;
    if (activeTool !== 'h' && activeTool !== 'v') return;
    const res = applyAction(state, { type: 'wall', orientation: activeTool, row: r, col: c });
    if (!res.ok) {
      if (res.reason === 'blocks_path') errorKey = 'errBlocksPath';
      else if (res.reason === 'wall_collision') errorKey = 'errWallCollision';
      else if (res.reason === 'no_walls_left') errorKey = 'errNoWalls';
      render();
      return;
    }
    state = res.state;
    errorKey = null;
    activeTool = 'move';
    render();
    scheduleAiIfNeeded();
  }

  function setTool(tool) {
    if (tool !== 'move' && state.wallsLeft[state.currentPlayer] <= 0) {
      errorKey = 'errNoWalls';
      activeTool = 'move';
      render();
      return;
    }
    errorKey = null;
    activeTool = tool;
    render();
  }

  function restartGame(overrides = {}) {
    cancelPendingAi();
    state = createInitialState({
      mode: overrides.mode ?? state.mode,
      difficulty: overrides.difficulty ?? state.difficulty,
      humanSymbol: 'P1',
    });
    activeTool = 'move';
    errorKey = null;
    persist();
    render();
    scheduleAiIfNeeded();
  }

  function buildGrid() {
    if (!gridEl) return;
    gridEl.innerHTML = '';
    for (let r = 0; r < BOARD_SIZE; r += 1) {
      for (let c = 0; c < BOARD_SIZE; c += 1) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'mr-cell';
        if (r === 0) btn.classList.add('mr-cell--goal-p1');
        if (r === BOARD_SIZE - 1) btn.classList.add('mr-cell--goal-p2');
        btn.dataset.row = String(r);
        btn.dataset.col = String(c);
        btn.addEventListener('click', () => handleMoveClick(r, c));
        btn.addEventListener('keydown', (e) => {
          let nr = r;
          let nc = c;
          if (e.key === 'ArrowRight') nc = (c + 1) % BOARD_SIZE;
          else if (e.key === 'ArrowLeft') nc = (c + BOARD_SIZE - 1) % BOARD_SIZE;
          else if (e.key === 'ArrowDown') nr = (r + 1) % BOARD_SIZE;
          else if (e.key === 'ArrowUp') nr = (r + BOARD_SIZE - 1) % BOARD_SIZE;
          else return;
          e.preventDefault();
          gridEl.querySelector(`[data-row="${nr}"][data-col="${nc}"]`)?.focus();
        });
        gridEl.appendChild(btn);
      }
    }
  }

  function playerLabel(lang, symbol) {
    return symbol === 'P1' ? t(lang, 'playerP1') : t(lang, 'playerP2');
  }

  function shortLabel(lang, symbol) {
    return symbol === 'P1' ? t(lang, 'shortP1') : t(lang, 'shortP2');
  }

  function getStatusText(lang) {
    if (state.status === 'won') {
      if (state.mode === 'computer') {
        return state.winner === state.humanSymbol ? t(lang, 'winHuman') : t(lang, 'winComputer');
      }
      return t(lang, 'winPlayer', { player: shortLabel(lang, state.winner) });
    }
    if (errorKey) return t(lang, errorKey);
    const curName = playerLabel(lang, state.currentPlayer);
    if (state.mode === 'computer') {
      return isComputerTurn()
        ? t(lang, 'turnComputer', { player: shortLabel(lang, state.currentPlayer) })
        : t(lang, 'turnHuman', { player: curName });
    }
    return t(lang, 'turnPlayer', { player: curName });
  }

  function renderWallsAndAnchors(lang) {
    if (wallsLayerEl) {
      wallsLayerEl.innerHTML = '';
      const step = 100 / BOARD_SIZE;
      for (let r = 0; r < WALL_GRID; r += 1) {
        for (let c = 0; c < WALL_GRID; c += 1) {
          if (state.hWalls[r][c]) {
            const bar = document.createElement('div');
            bar.className = 'mr-wall-bar';
            bar.dataset.wall = `h-${r}-${c}`;
            bar.style.left = `${c * step + 0.4}%`;
            bar.style.top = `${(r + 1) * step - 0.8}%`;
            bar.style.width = `${step * 2 - 0.8}%`;
            bar.style.height = '1.6%';
            wallsLayerEl.appendChild(bar);
          }
          if (state.vWalls[r][c]) {
            const bar = document.createElement('div');
            bar.className = 'mr-wall-bar';
            bar.dataset.wall = `v-${r}-${c}`;
            bar.style.left = `${(c + 1) * step - 0.8}%`;
            bar.style.top = `${r * step + 0.4}%`;
            bar.style.width = '1.6%';
            bar.style.height = `${step * 2 - 0.8}%`;
            wallsLayerEl.appendChild(bar);
          }
        }
      }
    }

    if (anchorsLayerEl) {
      anchorsLayerEl.innerHTML = '';
      const showAnchors =
        (activeTool === 'h' || activeTool === 'v') &&
        !aiPending &&
        !isComputerTurn() &&
        state.status === 'playing' &&
        state.wallsLeft[state.currentPlayer] > 0;

      if (!showAnchors) return;

      const step = 100 / BOARD_SIZE;
      const oriName = activeTool === 'h' ? t(lang, 'oriH') : t(lang, 'oriV');
      for (let r = 0; r < WALL_GRID; r += 1) {
        for (let c = 0; c < WALL_GRID; c += 1) {
          if (!canPlaceWall(state, activeTool, r, c).ok) continue;
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'mr-anchor';
          btn.dataset.anchor = `${activeTool}-${r}-${c}`;
          btn.style.left = `${(c + 1) * step}%`;
          btn.style.top = `${(r + 1) * step}%`;
          btn.setAttribute(
            'aria-label',
            t(lang, 'wallAnchorAria', { ori: oriName, row: r + 1, col: c + 1 }),
          );
          btn.addEventListener('click', () => handleWallClick(r, c));
          anchorsLayerEl.appendChild(btn);
        }
      }
    }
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

    if (wallsP1El) wallsP1El.textContent = t(lang, 'wallsP1', { n: state.wallsLeft.P1 });
    if (wallsP2El) wallsP2El.textContent = t(lang, 'wallsP2', { n: state.wallsLeft.P2 });

    const controlsDisabled = state.status !== 'playing' || aiPending || isComputerTurn();
    const curWalls = state.wallsLeft[state.currentPlayer];

    if (toolMoveBtn) {
      toolMoveBtn.textContent = t(lang, 'toolMove');
      toolMoveBtn.classList.toggle('btn--primary', activeTool === 'move');
      toolMoveBtn.setAttribute('aria-pressed', String(activeTool === 'move'));
      toolMoveBtn.disabled = controlsDisabled;
    }
    if (toolHBtn) {
      toolHBtn.textContent = t(lang, 'toolHWall');
      toolHBtn.classList.toggle('btn--primary', activeTool === 'h');
      toolHBtn.setAttribute('aria-pressed', String(activeTool === 'h'));
      toolHBtn.disabled = controlsDisabled || curWalls <= 0;
    }
    if (toolVBtn) {
      toolVBtn.textContent = t(lang, 'toolVWall');
      toolVBtn.classList.toggle('btn--primary', activeTool === 'v');
      toolVBtn.setAttribute('aria-pressed', String(activeTool === 'v'));
      toolVBtn.disabled = controlsDisabled || curWalls <= 0;
    }

    if (statusEl) {
      statusEl.textContent = getStatusText(lang);
      statusEl.className = 'game-status';
      if (state.status === 'won') {
        const lostToAi = state.mode === 'computer' && state.winner !== state.humanSymbol;
        statusEl.classList.add(lostToAi ? 'game-status--loss' : 'game-status--win');
      } else if (errorKey) {
        statusEl.classList.add('game-status--loss');
      }
      statusEl.dataset.gameStatus = state.status;
    }

    const legalMoves =
      activeTool === 'move' && !controlsDisabled ? getLegalPawnMoves(state) : [];
    const legalSet = new Set(legalMoves.map(([r, c]) => `${r},${c}`));

    if (gridEl) {
      gridEl.setAttribute('aria-label', t(lang, 'boardAria'));
      const [p1r, p1c] = state.pawns.P1;
      const [p2r, p2c] = state.pawns.P2;
      const cells = gridEl.querySelectorAll('.mr-cell');
      cells.forEach((cell) => {
        const r = Number(cell.dataset.row);
        const c = Number(cell.dataset.col);
        const isLegal = legalSet.has(`${r},${c}`);
        let pawn = null;
        if (r === p1r && c === p1c) pawn = 'P1';
        else if (r === p2r && c === p2c) pawn = 'P2';

        cell.classList.toggle('mr-cell--legal', isLegal);
        cell.dataset.pawn = pawn || '';
        cell.dataset.legalMove = isLegal ? 'true' : 'false';

        if (pawn) {
          cell.innerHTML = `<span class="mr-pawn mr-pawn--${pawn.toLowerCase()}">${pawnSvg(pawn)}</span>`;
        } else {
          cell.innerHTML = '';
        }

        let aria = pawn
          ? t(lang, 'cellPawn', { row: r + 1, col: c + 1, player: shortLabel(lang, pawn) })
          : t(lang, 'cellEmpty', { row: r + 1, col: c + 1 });
        if (isLegal) aria += t(lang, 'cellLegalMove');
        cell.setAttribute('aria-label', aria);
      });
    }

    renderWallsAndAnchors(lang);

    if (scoreP1Label) scoreP1Label.textContent = t(lang, 'scoreP1');
    if (scoreP2Label) scoreP2Label.textContent = t(lang, 'scoreP2');
    if (scoreP1Val) scoreP1Val.textContent = String(scores.P1);
    if (scoreP2Val) scoreP2Val.textContent = String(scores.P2);
  }

  buildGrid();

  modeSelectEl?.addEventListener('change', (e) => restartGame({ mode: e.target.value }));
  difficultySelectEl?.addEventListener('change', (e) => restartGame({ difficulty: e.target.value }));
  restartBtn?.addEventListener('click', () => restartGame());
  resetScoreBtn?.addEventListener('click', () => {
    scores = { P1: 0, P2: 0 };
    persist();
    render();
  });
  toolMoveBtn?.addEventListener('click', () => setTool('move'));
  toolHBtn?.addEventListener('click', () => setTool('h'));
  toolVBtn?.addEventListener('click', () => setTool('v'));

  window.addEventListener('keydown', (e) => {
    if (e.target && ['INPUT', 'SELECT', 'TEXTAREA'].includes(e.target.tagName)) return;
    const k = e.key.toLowerCase();
    if (k === 'm') setTool('move');
    else if (k === 'h') setTool('h');
    else if (k === 'v') setTool('v');
  });

  window.addEventListener('pagehide', cancelPendingAi);

  initSiteShell({
    rootPrefix: '../../',
    isGamePage: true,
    onLanguageChange: () => render(),
  });
}
