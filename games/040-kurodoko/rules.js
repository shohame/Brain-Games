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

export function countVisibleWhite(size, isBlackFn, r, c) {
  if (isBlackFn(r, c)) return 0;
  let count = 1; // includes self
  for (const [dr, dc] of ORTHO_DIRS) {
    let nr = r + dr;
    let nc = c + dc;
    while (nr >= 0 && nr < size && nc >= 0 && nc < size && !isBlackFn(nr, nc)) {
      count += 1;
      nr += dr;
      nc += dc;
    }
  }
  return count;
}

export function evaluateBoard(clues, marks) {
  const size = clues.length;
  const isBlack = (r, c) => marks[r][c] === BLACK;
  const satisfiedClues = new Set();
  const tooSmallClues = new Set();
  const adjacentBlacks = new Set();
  let totalClues = 0;

  for (let r = 0; r < size; r += 1) {
    for (let c = 0; c < size; c += 1) {
      if (clues[r][c] > 0) {
        totalClues += 1;
        const vis = countVisibleWhite(size, isBlack, r, c);
        if (vis === clues[r][c]) satisfiedClues.add(`${r},${c}`);
        else if (vis < clues[r][c]) tooSmallClues.add(`${r},${c}`);
      }
      if (marks[r][c] === BLACK) {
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
  }

  const whiteConnected = isWhiteConnected(size, isBlack);
  const noAdjacent = adjacentBlacks.size === 0;
  const allCluesOk = satisfiedClues.size === totalClues && tooSmallClues.size === 0;
  const solved = allCluesOk && noAdjacent && whiteConnected;

  return {
    satisfiedClues,
    tooSmallClues,
    totalClues,
    adjacentBlacks,
    whiteConnected,
    noAdjacent,
    allCluesOk,
    solved,
  };
}

// Exact Kurodoko solver: state -1 unknown, 0 white, 1 black
export function findSolutions(clues, limit = 2) {
  const size = clues.length;
  const found = [];

  const clueList = [];
  const init = emptyGrid(size, -1);
  for (let r = 0; r < size; r += 1) {
    for (let c = 0; c < size; c += 1) {
      if (clues[r][c] > 0) {
        clueList.push({ r, c, target: clues[r][c] });
        init[r][c] = 0;
      }
    }
  }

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

      for (const cl of clueList) {
        let minVis = 1;
        let maxVis = 1;
        const maxRays = [];
        const tipUnknowns = [];

        for (const [dr, dc] of ORTHO_DIRS) {
          let nr = cl.r + dr;
          let nc = cl.c + dc;
          let confirmed = 0;
          let hitUnk = false;
          let firstUnk = null;
          let maxRay = 0;

          while (nr >= 0 && nr < size && nc >= 0 && nc < size && g[nr][nc] !== 1) {
            maxRay += 1;
            if (!hitUnk) {
              if (g[nr][nc] === 0) {
                confirmed += 1;
              } else {
                hitUnk = true;
                firstUnk = [nr, nc];
              }
            }
            nr += dr;
            nc += dc;
          }

          minVis += confirmed;
          maxVis += maxRay;
          maxRays.push({ dr, dc, maxRay, confirmed, firstUnk });
          if (firstUnk) tipUnknowns.push(firstUnk);
        }

        if (minVis > cl.target || maxVis < cl.target) return false;

        // If minVis === target -> every ray's first unknown cell MUST be black!
        if (minVis === cl.target && tipUnknowns.length > 0) {
          for (const [ur, uc] of tipUnknowns) {
            if (!setBlack(g, ur, uc)) return false;
          }
          changed = true;
          continue;
        }

        // If maxVis === target -> every non-black cell along all 4 rays MUST be white!
        if (maxVis === cl.target && minVis < cl.target) {
          for (const { dr, dc, maxRay } of maxRays) {
            for (let step = 1; step <= maxRay; step += 1) {
              const nr = cl.r + dr * step;
              const nc = cl.c + dc * step;
              if (g[nr][nc] === -1) {
                g[nr][nc] = 0;
                changed = true;
              }
            }
          }
          continue;
        }

        // Per-direction lower bound: direction d must contribute at least `need = target - (maxVis - maxRay)`
        for (const { dr, dc, maxRay, confirmed, firstUnk } of maxRays) {
          const need = cl.target - (maxVis - maxRay);
          if (need > confirmed) {
            for (let step = confirmed + 1; step <= need; step += 1) {
              const nr = cl.r + dr * step;
              const nc = cl.c + dc * step;
              if (g[nr][nc] === 1) return false;
              if (g[nr][nc] === -1) {
                g[nr][nc] = 0;
                changed = true;
              }
            }
          }
          // Overflow check: if making `firstUnk` white would connect to a run of confirmed 0s exceeding target -> must be black!
          if (firstUnk) {
            const [ur, uc] = firstUnk;
            let extra = 1;
            let sr = ur + dr;
            let sc = uc + dc;
            while (sr >= 0 && sr < size && sc >= 0 && sc < size && g[sr][sc] === 0) {
              extra += 1;
              sr += dr;
              sc += dc;
            }
            if (minVis + extra > cl.target) {
              if (!setBlack(g, ur, uc)) return false;
              changed = true;
            }
          }
        }
      }
    }

    if (!isWhiteConnected(size, (r, c) => g[r][c] === 1)) return false;
    return true;
  }

  function dfs(g) {
    if (found.length >= limit) return;
    const work = clone2D(g);
    if (!propagate(work)) return;

    // Pick unknown cell on the ray of the tightest unsatisfied clue
    let pick = null;
    let bestSlack = Infinity;
    for (const cl of clueList) {
      let minVis = 1;
      let maxVis = 1;
      let firstU = null;
      for (const [dr, dc] of ORTHO_DIRS) {
        let nr = cl.r + dr;
        let nc = cl.c + dc;
        let hitU = false;
        while (nr >= 0 && nr < size && nc >= 0 && nc < size && work[nr][nc] !== 1) {
          maxVis += 1;
          if (!hitU) {
            if (work[nr][nc] === 0) minVis += 1;
            else {
              hitU = true;
              if (!firstU) firstU = [nr, nc];
            }
          }
          nr += dr;
          nc += dc;
        }
      }
      if (firstU) {
        const slack = maxVis - minVis;
        if (slack < bestSlack) {
          bestSlack = slack;
          pick = firstU;
          if (slack <= 2) break;
        }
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
      if (evaluateBoard(clues, sol).solved) {
        found.push(sol);
      }
      return;
    }

    const [pr, pc] = pick;
    const g1 = clone2D(work);
    if (setBlack(g1, pr, pc)) dfs(g1);
    if (found.length >= limit) return;

    const g0 = clone2D(work);
    g0[pr][pc] = 0;
    dfs(g0);
  }

  dfs(init);
  return found;
}

export function countSolutions(clues, limit = 2) {
  return findSolutions(clues, limit).length;
}

function buildRandomShading(size, rng) {
  const sol = emptyGrid(size, EMPTY);
  const coords = [];
  for (let r = 0; r < size; r += 1) {
    for (let c = 0; c < size; c += 1) coords.push([r, c]);
  }
  const targetBlacks = Math.floor(size * size * (0.24 + rng.next() * 0.08));
  let blacks = 0;

  for (const [r, c] of rng.shuffle(coords)) {
    if (blacks >= targetBlacks) break;
    let adj = false;
    for (const [dr, dc] of ORTHO_DIRS) {
      const nr = r + dr;
      const nc = c + dc;
      if (nr >= 0 && nr < size && nc >= 0 && nc < size && sol[nr][nc] === BLACK) {
        adj = true;
        break;
      }
    }
    if (adj) continue;
    sol[r][c] = BLACK;
    if (!isWhiteConnected(size, (rr, cc) => sol[rr][cc] === BLACK)) {
      sol[r][c] = EMPTY;
      continue;
    }
    blacks += 1;
  }

  return { solution: sol, blacks };
}

export function generatePuzzle(difficulty = 'easy', rng = createRng(1)) {
  const diff = VALID_DIFFICULTIES.includes(difficulty) ? difficulty : 'easy';
  const size = DIFFICULTY_SIZE[diff];

  for (let attempt = 0; attempt < 120; attempt += 1) {
    const { solution, blacks } = buildRandomShading(size, rng);
    if (blacks < Math.max(3, size - 1)) continue;

    const isBlack = (r, c) => solution[r][c] === BLACK;
    const clues = emptyGrid(size, 0);
    const whiteCoords = [];
    for (let r = 0; r < size; r += 1) {
      for (let c = 0; c < size; c += 1) {
        if (!isBlack(r, c)) {
          clues[r][c] = countVisibleWhite(size, isBlack, r, c);
          whiteCoords.push([r, c]);
        }
      }
    }

    if (countSolutions(clues, 2) !== 1) continue;

    // Prune clues in shuffled order while strictly preserving countSolutions === 1
    const maxPruneRatio = diff === 'easy' ? 0.52 : diff === 'medium' ? 0.68 : 0.85;
    const maxPrune = Math.floor(whiteCoords.length * maxPruneRatio);
    let pruned = 0;

    for (const [r, c] of rng.shuffle(whiteCoords)) {
      if (pruned >= maxPrune) break;
      const backup = clues[r][c];
      clues[r][c] = 0;
      if (countSolutions(clues, 2) === 1) {
        pruned += 1;
      } else {
        clues[r][c] = backup;
      }
    }

    return { difficulty: diff, size, clues, solution };
  }

  throw new Error(`Failed to generate unique Kurodoko puzzle for difficulty: ${diff}`);
}

export function createStateFromPuzzle(puzzle, options = {}) {
  const size = puzzle.clues.length;
  const difficulty = VALID_DIFFICULTIES.includes(options.difficulty)
    ? options.difficulty
    : puzzle.difficulty || 'easy';
  const marks = options.marks ? clone2D(options.marks) : emptyGrid(size, EMPTY);
  const check = evaluateBoard(puzzle.clues, marks);

  return {
    difficulty,
    size,
    seed: options.seed ?? 'custom',
    clues: clone2D(puzzle.clues),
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
  const seed = options.seed ?? `kurodoko-${difficulty}-1`;
  const puzzle = generatePuzzle(difficulty, createRng(seed));
  return createStateFromPuzzle(puzzle, { difficulty, seed });
}

export function setCellMark(state, r, c, value) {
  if (!state || state.status !== 'playing') return { ok: false, state, reason: 'game_over' };
  if (r < 0 || r >= state.size || c < 0 || c >= state.size) {
    return { ok: false, state, reason: 'out_of_bounds' };
  }
  if (state.clues[r][c] > 0) return { ok: false, state, reason: 'clue_cell' };
  if (![EMPTY, BLACK, WHITE].includes(value)) return { ok: false, state, reason: 'invalid_value' };
  if (state.marks[r][c] === value) return { ok: true, state };

  const nextMarks = clone2D(state.marks);
  nextMarks[r][c] = value;
  const check = evaluateBoard(state.clues, nextMarks);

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
  if (!state || state.status !== 'playing') return { ok: false, state, reason: 'game_over' };

  // First remove any wrongly shaded black cell, then shade a missing solution black cell
  for (let r = 0; r < state.size; r += 1) {
    for (let c = 0; c < state.size; c += 1) {
      if (state.clues[r][c] > 0) continue;
      if (state.marks[r][c] === BLACK && state.solution[r][c] !== BLACK) {
        const res = setCellMark(state, r, c, WHITE);
        return { ...res, state: { ...res.state, hintsUsed: state.hintsUsed + 1 } };
      }
    }
  }
  for (let r = 0; r < state.size; r += 1) {
    for (let c = 0; c < state.size; c += 1) {
      if (state.clues[r][c] > 0) continue;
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
