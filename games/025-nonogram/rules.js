import { createRng } from '../../shared/js/rng.js';

export const EMPTY = 0;
export const FILLED = 1;
export const CROSSED = 2;

export const VALID_DIFFICULTIES = Object.freeze(['easy', 'medium', 'hard']);
export const DIFFICULTY_SIZE = Object.freeze({
  easy: 5,
  medium: 7,
  hard: 10,
});

function cloneGrid(grid) {
  return grid.map((row) => row.slice());
}

export function computeLineClues(line) {
  const runs = [];
  let cur = 0;
  for (let i = 0; i < line.length; i += 1) {
    if (line[i] === FILLED) {
      cur += 1;
    } else if (cur > 0) {
      runs.push(cur);
      cur = 0;
    }
  }
  if (cur > 0) runs.push(cur);
  return runs.length > 0 ? runs : [0];
}

export function computeAllClues(solution) {
  const size = solution.length;
  const rowClues = solution.map((row) => computeLineClues(row));
  const colClues = [];
  for (let c = 0; c < size; c += 1) {
    const col = [];
    for (let r = 0; r < size; r += 1) col.push(solution[r][c]);
    colClues.push(computeLineClues(col));
  }
  return { rowClues, colClues };
}

function generateValidLines(length, clues) {
  const active = clues.length === 1 && clues[0] === 0 ? [] : clues;
  const results = [];
  const buf = new Int8Array(length);

  function place(clueIdx, pos) {
    if (clueIdx === active.length) {
      results.push(Array.from(buf));
      return;
    }
    const len = active[clueIdx];
    let minRest = 0;
    for (let k = clueIdx + 1; k < active.length; k += 1) {
      minRest += active[k] + 1;
    }
    const maxStart = length - len - minRest;
    for (let start = pos; start <= maxStart; start += 1) {
      for (let i = start; i < start + len; i += 1) buf[i] = 1;
      place(clueIdx + 1, start + len + 1);
      for (let i = start; i < start + len; i += 1) buf[i] = 0;
    }
  }

  place(0, 0);
  return results;
}

// Line propagation + backtracking solver; board entries: -1 unknown, 0 empty, 1 filled
export function findSolutions(rowClues, colClues, limit = 2) {
  const size = rowClues.length;
  const rowDomain = rowClues.map((cl) => generateValidLines(size, cl));
  const colDomain = colClues.map((cl) => generateValidLines(size, cl));
  const found = [];

  function propagate(board) {
    let changed = true;
    while (changed) {
      changed = false;

      // Filter rows & deduce forced cells
      for (let r = 0; r < size; r += 1) {
        let count = 0;
        const ones = new Int32Array(size);
        const zeros = new Int32Array(size);
        for (const cand of rowDomain[r]) {
          let ok = true;
          for (let c = 0; c < size; c += 1) {
            if (board[r][c] !== -1 && board[r][c] !== cand[c]) {
              ok = false;
              break;
            }
          }
          if (!ok) continue;
          count += 1;
          for (let c = 0; c < size; c += 1) {
            if (cand[c] === 1) ones[c] += 1;
            else zeros[c] += 1;
          }
        }
        if (count === 0) return false;
        for (let c = 0; c < size; c += 1) {
          if (board[r][c] === -1) {
            if (ones[c] === count) {
              board[r][c] = 1;
              changed = true;
            } else if (zeros[c] === count) {
              board[r][c] = 0;
              changed = true;
            }
          }
        }
      }

      // Filter columns & deduce forced cells
      for (let c = 0; c < size; c += 1) {
        let count = 0;
        const ones = new Int32Array(size);
        const zeros = new Int32Array(size);
        for (const cand of colDomain[c]) {
          let ok = true;
          for (let r = 0; r < size; r += 1) {
            if (board[r][c] !== -1 && board[r][c] !== cand[r]) {
              ok = false;
              break;
            }
          }
          if (!ok) continue;
          count += 1;
          for (let r = 0; r < size; r += 1) {
            if (cand[r] === 1) ones[r] += 1;
            else zeros[r] += 1;
          }
        }
        if (count === 0) return false;
        for (let r = 0; r < size; r += 1) {
          if (board[r][c] === -1) {
            if (ones[r] === count) {
              board[r][c] = 1;
              changed = true;
            } else if (zeros[r] === count) {
              board[r][c] = 0;
              changed = true;
            }
          }
        }
      }
    }
    return true;
  }

  function dfs(board) {
    if (found.length >= limit) return;
    const work = cloneGrid(board);
    if (!propagate(work)) return;

    let unkR = -1;
    let unkC = -1;
    for (let r = 0; r < size && unkR === -1; r += 1) {
      for (let c = 0; c < size; c += 1) {
        if (work[r][c] === -1) {
          unkR = r;
          unkC = c;
          break;
        }
      }
    }

    if (unkR === -1) {
      found.push(work);
      return;
    }

    work[unkR][unkC] = 1;
    dfs(work);
    if (found.length >= limit) return;
    work[unkR][unkC] = 0;
    dfs(work);
  }

  const init = Array.from({ length: size }, () => Array(size).fill(-1));
  dfs(init);
  return found;
}

export function countSolutions(rowClues, colClues, limit = 2) {
  return findSolutions(rowClues, colClues, limit).length;
}

export function generatePuzzle(difficulty = 'easy', rng = createRng(1)) {
  const diff = VALID_DIFFICULTIES.includes(difficulty) ? difficulty : 'easy';
  const size = DIFFICULTY_SIZE[diff];
  const density = diff === 'easy' ? 0.58 : diff === 'medium' ? 0.56 : 0.54;

  for (let restart = 0; restart < 40; restart += 1) {
    const solution = Array.from({ length: size }, () =>
      Array.from({ length: size }, () => (rng.next() < density ? FILLED : EMPTY)),
    );

    // Ensure no all-zero row or column so every line is engaging
    for (let r = 0; r < size; r += 1) {
      if (solution[r].every((v) => v === EMPTY)) {
        solution[r][rng.int(0, size - 1)] = FILLED;
      }
    }
    for (let c = 0; c < size; c += 1) {
      let any = false;
      for (let r = 0; r < size; r += 1) if (solution[r][c] === FILLED) any = true;
      if (!any) solution[rng.int(0, size - 1)][c] = FILLED;
    }

    // Repair any 2x2 switching ambiguity by flipping one differing cell!
    for (let repair = 0; repair < 30; repair += 1) {
      const { rowClues, colClues } = computeAllClues(solution);
      const sols = findSolutions(rowClues, colClues, 2);
      if (sols.length === 1) {
        return { difficulty: diff, size, rowClues, colClues, solution };
      }
      if (sols.length < 2) break;

      const diffCells = [];
      for (let r = 0; r < size; r += 1) {
        for (let c = 0; c < size; c += 1) {
          if (sols[0][r][c] !== sols[1][r][c]) diffCells.push([r, c]);
        }
      }
      if (diffCells.length === 0) break;
      const [fr, fc] = rng.pick(diffCells);
      solution[fr][fc] = solution[fr][fc] === FILLED ? EMPTY : FILLED;
    }
  }

  // Deterministic guaranteed unique fallback (staircase triangle — always unique!)
  const fallback = Array.from({ length: size }, (_, r) =>
    Array.from({ length: size }, (__, c) => (c <= r ? FILLED : EMPTY)),
  );
  const { rowClues, colClues } = computeAllClues(fallback);
  return { difficulty: diff, size, rowClues, colClues, solution: fallback };
}

function sameRuns(a, b) {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

function evaluateLineStatus(line, targetClues) {
  const actual = computeLineClues(line);
  if (sameRuns(actual, targetClues)) return 'matched';
  const targetSum = targetClues[0] === 0 ? 0 : targetClues.reduce((a, b) => a + b, 0);
  const actualSum = actual[0] === 0 ? 0 : actual.reduce((a, b) => a + b, 0);
  const targetMax = Math.max(...targetClues);
  const actualMax = Math.max(...actual);
  if (actualSum > targetSum || actualMax > targetMax) return 'error';
  return 'pending';
}

export function getLineStatuses(rowClues, colClues, grid) {
  const size = rowClues.length;
  const rowStatus = [];
  const colStatus = [];
  let solved = true;

  for (let r = 0; r < size; r += 1) {
    const st = evaluateLineStatus(grid[r], rowClues[r]);
    rowStatus.push(st);
    if (st !== 'matched') solved = false;
  }

  for (let c = 0; c < size; c += 1) {
    const col = [];
    for (let r = 0; r < size; r += 1) col.push(grid[r][c]);
    const st = evaluateLineStatus(col, colClues[c]);
    colStatus.push(st);
    if (st !== 'matched') solved = false;
  }

  return { rowStatus, colStatus, solved };
}

export function createStateFromSolution(solution, options = {}) {
  const size = solution.length;
  const difficulty = VALID_DIFFICULTIES.includes(options.difficulty) ? options.difficulty : 'easy';
  const { rowClues, colClues } = computeAllClues(solution);
  const grid = options.grid
    ? cloneGrid(options.grid)
    : Array.from({ length: size }, () => Array(size).fill(EMPTY));
  const check = getLineStatuses(rowClues, colClues, grid);

  return {
    difficulty,
    size,
    seed: options.seed ?? 'custom',
    rowClues,
    colClues,
    grid,
    solution: cloneGrid(solution),
    history: [],
    status: check.solved ? 'won' : 'playing',
    hintsUsed: 0,
    moves: 0,
  };
}

export function createInitialState(options = {}) {
  const difficulty = VALID_DIFFICULTIES.includes(options.difficulty) ? options.difficulty : 'easy';
  const seed = options.seed ?? `nonogram-${difficulty}-1`;
  const puzzle = generatePuzzle(difficulty, createRng(seed));
  return {
    difficulty: puzzle.difficulty,
    size: puzzle.size,
    seed,
    rowClues: puzzle.rowClues,
    colClues: puzzle.colClues,
    grid: Array.from({ length: puzzle.size }, () => Array(puzzle.size).fill(EMPTY)),
    solution: cloneGrid(puzzle.solution),
    history: [],
    status: 'playing',
    hintsUsed: 0,
    moves: 0,
  };
}

export function setCellState(state, r, c, value) {
  if (!state || state.status !== 'playing') {
    return { ok: false, state, reason: 'game_over' };
  }
  if (r < 0 || r >= state.size || c < 0 || c >= state.size) {
    return { ok: false, state, reason: 'out_of_bounds' };
  }
  if (![EMPTY, FILLED, CROSSED].includes(value)) {
    return { ok: false, state, reason: 'invalid_value' };
  }
  if (state.grid[r][c] === value) {
    return { ok: true, state };
  }

  const nextGrid = cloneGrid(state.grid);
  nextGrid[r][c] = value;
  const check = getLineStatuses(state.rowClues, state.colClues, nextGrid);

  return {
    ok: true,
    state: {
      ...state,
      grid: nextGrid,
      history: [...state.history, cloneGrid(state.grid)],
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
      const want = state.solution[pr][pc];
      const cur = state.grid[pr][pc];
      if ((want === FILLED && cur !== FILLED) || (want === EMPTY && cur === FILLED)) {
        target = [pr, pc];
      }
    }
  }

  if (!target) {
    // Prefer fixing any wrongly filled cell first, then filling a missing solution cell
    for (let r = 0; r < state.size && !target; r += 1) {
      for (let c = 0; c < state.size; c += 1) {
        if (state.solution[r][c] === EMPTY && state.grid[r][c] === FILLED) {
          target = [r, c];
          break;
        }
      }
    }
  }
  if (!target) {
    for (let r = 0; r < state.size && !target; r += 1) {
      for (let c = 0; c < state.size; c += 1) {
        if (state.solution[r][c] === FILLED && state.grid[r][c] !== FILLED) {
          target = [r, c];
          break;
        }
      }
    }
  }

  if (!target) return { ok: false, state, reason: 'no_hint_needed' };
  const [tr, tc] = target;
  const wantVal = state.solution[tr][tc] === FILLED ? FILLED : CROSSED;
  const res = setCellState(state, tr, tc, wantVal);
  if (!res.ok) return res;

  return {
    ok: true,
    pos: [tr, tc],
    value: wantVal,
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
      grid: cloneGrid(prev),
      history: state.history.slice(0, -1),
    },
  };
}

export function restartCurrentPuzzle(state) {
  return {
    ...state,
    grid: Array.from({ length: state.size }, () => Array(state.size).fill(EMPTY)),
    history: [],
    status: 'playing',
    hintsUsed: 0,
    moves: 0,
  };
}
