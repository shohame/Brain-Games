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

const GAME_ID = '038';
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

export function initHeyawake() {
  const saved = loadSavedData();
  let solvedStats = { ...saved.solved };
  let puzzleCounter = 1;
  let state = createInitialState({
    difficulty: saved.difficulty,
    seed: `heyawake-${saved.difficulty}-${puzzleCounter}`,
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
  const roomsBadgeEl = document.getElementById('rooms-badge');
  const adjBadgeEl = document.getElementById('adj-badge');
  const connBadgeEl = document.getElementById('conn-badge');
  const spanBadgeEl = document.getElementById('span-badge');
  const hintsLabelEl = document.getElementById('hints-label');
  const hintsValEl = document.getElementById('hints-val');
  const solvedLabelEl = document.getElementById('solved-label');
  const solvedValEl = document.getElementById('solved-val');
  const boardEl = document.getElementById('hy-board');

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
      seed: `heyawake-${difficulty}-${Date.now()}-${puzzleCounter}`,
    });
    persist();
    render();
  }

  function focusCell(r, c) {
    const el = boardEl?.querySelector(`.hy-cell[data-row="${r}"][data-col="${c}"]`);
    if (el) el.focus({ preventScroll: true });
  }

  function renderBoard(lang, check) {
    if (!boardEl) return;
    const activeEl = document.activeElement;
    const focused =
      activeEl && activeEl.classList && activeEl.classList.contains('hy-cell')
        ? { r: Number(activeEl.dataset.row), c: Number(activeEl.dataset.col) }
        : null;

    const roomMap = new Map();
    state.rooms.forEach((rm) => roomMap.set(rm.id, rm));

    boardEl.style.setProperty('--hy-size', String(state.size));
    boardEl.setAttribute('aria-label', t(lang, 'boardAria', { size: state.size }));
    boardEl.innerHTML = '';

    for (let r = 0; r < state.size; r += 1) {
      for (let c = 0; c < state.size; c += 1) {
        const roomId = check.roomGrid[r][c];
        const room = roomMap.get(roomId);
        const mark = state.marks[r][c];
        const key = `${r},${c}`;

        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'hy-cell';
        btn.dataset.row = String(r);
        btn.dataset.col = String(c);
        btn.dataset.room = String(roomId);
        btn.dataset.mark = String(mark);

        if (r > 0 && check.roomGrid[r - 1][c] !== roomId) btn.classList.add('hy-cell--bt');
        if (r < state.size - 1 && check.roomGrid[r + 1][c] !== roomId) btn.classList.add('hy-cell--bb');
        if (c > 0 && check.roomGrid[r][c - 1] !== roomId) btn.classList.add('hy-cell--bl');
        if (c < state.size - 1 && check.roomGrid[r][c + 1] !== roomId) btn.classList.add('hy-cell--br');

        if (mark === BLACK) btn.classList.add('hy-cell--black');
        else if (mark === WHITE) btn.classList.add('hy-cell--white');
        if (check.adjacentBlacks.has(key)) btn.classList.add('hy-cell--adj-err');
        else if (check.spanErrorCells.has(key)) btn.classList.add('hy-cell--span-err');

        let html = '';
        if (room && room.clue >= 0 && r === room.r1 && c === room.c1) {
          const clueCls = check.errorRooms.has(roomId)
            ? 'hy-clue hy-clue--err'
            : check.satisfiedRooms.has(roomId)
              ? 'hy-clue hy-clue--ok'
              : 'hy-clue';
          html += `<span class="${clueCls}" aria-hidden="true">${room.clue}</span>`;
        }
        if (mark === WHITE) {
          html += '<span class="hy-dot" aria-hidden="true"></span>';
        }
        btn.innerHTML = html;

        const st =
          mark === BLACK ? t(lang, 'stateBlack') : mark === WHITE ? t(lang, 'stateWhite') : t(lang, 'stateEmpty');
        btn.setAttribute('aria-label', t(lang, 'cellAria', { r: r + 1, c: c + 1, room: roomId + 1, state: st }));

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
    const check = evaluateBoard(state.size, state.rooms, state.marks);
    const hasError = !check.noAdjacent || !check.whiteConnected || !check.noSpanError || check.errorRooms.size > 0;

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
      toolShadeBtn.classList.toggle('hy-btn--active', tool === 'black');
      toolShadeBtn.setAttribute('aria-pressed', tool === 'black' ? 'true' : 'false');
    }
    if (toolWhiteBtn) {
      toolWhiteBtn.textContent = t(lang, 'toolWhite');
      toolWhiteBtn.classList.toggle('hy-btn--active', tool === 'white');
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

    if (roomsBadgeEl) {
      roomsBadgeEl.textContent = `${check.allRoomsOk ? '✓' : '•'} ${t(lang, 'roomsBadge', {
        ok: check.satisfiedRooms.size,
        total: check.totalNumberedRooms,
      })}`;
      roomsBadgeEl.className = `hy-pill ${check.allRoomsOk ? 'hy-pill--ok' : check.errorRooms.size > 0 ? 'hy-pill--bad' : ''}`;
    }
    if (adjBadgeEl) {
      adjBadgeEl.textContent = `${check.noAdjacent ? '✓' : '✕'} ${check.noAdjacent ? t(lang, 'adjOk') : t(lang, 'adjBad')}`;
      adjBadgeEl.className = `hy-pill ${check.noAdjacent ? 'hy-pill--ok' : 'hy-pill--bad'}`;
    }
    if (connBadgeEl) {
      connBadgeEl.textContent = `${check.whiteConnected ? '✓' : '✕'} ${check.whiteConnected ? t(lang, 'connOk') : t(lang, 'connBad')}`;
      connBadgeEl.className = `hy-pill ${check.whiteConnected ? 'hy-pill--ok' : 'hy-pill--bad'}`;
    }
    if (spanBadgeEl) {
      spanBadgeEl.textContent = `${check.noSpanError ? '✓' : '✕'} ${check.noSpanError ? t(lang, 'spanOk') : t(lang, 'spanBad')}`;
      spanBadgeEl.className = `hy-pill ${check.noSpanError ? 'hy-pill--ok' : 'hy-pill--bad'}`;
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
