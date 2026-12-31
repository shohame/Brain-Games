import { createRng } from '../../shared/js/rng.js';

export const EMPTY = 0;
export const STAR = 1;
export const CROSS = 2;

export const VALID_DIFFICULTIES = Object.freeze(['easy', 'medium', 'hard']);
export const DIFFICULTY_CONFIG = Object.freeze({
  easy: { size: 5, stars: 1 },
  medium: { size: 7, stars: 1 },
  hard: { size: 8, stars: 2 },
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

export function isRegionContiguous(regions, regionId) {
  const size = regions.length;
  const cells = [];
  for (let r = 0; r < size; r += 1) {
    for (let c = 0; c < size; c += 1) {
      if (regions[r][c] === regionId) cells.push([r, c]);
    }
  }
  if (cells.length === 0) return false;

  const seen = new Set([`${cells[0][0]},${cells[0][1]}`]);
  const q = [cells[0]];
  while (q.length > 0) {
    const [r, c] = q.shift();
    for (const [dr, dc] of ORTHO_DIRS) {
      const nr = r + dr;
      const nc = c + dc;
      if (nr < 0 || nr >= size || nc < 0 || nc >= size) continue;
      if (regions[nr][nc] !== regionId) continue;
      const k = `${nr},${nc}`;
      if (!seen.has(k)) {
        seen.add(k);
        q.push([nr, nc]);
      }
    }
  }
  return seen.size === cells.length;
}

export function evaluateBoard(regions, starsPerGroup, marks) {
  const size = regions.length;
  const rowCounts = Array(size).fill(0);
  const colCounts = Array(size).fill(0);
  const regionCounts = Array(size).fill(0);
  const touchingStars = new Set();

  for (let r = 0; r < size; r += 1) {
    for (let c = 0; c < size; c += 1) {
      if (marks[r][c] !== STAR) continue;
      rowCounts[r] += 1;
      colCounts[c] += 1;
      regionCounts[regions[r][c]] += 1;

      for (const [dr, dc] of ALL_8_DIRS) {
        const nr = r + dr;
        const nc = c + dc;
        if (nr >= 0 && nr < size && nc >= 0 && nc < size && marks[nr][nc] === STAR) {
          touchingStars.add(`${r},${c}`);
          touchingStars.add(`${nr},${nc}`);
        }
      }
    }
  }

  const errorRows = new Set();
  const errorCols = new Set();
  const errorRegions = new Set();
  let rowsMatched = 0;
  let colsMatched = 0;
  let regionsMatched = 0;

  for (let i = 0; i < size; i += 1) {
    if (rowCounts[i] === starsPerGroup) rowsMatched += 1;
    else if (rowCounts[i] > starsPerGroup) errorRows.add(i);

    if (colCounts[i] === starsPerGroup) colsMatched += 1;
    else if (colCounts[i] > starsPerGroup) errorCols.add(i);

    if (regionCounts[i] === starsPerGroup) regionsMatched += 1;
    else if (regionCounts[i] > starsPerGroup) errorRegions.add(i);
  }

  const noTouching = touchingStars.size === 0;
  const allRowsOk = rowsMatched === size && errorRows.size === 0;
  const allColsOk = colsMatched === size && errorCols.size === 0;
  const allRegionsOk = regionsMatched === size && errorRegions.size === 0;
  const solved = noTouching && allRowsOk && allColsOk && allRegionsOk;

  return {
    rowCounts,
    colCounts,
    regionCounts,
    errorRows,
    errorCols,
    errorRegions,
    touchingStars,
    rowsMatched,
    colsMatched,
    regionsMatched,
    noTouching,
    allRowsOk,
    allColsOk,
    allRegionsOk,
    solved,
  };
}

// Exact constraint-propagation + MRV backtracking solver
// cell state: -1 unknown, 0 no star, 1 star
export function findSolutions(regions, starsPerGroup, limit = 2) {
  const size = regions.length;
  const found = [];

  // Build group lists: rows, cols, regions
  const groups = [];
  for (let r = 0; r < size; r += 1) {
    const cells = [];
    for (let c = 0; c < size; c += 1) cells.push([r, c]);
    groups.push(cells);
  }
  for (let c = 0; c < size; c += 1) {
    const cells = [];
    for (let r = 0; r < size; r += 1) cells.push([r, c]);
    groups.push(cells);
  }
  const regCells = Array.from({ length: size }, () => []);
  for (let r = 0; r < size; r += 1) {
    for (let c = 0; c < size; c += 1) {
      regCells[regions[r][c]].push([r, c]);
    }
  }
  for (let g = 0; g < size; g += 1) groups.push(regCells[g]);

  function placeStar(grid, r, c) {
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
      for (const cells of groups) {
        let on = 0;
        const unk = [];
        for (const [r, c] of cells) {
          if (grid[r][c] === 1) on += 1;
          else if (grid[r][c] === -1) unk.push([r, c]);
        }
        if (on > starsPerGroup || on + unk.length < starsPerGroup) return false;
        if (unk.length > 0) {
          if (on === starsPerGroup) {
            for (const [r, c] of unk) grid[r][c] = 0;
            changed = true;
          } else if (on + unk.length === starsPerGroup) {
            for (const [r, c] of unk) {
              if (!placeStar(grid, r, c)) return false;
            }
            changed = true;
          } else if (starsPerGroup - on === 2 && unk.length === 2) {
            // Check if the two remaining candidates touch each other
            if (Math.abs(unk[0][0] - unk[1][0]) <= 1 && Math.abs(unk[0][1] - unk[1][1]) <= 1) {
              return false;
            }
          }
        }
      }
    }
    return true;
  }

  function dfs(grid) {
    if (found.length >= limit) return;
    const work = clone2D(grid);
    if (!propagate(work)) return;

    // Pick tightest incomplete group (MRV)
    let bestPick = null;
    let bestCount = Infinity;
    for (const cells of groups) {
      let on = 0;
      let firstUnk = null;
      let unkCnt = 0;
      for (const [r, c] of cells) {
        if (work[r][c] === 1) on += 1;
        else if (work[r][c] === -1) {
          if (!firstUnk) firstUnk = [r, c];
          unkCnt += 1;
        }
      }
      if (on < starsPerGroup) {
        if (unkCnt < bestCount) {
          bestCount = unkCnt;
          bestPick = firstUnk;
          if (unkCnt <= 2) break;
        }
      }
    }

    if (!bestPick) {
      const sol = emptyGrid(size, EMPTY);
      for (let r = 0; r < size; r += 1) {
        for (let c = 0; c < size; c += 1) {
          if (work[r][c] === 1) sol[r][c] = STAR;
        }
      }
      if (evaluateBoard(regions, starsPerGroup, sol).solved) {
        found.push(sol);
      }
      return;
    }

    const [pr, pc] = bestPick;
    const g1 = clone2D(work);
    if (placeStar(g1, pr, pc)) {
      dfs(g1);
    }
    if (found.length >= limit) return;

    const g0 = clone2D(work);
    g0[pr][pc] = 0;
    dfs(g0);
  }

  dfs(emptyGrid(size, -1));
  return found;
}

export function countSolutions(regions, starsPerGroup, limit = 2) {
  return findSolutions(regions, starsPerGroup, limit).length;
}

function generateStarPlacement(size, starsPerGroup, rng) {
  const grid = emptyGrid(size, EMPTY);
  const colCounts = Array(size).fill(0);

  // Build valid column combinations of size `starsPerGroup` for a row (no horizontal adjacency)
  const rowCombos = [];
  if (starsPerGroup === 1) {
    for (let c = 0; c < size; c += 1) rowCombos.push([c]);
  } else {
    for (let c1 = 0; c1 < size; c1 += 1) {
      for (let c2 = c1 + 2; c2 < size; c2 += 1) {
        rowCombos.push([c1, c2]);
      }
    }
  }

  function placeRow(r, prevCols) {
    if (r === size) {
      return colCounts.every((cnt) => cnt === starsPerGroup);
    }
    const remRows = size - r;
    for (let c = 0; c < size; c += 1) {
      if (colCounts[c] + remRows < starsPerGroup) return false;
    }

    for (const combo of rng.shuffle(rowCombos.slice())) {
      let ok = true;
      for (const c of combo) {
        if (colCounts[c] >= starsPerGroup) {
          ok = false;
          break;
        }
        for (const pc of prevCols) {
          if (Math.abs(c - pc) <= 1) {
            ok = false;
            break;
          }
        }
        if (!ok) break;
      }
      if (!ok) continue;

      for (const c of combo) {
        grid[r][c] = STAR;
        colCounts[c] += 1;
      }
      if (placeRow(r + 1, combo)) return true;
      for (const c of combo) {
        grid[r][c] = EMPTY;
        colCounts[c] -= 1;
      }
    }
    return false;
  }

  return placeRow(0, []) ? grid : null;
}

function buildContiguousRegions(solution, starsPerGroup, rng) {
  const size = solution.length;
  const stars = [];
  for (let r = 0; r < size; r += 1) {
    for (let c = 0; c < size; c += 1) {
      if (solution[r][c] === STAR) stars.push([r, c]);
    }
  }

  // Grow 1 contiguous Voronoi-like region per star cell
  const miniCount = stars.length; // size (for 1★) or 2*size (for 2★)
  const mini = emptyGrid(size, -1);
  const frontiers = Array.from({ length: miniCount }, () => []);

  for (let i = 0; i < miniCount; i += 1) {
    const [r, c] = stars[i];
    mini[r][c] = i;
    for (const [dr, dc] of ORTHO_DIRS) {
      const nr = r + dr;
      const nc = c + dc;
      if (nr >= 0 && nr < size && nc >= 0 && nc < size) {
        frontiers[i].push([nr, nc]);
      }
    }
  }

  let unassigned = size * size - miniCount;
  while (unassigned > 0) {
    const active = [];
    for (let i = 0; i < miniCount; i += 1) {
      // Filter frontier to still-unassigned cells
      frontiers[i] = frontiers[i].filter(([r, c]) => mini[r][c] === -1);
      if (frontiers[i].length > 0) active.push(i);
    }
    if (active.length === 0) break;

    const regId = rng.pick(active);
    const [nr, nc] = rng.pick(frontiers[regId]);
    mini[nr][nc] = regId;
    unassigned -= 1;
    for (const [dr, dc] of ORTHO_DIRS) {
      const ar = nr + dr;
      const ac = nc + dc;
      if (ar >= 0 && ar < size && ac >= 0 && ac < size && mini[ar][ac] === -1) {
        frontiers[regId].push([ar, ac]);
      }
    }
  }

  if (starsPerGroup === 1) return mini;

  // For 2★: find a perfect matching of adjacent mini-regions and merge each pair into 1 contiguous 2-star region
  const adj = Array.from({ length: miniCount }, () => new Set());
  for (let r = 0; r < size; r += 1) {
    for (let c = 0; c < size; c += 1) {
      const a = mini[r][c];
      if (r + 1 < size && mini[r + 1][c] !== a) {
        adj[a].add(mini[r + 1][c]);
        adj[mini[r + 1][c]].add(a);
      }
      if (c + 1 < size && mini[r][c + 1] !== a) {
        adj[a].add(mini[r][c + 1]);
        adj[mini[r][c + 1]].add(a);
      }
    }
  }

  const matched = Array(miniCount).fill(false);
  const pairs = [];
  function matchDfs() {
    // Pick unmatched node with fewest unmatched neighbors (MRV)
    let best = -1;
    let bestDeg = Infinity;
    for (let i = 0; i < miniCount; i += 1) {
      if (matched[i]) continue;
      let deg = 0;
      for (const nb of adj[i]) {
        if (!matched[nb]) deg += 1;
      }
      if (deg === 0) return false;
      if (deg < bestDeg) {
        bestDeg = deg;
        best = i;
        if (deg === 1) break;
      }
    }
    if (best === -1) return true;

    const cands = rng.shuffle([...adj[best]].filter((nb) => !matched[nb]));
    matched[best] = true;
    for (const nb of cands) {
      matched[nb] = true;
      pairs.push([best, nb]);
      if (matchDfs()) return true;
      pairs.pop();
      matched[nb] = false;
    }
    matched[best] = false;
    return false;
  }

  if (!matchDfs()) return null;

  const remap = Array(miniCount).fill(0);
  pairs.forEach(([a, b], idx) => {
    remap[a] = idx;
    remap[b] = idx;
  });

  return Array.from({ length: size }, (_, r) =>
    Array.from({ length: size }, (__, c) => remap[mini[r][c]]),
  );
}

export function generatePuzzle(difficulty = 'easy', rng = createRng(1)) {
  const diff = VALID_DIFFICULTIES.includes(difficulty) ? difficulty : 'easy';
  const { size, stars: starsPerGroup } = DIFFICULTY_CONFIG[diff];

  for (let attempt = 0; attempt < 80; attempt += 1) {
    const solution = generateStarPlacement(size, starsPerGroup, rng);
    if (!solution) continue;
    const regions = buildContiguousRegions(solution, starsPerGroup, rng);
    if (!regions) continue;

    // Repair any multiple-solution ambiguity via contiguity-preserving boundary swaps
    let sols = findSolutions(regions, starsPerGroup, 2);
    let repairs = 0;
    while (sols.length === 2 && repairs < 25) {
      repairs += 1;
      const alt = sols[0].every((row, r) => row.every((v, c) => v === solution[r][c]))
        ? sols[1]
        : sols[0];

      // Find boundary non-solution-star cells where alt has a star -> reassign to an adjacent region
      // (breaks alt's region counts while keeping solution's region counts untouched!)
      const candidates = [];
      for (let r = 0; r < size; r += 1) {
        for (let c = 0; c < size; c += 1) {
          if (solution[r][c] === STAR) continue;
          if (alt[r][c] !== STAR) continue;
          const curReg = regions[r][c];
          const adjRegs = new Set();
          for (const [dr, dc] of ORTHO_DIRS) {
            const nr = r + dr;
            const nc = c + dc;
            if (nr >= 0 && nr < size && nc >= 0 && nc < size && regions[nr][nc] !== curReg) {
              adjRegs.add(regions[nr][nc]);
            }
          }
          for (const nr of adjRegs) candidates.push([r, c, nr]);
        }
      }

      let swapped = false;
      for (const [r, c, nextReg] of rng.shuffle(candidates)) {
        const oldReg = regions[r][c];
        regions[r][c] = nextReg;
        if (isRegionContiguous(regions, oldReg)) {
          swapped = true;
          break;
        }
        regions[r][c] = oldReg;
      }
      if (!swapped) break;
      sols = findSolutions(regions, starsPerGroup, 2);
    }

    if (sols.length === 1) {
      return {
        difficulty: diff,
        size,
        starsPerGroup,
        regions,
        solution,
      };
    }
  }

  throw new Error(`Failed to generate unique Star Battle puzzle for difficulty: ${diff}`);
}

export function createStateFromPuzzle(puzzle, options = {}) {
  const size = puzzle.regions.length;
  const difficulty = VALID_DIFFICULTIES.includes(options.difficulty)
    ? options.difficulty
    : puzzle.difficulty || 'easy';
  const starsPerGroup = puzzle.starsPerGroup || DIFFICULTY_CONFIG[difficulty].stars;
  const marks = options.marks ? clone2D(options.marks) : emptyGrid(size, EMPTY);
  const check = evaluateBoard(puzzle.regions, starsPerGroup, marks);

  return {
    difficulty,
    size,
    starsPerGroup,
    seed: options.seed ?? 'custom',
    regions: clone2D(puzzle.regions),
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
  const seed = options.seed ?? `starbattle-${difficulty}-1`;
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
  if (![EMPTY, STAR, CROSS].includes(value)) {
    return { ok: false, state, reason: 'invalid_value' };
  }
  if (state.marks[r][c] === value) {
    return { ok: true, state };
  }

  const nextMarks = clone2D(state.marks);
  nextMarks[r][c] = value;
  const check = evaluateBoard(state.regions, state.starsPerGroup, nextMarks);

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

  // First remove any wrongly placed star, then place a missing solution star
  for (let r = 0; r < state.size; r += 1) {
    for (let c = 0; c < state.size; c += 1) {
      if (state.marks[r][c] === STAR && state.solution[r][c] !== STAR) {
        const res = setCellMark(state, r, c, CROSS);
        return { ...res, state: { ...res.state, hintsUsed: state.hintsUsed + 1 } };
      }
    }
  }
  for (let r = 0; r < state.size; r += 1) {
    for (let c = 0; c < state.size; c += 1) {
      if (state.solution[r][c] === STAR && state.marks[r][c] !== STAR) {
        const res = setCellMark(state, r, c, STAR);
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
