import { createRng } from '../../shared/js/rng.js';

export const BOARD_SIZE = 8;
export const VALID_MODES = Object.freeze(['computer', 'local-two-player']);
export const VALID_DIFFICULTIES = Object.freeze(['easy', 'medium', 'hard']);

const DIRS = Object.freeze([
  [-1, -1], [-1, 0], [-1, 1],
  [0, -1],           [0, 1],
  [1, -1],  [1, 0],  [1, 1],
]);

// Classic Reversi positional weight table (corners high, X-squares negative)
const WEIGHTS = [
  [120, -25,  20,   5,   5,  20, -25, 120],
  [-25, -45,  -5,  -5,  -5,  -5, -45, -25],
  [ 20,  -5,  15,   3,   3,  15,  -5,  20],
  [  5,  -5,   3,   3,   3,   3,  -5,   5],
  [  5,  -5,   3,   3,   3,   3,  -5,   5],
  [ 20,  -5,  15,   3,   3,  15,  -5,  20],
  [-25, -45,  -5,  -5,  -5,  -5, -45, -25],
  [120, -25,  20,   5,   5,  20, -25, 120],
];

export function otherPlayer(player) {
  return player === 'B' ? 'W' : 'B';
}

function inBounds(r, c) {
  return Number.isInteger(r) && Number.isInteger(c) && r >= 0 && r < BOARD_SIZE && c >= 0 && c < BOARD_SIZE;
}

function cloneBoard(board) {
  return board.map((row) => row.slice());
}

export function getDiscCounts(board) {
  let B = 0;
  let W = 0;
  let empty = 0;
  for (let r = 0; r < BOARD_SIZE; r += 1) {
    for (let c = 0; c < BOARD_SIZE; c += 1) {
      if (board[r][c] === 'B') B += 1;
      else if (board[r][c] === 'W') W += 1;
      else empty += 1;
    }
  }
  return { B, W, empty };
}

export function getFlipsForMove(board, row, col, player) {
  if (!inBounds(row, col) || board[row][col] !== null) return [];
  const opp = otherPlayer(player);
  const flips = [];

  for (const [dr, dc] of DIRS) {
    const line = [];
    let r = row + dr;
    let c = col + dc;
    while (inBounds(r, c) && board[r][c] === opp) {
      line.push([r, c]);
      r += dr;
      c += dc;
    }
    if (line.length > 0 && inBounds(r, c) && board[r][c] === player) {
      flips.push(...line);
    }
  }
  return flips;
}

function getMovesForPlayer(board, player) {
  const moves = [];
  for (let r = 0; r < BOARD_SIZE; r += 1) {
    for (let c = 0; c < BOARD_SIZE; c += 1) {
      if (board[r][c] !== null) continue;
      const flips = getFlipsForMove(board, r, c, player);
      if (flips.length > 0) {
        moves.push({ row: r, col: c, flips });
      }
    }
  }
  return moves;
}

export function getLegalMoves(state) {
  if (!state || state.status !== 'playing') return [];
  return getMovesForPlayer(state.board, state.currentPlayer);
}

function resolveTerminalOutcome(board) {
  const { B, W } = getDiscCounts(board);
  if (B > W) return { status: 'won', winner: 'B' };
  if (W > B) return { status: 'won', winner: 'W' };
  return { status: 'draw', winner: null };
}

export function createCustomState(board, options = {}) {
  const mode = VALID_MODES.includes(options.mode) ? options.mode : 'computer';
  const difficulty = VALID_DIFFICULTIES.includes(options.difficulty) ? options.difficulty : 'medium';
  let currentPlayer = options.currentPlayer === 'W' ? 'W' : 'B';
  const humanSymbol = options.humanSymbol === 'W' ? 'W' : 'B';
  const cloned = cloneBoard(board);

  let status = 'playing';
  let winner = null;
  let passedPlayer = null;

  const curMoves = getMovesForPlayer(cloned, currentPlayer);
  if (curMoves.length === 0) {
    const opp = otherPlayer(currentPlayer);
    const oppMoves = getMovesForPlayer(cloned, opp);
    if (oppMoves.length === 0) {
      const term = resolveTerminalOutcome(cloned);
      status = term.status;
      winner = term.winner;
    } else {
      passedPlayer = currentPlayer;
      currentPlayer = opp;
    }
  }

  return {
    board: cloned,
    currentPlayer,
    status,
    winner,
    passedPlayer,
    lastMove: null,
    moveCount: options.moveCount ?? 0,
    mode,
    difficulty,
    humanSymbol,
  };
}

export function createInitialState(options = {}) {
  const board = Array.from({ length: BOARD_SIZE }, () => Array(BOARD_SIZE).fill(null));
  board[3][3] = 'W';
  board[3][4] = 'B';
  board[4][3] = 'B';
  board[4][4] = 'W';
  return createCustomState(board, {
    ...options,
    currentPlayer: options.startingPlayer === 'W' ? 'W' : 'B',
  });
}

export function applyMove(state, row, col) {
  if (!state || state.status !== 'playing') {
    return { ok: false, state, reason: 'game_over' };
  }
  if (!inBounds(row, col)) {
    return { ok: false, state, reason: 'out_of_bounds' };
  }
  if (state.board[row][col] !== null) {
    return { ok: false, state, reason: 'cell_occupied' };
  }

  const player = state.currentPlayer;
  const flips = getFlipsForMove(state.board, row, col, player);
  if (flips.length === 0) {
    return { ok: false, state, reason: 'no_flanks' };
  }

  const nextBoard = cloneBoard(state.board);
  nextBoard[row][col] = player;
  for (const [fr, fc] of flips) {
    nextBoard[fr][fc] = player;
  }

  const opponent = otherPlayer(player);
  const oppMoves = getMovesForPlayer(nextBoard, opponent);
  let nextPlayer = opponent;
  let passedPlayer = null;
  let status = 'playing';
  let winner = null;

  if (oppMoves.length === 0) {
    const ownMoves = getMovesForPlayer(nextBoard, player);
    if (ownMoves.length > 0) {
      nextPlayer = player;
      passedPlayer = opponent;
    } else {
      const term = resolveTerminalOutcome(nextBoard);
      status = term.status;
      winner = term.winner;
    }
  }

  const lastMove = { row, col, player, flipped: flips };
  return {
    ok: true,
    move: lastMove,
    state: {
      ...state,
      board: nextBoard,
      currentPlayer: nextPlayer,
      status,
      winner,
      passedPlayer,
      lastMove,
      moveCount: state.moveCount + 1,
    },
  };
}

function evaluateBoard(board, perspective) {
  const opp = otherPlayer(perspective);
  const counts = getDiscCounts(board);
  const ownMoves = getMovesForPlayer(board, perspective).length;
  const oppMoves = getMovesForPlayer(board, opp).length;

  if (ownMoves === 0 && oppMoves === 0) {
    const diff = counts[perspective] - counts[opp];
    if (diff > 0) return 100_000 + diff;
    if (diff < 0) return -100_000 + diff;
    return 0;
  }

  let posScore = 0;
  for (let r = 0; r < BOARD_SIZE; r += 1) {
    for (let c = 0; c < BOARD_SIZE; c += 1) {
      if (board[r][c] === perspective) posScore += WEIGHTS[r][c];
      else if (board[r][c] === opp) posScore -= WEIGHTS[r][c];
    }
  }

  const mobility = (ownMoves - oppMoves) * 14;
  const discDiff = counts[perspective] - counts[opp];
  // Weight disc count much higher in late endgame
  const discWeight = counts.empty <= 12 ? 12 : 1;

  return posScore + mobility + discDiff * discWeight;
}

function negamax(state, depth, alpha, beta) {
  if (state.status !== 'playing') {
    if (state.status === 'draw') return 0;
    return state.winner === state.currentPlayer ? 100_000 + depth : -100_000 - depth;
  }
  if (depth === 0) {
    return evaluateBoard(state.board, state.currentPlayer);
  }

  const moves = getLegalMoves(state);
  if (moves.length === 0) return 0;

  moves.sort((a, b) => WEIGHTS[b.row][b.col] - WEIGHTS[a.row][a.col]);

  let best = -Infinity;
  for (const mv of moves) {
    const res = applyMove(state, mv.row, mv.col);
    if (!res.ok) continue;
    const sameSide = res.state.currentPlayer === state.currentPlayer;
    const score = sameSide
      ? negamax(res.state, depth - 1, alpha, beta)
      : -negamax(res.state, depth - 1, -beta, -alpha);
    if (score > best) best = score;
    if (best > alpha) alpha = best;
    if (alpha >= beta) break;
  }
  return best;
}

export function chooseAiMove(state, rng = createRng(1)) {
  const moves = getLegalMoves(state);
  if (moves.length === 0) return null;

  if (state.difficulty === 'easy') {
    return rng.pick(moves);
  }

  const depth = state.difficulty === 'hard' ? 4 : 1;
  moves.sort((a, b) => WEIGHTS[b.row][b.col] - WEIGHTS[a.row][a.col]);

  let bestScore = -Infinity;
  let bestMoves = [];
  for (const mv of moves) {
    const res = applyMove(state, mv.row, mv.col);
    if (!res.ok) continue;
    let score;
    if (depth === 1) {
      score = evaluateBoard(res.state.board, state.currentPlayer);
    } else {
      const sameSide = res.state.currentPlayer === state.currentPlayer;
      score = sameSide
        ? negamax(res.state, depth - 1, -Infinity, Infinity)
        : -negamax(res.state, depth - 1, -Infinity, Infinity);
    }
    if (score > bestScore) {
      bestScore = score;
      bestMoves = [mv];
    } else if (score === bestScore) {
      bestMoves.push(mv);
    }
  }
  return rng.pick(bestMoves);
}
