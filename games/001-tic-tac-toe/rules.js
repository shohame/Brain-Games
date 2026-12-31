import { createRng } from '../../shared/js/rng.js';

export const WIN_LINES = Object.freeze([
  [0, 1, 2],
  [3, 4, 5],
  [6, 7, 8],
  [0, 3, 6],
  [1, 4, 7],
  [2, 5, 8],
  [0, 4, 8],
  [2, 4, 6],
]);

export const VALID_MODES = Object.freeze(['computer', 'local-two-player']);
export const VALID_DIFFICULTIES = Object.freeze(['easy', 'medium', 'hard']);

export function otherPlayer(player) {
  return player === 'X' ? 'O' : 'X';
}

export function createInitialState(options = {}) {
  const mode = VALID_MODES.includes(options.mode) ? options.mode : 'computer';
  const difficulty = VALID_DIFFICULTIES.includes(options.difficulty)
    ? options.difficulty
    : 'medium';
  const startingPlayer = options.startingPlayer === 'O' ? 'O' : 'X';
  const humanSymbol = options.humanSymbol === 'O' ? 'O' : 'X';

  return {
    board: Array(9).fill(null),
    currentPlayer: startingPlayer,
    status: 'playing',
    winner: null,
    winningLine: null,
    moveCount: 0,
    history: [],
    mode,
    difficulty,
    humanSymbol,
  };
}

export function evaluateBoard(board) {
  for (const line of WIN_LINES) {
    const [a, b, c] = line;
    const mark = board[a];
    if (mark && mark === board[b] && mark === board[c]) {
      return {
        status: 'won',
        winner: mark,
        winningLine: [...line],
      };
    }
  }
  const isFull = board.every((cell) => cell !== null);
  if (isFull) {
    return {
      status: 'draw',
      winner: null,
      winningLine: null,
    };
  }
  return {
    status: 'playing',
    winner: null,
    winningLine: null,
  };
}

export function getLegalMoves(state) {
  if (!state || state.status !== 'playing') return [];
  const moves = [];
  for (let i = 0; i < 9; i += 1) {
    if (state.board[i] === null) moves.push(i);
  }
  return moves;
}

export function isValidMove(state, index) {
  return (
    Boolean(state) &&
    state.status === 'playing' &&
    Number.isInteger(index) &&
    index >= 0 &&
    index < 9 &&
    state.board[index] === null
  );
}

export function applyMove(state, index) {
  if (!state || state.status !== 'playing') {
    return { ok: false, state, reason: 'game_over' };
  }
  if (!Number.isInteger(index) || index < 0 || index >= 9) {
    return { ok: false, state, reason: 'out_of_bounds' };
  }
  if (state.board[index] !== null) {
    return { ok: false, state, reason: 'cell_occupied' };
  }

  const nextBoard = state.board.slice();
  nextBoard[index] = state.currentPlayer;
  const evalResult = evaluateBoard(nextBoard);

  const nextState = {
    ...state,
    board: nextBoard,
    currentPlayer:
      evalResult.status === 'playing' ? otherPlayer(state.currentPlayer) : state.currentPlayer,
    status: evalResult.status,
    winner: evalResult.winner,
    winningLine: evalResult.winningLine,
    moveCount: state.moveCount + 1,
    history: [...state.history, { player: state.currentPlayer, index }],
  };

  return { ok: true, state: nextState };
}

function findImmediateWinningMove(board, player) {
  for (let i = 0; i < 9; i += 1) {
    if (board[i] !== null) continue;
    board[i] = player;
    const res = evaluateBoard(board);
    board[i] = null;
    if (res.winner === player) return i;
  }
  return null;
}

function minimax(board, current, aiPlayer, depth, alpha, beta) {
  const res = evaluateBoard(board);
  if (res.status === 'won') {
    return res.winner === aiPlayer ? 10 - depth : depth - 10;
  }
  if (res.status === 'draw') {
    return 0;
  }

  const isMaximizing = current === aiPlayer;
  if (isMaximizing) {
    let best = -Infinity;
    for (let i = 0; i < 9; i += 1) {
      if (board[i] !== null) continue;
      board[i] = current;
      const score = minimax(board, otherPlayer(current), aiPlayer, depth + 1, alpha, beta);
      board[i] = null;
      if (score > best) best = score;
      if (best > alpha) alpha = best;
      if (beta <= alpha) break;
    }
    return best;
  }

  let best = Infinity;
  for (let i = 0; i < 9; i += 1) {
    if (board[i] !== null) continue;
    board[i] = current;
    const score = minimax(board, otherPlayer(current), aiPlayer, depth + 1, alpha, beta);
    board[i] = null;
    if (score < best) best = score;
    if (best < beta) beta = best;
    if (beta <= alpha) break;
  }
  return best;
}

export function chooseAiMove(state, rng = createRng(1)) {
  const legal = getLegalMoves(state);
  if (legal.length === 0) return null;

  const aiPlayer = state.currentPlayer;
  const opponent = otherPlayer(aiPlayer);
  const boardCopy = state.board.slice();

  if (state.difficulty === 'easy') {
    const winNow = findImmediateWinningMove(boardCopy, aiPlayer);
    if (winNow !== null && rng.next() < 0.35) {
      return winNow;
    }
    return rng.pick(legal);
  }

  if (state.difficulty === 'medium') {
    const winNow = findImmediateWinningMove(boardCopy, aiPlayer);
    if (winNow !== null) return winNow;
    const blockNow = findImmediateWinningMove(boardCopy, opponent);
    if (blockNow !== null) return blockNow;
    if (boardCopy[4] === null && rng.next() < 0.65) return 4;
    return rng.pick(legal);
  }

  // Hard: optimal minimax (cannot lose)
  let bestScore = -Infinity;
  let bestMoves = [];
  for (const idx of legal) {
    boardCopy[idx] = aiPlayer;
    const score = minimax(boardCopy, opponent, aiPlayer, 0, -Infinity, Infinity);
    boardCopy[idx] = null;
    if (score > bestScore) {
      bestScore = score;
      bestMoves = [idx];
    } else if (score === bestScore) {
      bestMoves.push(idx);
    }
  }
  return rng.pick(bestMoves);
}
