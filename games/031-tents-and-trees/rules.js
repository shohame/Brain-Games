import { createRng } from '../../shared/js/rng.js';

export const EMPTY = 0;
export const TENT = 1;
export const GRASS = 2;

export const VALID_DIFFICULTIES = Object.freeze(['easy', 'medium', 'hard']);
export const DIFFICULTY_SIZE = Object.freeze({
  easy: 6,
  medium: 8,
  hard: 10,
});

const ORTHO_DIRS = Object.freeze([
  [-1, 0],
  [1, 0],
  [0, -1],
  [0, 1],
]);

const ALL_8_DIRS = Object.freeze([
  [-1, -1],
  [-1, 0],
  [-1, 1],
  [0, -1],
  [0, 1],
  [1, -1],
  [1, 0],
  [1, 1],
]);

function clone2D(grid) {
  return grid.map((row) => row.slice());
}

function emptyGrid(size, fill = EMPTY) {
  return Array.from({ length: size }, () => Array(size).fill(fill));
}

export function hasPerfectTreeTentMatching(trees, marks) {
  const size = trees.length;
  const treeList = [];
  const tentIndex = new Map();
  let tentCount = 0;

  for (let r = 0; r < size; r += 1) {
    for (let c = 0; c < size; c += 1) {
      if (trees[r][c]) treeList.push([r, c]);
      else if (marks[r][c] === TENT) {
        tentIndex.set(`${r},${c}`, tentCount);
        tentCount += 1;
      }
    }
  }

  const treeCount = treeList.length;
  if (treeCount === 0 && tentCount === 0) {
    return { matched: true, matchCount: 0, treeCount: 0, tentCount: 0 };
  }

  // Build bipartite adjacency list: tree i -> orthogonally adjacent tent indices
  const adj = treeList.map(([r, c]) => {
    const list = [];
    for (const [dr, dc] of ORTHO_DIRS) {
      const key = `${r + dr},${c + dc}`;
      if (tentIndex.has(key)) list.push(tentIndex.get(key));
    }
    return list;
  });

  // Kuhn's augmenting path bipartite matching
  const matchTent = Array(tentCount).fill(-1);
  function augment(u, seen) {
    for (const v of adj[u]) {
      if (seen[v]) continue;
      seen[v] = true;
      if (matchTent[v] === -1 || augment(matchTent[v], seen)) {
        matchTent[v] = u;
        return true;
      }
    }
    return false;
  }

  let matchCount = 0;
  for (let i = 0; i < treeCount; i += 1) {
    const seen = Array(tentCount).fill(false);
    if (augment(i, seen)) matchCount += 1;
  }

  return {
    matched: matchCount === treeCount && tentCount === treeCount,
    matchCount,
    treeCount,
    tentCount,
  };
}

export function evaluateBoard(trees, rowClues, colClues, marks) {
  const size = trees.length;
  const rowCounts = Array(size).fill(0);
  const colCounts = Array(size).fill(0);
  const touchingTents = new Set();
  const unattachedTents = new Set();

  for (let r = 0; r < size; r += 1) {
    for (let c = 0; c < size; c += 1) {
      if (trees[r][c] || marks[r][c] !== TENT) continue;
      rowCounts[r] += 1;
      colCounts[c] += 1;

      let hasAdjTree = false;
      for (const [dr, dc] of ORTHO_DIRS) {
        const nr = r + dr;
        const nc = c + dc;
        if (nr >= 0 && nr < size && nc >= 0 && nc < size && trees[nr][nc]) {
          hasAdjTree = true;
          break;
        }
      }
      if (!hasAdjTree) unattachedTents.add(`${r},${c}`);

      for (const [dr, dc] of ALL_8_DIRS) {
        const nr = r + dr;
        const nc = c + dc;
        if (nr >= 0 && nr < size && nc >= 0 && nc < size && !trees[nr][nc] && marks[nr][nc] === TENT) {
          touchingTents.add(`${r},${c}`);
          touchingTents.add(`${nr},${nc}`);
        }
      }
    }
  }

  const rowStatus = rowCounts.map((cnt, r) =>
    cnt === rowClues[r] ? 'ok' : cnt > rowClues[r] ? 'err' : 'open',
  );
  const colStatus = colCounts.map((cnt, c) =>
    cnt === colClues[c] ? 'ok' : cnt > colClues[c] ? 'err' : 'open',
  );

  const countsMatched =
    rowStatus.every((s) => s === 'ok') && colStatus.every((s) => s === 'ok');
  const countsError =
    rowStatus.some((s) => s === 'err') || colStatus.some((s) => s === 'err');
  const noTouching = touchingTents.size === 0;
  const matching = hasPerfectTreeTentMatching(trees, marks);
  const solved =
    countsMatched && noTouching && unattachedTents.size === 0 && matching.matched;

  return {
    rowCounts,
    colCounts,
    rowStatus,
    colStatus,
    touchingTents,
    unattachedTents,
    countsMatched,
    countsError,
    noTouching,
    matching,
    solved,
  };
}

// Exact solver with constraint propagation + MRV backtracking + bipartite matching check
// cell values: -1 unknown, 0 grass (no tent), 1 tent
export function findSolutions(trees, rowClues, colClues, limit = 2) {
  const size = trees.length;
  const found = [];

  const treeList = [];
  const init = Array.from({ length: size }, (_, r) =>
    Array.from({ length: size }, (__, c) => {
      if (trees[r][c]) {
        treeList.push([r, c]);
        return 0;
      }
      // Must be orthogonally adjacent to at least one tree to ever hold a tent
      for (const [dr, dc] of ORTHO_DIRS) {
        const nr = r + dr;
        const nc = c + dc;
        if (nr >= 0 && nr < size && nc >= 0 && nc < size && trees[nr][nc]) {
          return -1;
        }
      }
      return 0;
    }),
  );

  const treeNeighbors = treeList.map(([r, c]) => {
    const nbs = [];
    for (const [dr, dc] of ORTHO_DIRS) {
      const nr = r + dr;
      const nc = c + dc;
      if (nr >= 0 && nr < size && nc >= 0 && nc < size && !trees[nr][nc]) {
        nbs.push([nr, nc]);
      }
    }
    return nbs;
  });

  function placeTent(grid, r, c) {
    if (grid[r][c] === 0) return false;
    if (grid[r][c] === 1) return true;
    grid[r][c] = 1;
    for (const [dr, dc] of ALL_8_DIRS) {
      const nr = r + dr;
      const nc = c + dc;
      if (nr >= 0 && nr < size && nc >= 0 && nc < size) {
        if (grid[nr][nc] === 1) return false;
        grid[nr][nc] = 0;
      }
    }
    return true;
  }

  function propagate(grid) {
    let changed = true;
    while (changed) {
      changed = false;

      // Row counts
      for (let r = 0; r < size; r += 1) {
        let on = 0;
        const unk = [];
        for (let c = 0; c < size; c += 1) {
          if (grid[r][c] === 1) on += 1;
          else if (grid[r][c] === -1) unk.push(c);
        }
        if (on > rowClues[r] || on + unk.length < rowClues[r]) return false;
        if (unk.length > 0) {
          if (on === rowClues[r]) {
            for (const c of unk) grid[r][c] = 0;
            changed = true;
          } else if (on + unk.length === rowClues[r]) {
            for (const c of unk) {
              if (!placeTent(grid, r, c)) return false;
            }
            changed = true;
          }
        }
      }

      // Column counts
      for (let c = 0; c < size; c += 1) {
        let on = 0;
        const unk = [];
        for (let r = 0; r < size; r += 1) {
          if (grid[r][c] === 1) on += 1;
          else if (grid[r][c] === -1) unk.push(r);
        }
        if (on > colClues[c] || on + unk.length < colClues[c]) return false;
        if (unk.length > 0) {
          if (on === colClues[c]) {
            for (const r of unk) grid[r][c] = 0;
            changed = true;
          } else if (on + unk.length === colClues[c]) {
            for (const r of unk) {
              if (!placeTent(grid, r, c)) return false;
            }
            changed = true;
          }
        }
      }

      // Tree adjacency constraints (each tree needs >= 1 adjacent tent)
      for (let i = 0; i < treeNeighbors.length; i += 1) {
        const nbs = treeNeighbors[i];
        let on = 0;
        const unk = [];
        for (const [nr, nc] of nbs) {
          if (grid[nr][nc] === 1) on += 1;
          else if (grid[nr][nc] === -1) unk.push([nr, nc]);
        }
        if (on === 0 && unk.length === 0) return false;
        if (on === 0 && unk.length === 1) {
          if (!placeTent(grid, unk[0][0], unk[0][1])) return false;
          changed = true;
        }
      }
    }
    return true;
  }

  function dfs(grid) {
    if (found.length >= limit) return;
    const work = clone2D(grid);
    if (!propagate(work)) return;

    // Pick MRV unknown cell from tightest row/column
    let bestPick = null;
    let bestSlack = Infinity;
    for (let r = 0; r < size; r += 1) {
      let on = 0;
      let firstUnk = null;
      let unkCnt = 0;
      for (let c = 0; c < size; c += 1) {
        if (work[r][c] === 1) on += 1;
        else if (work[r][c] === -1) {
          if (!firstUnk) firstUnk = [r, c];
          unkCnt += 1;
        }
      }
      if (unkCnt > 0) {
        const slack = unkCnt - (rowClues[r] - on);
        if (slack < bestSlack) {
          bestSlack = slack;
          bestPick = firstUnk;
          if (slack <= 1) break;
        }
      }
    }
    if (bestSlack > 1) {
      for (let c = 0; c < size; c += 1) {
        let on = 0;
        let firstUnk = null;
        let unkCnt = 0;
        for (let r = 0; r < size; r += 1) {
          if (work[r][c] === 1) on += 1;
          else if (work[r][c] === -1) {
            if (!firstUnk) firstUnk = [r, c];
            unkCnt += 1;
          }
        }
        if (unkCnt > 0) {
          const slack = unkCnt - (colClues[c] - on);
          if (slack < bestSlack) {
            bestSlack = slack;
            bestPick = firstUnk;
            if (slack <= 1) break;
          }
        }
      }
    }

    if (!bestPick) {
      if (hasPerfectTreeTentMatching(trees, work).matched) {
        found.push(work);
      }
      return;
    }

    const [pr, pc] = bestPick;
    const g1 = clone2D(work);
    if (placeTent(g1, pr, pc)) {
      dfs(g1);
    }
    if (found.length >= limit) return;

    const g0 = clone2D(work);
    g0[pr][pc] = 0;
    dfs(g0);
  }

  dfs(init);
  return found;
}

export function countSolutions(trees, rowClues, colClues, limit = 2) {
  return findSolutions(trees, rowClues, colClues, limit).length;
}

function buildRandomCamp(size, rng) {
  const solution = emptyGrid(size, EMPTY);
  const trees = Array.from({ length: size }, () => Array(size).fill(false));
  const coords = [];
  for (let r = 0; r < size; r += 1) {
    for (let c = 0; c < size; c += 1) coords.push([r, c]);
  }

  const targetTents = size === 6 ? 7 : size === 8 ? 12 : 18;
  const tents = [];

  for (const [r, c] of rng.shuffle(coords)) {
    if (tents.length >= targetTents) break;
    // Check 8-neighborhood for existing tents
    let touches = false;
    for (const [dr, dc] of ALL_8_DIRS) {
      const nr = r + dr;
      const nc = c + dc;
      if (nr >= 0 && nr < size && nc >= 0 && nc < size && solution[nr][nc] === TENT) {
        touches = true;
        break;
      }
    }
    if (touches) continue;
    solution[r][c] = TENT;
    tents.push([r, c]);
  }

  // Pair each tent with one free orthogonal tree; drop tent if boxed out
  for (const [tr, tc] of tents) {
    const dirs = rng.shuffle(ORTHO_DIRS.slice());
    let placed = false;
    for (const [dr, dc] of dirs) {
      const nr = tr + dr;
      const nc = tc + dc;
      if (
        nr >= 0 &&
        nr < size &&
        nc >= 0 &&
        nc < size &&
        solution[nr][nc] !== TENT &&
        !trees[nr][nc]
      ) {
        trees[nr][nc] = true;
        placed = true;
        break;
      }
    }
    if (!placed) {
      solution[tr][tc] = EMPTY;
    }
  }

  const rowClues = Array(size).fill(0);
  const colClues = Array(size).fill(0);
  for (let r = 0; r < size; r += 1) {
    for (let c = 0; c < size; c += 1) {
      if (solution[r][c] === TENT) {
        rowClues[r] += 1;
        colClues[c] += 1;
      }
    }
  }

  return { trees, rowClues, colClues, solution };
}

export function generatePuzzle(difficulty = 'easy', rng = createRng(1)) {
  const diff = VALID_DIFFICULTIES.includes(difficulty) ? difficulty : 'easy';
  const size = DIFFICULTY_SIZE[diff];
  const minTents = size === 6 ? 6 : size === 8 ? 10 : 15;

  for (let attempt = 0; attempt < 120; attempt += 1) {
    const camp = buildRandomCamp(size, rng);
    const totalTents = camp.rowClues.reduce((a, b) => a + b, 0);
    if (totalTents < minTents) continue;

    if (countSolutions(camp.trees, camp.rowClues, camp.colClues, 2) === 1) {
      return {
        difficulty: diff,
        size,
        trees: camp.trees,
        rowClues: camp.rowClues,
        colClues: camp.colClues,
        solution: camp.solution,
      };
    }
  }

  throw new Error(`Failed to generate unique Tents and Trees puzzle for difficulty: ${diff}`);
}

export function createStateFromPuzzle(puzzle, options = {}) {
  const size = puzzle.trees.length;
  const difficulty = VALID_DIFFICULTIES.includes(options.difficulty)
    ? options.difficulty
    : puzzle.difficulty || 'easy';
  const marks = options.marks ? clone2D(options.marks) : emptyGrid(size, EMPTY);
  const check = evaluateBoard(puzzle.trees, puzzle.rowClues, puzzle.colClues, marks);

  return {
    difficulty,
    size,
    seed: options.seed ?? 'custom',
    trees: clone2D(puzzle.trees),
    rowClues: puzzle.rowClues.slice(),
    colClues: puzzle.colClues.slice(),
    marks,
    solution: clone2D(puzzle.solution),
    history: [],
    status: check.solved ? 'won' : 'playing',
    hintsUsed: 0,
    moves: 0,
  };
}

export function createInitialState(options = {}) {
  const difficulty = VALID_DIFFICULTIES.includes(options.difficulty) ? options.difficulty : 'easy';
  const seed = options.seed ?? `tents-${difficulty}-1`;
  const puzzle = generatePuzzle(difficulty, createRng(seed));
  return createStateFromPuzzle(puzzle, { difficulty, seed });
}

export function setCellMark(state, r, c, value) {
  if (!state || state.status !== 'playing') {
    return { ok: false, state, reason: 'game_over' };
  }
  if (r < 0 || r >= state.size || c < 0 || c >= state.size) {
    return { ok: false, state, reason: 'out_of_bounds' };
  }
  if (state.trees[r][c]) {
    return { ok: false, state, reason: 'tree_cell' };
  }
  if (![EMPTY, TENT, GRASS].includes(value)) {
    return { ok: false, state, reason: 'invalid_value' };
  }
  if (state.marks[r][c] === value) {
    return { ok: true, state };
  }

  const nextMarks = clone2D(state.marks);
  nextMarks[r][c] = value;
  const check = evaluateBoard(state.trees, state.rowClues, state.colClues, nextMarks);

  return {
    ok: true,
    state: {
      ...state,
      marks: nextMarks,
      history: [...state.history, clone2D(state.marks)],
      status: check.solved ? 'won' : 'playing',
      moves: state.moves + 1,
    },
  };
}

export function applyHint(state) {
  if (!state || state.status !== 'playing') {
    return { ok: false, state, reason: 'game_over' };
  }

  // First remove any wrongly placed tent, then place a missing solution tent
  for (let r = 0; r < state.size; r += 1) {
    for (let c = 0; c < state.size; c += 1) {
      if (state.trees[r][c]) continue;
      if (state.marks[r][c] === TENT && state.solution[r][c] !== TENT) {
        const res = setCellMark(state, r, c, GRASS);
        return { ...res, state: { ...res.state, hintsUsed: state.hintsUsed + 1 } };
      }
    }
  }
  for (let r = 0; r < state.size; r += 1) {
    for (let c = 0; c < state.size; c += 1) {
      if (state.trees[r][c]) continue;
      if (state.solution[r][c] === TENT && state.marks[r][c] !== TENT) {
        const res = setCellMark(state, r, c, TENT);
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
      marks: clone2D(prev),
      history: state.history.slice(0, -1),
    },
  };
}

export function restartCurrentPuzzle(state) {
  return {
    ...state,
    marks: emptyGrid(state.size, EMPTY),
    history: [],
    status: 'playing',
    hintsUsed: 0,
    moves: 0,
  };
}
