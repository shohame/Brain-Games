import { initSiteShell } from '../../shared/js/shell.js';
import { settingsStore } from '../../shared/js/settings.js';
import { createTranslator } from '../../shared/js/i18n.js';
import { storage, gameStorageKey } from '../../shared/js/storage.js';
import { GAME_TRANSLATIONS } from './i18n.js';
import {
  BLANK,
  LINE,
  CROSS,
  VALID_DIFFICULTIES,
  createInitialState,
  evaluateBoard,
  setEdgeState,
  applyHint,
  undoMove,
  restartCurrentPuzzle,
} from './rules.js';

const GAME_ID = '029';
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

export function initSlitherlink() {
  const saved = loadSavedData();
  let solvedStats = { ...saved.solved };
  let puzzleCounter = 1;
  let state = createInitialState({
    difficulty: saved.difficulty,
    seed: `slither-${saved.difficulty}-${puzzleCounter}`,
  });
  let tool = 'line'; // 'line' | 'cross'

  const titleEl = document.getElementById('game-title');
  const subtitleEl = document.getElementById('game-subtitle');
  const rulesSummaryEl = document.getElementById('rules-summary');
  const rulesBodyEl = document.getElementById('rules-body');
  const difficultyLabelEl = document.getElementById('difficulty-label');
  const difficultySelectEl = document.getElementById('difficulty-select');
  const newPuzzleBtn = document.getElementById('new-puzzle-btn');
  const restartBtn = document.getElementById('restart-btn');
  const toolLineBtn = document.getElementById('tool-line-btn');
  const toolCrossBtn = document.getElementById('tool-cross-btn');
  const undoBtn = document.getElementById('undo-btn');
  const hintBtn = document.getElementById('hint-btn');
  const statusEl = document.getElementById('game-status');
  const cluesBadgeEl = document.getElementById('clues-badge');
  const loopBadgeEl = document.getElementById('loop-badge');
  const hintsLabelEl = document.getElementById('hints-label');
  const hintsValEl = document.getElementById('hints-val');
  const solvedLabelEl = document.getElementById('solved-label');
  const solvedValEl = document.getElementById('solved-val');
  const boardWrapEl = document.getElementById('sl-board-wrap');
  const svgEl = document.getElementById('sl-svg');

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

  function applyToggle(type, r, c, mode) {
    if (state.status !== 'playing') return;
    const prevStatus = state.status;
    const cur = type === 'h' ? state.hEdges[r][c] : state.vEdges[r][c];
    const target =
      mode === 'line'
        ? cur === LINE
          ? BLANK
          : LINE
        : cur === CROSS
          ? BLANK
          : CROSS;
    const res = setEdgeState(state, type, r, c, target);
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
      seed: `slither-${difficulty}-${Date.now()}-${puzzleCounter}`,
    });
    persist();
    render();
  }

  function renderSvg(lang, check) {
    if (!svgEl) return;
    const pad = 28;
    const step = 64;
    const dim = pad * 2 + state.size * step;
    svgEl.setAttribute('viewBox', `0 0 ${dim} ${dim}`);
    svgEl.setAttribute('aria-label', t(lang, 'boardAria', { size: state.size }));

    const p = (idx) => pad + idx * step;
    const parts = [];

    // Numbered clues inside cells
    for (let r = 0; r < state.size; r += 1) {
      for (let c = 0; c < state.size; c += 1) {
        const clue = state.clues[r][c];
        if (clue < 0) continue;
        const key = `${r},${c}`;
        const cls = check.errorClues.has(key)
          ? 'sl-clue sl-clue--err'
          : check.satisfiedClues.has(key)
            ? 'sl-clue sl-clue--ok'
            : 'sl-clue';
        parts.push(
          `<text class="${cls}" x="${p(c) + step / 2}" y="${p(r) + step / 2 + 10}" text-anchor="middle">${clue}</text>`,
        );
      }
    }

    const renderEdge = (type, r, c, x1, y1, x2, y2, val) => {
      const stateStr =
        val === LINE ? t(lang, 'stateLine') : val === CROSS ? t(lang, 'stateCross') : t(lang, 'stateBlank');
      const aria = t(lang, 'edgeAria', {
        dir: type === 'h' ? t(lang, 'dirH') : t(lang, 'dirV'),
        r: r + 1,
        c: c + 1,
        state: stateStr,
      });
      parts.push(
        `<line class="sl-edge-hit" tabindex="0" role="button" data-type="${type}" data-r="${r}" data-c="${c}" data-val="${val}" aria-label="${aria}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" />`,
      );
      parts.push(`<line class="sl-edge-guide" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" />`);
      if (val === LINE) {
        parts.push(`<line class="sl-edge-line" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" />`);
      } else if (val === CROSS) {
        const mx = (x1 + x2) / 2;
        const my = (y1 + y2) / 2;
        parts.push(`<line class="sl-edge-cross" x1="${mx - 6}" y1="${my - 6}" x2="${mx + 6}" y2="${my + 6}" />`);
        parts.push(`<line class="sl-edge-cross" x1="${mx + 6}" y1="${my - 6}" x2="${mx - 6}" y2="${my + 6}" />`);
      }
    };

    for (let r = 0; r <= state.size; r += 1) {
      for (let c = 0; c < state.size; c += 1) {
        renderEdge('h', r, c, p(c), p(r), p(c + 1), p(r), state.hEdges[r][c]);
      }
    }
    for (let r = 0; r < state.size; r += 1) {
      for (let c = 0; c <= state.size; c += 1) {
        renderEdge('v', r, c, p(c), p(r), p(c), p(r + 1), state.vEdges[r][c]);
      }
    }

    // Lattice dots
    for (let r = 0; r <= state.size; r += 1) {
      for (let c = 0; c <= state.size; c += 1) {
        const isBranch = check.branchVertices.has(`${r},${c}`);
        parts.push(
          `<circle class="sl-dot${isBranch ? ' sl-dot--branch' : ''}" cx="${p(c)}" cy="${p(r)}" r="${isBranch ? 7 : 5}" />`,
        );
      }
    }

    const activeEl = document.activeElement;
    const focusedEdge =
      activeEl && activeEl.classList && activeEl.classList.contains('sl-edge-hit')
        ? { type: activeEl.dataset.type, r: activeEl.dataset.r, c: activeEl.dataset.c }
        : null;

    svgEl.innerHTML = parts.join('');
    svgEl.querySelectorAll('.sl-edge-hit').forEach((el) => {
      const type = el.dataset.type;
      const r = Number(el.dataset.r);
      const c = Number(el.dataset.c);
      el.addEventListener('click', () => applyToggle(type, r, c, tool));
      el.addEventListener('contextmenu', (e) => {
        e.preventDefault();
        applyToggle(type, r, c, 'cross');
      });
      el.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          applyToggle(type, r, c, tool);
        } else if (e.key === 'x' || e.key === 'X') {
          e.preventDefault();
          applyToggle(type, r, c, 'cross');
        }
      });
    });

    if (focusedEdge) {
      const nextEl = svgEl.querySelector(
        `.sl-edge-hit[data-type="${focusedEdge.type}"][data-r="${focusedEdge.r}"][data-c="${focusedEdge.c}"]`,
      );
      if (nextEl) nextEl.focus({ preventScroll: true });
    }
  }

  function render() {
    const { lang } = settingsStore.getState();
    const check = evaluateBoard(state.clues, state.hEdges, state.vEdges);
    const allCluesOk = check.satisfiedClues.size === check.totalClues && check.errorClues.size === 0;
    const hasError = check.errorClues.size > 0 || check.branchVertices.size > 0;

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
    if (toolLineBtn) {
      toolLineBtn.textContent = t(lang, 'toolLine');
      toolLineBtn.classList.toggle('sl-btn--active', tool === 'line');
      toolLineBtn.setAttribute('aria-pressed', tool === 'line' ? 'true' : 'false');
    }
    if (toolCrossBtn) {
      toolCrossBtn.textContent = t(lang, 'toolCross');
      toolCrossBtn.classList.toggle('sl-btn--active', tool === 'cross');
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

    if (cluesBadgeEl) {
      cluesBadgeEl.textContent = `${allCluesOk ? '✓' : '•'} ${t(lang, 'cluesBadge', { sat: check.satisfiedClues.size, total: check.totalClues })}`;
      cluesBadgeEl.className = `sl-pill ${allCluesOk ? 'sl-pill--ok' : check.errorClues.size > 0 ? 'sl-pill--bad' : ''}`;
    }
    if (loopBadgeEl) {
      loopBadgeEl.textContent = `${check.singleLoop ? '✓' : '•'} ${check.singleLoop ? t(lang, 'loopOk') : t(lang, 'loopNo')}`;
      loopBadgeEl.className = `sl-pill ${check.singleLoop ? 'sl-pill--ok' : check.branchVertices.size > 0 ? 'sl-pill--bad' : ''}`;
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

    renderSvg(lang, check);
  }

  difficultySelectEl?.addEventListener('change', (e) => startNewPuzzle(e.target.value));
  newPuzzleBtn?.addEventListener('click', () => startNewPuzzle());
  restartBtn?.addEventListener('click', () => {
    state = restartCurrentPuzzle(state);
    render();
  });
  toolLineBtn?.addEventListener('click', () => {
    tool = 'line';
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
