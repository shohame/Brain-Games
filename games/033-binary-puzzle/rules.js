import { createRng } from '../../shared/js/rng.js';

export const EMPTY = -1;
export const ZERO = 0;
export const ONE = 1;

export const VALID_DIFFICULTIES = Object.freeze(['easy', 'medium', 'hard']);
export const DIFFICULTY_SIZE = Object.freeze({
  easy: 6,
  medium: 8,
  hard: 10,
});

function clone2D(grid) {
  return grid.map((row) => row.slice());
}

const VALID_LINE_CACHE = new Map();
function getValidLines(size) {
  if (VALID_LINE_CACHE.has(size)) return VALID_LINE_CACHE.get(size);
  const half = size / 2;
  const lines = [];
  const cur = Array(size).fill(0);

  function build(idx, zeros, ones) {
    if (idx === size) {
      lines.push(cur.slice());
      return;
    }
    for (const v of [0, 1]) {
      if (v === 0 && zeros >= half) continue;
      if (v === 1 && ones >= half) continue;
      if (idx >= 2 && cur[idx - 1] === v && cur[idx - 2] === v) continue;
      cur[idx] = v;
      build(idx + 1, zeros + (v === 0 ? 1 : 0), ones + (v === 1 ? 1 : 0));
    }
  }

  build(0, 0, 0);
  VALID_LINE_CACHE.set(size, lines);
  return lines;
}

export function evaluateBoard(grid) {
  const size = grid.length;
  const half = size / 2;
  const tripleCells = new Set();
  const balanceErrorRows = new Set();
  const balanceErrorCols = new Set();
  const duplicateRows = new Set();
  const duplicateCols = new Set();
  let emptyCount = 0;

  // Rows: triples, balance, uniqueness
  const completedRows = new Map();
  for (let r = 0; r < size; r += 1) {
    let zeros = 0;
    let ones = 0;
    let complete = true;
    for (let c = 0; c < size; c += 1) {
      const v = grid[r][c];
      if (v === EMPTY) {
        emptyCount += 1;
        complete = false;
      } else if (v === ZERO) {
        zeros += 1;
      } else if (v === ONE) {
        ones += 1;
      }
      if (c >= 2 && v !== EMPTY && grid[r][c - 1] === v && grid[r][c - 2] === v) {
        tripleCells.add(`${r},${c - 2}`);
        tripleCells.add(`${r},${c - 1}`);
        tripleCells.add(`${r},${c}`);
      }
    }
    if (zeros > half || ones > half) balanceErrorRows.add(r);
    if (complete) {
      const key = grid[r].join('');
      if (completedRows.has(key)) {
        duplicateRows.add(r);
        duplicateRows.add(completedRows.get(key));
      } else {
        completedRows.set(key, r);
      }
    }
  }

  // Columns: triples, balance, uniqueness
  const completedCols = new Map();
  for (let c = 0; c < size; c += 1) {
    let zeros = 0;
    let ones = 0;
    let complete = true;
    let key = '';
    for (let r = 0; r < size; r += 1) {
      const v = grid[r][c];
      if (v === EMPTY) {
        complete = false;
      } else if (v === ZERO) {
        zeros += 1;
        key += '0';
      } else if (v === ONE) {
        ones += 1;
        key += '1';
      }
      if (r >= 2 && v !== EMPTY && grid[r - 1][c] === v && grid[r - 2][c] === v) {
        tripleCells.add(`${r - 2},${c}`);
        tripleCells.add(`${r - 1},${c}`);
        tripleCells.add(`${r},${c}`);
      }
    }
    if (zeros > half || ones > half) balanceErrorCols.add(c);
    if (complete) {
      if (completedCols.has(key)) {
        duplicateCols.add(c);
        duplicateCols.add(completedCols.get(key));
      } else {
        completedCols.set(key, c);
      }
    }
  }

  const noTriples = tripleCells.size === 0;
  const balanced = balanceErrorRows.size === 0 && balanceErrorCols.size === 0;
  const uniqueLines = duplicateRows.size === 0 && duplicateCols.size === 0;
  const solved = emptyCount === 0 && noTriples && balanced && uniqueLines;

  return {
    emptyCount,
    tripleCells,
    balanceErrorRows,
    balanceErrorCols,
    duplicateRows,
    duplicateCols,
    noTriples,
    balanced,
    uniqueLines,
    solved,
  };
}

// Exact constraint-propagation + MRV backtracking solver
export function findSolutions(givens, limit = 2) {
  const size = givens.length;
  const half = size / 2;
  const found = [];

  function setCell(g, r, c, val) {
    if (g[r][c] === val) return true;
    if (g[r][c] !== EMPTY) return false;
    g[r][c] = val;
    return true;
  }

  function propagate(g) {
    let changed = true;
    while (changed) {
      changed = false;

      // 1. Row triples & balance
      const fullRows = [];
      for (let r = 0; r < size; r += 1) {
        let z = 0;
        let o = 0;
        for (let c = 0; c < size; c += 1) {
          const v = g[r][c];
          if (v === ZERO) z += 1;
          else if (v === ONE) o += 1;

          // Check windows of length 3 ending at c
          if (c >= 2) {
            const a = g[r][c - 2];
            const b = g[r][c - 1];
            const d = g[r][c];
            if (a !== EMPTY && a === b && b === d) return false;
            if (a !== EMPTY && a === b && d === EMPTY) {
              if (!setCell(g, r, c, 1 - a)) return false;
              changed = true;
            } else if (b !== EMPTY && b === d && a === EMPTY) {
              if (!setCell(g, r, c - 2, 1 - b)) return false;
              changed = true;
            } else if (a !== EMPTY && a === d && b === EMPTY) {
              if (!setCell(g, r, c - 1, 1 - a)) return false;
              changed = true;
            }
          }
        }
        if (z > half || o > half) return false;
        if (z + o < size) {
          if (z === half) {
            for (let c = 0; c < size; c += 1) {
              if (g[r][c] === EMPTY) {
                g[r][c] = ONE;
                changed = true;
              }
            }
          } else if (o === half) {
            for (let c = 0; c < size; c += 1) {
              if (g[r][c] === EMPTY) {
                g[r][c] = ZERO;
                changed = true;
              }
            }
          }
        } else {
          fullRows.push(r);
        }
      }

      // Check duplicate completed rows + avoid duplicating a completed row when 2 cells remain
      const rowKeys = new Set();
      for (const r of fullRows) {
        const key = g[r].join('');
        if (rowKeys.has(key)) return false;
        rowKeys.add(key);
      }

      // 2. Column triples & balance
      const fullCols = [];
      for (let c = 0; c < size; c += 1) {
        let z = 0;
        let o = 0;
        for (let r = 0; r < size; r += 1) {
          const v = g[r][c];
          if (v === ZERO) z += 1;
          else if (v === ONE) o += 1;

          if (r >= 2) {
            const a = g[r - 2][c];
            const b = g[r - 1][c];
            const d = g[r][c];
            if (a !== EMPTY && a === b && b === d) return false;
            if (a !== EMPTY && a === b && d === EMPTY) {
              if (!setCell(g, r, c, 1 - a)) return false;
              changed = true;
            } else if (b !== EMPTY && b === d && a === EMPTY) {
              if (!setCell(g, r - 2, c, 1 - b)) return false;
              changed = true;
            } else if (a !== EMPTY && a === d && b === EMPTY) {
              if (!setCell(g, r - 1, c, 1 - a)) return false;
              changed = true;
            }
          }
        }
        if (z > half || o > half) return false;
        if (z + o < size) {
          if (z === half) {
            for (let r = 0; r < size; r += 1) {
              if (g[r][c] === EMPTY) {
                g[r][c] = ONE;
                changed = true;
              }
            }
          } else if (o === half) {
            for (let r = 0; r < size; r += 1) {
              if (g[r][c] === EMPTY) {
                g[r][c] = ZERO;
                changed = true;
              }
            }
          }
        } else {
          fullCols.push(c);
        }
      }

      const colKeys = new Set();
      for (const c of fullCols) {
        let key = '';
        for (let r = 0; r < size; r += 1) key += g[r][c];
        if (colKeys.has(key)) return false;
        colKeys.add(key);
      }

      // 3. Almost-complete line uniqueness pruning (2 empty slots matching a full line)
      if (!changed && fullRows.length > 0) {
        for (let r = 0; r < size; r += 1) {
          const empties = [];
          for (let c = 0; c < size; c += 1) {
            if (g[r][c] === EMPTY) empties.push(c);
          }
          if (empties.length !== 2) continue;
          for (const fr of fullRows) {
            let match = true;
            for (let c = 0; c < size; c += 1) {
              if (g[r][c] !== EMPTY && g[r][c] !== g[fr][c]) {
                match = false;
                break;
              }
            }
            if (match) {
              const [c1, c2] = empties;
              if (!setCell(g, r, c1, 1 - g[fr][c1])) return false;
              if (!setCell(g, r, c2, 1 - g[fr][c2])) return false;
              changed = true;
              break;
            }
          }
        }
      }
      if (!changed && fullCols.length > 0) {
        for (let c = 0; c < size; c += 1) {
          const empties = [];
          for (let r = 0; r < size; r += 1) {
            if (g[r][c] === EMPTY) empties.push(r);
          }
          if (empties.length !== 2) continue;
          for (const fc of fullCols) {
            let match = true;
            for (let r = 0; r < size; r += 1) {
              if (g[r][c] !== EMPTY && g[r][c] !== g[r][fc]) {
                match = false;
                break;
              }
            }
            if (match) {
              const [r1, r2] = empties;
              if (!setCell(g, r1, c, 1 - g[r1][fc])) return false;
              if (!setCell(g, r2, c, 1 - g[r2][fc])) return false;
              changed = true;
              break;
            }
          }
        }
      }
    }
    return true;
  }

  function dfs(g) {
    if (found.length >= limit) return;
    const work = clone2D(g);
    if (!propagate(work)) return;

    // Pick empty cell in the tightest incomplete row/column
    let pick = null;
    let bestEmpty = Infinity;
    for (let r = 0; r < size; r += 1) {
      let cnt = 0;
      let firstC = -1;
      for (let c = 0; c < size; c += 1) {
        if (work[r][c] === EMPTY) {
          if (firstC === -1) firstC = c;
          cnt += 1;
        }
      }
      if (cnt > 0 && cnt < bestEmpty) {
        bestEmpty = cnt;
        pick = [r, firstC];
        if (cnt <= 2) break;
      }
    }

    if (!pick) {
      if (evaluateBoard(work).solved) {
        found.push(work);
      }
      return;
    }

    const [pr, pc] = pick;
    work[pr][pc] = ZERO;
    dfs(work);
    if (found.length >= limit) return;
    work[pr][pc] = ONE;
    dfs(work);
  }

  dfs(givens);
  return found;
}

export function countSolutions(givens, limit = 2) {
  return findSolutions(givens, limit).length;
}

function generateCompleteSolution(size, rng) {
  const validLines = getValidLines(size);
  const half = size / 2;
  const grid = Array(size).fill(null);
  const usedRows = new Set();
  const colZeros = Array(size).fill(0);
  const colOnes = Array(size).fill(0);

  function fillRow(r) {
    if (r === size) {
      // Verify all columns are distinct
      const colSet = new Set();
      for (let c = 0; c < size; c += 1) {
        let key = '';
        for (let rr = 0; rr < size; rr += 1) key += grid[rr][c];
        if (colSet.has(key)) return false;
        colSet.add(key);
      }
      return true;
    }

    const order = rng.shuffle(validLines.slice());
    for (const line of order) {
      const key = line.join('');
      if (usedRows.has(key)) continue;

      let ok = true;
      for (let c = 0; c < size; c += 1) {
        const v = line[c];
        if (v === 0 && colZeros[c] + 1 > half) {
          ok = false;
          break;
        }
        if (v === 1 && colOnes[c] + 1 > half) {
          ok = false;
          break;
        }
        if (r >= 2 && grid[r - 1][c] === v && grid[r - 2][c] === v) {
          ok = false;
          break;
        }
      }
      if (!ok) continue;

      grid[r] = line;
      usedRows.add(key);
      for (let c = 0; c < size; c += 1) {
        if (line[c] === 0) colZeros[c] += 1;
        else colOnes[c] += 1;
      }

      if (fillRow(r + 1)) return true;

      usedRows.delete(key);
      for (let c = 0; c < size; c += 1) {
        if (line[c] === 0) colZeros[c] -= 1;
        else colOnes[c] -= 1;
      }
      grid[r] = null;
    }
    return false;
  }

  if (!fillRow(0)) return null;
  return grid.map((row) => row.slice());
}

export function generatePuzzle(difficulty = 'easy', rng = createRng(1)) {
  const diff = VALID_DIFFICULTIES.includes(difficulty) ? difficulty : 'easy';
  const size = DIFFICULTY_SIZE[diff];
  const solution = generateCompleteSolution(size, rng);
  if (!solution) {
    throw new Error(`Failed to generate Binary Puzzle solution for difficulty: ${diff}`);
  }

  const givens = clone2D(solution);
  const coords = [];
  for (let r = 0; r < size; r += 1) {
    for (let c = 0; c < size; c += 1) coords.push([r, c]);
  }

  const targetEmptyRatio = diff === 'easy' ? 0.58 : diff === 'medium' ? 0.66 : 0.74;
  const maxEmpty = Math.floor(size * size * targetEmptyRatio);
  let removed = 0;

  for (const [r, c] of rng.shuffle(coords)) {
    if (removed >= maxEmpty) break;
    const backup = givens[r][c];
    givens[r][c] = EMPTY;
    if (countSolutions(givens, 2) === 1) {
      removed += 1;
    } else {
      givens[r][c] = backup;
    }
  }

  return { difficulty: diff, size, givens, solution };
}

export function createStateFromPuzzle(puzzle, options = {}) {
  const size = puzzle.givens.length;
  const difficulty = VALID_DIFFICULTIES.includes(options.difficulty)
    ? options.difficulty
    : puzzle.difficulty || 'easy';
  const givens = clone2D(puzzle.givens);
  const grid = options.grid ? clone2D(options.grid) : clone2D(givens);
  const check = evaluateBoard(grid);

  return {
    difficulty,
    size,
    seed: options.seed ?? 'custom',
    givens,
    grid,
    solution: clone2D(puzzle.solution),
    history: [],
    status: check.solved ? 'won' : 'playing',
    hintsUsed: 0,
    moves: 0,
  };
}

export function createInitialState(options = {}) {
  const difficulty = VALID_DIFFICULTIES.includes(options.difficulty) ? options.difficulty : 'easy';
  const seed = options.seed ?? `binary-${difficulty}-1`;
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
  if (state.givens[r][c] !== EMPTY) {
    return { ok: false, state, reason: 'given_cell' };
  }
  if (![EMPTY, ZERO, ONE].includes(value)) {
    return { ok: false, state, reason: 'invalid_value' };
  }
  if (state.grid[r][c] === value) {
    return { ok: true, state };
  }

  const nextGrid = clone2D(state.grid);
  nextGrid[r][c] = value;
  const check = evaluateBoard(nextGrid);

  return {
    ok: true,
    state: {
      ...state,
      grid: nextGrid,
      history: [...state.history, clone2D(state.grid)],
      status: check.solved ? 'won' : 'playing',
      moves: state.moves + 1,
    },
  };
}

export function cycleCellValue(state, r, c, reverse = false) {
  if (!state || r < 0 || r >= state.size || c < 0 || c >= state.size) {
    return { ok: false, state, reason: 'out_of_bounds' };
  }
  const cur = state.grid[r][c];
  let next;
  if (!reverse) {
    next = cur === EMPTY ? ZERO : cur === ZERO ? ONE : EMPTY;
  } else {
    next = cur === EMPTY ? ONE : cur === ONE ? ZERO : EMPTY;
  }
  return setCellValue(state, r, c, next);
}

export function applyHint(state) {
  if (!state || state.status !== 'playing') {
    return { ok: false, state, reason: 'game_over' };
  }

  // First fix any wrong user entry, then fill first empty cell
  for (let r = 0; r < state.size; r += 1) {
    for (let c = 0; c < state.size; c += 1) {
      if (state.givens[r][c] !== EMPTY) continue;
      if (state.grid[r][c] !== EMPTY && state.grid[r][c] !== state.solution[r][c]) {
        const res = setCellValue(state, r, c, state.solution[r][c]);
        return { ...res, state: { ...res.state, hintsUsed: state.hintsUsed + 1 } };
      }
    }
  }
  for (let r = 0; r < state.size; r += 1) {
    for (let c = 0; c < state.size; c += 1) {
      if (state.givens[r][c] !== EMPTY) continue;
      if (state.grid[r][c] === EMPTY) {
        const res = setCellValue(state, r, c, state.solution[r][c]);
        return { ...res, state: { ...res.state, hintsUsed: state.hintsUsed + 1 } };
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
      grid: clone2D(prev),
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
