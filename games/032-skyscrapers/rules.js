import { createRng } from '../../shared/js/rng.js';

export const VALID_DIFFICULTIES = Object.freeze(['easy', 'medium', 'hard']);
export const DIFFICULTY_SIZE = Object.freeze({
  easy: 4,
  medium: 5,
  hard: 6,
});

function clone2D(grid) {
  return grid.map((row) => row.slice());
}

function cloneNotes(notes) {
  return notes.map((row) => row.map((cell) => cell.slice()));
}

function emptyGrid(size, fill = 0) {
  return Array.from({ length: size }, () => Array(size).fill(fill));
}

function emptyNotes(size) {
  return Array.from({ length: size }, () => Array.from({ length: size }, () => []));
}

export function countVisible(line) {
  let maxSeen = 0;
  let visible = 0;
  for (let i = 0; i < line.length; i += 1) {
    const h = line[i];
    if (h > maxSeen) {
      maxSeen = h;
      visible += 1;
    }
  }
  return visible;
}

function computeAllClues(solution) {
  const size = solution.length;
  const top = Array(size).fill(0);
  const bottom = Array(size).fill(0);
  const left = Array(size).fill(0);
  const right = Array(size).fill(0);

  for (let r = 0; r < size; r += 1) {
    const row = solution[r];
    left[r] = countVisible(row);
    right[r] = countVisible(row.slice().reverse());
  }
  for (let c = 0; c < size; c += 1) {
    const col = [];
    for (let r = 0; r < size; r += 1) col.push(solution[r][c]);
    top[c] = countVisible(col);
    bottom[c] = countVisible(col.slice().reverse());
  }

  return { top, bottom, left, right };
}

export function evaluateBoard(size, clues, grid) {
  const duplicateCells = new Set();
  let emptyCount = 0;

  for (let r = 0; r < size; r += 1) {
    const seen = new Map();
    for (let c = 0; c < size; c += 1) {
      const v = grid[r][c];
      if (v === 0) {
        emptyCount += 1;
      } else if (seen.has(v)) {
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
      if (v === 0) continue;
      if (seen.has(v)) {
        duplicateCells.add(`${r},${c}`);
        duplicateCells.add(`${seen.get(v)},${c}`);
      } else {
        seen.set(v, r);
      }
    }
  }

  const evalLine = (line, clue) => {
    if (!clue) return 'none';
    if (line.some((v) => v === 0)) return 'open';
    // Check distinctness before claiming ok
    if (new Set(line).size !== size) return 'err';
    return countVisible(line) === clue ? 'ok' : 'err';
  };

  const leftStatus = Array(size);
  const rightStatus = Array(size);
  const topStatus = Array(size);
  const bottomStatus = Array(size);

  for (let r = 0; r < size; r += 1) {
    const row = grid[r];
    leftStatus[r] = evalLine(row, clues.left[r]);
    rightStatus[r] = evalLine(row.slice().reverse(), clues.right[r]);
  }
  for (let c = 0; c < size; c += 1) {
    const col = [];
    for (let r = 0; r < size; r += 1) col.push(grid[r][c]);
    topStatus[c] = evalLine(col, clues.top[c]);
    bottomStatus[c] = evalLine(col.slice().reverse(), clues.bottom[c]);
  }

  const allClueStatuses = [...topStatus, ...bottomStatus, ...leftStatus, ...rightStatus];
  const hasClueError = allClueStatuses.some((s) => s === 'err');
  const allCluesOk = allClueStatuses.every((s) => s === 'none' || s === 'ok');
  const latinOk = duplicateCells.size === 0;
  const solved = emptyCount === 0 && latinOk && allCluesOk;

  return {
    emptyCount,
    duplicateCells,
    topStatus,
    bottomStatus,
    leftStatus,
    rightStatus,
    hasClueError,
    allCluesOk,
    latinOk,
    solved,
  };
}

// Cache permutations of 1..size with precomputed left/right visibility counts
const PERM_CACHE = new Map();
function getPermutations(size) {
  if (PERM_CACHE.has(size)) return PERM_CACHE.get(size);
  const result = [];
  const cur = [];
  const used = Array(size + 1).fill(false);

  function build() {
    if (cur.length === size) {
      const arr = cur.slice();
      result.push({
        arr,
        visFwd: countVisible(arr),
        visRev: countVisible(arr.slice().reverse()),
      });
      return;
    }
    for (let d = 1; d <= size; d += 1) {
      if (used[d]) continue;
      used[d] = true;
      cur.push(d);
      build();
      cur.pop();
      used[d] = false;
    }
  }
  build();
  PERM_CACHE.set(size, result);
  return result;
}

export function findSolutions(size, clues, givens = null, limit = 2) {
  const perms = getPermutations(size);
  const rowCands = Array.from({ length: size }, (_, r) =>
    perms.filter((p) => {
      if (clues.left[r] && p.visFwd !== clues.left[r]) return false;
      if (clues.right[r] && p.visRev !== clues.right[r]) return false;
      if (givens) {
        for (let c = 0; c < size; c += 1) {
          if (givens[r][c] > 0 && p.arr[c] !== givens[r][c]) return false;
        }
      }
      return true;
    }),
  );

  const colCandsInit = Array.from({ length: size }, (_, c) =>
    perms.filter((p) => {
      if (clues.top[c] && p.visFwd !== clues.top[c]) return false;
      if (clues.bottom[c] && p.visRev !== clues.bottom[c]) return false;
      if (givens) {
        for (let r = 0; r < size; r += 1) {
          if (givens[r][c] > 0 && p.arr[r] !== givens[r][c]) return false;
        }
      }
      return true;
    }),
  );

  for (let i = 0; i < size; i += 1) {
    if (rowCands[i].length === 0 || colCandsInit[i].length === 0) return [];
  }

  // Order rows by fewest candidates (MRV)
  const rowOrder = Array.from({ length: size }, (_, i) => i).sort(
    (a, b) => rowCands[a].length - rowCands[b].length,
  );

  const found = [];
  const placed = Array(size).fill(null);

  function dfs(depth, colCands) {
    if (found.length >= limit) return;
    if (depth === size) {
      found.push(placed.map((row) => row.slice()));
      return;
    }

    const r = rowOrder[depth];
    // Precompute allowed values per column at row r from remaining colCands
    const allowedMask = Array(size).fill(0);
    for (let c = 0; c < size; c += 1) {
      let mask = 0;
      for (const p of colCands[c]) mask |= 1 << p.arr[r];
      if (mask === 0) return;
      allowedMask[c] = mask;
    }

    for (const rp of rowCands[r]) {
      const arr = rp.arr;
      let ok = true;
      for (let c = 0; c < size; c += 1) {
        if ((allowedMask[c] & (1 << arr[c])) === 0) {
          ok = false;
          break;
        }
      }
      if (!ok) continue;

      // Filter column candidates compatible with arr[c] at row r
      const nextColCands = Array(size);
      for (let c = 0; c < size; c += 1) {
        const filtered = colCands[c].filter((cp) => cp.arr[r] === arr[c]);
        if (filtered.length === 0) {
          ok = false;
          break;
        }
        nextColCands[c] = filtered;
      }
      if (!ok) continue;

      placed[r] = arr;
      dfs(depth + 1, nextColCands);
      placed[r] = null;
      if (found.length >= limit) return;
    }
  }

  dfs(0, colCandsInit);
  return found;
}

export function countSolutions(size, clues, givens = null, limit = 2) {
  return findSolutions(size, clues, givens, limit).length;
}

function generateRandomLatinSquare(size, rng) {
  const grid = emptyGrid(size, 0);
  const colMask = Array(size).fill(0);
  const digits = Array.from({ length: size }, (_, i) => i + 1);

  function fill(idx) {
    if (idx === size * size) return true;
    const r = Math.floor(idx / size);
    const c = idx % size;
    let rowMask = 0;
    for (let cc = 0; cc < c; cc += 1) rowMask |= 1 << grid[r][cc];
    const used = rowMask | colMask[c];

    for (const d of rng.shuffle(digits)) {
      const bit = 1 << d;
      if (used & bit) continue;
      grid[r][c] = d;
      colMask[c] |= bit;
      if (fill(idx + 1)) return true;
      grid[r][c] = 0;
      colMask[c] &= ~bit;
    }
    return false;
  }

  fill(0);
  return grid;
}

export function generatePuzzle(difficulty = 'easy', rng = createRng(1)) {
  const diff = VALID_DIFFICULTIES.includes(difficulty) ? difficulty : 'easy';
  const size = DIFFICULTY_SIZE[diff];
  const givens = emptyGrid(size, 0);

  for (let attempt = 0; attempt < 80; attempt += 1) {
    const solution = generateRandomLatinSquare(size, rng);
    const clues = computeAllClues(solution);
    if (countSolutions(size, clues, givens, 2) !== 1) continue;

    // Prune edge clues while preserving uniqueness (more blanks on harder difficulties)
    const edges = [];
    for (let i = 0; i < size; i += 1) {
      edges.push(['top', i], ['bottom', i], ['left', i], ['right', i]);
    }
    const maxBlankRatio = diff === 'easy' ? 0.18 : diff === 'medium' ? 0.35 : 0.48;
    const maxBlanks = Math.floor(edges.length * maxBlankRatio);
    let blanks = 0;

    for (const [side, idx] of rng.shuffle(edges)) {
      if (blanks >= maxBlanks) break;
      const backup = clues[side][idx];
      clues[side][idx] = 0;
      if (countSolutions(size, clues, givens, 2) === 1) {
        blanks += 1;
      } else {
        clues[side][idx] = backup;
      }
    }

    return { difficulty: diff, size, clues, givens, solution };
  }

  throw new Error(`Failed to generate unique Skyscrapers puzzle for difficulty: ${diff}`);
}

export function createStateFromPuzzle(puzzle, options = {}) {
  const size = puzzle.size || puzzle.solution.length;
  const difficulty = VALID_DIFFICULTIES.includes(options.difficulty)
    ? options.difficulty
    : puzzle.difficulty || 'easy';
  const givens = puzzle.givens ? clone2D(puzzle.givens) : emptyGrid(size, 0);
  const grid = options.grid ? clone2D(options.grid) : clone2D(givens);
  const notes = options.notes ? cloneNotes(options.notes) : emptyNotes(size);
  const check = evaluateBoard(size, puzzle.clues, grid);

  return {
    difficulty,
    size,
    seed: options.seed ?? 'custom',
    clues: {
      top: puzzle.clues.top.slice(),
      bottom: puzzle.clues.bottom.slice(),
      left: puzzle.clues.left.slice(),
      right: puzzle.clues.right.slice(),
    },
    givens,
    grid,
    notes,
    solution: clone2D(puzzle.solution),
    history: [],
    status: check.solved ? 'won' : 'playing',
    hintsUsed: 0,
    moves: 0,
  };
}

export function createInitialState(options = {}) {
  const difficulty = VALID_DIFFICULTIES.includes(options.difficulty) ? options.difficulty : 'easy';
  const seed = options.seed ?? `skyscrapers-${difficulty}-1`;
  const puzzle = generatePuzzle(difficulty, createRng(seed));
  return createStateFromPuzzle(puzzle, { difficulty, seed });
}

export function setCellValue(state, r, c, value) {
  if (!state || state.status !== 'playing') {
    return { ok: false, state, reason: 'game_over' };
  }
  if (r < 0 || r >= state.size || c < 0 || c >= state.size) {
    return { ok: false, state, reason: 'out_of_bounds' };
  }
  if (state.givens[r][c] > 0) {
    return { ok: false, state, reason: 'given_cell' };
  }
  if (!Number.isInteger(value) || value < 0 || value > state.size) {
    return { ok: false, state, reason: 'invalid_value' };
  }
  if (state.grid[r][c] === value && state.notes[r][c].length === 0) {
    return { ok: true, state };
  }

  const nextGrid = clone2D(state.grid);
  const nextNotes = cloneNotes(state.notes);
  nextGrid[r][c] = value;
  nextNotes[r][c] = [];

  // Prune peer notes in the same row and column when placing a height
  if (value > 0) {
    for (let i = 0; i < state.size; i += 1) {
      nextNotes[r][i] = nextNotes[r][i].filter((d) => d !== value);
      nextNotes[i][c] = nextNotes[i][c].filter((d) => d !== value);
    }
  }

  const check = evaluateBoard(state.size, state.clues, nextGrid);
  return {
    ok: true,
    state: {
      ...state,
      grid: nextGrid,
      notes: nextNotes,
      history: [...state.history, { grid: clone2D(state.grid), notes: cloneNotes(state.notes) }],
      status: check.solved ? 'won' : 'playing',
      moves: state.moves + 1,
    },
  };
}

export function toggleNote(state, r, c, digit) {
  if (!state || state.status !== 'playing') {
    return { ok: false, state, reason: 'game_over' };
  }
  if (r < 0 || r >= state.size || c < 0 || c >= state.size) {
    return { ok: false, state, reason: 'out_of_bounds' };
  }
  if (state.givens[r][c] > 0 || state.grid[r][c] > 0) {
    return { ok: false, state, reason: 'cell_filled' };
  }
  if (!Number.isInteger(digit) || digit < 1 || digit > state.size) {
    return { ok: false, state, reason: 'invalid_digit' };
  }

  const nextNotes = cloneNotes(state.notes);
  const cell = nextNotes[r][c];
  if (cell.includes(digit)) {
    nextNotes[r][c] = cell.filter((d) => d !== digit);
  } else {
    nextNotes[r][c] = [...cell, digit].sort((a, b) => a - b);
  }

  return {
    ok: true,
    state: {
      ...state,
      notes: nextNotes,
      history: [...state.history, { grid: clone2D(state.grid), notes: cloneNotes(state.notes) }],
    },
  };
}

export function applyHint(state, preferredPos = null) {
  if (!state || state.status !== 'playing') {
    return { ok: false, state, reason: 'game_over' };
  }

  // Prefer currently selected incorrect/empty cell if provided
  if (preferredPos) {
    const [pr, pc] = preferredPos;
    if (
      pr >= 0 &&
      pr < state.size &&
      pc >= 0 &&
      pc < state.size &&
      state.givens[pr][pc] === 0 &&
      state.grid[pr][pc] !== state.solution[pr][pc]
    ) {
      const res = setCellValue(state, pr, pc, state.solution[pr][pc]);
      return { ...res, pos: [pr, pc], state: { ...res.state, hintsUsed: state.hintsUsed + 1 } };
    }
  }

  // Otherwise fix any wrong entry first, then fill first empty cell
  for (let r = 0; r < state.size; r += 1) {
    for (let c = 0; c < state.size; c += 1) {
      if (state.grid[r][c] > 0 && state.grid[r][c] !== state.solution[r][c]) {
        const res = setCellValue(state, r, c, state.solution[r][c]);
        return { ...res, pos: [r, c], state: { ...res.state, hintsUsed: state.hintsUsed + 1 } };
      }
    }
  }
  for (let r = 0; r < state.size; r += 1) {
    for (let c = 0; c < state.size; c += 1) {
      if (state.grid[r][c] === 0) {
        const res = setCellValue(state, r, c, state.solution[r][c]);
        return { ...res, pos: [r, c], state: { ...res.state, hintsUsed: state.hintsUsed + 1 } };
      }
    }
  }

  return { ok: false, state, reason: 'no_hint_needed' };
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
      grid: clone2D(prev.grid),
      notes: cloneNotes(prev.notes),
      history: state.history.slice(0, -1),
    },
  };
}

export function restartCurrentPuzzle(state) {
  return {
    ...state,
    grid: clone2D(state.givens),
    notes: emptyNotes(state.size),
    history: [],
    status: 'playing',
    hintsUsed: 0,
    moves: 0,
  };
}
