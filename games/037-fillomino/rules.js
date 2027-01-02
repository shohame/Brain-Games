import { createRng } from '../../shared/js/rng.js';

export const VALID_DIFFICULTIES = Object.freeze(['easy', 'medium', 'hard']);
export const DIFFICULTY_CONFIG = Object.freeze({
  easy: { size: 5, maxValue: 5 },
  medium: { size: 6, maxValue: 6 },
  hard: { size: 7, maxValue: 7 },
});

const DIRS = Object.freeze([
  [-1, 0],
  [1, 0],
  [0, -1],
  [0, 1],
]);

function clone2D(grid) {
  return grid.map((row) => row.slice());
}

function emptyGrid(size, fill = 0) {
  return Array.from({ length: size }, () => Array(size).fill(fill));
}

// Label connected components of equal non-zero values.
export function labelComponents(grid) {
  const size = grid.length;
  const label = emptyGrid(size, -1);
  const comps = [];
  for (let r = 0; r < size; r += 1) {
    for (let c = 0; c < size; c += 1) {
      if (grid[r][c] === 0 || label[r][c] !== -1) continue;
      const value = grid[r][c];
      const id = comps.length;
      const cells = [[r, c]];
      label[r][c] = id;
      for (let i = 0; i < cells.length; i += 1) {
        const [cr, cc] = cells[i];
        for (const [dr, dc] of DIRS) {
          const nr = cr + dr;
          const nc = cc + dc;
          if (nr < 0 || nr >= size || nc < 0 || nc >= size) continue;
          if (label[nr][nc] !== -1 || grid[nr][nc] !== value) continue;
          label[nr][nc] = id;
          cells.push([nr, nc]);
        }
      }
      comps.push({ id, value, cells });
    }
  }
  return { label, comps };
}

// An empty cell cannot join a growing v-region if it also borders a different v-cell outside the region
// whose component is already full (it would overflow). Cheap local check: any v-neighbor not in `seen`
// belonging to a run of v that already has >= v cells.
function touchesForeignComplete(grid, r, c, v, seen) {
  const size = grid.length;
  for (const [dr, dc] of DIRS) {
    const nr = r + dr;
    const nc = c + dc;
    if (nr < 0 || nr >= size || nc < 0 || nc >= size) continue;
    if (grid[nr][nc] !== v || seen.has(nr * size + nc)) continue;
    // Measure that foreign run (bounded by v).
    const stack = [[nr, nc]];
    const local = new Set([nr * size + nc]);
    while (stack.length && local.size < v) {
      const [ar, ac] = stack.pop();
      for (const [er, ec] of DIRS) {
        const br = ar + er;
        const bc = ac + ec;
        if (br < 0 || br >= size || bc < 0 || bc >= size) continue;
        const k = br * size + bc;
        if (local.has(k) || grid[br][bc] !== v) continue;
        local.add(k);
        stack.push([br, bc]);
      }
    }
    if (local.size >= v) return true;
  }
  return false;
}

// How many cells a component could reach by expanding through empty cells or same-value cells (capped at value).
function growthCapacity(grid, comp) {
  const size = grid.length;
  const v = comp.value;
  const seen = new Set(comp.cells.map(([r, c]) => r * size + c));
  const queue = comp.cells.slice();
  let count = seen.size;
  for (let i = 0; i < queue.length && count < v; i += 1) {
    const [r, c] = queue[i];
    for (const [dr, dc] of DIRS) {
      const nr = r + dr;
      const nc = c + dc;
      if (nr < 0 || nr >= size || nc < 0 || nc >= size) continue;
      const key = nr * size + nc;
      if (seen.has(key)) continue;
      const cell = grid[nr][nc];
      if (cell !== 0 && cell !== v) continue;
      if (cell === 0 && touchesForeignComplete(grid, nr, nc, v, seen)) continue;
      seen.add(key);
      queue.push([nr, nc]);
      count += 1;
      if (count >= v) break;
    }
  }
  return count;
}

export function evaluateBoard(grid) {
  const size = grid.length;
  const { label, comps } = labelComponents(grid);
  const overCells = new Set();
  const stuckCells = new Set();
  let emptyCount = 0;
  let completeRegions = 0;

  for (let r = 0; r < size; r += 1) {
    for (let c = 0; c < size; c += 1) if (grid[r][c] === 0) emptyCount += 1;
  }

  const compStatus = comps.map((comp) => {
    const n = comp.cells.length;
    if (n > comp.value) {
      comp.cells.forEach(([r, c]) => overCells.add(`${r},${c}`));
      return 'over';
    }
    if (n === comp.value) {
      completeRegions += 1;
      return 'complete';
    }
    if (growthCapacity(grid, comp) < comp.value) {
      comp.cells.forEach(([r, c]) => stuckCells.add(`${r},${c}`));
      return 'stuck';
    }
    return 'open';
  });

  const solved = emptyCount === 0 && compStatus.every((s) => s === 'complete');
  return { label, comps, compStatus, overCells, stuckCells, emptyCount, completeRegions, solved };
}

// Exact backtracking solver over cell values 1..maxValue with component-size and growth-capacity pruning.
// `nodeBudget` bounds the search; when exhausted, `findSolutions.lastExhausted` is set and the result is partial.
export function findSolutions(givens, maxValue, limit = 2, nodeBudget = Infinity) {
  const size = givens.length;
  const found = [];
  let nodes = 0;
  let exhausted = false;

  function feasible(grid) {
    const { label, comps } = labelComponents(grid);
    for (const comp of comps) {
      const n = comp.cells.length;
      if (n > comp.value) return null;
      if (n < comp.value && growthCapacity(grid, comp) < comp.value) return null;
    }
    return { label, comps };
  }

  function candidates(grid, info, r, c) {
    const list = [];
    for (let v = 1; v <= maxValue; v += 1) {
      const seenIds = new Set();
      let total = 1;
      for (const [dr, dc] of DIRS) {
        const nr = r + dr;
        const nc = c + dc;
        if (nr < 0 || nr >= size || nc < 0 || nc >= size) continue;
        if (grid[nr][nc] !== v) continue;
        const id = info.label[nr][nc];
        if (seenIds.has(id)) continue;
        seenIds.add(id);
        total += info.comps[id].cells.length;
      }
      if (total <= v) list.push(v);
    }
    return list;
  }

  function dfs(grid) {
    if (found.length >= limit || exhausted) return;
    nodes += 1;
    if (nodes > nodeBudget) {
      exhausted = true;
      return;
    }

    // Forced single-exit propagation: if an incomplete component has only 1 valid empty neighbor,
    // that neighbor MUST take the component's value.
    const forced = [];
    let info = null;
    while (true) {
      info = feasible(grid);
      if (!info) {
        for (const [fr, fc] of forced) grid[fr][fc] = 0;
        return;
      }
      let didForce = false;
      for (const comp of info.comps) {
        if (comp.cells.length >= comp.value) continue;
        const exits = [];
        const exitSeen = new Set();
        const compSet = new Set(comp.cells.map(([r, c]) => r * size + c));
        for (const [r, c] of comp.cells) {
          for (const [dr, dc] of DIRS) {
            const nr = r + dr;
            const nc = c + dc;
            if (nr < 0 || nr >= size || nc < 0 || nc >= size) continue;
            const k = nr * size + nc;
            if (grid[nr][nc] !== 0 || exitSeen.has(k)) continue;
            if (touchesForeignComplete(grid, nr, nc, comp.value, compSet)) continue;
            exitSeen.add(k);
            exits.push([nr, nc]);
          }
        }
        if (exits.length === 0) {
          for (const [fr, fc] of forced) grid[fr][fc] = 0;
          return;
        }
        if (exits.length === 1) {
          const [er, ec] = exits[0];
          grid[er][ec] = comp.value;
          forced.push([er, ec]);
          didForce = true;
          break;
        }
      }
      if (!didForce) break;
    }

    let best = null;
    let bestCands = null;
    for (let r = 0; r < size; r += 1) {
      for (let c = 0; c < size; c += 1) {
        if (grid[r][c] !== 0) continue;
        const cands = candidates(grid, info, r, c);
        if (cands.length === 0) {
          for (const [fr, fc] of forced) grid[fr][fc] = 0;
          return;
        }
        if (!bestCands || cands.length < bestCands.length) {
          best = [r, c];
          bestCands = cands;
          if (cands.length === 1) break;
        }
      }
      if (bestCands && bestCands.length === 1) break;
    }

    if (!best) {
      if (evaluateBoard(grid).solved) found.push(clone2D(grid));
      for (const [fr, fc] of forced) grid[fr][fc] = 0;
      return;
    }

    const [br, bc] = best;
    for (const v of bestCands) {
      grid[br][bc] = v;
      dfs(grid);
      grid[br][bc] = 0;
      if (found.length >= limit || exhausted) break;
    }
    for (const [fr, fc] of forced) grid[fr][fc] = 0;
  }

  dfs(clone2D(givens));
  findSolutions.lastExhausted = exhausted;
  return found;
}

export function countSolutions(givens, maxValue, limit = 2) {
  return findSolutions(givens, maxValue, limit).length;
}

// True only when the solver proves exactly one solution within the node budget.
export function isProvablyUnique(givens, maxValue, nodeBudget = 1500) {
  const sols = findSolutions(givens, maxValue, 2, nodeBudget);
  return sols.length === 1 && !findSolutions.lastExhausted;
}

function buildPartition(size, maxValue, rng) {
  const owner = emptyGrid(size, -1);
  const regions = [];
  const order = [];
  for (let r = 0; r < size; r += 1) for (let c = 0; c < size; c += 1) order.push([r, c]);
  const weights = [];
  for (let v = 1; v <= maxValue; v += 1) {
    const w = v === 1 ? 1 : v <= 4 ? 4 : 3;
    for (let i = 0; i < w; i += 1) weights.push(v);
  }

  for (const [sr, sc] of rng.shuffle(order)) {
    if (owner[sr][sc] !== -1) continue;
    const target = rng.pick(weights);
    const id = regions.length;
    const cells = [[sr, sc]];
    owner[sr][sc] = id;
    while (cells.length < target) {
      const frontier = [];
      for (const [r, c] of cells) {
        for (const [dr, dc] of DIRS) {
          const nr = r + dr;
          const nc = c + dc;
          if (nr < 0 || nr >= size || nc < 0 || nc >= size || owner[nr][nc] !== -1) continue;
          frontier.push([nr, nc]);
        }
      }
      if (frontier.length === 0) break;
      const [nr, nc] = rng.pick(frontier);
      owner[nr][nc] = id;
      cells.push([nr, nc]);
    }
    regions.push(cells);
  }

  // Repair: merge adjacent regions of equal size while the merged size stays within maxValue.
  for (let guard = 0; guard < 200; guard += 1) {
    let conflict = null;
    for (let r = 0; r < size && !conflict; r += 1) {
      for (let c = 0; c < size && !conflict; c += 1) {
        const a = owner[r][c];
        for (const [dr, dc] of [
          [1, 0],
          [0, 1],
        ]) {
          const nr = r + dr;
          const nc = c + dc;
          if (nr >= size || nc >= size) continue;
          const b = owner[nr][nc];
          if (a !== b && regions[a].length === regions[b].length) {
            conflict = [a, b];
            break;
          }
        }
      }
    }
    if (!conflict) break;
    const [a, b] = conflict;
    if (regions[a].length + regions[b].length > maxValue) return null;
    for (const [r, c] of regions[b]) owner[r][c] = a;
    regions[a] = regions[a].concat(regions[b]);
    regions[b] = [];
  }

  const solution = emptyGrid(size, 0);
  for (let r = 0; r < size; r += 1) {
    for (let c = 0; c < size; c += 1) solution[r][c] = regions[owner[r][c]].length;
  }
  return evaluateBoard(solution).solved ? solution : null;
}

export function generatePuzzle(difficulty = 'easy', rng = createRng(1)) {
  const diff = VALID_DIFFICULTIES.includes(difficulty) ? difficulty : 'easy';
  const { size, maxValue } = DIFFICULTY_CONFIG[diff];

  for (let attempt = 0; attempt < 300; attempt += 1) {
    const solution = buildPartition(size, maxValue, rng);
    if (!solution) continue;

    const givens = clone2D(solution);
    const coords = [];
    for (let r = 0; r < size; r += 1) for (let c = 0; c < size; c += 1) coords.push([r, c]);
    const ratio = diff === 'easy' ? 0.45 : diff === 'medium' ? 0.55 : 0.62;
    const maxRemove = Math.floor(size * size * ratio);
    let removed = 0;

    for (const [r, c] of rng.shuffle(coords)) {
      if (removed >= maxRemove) break;
      const backup = givens[r][c];
      givens[r][c] = 0;
      if (isProvablyUnique(givens, maxValue)) removed += 1;
      else givens[r][c] = backup;
    }

    return { difficulty: diff, size, maxValue, givens, solution };
  }

  throw new Error(`Failed to generate unique Fillomino puzzle for difficulty: ${diff}`);
}

export function createStateFromPuzzle(puzzle, options = {}) {
  const size = puzzle.givens.length;
  const difficulty = VALID_DIFFICULTIES.includes(options.difficulty)
    ? options.difficulty
    : puzzle.difficulty || 'easy';
  const maxValue = puzzle.maxValue || DIFFICULTY_CONFIG[difficulty].maxValue;
  const grid = options.grid ? clone2D(options.grid) : clone2D(puzzle.givens);
  return {
    difficulty,
    size,
    maxValue,
    seed: options.seed ?? 'custom',
    givens: clone2D(puzzle.givens),
    grid,
    solution: clone2D(puzzle.solution),
    history: [],
    status: evaluateBoard(grid).solved ? 'won' : 'playing',
    hintsUsed: 0,
    moves: 0,
  };
}

export function createInitialState(options = {}) {
  const difficulty = VALID_DIFFICULTIES.includes(options.difficulty) ? options.difficulty : 'easy';
  const seed = options.seed ?? `fillomino-${difficulty}-1`;
  const puzzle = generatePuzzle(difficulty, createRng(seed));
  return createStateFromPuzzle(puzzle, { difficulty, seed });
}

export function setCellValue(state, r, c, value) {
  if (!state || state.status !== 'playing') return { ok: false, state, reason: 'game_over' };
  if (r < 0 || r >= state.size || c < 0 || c >= state.size) {
    return { ok: false, state, reason: 'out_of_bounds' };
  }
  if (state.givens[r][c] !== 0) return { ok: false, state, reason: 'given_cell' };
  if (!Number.isInteger(value) || value < 0 || value > state.maxValue) {
    return { ok: false, state, reason: 'invalid_value' };
  }
  if (state.grid[r][c] === value) return { ok: true, state };

  const nextGrid = clone2D(state.grid);
  nextGrid[r][c] = value;
  return {
    ok: true,
    state: {
      ...state,
      grid: nextGrid,
      history: [...state.history, clone2D(state.grid)],
      status: evaluateBoard(nextGrid).solved ? 'won' : 'playing',
      moves: state.moves + 1,
    },
  };
}

export function applyHint(state, preferredPos = null) {
  if (!state || state.status !== 'playing') return { ok: false, state, reason: 'game_over' };
  const wrongOrEmpty = (r, c) => state.givens[r][c] === 0 && state.grid[r][c] !== state.solution[r][c];

  const candidates = [];
  if (preferredPos && wrongOrEmpty(preferredPos[0], preferredPos[1])) candidates.push(preferredPos);
  for (let r = 0; r < state.size; r += 1) {
    for (let c = 0; c < state.size; c += 1) {
      if (state.grid[r][c] !== 0 && wrongOrEmpty(r, c)) candidates.push([r, c]);
    }
  }
  for (let r = 0; r < state.size; r += 1) {
    for (let c = 0; c < state.size; c += 1) {
      if (state.grid[r][c] === 0 && wrongOrEmpty(r, c)) candidates.push([r, c]);
    }
  }
  if (candidates.length === 0) return { ok: false, state, reason: 'no_hint_needed' };

  const [r, c] = candidates[0];
  const res = setCellValue(state, r, c, state.solution[r][c]);
  return { ...res, pos: [r, c], state: { ...res.state, hintsUsed: state.hintsUsed + 1 } };
}

export function undoMove(state) {
  if (!state || state.history.length === 0 || state.status === 'won') {
    return { ok: false, state, reason: 'nothing_to_undo' };
  }
  return {
    ok: true,
    state: {
      ...state,
      grid: clone2D(state.history[state.history.length - 1]),
      history: state.history.slice(0, -1),
    },
  };
}

export function restartCurrentPuzzle(state) {
  return {
    ...state,
    grid: clone2D(state.givens),
    history: [],
    status: 'playing',
    hintsUsed: 0,
    moves: 0,
  };
}
