import { createRng } from '../../shared/js/rng.js';

export const VALID_DIFFICULTIES = Object.freeze(['easy', 'medium', 'hard']);

// Clean Kakuro templates: '#' = block/clue cell, '.' = playable white cell.
// Every white cell belongs to both a horizontal run (len >= 2) and a vertical run (len >= 2).
export const TEMPLATES = Object.freeze({
  easy: [
    ['#####', '#..##', '#...#', '##..#', '#####'],
    ['#####', '##..#', '#...#', '#..##', '#####'],
    ['#####', '#...#', '#...#', '#..##', '#####'],
  ],
  medium: [
    ['######', '#..###', '#....#', '##...#', '###..#', '######'],
    ['######', '###..#', '#....#', '#...##', '#..###', '######'],
    ['######', '#..###', '#...##', '##...#', '###..#', '######'],
  ],
  hard: [
    ['#######', '#...###', '#....##', '#..#..#', '##....#', '###...#', '#######'],
    ['#######', '###...#', '##....#', '#..#..#', '#....##', '#...###', '#######'],
  ],
});

// Precomputed min/max sum for k distinct digits from 1..9
const MIN_SUM = [0, 1, 3, 6, 10, 15, 21, 28, 36, 45];
const MAX_SUM = [0, 9, 17, 24, 30, 35, 39, 42, 44, 45];

function cloneGrid(grid) {
  return grid.map((row) => row.slice());
}

function cloneNotes(notes) {
  return notes.map((row) => row.map((cell) => cell.slice()));
}

function emptyNotes(rows, cols) {
  return Array.from({ length: rows }, () => Array.from({ length: cols }, () => []));
}

export function extractRuns(layout) {
  const rows = layout.length;
  const cols = layout[0].length;
  const runs = [];
  let nextId = 0;

  // Across runs
  for (let r = 0; r < rows; r += 1) {
    let c = 0;
    while (c < cols) {
      if (layout[r][c] === '.') {
        const startC = c;
        const cells = [];
        while (c < cols && layout[r][c] === '.') {
          cells.push([r, c]);
          c += 1;
        }
        if (cells.length >= 2) {
          runs.push({ id: nextId++, dir: 'across', cluePos: [r, startC - 1], sum: 0, cells });
        }
      } else {
        c += 1;
      }
    }
  }

  // Down runs
  for (let c = 0; c < cols; c += 1) {
    let r = 0;
    while (r < rows) {
      if (layout[r][c] === '.') {
        const startR = r;
        const cells = [];
        while (r < rows && layout[r][c] === '.') {
          cells.push([r, c]);
          r += 1;
        }
        if (cells.length >= 2) {
          runs.push({ id: nextId++, dir: 'down', cluePos: [startR - 1, c], sum: 0, cells });
        }
      } else {
        r += 1;
      }
    }
  }

  return runs;
}

function buildCellRunMap(rows, cols, runs) {
  const acrossRun = Array.from({ length: rows }, () => Array(cols).fill(-1));
  const downRun = Array.from({ length: rows }, () => Array(cols).fill(-1));
  for (const run of runs) {
    for (const [r, c] of run.cells) {
      if (run.dir === 'across') acrossRun[r][c] = run.id;
      else downRun[r][c] = run.id;
    }
  }
  return { acrossRun, downRun };
}

function minRemainingSum(usedMask, count) {
  let sum = 0;
  let picked = 0;
  for (let d = 1; d <= 9 && picked < count; d += 1) {
    if (!(usedMask & (1 << d))) {
      sum += d;
      picked += 1;
    }
  }
  return picked === count ? sum : Infinity;
}

function maxRemainingSum(usedMask, count) {
  let sum = 0;
  let picked = 0;
  for (let d = 9; d >= 1 && picked < count; d -= 1) {
    if (!(usedMask & (1 << d))) {
      sum += d;
      picked += 1;
    }
  }
  return picked === count ? sum : -Infinity;
}

export function findSolutions(puzzle, limit = 2) {
  const { rows, cols, layout, runs } = puzzle;
  const { acrossRun, downRun } = buildCellRunMap(rows, cols, runs);

  const whiteCells = [];
  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      if (layout[r][c] === '.') whiteCells.push([r, c]);
    }
  }

  const runUsed = new Int32Array(runs.length);
  const runSum = new Int32Array(runs.length);
  const runRem = Int32Array.from(runs, (r) => r.cells.length);
  const grid = Array.from({ length: rows }, () => Array(cols).fill(0));
  const found = [];

  function canRunFinish(runId, addDigit) {
    const bit = 1 << addDigit;
    const used = runUsed[runId];
    if (used & bit) return false;
    const newUsed = used | bit;
    const remAfter = runRem[runId] - 1;
    const need = runs[runId].sum - (runSum[runId] + addDigit);
    if (remAfter === 0) return need === 0;
    if (need < MIN_SUM[remAfter] || need > MAX_SUM[remAfter]) return false;
    return need >= minRemainingSum(newUsed, remAfter) && need <= maxRemainingSum(newUsed, remAfter);
  }

  function dfs(filledCount) {
    if (found.length >= limit) return;
    if (filledCount === whiteCells.length) {
      found.push(cloneGrid(grid));
      return;
    }

    // MRV: choose empty white cell with fewest legal digits
    let bestIdx = -1;
    let bestMask = 0;
    let bestCount = 10;

    for (let i = 0; i < whiteCells.length; i += 1) {
      const [r, c] = whiteCells[i];
      if (grid[r][c] !== 0) continue;
      const aId = acrossRun[r][c];
      const dId = downRun[r][c];
      let mask = 0;
      let cnt = 0;
      for (let d = 1; d <= 9; d += 1) {
        if (canRunFinish(aId, d) && canRunFinish(dId, d)) {
          mask |= 1 << d;
          cnt += 1;
        }
      }
      if (cnt === 0) return;
      if (cnt < bestCount) {
        bestCount = cnt;
        bestIdx = i;
        bestMask = mask;
        if (cnt === 1) break;
      }
    }

    const [r, c] = whiteCells[bestIdx];
    const aId = acrossRun[r][c];
    const dId = downRun[r][c];

    for (let d = 1; d <= 9; d += 1) {
      if (!(bestMask & (1 << d))) continue;
      const bit = 1 << d;
      grid[r][c] = d;
      runUsed[aId] |= bit;
      runSum[aId] += d;
      runRem[aId] -= 1;
      runUsed[dId] |= bit;
      runSum[dId] += d;
      runRem[dId] -= 1;

      dfs(filledCount + 1);

      grid[r][c] = 0;
      runUsed[aId] &= ~bit;
      runSum[aId] -= d;
      runRem[aId] += 1;
      runUsed[dId] &= ~bit;
      runSum[dId] -= d;
      runRem[dId] += 1;

      if (found.length >= limit) return;
    }
  }

  dfs(0);
  return found;
}

export function countSolutions(puzzle, limit = 2) {
  return findSolutions(puzzle, limit).length;
}

function buildCluesMatrix(rows, cols, runs) {
  const clues = Array.from({ length: rows }, () => Array(cols).fill(null));
  for (const run of runs) {
    const [cr, cc] = run.cluePos;
    if (!clues[cr][cc]) clues[cr][cc] = {};
    if (run.dir === 'across') clues[cr][cc].right = run.sum;
    else clues[cr][cc].down = run.sum;
  }
  return clues;
}

function fillRandomSolution(layout, runs, rng) {
  const rows = layout.length;
  const cols = layout[0].length;
  const { acrossRun, downRun } = buildCellRunMap(rows, cols, runs);
  const whiteCells = [];
  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      if (layout[r][c] === '.') whiteCells.push([r, c]);
    }
  }

  const grid = Array.from({ length: rows }, () => Array(cols).fill(0));
  const runUsed = new Int32Array(runs.length);

  // Bias slightly toward polarized digits (1,2,8,9) so run sums naturally yield unique solutions fast!
  const pool = [1, 2, 3, 4, 5, 6, 7, 8, 9];

  function dfs(idx) {
    if (idx === whiteCells.length) return true;
    const [r, c] = whiteCells[idx];
    const aId = acrossRun[r][c];
    const dId = downRun[r][c];
    const forbidden = runUsed[aId] | runUsed[dId];

    // Weight extreme digits higher for crisp unique Kakuro sums
    const candidates = rng.shuffle(pool).sort((x, y) => {
      const exX = Math.abs(x - 5);
      const exY = Math.abs(y - 5);
      return rng.next() < 0.65 ? exY - exX : 0;
    });

    for (const d of candidates) {
      const bit = 1 << d;
      if (forbidden & bit) continue;
      grid[r][c] = d;
      runUsed[aId] |= bit;
      runUsed[dId] |= bit;
      if (dfs(idx + 1)) return true;
      grid[r][c] = 0;
      runUsed[aId] &= ~bit;
      runUsed[dId] &= ~bit;
    }
    return false;
  }

  return dfs(0) ? grid : null;
}

function buildPuzzleFromSolution(diff, layout, baseRuns, solution) {
  const rows = layout.length;
  const cols = layout[0].length;
  const runs = baseRuns.map((run) => ({
    ...run,
    sum: run.cells.reduce((acc, [r, c]) => acc + solution[r][c], 0),
  }));
  return {
    difficulty: diff,
    rows,
    cols,
    layout: layout.slice(),
    runs,
    clues: buildCluesMatrix(rows, cols, runs),
    solution: cloneGrid(solution),
  };
}

export function generatePuzzle(difficulty = 'medium', rng = createRng(1)) {
  const diff = VALID_DIFFICULTIES.includes(difficulty) ? difficulty : 'medium';
  const templates = TEMPLATES[diff];
  const startIdx = rng.int(0, templates.length - 1);

  for (let restart = 0; restart < 120; restart += 1) {
    const layout = templates[(startIdx + Math.floor(restart / 40)) % templates.length];
    const rows = layout.length;
    const cols = layout[0].length;
    const baseRuns = extractRuns(layout);
    const { acrossRun, downRun } = buildCellRunMap(rows, cols, baseRuns);

    const solution = fillRandomSolution(layout, baseRuns, rng);
    if (!solution) continue;

    // Repair ambiguities by mutating cells that differ between two competing solutions!
    for (let repair = 0; repair < 25; repair += 1) {
      const puzzle = buildPuzzleFromSolution(diff, layout, baseRuns, solution);
      const sols = findSolutions(puzzle, 2);
      if (sols.length === 1) {
        return puzzle;
      }
      if (sols.length < 2) break;

      const diffCells = [];
      for (let r = 0; r < rows; r += 1) {
        for (let c = 0; c < cols; c += 1) {
          if (layout[r][c] === '.' && sols[0][r][c] !== sols[1][r][c]) {
            diffCells.push([r, c]);
          }
        }
      }
      if (diffCells.length === 0) break;

      const [mr, mc] = rng.pick(diffCells);
      const used = new Set();
      for (const [rr, cc] of baseRuns[acrossRun[mr][mc]].cells) {
        if (rr !== mr || cc !== mc) used.add(solution[rr][cc]);
      }
      for (const [rr, cc] of baseRuns[downRun[mr][mc]].cells) {
        if (rr !== mr || cc !== mc) used.add(solution[rr][cc]);
      }
      const choices = [1, 2, 9, 8, 3, 7, 4, 6, 5].filter((d) => d !== solution[mr][mc] && !used.has(d));
      if (choices.length === 0) break;
      solution[mr][mc] = rng.pick(choices.slice(0, Math.min(4, choices.length)));
    }
  }

  throw new Error(`Failed to generate unique Kakuro puzzle for difficulty: ${diff}`);
}

export function getRunStatus(runs, grid) {
  const duplicateCells = new Set();
  const sumErrorCells = new Set();
  const badRunIds = new Set();
  let allCompleteAndValid = true;

  for (const run of runs) {
    const seen = new Map();
    let sum = 0;
    let emptyCount = 0;
    let hasDup = false;

    for (const [r, c] of run.cells) {
      const v = grid[r][c];
      if (v === 0) {
        emptyCount += 1;
      } else {
        sum += v;
        if (seen.has(v)) {
          hasDup = true;
          duplicateCells.add(`${r},${c}`);
          duplicateCells.add(seen.get(v));
        } else {
          seen.set(v, `${r},${c}`);
        }
      }
    }

    const overflow = emptyCount > 0 && sum >= run.sum;
    const wrongComplete = emptyCount === 0 && sum !== run.sum;
    if (hasDup || overflow || wrongComplete) {
      badRunIds.add(run.id);
      if (overflow || wrongComplete) {
        for (const [r, c] of run.cells) {
          if (grid[r][c] !== 0) sumErrorCells.add(`${r},${c}`);
        }
      }
    }
    if (emptyCount > 0 || hasDup || sum !== run.sum) {
      allCompleteAndValid = false;
    }
  }

  const conflictCells = new Set([...duplicateCells, ...sumErrorCells]);
  return { duplicateCells, sumErrorCells, conflictCells, badRunIds, solved: allCompleteAndValid };
}

export function createStateFromPuzzle(puzzle, options = {}) {
  const grid = options.grid
    ? cloneGrid(options.grid)
    : Array.from({ length: puzzle.rows }, () => Array(puzzle.cols).fill(0));
  const runCheck = getRunStatus(puzzle.runs, grid);

  return {
    difficulty: puzzle.difficulty || 'medium',
    seed: options.seed ?? 'custom',
    rows: puzzle.rows,
    cols: puzzle.cols,
    layout: puzzle.layout.slice(),
    clues: puzzle.clues,
    runs: puzzle.runs,
    grid,
    solution: cloneGrid(puzzle.solution),
    notes: emptyNotes(puzzle.rows, puzzle.cols),
    history: [],
    status: runCheck.solved ? 'won' : 'playing',
    hintsUsed: 0,
    moves: 0,
  };
}

export function createInitialState(options = {}) {
  const difficulty = VALID_DIFFICULTIES.includes(options.difficulty) ? options.difficulty : 'medium';
  const seed = options.seed ?? `kakuro-${difficulty}-1`;
  const puzzle = generatePuzzle(difficulty, createRng(seed));
  return createStateFromPuzzle(puzzle, { seed });
}

export function setCellValue(state, r, c, digit) {
  if (!state || state.status !== 'playing') {
    return { ok: false, state, reason: 'game_over' };
  }
  if (r < 0 || r >= state.rows || c < 0 || c >= state.cols) {
    return { ok: false, state, reason: 'out_of_bounds' };
  }
  if (state.layout[r][c] !== '.') {
    return { ok: false, state, reason: 'blocked_cell' };
  }
  if (!Number.isInteger(digit) || digit < 0 || digit > 9) {
    return { ok: false, state, reason: 'invalid_digit' };
  }
  if (state.grid[r][c] === digit) {
    return { ok: true, state };
  }

  const nextGrid = cloneGrid(state.grid);
  const nextNotes = cloneNotes(state.notes);
  nextGrid[r][c] = digit;
  if (digit > 0) {
    nextNotes[r][c] = [];
  }

  const runCheck = getRunStatus(state.runs, nextGrid);
  return {
    ok: true,
    state: {
      ...state,
      grid: nextGrid,
      notes: nextNotes,
      history: [...state.history, { grid: cloneGrid(state.grid), notes: cloneNotes(state.notes) }],
      status: runCheck.solved ? 'won' : 'playing',
      moves: state.moves + 1,
    },
  };
}

export function toggleCellNote(state, r, c, digit) {
  if (!state || state.status !== 'playing') {
    return { ok: false, state, reason: 'game_over' };
  }
  if (r < 0 || r >= state.rows || c < 0 || c >= state.cols || state.layout[r][c] !== '.') {
    return { ok: false, state, reason: 'blocked_cell' };
  }
  if (!Number.isInteger(digit) || digit < 1 || digit > 9) {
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
      pr < state.rows &&
      pc >= 0 &&
      pc < state.cols &&
      state.layout[pr][pc] === '.' &&
      state.grid[pr][pc] !== state.solution[pr][pc]
    ) {
      target = [pr, pc];
    }
  }

  if (!target) {
    for (let r = 0; r < state.rows && !target; r += 1) {
      for (let c = 0; c < state.cols; c += 1) {
        if (state.layout[r][c] === '.' && state.grid[r][c] === 0) {
          target = [r, c];
          break;
        }
      }
    }
  }
  if (!target) {
    for (let r = 0; r < state.rows && !target; r += 1) {
      for (let c = 0; c < state.cols; c += 1) {
        if (state.layout[r][c] === '.' && state.grid[r][c] !== state.solution[r][c]) {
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
    grid: Array.from({ length: state.rows }, () => Array(state.cols).fill(0)),
    notes: emptyNotes(state.rows, state.cols),
    history: [],
    status: 'playing',
    hintsUsed: 0,
    moves: 0,
  };
}
