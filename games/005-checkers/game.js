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
  isDarkSquare,
  createInitialState,
  getPieceCounts,
  getLegalMoves,
  applyMove,
  chooseAiTurn,
} from './rules.js';

const GAME_ID = '005';
const STORAGE_KEY = gameStorageKey(GAME_ID);
const AI_STEP_DELAY_MS = 240;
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

function coordLabel(r, c) {
  return `${FILES[c]}${BOARD_SIZE - r}`;
}

function pieceSvg(piece) {
  if (piece.king) {
    return `<svg class="chk-piece__svg" viewBox="0 0 32 32" aria-hidden="true">
      <path d="M5 23 L7 10 L13 16 L16 8 L19 16 L25 10 L27 23 Z" fill="currentColor"/>
      <rect x="6" y="24" width="20" height="3" rx="1" fill="currentColor"/>
    </svg>`;
  }
  if (piece.player === 'B') {
    return `<svg class="chk-piece__svg" viewBox="0 0 32 32" aria-hidden="true">
      <circle cx="16" cy="16" r="6" fill="currentColor" opacity="0.85"/>
    </svg>`;
  }
  return `<svg class="chk-piece__svg" viewBox="0 0 32 32" aria-hidden="true">
    <circle cx="16" cy="16" r="8" fill="none" stroke="currentColor" stroke-width="3" opacity="0.8"/>
  </svg>`;
}

export function initCheckers() {
  const saved = loadSavedData();
  let scores = { ...saved.scores };
  let state = createInitialState({
    mode: saved.mode,
    difficulty: saved.difficulty,
    humanSymbol: 'B',
  });

  let selected = null; // [r, c] | null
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
  const piecesBEl = document.getElementById('pieces-b');
  const piecesWEl = document.getElementById('pieces-w');
  const boardEl = document.getElementById('chk-board');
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

  function runAiSteps(steps, stepIdx, activeToken) {
    if (activeToken !== sessionToken) return;
    if (stepIdx >= steps.length) {
      aiPending = false;
      render();
      return;
    }
    const step = steps[stepIdx];
    const res = applyMove(state, step.from, step.to);
    if (!res.ok) {
      aiPending = false;
      render();
      return;
    }
    state = res.state;
    recordOutcomeIfTerminal(state);
    render();
    if (stepIdx + 1 < steps.length && state.status === 'playing') {
      aiTimer = setTimeout(() => {
        aiTimer = null;
        runAiSteps(steps, stepIdx + 1, activeToken);
      }, AI_STEP_DELAY_MS);
    } else {
      aiPending = false;
      render();
    }
  }

  function scheduleAiIfNeeded() {
    if (!isComputerTurn()) return;
    aiPending = true;
    selected = null;
    const activeToken = sessionToken;
    render();
    aiTimer = setTimeout(() => {
      aiTimer = null;
      if (activeToken !== sessionToken) return;
      const rng = createRng(`chk-${Date.now()}-${seedStep++}`);
      const steps = chooseAiTurn(state, rng);
      if (!steps || steps.length === 0) {
        aiPending = false;
        render();
        return;
      }
      runAiSteps(steps, 0, activeToken);
    }, AI_STEP_DELAY_MS);
  }

  function handleSquareClick(r, c) {
    if (aiPending || isComputerTurn() || state.status !== 'playing') return;
    if (!isDarkSquare(r, c)) return;

    const legal = getLegalMoves(state);

    // If a square is already selected and clicked square is a legal destination, move!
    if (selected) {
      const [sr, sc] = selected;
      const canMove = legal.some(
        (m) => m.from[0] === sr && m.from[1] === sc && m.to[0] === r && m.to[1] === c,
      );
      if (canMove) {
        const res = applyMove(state, selected, [r, c]);
        if (res.ok) {
          state = res.state;
          selected = state.mustContinueFrom ? [...state.mustContinueFrom] : null;
          recordOutcomeIfTerminal(state);
          render();
          scheduleAiIfNeeded();
        }
        return;
      }
    }

    // Otherwise try selecting this square if it has a legal move
    const hasMovesFromHere = legal.some((m) => m.from[0] === r && m.from[1] === c);
    if (hasMovesFromHere) {
      if (selected && selected[0] === r && selected[1] === c && !state.mustContinueFrom) {
        selected = null;
      } else {
        selected = [r, c];
      }
      render();
    } else if (!state.mustContinueFrom) {
      selected = null;
      render();
    }
  }

  function restartGame(overrides = {}) {
    cancelPendingAi();
    state = createInitialState({
      mode: overrides.mode ?? state.mode,
      difficulty: overrides.difficulty ?? state.difficulty,
      humanSymbol: 'B',
    });
    selected = null;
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
        const dark = isDarkSquare(r, c);
        btn.className = `chk-sq ${dark ? 'chk-sq--dark' : 'chk-sq--light'}`;
        btn.dataset.row = String(r);
        btn.dataset.col = String(c);
        btn.addEventListener('click', () => handleSquareClick(r, c));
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

  function getStatusText(lang, legal) {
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
    const base =
      state.mode === 'computer'
        ? t(lang, 'turnHuman', { player: curName })
        : t(lang, 'turnPlayer', { player: curName });

    if (state.mustContinueFrom) {
      return `${base} — ${t(lang, 'mustContinueJump')}`;
    }
    if (legal.length > 0 && legal[0].captured) {
      return `${base} — ${t(lang, 'mustCapture')}`;
    }
    return base;
  }

  function render() {
    const { lang } = settingsStore.getState();
    const legal = getLegalMoves(state);
    const counts = getPieceCounts(state.board);

    if (state.mustContinueFrom && !isComputerTurn()) {
      selected = [...state.mustContinueFrom];
    }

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

    if (piecesBEl) piecesBEl.textContent = `${t(lang, 'piecesB')}: ${counts.B}`;
    if (piecesWEl) piecesWEl.textContent = `${t(lang, 'piecesW')}: ${counts.W}`;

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

    const mandatoryCapture = !aiPending && !isComputerTurn() && legal.length > 0 && legal[0].captured !== null;
    const captureSources = new Set(
      mandatoryCapture ? legal.map((m) => `${m.from[0]},${m.from[1]}`) : [],
    );
    const destSet = new Set(
      selected && !aiPending && !isComputerTurn()
        ? legal
            .filter((m) => m.from[0] === selected[0] && m.from[1] === selected[1])
            .map((m) => `${m.to[0]},${m.to[1]}`)
        : [],
    );

    if (boardEl) {
      boardEl.setAttribute('aria-label', t(lang, 'boardAria'));
      const squares = boardEl.querySelectorAll('.chk-sq');
      squares.forEach((sq) => {
        const r = Number(sq.dataset.row);
        const c = Number(sq.dataset.col);
        const key = `${r},${c}`;
        const piece = state.board[r][c];
        const isSel = Boolean(selected && selected[0] === r && selected[1] === c);
        const isDest = destSet.has(key);
        const isMust = captureSources.has(key);
        const isLast = Boolean(
          state.lastMove &&
            ((state.lastMove.from[0] === r && state.lastMove.from[1] === c) ||
              (state.lastMove.to[0] === r && state.lastMove.to[1] === c)),
        );

        sq.classList.toggle('chk-sq--selected', isSel);
        sq.classList.toggle('chk-sq--dest', isDest);
        sq.classList.toggle('chk-sq--must', isMust && !isSel);
        sq.classList.toggle('chk-sq--last', isLast);
        sq.dataset.piece = piece ? `${piece.player}${piece.king ? 'K' : ''}` : '';
        sq.dataset.legalDest = isDest ? 'true' : 'false';

        if (piece) {
          sq.innerHTML = `<span class="chk-piece chk-piece--${piece.player.toLowerCase()}">${pieceSvg(piece)}</span>`;
        } else {
          sq.innerHTML = '';
        }

        const coord = coordLabel(r, c);
        let aria = piece
          ? t(lang, 'squarePiece', {
              coord,
              player: playerLabel(lang, piece.player),
              kind: t(lang, piece.king ? 'kindKing' : 'kindMan'),
            })
          : t(lang, 'squareEmpty', { coord });
        if (isDest) aria += t(lang, 'legalDest');
        sq.setAttribute('aria-label', aria);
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
