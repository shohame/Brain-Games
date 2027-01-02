import { initSiteShell } from '../../shared/js/shell.js';
import { settingsStore } from '../../shared/js/settings.js';
import { createTranslator } from '../../shared/js/i18n.js';
import { storage, gameStorageKey } from '../../shared/js/storage.js';
import { GAME_TRANSLATIONS } from './i18n.js';
import {
  PIECE_DEFS,
  VALID_DIFFICULTIES,
  applyHint,
  createInitialState,
  evaluateBoard,
  flipPiece,
  getPieceVertices,
  getPuzzlesByDifficulty,
  movePiece,
  nudgePiece,
  restartCurrentPuzzle,
  rotatePiece,
  selectPiece,
  undoMove,
} from './rules.js';

const GAME_ID = '044';
const STORAGE_KEY = gameStorageKey(GAME_ID);
const translate = createTranslator(GAME_TRANSLATIONS);
const SVG_NS = 'http://www.w3.org/2000/svg';
const PIECE_COLOR = new Map(PIECE_DEFS.map((p) => [p.id, p.color]));
const PIECE_FLIPPABLE = new Map(PIECE_DEFS.map((p) => [p.id, p.flippable]));

let state = null;
let cleared = new Set();
let dragState = null;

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

function computeViewBox(st) {
  const b = st.bounds;
  const cx = (b.minX + b.maxX) / 2;
  const width = Math.max(11.5, b.width + 4.4);
  const height = Math.max(10.4, b.height + 7.2);
  const minX = cx - width / 2;
  const minY = b.minY - 1.1;
  return { minX, minY, width, height };
}

function clientToSvg(svg, clientX, clientY) {
  const ctm = svg.getScreenCTM();
  if (ctm) {
    const pt = svg.createSVGPoint();
    pt.x = clientX;
    pt.y = clientY;
    const res = pt.matrixTransform(ctm.inverse());
    return { x: res.x, y: res.y };
  }
  const rect = svg.getBoundingClientRect();
  const vb = svg.viewBox.baseVal;
  return {
    x: vb.x + ((clientX - rect.left) / rect.width) * vb.width,
    y: vb.y + ((clientY - rect.top) / rect.height) * vb.height,
  };
}

function pointsAttr(verts) {
  return verts.map(([x, y]) => `${x.toFixed(3)},${y.toFixed(3)}`).join(' ');
}

function render(root) {
  const lang = settingsStore.getState().lang;
  const titleEl = document.getElementById('game-title');
  const subtitleEl = document.getElementById('game-subtitle');
  if (titleEl) titleEl.textContent = t('title');
  if (subtitleEl) subtitleEl.textContent = t('subtitle');
  document.title = `${t('title')} — Brain Games 100+`;

  const evalRes = evaluateBoard(state);
  if (evalRes.won && !cleared.has(state.puzzleId)) {
    cleared.add(state.puzzleId);
    persistProgress();
  }

  const group = getPuzzlesByDifficulty(state.difficulty);
  const selectedFlippable = Boolean(PIECE_FLIPPABLE.get(state.selectedId));
  const vb = computeViewBox(state);
  const dict = GAME_TRANSLATIONS[lang] || GAME_TRANSLATIONS.en;

  let statusClass = 'tg-status';
  let statusText = t('statusPlaying');
  if (evalRes.won) {
    statusClass += ' is-won';
    statusText = t('statusWon', { moves: state.moves });
  } else if (evalRes.overlapping.size > 0) {
    statusClass += ' is-overlap';
    statusText = t('statusOverlap');
  }

  root.innerHTML = `
    <div class="tg-shell">
      <div class="tg-toolbar">
        <label>
          <span>${t('difficultyLabel')}</span>
          <select id="tg-difficulty" aria-label="${t('difficultyLabel')}">
            <option value="easy" ${state.difficulty === 'easy' ? 'selected' : ''}>${t('difficultyEasy')}</option>
            <option value="medium" ${state.difficulty === 'medium' ? 'selected' : ''}>${t('difficultyMedium')}</option>
            <option value="hard" ${state.difficulty === 'hard' ? 'selected' : ''}>${t('difficultyHard')}</option>
          </select>
        </label>
        <label>
          <span>${t('levelLabel')}</span>
          <select id="tg-level" aria-label="${t('levelLabel')}">
            ${group
              .map(
                (p, idx) =>
                  `<option value="${idx}" ${idx === state.levelIndex ? 'selected' : ''}>${idx + 1}. ${t(p.nameKey)}${cleared.has(p.id) ? ' ✓' : ''}</option>`,
              )
              .join('')}
          </select>
        </label>
        <button type="button" class="btn btn--secondary" id="tg-next">${t('nextLevel')}</button>
      </div>

      <div class="tg-stats">
        <span class="tg-stat-pill" id="tg-coverage">${t('coverage')}: ${evalRes.coveragePct}%</span>
        <span class="tg-stat-pill" id="tg-placed">${t('placed')}: ${evalRes.insideCount}/7</span>
        <span class="tg-stat-pill" id="tg-moves">${t('moves')}: ${state.moves}</span>
        <span class="tg-stat-pill" id="tg-cleared">${t('cleared')}: ${cleared.size}/12</span>
      </div>

      <div class="${statusClass}" id="tg-status" role="status" aria-live="polite">${statusText}</div>

      <div class="tg-board-wrap ltr-board">
        <svg id="tg-svg" class="tg-svg" viewBox="${vb.minX} ${vb.minY} ${vb.width} ${vb.height}" role="img" aria-label="${t('boardAria')}"></svg>
      </div>

      <div class="tg-controls">
        <button type="button" class="btn btn--secondary" id="tg-rot-left">${t('rotateLeft')}</button>
        <button type="button" class="btn btn--secondary" id="tg-rot-right">${t('rotateRight')}</button>
        <button type="button" class="btn btn--secondary" id="tg-flip" ${selectedFlippable ? '' : 'disabled'} title="${selectedFlippable ? t('flip') : t('flipHintOnlyPg')}">${t('flip')}</button>
        <button type="button" class="btn btn--primary" id="tg-hint" ${state.status === 'won' ? 'disabled' : ''}>${t('hint')}</button>
        <button type="button" class="btn btn--secondary" id="tg-undo" ${state.history.length === 0 ? 'disabled' : ''}>${t('undo')}</button>
        <button type="button" class="btn btn--secondary" id="tg-reset">${t('reset')}</button>
      </div>

      <div class="tg-piece-bar" role="group" aria-label="${t('selectedPiece')}">
        ${PIECE_DEFS.map((def, i) => {
          const isSel = def.id === state.selectedId;
          const st = evalRes.pieceStatus[def.id];
          const cls = `tg-piece-btn${isSel ? ' is-selected' : ''}${st && st.fitsTarget && !st.hasOverlap ? ' is-fitted' : ''}`;
          return `<button type="button" class="${cls}" data-piece-select="${def.id}" aria-pressed="${isSel}">
            <span class="tg-swatch" style="background:${def.color}"></span>
            <span>${i + 1}. ${t(`piece_${def.id}`)}</span>
          </button>`;
        }).join('')}
      </div>

      <details class="tg-rules">
        <summary>${t('rulesTitle')}</summary>
        <ul>
          ${dict.rulesList.map((line) => `<li>${line}</li>`).join('')}
        </ul>
      </details>
    </div>
  `;

  // Populate SVG target silhouette & draggable pieces
  const svg = root.querySelector('#tg-svg');
  const silGroup = document.createElementNS(SVG_NS, 'g');
  silGroup.setAttribute('class', 'tg-silhouette-group');
  for (const sp of state.solution) {
    const poly = document.createElementNS(SVG_NS, 'polygon');
    poly.setAttribute('class', 'tg-silhouette-piece');
    poly.setAttribute('points', pointsAttr(getPieceVertices(sp)));
    silGroup.appendChild(poly);
  }
  svg.appendChild(silGroup);

  // Order pieces so selected piece renders last (on top)
  const ordered = state.pieces.slice().sort((a, b) => {
    if (a.id === state.selectedId) return 1;
    if (b.id === state.selectedId) return -1;
    return 0;
  });

  for (const piece of ordered) {
    const g = document.createElementNS(SVG_NS, 'g');
    const st = evalRes.pieceStatus[piece.id];
    const classes = ['tg-piece'];
    if (piece.id === state.selectedId) classes.push('is-selected');
    if (st && st.hasOverlap) classes.push('is-overlap');
    else if (st && st.fitsTarget) classes.push('is-fitted');
    g.setAttribute('class', classes.join(' '));
    g.setAttribute('data-piece', piece.id);
    g.setAttribute('tabindex', '0');
    g.setAttribute('role', 'button');
    g.setAttribute('aria-label', t(`piece_${piece.id}`));

    const poly = document.createElementNS(SVG_NS, 'polygon');
    poly.setAttribute('points', pointsAttr(getPieceVertices(piece)));
    poly.setAttribute('fill', PIECE_COLOR.get(piece.id));
    g.appendChild(poly);

    g.addEventListener('pointerdown', (e) => {
      if (state.status === 'won') return;
      e.preventDefault();
      const pt = clientToSvg(svg, e.clientX, e.clientY);
      const current = state.pieces.find((p) => p.id === piece.id);
      if (!current) return;
      dragState = {
        pieceId: piece.id,
        pointerId: e.pointerId,
        offsetX: current.x - pt.x,
        offsetY: current.y - pt.y,
        moved: false,
      };
      if (state.selectedId !== piece.id) {
        state = selectPiece(state, piece.id);
      }
      if (svg.setPointerCapture) {
        try {
          svg.setPointerCapture(e.pointerId);
        } catch {
          // Ignore synthetic pointer events
        }
      }
      svg.appendChild(g);
    });

    svg.appendChild(g);
  }

  svg.addEventListener('pointermove', (e) => {
    if (!dragState || e.pointerId !== dragState.pointerId) return;
    const pt = clientToSvg(svg, e.clientX, e.clientY);
    const nx = pt.x + dragState.offsetX;
    const ny = pt.y + dragState.offsetY;
    dragState.moved = true;
    const current = state.pieces.find((p) => p.id === dragState.pieceId);
    if (!current) return;
    const el = svg.querySelector(`[data-piece="${dragState.pieceId}"] polygon`);
    if (el) {
      el.setAttribute('points', pointsAttr(getPieceVertices({ ...current, x: nx, y: ny })));
    }
    dragState.lastX = nx;
    dragState.lastY = ny;
  });

  const finishDrag = (e) => {
    if (!dragState || e.pointerId !== dragState.pointerId) return;
    const active = dragState;
    dragState = null;
    if (active.moved && Number.isFinite(active.lastX) && Number.isFinite(active.lastY)) {
      state = movePiece(state, active.pieceId, active.lastX, active.lastY, { snap: true });
    } else {
      state = selectPiece(state, active.pieceId);
    }
    render(root);
  };

  svg.addEventListener('pointerup', finishDrag);
  svg.addEventListener('pointercancel', finishDrag);

  root.querySelector('#tg-difficulty').addEventListener('change', (e) => {
    state = createInitialState({ difficulty: e.target.value, levelIndex: 0 });
    persistProgress();
    render(root);
  });

  root.querySelector('#tg-level').addEventListener('change', (e) => {
    state = createInitialState({ difficulty: state.difficulty, levelIndex: Number(e.target.value) });
    persistProgress();
    render(root);
  });

  root.querySelector('#tg-next').addEventListener('click', () => {
    const grp = getPuzzlesByDifficulty(state.difficulty);
    const nextIdx = (state.levelIndex + 1) % grp.length;
    state = createInitialState({ difficulty: state.difficulty, levelIndex: nextIdx });
    persistProgress();
    render(root);
  });

  root.querySelector('#tg-rot-left').addEventListener('click', () => {
    state = rotatePiece(state, state.selectedId, -1);
    render(root);
  });

  root.querySelector('#tg-rot-right').addEventListener('click', () => {
    state = rotatePiece(state, state.selectedId, 1);
    render(root);
  });

  root.querySelector('#tg-flip').addEventListener('click', () => {
    state = flipPiece(state, state.selectedId);
    render(root);
  });

  root.querySelector('#tg-hint').addEventListener('click', () => {
    state = applyHint(state);
    render(root);
  });

  root.querySelector('#tg-undo').addEventListener('click', () => {
    state = undoMove(state);
    render(root);
  });

  root.querySelector('#tg-reset').addEventListener('click', () => {
    state = restartCurrentPuzzle(state);
    render(root);
  });

  root.querySelectorAll('[data-piece-select]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state = selectPiece(state, btn.getAttribute('data-piece-select'));
      render(root);
    });
  });
}

function handleKeydown(e, root) {
  if (e.target && ['INPUT', 'SELECT', 'TEXTAREA'].includes(e.target.tagName)) return;
  const key = e.key;
  if (key >= '1' && key <= '7') {
    const idx = Number(key) - 1;
    state = selectPiece(state, PIECE_DEFS[idx].id);
    render(root);
    return;
  }
  const step = e.shiftKey ? 0.25 : 0.5;
  if (key === 'ArrowUp') {
    e.preventDefault();
    state = nudgePiece(state, state.selectedId, 0, -step);
    render(root);
  } else if (key === 'ArrowDown') {
    e.preventDefault();
    state = nudgePiece(state, state.selectedId, 0, step);
    render(root);
  } else if (key === 'ArrowLeft') {
    e.preventDefault();
    state = nudgePiece(state, state.selectedId, -step, 0);
    render(root);
  } else if (key === 'ArrowRight') {
    e.preventDefault();
    state = nudgePiece(state, state.selectedId, step, 0);
    render(root);
  } else if (key === 'q' || key === 'Q') {
    state = rotatePiece(state, state.selectedId, -1);
    render(root);
  } else if (key === 'e' || key === 'E' || key === 'r' || key === 'R') {
    state = rotatePiece(state, state.selectedId, 1);
    render(root);
  } else if (key === 'f' || key === 'F') {
    state = flipPiece(state, state.selectedId);
    render(root);
  } else if (key === 'z' || key === 'Z') {
    state = undoMove(state);
    render(root);
  }
}

function initTangram() {
  const root = document.getElementById('tangram-root');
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

initTangram();
