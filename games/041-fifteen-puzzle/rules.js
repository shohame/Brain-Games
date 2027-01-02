import { createRng } from '../../shared/js/rng.js';

export const SIZE = 4;
export const GOAL = Object.freeze([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 0]);
export const VALID_DIFFICULTIES = Object.freeze(['easy', 'medium', 'hard']);

export function countInversions(tiles) {
  let inv = 0;
  for (let i = 0; i < tiles.length; i += 1) {
    const a = tiles[i];
    if (a === 0) continue;
    for (let j = i + 1; j < tiles.length; j += 1) {
      const b = tiles[j];
      if (b !== 0 && a > b) inv += 1;
    }
  }
  return inv;
}

// Exact 4x4 Fifteen Puzzle reachability invariant:
// (inversions + blankRowFromBottom_1indexed) must be ODD.
export function isSolvable(tiles) {
  if (!Array.isArray(tiles) || tiles.length !== 16) return false;
  const blankIdx = tiles.indexOf(0);
  if (blankIdx === -1) return false;
  const blankRowFromBottom = SIZE - Math.floor(blankIdx / SIZE); // 1..4
  return (countInversions(tiles) + blankRowFromBottom) % 2 === 1;
}

export function isSolved(tiles) {
  for (let i = 0; i < 16; i += 1) {
    if (tiles[i] !== GOAL[i]) return false;
  }
  return true;
}

export function countInPlace(tiles) {
  let cnt = 0;
  for (let i = 0; i < 15; i += 1) {
    if (tiles[i] === i + 1) cnt += 1;
  }
  return cnt;
}

export function manhattanDistance(tiles) {
  let dist = 0;
  for (let i = 0; i < 16; i += 1) {
    const v = tiles[i];
    if (v === 0) continue;
    const goalIdx = v - 1;
    dist +=
      Math.abs(Math.floor(i / SIZE) - Math.floor(goalIdx / SIZE)) +
      Math.abs((i % SIZE) - (goalIdx % SIZE));
  }
  return dist;
}

export function linearConflictHeuristic(tiles) {
  let h = manhattanDistance(tiles);
  // Row linear conflicts
  for (let r = 0; r < SIZE; r += 1) {
    for (let c1 = 0; c1 < SIZE; c1 += 1) {
      const v1 = tiles[r * SIZE + c1];
      if (v1 === 0 || Math.floor((v1 - 1) / SIZE) !== r) continue;
      for (let c2 = c1 + 1; c2 < SIZE; c2 += 1) {
        const v2 = tiles[r * SIZE + c2];
        if (v2 === 0 || Math.floor((v2 - 1) / SIZE) !== r) continue;
        if (v1 > v2) h += 2;
      }
    }
  }
  // Column linear conflicts
  for (let c = 0; c < SIZE; c += 1) {
    for (let r1 = 0; r1 < SIZE; r1 += 1) {
      const v1 = tiles[r1 * SIZE + c];
      if (v1 === 0 || (v1 - 1) % SIZE !== c) continue;
      for (let r2 = r1 + 1; r2 < SIZE; r2 += 1) {
        const v2 = tiles[r2 * SIZE + c];
        if (v2 === 0 || (v2 - 1) % SIZE !== c) continue;
        if (v1 > v2) h += 2;
      }
    }
  }
  return h;
}

function getAdjacentIndices(blankIdx) {
  const r = Math.floor(blankIdx / SIZE);
  const c = blankIdx % SIZE;
  const nbs = [];
  if (r > 0) nbs.push((r - 1) * SIZE + c);
  if (r < SIZE - 1) nbs.push((r + 1) * SIZE + c);
  if (c > 0) nbs.push(r * SIZE + (c - 1));
  if (c < SIZE - 1) nbs.push(r * SIZE + (c + 1));
  return nbs;
}

export function getMovableIndices(tiles) {
  const blankIdx = tiles.indexOf(0);
  const br = Math.floor(blankIdx / SIZE);
  const bc = blankIdx % SIZE;
  const res = [];
  for (let i = 0; i < 16; i += 1) {
    if (i === blankIdx) continue;
    const r = Math.floor(i / SIZE);
    const c = i % SIZE;
    if (r === br || c === bc) res.push(i);
  }
  return res;
}

export function generateScramble(difficulty = 'easy', rng = createRng(1)) {
  const diff = VALID_DIFFICULTIES.includes(difficulty) ? difficulty : 'easy';

  if (diff === 'hard') {
    const tiles = rng.shuffle(GOAL.slice());
    if (!isSolvable(tiles)) {
      // Swap two non-zero tiles to flip inversion parity cleanly
      const i = tiles[0] !== 0 ? 0 : 2;
      const j = tiles[1] !== 0 ? 1 : 3;
      [tiles[i], tiles[j]] = [tiles[j], tiles[i]];
    }
    if (isSolved(tiles)) {
      // Perform 2 valid moves
      [tiles[14], tiles[15]] = [tiles[15], tiles[14]];
      [tiles[10], tiles[14]] = [tiles[14], tiles[10]];
    }
    return tiles;
  }

  const steps = diff === 'easy' ? 20 : 52;
  const tiles = GOAL.slice();
  let blank = 15;
  let prevBlank = -1;

  for (let s = 0; s < steps; s += 1) {
    const nbs = getAdjacentIndices(blank).filter((idx) => idx !== prevBlank);
    const pick = rng.pick(nbs);
    tiles[blank] = tiles[pick];
    tiles[pick] = 0;
    prevBlank = blank;
    blank = pick;
  }

  if (isSolved(tiles)) {
    const pick = getAdjacentIndices(blank)[0];
    tiles[blank] = tiles[pick];
    tiles[pick] = 0;
  }
  return tiles;
}

export function createStateFromTiles(tiles, options = {}) {
  const difficulty = VALID_DIFFICULTIES.includes(options.difficulty) ? options.difficulty : 'easy';
  const copy = tiles.slice();
  return {
    difficulty,
    seed: options.seed ?? 'custom',
    initialTiles: copy.slice(),
    tiles: copy,
    history: [],
    status: isSolved(copy) ? 'won' : 'playing',
    moves: 0,
    hintsUsed: 0,
  };
}

export function createInitialState(options = {}) {
  const difficulty = VALID_DIFFICULTIES.includes(options.difficulty) ? options.difficulty : 'easy';
  const seed = options.seed ?? `fifteen-${difficulty}-1`;
  const tiles = generateScramble(difficulty, createRng(seed));
  return createStateFromTiles(tiles, { difficulty, seed });
}

export function slideTile(state, index) {
  if (!state || state.status !== 'playing') return { ok: false, state, reason: 'game_over' };
  if (!Number.isInteger(index) || index < 0 || index >= 16) {
    return { ok: false, state, reason: 'out_of_bounds' };
  }
  const blankIdx = state.tiles.indexOf(0);
  if (index === blankIdx) return { ok: false, state, reason: 'blank_tile' };

  const br = Math.floor(blankIdx / SIZE);
  const bc = blankIdx % SIZE;
  const tr = Math.floor(index / SIZE);
  const tc = index % SIZE;
  if (br !== tr && bc !== tc) return { ok: false, state, reason: 'not_aligned' };

  const next = state.tiles.slice();
  const dr = Math.sign(tr - br);
  const dc = Math.sign(tc - bc);
  const steps = Math.abs(tr - br) + Math.abs(tc - bc);

  let curR = br;
  let curC = bc;
  for (let s = 0; s < steps; s += 1) {
    const nr = curR + dr;
    const nc = curC + dc;
    next[curR * SIZE + curC] = next[nr * SIZE + nc];
    curR = nr;
    curC = nc;
  }
  next[index] = 0;

  return {
    ok: true,
    state: {
      ...state,
      tiles: next,
      history: [...state.history, { tiles: state.tiles.slice(), moves: state.moves }],
      status: isSolved(next) ? 'won' : 'playing',
      moves: state.moves + steps,
    },
  };
}

// Slide a tile in direction `dir` ('up'|'down'|'left'|'right') INTO the blank space.
// e.g. 'up' moves the tile BELOW the blank upward into the blank.
export function slideDirection(state, dir) {
  if (!state || state.status !== 'playing') return { ok: false, state, reason: 'game_over' };
  const blankIdx = state.tiles.indexOf(0);
  const br = Math.floor(blankIdx / SIZE);
  const bc = blankIdx % SIZE;
  let tr = br;
  let tc = bc;
  if (dir === 'up') tr = br + 1;
  else if (dir === 'down') tr = br - 1;
  else if (dir === 'left') tc = bc + 1;
  else if (dir === 'right') tc = bc - 1;
  else return { ok: false, state, reason: 'invalid_dir' };

  if (tr < 0 || tr >= SIZE || tc < 0 || tc >= SIZE) {
    return { ok: false, state, reason: 'out_of_bounds' };
  }
  return slideTile(state, tr * SIZE + tc);
}

// Bounded IDA* hint solver with Manhattan + Linear Conflict heuristic.
// Falls back cleanly to best heuristic-improving neighbor if budget exceeded on deep hard scrambles.
export function getHintTile(state, nodeBudget = 18000) {
  if (!state || state.status !== 'playing') return -1;
  const work = state.tiles.slice();
  const startBlank = work.indexOf(0);
  let bound = linearConflictHeuristic(work);
  let nodes = 0;
  let budgetHit = false;
  let firstMove = -1;

  function search(g, blank, prevBlank) {
    nodes += 1;
    if (nodes > nodeBudget) {
      budgetHit = true;
      return Infinity;
    }
    const h = linearConflictHeuristic(work);
    const f = g + h;
    if (f > bound) return f;
    if (h === 0) return -1; // Found!

    let minOver = Infinity;
    const nbs = getAdjacentIndices(blank);
    for (const nb of nbs) {
      if (nb === prevBlank) continue;
      work[blank] = work[nb];
      work[nb] = 0;
      const t = search(g + 1, nb, blank);
      work[nb] = work[blank];
      work[blank] = 0;

      if (t === -1) {
        if (g === 0) firstMove = nb;
        return -1;
      }
      if (budgetHit) return Infinity;
      if (t < minOver) minOver = t;
    }
    return minOver;
  }

  while (!budgetHit && bound <= 50) {
    const res = search(0, startBlank, -1);
    if (res === -1 && firstMove !== -1) return firstMove;
    if (res === Infinity) break;
    bound = res;
  }

  // Fast heuristic fallback (never returns blank, avoids immediate undo if possible)
  const lastTiles = state.history.length > 0 ? state.history[state.history.length - 1].tiles : null;
  const lastBlank = lastTiles ? lastTiles.indexOf(0) : -1;
  let bestIdx = -1;
  let bestScore = Infinity;
  for (const nb of getAdjacentIndices(startBlank)) {
    work[startBlank] = work[nb];
    work[nb] = 0;
    const score = linearConflictHeuristic(work) + (nb === lastBlank ? 3 : 0);
    work[nb] = work[startBlank];
    work[startBlank] = 0;
    if (score < bestScore) {
      bestScore = score;
      bestIdx = nb;
    }
  }
  return bestIdx;
}

export function applyHint(state) {
  if (!state || state.status !== 'playing') return { ok: false, state, reason: 'game_over' };
  const idx = getHintTile(state);
  if (idx === -1) return { ok: false, state, reason: 'no_hint' };
  const res = slideTile(state, idx);
  if (!res.ok) return res;
  return { ...res, tileIndex: idx, state: { ...res.state, hintsUsed: state.hintsUsed + 1 } };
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
      tiles: prev.tiles.slice(),
      moves: prev.moves,
      history: state.history.slice(0, -1),
    },
  };
}

export function restartCurrentPuzzle(state) {
  return {
    ...state,
    tiles: state.initialTiles.slice(),
    history: [],
    status: isSolved(state.initialTiles) ? 'won' : 'playing',
    moves: 0,
    hintsUsed: 0,
  };
}
