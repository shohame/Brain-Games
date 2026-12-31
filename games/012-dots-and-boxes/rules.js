import { createRng } from '../../shared/js/rng.js';

export const VALID_SIZES = Object.freeze([3, 4, 5]);
export const VALID_MODES = Object.freeze(['computer', 'local-two-player']);
export const VALID_DIFFICULTIES = Object.freeze(['easy', 'medium', 'hard']);

export function otherPlayer(player) {
  return player === 'A' ? 'B' : 'A';
}

function clone2D(grid) {
  return grid.map((row) => row.slice());
}

export function createInitialState(options = {}) {
  const size = VALID_SIZES.includes(Number(options.size)) ? Number(options.size) : 4;
  const mode = VALID_MODES.includes(options.mode) ? options.mode : 'computer';
  const difficulty = VALID_DIFFICULTIES.includes(options.difficulty) ? options.difficulty : 'medium';
  const startingPlayer = options.startingPlayer === 'B' ? 'B' : 'A';
  const humanSymbol = options.humanSymbol === 'B' ? 'B' : 'A';

  return {
    size,
    hEdges: Array.from({ length: size + 1 }, () => Array(size).fill(null)),
    vEdges: Array.from({ length: size }, () => Array(size + 1).fill(null)),
    boxes: Array.from({ length: size }, () => Array(size).fill(null)),
    boxScores: { A: 0, B: 0 },
    currentPlayer: startingPlayer,
    status: 'playing',
    winner: null,
    lastMove: null,
    moveCount: 0,
    mode,
    difficulty,
    humanSymbol,
  };
}

export function countBoxSides(state, r, c) {
  let count = 0;
  if (state.hEdges[r][c] !== null) count += 1;
  if (state.hEdges[r + 1][c] !== null) count += 1;
  if (state.vEdges[r][c] !== null) count += 1;
  if (state.vEdges[r][c + 1] !== null) count += 1;
  return count;
}

export function getLegalMoves(state) {
  if (!state || state.status !== 'playing') return [];
  const moves = [];
  const { size, hEdges, vEdges } = state;
  for (let r = 0; r <= size; r += 1) {
    for (let c = 0; c < size; c += 1) {
      if (hEdges[r][c] === null) moves.push({ orientation: 'h', row: r, col: c });
    }
  }
  for (let r = 0; r < size; r += 1) {
    for (let c = 0; c <= size; c += 1) {
      if (vEdges[r][c] === null) moves.push({ orientation: 'v', row: r, col: c });
    }
  }
  return moves;
}

function getAdjacentBoxes(size, orientation, row, col) {
  const boxes = [];
  if (orientation === 'h') {
    if (row > 0) boxes.push([row - 1, col]);
    if (row < size) boxes.push([row, col]);
  } else {
    if (col > 0) boxes.push([row, col - 1]);
    if (col < size) boxes.push([row, col]);
  }
  return boxes;
}

export function applyMove(state, orientation, row, col) {
  if (!state || state.status !== 'playing') {
    return { ok: false, state, reason: 'game_over' };
  }
  if (orientation !== 'h' && orientation !== 'v') {
    return { ok: false, state, reason: 'invalid_orientation' };
  }
  if (!Number.isInteger(row) || !Number.isInteger(col)) {
    return { ok: false, state, reason: 'out_of_bounds' };
  }

  const { size } = state;
  if (orientation === 'h') {
    if (row < 0 || row > size || col < 0 || col >= size) {
      return { ok: false, state, reason: 'out_of_bounds' };
    }
    if (state.hEdges[row][col] !== null) {
      return { ok: false, state, reason: 'edge_claimed' };
    }
  } else {
    if (row < 0 || row >= size || col < 0 || col > size) {
      return { ok: false, state, reason: 'out_of_bounds' };
    }
    if (state.vEdges[row][col] !== null) {
      return { ok: false, state, reason: 'edge_claimed' };
    }
  }

  const player = state.currentPlayer;
  const nextH = clone2D(state.hEdges);
  const nextV = clone2D(state.vEdges);
  const nextBoxes = clone2D(state.boxes);

  if (orientation === 'h') nextH[row][col] = player;
  else nextV[row][col] = player;

  const tempState = { size, hEdges: nextH, vEdges: nextV };
  const completed = [];
  for (const [br, bc] of getAdjacentBoxes(size, orientation, row, col)) {
    if (nextBoxes[br][bc] === null && countBoxSides(tempState, br, bc) === 4) {
      nextBoxes[br][bc] = player;
      completed.push([br, bc]);
    }
  }

  const nextBoxScores = {
    ...state.boxScores,
    [player]: state.boxScores[player] + completed.length,
  };

  const totalClaimed = nextBoxScores.A + nextBoxScores.B;
  const totalBoxes = size * size;
  let status = 'playing';
  let winner = null;

  if (totalClaimed >= totalBoxes) {
    if (nextBoxScores.A > nextBoxScores.B) {
      status = 'won';
      winner = 'A';
    } else if (nextBoxScores.B > nextBoxScores.A) {
      status = 'won';
      winner = 'B';
    } else {
      status = 'draw';
    }
  }

  const nextPlayer =
    status !== 'playing'
      ? player
      : completed.length > 0
        ? player
        : otherPlayer(player);

  const lastMove = { orientation, row, col, player, completed };
  return {
    ok: true,
    move: lastMove,
    state: {
      ...state,
      hEdges: nextH,
      vEdges: nextV,
      boxes: nextBoxes,
      boxScores: nextBoxScores,
      currentPlayer: nextPlayer,
      status,
      winner,
      lastMove,
      moveCount: state.moveCount + 1,
    },
  };
}

/**
 * Simulates greedy chain capture length opponent can claim immediately after `candidateState`.
 */
function simulateGreedyChainLength(startState) {
  let cur = startState;
  let claimed = 0;
  while (cur.status === 'playing') {
    const moves = getLegalMoves(cur);
    let scoringMove = null;
    for (const mv of moves) {
      const adj = getAdjacentBoxes(cur.size, mv.orientation, mv.row, mv.col);
      if (adj.some(([r, c]) => cur.boxes[r][c] === null && countBoxSides(cur, r, c) === 3)) {
        scoringMove = mv;
        break;
      }
    }
    if (!scoringMove) break;
    const res = applyMove(cur, scoringMove.orientation, scoringMove.row, scoringMove.col);
    if (!res.ok) break;
    claimed += res.move.completed.length;
    cur = res.state;
  }
  return claimed;
}

export function chooseAiMove(state, rng = createRng(1)) {
  const legal = getLegalMoves(state);
  if (legal.length === 0) return null;

  const scoringMoves = [];
  const safeMoves = [];
  const riskyMoves = [];

  for (const mv of legal) {
    const adj = getAdjacentBoxes(state.size, mv.orientation, mv.row, mv.col);
    let completesCount = 0;
    let makesThirdSide = 0;
    for (const [r, c] of adj) {
      const sides = countBoxSides(state, r, c);
      if (sides === 3) completesCount += 1;
      else if (sides === 2) makesThirdSide += 1;
    }
    if (completesCount > 0) {
      scoringMoves.push({ ...mv, completesCount });
    } else if (makesThirdSide === 0) {
      safeMoves.push(mv);
    } else {
      riskyMoves.push({ ...mv, makesThirdSide });
    }
  }

  if (state.difficulty === 'easy') {
    if (scoringMoves.length > 0 && rng.next() < 0.55) {
      const pick = rng.pick(scoringMoves);
      return { orientation: pick.orientation, row: pick.row, col: pick.col };
    }
    return rng.pick(legal);
  }

  // Medium & Hard: always claim available boxes (prefer double closures first)
  if (scoringMoves.length > 0) {
    scoringMoves.sort((a, b) => b.completesCount - a.completesCount);
    const maxComp = scoringMoves[0].completesCount;
    const top = scoringMoves.filter((m) => m.completesCount === maxComp);
    const pick = rng.pick(top);
    return { orientation: pick.orientation, row: pick.row, col: pick.col };
  }

  // Prefer safe moves that do not gift a 3-sided box
  if (safeMoves.length > 0) {
    return rng.pick(safeMoves);
  }

  // Forced sacrifice: medium minimizes immediate 3-sided boxes; hard minimizes full chain length
  if (state.difficulty === 'medium') {
    riskyMoves.sort((a, b) => a.makesThirdSide - b.makesThirdSide);
    const minRisk = riskyMoves[0].makesThirdSide;
    const pool = riskyMoves.filter((m) => m.makesThirdSide === minRisk);
    const pick = rng.pick(pool);
    return { orientation: pick.orientation, row: pick.row, col: pick.col };
  }

  let minChain = Infinity;
  let bestSacrifices = [];
  for (const mv of riskyMoves) {
    const res = applyMove(state, mv.orientation, mv.row, mv.col);
    if (!res.ok) continue;
    const chainLen = simulateGreedyChainLength(res.state);
    if (chainLen < minChain) {
      minChain = chainLen;
      bestSacrifices = [{ orientation: mv.orientation, row: mv.row, col: mv.col }];
    } else if (chainLen === minChain) {
      bestSacrifices.push({ orientation: mv.orientation, row: mv.row, col: mv.col });
    }
  }
  return rng.pick(bestSacrifices);
}
