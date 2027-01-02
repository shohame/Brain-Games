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
  toggleShade,
  setEdgeState,
  applyHint,
  undoMove,
  restartCurrentPuzzle,
} from './rules.js';

const GAME_ID = '039';
const STORAGE_KEY = gameStorageKey(GAME_ID);
const t = createTranslator(GAME_TRANSLATIONS);
const ARROW_GLYPH = { U: '↑', D: '↓', L: '←', R: '→' };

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

export function initYajilin() {
  const saved = loadSavedData();
  let solvedStats = { ...saved.solved };
  let puzzleCounter = 1;
  let state = createInitialState({
    difficulty: saved.difficulty,
    seed: `yajilin-${saved.difficulty}-${puzzleCounter}`,
  });
  let tool = 'line'; // 'line' | 'shade' | 'cross'

  const titleEl = document.getElementById('game-title');
  const subtitleEl = document.getElementById('game-subtitle');
  const rulesSummaryEl = document.getElementById('rules-summary');
  const rulesBodyEl = document.getElementById('rules-body');
  const difficultyLabelEl = document.getElementById('difficulty-label');
  const difficultySelectEl = document.getElementById('difficulty-select');
  const newPuzzleBtn = document.getElementById('new-puzzle-btn');
  const restartBtn = document.getElementById('restart-btn');
  const toolLineBtn = document.getElementById('tool-line-btn');
  const toolShadeBtn = document.getElementById('tool-shade-btn');
  const toolCrossBtn = document.getElementById('tool-cross-btn');
  const undoBtn = document.getElementById('undo-btn');
  const hintBtn = document.getElementById('hint-btn');
  const statusEl = document.getElementById('game-status');
  const cluesBadgeEl = document.getElementById('clues-badge');
  const adjBadgeEl = document.getElementById('adj-badge');
  const covBadgeEl = document.getElementById('cov-badge');
  const loopBadgeEl = document.getElementById('loop-badge');
  const hintsLabelEl = document.getElementById('hints-label');
  const hintsValEl = document.getElementById('hints-val');
  const solvedLabelEl = document.getElementById('solved-label');
  const solvedValEl = document.getElementById('solved-val');
  const svgEl = document.getElementById('yj-svg');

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

  function handleShade(r, c) {
    if (state.status !== 'playing' || state.clues[r][c]) return;
    const prevStatus = state.status;
    const res = toggleShade(state, r, c);
    if (res.ok) {
      state = res.state;
      maybeRecordWin(prevStatus, state);
      render();
    }
  }

  function handleEdge(type, r, c, mode) {
    if (state.status !== 'playing') return;
    const prevStatus = state.status;
    const cur = type === 'h' ? state.hEdges[r][c] : state.vEdges[r][c];
    const target =
      mode === 'cross'
        ? cur === CROSS
          ? BLANK
          : CROSS
        : cur === LINE
          ? BLANK
          : LINE;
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
      seed: `yajilin-${difficulty}-${Date.now()}-${puzzleCounter}`,
    });
    persist();
    render();
  }

  function renderSvg(lang, check) {
    if (!svgEl) return;
    const activeEl = document.activeElement;
    let focusedSelector = null;
    if (activeEl?.classList?.contains('yj-edge-hit')) {
      focusedSelector = `.yj-edge-hit[data-type="${activeEl.dataset.type}"][data-r="${activeEl.dataset.r}"][data-c="${activeEl.dataset.c}"]`;
    } else if (activeEl?.classList?.contains('yj-cell-hit')) {
      focusedSelector = `.yj-cell-hit[data-r="${activeEl.dataset.r}"][data-c="${activeEl.dataset.c}"]`;
    }

    const pad = 16;
    const cell = 64;
    const dim = pad * 2 + state.size * cell;
    svgEl.setAttribute('viewBox', `0 0 ${dim} ${dim}`);
    svgEl.setAttribute('aria-label', t(lang, 'boardAria', { size: state.size }));

    const cx = (c) => pad + c * cell + cell / 2;
    const cy = (r) => pad + r * cell + cell / 2;
    const parts = [];

    // Cells (background + clue arrows)
    for (let r = 0; r < state.size; r += 1) {
      for (let c = 0; c < state.size; c += 1) {
        const key = `${r},${c}`;
        const clue = state.clues[r][c];
        const isShaded = state.shaded[r][c];
        const isAdjErr = check.adjacentBlacks.has(key);
        let cls = 'yj-cell-rect';
        if (clue) cls += ' yj-cell-rect--clue';
        else if (isAdjErr) cls += ' yj-cell-rect--err';
        else if (isShaded) cls += ' yj-cell-rect--shaded';

        parts.push(
          `<rect class="${cls}" x="${pad + c * cell}" y="${pad + r * cell}" width="${cell}" height="${cell}" />`,
        );

        if (clue) {
          const tCls = check.errorClues.has(key)
            ? 'yj-clue-text yj-clue-text--err'
            : check.satisfiedClues.has(key)
              ? 'yj-clue-text yj-clue-text--ok'
              : 'yj-clue-text';
          parts.push(
            `<text class="${tCls}" x="${cx(c)}" y="${cy(r) + 7}" text-anchor="middle">${clue.count}${ARROW_GLYPH[clue.dir]}</text>`,
          );
        }
      }
    }

    // Loop lines & crosses
    for (let r = 0; r < state.size; r += 1) {
      for (let c = 0; c < state.size - 1; c += 1) {
        if (state.hEdges[r][c] === LINE) {
          parts.push(`<line class="yj-edge-line" x1="${cx(c)}" y1="${cy(r)}" x2="${cx(c + 1)}" y2="${cy(r)}" />`);
        } else if (state.hEdges[r][c] === CROSS) {
          const mx = (cx(c) + cx(c + 1)) / 2;
          const my = cy(r);
          parts.push(`<line class="yj-edge-cross" x1="${mx - 5}" y1="${my - 5}" x2="${mx + 5}" y2="${my + 5}" />`);
          parts.push(`<line class="yj-edge-cross" x1="${mx + 5}" y1="${my - 5}" x2="${mx - 5}" y2="${my + 5}" />`);
        }
      }
    }
    for (let r = 0; r < state.size - 1; r += 1) {
      for (let c = 0; c < state.size; c += 1) {
        if (state.vEdges[r][c] === LINE) {
          parts.push(`<line class="yj-edge-line" x1="${cx(c)}" y1="${cy(r)}" x2="${cx(c)}" y2="${cy(r + 1)}" />`);
        } else if (state.vEdges[r][c] === CROSS) {
          const mx = cx(c);
          const my = (cy(r) + cy(r + 1)) / 2;
          parts.push(`<line class="yj-edge-cross" x1="${mx - 5}" y1="${my - 5}" x2="${mx + 5}" y2="${my + 5}" />`);
          parts.push(`<line class="yj-edge-cross" x1="${mx + 5}" y1="${my - 5}" x2="${mx - 5}" y2="${my + 5}" />`);
        }
      }
    }

    // Branch dots
    for (const key of check.branchCells) {
      const [br, bc] = key.split(',').map(Number);
      parts.push(`<circle class="yj-branch-dot" cx="${cx(bc)}" cy="${cy(br)}" r="8" />`);
    }

    // Interactive cell-center shade targets (open non-clue cells)
    for (let r = 0; r < state.size; r += 1) {
      for (let c = 0; c < state.size; c += 1) {
        if (state.clues[r][c]) continue;
        const aria = t(lang, 'cellAria', {
          r: r + 1,
          c: c + 1,
          state: state.shaded[r][c] ? t(lang, 'stateShaded') : t(lang, 'stateOpen'),
        });
        const inset = tool === 'shade' ? 4 : 16;
        parts.push(
          `<rect class="yj-cell-hit" tabindex="0" role="button" data-r="${r}" data-c="${c}" data-shaded="${state.shaded[r][c] ? 'true' : 'false'}" aria-label="${aria}" x="${pad + c * cell + inset}" y="${pad + r * cell + inset}" width="${cell - inset * 2}" height="${cell - inset * 2}" rx="6" />`,
        );
      }
    }

    // Interactive edge hit targets between non-clue adjacent cells
    const addHit = (type, r, c, x1, y1, x2, y2, val) => {
      const stateStr =
        val === LINE ? t(lang, 'stateLine') : val === CROSS ? t(lang, 'stateCross') : t(lang, 'stateBlank');
      const aria = t(lang, 'edgeAria', {
        dir: type === 'h' ? t(lang, 'dirH') : t(lang, 'dirV'),
        r: r + 1,
        c: c + 1,
        state: stateStr,
      });
      parts.push(
        `<line class="yj-edge-hit" tabindex="0" role="button" data-type="${type}" data-r="${r}" data-c="${c}" data-val="${val}" aria-label="${aria}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" />`,
      );
    };
    if (tool !== 'shade') {
      for (let r = 0; r < state.size; r += 1) {
        for (let c = 0; c < state.size - 1; c += 1) {
          if (state.clues[r][c] || state.clues[r][c + 1]) continue;
          addHit('h', r, c, cx(c) + 18, cy(r), cx(c + 1) - 18, cy(r), state.hEdges[r][c]);
        }
      }
      for (let r = 0; r < state.size - 1; r += 1) {
        for (let c = 0; c < state.size; c += 1) {
          if (state.clues[r][c] || state.clues[r + 1][c]) continue;
          addHit('v', r, c, cx(c), cy(r) + 18, cx(c), cy(r + 1) - 18, state.vEdges[r][c]);
        }
      }
    }

    svgEl.innerHTML = parts.join('');

    svgEl.querySelectorAll('.yj-cell-hit').forEach((el) => {
      const r = Number(el.dataset.r);
      const c = Number(el.dataset.c);
      el.addEventListener('click', () => handleShade(r, c));
      el.addEventListener('contextmenu', (e) => {
        e.preventDefault();
        handleShade(r, c);
      });
      el.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          handleShade(r, c);
        }
      });
    });

    svgEl.querySelectorAll('.yj-edge-hit').forEach((el) => {
      const type = el.dataset.type;
      const r = Number(el.dataset.r);
      const c = Number(el.dataset.c);
      el.addEventListener('click', () => handleEdge(type, r, c, tool === 'cross' ? 'cross' : 'line'));
      el.addEventListener('contextmenu', (e) => {
        e.preventDefault();
        handleEdge(type, r, c, 'cross');
      });
      el.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          handleEdge(type, r, c, tool === 'cross' ? 'cross' : 'line');
        } else if (e.key === 'x' || e.key === 'X') {
          e.preventDefault();
          handleEdge(type, r, c, 'cross');
        }
      });
    });

    if (focusedSelector) {
      const next = svgEl.querySelector(focusedSelector);
      if (next) next.focus({ preventScroll: true });
    }
  }

  function render() {
    const { lang } = settingsStore.getState();
    const check = evaluateBoard(state.clues, state.shaded, state.hEdges, state.vEdges);
    const hasError = !check.noAdjacent || check.errorClues.size > 0 || check.branchCells.size > 0;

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
      toolLineBtn.classList.toggle('yj-btn--active', tool === 'line');
      toolLineBtn.setAttribute('aria-pressed', tool === 'line' ? 'true' : 'false');
    }
    if (toolShadeBtn) {
      toolShadeBtn.textContent = t(lang, 'toolShade');
      toolShadeBtn.classList.toggle('yj-btn--active', tool === 'shade');
      toolShadeBtn.setAttribute('aria-pressed', tool === 'shade' ? 'true' : 'false');
    }
    if (toolCrossBtn) {
      toolCrossBtn.textContent = t(lang, 'toolCross');
      toolCrossBtn.classList.toggle('yj-btn--active', tool === 'cross');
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
      cluesBadgeEl.textContent = `${check.allCluesOk ? '✓' : '•'} ${t(lang, 'cluesBadge', {
        ok: check.satisfiedClues.size,
        total: check.totalClues,
      })}`;
      cluesBadgeEl.className = `yj-pill ${check.allCluesOk ? 'yj-pill--ok' : check.errorClues.size > 0 ? 'yj-pill--bad' : ''}`;
    }
    if (adjBadgeEl) {
      adjBadgeEl.textContent = `${check.noAdjacent ? '✓' : '✕'} ${check.noAdjacent ? t(lang, 'adjOk') : t(lang, 'adjBad')}`;
      adjBadgeEl.className = `yj-pill ${check.noAdjacent ? 'yj-pill--ok' : 'yj-pill--bad'}`;
    }
    if (covBadgeEl) {
      covBadgeEl.textContent = `${check.allCovered ? '✓' : '•'} ${t(lang, 'covBadge', {
        vis: check.visitedLoopCells,
        need: check.neededLoopCells,
      })}`;
      covBadgeEl.className = `yj-pill ${check.allCovered ? 'yj-pill--ok' : ''}`;
    }
    if (loopBadgeEl) {
      loopBadgeEl.textContent = `${check.singleLoop ? '✓' : '•'} ${check.singleLoop ? t(lang, 'loopOk') : t(lang, 'loopNo')}`;
      loopBadgeEl.className = `yj-pill ${check.singleLoop ? 'yj-pill--ok' : check.branchCells.size > 0 ? 'yj-pill--bad' : ''}`;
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
  toolShadeBtn?.addEventListener('click', () => {
    tool = 'shade';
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
