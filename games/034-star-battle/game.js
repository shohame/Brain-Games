import { initSiteShell } from '../../shared/js/shell.js';
import { settingsStore } from '../../shared/js/settings.js';
import { createTranslator } from '../../shared/js/i18n.js';
import { storage, gameStorageKey } from '../../shared/js/storage.js';
import { GAME_TRANSLATIONS } from './i18n.js';
import {
  EMPTY,
  STAR,
  CROSS,
  VALID_DIFFICULTIES,
  createInitialState,
  evaluateBoard,
  setCellMark,
  applyHint,
  undoMove,
  restartCurrentPuzzle,
} from './rules.js';

const GAME_ID = '034';
const STORAGE_KEY = gameStorageKey(GAME_ID);
const t = createTranslator(GAME_TRANSLATIONS);

const REGION_TINTS = [
  'rgba(59, 130, 246, 0.13)',
  'rgba(16, 185, 129, 0.13)',
  'rgba(245, 158, 11, 0.14)',
  'rgba(168, 85, 247, 0.13)',
  'rgba(244, 63, 94, 0.12)',
  'rgba(6, 182, 212, 0.13)',
  'rgba(132, 204, 22, 0.13)',
  'rgba(249, 115, 22, 0.13)',
];

const STAR_SVG = `<svg class="sb-star-svg" viewBox="0 0 32 32" aria-hidden="true">
  <polygon points="16,2.5 20.1,10.9 29.3,12.2 22.6,18.7 24.2,27.9 16,23.5 7.8,27.9 9.4,18.7 2.7,12.2 11.9,10.9"
    fill="#f59e0b" stroke="#92400e" stroke-width="1.8" stroke-linejoin="round" />
</svg>`;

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

export function initStarBattle() {
  const saved = loadSavedData();
  let solvedStats = { ...saved.solved };
  let puzzleCounter = 1;
  let state = createInitialState({
    difficulty: saved.difficulty,
    seed: `starbattle-${saved.difficulty}-${puzzleCounter}`,
  });
  let tool = 'star'; // 'star' | 'cross'

  const titleEl = document.getElementById('game-title');
  const subtitleEl = document.getElementById('game-subtitle');
  const rulesSummaryEl = document.getElementById('rules-summary');
  const rulesBodyEl = document.getElementById('rules-body');
  const difficultyLabelEl = document.getElementById('difficulty-label');
  const difficultySelectEl = document.getElementById('difficulty-select');
  const newPuzzleBtn = document.getElementById('new-puzzle-btn');
  const restartBtn = document.getElementById('restart-btn');
  const toolStarBtn = document.getElementById('tool-star-btn');
  const toolCrossBtn = document.getElementById('tool-cross-btn');
  const undoBtn = document.getElementById('undo-btn');
  const hintBtn = document.getElementById('hint-btn');
  const statusEl = document.getElementById('game-status');
  const rowsBadgeEl = document.getElementById('rows-badge');
  const colsBadgeEl = document.getElementById('cols-badge');
  const regionsBadgeEl = document.getElementById('regions-badge');
  const touchBadgeEl = document.getElementById('touch-badge');
  const hintsLabelEl = document.getElementById('hints-label');
  const hintsValEl = document.getElementById('hints-val');
  const solvedLabelEl = document.getElementById('solved-label');
  const solvedValEl = document.getElementById('solved-val');
  const boardEl = document.getElementById('sb-board');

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
    if (state.status !== 'playing') return;
    const prevStatus = state.status;
    const cur = state.marks[r][c];
    const target =
      mode === 'star'
        ? cur === STAR
          ? EMPTY
          : STAR
        : cur === CROSS
          ? EMPTY
          : CROSS;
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
      seed: `starbattle-${difficulty}-${Date.now()}-${puzzleCounter}`,
    });
    persist();
    render();
  }

  function focusCell(r, c) {
    const el = boardEl?.querySelector(`.sb-cell[data-row="${r}"][data-col="${c}"]`);
    if (el) el.focus({ preventScroll: true });
  }

  function renderBoard(lang, check) {
    if (!boardEl) return;
    const activeEl = document.activeElement;
    const focused =
      activeEl && activeEl.classList && activeEl.classList.contains('sb-cell')
        ? { r: Number(activeEl.dataset.row), c: Number(activeEl.dataset.col) }
        : null;

    boardEl.style.setProperty('--sb-size', String(state.size));
    boardEl.setAttribute(
      'aria-label',
      t(lang, 'boardAria', { size: state.size, stars: state.starsPerGroup }),
    );
    boardEl.innerHTML = '';

    for (let r = 0; r < state.size; r += 1) {
      for (let c = 0; c < state.size; c += 1) {
        const reg = state.regions[r][c];
        const mark = state.marks[r][c];
        const key = `${r},${c}`;
        const isErr =
          check.touchingStars.has(key) ||
          (mark === STAR &&
            (check.errorRows.has(r) || check.errorCols.has(c) || check.errorRegions.has(reg)));

        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'sb-cell';
        btn.dataset.row = String(r);
        btn.dataset.col = String(c);
        btn.dataset.region = String(reg);
        btn.dataset.mark = String(mark);
        btn.style.setProperty('--sb-tint', REGION_TINTS[reg % REGION_TINTS.length]);

        if (r > 0 && state.regions[r - 1][c] !== reg) btn.classList.add('sb-cell--bt');
        if (r < state.size - 1 && state.regions[r + 1][c] !== reg) btn.classList.add('sb-cell--bb');
        if (c > 0 && state.regions[r][c - 1] !== reg) btn.classList.add('sb-cell--bl');
        if (c < state.size - 1 && state.regions[r][c + 1] !== reg) btn.classList.add('sb-cell--br');
        if (isErr) btn.classList.add('sb-cell--err');

        if (mark === STAR) {
          btn.innerHTML = STAR_SVG;
        } else if (mark === CROSS) {
          btn.innerHTML = '<span class="sb-cross" aria-hidden="true">×</span>';
        }

        const st = mark === STAR ? t(lang, 'stateStar') : mark === CROSS ? t(lang, 'stateCross') : t(lang, 'stateEmpty');
        btn.setAttribute('aria-label', t(lang, 'cellAria', { r: r + 1, c: c + 1, reg: reg + 1, state: st }));

        btn.addEventListener('click', () => applyToggle(r, c, tool));
        btn.addEventListener('contextmenu', (e) => {
          e.preventDefault();
          applyToggle(r, c, 'cross');
        });
        btn.addEventListener('keydown', (e) => {
          if (e.key === 'x' || e.key === 'X') {
            e.preventDefault();
            applyToggle(r, c, 'cross');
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
    const check = evaluateBoard(state.regions, state.starsPerGroup, state.marks);
    const hasError =
      !check.noTouching ||
      check.errorRows.size > 0 ||
      check.errorCols.size > 0 ||
      check.errorRegions.size > 0;

    document.title = `${t(lang, 'title')} — ${t(lang, 'siteName')}`;
    if (titleEl) titleEl.textContent = t(lang, 'title');
    if (subtitleEl) subtitleEl.textContent = t(lang, 'subtitle');
    if (rulesSummaryEl) rulesSummaryEl.textContent = t(lang, 'rulesHeading');
    if (rulesBodyEl) rulesBodyEl.textContent = t(lang, 'rulesBody', { stars: state.starsPerGroup });

    if (difficultyLabelEl) difficultyLabelEl.textContent = t(lang, 'difficultyLabel');
    if (difficultySelectEl) {
      difficultySelectEl.innerHTML = VALID_DIFFICULTIES.map(
        (d) => `<option value="${d}">${t(lang, `diffLabels.${d}`)}</option>`,
      ).join('');
      difficultySelectEl.value = state.difficulty;
    }

    if (newPuzzleBtn) newPuzzleBtn.textContent = t(lang, 'newPuzzle');
    if (restartBtn) restartBtn.textContent = t(lang, 'restart');
    if (toolStarBtn) {
      toolStarBtn.textContent = t(lang, 'toolStar');
      toolStarBtn.classList.toggle('sb-btn--active', tool === 'star');
      toolStarBtn.setAttribute('aria-pressed', tool === 'star' ? 'true' : 'false');
    }
    if (toolCrossBtn) {
      toolCrossBtn.textContent = t(lang, 'toolCross');
      toolCrossBtn.classList.toggle('sb-btn--active', tool === 'cross');
      toolCrossBtn.setAttribute('aria-pressed', tool === 'cross' ? 'true' : 'false');
    }
    if (undoBtn) {
      undoBtn.textContent = t(lang, 'undo');
      undoBtn.disabled = state.history.length === 0 || state.status === 'won';
    }
    if (hintBtn) {
      hintBtn.textContent = t(lang, 'hint');
      hintBtn.disabled = state.status === 'won';
    }

    if (rowsBadgeEl) {
      rowsBadgeEl.textContent = `${check.allRowsOk ? '✓' : '•'} ${t(lang, 'rowsBadge', { ok: check.rowsMatched, total: state.size })}`;
      rowsBadgeEl.className = `sb-pill ${check.allRowsOk ? 'sb-pill--ok' : check.errorRows.size > 0 ? 'sb-pill--bad' : ''}`;
    }
    if (colsBadgeEl) {
      colsBadgeEl.textContent = `${check.allColsOk ? '✓' : '•'} ${t(lang, 'colsBadge', { ok: check.colsMatched, total: state.size })}`;
      colsBadgeEl.className = `sb-pill ${check.allColsOk ? 'sb-pill--ok' : check.errorCols.size > 0 ? 'sb-pill--bad' : ''}`;
    }
    if (regionsBadgeEl) {
      regionsBadgeEl.textContent = `${check.allRegionsOk ? '✓' : '•'} ${t(lang, 'regionsBadge', { ok: check.regionsMatched, total: state.size })}`;
      regionsBadgeEl.className = `sb-pill ${check.allRegionsOk ? 'sb-pill--ok' : check.errorRegions.size > 0 ? 'sb-pill--bad' : ''}`;
    }
    if (touchBadgeEl) {
      touchBadgeEl.textContent = `${check.noTouching ? '✓' : '✕'} ${check.noTouching ? t(lang, 'touchOk') : t(lang, 'touchBad')}`;
      touchBadgeEl.className = `sb-pill ${check.noTouching ? 'sb-pill--ok' : 'sb-pill--bad'}`;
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
        statusEl.textContent = t(lang, 'statusPlaying', { stars: state.starsPerGroup });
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
  toolStarBtn?.addEventListener('click', () => {
    tool = 'star';
    render();
  });
  toolCrossBtn?.addEventListener('click', () => {
    tool = 'cross';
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
