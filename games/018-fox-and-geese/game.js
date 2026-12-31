import { initSiteShell } from '../../shared/js/shell.js';
import { settingsStore } from '../../shared/js/settings.js';
import { createTranslator } from '../../shared/js/i18n.js';
import { storage, gameStorageKey } from '../../shared/js/storage.js';
import { createRng } from '../../shared/js/rng.js';
import { GAME_TRANSLATIONS } from './i18n.js';
import {
  GRID_SIZE,
  VALID_SIDES,
  VALID_MODES,
  VALID_DIFFICULTIES,
  isValidPoint,
  isStrongPoint,
  countGeese,
  getFoxAllMoves,
  createInitialState,
  getLegalActions,
  applyAction,
  chooseAiAction,
} from './rules.js';

const GAME_ID = '018';
const STORAGE_KEY = gameStorageKey(GAME_ID);
const AI_DELAY_MS = 260;

const t = createTranslator(GAME_TRANSLATIONS);

const FOX_SVG =
  '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M4 4l5 4h6l5-4-1 9-7 7-7-7-1-9zm5 7a1.3 1.3 0 100 2.6 1.3 1.3 0 000-2.6zm6 0a1.3 1.3 0 100 2.6 1.3 1.3 0 000-2.6z"/></svg>';

const GOOSE_SVG =
  '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 4a3.2 3.2 0 013.2 3.2c0 1.3-.8 2.4-1.9 2.9l1.2 1.9h4.5c-.5 3.6-3.2 6.5-7 6.5S5.5 15.6 5 12h4.5l1.2-1.9A3.2 3.2 0 0112 4z"/></svg>';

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
    Number.isInteger(val.scores.G) &&
    Number.isInteger(val.scores.F) &&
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
      humanSymbol: 'G',
      scores: { G: 0, F: 0, draw: 0 },
    },
    isValidPersisted,
  );
}

function posKey(r, c) {
  return `${r},${c}`;
}

export function initFoxAndGeese() {
  const saved = loadSavedData();
  let scores = { ...saved.scores };
  let state = createInitialState({
    mode: saved.mode,
    difficulty: saved.difficulty,
    humanSymbol: saved.humanSymbol,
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
  const sideGroupEl = document.getElementById('side-group');
  const sideLabelEl = document.getElementById('side-label');
  const sideSelectEl = document.getElementById('side-select');
  const difficultyGroupEl = document.getElementById('difficulty-group');
  const difficultyLabelEl = document.getElementById('difficulty-label');
  const difficultySelectEl = document.getElementById('difficulty-select');
  const restartBtn = document.getElementById('restart-btn');
  const resetScoreBtn = document.getElementById('reset-score-btn');
  const statusEl = document.getElementById('game-status');
  const geeseLeftLabel = document.getElementById('geese-left-label');
  const geeseLeftVal = document.getElementById('geese-left-val');
  const foxMovesLabel = document.getElementById('fox-moves-label');
  const foxMovesVal = document.getElementById('fox-moves-val');
  const endTurnBtn = document.getElementById('end-turn-btn');
  const boardWrapEl = document.getElementById('fg-board-wrap');
  const svgEl = document.getElementById('fg-svg');
  const nodesEl = document.getElementById('fg-nodes');
  const scoreGLabel = document.getElementById('score-g-label');
  const scoreFLabel = document.getElementById('score-f-label');
  const scoreDrawLabel = document.getElementById('score-draw-label');
  const scoreGVal = document.getElementById('score-g-val');
  const scoreFVal = document.getElementById('score-f-val');
  const scoreDrawVal = document.getElementById('score-draw-val');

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
    if (nextState.status === 'won' && (nextState.winner === 'G' || nextState.winner === 'F')) {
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
    selected = state.foxChain ? state.foxChain.slice() : null;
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
      const rng = createRng(`fg-${Date.now()}-${seedStep++}`);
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
    const activeFrom = state.foxChain || selected;

    if (activeFrom) {
      const target = legalMoves.find(
        (m) => m.from[0] === activeFrom[0] && m.from[1] === activeFrom[1] && m.to[0] === r && m.to[1] === c,
      );
      if (target) {
        executeAction(target);
        return;
      }
    }

    if (!state.foxChain) {
      const movable = legalMoves.some((m) => m.from[0] === r && m.from[1] === c);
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
    let nr = r;
    let nc = c;
    for (let step = 0; step < GRID_SIZE; step += 1) {
      nr = (nr + delta[0] + GRID_SIZE) % GRID_SIZE;
      nc = (nc + delta[1] + GRID_SIZE) % GRID_SIZE;
      if (isValidPoint(nr, nc)) {
        nodesEl?.querySelector(`.fg-node[data-row="${nr}"][data-col="${nc}"]`)?.focus();
        break;
      }
    }
  }

  function buildBoard() {
    if (!svgEl || !nodesEl) return;
    const pad = 44;
    const step = 64;
    const dim = pad * 2 + (GRID_SIZE - 1) * step;
    svgEl.setAttribute('viewBox', `0 0 ${dim} ${dim}`);

    // Cross wooden plate silhouette
    const p = (idx) => pad + idx * step;
    const m = 24;
    const crossPath = [
      `M ${p(2) - m} ${p(0) - m}`,
      `H ${p(4) + m}`,
      `V ${p(2) - m}`,
      `H ${p(6) + m}`,
      `V ${p(4) + m}`,
      `H ${p(4) + m}`,
      `V ${p(6) + m}`,
      `H ${p(2) - m}`,
      `V ${p(4) + m}`,
      `H ${p(0) - m}`,
      `V ${p(2) - m}`,
      `H ${p(2) - m}`,
      'Z',
    ].join(' ');

    const lines = [];
    const dots = [];
    for (let r = 0; r < GRID_SIZE; r += 1) {
      for (let c = 0; c < GRID_SIZE; c += 1) {
        if (!isValidPoint(r, c)) continue;
        const x = p(c);
        const y = p(r);
        dots.push(`<circle class="fg-dot" cx="${x}" cy="${y}" r="4" />`);
        if (isValidPoint(r, c + 1)) lines.push(`<line class="fg-line" x1="${x}" y1="${y}" x2="${p(c + 1)}" y2="${y}" />`);
        if (isValidPoint(r + 1, c)) lines.push(`<line class="fg-line" x1="${x}" y1="${y}" x2="${x}" y2="${p(r + 1)}" />`);
        if (isStrongPoint(r, c)) {
          if (isValidPoint(r + 1, c + 1)) {
            lines.push(`<line class="fg-line" x1="${x}" y1="${y}" x2="${p(c + 1)}" y2="${p(r + 1)}" />`);
          }
          if (isValidPoint(r + 1, c - 1)) {
            lines.push(`<line class="fg-line" x1="${x}" y1="${y}" x2="${p(c - 1)}" y2="${p(r + 1)}" />`);
          }
        }
      }
    }
    svgEl.innerHTML = `<path class="fg-cross-bg" d="${crossPath}" />${lines.join('')}${dots.join('')}`;

    nodesEl.innerHTML = '';
    for (let r = 0; r < GRID_SIZE; r += 1) {
      for (let c = 0; c < GRID_SIZE; c += 1) {
        if (!isValidPoint(r, c)) continue;
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'fg-node';
        btn.dataset.row = String(r);
        btn.dataset.col = String(c);
        btn.style.left = `${(p(c) / dim) * 100}%`;
        btn.style.top = `${(p(r) / dim) * 100}%`;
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
      humanSymbol: overrides.humanSymbol ?? state.humanSymbol,
    });
    selected = null;
    persist();
    render();
    scheduleAiIfNeeded();
  }

  function playerLabel(lang, symbol) {
    return symbol === 'G' ? t(lang, 'playerG') : t(lang, 'playerF');
  }

  function getStatusText(lang) {
    if (state.status === 'won') {
      return state.winner === 'G' ? t(lang, 'winG') : t(lang, 'winF');
    }
    if (state.status === 'draw') return t(lang, 'drawResult');

    const curName = playerLabel(lang, state.currentPlayer);
    const note = state.foxChain && !isComputerTurn() ? t(lang, 'chainNote') : '';
    if (state.mode === 'computer') {
      return isComputerTurn()
        ? t(lang, 'turnComputer', { player: curName })
        : `${t(lang, 'turnHuman', { player: curName })}${note}`;
    }
    return `${t(lang, 'turnPlayer', { player: curName })}${note}`;
  }

  function render() {
    const { lang } = settingsStore.getState();
    const geese = countGeese(state.board);
    const foxMobility = getFoxAllMoves(state.board).length;
    const interactive = !aiPending && !isComputerTurn() && state.status === 'playing';
    const legalMoves = interactive ? getLegalActions(state).filter((a) => a.type === 'move') : [];

    // Auto-select Fox when it's Fox's turn so player immediately sees Fox's legal moves!
    const autoFox =
      interactive && state.currentPlayer === 'F' && !selected && !state.foxChain && legalMoves.length > 0
        ? legalMoves[0].from
        : null;
    const activeFrom = state.foxChain || selected || autoFox;
    if (autoFox) selected = autoFox.slice();

    const movableSet = new Set(legalMoves.map((m) => posKey(m.from[0], m.from[1])));
    const targetSet = new Set(
      activeFrom
        ? legalMoves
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

    if (geeseLeftLabel) geeseLeftLabel.textContent = t(lang, 'geeseLeft');
    if (geeseLeftVal) geeseLeftVal.textContent = String(geese);
    if (foxMovesLabel) foxMovesLabel.textContent = t(lang, 'foxMoves');
    if (foxMovesVal) foxMovesVal.textContent = String(foxMobility);

    if (endTurnBtn) {
      endTurnBtn.hidden = !(interactive && state.foxChain);
      endTurnBtn.textContent = t(lang, 'endTurn');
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

    if (nodesEl) {
      boardWrapEl?.setAttribute('aria-label', t(lang, 'boardAria'));
      nodesEl.querySelectorAll('.fg-node').forEach((btn) => {
        const r = Number(btn.dataset.row);
        const c = Number(btn.dataset.col);
        const piece = state.board[r][c];
        const key = posKey(r, c);
        const isSel = Boolean(activeFrom && activeFrom[0] === r && activeFrom[1] === c);
        const isTarget = targetSet.has(key);
        const isSelectable = interactive && !state.foxChain && movableSet.has(key);

        btn.dataset.piece = piece || '';
        btn.dataset.target = isTarget ? 'true' : 'false';
        btn.classList.toggle('fg-node--selected', isSel);
        btn.classList.toggle('fg-node--target', isTarget);
        btn.classList.toggle('fg-node--selectable', isSelectable);
        btn.innerHTML = piece
          ? `<span class="fg-token fg-token--${piece}" aria-hidden="true">${piece === 'F' ? FOX_SVG : GOOSE_SVG}</span>`
          : '';

        const stateLabel = piece ? playerLabel(lang, piece) : t(lang, 'empty');
        btn.setAttribute('aria-label', t(lang, 'nodeAria', { r: r + 1, c: c + 1, state: stateLabel }));
      });
    }

    if (scoreGLabel) scoreGLabel.textContent = t(lang, 'scoreG');
    if (scoreFLabel) scoreFLabel.textContent = t(lang, 'scoreF');
    if (scoreDrawLabel) scoreDrawLabel.textContent = t(lang, 'scoreDraw');
    if (scoreGVal) scoreGVal.textContent = String(scores.G);
    if (scoreFVal) scoreFVal.textContent = String(scores.F);
    if (scoreDrawVal) scoreDrawVal.textContent = String(scores.draw);
  }

  buildBoard();

  modeSelectEl?.addEventListener('change', (e) => restartGame({ mode: e.target.value }));
  sideSelectEl?.addEventListener('change', (e) => restartGame({ humanSymbol: e.target.value }));
  difficultySelectEl?.addEventListener('change', (e) => restartGame({ difficulty: e.target.value }));
  restartBtn?.addEventListener('click', () => restartGame());
  resetScoreBtn?.addEventListener('click', () => {
    scores = { G: 0, F: 0, draw: 0 };
    persist();
    render();
  });

  endTurnBtn?.addEventListener('click', () => {
    if (state.foxChain && !aiPending && !isComputerTurn()) {
      executeAction({ type: 'end_turn' });
    }
  });

  window.addEventListener('pagehide', cancelPendingAi);

  initSiteShell({
    rootPrefix: '../../',
    isGamePage: true,
    onLanguageChange: () => render(),
  });

  scheduleAiIfNeeded();
}
