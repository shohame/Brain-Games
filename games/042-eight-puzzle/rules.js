import { createRng } from '../../shared/js/rng.js';

export const SIZE = 3;
export const GOAL = Object.freeze([1, 2, 3, 4, 5, 6, 7, 8, 0]);
export const VALID_DIFFICULTIES = Object.freeze(['easy', 'medium', 'hard']);
export const DIFFICULTY_BANDS = Object.freeze({
  easy: [6, 10],
  medium: [12, 17],
  hard: [20, 26],
});

const ADJ = Object.freeze([
  [1, 3],
  [0, 2, 4],
  [1, 5],
  [0, 4, 6],
  [1, 3, 5, 7],
  [2, 4, 8],
  [3, 7],
  [4, 6, 8],
  [5, 7],
]);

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

// Exact 3x3 Eight Puzzle reachability: inversion count must be EVEN.
export function isSolvable(tiles) {
  if (!Array.isArray(tiles) || tiles.length !== 9) return false;
  if (tiles.indexOf(0) === -1) return false;
  return countInversions(tiles) % 2 === 0;
}

export function isSolved(tiles) {
  for (let i = 0; i < 9; i += 1) {
    if (tiles[i] !== GOAL[i]) return false;
  }
  return true;
}

export function manhattanDistance(tiles) {
  let dist = 0;
  for (let i = 0; i < 9; i += 1) {
    const v = tiles[i];
    if (v === 0) continue;
    const goalIdx = v - 1;
    dist +=
      Math.abs(Math.floor(i / 3) - Math.floor(goalIdx / 3)) +
      Math.abs((i % 3) - (goalIdx % 3));
  }
  return dist;
}

export function linearConflictHeuristic(tiles) {
  let h = manhattanDistance(tiles);
  for (let r = 0; r < 3; r += 1) {
    for (let c1 = 0; c1 < 3; c1 += 1) {
      const v1 = tiles[r * 3 + c1];
      if (v1 === 0 || Math.floor((v1 - 1) / 3) !== r) continue;
      for (let c2 = c1 + 1; c2 < 3; c2 += 1) {
        const v2 = tiles[r * 3 + c2];
        if (v2 === 0 || Math.floor((v2 - 1) / 3) !== r) continue;
        if (v1 > v2) h += 2;
      }
    }
  }
  for (let c = 0; c < 3; c += 1) {
    for (let r1 = 0; r1 < 3; r1 += 1) {
      const v1 = tiles[r1 * 3 + c];
      if (v1 === 0 || (v1 - 1) % 3 !== c) continue;
      for (let r2 = r1 + 1; r2 < 3; r2 += 1) {
        const v2 = tiles[r2 * 3 + c];
        if (v2 === 0 || (v2 - 1) % 3 !== c) continue;
        if (v1 > v2) h += 2;
      }
    }
  }
  return h;
}

// Exact A* shortest-path solver for 3x3 Eight Puzzle using binary min-heap.
// Returns array of tile indices to slide (length === exact optimal moves), or null if unsolvable.
export function solveOptimal(startTiles) {
  if (!isSolvable(startTiles)) return null;
  if (isSolved(startTiles)) return [];

  const goalKey = GOAL.join('');
  const startKey = startTiles.join('');

  // Min-heap of { f, g, key, blank, tiles }
  const heap = [];
  const push = (node) => {
    heap.push(node);
    let i = heap.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (heap[p].f <= heap[i].f) break;
      [heap[p], heap[i]] = [heap[i], heap[p]];
      i = p;
    }
  };
  const pop = () => {
    const top = heap[0];
    const last = heap.pop();
    if (heap.length > 0) {
      heap[0] = last;
      let i = 0;
      while (true) {
        const l = i * 2 + 1;
        const r = l + 1;
        let sm = i;
        if (l < heap.length && heap[l].f < heap[sm].f) sm = l;
        if (r < heap.length && heap[r].f < heap[sm].f) sm = r;
        if (sm === i) break;
        [heap[i], heap[sm]] = [heap[sm], heap[i]];
        i = sm;
      }
    }
    return top;
  };

  const gScore = new Map([[startKey, 0]]);
  const parent = new Map(); // key -> { prevKey, movedIdx }
  push({
    f: linearConflictHeuristic(startTiles),
    g: 0,
    key: startKey,
    blank: startTiles.indexOf(0),
    tiles: startTiles.slice(),
  });

  while (heap.length > 0) {
    const cur = pop();
    if (cur.key === goalKey) {
      const path = [];
      let k = goalKey;
      while (k !== startKey) {
        const info = parent.get(k);
        path.push(info.movedIdx);
        k = info.prevKey;
      }
      path.reverse();
      return path;
    }
    if (cur.g > gScore.get(cur.key)) continue;

    for (const nb of ADJ[cur.blank]) {
      const next = cur.tiles.slice();
      next[cur.blank] = next[nb];
      next[nb] = 0;
      const nKey = next.join('');
      const ng = cur.g + 1;
      const prevG = gScore.get(nKey);
      if (prevG === undefined || ng < prevG) {
        gScore.set(nKey, ng);
        parent.set(nKey, { prevKey: cur.key, movedIdx: nb });
        push({
          f: ng + linearConflictHeuristic(next),
          g: ng,
          key: nKey,
          blank: nb,
          tiles: next,
        });
      }
    }
  }
  return null;
}

export function getMovableIndices(tiles) {
  const blankIdx = tiles.indexOf(0);
  const br = Math.floor(blankIdx / 3);
  const bc = blankIdx % 3;
  const res = [];
  for (let i = 0; i < 9; i += 1) {
    if (i === blankIdx) continue;
    if (Math.floor(i / 3) === br || i % 3 === bc) res.push(i);
  }
  return res;
}

export function generateChallenge(difficulty = 'easy', rng = createRng(1)) {
  const diff = VALID_DIFFICULTIES.includes(difficulty) ? difficulty : 'easy';
  const [minOpt, maxOpt] = DIFFICULTY_BANDS[diff];

  for (let attempt = 0; attempt < 250; attempt += 1) {
    let tiles;
    if (diff === 'hard') {
      tiles = rng.shuffle(GOAL.slice());
      if (!isSolvable(tiles)) {
        const i = tiles[0] !== 0 ? 0 : 2;
        const j = tiles[1] !== 0 ? 1 : 3;
        [tiles[i], tiles[j]] = [tiles[j], tiles[i]];
      }
    } else {
      const walkSteps = diff === 'easy' ? rng.int(10, 18) : rng.int(22, 38);
      tiles = GOAL.slice();
      let blank = 8;
      let prev = -1;
      for (let s = 0; s < walkSteps; s += 1) {
        const nbs = ADJ[blank].filter((idx) => idx !== prev);
        const pick = rng.pick(nbs);
        tiles[blank] = tiles[pick];
        tiles[pick] = 0;
        prev = blank;
        blank = pick;
      }
    }

    const opt = solveOptimal(tiles);
    if (opt && opt.length >= minOpt && opt.length <= maxOpt) {
      return { difficulty: diff, tiles, optimalMoves: opt.length };
    }
  }

  throw new Error(`Failed to generate Eight Puzzle challenge for difficulty: ${diff}`);
}

export function createStateFromTiles(tiles, options = {}) {
  const difficulty = VALID_DIFFICULTIES.includes(options.difficulty) ? options.difficulty : 'easy';
  const copy = tiles.slice();
  const optimalMoves = options.optimalMoves ?? (solveOptimal(copy)?.length ?? 0);
  return {
    difficulty,
    seed: options.seed ?? 'custom',
    initialTiles: copy.slice(),
    tiles: copy,
    optimalMoves,
    history: [],
    status: isSolved(copy) ? 'won' : 'playing',
    moves: 0,
    hintsUsed: 0,
  };
}

export function createInitialState(options = {}) {
  const difficulty = VALID_DIFFICULTIES.includes(options.difficulty) ? options.difficulty : 'easy';
  const seed = options.seed ?? `eight-${difficulty}-1`;
  const ch = generateChallenge(difficulty, createRng(seed));
  return createStateFromTiles(ch.tiles, { difficulty, seed, optimalMoves: ch.optimalMoves });
}

export function slideTile(state, index) {
  if (!state || state.status !== 'playing') return { ok: false, state, reason: 'game_over' };
  if (!Number.isInteger(index) || index < 0 || index >= 9) {
    return { ok: false, state, reason: 'out_of_bounds' };
  }
  const blankIdx = state.tiles.indexOf(0);
  if (index === blankIdx) return { ok: false, state, reason: 'blank_tile' };

  const br = Math.floor(blankIdx / 3);
  const bc = blankIdx % 3;
  const tr = Math.floor(index / 3);
  const tc = index % 3;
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
    next[curR * 3 + curC] = next[nr * 3 + nc];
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

export function slideDirection(state, dir) {
  if (!state || state.status !== 'playing') return { ok: false, state, reason: 'game_over' };
  const blankIdx = state.tiles.indexOf(0);
  const br = Math.floor(blankIdx / 3);
  const bc = blankIdx % 3;
  let tr = br;
  let tc = bc;
  if (dir === 'up') tr = br + 1;
  else if (dir === 'down') tr = br - 1;
  else if (dir === 'left') tc = bc + 1;
  else if (dir === 'right') tc = bc - 1;
  else return { ok: false, state, reason: 'invalid_dir' };

  if (tr < 0 || tr >= 3 || tc < 0 || tc >= 3) {
    return { ok: false, state, reason: 'out_of_bounds' };
  }
  return slideTile(state, tr * 3 + tc);
}

export function applyHint(state) {
  if (!state || state.status !== 'playing') return { ok: false, state, reason: 'game_over' };
  const path = solveOptimal(state.tiles);
  if (!path || path.length === 0) return { ok: false, state, reason: 'no_hint' };
  const res = slideTile(state, path[0]);
  if (!res.ok) return res;
  return { ...res, tileIndex: path[0], state: { ...res.state, hintsUsed: state.hintsUsed + 1 } };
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
