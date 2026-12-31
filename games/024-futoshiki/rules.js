import { createRng } from '../../shared/js/rng.js';

export const VALID_DIFFICULTIES = Object.freeze(['easy', 'medium', 'hard']);
export const DIFFICULTY_SIZE = Object.freeze({
  easy: 4,
  medium: 5,
  hard: 6,
});

function cloneGrid(grid) {
  return grid.map((row) => row.slice());
}

function cloneNotes(notes) {
  return notes.map((row) => row.map((cell) => cell.slice()));
}

function emptyNotes(size) {
  return Array.from({ length: size }, () => Array.from({ length: size }, () => []));
}

function emptySigns(rows, cols) {
  return Array.from({ length: rows }, () => Array(cols).fill(''));
}

function satisfiesSign(a, b, sign) {
  if (!sign || a === 0 || b === 0) return true;
  return sign === '<' ? a < b : a > b;
}

function isDigitAllowedBySigns(size, hSigns, vSigns, grid, r, c, d) {
  // Left neighbor (r, c-1) vs (r, c)
  if (c > 0 && hSigns[r][c - 1] && grid[r][c - 1] !== 0) {
    if (!satisfiesSign(grid[r][c - 1], d, hSigns[r][c - 1])) return false;
  }
  // Right neighbor (r, c) vs (r, c+1)
  if (c < size - 1 && hSigns[r][c] && grid[r][c + 1] !== 0) {
    if (!satisfiesSign(d, grid[r][c + 1], hSigns[r][c])) return false;
  }
  // Top neighbor (r-1, c) vs (r, c)
  if (r > 0 && vSigns[r - 1][c] && grid[r - 1][c] !== 0) {
    if (!satisfiesSign(grid[r - 1][c], d, vSigns[r - 1][c])) return false;
  }
  // Bottom neighbor (r, c) vs (r+1, c)
  if (r < size - 1 && vSigns[r][c] && grid[r + 1][c] !== 0) {
    if (!satisfiesSign(d, grid[r + 1][c], vSigns[r][c])) return false;
  }
  // Simple boundary bounds even when neighbor is empty:
  // If d < X, d cannot be size; if d > X, d cannot be 1
  if (c > 0 && hSigns[r][c - 1] === '<' && d === 1) return false;
  if (c > 0 && hSigns[r][c - 1] === '>' && d === size) return false;
  if (c < size - 1 && hSigns[r][c] === '<' && d === size) return false;
  if (c < size - 1 && hSigns[r][c] === '>' && d === 1) return false;
  if (r > 0 && vSigns[r - 1][c] === '<' && d === 1) return false;
  if (r > 0 && vSigns[r - 1][c] === '>' && d === size) return false;
  if (r < size - 1 && vSigns[r][c] === '<' && d === size) return false;
  if (r < size - 1 && vSigns[r][c] === '>' && d === 1) return false;
  return true;
}

export function findSolutions(puzzle, limit = 2) {
  const { size, givens, hSigns, vSigns } = puzzle;
  const grid = cloneGrid(givens);
  const rowMask = new Int32Array(size);
  const colMask = new Int32Array(size);
  let initialFilled = 0;

  for (let r = 0; r < size; r += 1) {
    for (let c = 0; c < size; c += 1) {
      const v = grid[r][c];
      if (v === 0) continue;
      const bit = 1 << v;
      if ((rowMask[r] & bit) || (colMask[c] & bit)) return [];
      rowMask[r] |= bit;
      colMask[c] |= bit;
      initialFilled += 1;
    }
  }

  // Verify givens respect signs
  for (let r = 0; r < size; r += 1) {
    for (let c = 0; c < size - 1; c += 1) {
      if (!satisfiesSign(grid[r][c], grid[r][c + 1], hSigns[r][c])) return [];
    }
  }
  for (let r = 0; r < size - 1; r += 1) {
    for (let c = 0; c < size; c += 1) {
      if (!satisfiesSign(grid[r][c], grid[r + 1][c], vSigns[r][c])) return [];
    }
  }

  const found = [];

  function dfs(filledCount) {
    if (found.length >= limit) return;
    if (filledCount === size * size) {
      found.push(cloneGrid(grid));
      return;
    }

    let bestR = -1;
    let bestC = -1;
    let bestCands = null;

    for (let r = 0; r < size; r += 1) {
      for (let c = 0; c < size; c += 1) {
        if (grid[r][c] !== 0) continue;
        const used = rowMask[r] | colMask[c];
        const cands = [];
        for (let d = 1; d <= size; d += 1) {
          if (used & (1 << d)) continue;
          if (isDigitAllowedBySigns(size, hSigns, vSigns, grid, r, c, d)) {
            cands.push(d);
          }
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

  dfs(initialFilled);
  return found;
}

export function countSolutions(puzzle, limit = 2) {
  return findSolutions(puzzle, limit).length;
}

function generateLatinSquare(size, rng) {
  const base = Array.from({ length: size }, (_, r) =>
    Array.from({ length: size }, (__, c) => ((r + c) % size) + 1),
  );
  const rowPerm = rng.shuffle(Array.from({ length: size }, (_, i) => i));
  const colPerm = rng.shuffle(Array.from({ length: size }, (_, i) => i));
  const symPerm = rng.shuffle(Array.from({ length: size }, (_, i) => i + 1));
  return rowPerm.map((r) => colPerm.map((c) => symPerm[base[r][c] - 1]));
}

export function generatePuzzle(difficulty = 'medium', rng = createRng(1)) {
  const diff = VALID_DIFFICULTIES.includes(difficulty) ? difficulty : 'medium';
  const size = DIFFICULTY_SIZE[diff];
  const solution = generateLatinSquare(size, rng);

  const givens = Array.from({ length: size }, () => Array(size).fill(0));
  const hSigns = emptySigns(size, size - 1);
  const vSigns = emptySigns(size - 1, size);

  // Start with a rich subset of true inequality signs (~45% of edges) so inequalities drive deduction
  const allEdges = [];
  for (let r = 0; r < size; r += 1) {
    for (let c = 0; c < size - 1; c += 1) {
      allEdges.push({ type: 'h', r, c });
    }
  }
  for (let r = 0; r < size - 1; r += 1) {
    for (let c = 0; c < size; c += 1) {
      allEdges.push({ type: 'v', r, c });
    }
  }

  const shuffledEdges = rng.shuffle(allEdges);
  const initialEdgeCount = Math.floor(allEdges.length * 0.45);
  for (let i = 0; i < initialEdgeCount; i += 1) {
    const e = shuffledEdges[i];
    if (e.type === 'h') {
      hSigns[e.r][e.c] = solution[e.r][e.c] < solution[e.r][e.c + 1] ? '<' : '>';
    } else {
      vSigns[e.r][e.c] = solution[e.r][e.c] < solution[e.r + 1][e.c] ? '<' : '>';
    }
  }

  // Iteratively resolve any ambiguity: prefer adding a distinguishing inequality sign first, else reveal a given!
  for (let step = 0; step < size * size * 2; step += 1) {
    const puzzle = { difficulty: diff, size, givens, hSigns, vSigns, solution };
    const sols = findSolutions(puzzle, 2);
    if (sols.length === 1) break;
    if (sols.length < 2) break;

    // Look for an unmarked adjacent edge where sols[0] and sols[1] have opposite relative order
    const distinguishingEdges = [];
    for (const e of allEdges) {
      if (e.type === 'h' && !hSigns[e.r][e.c]) {
        const s0 = sols[0][e.r][e.c] < sols[0][e.r][e.c + 1];
        const s1 = sols[1][e.r][e.c] < sols[1][e.r][e.c + 1];
        if (s0 !== s1) distinguishingEdges.push(e);
      } else if (e.type === 'v' && !vSigns[e.r][e.c]) {
        const s0 = sols[0][e.r][e.c] < sols[0][e.r + 1][e.c];
        const s1 = sols[1][e.r][e.c] < sols[1][e.r + 1][e.c];
        if (s0 !== s1) distinguishingEdges.push(e);
      }
    }

    if (distinguishingEdges.length > 0) {
      const e = rng.pick(distinguishingEdges);
      if (e.type === 'h') {
        hSigns[e.r][e.c] = solution[e.r][e.c] < solution[e.r][e.c + 1] ? '<' : '>';
      } else {
        vSigns[e.r][e.c] = solution[e.r][e.c] < solution[e.r + 1][e.c] ? '<' : '>';
      }
      continue;
    }

    // Otherwise reveal one cell where sols[0] and sols[1] disagree
    const diffCells = [];
    for (let r = 0; r < size; r += 1) {
      for (let c = 0; c < size; c += 1) {
        if (givens[r][c] === 0 && sols[0][r][c] !== sols[1][r][c]) {
          diffCells.push([r, c]);
        }
      }
    }
    if (diffCells.length === 0) break;
    const [gr, gc] = rng.pick(diffCells);
    givens[gr][gc] = solution[gr][gc];
  }

  // Prune redundant inequality signs to keep the board clean & minimal (still preserving countSolutions === 1)
  for (const e of rng.shuffle(allEdges)) {
    if (e.type === 'h' && hSigns[e.r][e.c]) {
      const backup = hSigns[e.r][e.c];
      hSigns[e.r][e.c] = '';
      if (countSolutions({ size, givens, hSigns, vSigns }, 2) !== 1) {
        hSigns[e.r][e.c] = backup;
      }
    } else if (e.type === 'v' && vSigns[e.r][e.c]) {
      const backup = vSigns[e.r][e.c];
      vSigns[e.r][e.c] = '';
      if (countSolutions({ size, givens, hSigns, vSigns }, 2) !== 1) {
        vSigns[e.r][e.c] = backup;
      }
    }
  }

  return { difficulty: diff, size, givens, hSigns, vSigns, solution };
}

export function getBoardStatus(size, hSigns, vSigns, grid) {
  const duplicateCells = new Set();
  const hBad = new Set();
  const vBad = new Set();
  const signErrorCells = new Set();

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

  for (let r = 0; r < size; r += 1) {
    for (let c = 0; c < size - 1; c += 1) {
      if (!satisfiesSign(grid[r][c], grid[r][c + 1], hSigns[r][c])) {
        hBad.add(`${r},${c}`);
        signErrorCells.add(`${r},${c}`);
        signErrorCells.add(`${r},${c + 1}`);
      }
    }
  }

  for (let r = 0; r < size - 1; r += 1) {
    for (let c = 0; c < size; c += 1) {
      if (!satisfiesSign(grid[r][c], grid[r + 1][c], vSigns[r][c])) {
        vBad.add(`${r},${c}`);
        signErrorCells.add(`${r},${c}`);
        signErrorCells.add(`${r + 1},${c}`);
      }
    }
  }

  let allFilled = true;
  for (let r = 0; r < size; r += 1) {
    for (let c = 0; c < size; c += 1) {
      if (grid[r][c] === 0) allFilled = false;
    }
  }

  const conflictCells = new Set([...duplicateCells, ...signErrorCells]);
  const solved = allFilled && conflictCells.size === 0;
  return { duplicateCells, signErrorCells, hBad, vBad, conflictCells, solved };
}

export function createStateFromPuzzle(puzzle, options = {}) {
  const grid = options.grid ? cloneGrid(options.grid) : cloneGrid(puzzle.givens);
  const check = getBoardStatus(puzzle.size, puzzle.hSigns, puzzle.vSigns, grid);

  return {
    difficulty: puzzle.difficulty || 'medium',
    size: puzzle.size,
    seed: options.seed ?? 'custom',
    givens: cloneGrid(puzzle.givens),
    hSigns: puzzle.hSigns.map((row) => row.slice()),
    vSigns: puzzle.vSigns.map((row) => row.slice()),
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
  const seed = options.seed ?? `futoshiki-${difficulty}-1`;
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
  if (state.givens[r][c] !== 0) {
    return { ok: false, state, reason: 'fixed_given' };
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

  const check = getBoardStatus(state.size, state.hSigns, state.vSigns, nextGrid);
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
  if (state.givens[r][c] !== 0 || state.grid[r][c] !== 0) {
    return { ok: false, state, reason: 'cell_filled' };
  }
  if (!Number.isInteger(digit) || digit < 1 || digit > state.size) {
    return { ok: false, state, reason: 'invalid_digit' };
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
      state.givens[pr][pc] === 0 &&
      state.grid[pr][pc] !== state.solution[pr][pc]
    ) {
      target = [pr, pc];
    }
  }

  if (!target) {
    for (let r = 0; r < state.size && !target; r += 1) {
      for (let c = 0; c < state.size; c += 1) {
        if (state.givens[r][c] === 0 && state.grid[r][c] === 0) {
          target = [r, c];
          break;
        }
      }
    }
  }
  if (!target) {
    for (let r = 0; r < state.size && !target; r += 1) {
      for (let c = 0; c < state.size; c += 1) {
        if (state.givens[r][c] === 0 && state.grid[r][c] !== state.solution[r][c]) {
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
    grid: cloneGrid(state.givens),
    notes: emptyNotes(state.size),
    history: [],
    status: 'playing',
    hintsUsed: 0,
    moves: 0,
  };
}
