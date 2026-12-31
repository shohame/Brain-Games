import { createRng } from '../../shared/js/rng.js';

export const WHITE = -2;
export const WALL = -1;

export const EMPTY = 0;
export const LAMP = 1;
export const CROSS = 2;

export const VALID_DIFFICULTIES = Object.freeze(['easy', 'medium', 'hard']);
export const DIFFICULTY_SIZE = Object.freeze({
  easy: 5,
  medium: 7,
  hard: 9,
});

const ORTHO_DIRS = Object.freeze([
  [-1, 0],
  [1, 0],
  [0, -1],
  [0, 1],
]);

function clone2D(grid) {
  return grid.map((row) => row.slice());
}

function emptyGrid(size, fill = EMPTY) {
  return Array.from({ length: size }, () => Array(size).fill(fill));
}

export function isWall(cell) {
  return cell >= WALL;
}

export function isNumberedWall(cell) {
  return cell >= 0;
}

export function getRayCells(board, r, c) {
  const size = board.length;
  const cells = [[r, c]];
  for (const [dr, dc] of ORTHO_DIRS) {
    let nr = r + dr;
    let nc = c + dc;
    while (nr >= 0 && nr < size && nc >= 0 && nc < size && board[nr][nc] === WHITE) {
      cells.push([nr, nc]);
      nr += dr;
      nc += dc;
    }
  }
  return cells;
}

export function evaluateBoard(board, marks) {
  const size = board.length;
  const lit = Array.from({ length: size }, () => Array(size).fill(false));
  const conflictLamps = new Set();
  const satisfiedWalls = new Set();
  const errorWalls = new Set();

  let totalWhite = 0;
  let litWhite = 0;
  let totalNumberedWalls = 0;

  // Cast rays from every placed lamp and detect lamp-to-lamp line-of-sight conflicts
  for (let r = 0; r < size; r += 1) {
    for (let c = 0; c < size; c += 1) {
      if (board[r][c] !== WHITE) continue;
      totalWhite += 1;
      if (marks[r][c] !== LAMP) continue;
      lit[r][c] = true;
      for (const [dr, dc] of ORTHO_DIRS) {
        let nr = r + dr;
        let nc = c + dc;
        while (nr >= 0 && nr < size && nc >= 0 && nc < size && board[nr][nc] === WHITE) {
          lit[nr][nc] = true;
          if (marks[nr][nc] === LAMP) {
            conflictLamps.add(`${r},${c}`);
            conflictLamps.add(`${nr},${nc}`);
          }
          nr += dr;
          nc += dc;
        }
      }
    }
  }

  for (let r = 0; r < size; r += 1) {
    for (let c = 0; c < size; c += 1) {
      if (board[r][c] === WHITE && lit[r][c]) litWhite += 1;
      if (!isNumberedWall(board[r][c])) continue;

      totalNumberedWalls += 1;
      const target = board[r][c];
      let adjLamps = 0;
      let adjWhite = 0;
      for (const [dr, dc] of ORTHO_DIRS) {
        const nr = r + dr;
        const nc = c + dc;
        if (nr < 0 || nr >= size || nc < 0 || nc >= size) continue;
        if (board[nr][nc] === WHITE) {
          adjWhite += 1;
          if (marks[nr][nc] === LAMP) adjLamps += 1;
        }
      }
      if (adjLamps === target) satisfiedWalls.add(`${r},${c}`);
      else if (adjLamps > target || target > adjWhite) errorWalls.add(`${r},${c}`);
    }
  }

  const allLit = litWhite === totalWhite;
  const noConflicts = conflictLamps.size === 0;
  const allWallsOk = satisfiedWalls.size === totalNumberedWalls && errorWalls.size === 0;

  return {
    lit,
    conflictLamps,
    satisfiedWalls,
    errorWalls,
    totalWhite,
    litWhite,
    totalNumberedWalls,
    allLit,
    noConflicts,
    allWallsOk,
    solved: allLit && noConflicts && allWallsOk,
  };
}

// Exact Akari solver with constraint propagation + MRV branching
// cell state: -1 unknown, 0 no lamp, 1 lamp
export function findSolutions(board, limit = 2) {
  const size = board.length;
  const found = [];

  // Precompute rays and numbered walls
  const rays = Array.from({ length: size }, (_, r) =>
    Array.from({ length: size }, (__, c) => (board[r][c] === WHITE ? getRayCells(board, r, c) : [])),
  );
  const numberedWalls = [];
  const whiteCells = [];
  for (let r = 0; r < size; r += 1) {
    for (let c = 0; c < size; c += 1) {
      if (board[r][c] === WHITE) {
        whiteCells.push([r, c]);
      } else if (isNumberedWall(board[r][c])) {
        const adj = [];
        for (const [dr, dc] of ORTHO_DIRS) {
          const nr = r + dr;
          const nc = c + dc;
          if (nr >= 0 && nr < size && nc >= 0 && nc < size && board[nr][nc] === WHITE) {
            adj.push([nr, nc]);
          }
        }
        numberedWalls.push({ r, c, target: board[r][c], adj });
      }
    }
  }

  function placeLamp(state, lit, r, c) {
    if (state[r][c] === 0) return false;
    if (state[r][c] === 1) return true;
    state[r][c] = 1;
    for (const [rr, cc] of rays[r][c]) {
      lit[rr][cc] = true;
      if (rr === r && cc === c) continue;
      if (state[rr][cc] === 1) return false;
      state[rr][cc] = 0;
    }
    return true;
  }

  function propagate(state, lit) {
    let changed = true;
    while (changed) {
      changed = false;

      // 1. Numbered wall constraints
      for (const wall of numberedWalls) {
        let on = 0;
        const unk = [];
        for (const [ar, ac] of wall.adj) {
          if (state[ar][ac] === 1) on += 1;
          else if (state[ar][ac] === -1) unk.push([ar, ac]);
        }
        if (on > wall.target || on + unk.length < wall.target) return false;
        if (unk.length > 0) {
          if (on === wall.target) {
            for (const [ar, ac] of unk) state[ar][ac] = 0;
            changed = true;
          } else if (on + unk.length === wall.target) {
            for (const [ar, ac] of unk) {
              if (!placeLamp(state, lit, ar, ac)) return false;
            }
            changed = true;
          }
        }
      }

      // 2. Unlit white cell coverage constraints
      for (const [r, c] of whiteCells) {
        if (lit[r][c]) continue;
        let cand = null;
        let candCount = 0;
        for (const [rr, cc] of rays[r][c]) {
          if (state[rr][cc] === -1) {
            cand = [rr, cc];
            candCount += 1;
            if (candCount > 1) break;
          }
        }
        if (candCount === 0) return false;
        if (candCount === 1) {
          if (!placeLamp(state, lit, cand[0], cand[1])) return false;
          changed = true;
        }
      }
    }
    return true;
  }

  function dfs(state, lit) {
    if (found.length >= limit) return;
    const sw = clone2D(state);
    const lw = clone2D(lit);
    if (!propagate(sw, lw)) return;

    // Pick MRV unlit white cell first
    let bestPick = null;
    let bestCandCount = Infinity;
    for (const [r, c] of whiteCells) {
      if (lw[r][c]) continue;
      let firstCand = null;
      let cnt = 0;
      for (const [rr, cc] of rays[r][c]) {
        if (sw[rr][cc] === -1) {
          if (!firstCand) firstCand = [rr, cc];
          cnt += 1;
        }
      }
      if (cnt < bestCandCount) {
        bestCandCount = cnt;
        bestPick = firstCand;
        if (cnt === 2) break;
      }
    }

    // If every white cell is lit, check if any unknown white cell still needs deciding for walls
    if (!bestPick) {
      for (const wall of numberedWalls) {
        let on = 0;
        const unk = [];
        for (const [ar, ac] of wall.adj) {
          if (sw[ar][ac] === 1) on += 1;
          else if (sw[ar][ac] === -1) unk.push([ar, ac]);
        }
        if (on < wall.target && unk.length > 0) {
          bestPick = unk[0];
          break;
        }
      }
    }

    // Any remaining unknown white cell (could still be 0 or 1 if not lit-conflicting)
    if (!bestPick) {
      for (const [r, c] of whiteCells) {
        if (sw[r][c] === -1) {
          bestPick = [r, c];
          break;
        }
      }
    }

    if (!bestPick) {
      const sol = emptyGrid(size, 0);
      for (const [r, c] of whiteCells) {
        if (sw[r][c] === 1) sol[r][c] = LAMP;
      }
      if (evaluateBoard(board, sol).solved) {
        found.push(sol);
      }
      return;
    }

    const [pr, pc] = bestPick;
    // Branch 1: place lamp
    const s1 = clone2D(sw);
    const l1 = clone2D(lw);
    if (placeLamp(s1, l1, pr, pc)) {
      dfs(s1, l1);
    }
    if (found.length >= limit) return;

    // Branch 0: forbid lamp
    const s0 = clone2D(sw);
    const l0 = clone2D(lw);
    s0[pr][pc] = 0;
    dfs(s0, l0);
  }

  const initState = Array.from({ length: size }, (_, r) =>
    Array.from({ length: size }, (__, c) => (board[r][c] === WHITE ? -1 : 0)),
  );
  const initLit = Array.from({ length: size }, () => Array(size).fill(false));
  dfs(initState, initLit);
  return found;
}

export function countSolutions(board, limit = 2) {
  return findSolutions(board, limit).length;
}

function buildRandomAkari(size, rng) {
  const board = Array.from({ length: size }, () => Array(size).fill(WHITE));
  const wallCount = Math.floor(size * size * (0.22 + rng.next() * 0.06));
  const allCoords = [];
  for (let r = 0; r < size; r += 1) {
    for (let c = 0; c < size; c += 1) allCoords.push([r, c]);
  }
  const shuffled = rng.shuffle(allCoords);
  for (let i = 0; i < wallCount; i += 1) {
    const [r, c] = shuffled[i];
    board[r][c] = WALL;
  }

  // Greedily build a complete conflict-free lamp placement covering all white cells
  const solution = emptyGrid(size, EMPTY);
  const lit = Array.from({ length: size }, () => Array(size).fill(false));
  const whiteOrder = rng.shuffle(allCoords.filter(([r, c]) => board[r][c] === WHITE));

  for (const [r, c] of whiteOrder) {
    if (lit[r][c]) continue;
    solution[r][c] = LAMP;
    for (const [rr, cc] of getRayCells(board, r, c)) {
      lit[rr][cc] = true;
    }
  }

  // Assign exact lamp counts to every wall cell
  for (let r = 0; r < size; r += 1) {
    for (let c = 0; c < size; c += 1) {
      if (board[r][c] !== WALL) continue;
      let count = 0;
      for (const [dr, dc] of ORTHO_DIRS) {
        const nr = r + dr;
        const nc = c + dc;
        if (nr >= 0 && nr < size && nc >= 0 && nc < size && solution[nr][nc] === LAMP) {
          count += 1;
        }
      }
      board[r][c] = count;
    }
  }

  return { board, solution };
}

export function generatePuzzle(difficulty = 'easy', rng = createRng(1)) {
  const diff = VALID_DIFFICULTIES.includes(difficulty) ? difficulty : 'easy';
  const size = DIFFICULTY_SIZE[diff];

  for (let attempt = 0; attempt < 60; attempt += 1) {
    const { board, solution } = buildRandomAkari(size, rng);

    // If all-numbered board has multiple solutions, try converting a differing non-lamp white cell into a wall
    // (only if solution remains valid and all remaining white cells stay lit)
    let sols = findSolutions(board, 2);
    let repairs = 0;
    while (sols.length === 2 && repairs < 5) {
      repairs += 1;
      let fixed = false;
      for (let r = 0; r < size && !fixed; r += 1) {
        for (let c = 0; c < size && !fixed; c += 1) {
          if (board[r][c] !== WHITE) continue;
          if (solution[r][c] === LAMP) continue;
          if (sols[0][r][c] === sols[1][r][c]) continue;
          // Try turning (r,c) into a numbered wall
          board[r][c] = WALL;
          const check = evaluateBoard(board, solution);
          if (check.allLit && check.noConflicts) {
            // Recompute wall numbers for (r,c)
            let cnt = 0;
            for (const [dr, dc] of ORTHO_DIRS) {
              const nr = r + dr;
              const nc = c + dc;
              if (nr >= 0 && nr < size && nc >= 0 && nc < size && solution[nr][nc] === LAMP) {
                cnt += 1;
              }
            }
            board[r][c] = cnt;
            fixed = true;
          } else {
            board[r][c] = WHITE;
          }
        }
      }
      if (!fixed) break;
      sols = findSolutions(board, 2);
    }

    if (sols.length !== 1) continue;

    // Prune wall clues in shuffled order while strictly preserving countSolutions === 1
    const wallCoords = [];
    for (let r = 0; r < size; r += 1) {
      for (let c = 0; c < size; c += 1) {
        if (isNumberedWall(board[r][c])) wallCoords.push([r, c]);
      }
    }
    const maxBlankRatio = diff === 'easy' ? 0.25 : diff === 'medium' ? 0.45 : 0.62;
    const maxBlanks = Math.floor(wallCoords.length * maxBlankRatio);
    let blanks = 0;

    for (const [r, c] of rng.shuffle(wallCoords)) {
      if (blanks >= maxBlanks) break;
      const backup = board[r][c];
      board[r][c] = WALL;
      if (countSolutions(board, 2) === 1) {
        blanks += 1;
      } else {
        board[r][c] = backup;
      }
    }

    return { difficulty: diff, size, board, solution };
  }

  throw new Error(`Failed to generate unique Akari puzzle for difficulty: ${diff}`);
}

export function createStateFromBoard(board, solution, options = {}) {
  const size = board.length;
  const difficulty = VALID_DIFFICULTIES.includes(options.difficulty) ? options.difficulty : 'easy';
  const marks = options.marks ? clone2D(options.marks) : emptyGrid(size, EMPTY);
  const check = evaluateBoard(board, marks);

  return {
    difficulty,
    size,
    seed: options.seed ?? 'custom',
    board: clone2D(board),
    marks,
    solution: clone2D(solution),
    history: [],
    status: check.solved ? 'won' : 'playing',
    hintsUsed: 0,
    moves: 0,
  };
}

export function createInitialState(options = {}) {
  const difficulty = VALID_DIFFICULTIES.includes(options.difficulty) ? options.difficulty : 'easy';
  const seed = options.seed ?? `akari-${difficulty}-1`;
  const puzzle = generatePuzzle(difficulty, createRng(seed));
  return createStateFromBoard(puzzle.board, puzzle.solution, { difficulty, seed });
}

export function setCellMark(state, r, c, value) {
  if (!state || state.status !== 'playing') {
    return { ok: false, state, reason: 'game_over' };
  }
  if (r < 0 || r >= state.size || c < 0 || c >= state.size) {
    return { ok: false, state, reason: 'out_of_bounds' };
  }
  if (state.board[r][c] !== WHITE) {
    return { ok: false, state, reason: 'wall_cell' };
  }
  if (![EMPTY, LAMP, CROSS].includes(value)) {
    return { ok: false, state, reason: 'invalid_value' };
  }
  if (state.marks[r][c] === value) {
    return { ok: true, state };
  }

  const nextMarks = clone2D(state.marks);
  nextMarks[r][c] = value;
  const check = evaluateBoard(state.board, nextMarks);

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

  // First remove any wrongly placed lamp, then place a missing solution lamp
  for (let r = 0; r < state.size; r += 1) {
    for (let c = 0; c < state.size; c += 1) {
      if (state.board[r][c] !== WHITE) continue;
      if (state.marks[r][c] === LAMP && state.solution[r][c] !== LAMP) {
        const res = setCellMark(state, r, c, CROSS);
        return { ...res, state: { ...res.state, hintsUsed: state.hintsUsed + 1 } };
      }
    }
  }
  for (let r = 0; r < state.size; r += 1) {
    for (let c = 0; c < state.size; c += 1) {
      if (state.board[r][c] !== WHITE) continue;
      if (state.solution[r][c] === LAMP && state.marks[r][c] !== LAMP) {
        const res = setCellMark(state, r, c, LAMP);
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
