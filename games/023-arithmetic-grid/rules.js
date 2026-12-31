import { createRng } from '../../shared/js/rng.js';

export const VALID_DIFFICULTIES = Object.freeze(['easy', 'medium', 'hard']);
export const DIFFICULTY_SIZE = Object.freeze({
  easy: 4,
  medium: 5,
  hard: 6,
});

const ORTHO_DIRS = Object.freeze([
  [-1, 0],
  [1, 0],
  [0, -1],
  [0, 1],
]);

function cloneGrid(grid) {
  return grid.map((row) => row.slice());
}

function cloneNotes(notes) {
  return notes.map((row) => row.map((cell) => cell.slice()));
}

function emptyNotes(size) {
  return Array.from({ length: size }, () => Array.from({ length: size }, () => []));
}

export function evaluateCage(cage, values) {
  if (values.length !== cage.cells.length) return false;
  if (cage.op === '=') return values[0] === cage.target;
  if (cage.op === '+') return values.reduce((a, b) => a + b, 0) === cage.target;
  if (cage.op === '*') return values.reduce((a, b) => a * b, 1) === cage.target;
  if (cage.op === '-') return values.length === 2 && Math.abs(values[0] - values[1]) === cage.target;
  if (cage.op === '/') {
    if (values.length !== 2) return false;
    const hi = Math.max(values[0], values[1]);
    const lo = Math.min(values[0], values[1]);
    return lo > 0 && hi % lo === 0 && hi / lo === cage.target;
  }
  return false;
}

function isCagePartiallyFeasible(cage, grid, size) {
  const filled = [];
  let empty = 0;
  for (const [r, c] of cage.cells) {
    const v = grid[r][c];
    if (v === 0) empty += 1;
    else filled.push(v);
  }
  if (empty === 0) return evaluateCage(cage, filled);
  if (filled.length === 0) return true;

  if (cage.op === '+') {
    const sum = filled.reduce((a, b) => a + b, 0);
    return sum + empty <= cage.target && sum + empty * size >= cage.target;
  }
  if (cage.op === '*') {
    const prod = filled.reduce((a, b) => a * b, 1);
    if (cage.target % prod !== 0) return false;
    const rem = cage.target / prod;
    return rem <= size ** empty;
  }
  if (cage.op === '-') {
    // 2 cells, 1 filled
    const a = filled[0];
    return a + cage.target <= size || a - cage.target >= 1;
  }
  if (cage.op === '/') {
    const a = filled[0];
    return (a * cage.target <= size) || (a % cage.target === 0 && a / cage.target >= 1);
  }
  return true;
}

export function buildCellCageMap(size, cages) {
  const map = Array.from({ length: size }, () => Array(size).fill(-1));
  for (const cage of cages) {
    for (const [r, c] of cage.cells) {
      map[r][c] = cage.id;
    }
  }
  return map;
}

export function findSolutions(puzzle, limit = 2) {
  const { size, cages } = puzzle;
  const cellCage = puzzle.cellCage || buildCellCageMap(size, cages);
  const grid = Array.from({ length: size }, () => Array(size).fill(0));
  const rowMask = new Int32Array(size);
  const colMask = new Int32Array(size);
  const found = [];

  function dfs(filledCount) {
    if (found.length >= limit) return;
    if (filledCount === size * size) {
      found.push(cloneGrid(grid));
      return;
    }

    // MRV over empty cells considering Latin square + cage feasibility
    let bestR = -1;
    let bestC = -1;
    let bestCands = null;

    for (let r = 0; r < size; r += 1) {
      for (let c = 0; c < size; c += 1) {
        if (grid[r][c] !== 0) continue;
        const used = rowMask[r] | colMask[c];
        const cage = cages[cellCage[r][c]];
        const cands = [];
        for (let d = 1; d <= size; d += 1) {
          if (used & (1 << d)) continue;
          grid[r][c] = d;
          if (isCagePartiallyFeasible(cage, grid, size)) {
            cands.push(d);
          }
          grid[r][c] = 0;
        }
        if (cands.length === 0) return;
        if (!bestCands || cands.length < bestCands.length) {
          bestCands = cands;
          bestR = r;
          bestC = c;
          if (cands.length === 1) break;
        }
      }
      if (bestCands && bestCands.length === 1) break;
    }

    for (const d of bestCands) {
      const bit = 1 << d;
      grid[bestR][bestC] = d;
      rowMask[bestR] |= bit;
      colMask[bestC] |= bit;
      dfs(filledCount + 1);
      grid[bestR][bestC] = 0;
      rowMask[bestR] &= ~bit;
      colMask[bestC] &= ~bit;
      if (found.length >= limit) return;
    }
  }

  dfs(0);
  return found;
}

export function countSolutions(puzzle, limit = 2) {
  return findSolutions(puzzle, limit).length;
}

function generateLatinSquare(size, rng) {
  // Start with cyclic Latin square, then permute rows, columns, and digit symbols uniformly
  const base = Array.from({ length: size }, (_, r) =>
    Array.from({ length: size }, (__, c) => ((r + c) % size) + 1),
  );
  const rowPerm = rng.shuffle(Array.from({ length: size }, (_, i) => i));
  const colPerm = rng.shuffle(Array.from({ length: size }, (_, i) => i));
  const symPerm = rng.shuffle(Array.from({ length: size }, (_, i) => i + 1));

  return rowPerm.map((r) => colPerm.map((c) => symPerm[base[r][c] - 1]));
}

function makeCageClue(id, cells, solution, rng) {
  const sorted = cells
    .slice()
    .sort((a, b) => (a[0] !== b[0] ? a[0] - b[0] : a[1] - b[1]));
  const vals = sorted.map(([r, c]) => solution[r][c]);

  if (sorted.length === 1) {
    return { id, cells: sorted, op: '=', target: vals[0] };
  }

  if (sorted.length === 2) {
    const [a, b] = vals;
    const hi = Math.max(a, b);
    const lo = Math.min(a, b);
    const ops = ['+', '-', '*'];
    if (hi % lo === 0 && hi / lo >= 2) {
      ops.push('/', '/'); // Favor division when exact quotient >= 2 for variety
    }
    const op = rng.pick(ops);
    const target =
      op === '+' ? a + b : op === '*' ? a * b : op === '-' ? hi - lo : hi / lo;
    return { id, cells: sorted, op, target };
  }

  const op = rng.next() < 0.55 ? '+' : '*';
  const target = op === '+' ? vals.reduce((x, y) => x + y, 0) : vals.reduce((x, y) => x * y, 1);
  return { id, cells: sorted, op, target };
}

function partitionIntoCages(size, solution, rng) {
  const visited = Array.from({ length: size }, () => Array(size).fill(false));
  const cages = [];
  const allCells = [];
  for (let r = 0; r < size; r += 1) {
    for (let c = 0; c < size; c += 1) allCells.push([r, c]);
  }
  const order = rng.shuffle(allCells);

  for (const [sr, sc] of order) {
    if (visited[sr][sc]) continue;
    const roll = rng.next();
    const targetLen = roll < 0.14 ? 1 : roll < 0.68 ? 2 : 3;
    const cells = [[sr, sc]];
    visited[sr][sc] = true;

    while (cells.length < targetLen) {
      const frontier = [];
      for (const [r, c] of cells) {
        for (const [dr, dc] of ORTHO_DIRS) {
          const nr = r + dr;
          const nc = c + dc;
          if (nr >= 0 && nr < size && nc >= 0 && nc < size && !visited[nr][nc]) {
            frontier.push([nr, nc]);
          }
        }
      }
      if (frontier.length === 0) break;
      const [nr, nc] = rng.pick(frontier);
      visited[nr][nc] = true;
      cells.push([nr, nc]);
    }

    cages.push(makeCageClue(cages.length, cells, solution, rng));
  }

  return cages;
}

export function generatePuzzle(difficulty = 'medium', rng = createRng(1)) {
  const diff = VALID_DIFFICULTIES.includes(difficulty) ? difficulty : 'medium';
  const size = DIFFICULTY_SIZE[diff];
  const solution = generateLatinSquare(size, rng);
  let cages = partitionIntoCages(size, solution, rng);

  // Repair ambiguities by splitting one cell off a cage containing a differing cell between 2 solutions!
  for (let step = 0; step < size * size; step += 1) {
    const cellCage = buildCellCageMap(size, cages);
    const puzzle = { difficulty: diff, size, cages, cellCage, solution };
    const sols = findSolutions(puzzle, 2);
    if (sols.length === 1) {
      return puzzle;
    }
    if (sols.length < 2) break;

    const diffCells = [];
    for (let r = 0; r < size; r += 1) {
      for (let c = 0; c < size; c += 1) {
        if (sols[0][r][c] !== sols[1][r][c]) diffCells.push([r, c]);
      }
    }
    if (diffCells.length === 0) break;

    const [dr, dc] = rng.pick(diffCells);
    const cid = cellCage[dr][dc];
    const orig = cages[cid];
    if (orig.cells.length > 1) {
      const remaining = orig.cells.filter(([rr, cc]) => rr !== dr || cc !== dc);
      // Ensure remaining cells stay connected; if 3-cell line split at middle, split into 3 singles
      const isConnected =
        remaining.length === 1 ||
        Math.abs(remaining[0][0] - remaining[1][0]) + Math.abs(remaining[0][1] - remaining[1][1]) === 1;
      const nextCages = cages.filter((cg) => cg.id !== cid);
      if (isConnected) {
        nextCages.push(makeCageClue(0, remaining, solution, rng));
        nextCages.push(makeCageClue(0, [[dr, dc]], solution, rng));
      } else {
        for (const cell of orig.cells) {
          nextCages.push(makeCageClue(0, [cell], solution, rng));
        }
      }
      cages = nextCages.map((cg, idx) => ({ ...cg, id: idx }));
    }
  }

  // Final guaranteed unique state if all cells separated
  const cellCage = buildCellCageMap(size, cages);
  return { difficulty: diff, size, cages, cellCage, solution };
}

export function getBoardStatus(size, cages, grid) {
  const duplicateCells = new Set();
  const cageErrorCells = new Set();

  for (let r = 0; r < size; r += 1) {
    const seen = new Map();
    for (let c = 0; c < size; c += 1) {
      const v = grid[r][c];
      if (!v) continue;
      if (seen.has(v)) {
        duplicateCells.add(`${r},${c}`);
        duplicateCells.add(`${r},${seen.get(v)}`);
      } else {
        seen.set(v, c);
      }
    }
  }

  for (let c = 0; c < size; c += 1) {
    const seen = new Map();
    for (let r = 0; r < size; r += 1) {
      const v = grid[r][c];
      if (!v) continue;
      if (seen.has(v)) {
        duplicateCells.add(`${r},${c}`);
        duplicateCells.add(`${seen.get(v)},${c}`);
      } else {
        seen.set(v, r);
      }
    }
  }

  let allFilled = true;
  for (const cage of cages) {
    const vals = [];
    for (const [r, c] of cage.cells) {
      const v = grid[r][c];
      if (v === 0) allFilled = false;
      else vals.push(v);
    }
    if (vals.length === cage.cells.length && !evaluateCage(cage, vals)) {
      for (const [r, c] of cage.cells) cageErrorCells.add(`${r},${c}`);
    }
  }

  const conflictCells = new Set([...duplicateCells, ...cageErrorCells]);
  const solved = allFilled && conflictCells.size === 0;
  return { duplicateCells, cageErrorCells, conflictCells, solved };
}

export function createStateFromPuzzle(puzzle, options = {}) {
  const grid = options.grid
    ? cloneGrid(options.grid)
    : Array.from({ length: puzzle.size }, () => Array(puzzle.size).fill(0));
  const cellCage = puzzle.cellCage || buildCellCageMap(puzzle.size, puzzle.cages);
  const check = getBoardStatus(puzzle.size, puzzle.cages, grid);

  return {
    difficulty: puzzle.difficulty || 'medium',
    size: puzzle.size,
    seed: options.seed ?? 'custom',
    cages: puzzle.cages,
    cellCage,
    grid,
    solution: cloneGrid(puzzle.solution),
    notes: emptyNotes(puzzle.size),
    history: [],
    status: check.solved ? 'won' : 'playing',
    hintsUsed: 0,
    moves: 0,
  };
}

export function createInitialState(options = {}) {
  const difficulty = VALID_DIFFICULTIES.includes(options.difficulty) ? options.difficulty : 'medium';
  const seed = options.seed ?? `arith-${difficulty}-1`;
  const puzzle = generatePuzzle(difficulty, createRng(seed));
  return createStateFromPuzzle(puzzle, { seed });
}

export function setCellValue(state, r, c, digit) {
  if (!state || state.status !== 'playing') {
    return { ok: false, state, reason: 'game_over' };
  }
  if (r < 0 || r >= state.size || c < 0 || c >= state.size) {
    return { ok: false, state, reason: 'out_of_bounds' };
  }
  if (!Number.isInteger(digit) || digit < 0 || digit > state.size) {
    return { ok: false, state, reason: 'invalid_digit' };
  }
  if (state.grid[r][c] === digit) {
    return { ok: true, state };
  }

  const nextGrid = cloneGrid(state.grid);
  const nextNotes = cloneNotes(state.notes);
  nextGrid[r][c] = digit;
  if (digit > 0) nextNotes[r][c] = [];

  const check = getBoardStatus(state.size, state.cages, nextGrid);
  return {
    ok: true,
    state: {
      ...state,
      grid: nextGrid,
      notes: nextNotes,
      history: [...state.history, { grid: cloneGrid(state.grid), notes: cloneNotes(state.notes) }],
      status: check.solved ? 'won' : 'playing',
      moves: state.moves + 1,
    },
  };
}

export function toggleCellNote(state, r, c, digit) {
  if (!state || state.status !== 'playing') {
    return { ok: false, state, reason: 'game_over' };
  }
  if (r < 0 || r >= state.size || c < 0 || c >= state.size) {
    return { ok: false, state, reason: 'out_of_bounds' };
  }
  if (!Number.isInteger(digit) || digit < 1 || digit > state.size) {
    return { ok: false, state, reason: 'invalid_digit' };
  }
  if (state.grid[r][c] !== 0) {
    return { ok: false, state, reason: 'cell_filled' };
  }

  const nextNotes = cloneNotes(state.notes);
  const cur = nextNotes[r][c];
  nextNotes[r][c] = cur.includes(digit)
    ? cur.filter((d) => d !== digit)
    : [...cur, digit].sort((a, b) => a - b);

  return {
    ok: true,
    state: {
      ...state,
      notes: nextNotes,
      history: [...state.history, { grid: cloneGrid(state.grid), notes: cloneNotes(state.notes) }],
    },
  };
}

export function applyHint(state, preferredPos = null) {
  if (!state || state.status !== 'playing') {
    return { ok: false, state, reason: 'game_over' };
  }

  let target = null;
  if (preferredPos) {
    const [pr, pc] = preferredPos;
    if (
      pr >= 0 &&
      pr < state.size &&
      pc >= 0 &&
      pc < state.size &&
      state.grid[pr][pc] !== state.solution[pr][pc]
    ) {
      target = [pr, pc];
    }
  }

  if (!target) {
    for (let r = 0; r < state.size && !target; r += 1) {
      for (let c = 0; c < state.size; c += 1) {
        if (state.grid[r][c] === 0) {
          target = [r, c];
          break;
        }
      }
    }
  }
  if (!target) {
    for (let r = 0; r < state.size && !target; r += 1) {
      for (let c = 0; c < state.size; c += 1) {
        if (state.grid[r][c] !== state.solution[r][c]) {
          target = [r, c];
          break;
        }
      }
    }
  }

  if (!target) return { ok: false, state, reason: 'no_hint_needed' };
  const [tr, tc] = target;
  const digit = state.solution[tr][tc];
  const res = setCellValue(state, tr, tc, digit);
  if (!res.ok) return res;
  return {
    ok: true,
    pos: [tr, tc],
    digit,
    state: {
      ...res.state,
      hintsUsed: state.hintsUsed + 1,
    },
  };
}

export function undoMove(state) {
  if (!state || state.history.length === 0 || state.status === 'won') {
    return { ok: false, state, reason: 'nothing_to_undo' };
  }
  const prev = state.history[state.history.length - 1];
  return {
    ok: true,
    state: {
      ...state,
      grid: cloneGrid(prev.grid),
      notes: cloneNotes(prev.notes),
      history: state.history.slice(0, -1),
    },
  };
}

export function restartCurrentPuzzle(state) {
  return {
    ...state,
    grid: Array.from({ length: state.size }, () => Array(state.size).fill(0)),
    notes: emptyNotes(state.size),
    history: [],
    status: 'playing',
    hintsUsed: 0,
    moves: 0,
  };
}
