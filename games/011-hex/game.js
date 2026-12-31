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

const GAME_ID = '011';
const STORAGE_KEY = gameStorageKey(GAME_ID);
const AI_DELAY_MS = 220;
const HEX_H_RATIO = 2 / Math.sqrt(3); // ~1.1547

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
    Number.isInteger(val.scores.R) &&
    Number.isInteger(val.scores.B)
  );
}

function loadSavedData() {
  return storage.readJson(
    STORAGE_KEY,
    {
      version: 1,
      size: 9,
      mode: 'computer',
      difficulty: 'medium',
      scores: { R: 0, B: 0 },
    },
    isValidPersisted,
  );
}

function motifSvg(player, isWin) {
  if (player === 'R') {
    return `<svg class="hex-motif" viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="12" r="${isWin ? 6.5 : 4.5}" fill="currentColor" opacity="0.92"/>
    </svg>`;
  }
  return `<svg class="hex-motif" viewBox="0 0 24 24" aria-hidden="true">
    <circle cx="12" cy="12" r="6.5" fill="none" stroke="currentColor" stroke-width="${isWin ? 3.5 : 2.6}" opacity="0.92"/>
  </svg>`;
}

export function initHex() {
  const saved = loadSavedData();
  let scores = { ...saved.scores };
  let state = createInitialState({
    size: saved.size,
    mode: saved.mode,
    difficulty: saved.difficulty,
    humanSymbol: 'R',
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
  const legendREl = document.getElementById('legend-r');
  const legendBEl = document.getElementById('legend-b');
  const boardEl = document.getElementById('hex-board');
  const scoreRLabel = document.getElementById('score-r-label');
  const scoreBLabel = document.getElementById('score-b-label');
  const scoreRVal = document.getElementById('score-r-val');
  const scoreBVal = document.getElementById('score-b-val');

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
    if (nextState.status === 'won' && (nextState.winner === 'R' || nextState.winner === 'B')) {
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
      const rng = createRng(`hex-${Date.now()}-${seedStep++}`);
      const aiMv = chooseAiMove(state, rng);
      if (!aiMv) {
        render();
        return;
      }
      const res = applyMove(state, aiMv.row, aiMv.col);
      if (res.ok) {
        state = res.state;
        recordOutcomeIfTerminal(state);
      }
      render();
    }, AI_DELAY_MS);
  }

  function handleCellClick(r, c) {
    if (aiPending || isComputerTurn() || state.status !== 'playing') return;
    const res = applyMove(state, r, c);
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
      humanSymbol: 'R',
    });
    persist();
    render();
    scheduleAiIfNeeded();
  }

  function buildBoardForSize(size) {
    if (!boardEl) return;
    renderedSize = size;

    // Geometry in hex-width units with 0.55 margin on all sides for colored edge bars
    const padX = 0.65;
    const padY = 0.65;
    const gridW = size + (size - 1) * 0.5;
    const gridH = HEX_H_RATIO * (1 + (size - 1) * 0.75);
    const totalW = gridW + padX * 2;
    const totalH = gridH + padY * 2;

    boardEl.style.aspectRatio = `${totalW.toFixed(3)} / ${totalH.toFixed(3)}`;

    const centerX = (r, c) => padX + 0.5 + c + r * 0.5;
    const centerY = (r) => padY + HEX_H_RATIO * (0.5 + r * 0.75);

    // Corner coordinates of parallelogram border lines
    const tlX = centerX(0, 0) - 0.55;
    const tlY = centerY(0) - HEX_H_RATIO * 0.52;
    const trX = centerX(0, size - 1) + 0.55;
    const trY = tlY;
    const blX = centerX(size - 1, 0) - 0.55;
    const blY = centerY(size - 1) + HEX_H_RATIO * 0.52;
    const brX = centerX(size - 1, size - 1) + 0.55;
    const brY = blY;

    boardEl.innerHTML = `
      <svg class="hex-borders" viewBox="0 0 ${totalW.toFixed(2)} ${totalH.toFixed(2)}" aria-hidden="true">
        <line x1="${tlX.toFixed(2)}" y1="${tlY.toFixed(2)}" x2="${trX.toFixed(2)}" y2="${trY.toFixed(2)}" stroke="#c81e3a" stroke-width="0.34" stroke-linecap="round"></line>
        <line x1="${blX.toFixed(2)}" y1="${blY.toFixed(2)}" x2="${brX.toFixed(2)}" y2="${brY.toFixed(2)}" stroke="#c81e3a" stroke-width="0.34" stroke-linecap="round"></line>
        <line x1="${tlX.toFixed(2)}" y1="${tlY.toFixed(2)}" x2="${blX.toFixed(2)}" y2="${blY.toFixed(2)}" stroke="#1d4ed8" stroke-width="0.34" stroke-linecap="round"></line>
        <line x1="${trX.toFixed(2)}" y1="${trY.toFixed(2)}" x2="${brX.toFixed(2)}" y2="${brY.toFixed(2)}" stroke="#1d4ed8" stroke-width="0.34" stroke-linecap="round"></line>
      </svg>
    `;

    const cellWidthPct = (0.94 / totalW) * 100;
    const cellHeightPct = ((0.94 * HEX_H_RATIO) / totalH) * 100;

    for (let r = 0; r < size; r += 1) {
      for (let c = 0; c < size; c += 1) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'hex-cell';
        btn.dataset.row = String(r);
        btn.dataset.col = String(c);
        btn.style.left = `${(centerX(r, c) / totalW) * 100}%`;
        btn.style.top = `${(centerY(r) / totalH) * 100}%`;
        btn.style.width = `${cellWidthPct}%`;
        btn.style.height = `${cellHeightPct}%`;
        btn.addEventListener('click', () => handleCellClick(r, c));
        btn.addEventListener('keydown', (e) => {
          let nr = r;
          let nc = c;
          if (e.key === 'ArrowRight') nc = (c + 1) % size;
          else if (e.key === 'ArrowLeft') nc = (c + size - 1) % size;
          else if (e.key === 'ArrowDown') nr = (r + 1) % size;
          else if (e.key === 'ArrowUp') nr = (r + size - 1) % size;
          else return;
          e.preventDefault();
          boardEl.querySelector(`[data-row="${nr}"][data-col="${nc}"]`)?.focus();
        });
        boardEl.appendChild(btn);
      }
    }
  }

  function playerLabel(lang, symbol) {
    return symbol === 'R' ? t(lang, 'playerR') : t(lang, 'playerB');
  }

  function shortLabel(lang, symbol) {
    return symbol === 'R' ? t(lang, 'shortR') : t(lang, 'shortB');
  }

  function getStatusText(lang) {
    if (state.status === 'won') {
      const winnerName = shortLabel(lang, state.winner);
      if (state.mode === 'computer') {
        return state.winner === state.humanSymbol
          ? t(lang, 'winHuman', { player: winnerName })
          : t(lang, 'winComputer', { player: winnerName });
      }
      return t(lang, 'winPlayer', { player: winnerName });
    }
    const curName = playerLabel(lang, state.currentPlayer);
    if (state.mode === 'computer') {
      return isComputerTurn()
        ? t(lang, 'turnComputer', { player: shortLabel(lang, state.currentPlayer) })
        : t(lang, 'turnHuman', { player: curName });
    }
    return t(lang, 'turnPlayer', { player: curName });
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
    if (legendREl) legendREl.textContent = t(lang, 'legendR');
    if (legendBEl) legendBEl.textContent = t(lang, 'legendB');

    if (statusEl) {
      statusEl.textContent = getStatusText(lang);
      statusEl.className = 'game-status';
      if (state.status === 'won') {
        const lostToAi = state.mode === 'computer' && state.winner !== state.humanSymbol;
        statusEl.classList.add(lostToAi ? 'game-status--loss' : 'game-status--win');
      }
      statusEl.dataset.gameStatus = state.status;
    }

    const winSet = new Set((state.winningPath || []).map(([r, c]) => `${r},${c}`));
    if (boardEl) {
      boardEl.setAttribute('aria-label', t(lang, 'boardAria', { n: state.size }));
      const cells = boardEl.querySelectorAll('.hex-cell');
      cells.forEach((cell) => {
        const r = Number(cell.dataset.row);
        const c = Number(cell.dataset.col);
        const stone = state.board[r][c];
        const isWin = winSet.has(`${r},${c}`);
        const isLast = Boolean(state.lastMove && state.lastMove.row === r && state.lastMove.col === c);

        cell.classList.toggle('hex-cell--r', stone === 'R');
        cell.classList.toggle('hex-cell--b', stone === 'B');
        cell.classList.toggle('hex-cell--win', isWin);
        cell.classList.toggle('hex-cell--last', isLast);
        cell.dataset.stone = stone || '';
        cell.disabled = state.status !== 'playing' || stone !== null || aiPending;
        cell.innerHTML = stone ? motifSvg(stone, isWin) : '';
        cell.setAttribute(
          'aria-label',
          stone
            ? t(lang, 'cellStone', { row: r + 1, col: c + 1, player: shortLabel(lang, stone) })
            : t(lang, 'cellEmpty', { row: r + 1, col: c + 1 }),
        );
      });
    }

    if (scoreRLabel) scoreRLabel.textContent = t(lang, 'scoreR');
    if (scoreBLabel) scoreBLabel.textContent = t(lang, 'scoreB');
    if (scoreRVal) scoreRVal.textContent = String(scores.R);
    if (scoreBVal) scoreBVal.textContent = String(scores.B);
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
    scores = { R: 0, B: 0 };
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
