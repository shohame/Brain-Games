import { initSiteShell } from '../../shared/js/shell.js';
import { settingsStore } from '../../shared/js/settings.js';
import { createTranslator } from '../../shared/js/i18n.js';
import { storage, gameStorageKey } from '../../shared/js/storage.js';
import { GAME_TRANSLATIONS } from './i18n.js';
import {
  WHITE,
  BLACK,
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

const GAME_ID = '035';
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

export function initMasyu() {
  const saved = loadSavedData();
  let solvedStats = { ...saved.solved };
  let puzzleCounter = 1;
  let state = createInitialState({
    difficulty: saved.difficulty,
    seed: `masyu-${saved.difficulty}-${puzzleCounter}`,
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
  const pearlsBadgeEl = document.getElementById('pearls-badge');
  const loopBadgeEl = document.getElementById('loop-badge');
  const hintsLabelEl = document.getElementById('hints-label');
  const hintsValEl = document.getElementById('hints-val');
  const solvedLabelEl = document.getElementById('solved-label');
  const solvedValEl = document.getElementById('solved-val');
  const svgEl = document.getElementById('ms-svg');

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
      seed: `masyu-${difficulty}-${Date.now()}-${puzzleCounter}`,
    });
    persist();
    render();
  }

  function renderSvg(lang, check) {
    if (!svgEl) return;
    const activeEl = document.activeElement;
    const focusedEdge =
      activeEl && activeEl.classList && activeEl.classList.contains('ms-edge-hit')
        ? { type: activeEl.dataset.type, r: activeEl.dataset.r, c: activeEl.dataset.c }
        : null;

    const pad = 20;
    const cell = 64;
    const dim = pad * 2 + state.size * cell;
    svgEl.setAttribute('viewBox', `0 0 ${dim} ${dim}`);
    svgEl.setAttribute('aria-label', t(lang, 'boardAria', { size: state.size }));

    const cx = (c) => pad + c * cell + cell / 2;
    const cy = (r) => pad + r * cell + cell / 2;
    const parts = [];

    // Grid cell rectangles
    for (let r = 0; r < state.size; r += 1) {
      for (let c = 0; c < state.size; c += 1) {
        parts.push(
          `<rect class="ms-cell-rect" x="${pad + c * cell}" y="${pad + r * cell}" width="${cell}" height="${cell}" />`,
        );
      }
    }

    // Drawn lines underneath pearls
    for (let r = 0; r < state.size; r += 1) {
      for (let c = 0; c < state.size - 1; c += 1) {
        if (state.hEdges[r][c] === LINE) {
          parts.push(`<line class="ms-edge-line" x1="${cx(c)}" y1="${cy(r)}" x2="${cx(c + 1)}" y2="${cy(r)}" />`);
        }
      }
    }
    for (let r = 0; r < state.size - 1; r += 1) {
      for (let c = 0; c < state.size; c += 1) {
        if (state.vEdges[r][c] === LINE) {
          parts.push(`<line class="ms-edge-line" x1="${cx(c)}" y1="${cy(r)}" x2="${cx(c)}" y2="${cy(r + 1)}" />`);
        }
      }
    }

    // Cross markers
    const addCross = (mx, my) => {
      parts.push(`<line class="ms-edge-cross" x1="${mx - 5}" y1="${my - 5}" x2="${mx + 5}" y2="${my + 5}" />`);
      parts.push(`<line class="ms-edge-cross" x1="${mx + 5}" y1="${my - 5}" x2="${mx - 5}" y2="${my + 5}" />`);
    };
    for (let r = 0; r < state.size; r += 1) {
      for (let c = 0; c < state.size - 1; c += 1) {
        if (state.hEdges[r][c] === CROSS) addCross((cx(c) + cx(c + 1)) / 2, cy(r));
      }
    }
    for (let r = 0; r < state.size - 1; r += 1) {
      for (let c = 0; c < state.size; c += 1) {
        if (state.vEdges[r][c] === CROSS) addCross(cx(c), (cy(r) + cy(r + 1)) / 2);
      }
    }

    // Pearls & branch markers
    for (let r = 0; r < state.size; r += 1) {
      for (let c = 0; c < state.size; c += 1) {
        const key = `${r},${c}`;
        const p = state.pearls[r][c];
        if (p !== 0) {
          const cls = p === WHITE ? 'ms-pearl-white' : 'ms-pearl-black';
          parts.push(`<circle class="${cls}" cx="${cx(c)}" cy="${cy(r)}" r="15" />`);
          if (check.errorPearls.has(key)) {
            parts.push(`<circle class="ms-pearl-ring--err" cx="${cx(c)}" cy="${cy(r)}" r="21" />`);
          } else if (check.satisfiedPearls.has(key)) {
            parts.push(`<circle class="ms-pearl-ring--ok" cx="${cx(c)}" cy="${cy(r)}" r="21" />`);
          }
        } else if (check.branchCells.has(key)) {
          parts.push(`<circle class="ms-branch-dot" cx="${cx(c)}" cy="${cy(r)}" r="8" />`);
        }
      }
    }

    // Clickable edge hit targets on top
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
        `<line class="ms-edge-hit" tabindex="0" role="button" data-type="${type}" data-r="${r}" data-c="${c}" data-val="${val}" aria-label="${aria}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" />`,
      );
    };
    for (let r = 0; r < state.size; r += 1) {
      for (let c = 0; c < state.size - 1; c += 1) {
        addHit('h', r, c, cx(c) + 12, cy(r), cx(c + 1) - 12, cy(r), state.hEdges[r][c]);
      }
    }
    for (let r = 0; r < state.size - 1; r += 1) {
      for (let c = 0; c < state.size; c += 1) {
        addHit('v', r, c, cx(c), cy(r) + 12, cx(c), cy(r + 1) - 12, state.vEdges[r][c]);
      }
    }

    svgEl.innerHTML = parts.join('');
    svgEl.querySelectorAll('.ms-edge-hit').forEach((el) => {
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
        `.ms-edge-hit[data-type="${focusedEdge.type}"][data-r="${focusedEdge.r}"][data-c="${focusedEdge.c}"]`,
      );
      if (nextEl) nextEl.focus({ preventScroll: true });
    }
  }

  function render() {
    const { lang } = settingsStore.getState();
    const check = evaluateBoard(state.pearls, state.hEdges, state.vEdges);
    const allPearlsOk = check.satisfiedPearls.size === check.totalPearls && check.errorPearls.size === 0;
    const hasError = check.errorPearls.size > 0 || check.branchCells.size > 0;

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
      toolLineBtn.classList.toggle('ms-btn--active', tool === 'line');
      toolLineBtn.setAttribute('aria-pressed', tool === 'line' ? 'true' : 'false');
    }
    if (toolCrossBtn) {
      toolCrossBtn.textContent = t(lang, 'toolCross');
      toolCrossBtn.classList.toggle('ms-btn--active', tool === 'cross');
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

    if (pearlsBadgeEl) {
      pearlsBadgeEl.textContent = `${allPearlsOk ? '✓' : '•'} ${t(lang, 'pearlsBadge', {
        sat: check.satisfiedPearls.size,
        total: check.totalPearls,
      })}`;
      pearlsBadgeEl.className = `ms-pill ${allPearlsOk ? 'ms-pill--ok' : check.errorPearls.size > 0 ? 'ms-pill--bad' : ''}`;
    }
    if (loopBadgeEl) {
      loopBadgeEl.textContent = `${check.singleLoop ? '✓' : '•'} ${check.singleLoop ? t(lang, 'loopOk') : t(lang, 'loopNo')}`;
      loopBadgeEl.className = `ms-pill ${check.singleLoop ? 'ms-pill--ok' : check.branchCells.size > 0 ? 'ms-pill--bad' : ''}`;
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
