import { initSiteShell } from '../../shared/js/shell.js';
import { settingsStore } from '../../shared/js/settings.js';
import { createTranslator } from '../../shared/js/i18n.js';
import { storage, gameStorageKey } from '../../shared/js/storage.js';
import { GAME_TRANSLATIONS } from './i18n.js';
import {
  PENTOMINOES,
  VALID_DIFFICULTIES,
  applyHint,
  canPlacePiece,
  createInitialState,
  flipSelected,
  getCoveredCount,
  getFootprintAt,
  getPuzzlesByDifficulty,
  getSelectedCells,
  placePiece,
  removePiece,
  restartCurrentPuzzle,
  rotateSelected,
  selectPiece,
  undoMove,
} from './rules.js';

const GAME_ID = '045';
const STORAGE_KEY = gameStorageKey(GAME_ID);
const translate = createTranslator(GAME_TRANSLATIONS);

let state = null;
let cleared = new Set();
let cursor = { r: 0, c: 0 };
let hoverCell = null;
let deadEndNotice = false;

function t(key, params = {}) {
  return translate(settingsStore.getState().lang, key, params);
}

function persistProgress() {
  storage.writeJson(STORAGE_KEY, {
    version: 1,
    difficulty: state.difficulty,
    levelIndex: state.levelIndex,
    cleared: Array.from(cleared),
  });
}

function loadProgress() {
  const saved = storage.readJson(STORAGE_KEY, null);
  if (saved && typeof saved === 'object') {
    if (Array.isArray(saved.cleared)) {
      cleared = new Set(saved.cleared.filter((id) => typeof id === 'string'));
    }
    return {
      difficulty: VALID_DIFFICULTIES.includes(saved.difficulty) ? saved.difficulty : 'easy',
      levelIndex: Number.isInteger(saved.levelIndex) ? saved.levelIndex : 0,
    };
  }
  return { difficulty: 'easy', levelIndex: 0 };
}

function renderMiniSvg(pieceId) {
  const cells = getSelectedCells(state, pieceId);
  const color = PENTOMINOES[pieceId].color;
  let maxR = 0;
  let maxC = 0;
  for (const [r, c] of cells) {
    if (r > maxR) maxR = r;
    if (c > maxC) maxC = c;
  }
  const span = Math.max(maxR + 1, maxC + 1, 3);
  const padX = (span - (maxC + 1)) / 2;
  const padY = (span - (maxR + 1)) / 2;
  const rects = cells
    .map(
      ([r, c]) =>
        `<rect x="${(c + padX + 0.08).toFixed(2)}" y="${(r + padY + 0.08).toFixed(2)}" width="0.84" height="0.84" rx="0.16" fill="${color}" stroke="#0f172a" stroke-opacity="0.35" stroke-width="0.06" />`,
    )
    .join('');
  return `<svg class="pp-mini-svg" viewBox="0 0 ${span} ${span}" aria-hidden="true">${rects}</svg>`;
}

function computeCellSize(cols) {
  if (cols >= 14) return 22;
  if (cols >= 11) return 27;
  if (cols >= 9) return 32;
  if (cols >= 7) return 38;
  return 44;
}

function computePreviewSet() {
  if (!hoverCell || !state.selectedId || state.placements[state.selectedId] || state.status === 'won') {
    return { cells: new Set(), valid: false };
  }
  const footprint = getFootprintAt(state, state.selectedId, hoverCell.r, hoverCell.c);
  const valid = canPlacePiece(state, state.selectedId, hoverCell.r, hoverCell.c);
  const set = new Set(footprint.map(([r, c]) => `${r},${c}`));
  return { cells: set, valid };
}

function render(root) {
  const lang = settingsStore.getState().lang;
  const titleEl = document.getElementById('game-title');
  const subtitleEl = document.getElementById('game-subtitle');
  if (titleEl) titleEl.textContent = t('title');
  if (subtitleEl) subtitleEl.textContent = t('subtitle');
  document.title = `${t('title')} — Brain Games 100+`;

  if (state.status === 'won' && !cleared.has(state.puzzleId)) {
    cleared.add(state.puzzleId);
    persistProgress();
  }

  const group = getPuzzlesByDifficulty(state.difficulty);
  const dict = GAME_TRANSLATIONS[lang] || GAME_TRANSLATIONS.en;
  const covered = getCoveredCount(state);
  const placedCount = Object.keys(state.placements).length;
  const cellSize = computeCellSize(state.cols);
  const preview = computePreviewSet();

  let statusClass = 'pp-status';
  let statusText = t('statusPlaying');
  if (state.status === 'won') {
    statusClass += ' is-won';
    statusText = t('statusWon', { moves: state.moves });
  } else if (deadEndNotice) {
    statusClass += ' is-deadend';
    statusText = t('statusDeadEnd');
  }

  const cellsHtml = [];
  for (let r = 0; r < state.rows; r += 1) {
    for (let c = 0; c < state.cols; c += 1) {
      const val = state.grid[r][c];
      const key = `${r},${c}`;
      const isHole = val === '#';
      const isPlaced = val !== null && val !== '#';
      const isCursor = cursor.r === r && cursor.c === c;
      const inPreview = preview.cells.has(key);

      const classes = ['pp-cell'];
      if (isHole) classes.push('is-hole');
      if (isPlaced) classes.push('is-placed');
      if (isCursor && !isHole) classes.push('is-cursor');
      if (inPreview && !isHole) classes.push(preview.valid ? 'is-preview-ok' : 'is-preview-bad');

      const style = isPlaced ? `background:${PENTOMINOES[val].color};` : '';
      cellsHtml.push(
        `<button type="button" class="${classes.join(' ')}" data-r="${r}" data-c="${c}" ${isHole ? 'disabled tabindex="-1"' : ''} style="${style}" aria-label="Row ${r + 1} Col ${c + 1}${isPlaced ? ` ${val}` : ''}">${isPlaced ? val : ''}</button>`,
      );
    }
  }

  root.innerHTML = `
    <div class="pp-shell">
      <div class="pp-toolbar">
        <label>
          <span>${t('difficultyLabel')}</span>
          <select id="pp-difficulty" aria-label="${t('difficultyLabel')}">
            <option value="easy" ${state.difficulty === 'easy' ? 'selected' : ''}>${t('difficultyEasy')}</option>
            <option value="medium" ${state.difficulty === 'medium' ? 'selected' : ''}>${t('difficultyMedium')}</option>
            <option value="hard" ${state.difficulty === 'hard' ? 'selected' : ''}>${t('difficultyHard')}</option>
          </select>
        </label>
        <label>
          <span>${t('levelLabel')}</span>
          <select id="pp-level" aria-label="${t('levelLabel')}">
            ${group
              .map(
                (p, idx) =>
                  `<option value="${idx}" ${idx === state.levelIndex ? 'selected' : ''}>${idx + 1}. ${t(p.nameKey)}${cleared.has(p.id) ? ' ✓' : ''}</option>`,
              )
              .join('')}
          </select>
        </label>
        <button type="button" class="btn btn--secondary" id="pp-next">${t('nextLevel')}</button>
      </div>

      <div class="pp-stats">
        <span class="pp-stat-pill" id="pp-covered">${t('covered')}: ${covered}/${state.targetCount}</span>
        <span class="pp-stat-pill" id="pp-pieces">${t('piecesPlaced')}: ${placedCount}/${state.availablePieces.length}</span>
        <span class="pp-stat-pill" id="pp-moves">${t('moves')}: ${state.moves}</span>
        <span class="pp-stat-pill" id="pp-cleared">${t('cleared')}: ${cleared.size}/12</span>
      </div>

      <div class="${statusClass}" id="pp-status" role="status" aria-live="polite">${statusText}</div>

      <div class="pp-board-wrap ltr-board">
        <div id="pp-board" class="pp-board" style="grid-template-columns: repeat(${state.cols}, ${cellSize}px); --pp-cell-size: ${cellSize}px;" role="grid" aria-label="${t('boardAria')}">
          ${cellsHtml.join('')}
        </div>
      </div>

      <div class="pp-controls">
        <button type="button" class="btn btn--secondary" id="pp-rot-left">${t('rotateLeft')}</button>
        <button type="button" class="btn btn--secondary" id="pp-rot-right">${t('rotateRight')}</button>
        <button type="button" class="btn btn--secondary" id="pp-flip">${t('flip')}</button>
        <button type="button" class="btn btn--primary" id="pp-hint" ${state.status === 'won' ? 'disabled' : ''}>${t('hint')}</button>
        <button type="button" class="btn btn--secondary" id="pp-undo" ${state.history.length === 0 ? 'disabled' : ''}>${t('undo')}</button>
        <button type="button" class="btn btn--secondary" id="pp-reset">${t('reset')}</button>
      </div>

      <div class="pp-tray" role="group" aria-label="${t('trayTitle')}">
        ${state.availablePieces
          .map((id) => {
            const isSel = id === state.selectedId;
            const isPlaced = Boolean(state.placements[id]);
            const cls = `pp-piece-card${isSel ? ' is-selected' : ''}${isPlaced ? ' is-placed' : ''}`;
            return `<button type="button" class="${cls}" data-piece="${id}" aria-pressed="${isSel}" aria-label="${t('pieceAria', { id })}">
              ${renderMiniSvg(id)}
              <span>${id}${isPlaced ? ` · ${t('placedTag')}` : ''}</span>
            </button>`;
          })
          .join('')}
      </div>

      <details class="pp-rules">
        <summary>${t('rulesTitle')}</summary>
        <ul>
          ${dict.rulesList.map((line) => `<li>${line}</li>`).join('')}
        </ul>
      </details>
    </div>
  `;

  // Wire board interactions
  const boardEl = root.querySelector('#pp-board');
  boardEl.addEventListener('mouseleave', () => {
    if (hoverCell) {
      hoverCell = null;
      render(root);
    }
  });

  boardEl.querySelectorAll('.pp-cell:not(.is-hole)').forEach((btn) => {
    const r = Number(btn.getAttribute('data-r'));
    const c = Number(btn.getAttribute('data-c'));

    btn.addEventListener('mouseenter', () => {
      if (!hoverCell || hoverCell.r !== r || hoverCell.c !== c) {
        hoverCell = { r, c };
        render(root);
      }
    });

    btn.addEventListener('click', () => {
      cursor = { r, c };
      deadEndNotice = false;
      const existing = state.grid[r][c];
      if (existing && existing !== '#') {
        const res = removePiece(state, existing);
        if (res.ok) state = res.state;
      } else if (state.selectedId && !state.placements[state.selectedId]) {
        const res = placePiece(state, state.selectedId, r, c);
        if (res.ok) state = res.state;
      }
      render(root);
    });
  });

  root.querySelectorAll('[data-piece]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.getAttribute('data-piece');
      deadEndNotice = false;
      if (state.placements[id]) {
        const res = removePiece(state, id);
        if (res.ok) state = res.state;
      } else {
        state = selectPiece(state, id);
      }
      render(root);
    });
  });

  root.querySelector('#pp-difficulty').addEventListener('change', (e) => {
    deadEndNotice = false;
    hoverCell = null;
    cursor = { r: 0, c: 0 };
    state = createInitialState({ difficulty: e.target.value, levelIndex: 0 });
    persistProgress();
    render(root);
  });

  root.querySelector('#pp-level').addEventListener('change', (e) => {
    deadEndNotice = false;
    hoverCell = null;
    cursor = { r: 0, c: 0 };
    state = createInitialState({ difficulty: state.difficulty, levelIndex: Number(e.target.value) });
    persistProgress();
    render(root);
  });

  root.querySelector('#pp-next').addEventListener('click', () => {
    deadEndNotice = false;
    hoverCell = null;
    cursor = { r: 0, c: 0 };
    const grp = getPuzzlesByDifficulty(state.difficulty);
    state = createInitialState({ difficulty: state.difficulty, levelIndex: (state.levelIndex + 1) % grp.length });
    persistProgress();
    render(root);
  });

  root.querySelector('#pp-rot-left').addEventListener('click', () => {
    state = rotateSelected(state, -1);
    render(root);
  });

  root.querySelector('#pp-rot-right').addEventListener('click', () => {
    state = rotateSelected(state, 1);
    render(root);
  });

  root.querySelector('#pp-flip').addEventListener('click', () => {
    state = flipSelected(state);
    render(root);
  });

  root.querySelector('#pp-hint').addEventListener('click', () => {
    const res = applyHint(state);
    if (res.ok) {
      state = res.state;
      deadEndNotice = false;
    } else if (res.deadEnd) {
      deadEndNotice = true;
    }
    render(root);
  });

  root.querySelector('#pp-undo').addEventListener('click', () => {
    const res = undoMove(state);
    if (res.ok) {
      state = res.state;
      deadEndNotice = false;
    }
    render(root);
  });

  root.querySelector('#pp-reset').addEventListener('click', () => {
    deadEndNotice = false;
    hoverCell = null;
    cursor = { r: 0, c: 0 };
    state = restartCurrentPuzzle(state);
    render(root);
  });
}

function handleKeydown(e, root) {
  if (e.target && ['INPUT', 'SELECT', 'TEXTAREA'].includes(e.target.tagName)) return;
  const key = e.key;

  if (key === 'ArrowUp') {
    e.preventDefault();
    cursor = { r: Math.max(0, cursor.r - 1), c: cursor.c };
    hoverCell = { ...cursor };
    render(root);
  } else if (key === 'ArrowDown') {
    e.preventDefault();
    cursor = { r: Math.min(state.rows - 1, cursor.r + 1), c: cursor.c };
    hoverCell = { ...cursor };
    render(root);
  } else if (key === 'ArrowLeft') {
    e.preventDefault();
    cursor = { r: cursor.r, c: Math.max(0, cursor.c - 1) };
    hoverCell = { ...cursor };
    render(root);
  } else if (key === 'ArrowRight') {
    e.preventDefault();
    cursor = { r: cursor.r, c: Math.min(state.cols - 1, cursor.c + 1) };
    hoverCell = { ...cursor };
    render(root);
  } else if (key === 'Enter' || key === ' ') {
    if (document.activeElement && document.activeElement.tagName === 'BUTTON') return;
    e.preventDefault();
    const existing = state.grid[cursor.r][cursor.c];
    if (existing && existing !== '#') {
      const res = removePiece(state, existing);
      if (res.ok) state = res.state;
    } else if (state.selectedId && !state.placements[state.selectedId]) {
      const res = placePiece(state, state.selectedId, cursor.r, cursor.c);
      if (res.ok) state = res.state;
    }
    render(root);
  } else if (key === 'q' || key === 'Q') {
    state = rotateSelected(state, -1);
    render(root);
  } else if (key === 'e' || key === 'E' || key === 'r' || key === 'R') {
    state = rotateSelected(state, 1);
    render(root);
  } else if (key === 'f' || key === 'F') {
    state = flipSelected(state);
    render(root);
  } else if (key === 'z' || key === 'Z') {
    const res = undoMove(state);
    if (res.ok) {
      state = res.state;
      deadEndNotice = false;
    }
    render(root);
  }
}

function initPentomino() {
  const root = document.getElementById('pentomino-root');
  const saved = loadProgress();
  state = createInitialState(saved);

  document.addEventListener('keydown', (e) => handleKeydown(e, root));

  initSiteShell({
    rootPrefix: '../../',
    isGamePage: true,
    onLanguageChange: () => render(root),
  });

  render(root);
}

initPentomino();
