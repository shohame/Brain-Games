import { createRng } from '../../shared/js/rng.js';

export const EMPTY = 0;
export const BLACK = 1;
export const WHITE = 2;

export const VALID_DIFFICULTIES = Object.freeze(['easy', 'medium', 'hard']);
export const DIFFICULTY_SIZE = Object.freeze({
  easy: 5,
  medium: 6,
  hard: 7,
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

export function buildRoomGrid(size, rooms) {
  const rg = emptyGrid(size, -1);
  for (const room of rooms) {
    for (let r = room.r1; r <= room.r2; r += 1) {
      for (let c = room.c1; c <= room.c2; c += 1) rg[r][c] = room.id;
    }
  }
  return rg;
}

export function isWhiteConnected(size, isBlackFn) {
  let start = null;
  let totalWhite = 0;
  for (let r = 0; r < size; r += 1) {
    for (let c = 0; c < size; c += 1) {
      if (!isBlackFn(r, c)) {
        totalWhite += 1;
        if (!start) start = [r, c];
      }
    }
  }
  if (totalWhite === 0) return false;

  const seen = new Set([`${start[0]},${start[1]}`]);
  const q = [start];
  while (q.length > 0) {
    const [r, c] = q.shift();
    for (const [dr, dc] of ORTHO_DIRS) {
      const nr = r + dr;
      const nc = c + dc;
      if (nr < 0 || nr >= size || nc < 0 || nc >= size) continue;
      if (isBlackFn(nr, nc)) continue;
      const k = `${nr},${nc}`;
      if (!seen.has(k)) {
        seen.add(k);
        q.push([nr, nc]);
      }
    }
  }
  return seen.size === totalWhite;
}

export function evaluateBoard(size, rooms, marks) {
  const rg = buildRoomGrid(size, rooms);
  const adjacentBlacks = new Set();
  const spanErrorCells = new Set();
  const satisfiedRooms = new Set();
  const errorRooms = new Set();
  let totalNumberedRooms = 0;

  // Rule 1: Room counts
  for (const room of rooms) {
    if (room.clue < 0) continue;
    totalNumberedRooms += 1;
    let cnt = 0;
    for (let r = room.r1; r <= room.r2; r += 1) {
      for (let c = room.c1; c <= room.c2; c += 1) {
        if (marks[r][c] === BLACK) cnt += 1;
      }
    }
    if (cnt === room.clue) satisfiedRooms.add(room.id);
    else if (cnt > room.clue) errorRooms.add(room.id);
  }

  // Rule 2: No orthogonal black adjacency
  for (let r = 0; r < size; r += 1) {
    for (let c = 0; c < size; c += 1) {
      if (marks[r][c] !== BLACK) continue;
      if (r + 1 < size && marks[r + 1][c] === BLACK) {
        adjacentBlacks.add(`${r},${c}`);
        adjacentBlacks.add(`${r + 1},${c}`);
      }
      if (c + 1 < size && marks[r][c + 1] === BLACK) {
        adjacentBlacks.add(`${r},${c}`);
        adjacentBlacks.add(`${r},${c + 1}`);
      }
    }
  }

  // Rule 3: White connectivity
  const whiteConnected = isWhiteConnected(size, (r, c) => marks[r][c] === BLACK);

  // Rule 4: No straight white run crossing 2+ room boundaries (i.e. >= 3 distinct rooms)
  for (let r = 0; r < size; r += 1) {
    let c = 0;
    while (c < size) {
      if (marks[r][c] === BLACK) {
        c += 1;
        continue;
      }
      const startC = c;
      let crossings = 0;
      while (c < size && marks[r][c] !== BLACK) {
        if (c > startC && rg[r][c] !== rg[r][c - 1]) crossings += 1;
        c += 1;
      }
      if (crossings >= 2) {
        for (let cc = startC; cc < c; cc += 1) spanErrorCells.add(`${r},${cc}`);
      }
    }
  }
  for (let c = 0; c < size; c += 1) {
    let r = 0;
    while (r < size) {
      if (marks[r][c] === BLACK) {
        r += 1;
        continue;
      }
      const startR = r;
      let crossings = 0;
      while (r < size && marks[r][c] !== BLACK) {
        if (r > startR && rg[r][c] !== rg[r - 1][c]) crossings += 1;
        r += 1;
      }
      if (crossings >= 2) {
        for (let rr = startR; rr < r; rr += 1) spanErrorCells.add(`${rr},${c}`);
      }
    }
  }

  const allRoomsOk = satisfiedRooms.size === totalNumberedRooms && errorRooms.size === 0;
  const noAdjacent = adjacentBlacks.size === 0;
  const noSpanError = spanErrorCells.size === 0;
  const solved = allRoomsOk && noAdjacent && whiteConnected && noSpanError;

  return {
    roomGrid: rg,
    satisfiedRooms,
    errorRooms,
    totalNumberedRooms,
    adjacentBlacks,
    spanErrorCells,
    allRoomsOk,
    noAdjacent,
    whiteConnected,
    noSpanError,
    solved,
  };
}

// Exact 4-rule Heyawake solver: state -1 unknown, 0 white, 1 black
export function findSolutions(size, rooms, limit = 2, rng = null) {
  const rg = buildRoomGrid(size, rooms);
  const found = [];

  function setBlack(g, r, c) {
    if (g[r][c] === 0) return false;
    if (g[r][c] === 1) return true;
    g[r][c] = 1;
    for (const [dr, dc] of ORTHO_DIRS) {
      const nr = r + dr;
      const nc = c + dc;
      if (nr >= 0 && nr < size && nc >= 0 && nc < size) {
        if (g[nr][nc] === 1) return false;
        g[nr][nc] = 0;
      }
    }
    return true;
  }

  function propagate(g) {
    let changed = true;
    while (changed) {
      changed = false;

      // 1. Room clue counts
      for (const room of rooms) {
        if (room.clue < 0) continue;
        let on = 0;
        const unk = [];
        for (let r = room.r1; r <= room.r2; r += 1) {
          for (let c = room.c1; c <= room.c2; c += 1) {
            if (g[r][c] === 1) on += 1;
            else if (g[r][c] === -1) unk.push([r, c]);
          }
        }
        if (on > room.clue || on + unk.length < room.clue) return false;
        if (unk.length > 0) {
          if (on === room.clue) {
            for (const [r, c] of unk) g[r][c] = 0;
            changed = true;
          } else if (on + unk.length === room.clue) {
            for (const [r, c] of unk) {
              if (!setBlack(g, r, c)) return false;
            }
            changed = true;
          }
        }
      }

      // 2. Span-3 rule on confirmed white (0) runs + single-cell extension forcing
      // Horizontal
      for (let r = 0; r < size; r += 1) {
        let c = 0;
        while (c < size) {
          if (g[r][c] !== 0) {
            c += 1;
            continue;
          }
          const startC = c;
          let crossings = 0;
          while (c < size && g[r][c] === 0) {
            if (c > startC && rg[r][c] !== rg[r][c - 1]) crossings += 1;
            c += 1;
          }
          if (crossings >= 2) return false;
          if (crossings === 1) {
            // If left neighbor is -1 in a new room -> must be BLACK!
            if (startC > 0 && g[r][startC - 1] === -1 && rg[r][startC - 1] !== rg[r][startC]) {
              if (!setBlack(g, r, startC - 1)) return false;
              changed = true;
            }
            // If right neighbor is -1 in a new room -> must be BLACK!
            if (c < size && g[r][c] === -1 && rg[r][c] !== rg[r][c - 1]) {
              if (!setBlack(g, r, c)) return false;
              changed = true;
            }
          }
        }
      }
      // Vertical
      for (let c = 0; c < size; c += 1) {
        let r = 0;
        while (r < size) {
          if (g[r][c] !== 0) {
            r += 1;
            continue;
          }
          const startR = r;
          let crossings = 0;
          while (r < size && g[r][c] === 0) {
            if (r > startR && rg[r][c] !== rg[r - 1][c]) crossings += 1;
            r += 1;
          }
          if (crossings >= 2) return false;
          if (crossings === 1) {
            if (startR > 0 && g[startR - 1][c] === -1 && rg[startR - 1][c] !== rg[startR][c]) {
              if (!setBlack(g, startR - 1, c)) return false;
              changed = true;
            }
            if (r < size && g[r][c] === -1 && rg[r][c] !== rg[r - 1][c]) {
              if (!setBlack(g, r, c)) return false;
              changed = true;
            }
          }
        }
      }
    }

    // 3. White connectivity (non-black cells must stay connected!)
    if (!isWhiteConnected(size, (r, c) => g[r][c] === 1)) return false;
    return true;
  }

  function dfs(g) {
    if (found.length >= limit) return;
    const work = clone2D(g);
    if (!propagate(work)) return;

    // Pick MRV unknown cell: tightest unsatisfied numbered room first, else first unknown
    let pick = null;
    let bestUnk = Infinity;
    for (const room of rooms) {
      if (room.clue < 0) continue;
      let on = 0;
      let unkCnt = 0;
      let firstU = null;
      for (let r = room.r1; r <= room.r2; r += 1) {
        for (let c = room.c1; c <= room.c2; c += 1) {
          if (work[r][c] === 1) on += 1;
          else if (work[r][c] === -1) {
            if (!firstU) firstU = [r, c];
            unkCnt += 1;
          }
        }
      }
      if (on < room.clue && unkCnt < bestUnk) {
        bestUnk = unkCnt;
        pick = firstU;
        if (unkCnt <= 2) break;
      }
    }

    if (!pick) {
      for (let r = 0; r < size && !pick; r += 1) {
        for (let c = 0; c < size; c += 1) {
          if (work[r][c] === -1) {
            pick = [r, c];
            break;
          }
        }
      }
    }

    if (!pick) {
      const sol = emptyGrid(size, EMPTY);
      for (let r = 0; r < size; r += 1) {
        for (let c = 0; c < size; c += 1) {
          if (work[r][c] === 1) sol[r][c] = BLACK;
        }
      }
      if (evaluateBoard(size, rooms, sol).solved) {
        found.push(sol);
      }
      return;
    }

    const [pr, pc] = pick;
    const order = rng && rng.next() < 0.5 ? [0, 1] : [1, 0];
    for (const val of order) {
      const next = clone2D(work);
      if (val === 1) {
        if (setBlack(next, pr, pc)) dfs(next);
      } else {
        next[pr][pc] = 0;
        dfs(next);
      }
      if (found.length >= limit) return;
    }
  }

  dfs(emptyGrid(size, -1));
  return found;
}

export function countSolutions(size, rooms, limit = 2) {
  return findSolutions(size, rooms, limit).length;
}

function buildRandomRooms(size, maxArea, rng) {
  const rects = [{ r1: 0, c1: 0, r2: size - 1, c2: size - 1 }];
  let guard = 0;
  while (guard < 200) {
    guard += 1;
    let idx = rects.findIndex((rc) => (rc.r2 - rc.r1 + 1) * (rc.c2 - rc.c1 + 1) > maxArea);
    if (idx === -1) {
      const big = [];
      for (let i = 0; i < rects.length; i += 1) {
        if ((rects[i].r2 - rects[i].r1 + 1) * (rects[i].c2 - rects[i].c1 + 1) >= 4) big.push(i);
      }
      if (big.length === 0 || rects.length >= Math.floor((size * size) / 3.2)) break;
      if (rng.next() < 0.3) break;
      idx = rng.pick(big);
    }

    const rc = rects[idx];
    const h = rc.r2 - rc.r1 + 1;
    const w = rc.c2 - rc.c1 + 1;
    const opts = [];
    for (let sr = rc.r1; sr < rc.r2; sr += 1) {
      if ((sr - rc.r1 + 1) * w >= 2 && (rc.r2 - sr) * w >= 2) opts.push(['h', sr]);
    }
    for (let sc = rc.c1; sc < rc.c2; sc += 1) {
      if (h * (sc - rc.c1 + 1) >= 2 && h * (rc.c2 - sc) >= 2) opts.push(['v', sc]);
    }
    if (opts.length === 0) break;

    const [dir, cut] = rng.pick(opts);
    if (dir === 'h') {
      rects.splice(
        idx,
        1,
        { r1: rc.r1, c1: rc.c1, r2: cut, c2: rc.c2 },
        { r1: cut + 1, c1: rc.c1, r2: rc.r2, c2: rc.c2 },
      );
    } else {
      rects.splice(
        idx,
        1,
        { r1: rc.r1, c1: rc.c1, r2: rc.r2, c2: cut },
        { r1: rc.r1, c1: cut + 1, r2: rc.r2, c2: rc.c2 },
      );
    }
  }
  return rects.map((rc, id) => ({ id, ...rc, clue: -1 }));
}

export function generatePuzzle(difficulty = 'easy', rng = createRng(1)) {
  const diff = VALID_DIFFICULTIES.includes(difficulty) ? difficulty : 'easy';
  const size = DIFFICULTY_SIZE[diff];
  const maxArea = diff === 'easy' ? 6 : diff === 'medium' ? 6 : 8;

  for (let attempt = 0; attempt < 150; attempt += 1) {
    const rooms = buildRandomRooms(size, maxArea, rng);
    const sols = findSolutions(size, rooms, 1, rng);
    if (sols.length === 0) continue;
    const solution = sols[0];

    // Assign exact black counts to every room
    for (const room of rooms) {
      let cnt = 0;
      for (let r = room.r1; r <= room.r2; r += 1) {
        for (let c = room.c1; c <= room.c2; c += 1) {
          if (solution[r][c] === BLACK) cnt += 1;
        }
      }
      room.clue = cnt;
    }

    if (countSolutions(size, rooms, 2) !== 1) continue;

    // Prune redundant room clues while strictly preserving countSolutions === 1
    const maxBlankRatio = diff === 'easy' ? 0.25 : diff === 'medium' ? 0.45 : 0.65;
    const maxBlanks = Math.floor(rooms.length * maxBlankRatio);
    let blanks = 0;

    for (const room of rng.shuffle(rooms.slice())) {
      if (blanks >= maxBlanks) break;
      const backup = room.clue;
      room.clue = -1;
      if (countSolutions(size, rooms, 2) === 1) {
        blanks += 1;
      } else {
        room.clue = backup;
      }
    }

    return { difficulty: diff, size, rooms, solution };
  }

  throw new Error(`Failed to generate unique Heyawake puzzle for difficulty: ${diff}`);
}

export function createStateFromPuzzle(puzzle, options = {}) {
  const size = puzzle.size;
  const difficulty = VALID_DIFFICULTIES.includes(options.difficulty)
    ? options.difficulty
    : puzzle.difficulty || 'easy';
  const rooms = puzzle.rooms.map((rm) => ({ ...rm }));
  const marks = options.marks ? clone2D(options.marks) : emptyGrid(size, EMPTY);
  const check = evaluateBoard(size, rooms, marks);

  return {
    difficulty,
    size,
    seed: options.seed ?? 'custom',
    rooms,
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
  const seed = options.seed ?? `heyawake-${difficulty}-1`;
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
  if (![EMPTY, BLACK, WHITE].includes(value)) {
    return { ok: false, state, reason: 'invalid_value' };
  }
  if (state.marks[r][c] === value) {
    return { ok: true, state };
  }

  const nextMarks = clone2D(state.marks);
  nextMarks[r][c] = value;
  const check = evaluateBoard(state.size, state.rooms, nextMarks);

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

  // First remove any wrongly shaded black cell, then shade a missing solution black cell
  for (let r = 0; r < state.size; r += 1) {
    for (let c = 0; c < state.size; c += 1) {
      if (state.marks[r][c] === BLACK && state.solution[r][c] !== BLACK) {
        const res = setCellMark(state, r, c, WHITE);
        return { ...res, state: { ...res.state, hintsUsed: state.hintsUsed + 1 } };
      }
    }
  }
  for (let r = 0; r < state.size; r += 1) {
    for (let c = 0; c < state.size; c += 1) {
      if (state.solution[r][c] === BLACK && state.marks[r][c] !== BLACK) {
        const res = setCellMark(state, r, c, BLACK);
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
