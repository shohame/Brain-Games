import { initSiteShell } from '../../shared/js/shell.js';
import { settingsStore } from '../../shared/js/settings.js';
import { createTranslator } from '../../shared/js/i18n.js';
import { storage, gameStorageKey } from '../../shared/js/storage.js';
import { GAME_TRANSLATIONS } from './i18n.js';
import {
  EMPTY,
  TENT,
  GRASS,
  VALID_DIFFICULTIES,
  createInitialState,
  evaluateBoard,
  setCellMark,
  applyHint,
  undoMove,
  restartCurrentPuzzle,
} from './rules.js';

const GAME_ID = '031';
const STORAGE_KEY = gameStorageKey(GAME_ID);
const t = createTranslator(GAME_TRANSLATIONS);

const TREE_SVG = `<svg class="tt-icon" viewBox="0 0 32 32" aria-hidden="true">
  <rect x="13.5" y="22" width="5" height="7" rx="1" fill="#78350f" />
  <polygon points="16,3 6,16 26,16" fill="#16a34a" />
  <polygon points="16,10 5,23 27,23" fill="#15803d" />
</svg>`;

const TENT_SVG = `<svg class="tt-icon" viewBox="0 0 32 32" aria-hidden="true">
  <polygon points="16,5 4,26 28,26" fill="#ea580c" stroke="#9a3412" stroke-width="1.8" stroke-linejoin="round" />
  <polygon points="16,14 11.5,26 20.5,26" fill="#fed7aa" />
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

export function initTentsAndTrees() {
  const saved = loadSavedData();
  let solvedStats = { ...saved.solved };
  let puzzleCounter = 1;
  let state = createInitialState({
    difficulty: saved.difficulty,
    seed: `tents-${saved.difficulty}-${puzzleCounter}`,
  });
  let tool = 'tent'; // 'tent' | 'grass'

  const titleEl = document.getElementById('game-title');
  const subtitleEl = document.getElementById('game-subtitle');
  const rulesSummaryEl = document.getElementById('rules-summary');
  const rulesBodyEl = document.getElementById('rules-body');
  const difficultyLabelEl = document.getElementById('difficulty-label');
  const difficultySelectEl = document.getElementById('difficulty-select');
  const newPuzzleBtn = document.getElementById('new-puzzle-btn');
  const restartBtn = document.getElementById('restart-btn');
  const toolTentBtn = document.getElementById('tool-tent-btn');
  const toolGrassBtn = document.getElementById('tool-grass-btn');
  const undoBtn = document.getElementById('undo-btn');
  const hintBtn = document.getElementById('hint-btn');
  const statusEl = document.getElementById('game-status');
  const countsBadgeEl = document.getElementById('counts-badge');
  const touchBadgeEl = document.getElementById('touch-badge');
  const pairBadgeEl = document.getElementById('pair-badge');
  const hintsLabelEl = document.getElementById('hints-label');
  const hintsValEl = document.getElementById('hints-val');
  const solvedLabelEl = document.getElementById('solved-label');
  const solvedValEl = document.getElementById('solved-val');
  const boardEl = document.getElementById('tt-board');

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
    if (state.status !== 'playing' || state.trees[r][c]) return;
    const prevStatus = state.status;
    const cur = state.marks[r][c];
    const target =
      mode === 'tent'
        ? cur === TENT
          ? EMPTY
          : TENT
        : cur === GRASS
          ? EMPTY
          : GRASS;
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
      seed: `tents-${difficulty}-${Date.now()}-${puzzleCounter}`,
    });
    persist();
    render();
  }

  function focusCell(r, c) {
    const el = boardEl?.querySelector(`.tt-cell[data-row="${r}"][data-col="${c}"]`);
    if (el) el.focus({ preventScroll: true });
  }

  function renderBoard(lang, check) {
    if (!boardEl) return;
    const activeEl = document.activeElement;
    const focused =
      activeEl && activeEl.classList && activeEl.classList.contains('tt-cell')
        ? { r: Number(activeEl.dataset.row), c: Number(activeEl.dataset.col) }
        : null;

    boardEl.style.setProperty('--tt-size', String(state.size));
    boardEl.setAttribute('aria-label', t(lang, 'boardAria', { size: state.size }));
    boardEl.innerHTML = '';

    // Top-left corner spacer + column clue header row
    const corner = document.createElement('div');
    corner.className = 'tt-corner';
    boardEl.appendChild(corner);

    for (let c = 0; c < state.size; c += 1) {
      const clueDiv = document.createElement('div');
      clueDiv.className = `tt-clue${
        check.colStatus[c] === 'ok' ? ' tt-clue--ok' : check.colStatus[c] === 'err' ? ' tt-clue--err' : ''
      }`;
      clueDiv.textContent = String(state.colClues[c]);
      clueDiv.setAttribute('aria-label', t(lang, 'colClueAria', { c: c + 1, clue: state.colClues[c] }));
      boardEl.appendChild(clueDiv);
    }

    // Grid rows with leading row clue
    for (let r = 0; r < state.size; r += 1) {
      const rClue = document.createElement('div');
      rClue.className = `tt-clue${
        check.rowStatus[r] === 'ok' ? ' tt-clue--ok' : check.rowStatus[r] === 'err' ? ' tt-clue--err' : ''
      }`;
      rClue.textContent = String(state.rowClues[r]);
      rClue.setAttribute('aria-label', t(lang, 'rowClueAria', { r: r + 1, clue: state.rowClues[r] }));
      boardEl.appendChild(rClue);

      for (let c = 0; c < state.size; c += 1) {
        if (state.trees[r][c]) {
          const treeDiv = document.createElement('div');
          treeDiv.className = 'tt-cell tt-cell--tree';
          treeDiv.dataset.row = String(r);
          treeDiv.dataset.col = String(c);
          treeDiv.dataset.tree = 'true';
          treeDiv.innerHTML = TREE_SVG;
          treeDiv.setAttribute('aria-label', t(lang, 'treeAria', { r: r + 1, c: c + 1 }));
          boardEl.appendChild(treeDiv);
          continue;
        }

        const mark = state.marks[r][c];
        const key = `${r},${c}`;
        const isErr = check.touchingTents.has(key) || check.unattachedTents.has(key);

        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'tt-cell';
        btn.dataset.row = String(r);
        btn.dataset.col = String(c);
        btn.dataset.tree = 'false';
        btn.dataset.mark = String(mark);

        if (mark === TENT) {
          btn.classList.add('tt-cell--tent');
          btn.innerHTML = TENT_SVG;
        } else if (mark === GRASS) {
          btn.classList.add('tt-cell--grass');
          btn.innerHTML = '<span class="tt-grass-dot" aria-hidden="true"></span>';
        }
        if (isErr) btn.classList.add('tt-cell--err');

        const stateText =
          mark === TENT ? t(lang, 'stateTent') : mark === GRASS ? t(lang, 'stateGrass') : t(lang, 'stateEmpty');
        btn.setAttribute('aria-label', t(lang, 'cellAria', { r: r + 1, c: c + 1, state: stateText }));

        btn.addEventListener('click', () => applyToggle(r, c, tool));
        btn.addEventListener('contextmenu', (e) => {
          e.preventDefault();
          applyToggle(r, c, 'grass');
        });
        btn.addEventListener('keydown', (e) => {
          if (e.key === 'g' || e.key === 'G') {
            e.preventDefault();
            applyToggle(r, c, 'grass');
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
    const check = evaluateBoard(state.trees, state.rowClues, state.colClues, state.marks);
    const hasError = !check.noTouching || check.unattachedTents.size > 0 || check.countsError;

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
    if (toolTentBtn) {
      toolTentBtn.textContent = t(lang, 'toolTent');
      toolTentBtn.classList.toggle('tt-btn--active', tool === 'tent');
      toolTentBtn.setAttribute('aria-pressed', tool === 'tent' ? 'true' : 'false');
    }
    if (toolGrassBtn) {
      toolGrassBtn.textContent = t(lang, 'toolGrass');
      toolGrassBtn.classList.toggle('tt-btn--active', tool === 'grass');
      toolGrassBtn.setAttribute('aria-pressed', tool === 'grass' ? 'true' : 'false');
    }
    if (undoBtn) {
      undoBtn.textContent = t(lang, 'undo');
      undoBtn.disabled = state.history.length === 0 || state.status === 'won';
    }
    if (hintBtn) {
      hintBtn.textContent = t(lang, 'hint');
      hintBtn.disabled = state.status === 'won';
    }

    if (countsBadgeEl) {
      countsBadgeEl.textContent = `${check.countsMatched ? '✓' : check.countsError ? '✕' : '•'} ${
        check.countsMatched ? t(lang, 'countsOk') : check.countsError ? t(lang, 'countsBad') : t(lang, 'countsOpen')
      }`;
      countsBadgeEl.className = `tt-pill ${
        check.countsMatched ? 'tt-pill--ok' : check.countsError ? 'tt-pill--bad' : ''
      }`;
    }
    if (touchBadgeEl) {
      touchBadgeEl.textContent = `${check.noTouching ? '✓' : '✕'} ${check.noTouching ? t(lang, 'touchOk') : t(lang, 'touchBad')}`;
      touchBadgeEl.className = `tt-pill ${check.noTouching ? 'tt-pill--ok' : 'tt-pill--bad'}`;
    }
    if (pairBadgeEl) {
      pairBadgeEl.textContent = `${check.matching.matched ? '✓' : '•'} ${t(lang, 'pairBadge', {
        matched: check.matching.matchCount,
        trees: check.matching.treeCount,
      })}`;
      pairBadgeEl.className = `tt-pill ${check.matching.matched ? 'tt-pill--ok' : ''}`;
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
  toolTentBtn?.addEventListener('click', () => {
    tool = 'tent';
    render();
  });
  toolGrassBtn?.addEventListener('click', () => {
    tool = 'grass';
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
