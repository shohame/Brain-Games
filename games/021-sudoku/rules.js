import { createRng } from '../../shared/js/rng.js';

export const SIZE = 9;
export const BOX = 3;
export const VALID_DIFFICULTIES = Object.freeze(['easy', 'medium', 'hard']);
export const TARGET_REMOVALS = Object.freeze({
  easy: 38,
  medium: 47,
  hard: 53,
});

function boxIndex(r, c) {
  return Math.floor(r / BOX) * BOX + Math.floor(c / BOX);
}

function cloneGrid(grid) {
  return grid.map((row) => row.slice());
}

function cloneNotes(notes) {
  return notes.map((row) => row.map((cell) => cell.slice()));
}

function emptyNotes() {
  return Array.from({ length: SIZE }, () => Array.from({ length: SIZE }, () => []));
}

function buildMasks(grid) {
  const rowMask = new Int32Array(SIZE);
  const colMask = new Int32Array(SIZE);
  const boxMask = new Int32Array(SIZE);

  for (let r = 0; r < SIZE; r += 1) {
    for (let c = 0; c < SIZE; c += 1) {
      const v = grid[r][c];
      if (v === 0) continue;
      const bit = 1 << v;
      const b = boxIndex(r, c);
      if ((rowMask[r] & bit) || (colMask[c] & bit) || (boxMask[b] & bit)) {
        return null;
      }
      rowMask[r] |= bit;
      colMask[c] |= bit;
      boxMask[b] |= bit;
    }
  }
  return { rowMask, colMask, boxMask };
}

function countBits9(mask) {
  let m = mask;
  let c = 0;
  while (m) {
    m &= m - 1;
    c += 1;
  }
  return c;
}

const ALL_DIGITS_MASK = 0b1111111110; // bits 1..9

export function countSolutions(grid, limit = 2) {
  const work = cloneGrid(grid);
  const masks = buildMasks(work);
  if (!masks) return 0;
  const { rowMask, colMask, boxMask } = masks;
  let count = 0;

  function dfs() {
    if (count >= limit) return;

    let bestR = -1;
    let bestC = -1;
    let bestCand = 0;
    let bestLen = 10;

    for (let r = 0; r < SIZE; r += 1) {
      for (let c = 0; c < SIZE; c += 1) {
        if (work[r][c] !== 0) continue;
        const b = boxIndex(r, c);
        const cand = ALL_DIGITS_MASK & ~(rowMask[r] | colMask[c] | boxMask[b]);
        if (cand === 0) return;
        const len = countBits9(cand);
        if (len < bestLen) {
          bestLen = len;
          bestR = r;
          bestC = c;
          bestCand = cand;
          if (len === 1) break;
        }
      }
      if (bestLen === 1) break;
    }

    if (bestR === -1) {
      count += 1;
      return;
    }

    const b = boxIndex(bestR, bestC);
    for (let d = 1; d <= SIZE; d += 1) {
      const bit = 1 << d;
      if (!(bestCand & bit)) continue;
      work[bestR][bestC] = d;
      rowMask[bestR] |= bit;
      colMask[bestC] |= bit;
      boxMask[b] |= bit;
      dfs();
      work[bestR][bestC] = 0;
      rowMask[bestR] &= ~bit;
      colMask[bestC] &= ~bit;
      boxMask[b] &= ~bit;
      if (count >= limit) return;
    }
  }

  dfs();
  return count;
}

export function solveSudoku(grid, rng = null) {
  const work = cloneGrid(grid);
  const masks = buildMasks(work);
  if (!masks) return null;
  const { rowMask, colMask, boxMask } = masks;
  const baseDigits = [1, 2, 3, 4, 5, 6, 7, 8, 9];

  function dfs() {
    let bestR = -1;
    let bestC = -1;
    let bestCand = 0;
    let bestLen = 10;

    for (let r = 0; r < SIZE; r += 1) {
      for (let c = 0; c < SIZE; c += 1) {
        if (work[r][c] !== 0) continue;
        const b = boxIndex(r, c);
        const cand = ALL_DIGITS_MASK & ~(rowMask[r] | colMask[c] | boxMask[b]);
        if (cand === 0) return false;
        const len = countBits9(cand);
        if (len < bestLen) {
          bestLen = len;
          bestR = r;
          bestC = c;
          bestCand = cand;
          if (len === 1) break;
        }
      }
      if (bestLen === 1) break;
    }

    if (bestR === -1) return true;

    const order = rng ? rng.shuffle(baseDigits) : baseDigits;
    const b = boxIndex(bestR, bestC);
    for (const d of order) {
      const bit = 1 << d;
      if (!(bestCand & bit)) continue;
      work[bestR][bestC] = d;
      rowMask[bestR] |= bit;
      colMask[bestC] |= bit;
      boxMask[b] |= bit;
      if (dfs()) return true;
      work[bestR][bestC] = 0;
      rowMask[bestR] &= ~bit;
      colMask[bestC] &= ~bit;
      boxMask[b] &= ~bit;
    }
    return false;
  }

  return dfs() ? work : null;
}

export function generatePuzzle(difficulty = 'medium', rng = createRng(1)) {
  const diff = VALID_DIFFICULTIES.includes(difficulty) ? difficulty : 'medium';
  const empty = Array.from({ length: SIZE }, () => Array(SIZE).fill(0));
  const solution = solveSudoku(empty, rng);
  const givens = cloneGrid(solution);

  const coords = [];
  for (let r = 0; r < SIZE; r += 1) {
    for (let c = 0; c < SIZE; c += 1) {
      coords.push([r, c]);
    }
  }
  const order = rng.shuffle(coords);
  const target = TARGET_REMOVALS[diff];
  let removed = 0;

  for (const [r, c] of order) {
    if (removed >= target) break;
    const backup = givens[r][c];
    givens[r][c] = 0;
    if (countSolutions(givens, 2) === 1) {
      removed += 1;
    } else {
      givens[r][c] = backup;
    }
  }

  return { givens, solution };
}

export function getConflicts(grid) {
  const conflicts = new Set();

  // Check rows
  for (let r = 0; r < SIZE; r += 1) {
    const seen = new Map();
    for (let c = 0; c < SIZE; c += 1) {
      const v = grid[r][c];
      if (!v) continue;
      if (seen.has(v)) {
        conflicts.add(`${r},${c}`);
        conflicts.add(`${r},${seen.get(v)}`);
      } else {
        seen.set(v, c);
      }
    }
  }

  // Check cols
  for (let c = 0; c < SIZE; c += 1) {
    const seen = new Map();
    for (let r = 0; r < SIZE; r += 1) {
      const v = grid[r][c];
      if (!v) continue;
      if (seen.has(v)) {
        conflicts.add(`${r},${c}`);
        conflicts.add(`${seen.get(v)},${c}`);
      } else {
        seen.set(v, r);
      }
    }
  }

  // Check 3x3 boxes
  for (let br = 0; br < BOX; br += 1) {
    for (let bc = 0; bc < BOX; bc += 1) {
      const seen = new Map();
      for (let dr = 0; dr < BOX; dr += 1) {
        for (let dc = 0; dc < BOX; dc += 1) {
          const r = br * BOX + dr;
          const c = bc * BOX + dc;
          const v = grid[r][c];
          if (!v) continue;
          if (seen.has(v)) {
            conflicts.add(`${r},${c}`);
            conflicts.add(seen.get(v));
          } else {
            seen.set(v, `${r},${c}`);
          }
        }
      }
    }
  }

  return conflicts;
}

export function isSolvedGrid(grid) {
  for (let r = 0; r < SIZE; r += 1) {
    for (let c = 0; c < SIZE; c += 1) {
      if (grid[r][c] < 1 || grid[r][c] > SIZE) return false;
    }
  }
  return getConflicts(grid).size === 0;
}

export function createStateFromPuzzle(givens, solution, options = {}) {
  const difficulty = VALID_DIFFICULTIES.includes(options.difficulty) ? options.difficulty : 'medium';
  const gCopy = cloneGrid(givens);
  const sCopy = cloneGrid(solution);
  const initialGrid = options.grid ? cloneGrid(options.grid) : cloneGrid(givens);

  return {
    difficulty,
    seed: options.seed ?? 'custom',
    givens: gCopy,
    grid: initialGrid,
    solution: sCopy,
    notes: emptyNotes(),
    history: [],
    status: isSolvedGrid(initialGrid) ? 'won' : 'playing',
    mistakes: 0,
    hintsUsed: 0,
    moves: 0,
  };
}

export function createInitialState(options = {}) {
  const difficulty = VALID_DIFFICULTIES.includes(options.difficulty) ? options.difficulty : 'medium';
  const seed = options.seed ?? `sudoku-${difficulty}-1`;
  const rng = createRng(seed);
  const { givens, solution } = generatePuzzle(difficulty, rng);
  return createStateFromPuzzle(givens, solution, { difficulty, seed });
}

function prunePeerNotes(notes, r, c, digit) {
  const br = Math.floor(r / BOX) * BOX;
  const bc = Math.floor(c / BOX) * BOX;
  for (let i = 0; i < SIZE; i += 1) {
    notes[r][i] = notes[r][i].filter((d) => d !== digit);
    notes[i][c] = notes[i][c].filter((d) => d !== digit);
  }
  for (let dr = 0; dr < BOX; dr += 1) {
    for (let dc = 0; dc < BOX; dc += 1) {
      notes[br + dr][bc + dc] = notes[br + dr][bc + dc].filter((d) => d !== digit);
    }
  }
}

export function setCellValue(state, r, c, digit) {
  if (!state || state.status !== 'playing') {
    return { ok: false, state, reason: 'game_over' };
  }
  if (r < 0 || r >= SIZE || c < 0 || c >= SIZE) {
    return { ok: false, state, reason: 'out_of_bounds' };
  }
  if (!Number.isInteger(digit) || digit < 0 || digit > SIZE) {
    return { ok: false, state, reason: 'invalid_digit' };
  }
  if (state.givens[r][c] !== 0) {
    return { ok: false, state, reason: 'fixed_given' };
  }
  if (state.grid[r][c] === digit) {
    return { ok: true, state };
  }

  const nextGrid = cloneGrid(state.grid);
  const nextNotes = cloneNotes(state.notes);
  nextGrid[r][c] = digit;
  if (digit > 0) {
    nextNotes[r][c] = [];
    prunePeerNotes(nextNotes, r, c, digit);
  }

  const conflicts = getConflicts(nextGrid);
  const isConflict = digit > 0 && conflicts.has(`${r},${c}`);
  const solved = isSolvedGrid(nextGrid);

  return {
    ok: true,
    state: {
      ...state,
      grid: nextGrid,
      notes: nextNotes,
      history: [...state.history, { grid: cloneGrid(state.grid), notes: cloneNotes(state.notes) }],
      status: solved ? 'won' : 'playing',
      mistakes: state.mistakes + (isConflict ? 1 : 0),
      moves: state.moves + 1,
    },
  };
}

export function toggleCellNote(state, r, c, digit) {
  if (!state || state.status !== 'playing') {
    return { ok: false, state, reason: 'game_over' };
  }
  if (r < 0 || r >= SIZE || c < 0 || c >= SIZE) {
    return { ok: false, state, reason: 'out_of_bounds' };
  }
  if (!Number.isInteger(digit) || digit < 1 || digit > SIZE) {
    return { ok: false, state, reason: 'invalid_digit' };
  }
  if (state.givens[r][c] !== 0 || state.grid[r][c] !== 0) {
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
      pr < SIZE &&
      pc >= 0 &&
      pc < SIZE &&
      state.givens[pr][pc] === 0 &&
      state.grid[pr][pc] !== state.solution[pr][pc]
    ) {
      target = [pr, pc];
    }
  }

  if (!target) {
    // Prefer an empty cell, otherwise first incorrect cell
    for (let r = 0; r < SIZE && !target; r += 1) {
      for (let c = 0; c < SIZE; c += 1) {
        if (state.givens[r][c] === 0 && state.grid[r][c] === 0) {
          target = [r, c];
          break;
        }
      }
    }
  }
  if (!target) {
    for (let r = 0; r < SIZE && !target; r += 1) {
      for (let c = 0; c < SIZE; c += 1) {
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
    notes: emptyNotes(),
    history: [],
    status: 'playing',
    mistakes: 0,
    hintsUsed: 0,
    moves: 0,
  };
}
