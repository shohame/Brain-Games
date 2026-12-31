import { initSiteShell } from '../../shared/js/shell.js';
import { settingsStore } from '../../shared/js/settings.js';
import { createTranslator } from '../../shared/js/i18n.js';
import { storage, gameStorageKey } from '../../shared/js/storage.js';
import { GAME_TRANSLATIONS } from './i18n.js';
import {
  UNMARKED,
  RIVER,
  LAND,
  VALID_DIFFICULTIES,
  createInitialState,
  evaluateBoard,
  setCellMark,
  applyHint,
  undoMove,
  restartCurrentPuzzle,
} from './rules.js';

const GAME_ID = '028';
const STORAGE_KEY = gameStorageKey(GAME_ID);
const t = createTranslator(GAME_TRANSLATIONS);

function isValidPersisted(val) {
  return (
    val !== null &&
    typeof val === 'object' &&
    !Array.isArray(val) &&
    val.version === 1 &&
    VALID_DIFFICULTIES.includes(val.difficulty) &&
    val.solved &&
    typeof val.solved === 'object' &&
    Number.isInteger(val.solved.easy) &&
    Number.isInteger(val.solved.medium) &&
    Number.isInteger(val.solved.hard)
  );
}

function loadSavedData() {
  return storage.readJson(
    STORAGE_KEY,
    {
      version: 1,
      difficulty: 'easy',
      solved: { easy: 0, medium: 0, hard: 0 },
    },
    isValidPersisted,
  );
}

export function initNurikabe() {
  const saved = loadSavedData();
  let solvedStats = { ...saved.solved };
  let puzzleCounter = 1;
  let state = createInitialState({
    difficulty: saved.difficulty,
    seed: `nurikabe-${saved.difficulty}-${puzzleCounter}`,
  });
  let tool = 'river'; // 'river' | 'land'
  let focused = [0, 0];

  const titleEl = document.getElementById('game-title');
  const subtitleEl = document.getElementById('game-subtitle');
  const rulesSummaryEl = document.getElementById('rules-summary');
  const rulesBodyEl = document.getElementById('rules-body');
  const difficultyLabelEl = document.getElementById('difficulty-label');
  const difficultySelectEl = document.getElementById('difficulty-select');
  const newPuzzleBtn = document.getElementById('new-puzzle-btn');
  const restartBtn = document.getElementById('restart-btn');
  const toolRiverBtn = document.getElementById('tool-river-btn');
  const toolLandBtn = document.getElementById('tool-land-btn');
  const undoBtn = document.getElementById('undo-btn');
  const hintBtn = document.getElementById('hint-btn');
  const statusEl = document.getElementById('game-status');
  const ruleIslandsEl = document.getElementById('rule-islands');
  const rulePoolsEl = document.getElementById('rule-pools');
  const ruleRiverEl = document.getElementById('rule-river');
  const hintsLabelEl = document.getElementById('hints-label');
  const hintsValEl = document.getElementById('hints-val');
  const solvedLabelEl = document.getElementById('solved-label');
  const solvedValEl = document.getElementById('solved-val');
  const boardEl = document.getElementById('nk-board');

  function persist() {
    storage.writeJson(STORAGE_KEY, {
      version: 1,
      difficulty: state.difficulty,
      solved: solvedStats,
    });
  }

  function maybeRecordWin(prevStatus, nextState) {
    if (prevStatus !== 'won' && nextState.status === 'won') {
      solvedStats[nextState.difficulty] += 1;
      persist();
    }
  }

  function applyToggle(r, c, mode) {
    if (state.status !== 'playing' || state.clues[r][c] > 0) return;
    const prevStatus = state.status;
    const cur = state.marks[r][c];
    const targetMark =
      mode === 'river'
        ? cur === RIVER
          ? UNMARKED
          : RIVER
        : cur === LAND
          ? UNMARKED
          : LAND;
    const res = setCellMark(state, r, c, targetMark);
    if (res.ok) {
      state = res.state;
      focused = [r, c];
      maybeRecordWin(prevStatus, state);
      render();
    }
  }

  function buildBoard() {
    if (!boardEl) return;
    boardEl.style.gridTemplateColumns = `repeat(${state.size}, 1fr)`;
    boardEl.style.gridTemplateRows = `repeat(${state.size}, 1fr)`;
    boardEl.innerHTML = '';

    for (let r = 0; r < state.size; r += 1) {
      for (let c = 0; c < state.size; c += 1) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'nk-cell';
        btn.dataset.row = String(r);
        btn.dataset.col = String(c);
        if (state.clues[r][c] > 0) {
          btn.textContent = String(state.clues[r][c]);
          btn.classList.add('nk-cell--clue');
          btn.dataset.clue = String(state.clues[r][c]);
        } else {
          btn.dataset.clue = '0';
        }

        btn.addEventListener('click', () => applyToggle(r, c, tool));
        btn.addEventListener('contextmenu', (e) => {
          e.preventDefault();
          applyToggle(r, c, 'land');
        });
        btn.addEventListener('focus', () => {
          focused = [r, c];
        });
        btn.addEventListener('keydown', (e) => {
          const dirMap = {
            ArrowUp: [-1, 0],
            ArrowDown: [1, 0],
            ArrowLeft: [0, -1],
            ArrowRight: [0, 1],
          };
          const delta = dirMap[e.key];
          if (delta) {
            e.preventDefault();
            const nr = (r + delta[0] + state.size) % state.size;
            const nc = (c + delta[1] + state.size) % state.size;
            focused = [nr, nc];
            boardEl.querySelector(`.nk-cell[data-row="${nr}"][data-col="${nc}"]`)?.focus();
            return;
          }
          if (e.key === 'd' || e.key === 'D') {
            e.preventDefault();
            applyToggle(r, c, 'land');
          } else if (e.key === 'Backspace' || e.key === 'Delete') {
            e.preventDefault();
            const res = setCellMark(state, r, c, UNMARKED);
            if (res.ok) {
              state = res.state;
              render();
            }
          }
        });
        boardEl.appendChild(btn);
      }
    }
  }

  function startNewPuzzle(difficulty = state.difficulty) {
    puzzleCounter += 1;
    state = createInitialState({
      difficulty,
      seed: `nurikabe-${difficulty}-${Date.now()}-${puzzleCounter}`,
    });
    focused = [0, 0];
    persist();
    buildBoard();
    render();
  }

  function render() {
    const { lang } = settingsStore.getState();
    const check = evaluateBoard(state.clues, state.marks);
    const noPools = check.poolCells.size === 0;
    const allIslandsOk = check.satisfiedClues.size === check.totalClues && check.errorClues.size === 0;

    document.title = `${t(lang, 'title')} — ${t(lang, 'siteName')}`;
    if (titleEl) titleEl.textContent = t(lang, 'title');
    if (subtitleEl) subtitleEl.textContent = t(lang, 'subtitle');
    if (rulesSummaryEl) rulesSummaryEl.textContent = t(lang, 'rulesHeading');
    if (rulesBodyEl) rulesBodyEl.textContent = t(lang, 'rulesBody');

    if (difficultyLabelEl) difficultyLabelEl.textContent = t(lang, 'difficultyLabel');
    if (difficultySelectEl) {
      difficultySelectEl.innerHTML = VALID_DIFFICULTIES.map(
        (d) => `<option value="${d}">${t(lang, `diffLabels.${d}`)}</option>`,
      ).join('');
      difficultySelectEl.value = state.difficulty;
    }

    if (newPuzzleBtn) newPuzzleBtn.textContent = t(lang, 'newPuzzle');
    if (restartBtn) restartBtn.textContent = t(lang, 'restart');
    if (toolRiverBtn) {
      toolRiverBtn.textContent = t(lang, 'toolRiver');
      toolRiverBtn.classList.toggle('nk-btn--active', tool === 'river');
      toolRiverBtn.setAttribute('aria-pressed', tool === 'river' ? 'true' : 'false');
    }
    if (toolLandBtn) {
      toolLandBtn.textContent = t(lang, 'toolLand');
      toolLandBtn.classList.toggle('nk-btn--active', tool === 'land');
      toolLandBtn.setAttribute('aria-pressed', tool === 'land' ? 'true' : 'false');
    }
    if (undoBtn) {
      undoBtn.textContent = t(lang, 'undo');
      undoBtn.disabled = state.history.length === 0 || state.status === 'won';
    }
    if (hintBtn) {
      hintBtn.textContent = t(lang, 'hint');
      hintBtn.disabled = state.status === 'won';
    }

    if (ruleIslandsEl) {
      ruleIslandsEl.textContent = `${allIslandsOk ? '✓' : '•'} ${t(lang, 'islandsBadge', { sat: check.satisfiedClues.size, total: check.totalClues })}`;
      ruleIslandsEl.className = `nk-rule-badge ${allIslandsOk ? 'nk-rule-badge--ok' : check.errorClues.size > 0 ? 'nk-rule-badge--bad' : ''}`;
    }
    if (rulePoolsEl) {
      rulePoolsEl.textContent = `${noPools ? '✓' : '✗'} ${t(lang, 'ruleNoPools')}`;
      rulePoolsEl.className = `nk-rule-badge ${noPools ? 'nk-rule-badge--ok' : 'nk-rule-badge--bad'}`;
    }
    if (ruleRiverEl) {
      const riverBad = check.blackCount > 0 && !check.riverConnected;
      ruleRiverEl.textContent = `${check.riverConnected ? '✓' : '•'} ${t(lang, 'ruleRiverConn')}`;
      ruleRiverEl.className = `nk-rule-badge ${check.riverConnected ? 'nk-rule-badge--ok' : riverBad ? 'nk-rule-badge--bad' : ''}`;
    }

    if (hintsLabelEl) hintsLabelEl.textContent = t(lang, 'hintsLabel');
    if (hintsValEl) hintsValEl.textContent = String(state.hintsUsed);
    if (solvedLabelEl) {
      solvedLabelEl.textContent = t(lang, 'solvedLabel', {
        diff: t(lang, `difficulties.${state.difficulty}`),
      });
    }
    if (solvedValEl) solvedValEl.textContent = String(solvedStats[state.difficulty]);

    if (statusEl) {
      statusEl.className = 'game-status';
      if (state.status === 'won') {
        statusEl.textContent = t(lang, 'statusWon');
        statusEl.classList.add('game-status--win');
      } else if (!noPools || check.errorClues.size > 0) {
        statusEl.textContent = t(lang, 'statusError');
        statusEl.classList.add('game-status--loss');
      } else {
        statusEl.textContent = t(lang, 'statusPlaying');
      }
      statusEl.dataset.gameStatus = state.status;
    }

    if (boardEl) {
      boardEl.setAttribute('aria-label', t(lang, 'boardAria', { size: state.size }));
      boardEl.querySelectorAll('.nk-cell').forEach((btn) => {
        const r = Number(btn.dataset.row);
        const c = Number(btn.dataset.col);
        const clue = state.clues[r][c];
        const mark = state.marks[r][c];
        const key = `${r},${c}`;

        btn.dataset.mark = String(mark);
        btn.classList.toggle('nk-cell--river', mark === RIVER);
        btn.classList.toggle('nk-cell--land', clue === 0 && mark === LAND);
        btn.classList.toggle('nk-cell--pool', check.poolCells.has(key));
        btn.classList.toggle('nk-cell--clue-ok', clue > 0 && check.satisfiedClues.has(key));
        btn.classList.toggle('nk-cell--clue-err', clue > 0 && check.errorClues.has(key));

        const stateStr =
          clue > 0
            ? t(lang, 'clueState', { n: clue })
            : mark === RIVER
              ? t(lang, 'riverState')
              : mark === LAND
                ? t(lang, 'landState')
                : t(lang, 'unmarkedState');
        btn.setAttribute('aria-label', t(lang, 'cellAria', { r: r + 1, c: c + 1, state: stateStr }));
      });
    }
  }

  buildBoard();

  difficultySelectEl?.addEventListener('change', (e) => startNewPuzzle(e.target.value));
  newPuzzleBtn?.addEventListener('click', () => startNewPuzzle());
  restartBtn?.addEventListener('click', () => {
    state = restartCurrentPuzzle(state);
    render();
  });
  toolRiverBtn?.addEventListener('click', () => {
    tool = 'river';
    render();
  });
  toolLandBtn?.addEventListener('click', () => {
    tool = 'land';
    render();
  });
  undoBtn?.addEventListener('click', () => {
    const res = undoMove(state);
    if (res.ok) {
      state = res.state;
      render();
    }
  });
  hintBtn?.addEventListener('click', () => {
    const prevStatus = state.status;
    const res = applyHint(state, focused);
    if (res.ok) {
      state = res.state;
      focused = res.pos;
      maybeRecordWin(prevStatus, state);
      render();
    }
  });

  initSiteShell({
    rootPrefix: '../../',
    isGamePage: true,
    onLanguageChange: () => render(),
  });
}
