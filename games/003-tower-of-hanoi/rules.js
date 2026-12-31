export const MIN_DISKS = 3;
export const MAX_DISKS = 8;
export const PEG_COUNT = 3;
export const TARGET_PEG = 2;

export function getMinMoves(diskCount) {
  return (1 << diskCount) - 1;
}

function clampDiskCount(n) {
  const num = Number(n);
  if (!Number.isInteger(num)) return 4;
  return Math.max(MIN_DISKS, Math.min(MAX_DISKS, num));
}

function clonePegs(pegs) {
  return pegs.map((peg) => peg.slice());
}

export function createInitialState(options = {}) {
  const diskCount = clampDiskCount(options.diskCount ?? 4);
  const startPeg = [];
  for (let size = diskCount; size >= 1; size -= 1) {
    startPeg.push(size);
  }
  return {
    diskCount,
    pegs: [startPeg, [], []],
    targetPeg: TARGET_PEG,
    moveCount: 0,
    minMoves: getMinMoves(diskCount),
    status: 'playing',
    history: [],
  };
}

export function isSolved(state) {
  if (!state) return false;
  const target = state.pegs[state.targetPeg];
  if (!target || target.length !== state.diskCount) return false;
  for (let i = 0; i < state.diskCount; i += 1) {
    if (target[i] !== state.diskCount - i) return false;
  }
  return true;
}

export function isValidMove(state, from, to) {
  if (!state || state.status !== 'playing') return false;
  if (!Number.isInteger(from) || !Number.isInteger(to)) return false;
  if (from < 0 || from >= PEG_COUNT || to < 0 || to >= PEG_COUNT) return false;
  if (from === to) return false;
  const source = state.pegs[from];
  const dest = state.pegs[to];
  if (source.length === 0) return false;
  const movingDisk = source[source.length - 1];
  if (dest.length > 0 && dest[dest.length - 1] < movingDisk) return false;
  return true;
}

export function getLegalMoves(state) {
  if (!state || state.status !== 'playing') return [];
  const moves = [];
  for (let from = 0; from < PEG_COUNT; from += 1) {
    const source = state.pegs[from];
    if (source.length === 0) continue;
    const disk = source[source.length - 1];
    for (let to = 0; to < PEG_COUNT; to += 1) {
      if (isValidMove(state, from, to)) {
        moves.push({ from, to, disk });
      }
    }
  }
  return moves;
}

export function applyMove(state, from, to) {
  if (!state || state.status !== 'playing') {
    return { ok: false, state, reason: 'game_over' };
  }
  if (
    !Number.isInteger(from) ||
    !Number.isInteger(to) ||
    from < 0 ||
    from >= PEG_COUNT ||
    to < 0 ||
    to >= PEG_COUNT
  ) {
    return { ok: false, state, reason: 'out_of_bounds' };
  }
  if (from === to) {
    return { ok: false, state, reason: 'same_peg' };
  }
  const source = state.pegs[from];
  const dest = state.pegs[to];
  if (source.length === 0) {
    return { ok: false, state, reason: 'empty_source' };
  }
  const movingDisk = source[source.length - 1];
  if (dest.length > 0 && dest[dest.length - 1] < movingDisk) {
    return { ok: false, state, reason: 'larger_on_smaller' };
  }

  const nextPegs = clonePegs(state.pegs);
  nextPegs[from].pop();
  nextPegs[to].push(movingDisk);

  const move = { from, to, disk: movingDisk };
  const candidate = {
    ...state,
    pegs: nextPegs,
    moveCount: state.moveCount + 1,
    history: [...state.history, move],
  };
  const solved = isSolved(candidate);
  const nextState = {
    ...candidate,
    status: solved ? 'won' : 'playing',
  };

  return { ok: true, state: nextState, move };
}

export function undoMove(state) {
  if (!state || state.history.length === 0) {
    return { ok: false, state, reason: 'no_history' };
  }
  const last = state.history[state.history.length - 1];
  const nextPegs = clonePegs(state.pegs);
  const popped = nextPegs[last.to].pop();
  if (popped !== last.disk) {
    return { ok: false, state, reason: 'corrupt_history' };
  }
  nextPegs[last.from].push(popped);

  const nextState = {
    ...state,
    pegs: nextPegs,
    moveCount: Math.max(0, state.moveCount - 1),
    status: 'playing',
    history: state.history.slice(0, -1),
  };
  return { ok: true, state: nextState };
}

/**
 * Computes the exact optimal next move from any legal Tower of Hanoi state in O(n) time.
 */
export function getOptimalNextMove(state) {
  if (!state || state.status !== 'playing' || isSolved(state)) return null;

  const diskLocation = new Map();
  for (let p = 0; p < PEG_COUNT; p += 1) {
    for (const d of state.pegs[p]) {
      diskLocation.set(d, p);
    }
  }

  let desiredPeg = state.targetPeg;
  let nextMove = null;

  for (let disk = state.diskCount; disk >= 1; disk -= 1) {
    const curPeg = diskLocation.get(disk);
    if (curPeg === undefined) return null;
    if (curPeg !== desiredPeg) {
      nextMove = { from: curPeg, to: desiredPeg, disk };
      desiredPeg = 3 - curPeg - desiredPeg;
    }
  }

  return nextMove;
}

export function solveOptimal(diskCount, from = 0, to = TARGET_PEG, aux = 1) {
  const n = clampDiskCount(diskCount);
  const moves = [];
  function recurse(k, src, dst, spare) {
    if (k === 0) return;
    recurse(k - 1, src, spare, dst);
    moves.push({ from: src, to: dst, disk: k });
    recurse(k - 1, spare, dst, src);
  }
  recurse(n, from, to, aux);
  return moves;
}
