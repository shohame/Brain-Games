/**
 * Game 045: Pentomino Packing — Pure polyomino engine & MRV exact-cover solver.
 * Zero DOM, timer, or storage dependencies.
 */

export const VALID_DIFFICULTIES = ['easy', 'medium', 'hard'];

export const PENTOMINOES = {
  F: { id: 'F', color: '#ef476f', cells: [[0, 1], [0, 2], [1, 0], [1, 1], [2, 1]] },
  I: { id: 'I', color: '#f77f00', cells: [[0, 0], [0, 1], [0, 2], [0, 3], [0, 4]] },
  L: { id: 'L', color: '#fcbf49', cells: [[0, 0], [1, 0], [2, 0], [3, 0], [3, 1]] },
  N: { id: 'N', color: '#06d6a0', cells: [[0, 1], [1, 1], [2, 0], [2, 1], [3, 0]] },
  P: { id: 'P', color: '#118ab2', cells: [[0, 0], [0, 1], [1, 0], [1, 1], [2, 0]] },
  T: { id: 'T', color: '#7b2cbf', cells: [[0, 0], [0, 1], [0, 2], [1, 1], [2, 1]] },
  U: { id: 'U', color: '#4361ee', cells: [[0, 0], [0, 2], [1, 0], [1, 1], [1, 2]] },
  V: { id: 'V', color: '#e63946', cells: [[0, 0], [1, 0], [2, 0], [2, 1], [2, 2]] },
  W: { id: 'W', color: '#2a9d8f', cells: [[0, 0], [1, 0], [1, 1], [2, 1], [2, 2]] },
  X: { id: 'X', color: '#d62828', cells: [[0, 1], [1, 0], [1, 1], [1, 2], [2, 1]] },
  Y: { id: 'Y', color: '#3a86ff', cells: [[0, 1], [1, 0], [1, 1], [2, 1], [3, 1]] },
  Z: { id: 'Z', color: '#8338ec', cells: [[0, 0], [0, 1], [1, 1], [2, 1], [2, 2]] },
};

export const ALL_PIECE_IDS = Object.keys(PENTOMINOES);

/**
 * Normalize cell coordinates so minR = 0 and minC = 0, sorted lexicographically.
 */
function normalizeCells(cells) {
  let minR = Infinity;
  let minC = Infinity;
  for (const [r, c] of cells) {
    if (r < minR) minR = r;
    if (c < minC) minC = c;
  }
  return cells
    .map(([r, c]) => [r - minR, c - minC])
    .sort((a, b) => (a[0] - b[0]) || (a[1] - b[1]));
}

/**
 * Transform a piece's base cells by `rot` (0..3 clockwise 90deg steps) and `flipped` (horizontal reflection).
 */
export function transformCells(cells, rot = 0, flipped = false) {
  const steps = ((rot % 4) + 4) % 4;
  let pts = cells.map(([r, c]) => (flipped ? [r, -c] : [r, c]));
  for (let s = 0; s < steps; s += 1) {
    pts = pts.map(([r, c]) => [c, -r]);
  }
  return normalizeCells(pts);
}

/**
 * Enumerate all distinct orientations of a pentomino `{ rot, flipped, cells }`.
 */
const ORIENTATION_CACHE = new Map();

export function getUniqueOrientations(pieceId) {
  if (ORIENTATION_CACHE.has(pieceId)) return ORIENTATION_CACHE.get(pieceId);
  const def = PENTOMINOES[pieceId];
  if (!def) throw new Error(`Unknown pentomino: ${pieceId}`);
  const seen = new Set();
  const result = [];
  for (const flipped of [false, true]) {
    for (let rot = 0; rot < 4; rot += 1) {
      const cells = transformCells(def.cells, rot, flipped);
      const key = cells.map(([r, c]) => `${r},${c}`).join(';');
      if (!seen.has(key)) {
        seen.add(key);
        result.push({ rot, flipped, cells });
      }
    }
  }
  ORIENTATION_CACHE.set(pieceId, result);
  return result;
}

/**
 * Parse ASCII board mask: '.' = playable target cell, '#' = blocked/hole cell.
 */
function parseMask(lines) {
  const rows = lines.length;
  const cols = lines[0].length;
  const mask = lines.map((line) => Array.from(line).map((ch) => ch === '.'));
  let targetCount = 0;
  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      if (mask[r][c]) targetCount += 1;
    }
  }
  return { rows, cols, mask, targetCount };
}

const RAW_PUZZLES = [
  // EASY (4 boards)
  {
    id: 'easy-1',
    difficulty: 'easy',
    nameKey: 'puzzle_easy_1',
    pieces: ['F', 'I', 'P', 'U'], // 20 cells (4x5)
    lines: [
      '.....',
      '.....',
      '.....',
      '.....',
    ],
  },
  {
    id: 'easy-2',
    difficulty: 'easy',
    nameKey: 'puzzle_easy_2',
    pieces: ['F', 'I', 'L', 'P', 'U'], // 25 cells (5x5)
    lines: [
      '.....',
      '.....',
      '.....',
      '.....',
      '.....',
    ],
  },
  {
    id: 'easy-3',
    difficulty: 'easy',
    nameKey: 'puzzle_easy_3',
    pieces: ['F', 'I', 'L', 'P', 'W'], // 25 cells (stepped arch)
    lines: [
      '#.....#',
      '.......',
      '.......',
      '#.....#',
      '###.###',
    ],
  },
  {
    id: 'easy-4',
    difficulty: 'easy',
    nameKey: 'puzzle_easy_4',
    pieces: ['F', 'I', 'L', 'N', 'P', 'T'], // 30 cells (5x6)
    lines: [
      '......',
      '......',
      '......',
      '......',
      '......',
    ],
  },

  // MEDIUM (4 boards: 7–9 pieces)
  {
    id: 'medium-1',
    difficulty: 'medium',
    nameKey: 'puzzle_medium_1',
    pieces: ['F', 'I', 'L', 'N', 'P', 'U', 'V'], // 35 cells (5x7)
    lines: [
      '.......',
      '.......',
      '.......',
      '.......',
      '.......',
    ],
  },
  {
    id: 'medium-2',
    difficulty: 'medium',
    nameKey: 'puzzle_medium_2',
    pieces: ['F', 'I', 'L', 'N', 'P', 'T', 'U', 'V'], // 40 cells (5x8)
    lines: [
      '........',
      '........',
      '........',
      '........',
      '........',
    ],
  },
  {
    id: 'medium-3',
    difficulty: 'medium',
    nameKey: 'puzzle_medium_3',
    pieces: ['F', 'L', 'N', 'P', 'T', 'U', 'V', 'Y'], // 40 cells (6x7 with 2 center holes)
    lines: [
      '.......',
      '.......',
      '...#...',
      '...#...',
      '.......',
      '.......',
    ],
  },
  {
    id: 'medium-4',
    difficulty: 'medium',
    nameKey: 'puzzle_medium_4',
    pieces: ['F', 'I', 'L', 'N', 'P', 'T', 'U', 'V', 'Y'], // 45 cells (5x9)
    lines: [
      '.........',
      '.........',
      '.........',
      '.........',
      '.........',
    ],
  },

  // HARD (4 classic 12-pentomino boards = 60 cells each)
  {
    id: 'hard-1',
    difficulty: 'hard',
    nameKey: 'puzzle_hard_1',
    pieces: ALL_PIECE_IDS, // 6x10 rectangle
    lines: [
      '..........',
      '..........',
      '..........',
      '..........',
      '..........',
      '..........',
    ],
  },
  {
    id: 'hard-2',
    difficulty: 'hard',
    nameKey: 'puzzle_hard_2',
    pieces: ALL_PIECE_IDS, // 5x12 rectangle
    lines: [
      '............',
      '............',
      '............',
      '............',
      '............',
    ],
  },
  {
    id: 'hard-3',
    difficulty: 'hard',
    nameKey: 'puzzle_hard_3',
    pieces: ALL_PIECE_IDS, // 4x15 rectangle
    lines: [
      '...............',
      '...............',
      '...............',
      '...............',
    ],
  },
  {
    id: 'hard-4',
    difficulty: 'hard',
    nameKey: 'puzzle_hard_4',
    pieces: ALL_PIECE_IDS, // 8x8 with 2x2 center hole (60 cells)
    lines: [
      '........',
      '........',
      '........',
      '...##...',
      '...##...',
      '........',
      '........',
      '........',
    ],
  },
];

export const PUZZLES = RAW_PUZZLES.map((rp) => ({
  id: rp.id,
  difficulty: rp.difficulty,
  nameKey: rp.nameKey,
  pieces: rp.pieces.slice(),
  ...parseMask(rp.lines),
}));

export function getPuzzlesByDifficulty(difficulty) {
  return PUZZLES.filter((p) => p.difficulty === difficulty);
}

/**
 * Create empty grid (null for playable open cell, '#' for blocked cell).
 */
function createEmptyGrid(mask) {
  return mask.map((row) => row.map((open) => (open ? null : '#')));
}

function cloneGrid(grid) {
  return grid.map((row) => row.slice());
}

function clonePlacements(placements) {
  const out = {};
  for (const [k, v] of Object.entries(placements)) {
    out[k] = { ...v, cells: v.cells.map(([r, c]) => [r, c]) };
  }
  return out;
}

function cloneOrientations(orientations) {
  const out = {};
  for (const [k, v] of Object.entries(orientations)) {
    out[k] = { ...v };
  }
  return out;
}

export function createInitialState(options = {}) {
  const difficulty = VALID_DIFFICULTIES.includes(options.difficulty) ? options.difficulty : 'easy';
  const group = getPuzzlesByDifficulty(difficulty);
  const rawIdx = Number.isInteger(options.levelIndex) ? options.levelIndex : 0;
  const levelIndex = ((rawIdx % group.length) + group.length) % group.length;
  const puzzle = group[levelIndex];

  const orientations = {};
  for (const id of puzzle.pieces) {
    orientations[id] = { rot: 0, flipped: false };
  }

  return {
    difficulty,
    levelIndex,
    puzzleId: puzzle.id,
    nameKey: puzzle.nameKey,
    rows: puzzle.rows,
    cols: puzzle.cols,
    mask: puzzle.mask.map((row) => row.slice()),
    targetCount: puzzle.targetCount,
    availablePieces: puzzle.pieces.slice(),
    grid: createEmptyGrid(puzzle.mask),
    placements: {}, // pieceId -> { anchorR, anchorC, rot, flipped, cells }
    orientations,
    selectedId: puzzle.pieces[0],
    history: [],
    status: 'playing', // 'playing' | 'won'
    moves: 0,
    hintsUsed: 0,
  };
}

export function getCoveredCount(state) {
  let count = 0;
  for (let r = 0; r < state.rows; r += 1) {
    for (let c = 0; c < state.cols; c += 1) {
      if (state.grid[r][c] && state.grid[r][c] !== '#') count += 1;
    }
  }
  return count;
}

export function getSelectedCells(state, pieceId = state.selectedId) {
  if (!pieceId || !PENTOMINOES[pieceId]) return [];
  const ori = state.orientations[pieceId] || { rot: 0, flipped: false };
  return transformCells(PENTOMINOES[pieceId].cells, ori.rot, ori.flipped);
}

/**
 * Compute world board coordinates if `pieceId` is anchored with its first cell (or top-left offset)
 * centered/offset at `(anchorR, anchorC)`.
 */
export function getFootprintAt(state, pieceId, anchorR, anchorC, rotOverride, flippedOverride) {
  if (!pieceId || !PENTOMINOES[pieceId]) return [];
  const ori = state.orientations[pieceId] || { rot: 0, flipped: false };
  const rot = rotOverride !== undefined ? rotOverride : ori.rot;
  const flipped = flippedOverride !== undefined ? flippedOverride : ori.flipped;
  const local = transformCells(PENTOMINOES[pieceId].cells, rot, flipped);
  // Shift so local[0] (top-most, left-most cell of the piece) lands on (anchorR, anchorC)
  const [offR, offC] = local[0];
  return local.map(([r, c]) => [anchorR + r - offR, anchorC + c - offC]);
}

export function canPlacePiece(state, pieceId, anchorR, anchorC, rotOverride, flippedOverride) {
  if (!state.availablePieces.includes(pieceId)) return false;
  if (state.placements[pieceId]) return false;
  const cells = getFootprintAt(state, pieceId, anchorR, anchorC, rotOverride, flippedOverride);
  if (cells.length !== 5) return false;
  for (const [r, c] of cells) {
    if (r < 0 || r >= state.rows || c < 0 || c >= state.cols) return false;
    if (state.grid[r][c] !== null) return false;
  }
  return true;
}

function pushHistory(state) {
  return [
    ...state.history.slice(-49),
    {
      grid: cloneGrid(state.grid),
      placements: clonePlacements(state.placements),
      orientations: cloneOrientations(state.orientations),
      selectedId: state.selectedId,
      moves: state.moves,
    },
  ];
}

function pickNextUnplaced(availablePieces, placements, fallbackId) {
  return availablePieces.find((id) => !placements[id]) || fallbackId;
}

export function selectPiece(state, pieceId) {
  if (!state.availablePieces.includes(pieceId)) return state;
  return { ...state, selectedId: pieceId };
}

export function rotateSelected(state, delta = 1) {
  const id = state.selectedId;
  if (!id || !state.orientations[id]) return state;
  const prev = state.orientations[id];
  const nextOri = cloneOrientations(state.orientations);
  nextOri[id] = { ...prev, rot: (((prev.rot + delta) % 4) + 4) % 4 };
  return { ...state, orientations: nextOri };
}

export function flipSelected(state) {
  const id = state.selectedId;
  if (!id || !state.orientations[id]) return state;
  const prev = state.orientations[id];
  const nextOri = cloneOrientations(state.orientations);
  nextOri[id] = { ...prev, flipped: !prev.flipped };
  return { ...state, orientations: nextOri };
}

export function placePiece(state, pieceId, anchorR, anchorC) {
  if (state.status === 'won') return { ok: false, state };
  if (!canPlacePiece(state, pieceId, anchorR, anchorC)) return { ok: false, state };

  const ori = state.orientations[pieceId] || { rot: 0, flipped: false };
  const cells = getFootprintAt(state, pieceId, anchorR, anchorC, ori.rot, ori.flipped);
  const nextGrid = cloneGrid(state.grid);
  for (const [r, c] of cells) {
    nextGrid[r][c] = pieceId;
  }

  const nextPlacements = clonePlacements(state.placements);
  nextPlacements[pieceId] = {
    anchorR,
    anchorC,
    rot: ori.rot,
    flipped: ori.flipped,
    cells,
  };

  const won = Object.keys(nextPlacements).length === state.availablePieces.length;
  const nextSelected = pickNextUnplaced(state.availablePieces, nextPlacements, pieceId);

  return {
    ok: true,
    state: {
      ...state,
      grid: nextGrid,
      placements: nextPlacements,
      selectedId: nextSelected,
      history: pushHistory(state),
      status: won ? 'won' : 'playing',
      moves: state.moves + 1,
    },
  };
}

export function removePiece(state, pieceId) {
  if (!state.placements[pieceId]) return { ok: false, state };
  const nextGrid = cloneGrid(state.grid);
  for (const [r, c] of state.placements[pieceId].cells) {
    nextGrid[r][c] = null;
  }
  const nextPlacements = clonePlacements(state.placements);
  const removed = nextPlacements[pieceId];
  delete nextPlacements[pieceId];

  const nextOri = cloneOrientations(state.orientations);
  nextOri[pieceId] = { rot: removed.rot, flipped: removed.flipped };

  return {
    ok: true,
    state: {
      ...state,
      grid: nextGrid,
      placements: nextPlacements,
      orientations: nextOri,
      selectedId: pieceId,
      history: pushHistory(state),
      status: 'playing',
      moves: state.moves + 1,
    },
  };
}

/**
 * Check that every connected component of empty (`null`) cells has size divisible by 5.
 * This is a necessary condition for any pentomino tiling and dramatically prunes dead branches.
 */
function hasValidEmptyComponents(grid, rows, cols) {
  const visited = new Uint8Array(rows * cols);
  const queue = new Int32Array(rows * cols);

  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      const idx = r * cols + c;
      if (grid[r][c] !== null || visited[idx]) continue;
      let head = 0;
      let tail = 0;
      queue[tail++] = idx;
      visited[idx] = 1;
      let count = 0;
      while (head < tail) {
        const cur = queue[head++];
        count += 1;
        const cr = (cur / cols) | 0;
        const cc = cur % cols;
        if (cr > 0 && grid[cr - 1][cc] === null && !visited[cur - cols]) {
          visited[cur - cols] = 1;
          queue[tail++] = cur - cols;
        }
        if (cr + 1 < rows && grid[cr + 1][cc] === null && !visited[cur + cols]) {
          visited[cur + cols] = 1;
          queue[tail++] = cur + cols;
        }
        if (cc > 0 && grid[cr][cc - 1] === null && !visited[cur - 1]) {
          visited[cur - 1] = 1;
          queue[tail++] = cur - 1;
        }
        if (cc + 1 < cols && grid[cr][cc + 1] === null && !visited[cur + 1]) {
          visited[cur + 1] = 1;
          queue[tail++] = cur + 1;
        }
      }
      if (count % 5 !== 0) return false;
    }
  }
  return true;
}

/**
 * Exact backtracking solver with MRV (first open cell in scan order) + mod-5 island pruning.
 * Returns an array of `{ pieceId, anchorR, anchorC, rot, flipped, cells }` for remaining pieces, or `null`.
 */
export function solvePentominoes(state, maxNodes = 80000) {
  const { rows, cols } = state;
  const grid = cloneGrid(state.grid);
  const remaining = state.availablePieces.filter((id) => !state.placements[id]);
  if (remaining.length === 0) return [];
  if (!hasValidEmptyComponents(grid, rows, cols)) return null;

  const used = new Set();
  const solution = [];
  let nodes = 0;

  // Precompute all orientations with cell[0] anchored at (0,0)
  const pieceOrients = new Map();
  for (const id of remaining) {
    pieceOrients.set(
      id,
      getUniqueOrientations(id).map((o) => {
        const [offR, offC] = o.cells[0];
        return {
          rot: o.rot,
          flipped: o.flipped,
          offsets: o.cells.map(([r, c]) => [r - offR, c - offC]),
        };
      }),
    );
  }

  function findFirstEmpty() {
    for (let r = 0; r < rows; r += 1) {
      for (let c = 0; c < cols; c += 1) {
        if (grid[r][c] === null) return [r, c];
      }
    }
    return null;
  }

  function backtrack() {
    nodes += 1;
    if (nodes > maxNodes) return false;

    const target = findFirstEmpty();
    if (!target) return true;
    const [tr, tc] = target;

    for (const id of remaining) {
      if (used.has(id)) continue;
      const orients = pieceOrients.get(id);
      for (const ori of orients) {
        let fits = true;
        for (let k = 0; k < 5; k += 1) {
          const nr = tr + ori.offsets[k][0];
          const nc = tc + ori.offsets[k][1];
          if (nr < 0 || nr >= rows || nc < 0 || nc >= cols || grid[nr][nc] !== null) {
            fits = false;
            break;
          }
        }
        if (!fits) continue;

        const cells = [];
        for (let k = 0; k < 5; k += 1) {
          const nr = tr + ori.offsets[k][0];
          const nc = tc + ori.offsets[k][1];
          grid[nr][nc] = id;
          cells.push([nr, nc]);
        }

        if (hasValidEmptyComponents(grid, rows, cols)) {
          used.add(id);
          solution.push({
            pieceId: id,
            anchorR: tr,
            anchorC: tc,
            rot: ori.rot,
            flipped: ori.flipped,
            cells,
          });
          if (backtrack()) return true;
          solution.pop();
          used.delete(id);
        }

        for (let k = 0; k < 5; k += 1) {
          grid[cells[k][0]][cells[k][1]] = null;
        }
      }
    }
    return false;
  }

  return backtrack() ? solution : null;
}

/**
 * Hint: solves from the current board state and places one valid next piece.
 * Returns `{ ok, state, deadEnd }`.
 */
export function applyHint(state) {
  if (state.status === 'won') return { ok: false, state, deadEnd: false };
  const sol = solvePentominoes(state, 100000);
  if (!sol || sol.length === 0) {
    return { ok: false, state, deadEnd: true };
  }
  const step = sol[0];
  const nextOri = cloneOrientations(state.orientations);
  nextOri[step.pieceId] = { rot: step.rot, flipped: step.flipped };

  const preState = { ...state, orientations: nextOri };
  const placed = placePiece(preState, step.pieceId, step.anchorR, step.anchorC);
  if (!placed.ok) return { ok: false, state, deadEnd: true };
  return {
    ok: true,
    deadEnd: false,
    state: {
      ...placed.state,
      hintsUsed: state.hintsUsed + 1,
    },
  };
}

export function undoMove(state) {
  if (!state.history.length) return { ok: false, state };
  const prev = state.history[state.history.length - 1];
  return {
    ok: true,
    state: {
      ...state,
      grid: cloneGrid(prev.grid),
      placements: clonePlacements(prev.placements),
      orientations: cloneOrientations(prev.orientations),
      selectedId: prev.selectedId,
      moves: prev.moves,
      history: state.history.slice(0, -1),
      status: 'playing',
    },
  };
}

export function restartCurrentPuzzle(state) {
  return createInitialState({
    difficulty: state.difficulty,
    levelIndex: state.levelIndex,
  });
}
