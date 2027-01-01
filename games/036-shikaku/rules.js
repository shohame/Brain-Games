import { createRng } from '../../shared/js/rng.js';

export const VALID_DIFFICULTIES = Object.freeze(['easy', 'medium', 'hard']);
export const DIFFICULTY_SIZE = Object.freeze({
  easy: 5,
  medium: 7,
  hard: 9,
});

function clone2D(grid) {
  return grid.map((row) => row.slice());
}

function cloneRects(rects) {
  return rects.map((rc) => ({ ...rc }));
}

export function normalizeRect(r1, c1, r2, c2) {
  return {
    r1: Math.min(r1, r2),
    c1: Math.min(c1, c2),
    r2: Math.max(r1, r2),
    c2: Math.max(c1, c2),
  };
}

export function rectArea(rect) {
  return (rect.r2 - rect.r1 + 1) * (rect.c2 - rect.c1 + 1);
}

export function rectsOverlap(a, b) {
  return !(a.r2 < b.r1 || b.r2 < a.r1 || a.c2 < b.c1 || b.c2 < a.c1);
}

export function rectContainsCell(rect, r, c) {
  return r >= rect.r1 && r <= rect.r2 && c >= rect.c1 && c <= rect.c2;
}

export function evaluateBoard(size, clues, rects) {
  const owner = Array.from({ length: size }, () => Array(size).fill(-1));
  const validRectIds = new Set();
  const errorRectIds = new Set();
  let coveredCells = 0;
  let hasOverlap = false;

  let totalClues = 0;
  for (let r = 0; r < size; r += 1) {
    for (let c = 0; c < size; c += 1) {
      if (clues[r][c] > 0) totalClues += 1;
    }
  }

  for (const rect of rects) {
    const area = rectArea(rect);
    let clueCount = 0;
    let clueValue = 0;
    let rectOverlap = false;

    for (let r = rect.r1; r <= rect.r2; r += 1) {
      for (let c = rect.c1; c <= rect.c2; c += 1) {
        if (owner[r][c] !== -1) {
          hasOverlap = true;
          rectOverlap = true;
        } else {
          owner[r][c] = rect.id;
          coveredCells += 1;
        }
        if (clues[r][c] > 0) {
          clueCount += 1;
          clueValue = clues[r][c];
        }
      }
    }

    if (!rectOverlap && clueCount === 1 && clueValue === area) {
      validRectIds.add(rect.id);
    } else {
      errorRectIds.add(rect.id);
    }
  }

  const totalCells = size * size;
  const solved =
    !hasOverlap &&
    coveredCells === totalCells &&
    errorRectIds.size === 0 &&
    validRectIds.size === totalClues;

  return {
    owner,
    coveredCells,
    totalCells,
    totalClues,
    validRectIds,
    errorRectIds,
    hasOverlap,
    solved,
  };
}

// Exact-cover MRV Shikaku solver
export function findSolutions(size, clues, limit = 2) {
  const clueList = [];
  const clueIdGrid = Array.from({ length: size }, () => Array(size).fill(-1));
  for (let r = 0; r < size; r += 1) {
    for (let c = 0; c < size; c += 1) {
      if (clues[r][c] > 0) {
        clueIdGrid[r][c] = clueList.length;
        clueList.push({ id: clueList.length, r, c, area: clues[r][c] });
      }
    }
  }

  // Verify sum of clue areas === size*size
  const areaSum = clueList.reduce((acc, cl) => acc + cl.area, 0);
  if (areaSum !== size * size) return [];

  // Precompute all legal candidate rectangles for each clue (containing ONLY that clue)
  const candidates = clueList.map((cl) => {
    const list = [];
    const A = cl.area;
    for (let h = 1; h <= Math.min(A, size); h += 1) {
      if (A % h !== 0) continue;
      const w = A / h;
      if (w > size) continue;
      const minR1 = Math.max(0, cl.r - h + 1);
      const maxR1 = Math.min(cl.r, size - h);
      const minC1 = Math.max(0, cl.c - w + 1);
      const maxC1 = Math.min(cl.c, size - w);

      for (let r1 = minR1; r1 <= maxR1; r1 += 1) {
        const r2 = r1 + h - 1;
        for (let c1 = minC1; c1 <= maxC1; c1 += 1) {
          const c2 = c1 + w - 1;
          let otherClue = false;
          for (let r = r1; r <= r2 && !otherClue; r += 1) {
            for (let c = c1; c <= c2; c += 1) {
              if (clueIdGrid[r][c] !== -1 && clueIdGrid[r][c] !== cl.id) {
                otherClue = true;
                break;
              }
            }
          }
          if (!otherClue) {
            list.push({ clueId: cl.id, r1, c1, r2, c2 });
          }
        }
      }
    }
    return list;
  });

  for (const cands of candidates) {
    if (cands.length === 0) return [];
  }

  const found = [];
  const used = Array.from({ length: size }, () => Array(size).fill(false));
  const placedClue = Array(clueList.length).fill(false);
  const chosen = [];

  function fits(rect) {
    for (let r = rect.r1; r <= rect.r2; r += 1) {
      for (let c = rect.c1; c <= rect.c2; c += 1) {
        if (used[r][c]) return false;
      }
    }
    return true;
  }

  function mark(rect, val) {
    for (let r = rect.r1; r <= rect.r2; r += 1) {
      for (let c = rect.c1; c <= rect.c2; c += 1) {
        used[r][c] = val;
      }
    }
  }

  function dfs(placedCount) {
    if (found.length >= limit) return;
    if (placedCount === clueList.length) {
      found.push(chosen.map(({ r1, c1, r2, c2 }) => ({ r1, c1, r2, c2 })));
      return;
    }

    // MRV: pick either unplaced clue with fewest fitting rectangles, OR uncovered cell with fewest covering rects
    let bestCands = null;
    let bestClueIdx = -1;

    for (let i = 0; i < clueList.length; i += 1) {
      if (placedClue[i]) continue;
      const valid = [];
      for (const rect of candidates[i]) {
        if (fits(rect)) valid.push(rect);
      }
      if (valid.length === 0) return;
      if (!bestCands || valid.length < bestCands.length) {
        bestCands = valid;
        bestClueIdx = i;
        if (valid.length === 1) break;
      }
    }

    // Also check if any uncovered cell has 0 or 1 covering candidate across all unplaced clues
    if (bestCands.length > 1) {
      for (let r = 0; r < size; r += 1) {
        for (let c = 0; c < size; c += 1) {
          if (used[r][c]) continue;
          const covering = [];
          for (let i = 0; i < clueList.length; i += 1) {
            if (placedClue[i]) continue;
            for (const rect of candidates[i]) {
              if (rectContainsCell(rect, r, c) && fits(rect)) {
                covering.push(rect);
                if (covering.length >= bestCands.length) break;
              }
            }
            if (covering.length >= bestCands.length) break;
          }
          if (covering.length === 0) return;
          if (covering.length < bestCands.length) {
            bestCands = covering;
            bestClueIdx = -1; // cell-based branch (candidates may belong to different clues)
            if (covering.length === 1) break;
          }
        }
        if (bestCands.length === 1) break;
      }
    }

    for (const rect of bestCands) {
      const cid = bestClueIdx !== -1 ? bestClueIdx : rect.clueId;
      placedClue[cid] = true;
      mark(rect, true);
      chosen.push(rect);
      dfs(placedCount + 1);
      chosen.pop();
      mark(rect, false);
      placedClue[cid] = false;
      if (found.length >= limit) return;
    }
  }

  dfs(0);
  return found;
}

export function countSolutions(size, clues, limit = 2) {
  return findSolutions(size, clues, limit).length;
}

function buildRandomPartition(size, maxArea, rng) {
  const rects = [{ r1: 0, c1: 0, r2: size - 1, c2: size - 1 }];
  let guard = 0;

  while (guard < 200) {
    guard += 1;
    // Prefer splitting any rectangle whose area exceeds maxArea, else optionally split large ones >= 4
    let idx = rects.findIndex((rc) => rectArea(rc) > maxArea);
    if (idx === -1) {
      const splittable = [];
      for (let i = 0; i < rects.length; i += 1) {
        if (rectArea(rects[i]) >= 4) splittable.push(i);
      }
      if (splittable.length === 0 || rects.length >= Math.floor((size * size) / 3.4)) break;
      if (rng.next() < 0.35) break;
      idx = rng.pick(splittable);
    }

    const rc = rects[idx];
    const h = rc.r2 - rc.r1 + 1;
    const w = rc.c2 - rc.c1 + 1;
    const options = [];
    for (let sr = rc.r1; sr < rc.r2; sr += 1) {
      const a1 = (sr - rc.r1 + 1) * w;
      const a2 = (rc.r2 - sr) * w;
      if (a1 >= 2 && a2 >= 2) options.push(['h', sr]);
    }
    for (let sc = rc.c1; sc < rc.c2; sc += 1) {
      const a1 = h * (sc - rc.c1 + 1);
      const a2 = h * (rc.c2 - sc);
      if (a1 >= 2 && a2 >= 2) options.push(['v', sc]);
    }

    if (options.length === 0) {
      // Allow 1-cell fallback split only if forced by maxArea
      if (rectArea(rc) > maxArea) {
        if (h > 1) options.push(['h', rc.r1]);
        else if (w > 1) options.push(['v', rc.c1]);
      }
      if (options.length === 0) break;
    }

    const [dir, cut] = rng.pick(options);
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

  return rects;
}

function rectKey(rc) {
  return `${rc.r1},${rc.c1},${rc.r2},${rc.c2}`;
}

export function generatePuzzle(difficulty = 'easy', rng = createRng(1)) {
  const diff = VALID_DIFFICULTIES.includes(difficulty) ? difficulty : 'easy';
  const size = DIFFICULTY_SIZE[diff];
  const maxArea = diff === 'easy' ? 6 : diff === 'medium' ? 9 : 12;

  for (let attempt = 0; attempt < 80; attempt += 1) {
    const solution = buildRandomPartition(size, maxArea, rng);
    const cluePositions = solution.map((rc) => [
      rng.int(rc.r1, rc.r2),
      rng.int(rc.c1, rc.c2),
    ]);

    const buildClues = () => {
      const clues = Array.from({ length: size }, () => Array(size).fill(0));
      solution.forEach((rc, idx) => {
        const [cr, cc] = cluePositions[idx];
        clues[cr][cc] = rectArea(rc);
      });
      return clues;
    };

    let clues = buildClues();
    let sols = findSolutions(size, clues, 2);

    // Targeted clue-relocation repair: move a clue inside its intended rectangle to a cell
    // that falls in a DIFFERENT rectangle of the competing solution, breaking the ambiguity!
    for (let repair = 0; sols.length === 2 && repair < 20; repair += 1) {
      const solKeys = new Set(solution.map(rectKey));
      const alt = sols[0].every((rc) => solKeys.has(rectKey(rc))) ? sols[1] : sols[0];

      // Map each cell to its rectangle index in alt
      const altOwner = Array.from({ length: size }, () => Array(size).fill(-1));
      alt.forEach((rc, idx) => {
        for (let r = rc.r1; r <= rc.r2; r += 1) {
          for (let c = rc.c1; c <= rc.c2; c += 1) altOwner[r][c] = idx;
        }
      });

      const differingIndices = [];
      const altKeys = new Set(alt.map(rectKey));
      solution.forEach((rc, idx) => {
        if (!altKeys.has(rectKey(rc))) differingIndices.push(idx);
      });
      if (differingIndices.length === 0) break;

      let moved = false;
      for (const idx of rng.shuffle(differingIndices)) {
        const rc = solution[idx];
        const [oldR, oldC] = cluePositions[idx];
        const oldAltRect = altOwner[oldR][oldC];
        const altCells = [];
        for (let r = rc.r1; r <= rc.r2; r += 1) {
          for (let c = rc.c1; c <= rc.c2; c += 1) {
            if (altOwner[r][c] !== oldAltRect) altCells.push([r, c]);
          }
        }
        if (altCells.length > 0) {
          cluePositions[idx] = rng.pick(altCells);
          clues = buildClues();
          moved = true;
          break;
        }
      }
      if (!moved) break;
      sols = findSolutions(size, clues, 2);
    }

    if (sols.length === 1) {
      return { difficulty: diff, size, clues, solution };
    }
  }

  throw new Error(`Failed to generate unique Shikaku puzzle for difficulty: ${diff}`);
}

export function createStateFromPuzzle(puzzle, options = {}) {
  const size = puzzle.clues.length;
  const difficulty = VALID_DIFFICULTIES.includes(options.difficulty)
    ? options.difficulty
    : puzzle.difficulty || 'easy';
  const rects = options.rects ? cloneRects(options.rects) : [];
  const check = evaluateBoard(size, puzzle.clues, rects);

  return {
    difficulty,
    size,
    seed: options.seed ?? 'custom',
    clues: clone2D(puzzle.clues),
    rects,
    solution: cloneRects(puzzle.solution),
    nextRectId: rects.reduce((m, rc) => Math.max(m, rc.id + 1), 1),
    history: [],
    status: check.solved ? 'won' : 'playing',
    hintsUsed: 0,
    moves: 0,
  };
}

export function createInitialState(options = {}) {
  const difficulty = VALID_DIFFICULTIES.includes(options.difficulty) ? options.difficulty : 'easy';
  const seed = options.seed ?? `shikaku-${difficulty}-1`;
  const puzzle = generatePuzzle(difficulty, createRng(seed));
  return createStateFromPuzzle(puzzle, { difficulty, seed });
}

export function addRectangle(state, r1, c1, r2, c2) {
  if (!state || state.status !== 'playing') {
    return { ok: false, state, reason: 'game_over' };
  }
  const norm = normalizeRect(r1, c1, r2, c2);
  if (norm.r1 < 0 || norm.r2 >= state.size || norm.c1 < 0 || norm.c2 >= state.size) {
    return { ok: false, state, reason: 'out_of_bounds' };
  }

  // Replace any existing rectangles overlapping the new rectangle cleanly
  const kept = state.rects.filter((rc) => !rectsOverlap(rc, norm));
  const nextRect = { id: state.nextRectId, ...norm };
  const nextRects = [...kept, nextRect];
  const check = evaluateBoard(state.size, state.clues, nextRects);

  return {
    ok: true,
    state: {
      ...state,
      rects: nextRects,
      nextRectId: state.nextRectId + 1,
      history: [...state.history, cloneRects(state.rects)],
      status: check.solved ? 'won' : 'playing',
      moves: state.moves + 1,
    },
  };
}

export function removeRectangleAt(state, r, c) {
  if (!state || state.status !== 'playing') {
    return { ok: false, state, reason: 'game_over' };
  }
  const target = state.rects.find((rc) => rectContainsCell(rc, r, c));
  if (!target) {
    return { ok: false, state, reason: 'no_rectangle' };
  }
  const nextRects = state.rects.filter((rc) => rc.id !== target.id);
  return {
    ok: true,
    state: {
      ...state,
      rects: nextRects,
      history: [...state.history, cloneRects(state.rects)],
      moves: state.moves + 1,
    },
  };
}

export function applyHint(state) {
  if (!state || state.status !== 'playing') {
    return { ok: false, state, reason: 'game_over' };
  }

  const placedKeys = new Set(state.rects.map(rectKey));
  for (const solRect of state.solution) {
    if (!placedKeys.has(rectKey(solRect))) {
      const res = addRectangle(state, solRect.r1, solRect.c1, solRect.r2, solRect.c2);
      return { ...res, state: { ...res.state, hintsUsed: state.hintsUsed + 1 } };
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
      rects: cloneRects(prev),
      history: state.history.slice(0, -1),
    },
  };
}

export function restartCurrentPuzzle(state) {
  return {
    ...state,
    rects: [],
    history: [],
    status: 'playing',
    hintsUsed: 0,
    moves: 0,
  };
}
