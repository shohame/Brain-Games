import { createRng } from '../../shared/js/rng.js';

export const NODE_COUNT = 11;
export const MAX_STALL_MOVES = 10;
export const VALID_SIDES = Object.freeze(['D', 'H']);
export const VALID_MODES = Object.freeze(['computer', 'local-two-player']);
export const VALID_DIFFICULTIES = Object.freeze(['easy', 'medium', 'hard']);

export const NODES = Object.freeze([
  { id: 0, row: 1, col: 0 },
  { id: 1, row: 0, col: 1 },
  { id: 2, row: 1, col: 1 },
  { id: 3, row: 2, col: 1 },
  { id: 4, row: 0, col: 2 },
  { id: 5, row: 1, col: 2 },
  { id: 6, row: 2, col: 2 },
  { id: 7, row: 0, col: 3 },
  { id: 8, row: 1, col: 3 },
  { id: 9, row: 2, col: 3 },
  { id: 10, row: 1, col: 4 },
]);

export const ADJACENCY = Object.freeze([
  [1, 2, 3],                // 0 (1,0)
  [0, 2, 4, 5],             // 1 (0,1)
  [0, 1, 3, 5],             // 2 (1,1)
  [0, 2, 5, 6],             // 3 (2,1)
  [1, 5, 7],                // 4 (0,2)
  [1, 2, 3, 4, 6, 7, 8, 9], // 5 (1,2)
  [3, 5, 9],                // 6 (2,2)
  [4, 5, 8, 10],            // 7 (0,3)
  [5, 7, 9, 10],            // 8 (1,3)
  [5, 6, 8, 10],            // 9 (2,3)
  [7, 8, 9],                // 10 (1,4)
]);

export function otherPlayer(player) {
  return player === 'D' ? 'H' : 'D';
}

function isOccupied(state, node) {
  return state.hare === node || state.hounds.includes(node);
}

export function getLegalMoves(state) {
  if (!state || state.status !== 'playing') return [];
  const moves = [];

  if (state.currentPlayer === 'H') {
    const from = state.hare;
    for (const to of ADJACENCY[from]) {
      if (!isOccupied(state, to)) {
        moves.push({ from, to });
      }
    }
    return moves;
  }

  // Hounds move forward (col increases) or vertically (col stays equal) — never leftward
  for (const from of state.hounds) {
    const fromCol = NODES[from].col;
    for (const to of ADJACENCY[from]) {
      if (NODES[to].col < fromCol) continue;
      if (!isOccupied(state, to)) {
        moves.push({ from, to });
      }
    }
  }
  return moves;
}

function finalizeState(state) {
  // 1. Check Hare breakthrough/escape: Hare column <= leftmost Hound column
  const minHoundCol = Math.min(...state.hounds.map((id) => NODES[id].col));
  if (NODES[state.hare].col <= minHoundCol) {
    return { ...state, status: 'won', winner: 'H', endReason: 'hare_escaped' };
  }

  // 2. Check Hound vertical stall limit (10 consecutive non-advancing Hound moves)
  if (state.stallCount >= MAX_STALL_MOVES) {
    return { ...state, status: 'won', winner: 'H', endReason: 'hound_stall' };
  }

  // 3. Check if side to move is immobilized
  const legal = getLegalMoves({ ...state, status: 'playing' });
  if (legal.length === 0) {
    return {
      ...state,
      status: 'won',
      winner: otherPlayer(state.currentPlayer),
      endReason: state.currentPlayer === 'H' ? 'hare_trapped' : 'hounds_blocked',
    };
  }

  return state;
}

export function createCustomState(hounds, hare, options = {}) {
  const mode = VALID_MODES.includes(options.mode) ? options.mode : 'computer';
  const difficulty = VALID_DIFFICULTIES.includes(options.difficulty) ? options.difficulty : 'medium';
  const currentPlayer = options.currentPlayer === 'H' ? 'H' : 'D';
  const humanSymbol = VALID_SIDES.includes(options.humanSymbol) ? options.humanSymbol : 'D';

  const base = {
    hounds: hounds.slice().sort((a, b) => a - b),
    hare,
    currentPlayer,
    stallCount: options.stallCount ?? 0,
    status: 'playing',
    winner: null,
    endReason: null,
    lastMove: null,
    moveCount: options.moveCount ?? 0,
    mode,
    difficulty,
    humanSymbol,
  };
  return finalizeState(base);
}

export function createInitialState(options = {}) {
  return createCustomState([0, 1, 3], 10, {
    ...options,
    currentPlayer: options.startingPlayer === 'H' ? 'H' : 'D',
  });
}

export function applyMove(state, move) {
  if (!state || state.status !== 'playing') {
    return { ok: false, state, reason: 'game_over' };
  }
  const legal = getLegalMoves(state);
  const matched = legal.find((m) => move && m.from === move.from && m.to === move.to);
  if (!matched) {
    return { ok: false, state, reason: 'illegal_move' };
  }

  const player = state.currentPlayer;
  let nextHounds = state.hounds.slice();
  let nextHare = state.hare;
  let nextStall = state.stallCount;

  if (player === 'H') {
    nextHare = matched.to;
  } else {
    const idx = nextHounds.indexOf(matched.from);
    nextHounds[idx] = matched.to;
    nextHounds.sort((a, b) => a - b);
    const advanced = NODES[matched.to].col > NODES[matched.from].col;
    nextStall = advanced ? 0 : state.stallCount + 1;
  }

  const candidate = {
    ...state,
    hounds: nextHounds,
    hare: nextHare,
    currentPlayer: otherPlayer(player),
    stallCount: nextStall,
    lastMove: { player, from: matched.from, to: matched.to },
    moveCount: state.moveCount + 1,
  };

  return {
    ok: true,
    move: matched,
    state: finalizeState(candidate),
  };
}

function evaluateFromHoundsPerspective(state) {
  if (state.status === 'won') {
    return state.winner === 'D' ? 10_000 : -10_000;
  }

  const hareCol = NODES[state.hare].col;
  const houndCols = state.hounds.map((id) => NODES[id].col);
  const minHoundCol = Math.min(...houndCols);
  const avgHoundCol = (houndCols[0] + houndCols[1] + houndCols[2]) / 3;
  const spread = Math.max(...houndCols) - minHoundCol;

  // Count Hare's current mobility
  let hareMobility = 0;
  for (const nb of ADJACENCY[state.hare]) {
    if (!state.hounds.includes(nb)) hareMobility += 1;
  }

  // Hounds want: Hare pushed right (high hareCol), compact wall (low spread), high avgHoundCol, low hareMobility, low stallCount
  return (
    (hareCol - minHoundCol) * 60 +
    avgHoundCol * 35 -
    spread * 25 -
    hareMobility * 45 -
    state.stallCount * 12
  );
}

function evaluateHeuristic(state, perspective) {
  const houndScore = evaluateFromHoundsPerspective(state);
  return perspective === 'D' ? houndScore : -houndScore;
}

function negamax(state, depth, alpha, beta, perspective) {
  if (state.status !== 'playing') {
    return state.winner === perspective ? 10_000 + depth * 20 : -10_000 - depth * 20;
  }
  if (depth === 0) return evaluateHeuristic(state, perspective);

  const moves = getLegalMoves(state);
  if (moves.length === 0) return evaluateHeuristic(state, perspective);

  const opp = otherPlayer(perspective);
  let best = -Infinity;

  for (const move of moves) {
    const res = applyMove(state, move);
    if (!res.ok) continue;
    const score = -negamax(res.state, depth - 1, -beta, -alpha, opp);
    if (score > best) best = score;
    if (best > alpha) alpha = best;
    if (alpha >= beta) break;
  }
  return best;
}

export function chooseAiMove(state, rng = createRng(1)) {
  const legal = getLegalMoves(state);
  if (legal.length === 0) return null;
  if (legal.length === 1) return legal[0];

  if (state.difficulty === 'easy') {
    return rng.pick(legal);
  }

  const depth = state.difficulty === 'hard' ? 10 : 4;
  const opp = otherPlayer(state.currentPlayer);
  let bestScore = -Infinity;
  let bestMoves = [];

  for (const move of legal) {
    const res = applyMove(state, move);
    if (!res.ok) continue;
    const score = -negamax(res.state, depth - 1, -Infinity, Infinity, opp);
    if (score > bestScore) {
      bestScore = score;
      bestMoves = [move];
    } else if (score === bestScore) {
      bestMoves.push(move);
    }
  }
  return rng.pick(bestMoves);
}
