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
  createInitialState,
  applyMove,
  chooseAiMove,
} from './rules.js';

const GAME_ID = '012';
const STORAGE_KEY = gameStorageKey(GAME_ID);
const AI_DELAY_MS = 220;

const t = createTranslator(GAME_TRANSLATIONS);

function isValidPersisted(val) {
  return (
    val !== null &&
    typeof val === 'object' &&
    !Array.isArray(val) &&
    val.version === 1 &&
    VALID_SIZES.includes(val.size) &&
    VALID_MODES.includes(val.mode) &&
    VALID_DIFFICULTIES.includes(val.difficulty) &&
    val.scores &&
    typeof val.scores === 'object' &&
    Number.isInteger(val.scores.A) &&
    Number.isInteger(val.scores.B) &&
    Number.isInteger(val.scores.draw)
  );
}

function loadSavedData() {
  return storage.readJson(
    STORAGE_KEY,
    {
      version: 1,
      size: 4,
      mode: 'computer',
      difficulty: 'medium',
      scores: { A: 0, B: 0, draw: 0 },
    },
    isValidPersisted,
  );
}

export function initDotsAndBoxes() {
  const saved = loadSavedData();
  let scores = { ...saved.scores };
  let state = createInitialState({
    size: saved.size,
    mode: saved.mode,
    difficulty: saved.difficulty,
    humanSymbol: 'A',
  });

  let sessionToken = 0;
  let aiTimer = null;
  let aiPending = false;
  let seedStep = 1;
  let renderedSize = null;

  const titleEl = document.getElementById('game-title');
  const subtitleEl = document.getElementById('game-subtitle');
  const rulesSummaryEl = document.getElementById('rules-summary');
  const rulesBodyEl = document.getElementById('rules-body');
  const sizeLabelEl = document.getElementById('size-label');
  const sizeSelectEl = document.getElementById('size-select');
  const modeLabelEl = document.getElementById('mode-label');
  const modeSelectEl = document.getElementById('mode-select');
  const difficultyGroupEl = document.getElementById('difficulty-group');
  const difficultyLabelEl = document.getElementById('difficulty-label');
  const difficultySelectEl = document.getElementById('difficulty-select');
  const restartBtn = document.getElementById('restart-btn');
  const resetScoreBtn = document.getElementById('reset-score-btn');
  const statusEl = document.getElementById('game-status');
  const boxesAEl = document.getElementById('boxes-a');
  const boxesBEl = document.getElementById('boxes-b');
  const boardEl = document.getElementById('dab-board');
  const scoreALabel = document.getElementById('score-a-label');
  const scoreBLabel = document.getElementById('score-b-label');
  const scoreDrawLabel = document.getElementById('score-draw-label');
  const scoreAVal = document.getElementById('score-a-val');
  const scoreBVal = document.getElementById('score-b-val');
  const scoreDrawVal = document.getElementById('score-draw-val');

  function persist() {
    storage.writeJson(STORAGE_KEY, {
      version: 1,
      size: state.size,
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
    if (nextState.status === 'won' && (nextState.winner === 'A' || nextState.winner === 'B')) {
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
      const rng = createRng(`dab-${Date.now()}-${seedStep++}`);
      const aiMv = chooseAiMove(state, rng);
      if (!aiMv) {
        render();
        return;
      }
      const res = applyMove(state, aiMv.orientation, aiMv.row, aiMv.col);
      if (res.ok) {
        state = res.state;
        recordOutcomeIfTerminal(state);
      }
      render();
      // Chain AI extra turn cleanly if AI closed a box
      if (isComputerTurn()) {
        scheduleAiIfNeeded();
      }
    }, AI_DELAY_MS);
  }

  function handleEdgeClick(orientation, row, col) {
    if (aiPending || isComputerTurn() || state.status !== 'playing') return;
    const res = applyMove(state, orientation, row, col);
    if (!res.ok) return;
    state = res.state;
    recordOutcomeIfTerminal(state);
    render();
    scheduleAiIfNeeded();
  }

  function restartGame(overrides = {}) {
    cancelPendingAi();
    state = createInitialState({
      size: overrides.size ?? state.size,
      mode: overrides.mode ?? state.mode,
      difficulty: overrides.difficulty ?? state.difficulty,
      humanSymbol: 'A',
    });
    persist();
    render();
    scheduleAiIfNeeded();
  }

  function buildBoardForSize(size) {
    if (!boardEl) return;
    renderedSize = size;
    boardEl.innerHTML = '';

    const tracks = [];
    for (let i = 0; i < size; i += 1) {
      tracks.push('16px', '1fr');
    }
    tracks.push('16px');
    const template = tracks.join(' ');
    boardEl.style.gridTemplateColumns = template;
    boardEl.style.gridTemplateRows = template;

    const totalTracks = size * 2 + 1;
    for (let gr = 0; gr < totalTracks; gr += 1) {
      for (let gc = 0; gc < totalTracks; gc += 1) {
        const isRowEven = gr % 2 === 0;
        const isColEven = gc % 2 === 0;

        if (isRowEven && isColEven) {
          const dot = document.createElement('div');
          dot.className = 'dab-dot';
          dot.setAttribute('aria-hidden', 'true');
          boardEl.appendChild(dot);
        } else if (isRowEven && !isColEven) {
          const r = gr / 2;
          const c = (gc - 1) / 2;
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'dab-edge dab-edge--h';
          btn.dataset.edge = `h-${r}-${c}`;
          btn.innerHTML = '<span class="dab-edge__bar" aria-hidden="true"></span>';
          btn.addEventListener('click', () => handleEdgeClick('h', r, c));
          boardEl.appendChild(btn);
        } else if (!isRowEven && isColEven) {
          const r = (gr - 1) / 2;
          const c = gc / 2;
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'dab-edge dab-edge--v';
          btn.dataset.edge = `v-${r}-${c}`;
          btn.innerHTML = '<span class="dab-edge__bar" aria-hidden="true"></span>';
          btn.addEventListener('click', () => handleEdgeClick('v', r, c));
          boardEl.appendChild(btn);
        } else {
          const br = (gr - 1) / 2;
          const bc = (gc - 1) / 2;
          const box = document.createElement('div');
          box.className = 'dab-box';
          box.dataset.box = `${br}-${bc}`;
          boardEl.appendChild(box);
        }
      }
    }
  }

  function playerLabel(lang, symbol) {
    return symbol === 'A' ? t(lang, 'playerA') : t(lang, 'playerB');
  }

  function getStatusText(lang) {
    if (state.status === 'won') {
      const winnerName = playerLabel(lang, state.winner);
      if (state.mode === 'computer') {
        return state.winner === state.humanSymbol
          ? t(lang, 'winHuman', { a: state.boxScores.A, b: state.boxScores.B })
          : t(lang, 'winComputer', { a: state.boxScores.A, b: state.boxScores.B });
      }
      return t(lang, 'winPlayer', { player: winnerName, a: state.boxScores.A, b: state.boxScores.B });
    }
    if (state.status === 'draw') {
      return t(lang, 'drawResult', { a: state.boxScores.A, b: state.boxScores.B });
    }

    const curName = playerLabel(lang, state.currentPlayer);
    const extra =
      state.lastMove && state.lastMove.completed.length > 0 && state.lastMove.player === state.currentPlayer
        ? t(lang, 'extraTurnTag')
        : '';

    if (state.mode === 'computer') {
      return isComputerTurn()
        ? t(lang, 'turnComputer', { player: curName })
        : `${t(lang, 'turnHuman', { player: curName })}${extra}`;
    }
    return `${t(lang, 'turnPlayer', { player: curName })}${extra}`;
  }

  function render() {
    const { lang } = settingsStore.getState();

    if (renderedSize !== state.size) {
      buildBoardForSize(state.size);
    }

    document.title = `${t(lang, 'title')} — ${t(lang, 'siteName')}`;
    if (titleEl) titleEl.textContent = t(lang, 'title');
    if (subtitleEl) subtitleEl.textContent = t(lang, 'subtitle');
    if (rulesSummaryEl) rulesSummaryEl.textContent = t(lang, 'rulesHeading');
    if (rulesBodyEl) rulesBodyEl.textContent = t(lang, 'rulesBody');

    if (sizeLabelEl) sizeLabelEl.textContent = t(lang, 'sizeLabel');
    if (sizeSelectEl) {
      sizeSelectEl.innerHTML = VALID_SIZES.map(
        (n) => `<option value="${n}">${t(lang, 'sizeOption', { n })}</option>`,
      ).join('');
      sizeSelectEl.value = String(state.size);
    }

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

    if (boxesAEl) boxesAEl.textContent = `${t(lang, 'boxesA')}: ${state.boxScores.A}`;
    if (boxesBEl) boxesBEl.textContent = `${t(lang, 'boxesB')}: ${state.boxScores.B}`;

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

    if (boardEl) {
      boardEl.setAttribute('aria-label', t(lang, 'boardAria', { n: state.size }));
      const edgeBtns = boardEl.querySelectorAll('.dab-edge');
      edgeBtns.forEach((btn) => {
        const [ori, rStr, cStr] = btn.dataset.edge.split('-');
        const r = Number(rStr);
        const c = Number(cStr);
        const owner = ori === 'h' ? state.hEdges[r][c] : state.vEdges[r][c];
        const isLast = Boolean(
          state.lastMove &&
            state.lastMove.orientation === ori &&
            state.lastMove.row === r &&
            state.lastMove.col === c,
        );

        btn.classList.toggle('dab-edge--a', owner === 'A');
        btn.classList.toggle('dab-edge--b', owner === 'B');
        btn.classList.toggle('dab-edge--last', isLast);
        btn.dataset.owner = owner || '';
        btn.disabled = state.status !== 'playing' || owner !== null || aiPending;

        const base =
          ori === 'h'
            ? t(lang, 'edgeH', { row: r + 1, col: c + 1 })
            : t(lang, 'edgeV', { row: r + 1, col: c + 1 });
        const suffix = owner
          ? t(lang, 'edgeClaimed', { player: playerLabel(lang, owner) })
          : t(lang, 'edgeOpen');
        btn.setAttribute('aria-label', `${base}${suffix}`);
      });

      const boxEls = boardEl.querySelectorAll('.dab-box');
      boxEls.forEach((el) => {
        const [rStr, cStr] = el.dataset.box.split('-');
        const owner = state.boxes[Number(rStr)][Number(cStr)];
        el.classList.toggle('dab-box--a', owner === 'A');
        el.classList.toggle('dab-box--b', owner === 'B');
        el.dataset.owner = owner || '';
        el.textContent = owner || '';
      });
    }

    if (scoreALabel) scoreALabel.textContent = t(lang, 'scoreA');
    if (scoreBLabel) scoreBLabel.textContent = t(lang, 'scoreB');
    if (scoreDrawLabel) scoreDrawLabel.textContent = t(lang, 'scoreDraw');
    if (scoreAVal) scoreAVal.textContent = String(scores.A);
    if (scoreBVal) scoreBVal.textContent = String(scores.B);
    if (scoreDrawVal) scoreDrawVal.textContent = String(scores.draw);
  }

  sizeSelectEl?.addEventListener('change', (e) => {
    restartGame({ size: Number(e.target.value) });
  });
  modeSelectEl?.addEventListener('change', (e) => {
    restartGame({ mode: e.target.value });
  });
  difficultySelectEl?.addEventListener('change', (e) => {
    restartGame({ difficulty: e.target.value });
  });
  restartBtn?.addEventListener('click', () => restartGame());
  resetScoreBtn?.addEventListener('click', () => {
    scores = { A: 0, B: 0, draw: 0 };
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
