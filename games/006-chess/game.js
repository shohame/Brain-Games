import { initSiteShell } from '../../shared/js/shell.js';
import { settingsStore } from '../../shared/js/settings.js';
import { createTranslator } from '../../shared/js/i18n.js';
import { storage, gameStorageKey } from '../../shared/js/storage.js';
import { createRng } from '../../shared/js/rng.js';
import { GAME_TRANSLATIONS } from './i18n.js';
import {
  BOARD_SIZE,
  PROMOTION_TYPES,
  VALID_MODES,
  VALID_DIFFICULTIES,
  squareName,
  findKing,
  createInitialState,
  getLegalMoves,
  applyMove,
  chooseAiMove,
} from './rules.js';

const GAME_ID = '006';
const STORAGE_KEY = gameStorageKey(GAME_ID);
const AI_DELAY_MS = 220;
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
    Number.isInteger(val.scores.w) &&
    Number.isInteger(val.scores.b) &&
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
      scores: { w: 0, b: 0, draw: 0 },
    },
    isValidPersisted,
  );
}

function chessPieceSvg(piece) {
  const fill = piece.color === 'w' ? '#ffffff' : '#18181b';
  const stroke = piece.color === 'w' ? '#18181b' : '#f8fafc';
  const sw = '2.2';
  const shapes = {
    P: `<circle cx="24" cy="14" r="6" fill="${fill}" stroke="${stroke}" stroke-width="${sw}"/>
        <path d="M16 34 C17 24 20 21 24 21 C28 21 31 24 32 34 Z" fill="${fill}" stroke="${stroke}" stroke-width="${sw}"/>
        <rect x="12" y="34" width="24" height="5" rx="2" fill="${fill}" stroke="${stroke}" stroke-width="${sw}"/>`,
    R: `<path d="M12 10 H17 V15 H21 V10 H27 V15 H31 V10 H36 V19 L33 22 V33 H15 V22 L12 19 Z" fill="${fill}" stroke="${stroke}" stroke-width="${sw}" stroke-linejoin="round"/>
        <rect x="11" y="33" width="26" height="6" rx="2" fill="${fill}" stroke="${stroke}" stroke-width="${sw}"/>`,
    N: `<path d="M14 34 C14 25 18 20 19 15 L14 14 L18 9 C24 8 33 11 34 20 C34 26 30 28 33 34 Z" fill="${fill}" stroke="${stroke}" stroke-width="${sw}" stroke-linejoin="round"/>
        <circle cx="22" cy="15" r="1.6" fill="${stroke}"/>
        <rect x="11" y="34" width="26" height="5" rx="2" fill="${fill}" stroke="${stroke}" stroke-width="${sw}"/>`,
    B: `<circle cx="24" cy="9" r="3" fill="${fill}" stroke="${stroke}" stroke-width="${sw}"/>
        <path d="M16 34 C16 24 19 13 24 12 C29 13 32 24 32 34 Z" fill="${fill}" stroke="${stroke}" stroke-width="${sw}"/>
        <line x1="21" y1="21" x2="27" y2="21" stroke="${stroke}" stroke-width="2"/>
        <line x1="24" y1="18" x2="24" y2="24" stroke="${stroke}" stroke-width="2"/>
        <rect x="11" y="34" width="26" height="5" rx="2" fill="${fill}" stroke="${stroke}" stroke-width="${sw}"/>`,
    Q: `<path d="M10 14 L17 24 L24 11 L31 24 L38 14 L34 34 H14 Z" fill="${fill}" stroke="${stroke}" stroke-width="${sw}" stroke-linejoin="round"/>
        <circle cx="10" cy="12" r="2.2" fill="${fill}" stroke="${stroke}" stroke-width="1.6"/>
        <circle cx="24" cy="9" r="2.4" fill="${fill}" stroke="${stroke}" stroke-width="1.6"/>
        <circle cx="38" cy="12" r="2.2" fill="${fill}" stroke="${stroke}" stroke-width="1.6"/>
        <rect x="11" y="34" width="26" height="5" rx="2" fill="${fill}" stroke="${stroke}" stroke-width="${sw}"/>`,
    K: `<line x1="24" y1="6" x2="24" y2="15" stroke="${stroke}" stroke-width="2.6" stroke-linecap="round"/>
        <line x1="20" y1="10" x2="28" y2="10" stroke="${stroke}" stroke-width="2.6" stroke-linecap="round"/>
        <path d="M13 22 C13 15 21 14 24 18 C27 14 35 15 35 22 C35 27 32 31 32 34 H16 C16 31 13 27 13 22 Z" fill="${fill}" stroke="${stroke}" stroke-width="${sw}" stroke-linejoin="round"/>
        <rect x="11" y="34" width="26" height="5" rx="2" fill="${fill}" stroke="${stroke}" stroke-width="${sw}"/>`,
  };
  return `<svg class="chess-piece" viewBox="0 0 48 44" aria-hidden="true">${shapes[piece.type] || ''}</svg>`;
}

export function initChess() {
  const saved = loadSavedData();
  let scores = { ...saved.scores };
  let state = createInitialState({
    mode: saved.mode,
    difficulty: saved.difficulty,
    humanColor: 'w',
  });

  let selected = null; // [r, c] | null
  let pendingPromotion = null; // { from: [r,c], to: [r,c] } | null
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
  const boardEl = document.getElementById('chess-board');
  const promoPanelEl = document.getElementById('chess-promo-panel');
  const promoTitleEl = document.getElementById('chess-promo-title');
  const promoChoicesEl = document.getElementById('chess-promo-choices');
  const scoreWLabel = document.getElementById('score-w-label');
  const scoreBLabel = document.getElementById('score-b-label');
  const scoreDrawLabel = document.getElementById('score-draw-label');
  const scoreWVal = document.getElementById('score-w-val');
  const scoreBVal = document.getElementById('score-b-val');
  const scoreDrawVal = document.getElementById('score-draw-val');
  const movesTitleEl = document.getElementById('moves-title');
  const movesListEl = document.getElementById('moves-list');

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
      state.turn !== state.humanColor
    );
  }

  function recordOutcomeIfTerminal(nextState) {
    if (nextState.status === 'checkmate' && (nextState.winner === 'w' || nextState.winner === 'b')) {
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
    selected = null;
    pendingPromotion = null;
    const activeToken = sessionToken;
    render();
    aiTimer = setTimeout(() => {
      aiTimer = null;
      if (activeToken !== sessionToken) return;
      aiPending = false;
      const rng = createRng(`chess-${Date.now()}-${seedStep++}`);
      const aiMv = chooseAiMove(state, rng);
      if (!aiMv) {
        render();
        return;
      }
      const res = applyMove(state, aiMv.from, aiMv.to, aiMv.promotion);
      if (res.ok) {
        state = res.state;
        recordOutcomeIfTerminal(state);
      }
      render();
    }, AI_DELAY_MS);
  }

  function executeMove(from, to, promotion = null) {
    const res = applyMove(state, from, to, promotion);
    if (!res.ok) return;
    state = res.state;
    selected = null;
    pendingPromotion = null;
    recordOutcomeIfTerminal(state);
    render();
    scheduleAiIfNeeded();
  }

  function handleSquareClick(r, c) {
    if (aiPending || isComputerTurn() || state.status !== 'playing') return;
    if (pendingPromotion) return;

    const legal = getLegalMoves(state);

    if (selected) {
      const [sr, sc] = selected;
      const matching = legal.filter(
        (m) => m.from[0] === sr && m.from[1] === sc && m.to[0] === r && m.to[1] === c,
      );
      if (matching.length > 0) {
        if (matching[0].promotion !== null) {
          pendingPromotion = { from: [sr, sc], to: [r, c] };
          render();
          return;
        }
        executeMove([sr, sc], [r, c], null);
        return;
      }
    }

    const piece = state.board[r][c];
    if (piece && piece.color === state.turn) {
      if (selected && selected[0] === r && selected[1] === c) {
        selected = null;
      } else {
        selected = [r, c];
      }
      render();
    } else {
      selected = null;
      render();
    }
  }

  function restartGame(overrides = {}) {
    cancelPendingAi();
    state = createInitialState({
      mode: overrides.mode ?? state.mode,
      difficulty: overrides.difficulty ?? state.difficulty,
      humanColor: 'w',
    });
    selected = null;
    pendingPromotion = null;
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
        const isDark = (r + c) % 2 === 1;
        btn.className = `chess-sq ${isDark ? 'chess-sq--dark' : 'chess-sq--light'}`;
        btn.dataset.row = String(r);
        btn.dataset.col = String(c);
        btn.dataset.square = squareName(r, c);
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

  function colorLabel(lang, color) {
    return color === 'w' ? t(lang, 'colorW') : t(lang, 'colorB');
  }

  function getStatusText(lang) {
    if (state.status === 'checkmate') {
      const winnerName = colorLabel(lang, state.winner);
      if (state.mode === 'computer') {
        return state.winner === state.humanColor
          ? t(lang, 'checkmateHuman', { player: winnerName })
          : t(lang, 'checkmateComputer', { player: winnerName });
      }
      return t(lang, 'checkmatePlayer', { player: winnerName });
    }
    if (state.status === 'draw') {
      if (state.drawReason === 'stalemate') return t(lang, 'drawStalemate');
      if (state.drawReason === 'fifty_move') return t(lang, 'drawFifty');
      if (state.drawReason === 'repetition') return t(lang, 'drawRepetition');
      return t(lang, 'drawMaterial');
    }
    const curName = colorLabel(lang, state.turn);
    const checkSuffix = state.inCheck ? t(lang, 'inCheckTag') : '';
    if (state.mode === 'computer') {
      return isComputerTurn()
        ? t(lang, 'turnComputer', { player: curName })
        : `${t(lang, 'turnHuman', { player: curName })}${checkSuffix}`;
    }
    return `${t(lang, 'turnPlayer', { player: curName })}${checkSuffix}`;
  }

  function render() {
    const { lang } = settingsStore.getState();
    const legal = getLegalMoves(state);
    const checkedKing = state.inCheck ? findKing(state.board, state.turn) : null;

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

    if (statusEl) {
      statusEl.textContent = getStatusText(lang);
      statusEl.className = 'game-status';
      if (state.status === 'checkmate') {
        const lostToAi = state.mode === 'computer' && state.winner !== state.humanColor;
        statusEl.classList.add(lostToAi ? 'game-status--loss' : 'game-status--win');
      } else if (state.status === 'draw') {
        statusEl.classList.add('game-status--draw');
      }
      statusEl.dataset.gameStatus = state.status;
    }

    // Promotion panel
    if (promoPanelEl && promoTitleEl && promoChoicesEl) {
      promoPanelEl.hidden = !pendingPromotion;
      promoTitleEl.textContent = t(lang, 'promoteTitle');
      promoChoicesEl.innerHTML = '';
      if (pendingPromotion) {
        for (const type of PROMOTION_TYPES) {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'btn';
          btn.dataset.promote = type;
          btn.textContent = t(lang, `piece${type}`);
          btn.addEventListener('click', () => {
            executeMove(pendingPromotion.from, pendingPromotion.to, type);
          });
          promoChoicesEl.appendChild(btn);
        }
      }
    }

    const destMap = new Map();
    if (selected && !aiPending && !isComputerTurn()) {
      for (const mv of legal) {
        if (mv.from[0] === selected[0] && mv.from[1] === selected[1]) {
          destMap.set(`${mv.to[0]},${mv.to[1]}`, mv);
        }
      }
    }

    if (boardEl) {
      boardEl.setAttribute('aria-label', t(lang, 'boardAria'));
      const squares = boardEl.querySelectorAll('.chess-sq');
      squares.forEach((sq) => {
        const r = Number(sq.dataset.row);
        const c = Number(sq.dataset.col);
        const key = `${r},${c}`;
        const piece = state.board[r][c];
        const isSel = Boolean(selected && selected[0] === r && selected[1] === c);
        const destMv = destMap.get(key) || null;
        const isCheckSq = Boolean(checkedKing && checkedKing[0] === r && checkedKing[1] === c);
        const isLast = Boolean(
          state.lastMove &&
            ((state.lastMove.from[0] === r && state.lastMove.from[1] === c) ||
              (state.lastMove.to[0] === r && state.lastMove.to[1] === c)),
        );

        sq.classList.toggle('chess-sq--selected', isSel);
        sq.classList.toggle('chess-sq--dest', Boolean(destMv));
        sq.classList.toggle('chess-sq--capture', Boolean(destMv && destMv.captured));
        sq.classList.toggle('chess-sq--check', isCheckSq);
        sq.classList.toggle('chess-sq--last', isLast && !isSel && !isCheckSq);
        sq.dataset.piece = piece ? `${piece.color}${piece.type}` : '';
        sq.dataset.legalDest = destMv ? 'true' : 'false';

        let html = '';
        if (c === 0) html += `<span class="chess-coord chess-coord--rank" aria-hidden="true">${BOARD_SIZE - r}</span>`;
        if (r === BOARD_SIZE - 1) html += `<span class="chess-coord chess-coord--file" aria-hidden="true">${FILES[c]}</span>`;
        if (piece) html += chessPieceSvg(piece);
        sq.innerHTML = html;

        const coord = squareName(r, c);
        let aria = piece
          ? t(lang, 'squarePiece', {
              coord,
              color: colorLabel(lang, piece.color),
              piece: t(lang, `piece${piece.type}`),
            })
          : t(lang, 'squareEmpty', { coord });
        if (destMv) aria += t(lang, 'legalDest');
        sq.setAttribute('aria-label', aria);
      });
    }

    if (scoreWLabel) scoreWLabel.textContent = t(lang, 'scoreW');
    if (scoreBLabel) scoreBLabel.textContent = t(lang, 'scoreB');
    if (scoreDrawLabel) scoreDrawLabel.textContent = t(lang, 'scoreDraw');
    if (scoreWVal) scoreWVal.textContent = String(scores.w);
    if (scoreBVal) scoreBVal.textContent = String(scores.b);
    if (scoreDrawVal) scoreDrawVal.textContent = String(scores.draw);

    if (movesTitleEl) movesTitleEl.textContent = t(lang, 'movesHeading');
    if (movesListEl) {
      movesListEl.innerHTML = '';
      if (state.history.length === 0) {
        const li = document.createElement('li');
        li.textContent = t(lang, 'movesEmpty');
        movesListEl.appendChild(li);
      } else {
        for (let i = 0; i < state.history.length; i += 2) {
          const wMove = state.history[i]?.notation || '';
          const bMove = state.history[i + 1]?.notation || '';
          const li = document.createElement('li');
          li.textContent = bMove ? `${wMove}   ${bMove}` : wMove;
          movesListEl.appendChild(li);
        }
      }
    }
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
    scores = { w: 0, b: 0, draw: 0 };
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
