import { initSiteShell } from '../../shared/js/shell.js';
import { settingsStore } from '../../shared/js/settings.js';
import { createTranslator } from '../../shared/js/i18n.js';
import { storage, gameStorageKey } from '../../shared/js/storage.js';
import { GAME_TRANSLATIONS } from './i18n.js';
import {
  VALID_DIFFICULTIES,
  normalizeRect,
  rectContainsCell,
  createInitialState,
  evaluateBoard,
  addRectangle,
  removeRectangleAt,
  applyHint,
  undoMove,
  restartCurrentPuzzle,
} from './rules.js';

const GAME_ID = '036';
const STORAGE_KEY = gameStorageKey(GAME_ID);
const t = createTranslator(GAME_TRANSLATIONS);

const RECT_PALETTE = [
  'rgba(59, 130, 246, 0.18)',
  'rgba(16, 185, 129, 0.18)',
  'rgba(245, 158, 11, 0.20)',
  'rgba(168, 85, 247, 0.18)',
  'rgba(6, 182, 212, 0.18)',
  'rgba(132, 204, 22, 0.18)',
  'rgba(249, 115, 22, 0.18)',
  'rgba(236, 72, 153, 0.16)',
];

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

export function initShikaku() {
  const saved = loadSavedData();
  let solvedStats = { ...saved.solved };
  let puzzleCounter = 1;
  let state = createInitialState({
    difficulty: saved.difficulty,
    seed: `shikaku-${saved.difficulty}-${puzzleCounter}`,
  });
  let tool = 'draw'; // 'draw' | 'erase'
  let anchor = null; // [r, c] for two-corner click / keyboard drawing
  let dragStart = null; // [r, c] during pointer drag
  let dragEnd = null; // [r, c] during pointer drag

  const titleEl = document.getElementById('game-title');
  const subtitleEl = document.getElementById('game-subtitle');
  const rulesSummaryEl = document.getElementById('rules-summary');
  const rulesBodyEl = document.getElementById('rules-body');
  const difficultyLabelEl = document.getElementById('difficulty-label');
  const difficultySelectEl = document.getElementById('difficulty-select');
  const newPuzzleBtn = document.getElementById('new-puzzle-btn');
  const restartBtn = document.getElementById('restart-btn');
  const toolDrawBtn = document.getElementById('tool-draw-btn');
  const toolEraseBtn = document.getElementById('tool-erase-btn');
  const undoBtn = document.getElementById('undo-btn');
  const hintBtn = document.getElementById('hint-btn');
  const statusEl = document.getElementById('game-status');
  const coveredBadgeEl = document.getElementById('covered-badge');
  const rectsBadgeEl = document.getElementById('rects-badge');
  const previewBadgeEl = document.getElementById('preview-badge');
  const hintsLabelEl = document.getElementById('hints-label');
  const hintsValEl = document.getElementById('hints-val');
  const solvedLabelEl = document.getElementById('solved-label');
  const solvedValEl = document.getElementById('solved-val');
  const boardEl = document.getElementById('sh-board');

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

  function commitRect(r1, c1, r2, c2) {
    if (state.status !== 'playing') return;
    const prevStatus = state.status;
    const res = addRectangle(state, r1, c1, r2, c2);
    if (res.ok) {
      state = res.state;
      maybeRecordWin(prevStatus, state);
    }
    anchor = null;
    dragStart = null;
    dragEnd = null;
    render();
  }

  function eraseAt(r, c) {
    if (state.status !== 'playing') return;
    const res = removeRectangleAt(state, r, c);
    if (res.ok) {
      state = res.state;
      anchor = null;
      render();
    }
  }

  function handleCellActivate(r, c) {
    if (state.status !== 'playing') return;
    if (tool === 'erase') {
      eraseAt(r, c);
      return;
    }
    if (!anchor) {
      anchor = [r, c];
      render();
    } else {
      commitRect(anchor[0], anchor[1], r, c);
    }
  }

  function startNewPuzzle(difficulty = state.difficulty) {
    puzzleCounter += 1;
    state = createInitialState({
      difficulty,
      seed: `shikaku-${difficulty}-${Date.now()}-${puzzleCounter}`,
    });
    anchor = null;
    dragStart = null;
    dragEnd = null;
    persist();
    render();
  }

  function focusCell(r, c) {
    const el = boardEl?.querySelector(`.sh-cell[data-row="${r}"][data-col="${c}"]`);
    if (el) el.focus({ preventScroll: true });
  }

  function renderBoard(lang, check) {
    if (!boardEl) return;
    const activeEl = document.activeElement;
    const focused =
      activeEl && activeEl.classList && activeEl.classList.contains('sh-cell')
        ? { r: Number(activeEl.dataset.row), c: Number(activeEl.dataset.col) }
        : null;

    const rectById = new Map();
    state.rects.forEach((rc) => rectById.set(rc.id, rc));

    const previewRect =
      dragStart && dragEnd ? normalizeRect(dragStart[0], dragStart[1], dragEnd[0], dragEnd[1]) : null;

    boardEl.style.setProperty('--sh-size', String(state.size));
    boardEl.setAttribute('aria-label', t(lang, 'boardAria', { size: state.size }));
    boardEl.innerHTML = '';

    for (let r = 0; r < state.size; r += 1) {
      for (let c = 0; c < state.size; c += 1) {
        const clue = state.clues[r][c];
        const ownerId = check.owner[r][c];
        const rect = ownerId !== -1 ? rectById.get(ownerId) : null;
        const isErr = rect && check.errorRectIds.has(rect.id);
        const isPreview = previewRect && rectContainsCell(previewRect, r, c);
        const isAnchor = anchor && anchor[0] === r && anchor[1] === c;

        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'sh-cell';
        btn.dataset.row = String(r);
        btn.dataset.col = String(c);
        btn.dataset.clue = String(clue);
        btn.dataset.rect = String(ownerId);

        if (rect) {
          btn.style.setProperty('--sh-bg', RECT_PALETTE[(rect.id - 1) % RECT_PALETTE.length]);
          if (r === rect.r1) btn.classList.add('sh-cell--bt');
          if (r === rect.r2) btn.classList.add('sh-cell--bb');
          if (c === rect.c1) btn.classList.add('sh-cell--bl');
          if (c === rect.c2) btn.classList.add('sh-cell--br');
          if (isErr) btn.classList.add('sh-cell--err');
        }
        if (isPreview) btn.classList.add('sh-cell--preview');
        if (isAnchor) btn.classList.add('sh-cell--anchor');

        if (clue > 0) btn.textContent = String(clue);

        btn.setAttribute(
          'aria-label',
          t(lang, 'cellAria', {
            r: r + 1,
            c: c + 1,
            clue: clue > 0 ? t(lang, 'cluePart', { clue }) : t(lang, 'noCluePart'),
            state: rect ? t(lang, 'coveredPart') : t(lang, 'openPart'),
          }),
        );

        btn.addEventListener('pointerdown', (e) => {
          if (e.button !== 0 || state.status !== 'playing' || tool !== 'draw') return;
          // Release implicit touch capture so pointerenter fires on neighbouring cells while dragging
          if (btn.hasPointerCapture?.(e.pointerId)) btn.releasePointerCapture(e.pointerId);
          dragStart = [r, c];
          dragEnd = [r, c];
        });
        btn.addEventListener('pointerenter', () => {
          if (dragStart) {
            dragEnd = [r, c];
            render();
          }
        });
        btn.addEventListener('pointerup', (e) => {
          if (e.button !== 0) return;
          if (dragStart) {
            const [sr, sc] = dragStart;
            dragStart = null;
            dragEnd = null;
            if (sr !== r || sc !== c) {
              // Real drag across multiple cells -> commit immediately
              commitRect(sr, sc, r, c);
              return;
            }
          }
          handleCellActivate(r, c);
        });
        btn.addEventListener('contextmenu', (e) => {
          e.preventDefault();
          eraseAt(r, c);
        });
        btn.addEventListener('keydown', (e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            handleCellActivate(r, c);
          } else if (e.key === 'Escape') {
            e.preventDefault();
            anchor = null;
            dragStart = null;
            dragEnd = null;
            render();
          } else if (e.key === 'Backspace' || e.key === 'Delete') {
            e.preventDefault();
            eraseAt(r, c);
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
    const check = evaluateBoard(state.size, state.clues, state.rects);
    const hasError = check.errorRectIds.size > 0;
    const allCovered = check.coveredCells === check.totalCells;
    const allValid = check.validRectIds.size === check.totalClues && !hasError;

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
    if (toolDrawBtn) {
      toolDrawBtn.textContent = t(lang, 'toolDraw');
      toolDrawBtn.classList.toggle('sh-btn--active', tool === 'draw');
      toolDrawBtn.setAttribute('aria-pressed', tool === 'draw' ? 'true' : 'false');
    }
    if (toolEraseBtn) {
      toolEraseBtn.textContent = t(lang, 'toolErase');
      toolEraseBtn.classList.toggle('sh-btn--active', tool === 'erase');
      toolEraseBtn.setAttribute('aria-pressed', tool === 'erase' ? 'true' : 'false');
    }
    if (undoBtn) {
      undoBtn.textContent = t(lang, 'undo');
      undoBtn.disabled = state.history.length === 0 || state.status === 'won';
    }
    if (hintBtn) {
      hintBtn.textContent = t(lang, 'hint');
      hintBtn.disabled = state.status === 'won';
    }

    if (coveredBadgeEl) {
      coveredBadgeEl.textContent = `${allCovered ? '✓' : '•'} ${t(lang, 'coveredBadge', {
        cov: check.coveredCells,
        total: check.totalCells,
      })}`;
      coveredBadgeEl.className = `sh-pill ${allCovered ? 'sh-pill--ok' : ''}`;
    }
    if (rectsBadgeEl) {
      rectsBadgeEl.textContent = `${allValid ? '✓' : hasError ? '✕' : '•'} ${t(lang, 'rectsBadge', {
        ok: check.validRectIds.size,
        total: check.totalClues,
      })}`;
      rectsBadgeEl.className = `sh-pill ${allValid ? 'sh-pill--ok' : hasError ? 'sh-pill--bad' : ''}`;
    }
    if (previewBadgeEl) {
      if (dragStart && dragEnd) {
        const p = normalizeRect(dragStart[0], dragStart[1], dragEnd[0], dragEnd[1]);
        const w = p.c2 - p.c1 + 1;
        const h = p.r2 - p.r1 + 1;
        previewBadgeEl.hidden = false;
        previewBadgeEl.textContent = t(lang, 'previewBadge', { w, h, area: w * h });
      } else {
        previewBadgeEl.hidden = true;
      }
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

  window.addEventListener('pointerup', () => {
    if (dragStart) {
      dragStart = null;
      dragEnd = null;
      render();
    }
  });

  difficultySelectEl?.addEventListener('change', (e) => startNewPuzzle(e.target.value));
  newPuzzleBtn?.addEventListener('click', () => startNewPuzzle());
  restartBtn?.addEventListener('click', () => {
    state = restartCurrentPuzzle(state);
    anchor = null;
    dragStart = null;
    dragEnd = null;
    render();
  });
  toolDrawBtn?.addEventListener('click', () => {
    tool = 'draw';
    render();
  });
  toolEraseBtn?.addEventListener('click', () => {
    tool = 'erase';
    anchor = null;
    render();
  });
  undoBtn?.addEventListener('click', () => {
    const res = undoMove(state);
    if (res.ok) {
      state = res.state;
      anchor = null;
      render();
    }
  });
  hintBtn?.addEventListener('click', () => {
    const prevStatus = state.status;
    const res = applyHint(state);
    if (res.ok) {
      state = res.state;
      anchor = null;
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
