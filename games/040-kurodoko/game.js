import { initSiteShell } from '../../shared/js/shell.js';
import { settingsStore } from '../../shared/js/settings.js';
import { createTranslator } from '../../shared/js/i18n.js';
import { storage, gameStorageKey } from '../../shared/js/storage.js';
import { GAME_TRANSLATIONS } from './i18n.js';
import {
  EMPTY,
  BLACK,
  WHITE,
  VALID_DIFFICULTIES,
  createInitialState,
  evaluateBoard,
  setCellMark,
  applyHint,
  undoMove,
  restartCurrentPuzzle,
} from './rules.js';

const GAME_ID = '040';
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

export function initKurodoko() {
  const saved = loadSavedData();
  let solvedStats = { ...saved.solved };
  let puzzleCounter = 1;
  let state = createInitialState({
    difficulty: saved.difficulty,
    seed: `kurodoko-${saved.difficulty}-${puzzleCounter}`,
  });
  let tool = 'black'; // 'black' | 'white'

  const titleEl = document.getElementById('game-title');
  const subtitleEl = document.getElementById('game-subtitle');
  const rulesSummaryEl = document.getElementById('rules-summary');
  const rulesBodyEl = document.getElementById('rules-body');
  const difficultyLabelEl = document.getElementById('difficulty-label');
  const difficultySelectEl = document.getElementById('difficulty-select');
  const newPuzzleBtn = document.getElementById('new-puzzle-btn');
  const restartBtn = document.getElementById('restart-btn');
  const toolShadeBtn = document.getElementById('tool-shade-btn');
  const toolWhiteBtn = document.getElementById('tool-white-btn');
  const undoBtn = document.getElementById('undo-btn');
  const hintBtn = document.getElementById('hint-btn');
  const statusEl = document.getElementById('game-status');
  const cluesBadgeEl = document.getElementById('clues-badge');
  const adjBadgeEl = document.getElementById('adj-badge');
  const connBadgeEl = document.getElementById('conn-badge');
  const hintsLabelEl = document.getElementById('hints-label');
  const hintsValEl = document.getElementById('hints-val');
  const solvedLabelEl = document.getElementById('solved-label');
  const solvedValEl = document.getElementById('solved-val');
  const boardEl = document.getElementById('kd-board');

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
    const target =
      mode === 'black'
        ? cur === BLACK
          ? EMPTY
          : BLACK
        : cur === WHITE
          ? EMPTY
          : WHITE;
    const res = setCellMark(state, r, c, target);
    if (res.ok) {
      state = res.state;
      maybeRecordWin(prevStatus, state);
      render();
    }
  }

  function startNewPuzzle(difficulty = state.difficulty) {
    puzzleCounter += 1;
    state = createInitialState({
      difficulty,
      seed: `kurodoko-${difficulty}-${Date.now()}-${puzzleCounter}`,
    });
    persist();
    render();
  }

  function focusCell(r, c) {
    const el = boardEl?.querySelector(`.kd-cell[data-row="${r}"][data-col="${c}"]`);
    if (el) el.focus({ preventScroll: true });
  }

  function renderBoard(lang, check) {
    if (!boardEl) return;
    const activeEl = document.activeElement;
    const focused =
      activeEl && activeEl.classList && activeEl.classList.contains('kd-cell')
        ? { r: Number(activeEl.dataset.row), c: Number(activeEl.dataset.col) }
        : null;

    boardEl.style.setProperty('--kd-size', String(state.size));
    boardEl.setAttribute('aria-label', t(lang, 'boardAria', { size: state.size }));
    boardEl.innerHTML = '';

    for (let r = 0; r < state.size; r += 1) {
      for (let c = 0; c < state.size; c += 1) {
        const clue = state.clues[r][c];
        const key = `${r},${c}`;

        if (clue > 0) {
          const div = document.createElement('div');
          div.className = 'kd-cell kd-cell--clue';
          div.dataset.row = String(r);
          div.dataset.col = String(c);
          div.dataset.clue = String(clue);
          const ringCls = check.tooSmallClues.has(key)
            ? 'kd-clue-ring kd-clue-ring--err'
            : check.satisfiedClues.has(key)
              ? 'kd-clue-ring kd-clue-ring--ok'
              : 'kd-clue-ring';
          div.innerHTML = `<span class="${ringCls}">${clue}</span>`;
          div.setAttribute('aria-label', t(lang, 'clueAria', { r: r + 1, c: c + 1, clue }));
          boardEl.appendChild(div);
          continue;
        }

        const mark = state.marks[r][c];
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'kd-cell';
        btn.dataset.row = String(r);
        btn.dataset.col = String(c);
        btn.dataset.clue = '0';
        btn.dataset.mark = String(mark);

        if (mark === BLACK) btn.classList.add('kd-cell--black');
        else if (mark === WHITE) {
          btn.classList.add('kd-cell--white');
          btn.innerHTML = '<span class="kd-dot" aria-hidden="true"></span>';
        }
        if (check.adjacentBlacks.has(key)) btn.classList.add('kd-cell--err');

        const st =
          mark === BLACK ? t(lang, 'stateBlack') : mark === WHITE ? t(lang, 'stateWhite') : t(lang, 'stateEmpty');
        btn.setAttribute('aria-label', t(lang, 'cellAria', { r: r + 1, c: c + 1, state: st }));

        btn.addEventListener('click', () => applyToggle(r, c, tool));
        btn.addEventListener('contextmenu', (e) => {
          e.preventDefault();
          applyToggle(r, c, 'white');
        });
        btn.addEventListener('keydown', (e) => {
          if (e.key === 'd' || e.key === 'D') {
            e.preventDefault();
            applyToggle(r, c, 'white');
          } else if (e.key === 'ArrowRight') {
            e.preventDefault();
            focusCell(r, (c + 1) % state.size);
          } else if (e.key === 'ArrowLeft') {
            e.preventDefault();
            focusCell(r, (c - 1 + state.size) % state.size);
          } else if (e.key === 'ArrowDown') {
            e.preventDefault();
            focusCell((r + 1) % state.size, c);
          } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            focusCell((r - 1 + state.size) % state.size, c);
          }
        });

        boardEl.appendChild(btn);
      }
    }

    if (focused) focusCell(focused.r, focused.c);
  }

  function render() {
    const { lang } = settingsStore.getState();
    const check = evaluateBoard(state.clues, state.marks);
    const hasError = !check.noAdjacent || !check.whiteConnected || check.tooSmallClues.size > 0;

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
    if (toolShadeBtn) {
      toolShadeBtn.textContent = t(lang, 'toolShade');
      toolShadeBtn.classList.toggle('kd-btn--active', tool === 'black');
      toolShadeBtn.setAttribute('aria-pressed', tool === 'black' ? 'true' : 'false');
    }
    if (toolWhiteBtn) {
      toolWhiteBtn.textContent = t(lang, 'toolWhite');
      toolWhiteBtn.classList.toggle('kd-btn--active', tool === 'white');
      toolWhiteBtn.setAttribute('aria-pressed', tool === 'white' ? 'true' : 'false');
    }
    if (undoBtn) {
      undoBtn.textContent = t(lang, 'undo');
      undoBtn.disabled = state.history.length === 0 || state.status === 'won';
    }
    if (hintBtn) {
      hintBtn.textContent = t(lang, 'hint');
      hintBtn.disabled = state.status === 'won';
    }

    if (cluesBadgeEl) {
      cluesBadgeEl.textContent = `${check.allCluesOk ? '✓' : '•'} ${t(lang, 'cluesBadge', {
        ok: check.satisfiedClues.size,
        total: check.totalClues,
      })}`;
      cluesBadgeEl.className = `kd-pill ${check.allCluesOk ? 'kd-pill--ok' : check.tooSmallClues.size > 0 ? 'kd-pill--bad' : ''}`;
    }
    if (adjBadgeEl) {
      adjBadgeEl.textContent = `${check.noAdjacent ? '✓' : '✕'} ${check.noAdjacent ? t(lang, 'adjOk') : t(lang, 'adjBad')}`;
      adjBadgeEl.className = `kd-pill ${check.noAdjacent ? 'kd-pill--ok' : 'kd-pill--bad'}`;
    }
    if (connBadgeEl) {
      connBadgeEl.textContent = `${check.whiteConnected ? '✓' : '✕'} ${check.whiteConnected ? t(lang, 'connOk') : t(lang, 'connBad')}`;
      connBadgeEl.className = `kd-pill ${check.whiteConnected ? 'kd-pill--ok' : 'kd-pill--bad'}`;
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
      } else if (hasError) {
        statusEl.textContent = t(lang, 'statusError');
        statusEl.classList.add('game-status--loss');
      } else {
        statusEl.textContent = t(lang, 'statusPlaying');
      }
      statusEl.dataset.gameStatus = state.status;
    }

    renderBoard(lang, check);
  }

  difficultySelectEl?.addEventListener('change', (e) => startNewPuzzle(e.target.value));
  newPuzzleBtn?.addEventListener('click', () => startNewPuzzle());
  restartBtn?.addEventListener('click', () => {
    state = restartCurrentPuzzle(state);
    render();
  });
  toolShadeBtn?.addEventListener('click', () => {
    tool = 'black';
    render();
  });
  toolWhiteBtn?.addEventListener('click', () => {
    tool = 'white';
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
    const res = applyHint(state);
    if (res.ok) {
      state = res.state;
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
