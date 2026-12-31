import { createRng } from '../../shared/js/rng.js';

export const ROWS = 6;
export const COLS = 7;
export const CONNECT = 4;
export const VALID_MODES = Object.freeze(['computer', 'local-two-player']);
export const VALID_DIFFICULTIES = Object.freeze(['easy', 'medium', 'hard']);

const COLUMN_ORDER = Object.freeze([3, 2, 4, 1, 5, 0, 6]);
const DIRECTIONS = Object.freeze([
  [0, 1],  // horizontal
  [1, 0],  // vertical
  [1, 1],  // diagonal down-right
  [-1, 1], // diagonal up-right
]);

export function otherPlayer(player) {
  return player === 'R' ? 'Y' : 'R';
}

function createEmptyBoard() {
  return Array.from({ length: ROWS }, () => Array(COLS).fill(null));
}

function cloneBoard(board) {
  return board.map((row) => row.slice());
}

export function createInitialState(options = {}) {
  const mode = VALID_MODES.includes(options.mode) ? options.mode : 'computer';
  const difficulty = VALID_DIFFICULTIES.includes(options.difficulty)
    ? options.difficulty
    : 'medium';
  const startingPlayer = options.startingPlayer === 'Y' ? 'Y' : 'R';
  const humanSymbol = options.humanSymbol === 'Y' ? 'Y' : 'R';

  return {
    rows: ROWS,
    cols: COLS,
    board: createEmptyBoard(),
    currentPlayer: startingPlayer,
    status: 'playing',
    winner: null,
    winningCells: null,
    lastMove: null,
    moveCount: 0,
    history: [],
    mode,
    difficulty,
    humanSymbol,
  };
}

export function getDropRow(board, col) {
  if (!Number.isInteger(col) || col < 0 || col >= COLS) return -1;
  for (let r = ROWS - 1; r >= 0; r -= 1) {
    if (board[r][col] === null) return r;
  }
  return -1;
}

export function getLegalColumns(state) {
  if (!state || state.status !== 'playing') return [];
  const cols = [];
  for (let c = 0; c < COLS; c += 1) {
    if (state.board[0][c] === null) cols.push(c);
  }
  return cols;
}

export function isValidMove(state, col) {
  return (
    Boolean(state) &&
    state.status === 'playing' &&
    Number.isInteger(col) &&
    col >= 0 &&
    col < COLS &&
    state.board[0][col] === null
  );
}

export function findWinningCells(board) {
  for (let r = 0; r < ROWS; r += 1) {
    for (let c = 0; c < COLS; c += 1) {
      const mark = board[r][c];
      if (!mark) continue;
      for (const [dr, dc] of DIRECTIONS) {
        const endR = r + dr * (CONNECT - 1);
        const endC = c + dc * (CONNECT - 1);
        if (endR < 0 || endR >= ROWS || endC < 0 || endC >= COLS) continue;
        let matched = true;
        const cells = [[r, c]];
        for (let k = 1; k < CONNECT; k += 1) {
          const nr = r + dr * k;
          const nc = c + dc * k;
          if (board[nr][nc] !== mark) {
            matched = false;
            break;
          }
          cells.push([nr, nc]);
        }
        if (matched) {
          // Extend if more than 4 connected in this direction
          let step = CONNECT;
          while (true) {
            const nr = r + dr * step;
            const nc = c + dc * step;
            if (nr < 0 || nr >= ROWS || nc < 0 || nc >= COLS || board[nr][nc] !== mark) break;
            cells.push([nr, nc]);
            step += 1;
          }
          return { winner: mark, cells };
        }
      }
    }
  }
  return null;
}

function isBoardFull(board) {
  for (let c = 0; c < COLS; c += 1) {
    if (board[0][c] === null) return false;
  }
  return true;
}

export function applyMove(state, col) {
  if (!state || state.status !== 'playing') {
    return { ok: false, state, reason: 'game_over' };
  }
  if (!Number.isInteger(col) || col < 0 || col >= COLS) {
    return { ok: false, state, reason: 'out_of_bounds' };
  }
  const row = getDropRow(state.board, col);
  if (row === -1) {
    return { ok: false, state, reason: 'column_full' };
  }

  const nextBoard = cloneBoard(state.board);
  const player = state.currentPlayer;
  nextBoard[row][col] = player;

  const win = findWinningCells(nextBoard);
  let status = 'playing';
  let winner = null;
  let winningCells = null;

  if (win) {
    status = 'won';
    winner = win.winner;
    winningCells = win.cells;
  } else if (isBoardFull(nextBoard)) {
    status = 'draw';
  }

  const moveRecord = { row, col, player };
  const nextState = {
    ...state,
    board: nextBoard,
    currentPlayer: status === 'playing' ? otherPlayer(player) : player,
    status,
    winner,
    winningCells,
    lastMove: moveRecord,
    moveCount: state.moveCount + 1,
    history: [...state.history, moveRecord],
  };

  return { ok: true, state: nextState, row };
}

function findImmediateWinningColumn(board, player) {
  for (const col of COLUMN_ORDER) {
    const row = getDropRow(board, col);
    if (row === -1) continue;
    board[row][col] = player;
    const won = findWinningCells(board)?.winner === player;
    board[row][col] = null;
    if (won) return col;
  }
  return null;
}

function scoreWindow(a, b, c, d, player, opponent) {
  let own = 0;
  let opp = 0;
  let empty = 0;
  for (const cell of [a, b, c, d]) {
    if (cell === player) own += 1;
    else if (cell === opponent) opp += 1;
    else empty += 1;
  }
  if (own === 4) return 10_000;
  if (own === 3 && empty === 1) return 12;
  if (own === 2 && empty === 2) return 3;
  if (opp === 3 && empty === 1) return -14;
  if (opp === 2 && empty === 2) return -2;
  return 0;
}

function evaluateHeuristic(board, player) {
  const opponent = otherPlayer(player);
  let score = 0;

  // Center column preference
  for (let r = 0; r < ROWS; r += 1) {
    if (board[r][3] === player) score += 4;
    else if (board[r][3] === opponent) score -= 4;
  }

  // Horizontal windows
  for (let r = 0; r < ROWS; r += 1) {
    for (let c = 0; c <= COLS - 4; c += 1) {
      score += scoreWindow(
        board[r][c],
        board[r][c + 1],
        board[r][c + 2],
        board[r][c + 3],
        player,
        opponent,
      );
    }
  }

  // Vertical windows
  for (let c = 0; c < COLS; c += 1) {
    for (let r = 0; r <= ROWS - 4; r += 1) {
      score += scoreWindow(
        board[r][c],
        board[r + 1][c],
        board[r + 2][c],
        board[r + 3][c],
        player,
        opponent,
      );
    }
  }

  // Diagonal down-right
  for (let r = 0; r <= ROWS - 4; r += 1) {
    for (let c = 0; c <= COLS - 4; c += 1) {
      score += scoreWindow(
        board[r][c],
        board[r + 1][c + 1],
        board[r + 2][c + 2],
        board[r + 3][c + 3],
        player,
        opponent,
      );
    }
  }

  // Diagonal up-right
  for (let r = 3; r < ROWS; r += 1) {
    for (let c = 0; c <= COLS - 4; c += 1) {
      score += scoreWindow(
        board[r][c],
        board[r - 1][c + 1],
        board[r - 2][c + 2],
        board[r - 3][c + 3],
        player,
        opponent,
      );
    }
  }

  return score;
}

function negamax(board, depth, alpha, beta, player) {
  const win = findWinningCells(board);
  if (win) {
    return win.winner === player ? 100_000 + depth : -100_000 - depth;
  }
  if (isBoardFull(board)) return 0;
  if (depth === 0) return evaluateHeuristic(board, player);

  let best = -Infinity;
  const opp = otherPlayer(player);
  for (const col of COLUMN_ORDER) {
    const row = getDropRow(board, col);
    if (row === -1) continue;
    board[row][col] = player;
    const score = -negamax(board, depth - 1, -beta, -alpha, opp);
    board[row][col] = null;
    if (score > best) best = score;
    if (best > alpha) alpha = best;
    if (alpha >= beta) break;
  }
  return best;
}

export function chooseAiMove(state, rng = createRng(1)) {
  const legal = getLegalColumns(state);
  if (legal.length === 0) return null;

  const aiPlayer = state.currentPlayer;
  const opponent = otherPlayer(aiPlayer);
  const boardCopy = cloneBoard(state.board);

  if (state.difficulty === 'easy') {
    const winCol = findImmediateWinningColumn(boardCopy, aiPlayer);
    if (winCol !== null && rng.next() < 0.4) return winCol;
    return rng.pick(legal);
  }

  const winCol = findImmediateWinningColumn(boardCopy, aiPlayer);
  if (winCol !== null) return winCol;

  const blockCol = findImmediateWinningColumn(boardCopy, opponent);
  if (blockCol !== null) return blockCol;

  const searchDepth = state.difficulty === 'hard' ? 5 : 2;
  let bestScore = -Infinity;
  let bestCols = [];

  for (const col of COLUMN_ORDER) {
    const row = getDropRow(boardCopy, col);
    if (row === -1) continue;
    boardCopy[row][col] = aiPlayer;
    const score = -negamax(boardCopy, searchDepth - 1, -Infinity, Infinity, opponent);
    boardCopy[row][col] = null;

    if (score > bestScore) {
      bestScore = score;
      bestCols = [col];
    } else if (score === bestScore) {
      bestCols.push(col);
    }
  }

  return rng.pick(bestCols);
}
