import { initSiteShell } from '../../shared/js/shell.js';
import { settingsStore } from '../../shared/js/settings.js';
import { createTranslator } from '../../shared/js/i18n.js';
import { storage, gameStorageKey } from '../../shared/js/storage.js';
import { createRng } from '../../shared/js/rng.js';
import { GAME_TRANSLATIONS } from './i18n.js';
import {
  VALID_MODES,
  VALID_DIFFICULTIES,
  createInitialState,
  getLegalPits,
  applyMove,
  chooseAiMove,
} from './rules.js';

const GAME_ID = '014';
const STORAGE_KEY = gameStorageKey(GAME_ID);
const AI_DELAY_MS = 260;

const NORTH_DISPLAY_ORDER = [11, 10, 9, 8, 7, 6];
const SOUTH_DISPLAY_ORDER = [0, 1, 2, 3, 4, 5];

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
    Number.isInteger(val.scores.S) &&
    Number.isInteger(val.scores.N) &&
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
      scores: { S: 0, N: 0, draw: 0 },
    },
    isValidPersisted,
  );
}

function seedDotsHtml(count) {
  const shown = Math.min(count, 10);
  let html = '';
  for (let i = 0; i < shown; i += 1) {
    html += '<span class="ow-seed-dot" aria-hidden="true"></span>';
  }
  return html;
}

export function initOware() {
  const saved = loadSavedData();
  let scores = { ...saved.scores };
  let state = createInitialState({
    mode: saved.mode,
    difficulty: saved.difficulty,
    humanSymbol: 'S',
  });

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
  const boardEl = document.getElementById('ow-board');
  const storeNLabel = document.getElementById('store-n-label');
  const storeNVal = document.getElementById('store-n-val');
  const storeSLabel = document.getElementById('store-s-label');
  const storeSVal = document.getElementById('store-s-val');
  const northRowEl = document.getElementById('ow-row-n');
  const southRowEl = document.getElementById('ow-row-s');
  const scoreSLabel = document.getElementById('score-s-label');
  const scoreNLabel = document.getElementById('score-n-label');
  const scoreDrawLabel = document.getElementById('score-draw-label');
  const scoreSVal = document.getElementById('score-s-val');
  const scoreNVal = document.getElementById('score-n-val');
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
    if (nextState.status === 'won' && (nextState.winner === 'S' || nextState.winner === 'N')) {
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
      const rng = createRng(`ow-${Date.now()}-${seedStep++}`);
      const aiPit = chooseAiMove(state, rng);
      if (aiPit === null) {
        render();
        return;
      }
      const res = applyMove(state, aiPit);
      if (res.ok) {
        state = res.state;
        recordOutcomeIfTerminal(state);
      }
      render();
    }, AI_DELAY_MS);
  }

  function handlePitClick(pit) {
    if (aiPending || isComputerTurn() || state.status !== 'playing') return;
    const res = applyMove(state, pit);
    if (!res.ok) return;
    state = res.state;
    recordOutcomeIfTerminal(state);
    render();
    scheduleAiIfNeeded();
  }

  function restartGame(overrides = {}) {
    cancelPendingAi();
    state = createInitialState({
      mode: overrides.mode ?? state.mode,
      difficulty: overrides.difficulty ?? state.difficulty,
      humanSymbol: 'S',
    });
    persist();
    render();
    scheduleAiIfNeeded();
  }

  function buildPits() {
    const createPitBtn = (pitIdx, displayNum) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'ow-pit';
      btn.dataset.pit = String(pitIdx);
      btn.dataset.displayNum = String(displayNum);
      btn.addEventListener('click', () => handlePitClick(pitIdx));
      return btn;
    };

    if (northRowEl) {
      northRowEl.innerHTML = '';
      NORTH_DISPLAY_ORDER.forEach((pitIdx, pos) => {
        northRowEl.appendChild(createPitBtn(pitIdx, 6 - pos));
      });
    }
    if (southRowEl) {
      southRowEl.innerHTML = '';
      SOUTH_DISPLAY_ORDER.forEach((pitIdx, pos) => {
        southRowEl.appendChild(createPitBtn(pitIdx, pos + 1));
      });
    }
  }

  function playerLabel(lang, symbol) {
    return symbol === 'S' ? t(lang, 'playerS') : t(lang, 'playerN');
  }

  function getStatusText(lang) {
    if (state.status === 'won') {
      const winnerName = playerLabel(lang, state.winner);
      if (state.mode === 'computer') {
        return state.winner === state.humanSymbol
          ? t(lang, 'winHuman', { s: state.stores.S, n: state.stores.N })
          : t(lang, 'winComputer', { s: state.stores.S, n: state.stores.N });
      }
      return t(lang, 'winPlayer', { player: winnerName, s: state.stores.S, n: state.stores.N });
    }
    if (state.status === 'draw') {
      return t(lang, 'drawResult', { s: state.stores.S, n: state.stores.N });
    }

    const curName = playerLabel(lang, state.currentPlayer);
    let note = '';
    if (state.lastMove?.captured > 0) {
      note = t(lang, 'capturedNote', { n: state.lastMove.captured });
    } else if (state.lastMove?.grandSlamForgiven) {
      note = t(lang, 'grandSlamNote');
    }

    if (state.mode === 'computer') {
      return isComputerTurn()
        ? `${t(lang, 'turnComputer', { player: curName })}${note}`
        : `${t(lang, 'turnHuman', { player: curName })}${note}`;
    }
    return `${t(lang, 'turnPlayer', { player: curName })}${note}`;
  }

  function render() {
    const { lang } = settingsStore.getState();
    const legalSet = new Set(!aiPending && !isComputerTurn() ? getLegalPits(state) : []);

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

    if (storeNLabel) storeNLabel.textContent = t(lang, 'storeN');
    if (storeNVal) storeNVal.textContent = String(state.stores.N);
    if (storeSLabel) storeSLabel.textContent = t(lang, 'storeS');
    if (storeSVal) storeSVal.textContent = String(state.stores.S);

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
      boardEl.setAttribute('aria-label', t(lang, 'boardAria'));
      const pitBtns = boardEl.querySelectorAll('.ow-pit');
      pitBtns.forEach((btn) => {
        const pit = Number(btn.dataset.pit);
        const count = state.pits[pit];
        const isLegal = legalSet.has(pit);
        const isLast = Boolean(state.lastMove && state.lastMove.pit === pit);
        const side = pit < 6 ? t(lang, 'playerS') : t(lang, 'playerN');
        const num = btn.dataset.displayNum;

        btn.classList.toggle('ow-pit--legal', isLegal);
        btn.classList.toggle('ow-pit--last', isLast);
        btn.dataset.seeds = String(count);
        btn.disabled = !isLegal;
        btn.innerHTML = `
          <span class="ow-pit__count">${count}</span>
          <span class="ow-pit__dots">${seedDotsHtml(count)}</span>
          <span class="ow-pit__idx" aria-hidden="true">${pit < 6 ? `S${num}` : `N${num}`}</span>
        `;
        btn.setAttribute('aria-label', t(lang, 'pitAria', { side, num, count }));
      });
    }

    if (scoreSLabel) scoreSLabel.textContent = t(lang, 'scoreS');
    if (scoreNLabel) scoreNLabel.textContent = t(lang, 'scoreN');
    if (scoreDrawLabel) scoreDrawLabel.textContent = t(lang, 'scoreDraw');
    if (scoreSVal) scoreSVal.textContent = String(scores.S);
    if (scoreNVal) scoreNVal.textContent = String(scores.N);
    if (scoreDrawVal) scoreDrawVal.textContent = String(scores.draw);
  }

  buildPits();

  modeSelectEl?.addEventListener('change', (e) => restartGame({ mode: e.target.value }));
  difficultySelectEl?.addEventListener('change', (e) => restartGame({ difficulty: e.target.value }));
  restartBtn?.addEventListener('click', () => restartGame());
  resetScoreBtn?.addEventListener('click', () => {
    scores = { S: 0, N: 0, draw: 0 };
    persist();
    render();
  });

  window.addEventListener('keydown', (e) => {
    if (e.target && ['INPUT', 'SELECT', 'TEXTAREA'].includes(e.target.tagName)) return;
    if (e.key >= '1' && e.key <= '6') {
      handlePitClick(Number(e.key) - 1);
    }
  });

  window.addEventListener('pagehide', cancelPendingAi);

  initSiteShell({
    rootPrefix: '../../',
    isGamePage: true,
    onLanguageChange: () => render(),
  });
}
