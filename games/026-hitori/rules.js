import { createRng } from '../../shared/js/rng.js';

export const UNMARKED = 0;
export const SHADED = 1;
export const CIRCLED = 2;

export const VALID_DIFFICULTIES = Object.freeze(['easy', 'medium', 'hard']);
export const DIFFICULTY_SIZE = Object.freeze({
  easy: 5,
  medium: 6,
  hard: 8,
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

export function isWhiteConnected(size, isShadedFn) {
  let totalWhite = 0;
  let start = null;
  for (let r = 0; r < size; r += 1) {
    for (let c = 0; c < size; c += 1) {
      if (!isShadedFn(r, c)) {
        totalWhite += 1;
        if (!start) start = [r, c];
      }
    }
  }
  if (totalWhite <= 1) return true;

  const visited = Array.from({ length: size }, () => Array(size).fill(false));
  const queue = [start];
  visited[start[0]][start[1]] = true;
  let seen = 0;

  while (queue.length > 0) {
    const [r, c] = queue.shift();
    seen += 1;
    for (const [dr, dc] of ORTHO_DIRS) {
      const nr = r + dr;
      const nc = c + dc;
      if (nr >= 0 && nr < size && nc >= 0 && nc < size && !visited[nr][nc] && !isShadedFn(nr, nc)) {
        visited[nr][nc] = true;
        queue.push([nr, nc]);
      }
    }
  }
  return seen === totalWhite;
}

export function evaluateBoard(numbers, marks) {
  const size = numbers.length;
  const duplicateCells = new Set();
  const adjacentBlackCells = new Set();

  // Rule 1: No duplicate unshaded numbers in any row
  for (let r = 0; r < size; r += 1) {
    const seen = new Map();
    for (let c = 0; c < size; c += 1) {
      if (marks[r][c] === SHADED) continue;
      const v = numbers[r][c];
      if (seen.has(v)) {
        duplicateCells.add(`${r},${c}`);
        duplicateCells.add(`${r},${seen.get(v)}`);
      } else {
        seen.set(v, c);
      }
    }
  }

  // Rule 1: No duplicate unshaded numbers in any column
  for (let c = 0; c < size; c += 1) {
    const seen = new Map();
    for (let r = 0; r < size; r += 1) {
      if (marks[r][c] === SHADED) continue;
      const v = numbers[r][c];
      if (seen.has(v)) {
        duplicateCells.add(`${r},${c}`);
        duplicateCells.add(`${seen.get(v)},${c}`);
      } else {
        seen.set(v, r);
      }
    }
  }

  // Rule 2: No orthogonally adjacent shaded cells
  for (let r = 0; r < size; r += 1) {
    for (let c = 0; c < size; c += 1) {
      if (marks[r][c] !== SHADED) continue;
      if (r + 1 < size && marks[r + 1][c] === SHADED) {
        adjacentBlackCells.add(`${r},${c}`);
        adjacentBlackCells.add(`${r + 1},${c}`);
      }
      if (c + 1 < size && marks[r][c + 1] === SHADED) {
        adjacentBlackCells.add(`${r},${c}`);
        adjacentBlackCells.add(`${r},${c + 1}`);
      }
    }
  }

  // Rule 3: All unshaded cells form a single connected component
  const whiteConnected = isWhiteConnected(size, (r, c) => marks[r][c] === SHADED);
  const solved = duplicateCells.size === 0 && adjacentBlackCells.size === 0 && whiteConnected;
  return { duplicateCells, adjacentBlackCells, whiteConnected, solved };
}

// Exact Hitori solver: board entries -1 unknown, 0 white, 1 black
export function findSolutions(numbers, limit = 2) {
  const size = numbers.length;
  const found = [];

  function assign(board, r, c, val) {
    if (board[r][c] === val) return true;
    if (board[r][c] !== -1) return false;
    board[r][c] = val;

    if (val === 1) {
      // Shaded cell: all 4 orthogonal neighbors MUST be white (0)
      for (const [dr, dc] of ORTHO_DIRS) {
        const nr = r + dr;
        const nc = c + dc;
        if (nr >= 0 && nr < size && nc >= 0 && nc < size) {
          if (!assign(board, nr, nc, 0)) return false;
        }
      }
      // Connectivity check: treat unknowns as potentially white; if already disconnected, prune!
      if (!isWhiteConnected(size, (rr, cc) => board[rr][cc] === 1)) return false;
    } else {
      // White cell: all other occurrences of same number in same row or col MUST be shaded (1)
      const num = numbers[r][c];
      for (let cc = 0; cc < size; cc += 1) {
        if (cc !== c && numbers[r][cc] === num) {
          if (!assign(board, r, cc, 1)) return false;
        }
      }
      for (let rr = 0; rr < size; rr += 1) {
        if (rr !== r && numbers[rr][c] === num) {
          if (!assign(board, rr, c, 1)) return false;
        }
      }
    }
    return true;
  }

  // Precompute duplicate counts to branch on constrained duplicate cells first
  function pickBranchCell(board) {
    let best = null;
    let bestDeg = -1;
    for (let r = 0; r < size; r += 1) {
      for (let c = 0; c < size; c += 1) {
        if (board[r][c] !== -1) continue;
        const num = numbers[r][c];
        let deg = 0;
        for (let cc = 0; cc < size; cc += 1) if (cc !== c && numbers[r][cc] === num && board[r][cc] !== 1) deg += 1;
        for (let rr = 0; rr < size; rr += 1) if (rr !== r && numbers[rr][c] === num && board[rr][c] !== 1) deg += 1;
        if (deg > bestDeg) {
          bestDeg = deg;
          best = [r, c];
        }
      }
    }
    return best;
  }

  function dfs(board) {
    if (found.length >= limit) return;

    // Any unknown cell with zero duplicates remaining in its row & col can safely be white,
    // wait — actually could a non-duplicate cell be shaded in an alternate valid solution? YES!
    // In Hitori, a unique non-duplicate cell CAN legally be shaded if it doesn't touch another black or disconnect whites!
    // So we MUST branch on ALL unknown cells to guarantee true uniqueness!
    const cell = pickBranchCell(board);
    if (!cell) {
      if (isWhiteConnected(size, (rr, cc) => board[rr][cc] === 1)) {
        found.push(board.map((row) => row.map((v) => v === 1)));
      }
      return;
    }

    const [r, c] = cell;
    // Try white (0) first, then black (1)
    const b0 = cloneGrid(board);
    if (assign(b0, r, c, 0)) dfs(b0);
    if (found.length >= limit) return;

    const b1 = cloneGrid(board);
    if (assign(b1, r, c, 1)) dfs(b1);
  }

  const init = Array.from({ length: size }, () => Array(size).fill(-1));
  dfs(init);
  return found;
}

export function countSolutions(numbers, limit = 2) {
  return findSolutions(numbers, limit).length;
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

export function generatePuzzle(difficulty = 'easy', rng = createRng(1)) {
  const diff = VALID_DIFFICULTIES.includes(difficulty) ? difficulty : 'easy';
  const size = DIFFICULTY_SIZE[diff];

  for (let attempt = 0; attempt < 180; attempt += 1) {
    const latin = generateLatinSquare(size, rng);
    const shaded = Array.from({ length: size }, () => Array(size).fill(false));

    // Greedily build a maximal valid non-touching, white-connected shaded mask!
    // Maximal mask ensures almost every unshaded cell touches a shaded cell, eliminating spurious extra-shading solutions!
    const allCells = [];
    for (let r = 0; r < size; r += 1) {
      for (let c = 0; c < size; c += 1) allCells.push([r, c]);
    }
    for (const [r, c] of rng.shuffle(allCells)) {
      let touchesBlack = false;
      for (const [dr, dc] of ORTHO_DIRS) {
        const nr = r + dr;
        const nc = c + dc;
        if (nr >= 0 && nr < size && nc >= 0 && nc < size && shaded[nr][nc]) {
          touchesBlack = true;
          break;
        }
      }
      if (touchesBlack) continue;
      shaded[r][c] = true;
      if (!isWhiteConnected(size, (rr, cc) => shaded[rr][cc])) {
        shaded[r][c] = false;
      }
    }

    // Build numbers grid: unshaded keep Latin digits; shaded take a duplicate digit from row/col white peers
    const numbers = cloneGrid(latin);
    const shadedCells = [];
    for (let r = 0; r < size; r += 1) {
      for (let c = 0; c < size; c += 1) {
        if (!shaded[r][c]) continue;
        shadedCells.push([r, c]);
        const peers = [];
        for (let cc = 0; cc < size; cc += 1) if (!shaded[r][cc]) peers.push(latin[r][cc]);
        for (let rr = 0; rr < size; rr += 1) if (!shaded[rr][c]) peers.push(latin[rr][c]);
        numbers[r][c] = rng.pick(peers);
      }
    }

    // Repair any ambiguity by mutating a shaded cell's duplicate number to break alternate solutions
    for (let repair = 0; repair < 25; repair += 1) {
      const sols = findSolutions(numbers, 2);
      if (sols.length === 1) {
        return { difficulty: diff, size, numbers, solution: sols[0] };
      }
      if (sols.length < 2) break;

      // Pick a shaded cell in our intended mask that differs in the alternate solution, or any shaded cell
      const candidates = shadedCells.filter(([r, c]) => sols[0][r][c] !== sols[1][r][c]);
      const [mr, mc] = rng.pick(candidates.length > 0 ? candidates : shadedCells);
      const peers = [];
      for (let cc = 0; cc < size; cc += 1) if (!shaded[mr][cc]) peers.push(latin[mr][cc]);
      for (let rr = 0; rr < size; rr += 1) if (!shaded[rr][mc]) peers.push(latin[rr][mc]);
      const alt = peers.filter((v) => v !== numbers[mr][mc]);
      if (alt.length === 0) break;
      numbers[mr][mc] = rng.pick(alt);
    }
  }

  throw new Error(`Failed to generate unique Hitori puzzle for difficulty: ${diff}`);
}

export function createStateFromNumbers(numbers, solution, options = {}) {
  const size = numbers.length;
  const difficulty = VALID_DIFFICULTIES.includes(options.difficulty) ? options.difficulty : 'easy';
  const marks = options.marks
    ? cloneGrid(options.marks)
    : Array.from({ length: size }, () => Array(size).fill(UNMARKED));
  const check = evaluateBoard(numbers, marks);

  return {
    difficulty,
    size,
    seed: options.seed ?? 'custom',
    numbers: cloneGrid(numbers),
    marks,
    solution: solution.map((row) => row.slice()),
    history: [],
    status: check.solved ? 'won' : 'playing',
    hintsUsed: 0,
    moves: 0,
  };
}

export function createInitialState(options = {}) {
  const difficulty = VALID_DIFFICULTIES.includes(options.difficulty) ? options.difficulty : 'easy';
  const seed = options.seed ?? `hitori-${difficulty}-1`;
  const puzzle = generatePuzzle(difficulty, createRng(seed));
  return createStateFromNumbers(puzzle.numbers, puzzle.solution, { difficulty, seed });
}

export function setCellMark(state, r, c, mark) {
  if (!state || state.status !== 'playing') {
    return { ok: false, state, reason: 'game_over' };
  }
  if (r < 0 || r >= state.size || c < 0 || c >= state.size) {
    return { ok: false, state, reason: 'out_of_bounds' };
  }
  if (![UNMARKED, SHADED, CIRCLED].includes(mark)) {
    return { ok: false, state, reason: 'invalid_mark' };
  }
  if (state.marks[r][c] === mark) {
    return { ok: true, state };
  }

  const nextMarks = cloneGrid(state.marks);
  nextMarks[r][c] = mark;
  const check = evaluateBoard(state.numbers, nextMarks);

  return {
    ok: true,
    state: {
      ...state,
      marks: nextMarks,
      history: [...state.history, cloneGrid(state.marks)],
      status: check.solved ? 'won' : 'playing',
      moves: state.moves + 1,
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
    if (pr >= 0 && pr < state.size && pc >= 0 && pc < state.size) {
      const wantShaded = state.solution[pr][pc];
      const cur = state.marks[pr][pc];
      if ((wantShaded && cur !== SHADED) || (!wantShaded && cur === SHADED)) {
        target = [pr, pc];
      }
    }
  }

  if (!target) {
    // Fix wrongly shaded cells first
    for (let r = 0; r < state.size && !target; r += 1) {
      for (let c = 0; c < state.size; c += 1) {
        if (!state.solution[r][c] && state.marks[r][c] === SHADED) {
          target = [r, c];
          break;
        }
      }
    }
  }
  if (!target) {
    // Shade a missing solution black cell
    for (let r = 0; r < state.size && !target; r += 1) {
      for (let c = 0; c < state.size; c += 1) {
        if (state.solution[r][c] && state.marks[r][c] !== SHADED) {
          target = [r, c];
          break;
        }
      }
    }
  }

  if (!target) return { ok: false, state, reason: 'no_hint_needed' };
  const [tr, tc] = target;
  const wantMark = state.solution[tr][tc] ? SHADED : CIRCLED;
  const res = setCellMark(state, tr, tc, wantMark);
  if (!res.ok) return res;
  return {
    ok: true,
    pos: [tr, tc],
    mark: wantMark,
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
      marks: cloneGrid(prev),
      history: state.history.slice(0, -1),
    },
  };
}

export function restartCurrentPuzzle(state) {
  return {
    ...state,
    marks: Array.from({ length: state.size }, () => Array(state.size).fill(UNMARKED)),
    history: [],
    status: 'playing',
    hintsUsed: 0,
    moves: 0,
  };
}
