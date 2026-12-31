import { initSiteShell } from '../../shared/js/shell.js';
import { settingsStore } from '../../shared/js/settings.js';
import { createTranslator } from '../../shared/js/i18n.js';
import { storage, gameStorageKey } from '../../shared/js/storage.js';
import { GAME_TRANSLATIONS } from './i18n.js';
import {
  VALID_DIFFICULTIES,
  createInitialState,
  evaluateNetwork,
  cycleEdgeBridge,
  applyHint,
  undoMove,
  restartCurrentPuzzle,
} from './rules.js';

const GAME_ID = '027';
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

export function initHashiwokakero() {
  const saved = loadSavedData();
  let solvedStats = { ...saved.solved };
  let puzzleCounter = 1;
  let state = createInitialState({
    difficulty: saved.difficulty,
    seed: `hashi-${saved.difficulty}-${puzzleCounter}`,
  });
  let selectedIsland = null;

  const titleEl = document.getElementById('game-title');
  const subtitleEl = document.getElementById('game-subtitle');
  const rulesSummaryEl = document.getElementById('rules-summary');
  const rulesBodyEl = document.getElementById('rules-body');
  const difficultyLabelEl = document.getElementById('difficulty-label');
  const difficultySelectEl = document.getElementById('difficulty-select');
  const newPuzzleBtn = document.getElementById('new-puzzle-btn');
  const restartBtn = document.getElementById('restart-btn');
  const undoBtn = document.getElementById('undo-btn');
  const hintBtn = document.getElementById('hint-btn');
  const statusEl = document.getElementById('game-status');
  const islandsLabelEl = document.getElementById('islands-label');
  const islandsValEl = document.getElementById('islands-val');
  const connBadgeEl = document.getElementById('conn-badge');
  const hintsLabelEl = document.getElementById('hints-label');
  const hintsValEl = document.getElementById('hints-val');
  const solvedLabelEl = document.getElementById('solved-label');
  const solvedValEl = document.getElementById('solved-val');
  const boardWrapEl = document.getElementById('hw-board-wrap');
  const svgEl = document.getElementById('hw-svg');
  const islandsLayerEl = document.getElementById('hw-islands-layer');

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

  function handleCycleEdge(edgeId) {
    if (state.status !== 'playing') return;
    const prevStatus = state.status;
    const res = cycleEdgeBridge(state, edgeId);
    if (res.ok) {
      state = res.state;
      maybeRecordWin(prevStatus, state);
      render();
    }
  }

  function handleIslandClick(id) {
    if (state.status !== 'playing') return;
    if (selectedIsland === null) {
      selectedIsland = id;
      render();
      return;
    }
    if (selectedIsland === id) {
      selectedIsland = null;
      render();
      return;
    }
    const edge = state.edges.find(
      (e) =>
        (e.a === selectedIsland && e.b === id) ||
        (e.b === selectedIsland && e.a === id),
    );
    if (edge) {
      handleCycleEdge(edge.id);
      return;
    }
    selectedIsland = id;
    render();
  }

  function handleIslandKeydown(e, id) {
    const dirMap = {
      ArrowUp: [-1, 0],
      ArrowDown: [1, 0],
      ArrowLeft: [0, -1],
      ArrowRight: [0, 1],
    };
    const delta = dirMap[e.key];
    if (!delta) return;
    e.preventDefault();
    const cur = state.islands[id];
    let best = null;
    let bestDist = Infinity;
    for (const isl of state.islands) {
      if (isl.id === id) continue;
      const dr = isl.r - cur.r;
      const dc = isl.c - cur.c;
      const aligned =
        (delta[0] !== 0 && Math.sign(dr) === delta[0]) ||
        (delta[1] !== 0 && Math.sign(dc) === delta[1]);
      if (!aligned) continue;
      const penalty = delta[0] !== 0 ? Math.abs(dc) * 3 : Math.abs(dr) * 3;
      const dist = Math.abs(dr) + Math.abs(dc) + penalty;
      if (dist < bestDist) {
        bestDist = dist;
        best = isl.id;
      }
    }
    if (best !== null) {
      islandsLayerEl?.querySelector(`.hw-island[data-island="${best}"]`)?.focus();
    }
  }

  function buildIslandButtons() {
    if (!islandsLayerEl) return;
    const pad = 42;
    const step = 52;
    const dim = pad * 2 + (state.size - 1) * step;

    islandsLayerEl.innerHTML = '';
    for (const isl of state.islands) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'hw-island';
      btn.dataset.island = String(isl.id);
      btn.dataset.target = String(isl.target);
      btn.textContent = String(isl.target);
      btn.style.left = `${((pad + isl.c * step) / dim) * 100}%`;
      btn.style.top = `${((pad + isl.r * step) / dim) * 100}%`;
      btn.addEventListener('click', () => handleIslandClick(isl.id));
      btn.addEventListener('keydown', (e) => handleIslandKeydown(e, isl.id));
      islandsLayerEl.appendChild(btn);
    }
  }

  function renderSvg(lang) {
    if (!svgEl) return;
    const pad = 42;
    const step = 52;
    const dim = pad * 2 + (state.size - 1) * step;
    svgEl.setAttribute('viewBox', `0 0 ${dim} ${dim}`);

    const coord = (idx) => pad + idx * step;
    const parts = [];

    // Subtle ocean grid lines
    for (let i = 0; i < state.size; i += 1) {
      const p = coord(i);
      parts.push(`<line class="hw-grid-line" x1="${pad}" y1="${p}" x2="${dim - pad}" y2="${p}" />`);
      parts.push(`<line class="hw-grid-line" x1="${p}" y1="${pad}" x2="${p}" y2="${dim - pad}" />`);
    }

    // Corridors + active bridges
    for (const e of state.edges) {
      const a = state.islands[e.a];
      const b = state.islands[e.b];
      const x1 = coord(a.c);
      const y1 = coord(a.r);
      const x2 = coord(b.c);
      const y2 = coord(b.r);
      const count = state.bridges[e.id];
      const blocked = count === 0 && e.crossings.some((cx) => state.bridges[cx] > 0);
      const label = t(lang, 'corridorAria', { a: e.a + 1, b: e.b + 1, count });

      parts.push(
        `<line class="hw-corridor-hit" data-edge="${e.id}" data-bridges="${count}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" role="button" aria-label="${label}" />`,
      );
      parts.push(
        `<line class="hw-corridor-guide${blocked ? ' hw-corridor-guide--blocked' : ''}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" />`,
      );

      if (count === 1) {
        parts.push(`<line class="hw-bridge-line" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" />`);
      } else if (count === 2) {
        const off = 6.5;
        if (e.dir === 'h') {
          parts.push(`<line class="hw-bridge-line" x1="${x1}" y1="${y1 - off}" x2="${x2}" y2="${y2 - off}" />`);
          parts.push(`<line class="hw-bridge-line" x1="${x1}" y1="${y1 + off}" x2="${x2}" y2="${y2 + off}" />`);
        } else {
          parts.push(`<line class="hw-bridge-line" x1="${x1 - off}" y1="${y1}" x2="${x2 - off}" y2="${y2}" />`);
          parts.push(`<line class="hw-bridge-line" x1="${x1 + off}" y1="${y1}" x2="${x2 + off}" y2="${y2}" />`);
        }
      }
    }

    svgEl.innerHTML = parts.join('');
    svgEl.querySelectorAll('.hw-corridor-hit').forEach((line) => {
      line.addEventListener('click', () => handleCycleEdge(Number(line.dataset.edge)));
    });
  }

  function startNewPuzzle(difficulty = state.difficulty) {
    puzzleCounter += 1;
    state = createInitialState({
      difficulty,
      seed: `hashi-${difficulty}-${Date.now()}-${puzzleCounter}`,
    });
    selectedIsland = null;
    persist();
    buildIslandButtons();
    render();
  }

  function render() {
    const { lang } = settingsStore.getState();
    const check = evaluateNetwork(state.islands, state.edges, state.bridges);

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
    if (undoBtn) {
      undoBtn.textContent = t(lang, 'undo');
      undoBtn.disabled = state.history.length === 0 || state.status === 'won';
    }
    if (hintBtn) {
      hintBtn.textContent = t(lang, 'hint');
      hintBtn.disabled = state.status === 'won';
    }

    if (islandsLabelEl) islandsLabelEl.textContent = t(lang, 'islandsLabel');
    if (islandsValEl) islandsValEl.textContent = `${check.satisfiedCount} / ${state.islands.length}`;
    if (connBadgeEl) {
      connBadgeEl.textContent = `${check.connected ? '✓' : '•'} ${check.connected ? t(lang, 'connectedOk') : t(lang, 'connectedNo')}`;
      connBadgeEl.className = `hw-pill ${check.connected ? 'hw-pill--ok' : ''}`;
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
      } else if (check.overloadedCount > 0) {
        statusEl.textContent = t(lang, 'statusOverloaded');
        statusEl.classList.add('game-status--loss');
      } else if (check.satisfiedCount === state.islands.length && !check.connected) {
        statusEl.textContent = t(lang, 'statusDisconnected');
        statusEl.classList.add('game-status--loss');
      } else {
        statusEl.textContent = t(lang, 'statusPlaying', {
          sat: check.satisfiedCount,
          total: state.islands.length,
        });
      }
      statusEl.dataset.gameStatus = state.status;
    }

    boardWrapEl?.setAttribute('aria-label', t(lang, 'boardAria', { size: state.size }));
    renderSvg(lang);

    // Highlight neighbor islands reachable from selectedIsland
    const neighborSet = new Set();
    if (selectedIsland !== null) {
      for (const e of state.edges) {
        if (e.a === selectedIsland) neighborSet.add(e.b);
        else if (e.b === selectedIsland) neighborSet.add(e.a);
      }
    }

    islandsLayerEl?.querySelectorAll('.hw-island').forEach((btn) => {
      const id = Number(btn.dataset.island);
      const isl = state.islands[id];
      const cur = check.counts[id];
      btn.dataset.bridges = String(cur);
      btn.classList.toggle('hw-island--selected', selectedIsland === id);
      btn.classList.toggle('hw-island--target', neighborSet.has(id));
      btn.classList.toggle('hw-island--done', cur === isl.target);
      btn.classList.toggle('hw-island--over', cur > isl.target);
      btn.setAttribute(
        'aria-label',
        t(lang, 'islandAria', { r: isl.r + 1, c: isl.c + 1, target: isl.target, cur }),
      );
    });
  }

  buildIslandButtons();

  difficultySelectEl?.addEventListener('change', (e) => startNewPuzzle(e.target.value));
  newPuzzleBtn?.addEventListener('click', () => startNewPuzzle());
  restartBtn?.addEventListener('click', () => {
    state = restartCurrentPuzzle(state);
    selectedIsland = null;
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
