import { createRng } from '../../shared/js/rng.js';

export const BOARD_SIZE = 15;
export const WIN_LENGTH = 5;
export const VALID_MODES = Object.freeze(['computer', 'local-two-player']);
export const VALID_DIFFICULTIES = Object.freeze(['easy', 'medium', 'hard']);

const AXES = Object.freeze([
  [0, 1],  // horizontal
  [1, 0],  // vertical
  [1, 1],  // diagonal \
  [-1, 1], // diagonal /
]);

export function otherPlayer(player) {
  return player === 'B' ? 'W' : 'B';
}

function inBounds(r, c) {
  return Number.isInteger(r) && Number.isInteger(c) && r >= 0 && r < BOARD_SIZE && c >= 0 && c < BOARD_SIZE;
}

function cloneBoard(board) {
  return board.map((row) => row.slice());
}

export function createInitialState(options = {}) {
  const mode = VALID_MODES.includes(options.mode) ? options.mode : 'computer';
  const difficulty = VALID_DIFFICULTIES.includes(options.difficulty) ? options.difficulty : 'medium';
  const startingPlayer = options.startingPlayer === 'W' ? 'W' : 'B';
  const humanSymbol = options.humanSymbol === 'W' ? 'W' : 'B';

  return {
    size: BOARD_SIZE,
    board: Array.from({ length: BOARD_SIZE }, () => Array(BOARD_SIZE).fill(null)),
    currentPlayer: startingPlayer,
    status: 'playing',
    winner: null,
    winningCells: null,
    lastMove: null,
    moveCount: 0,
    mode,
    difficulty,
    humanSymbol,
  };
}

export function isValidMove(state, row, col) {
  return (
    Boolean(state) &&
    state.status === 'playing' &&
    inBounds(row, col) &&
    state.board[row][col] === null
  );
}

export function getLegalMoves(state) {
  if (!state || state.status !== 'playing') return [];
  const moves = [];
  for (let r = 0; r < BOARD_SIZE; r += 1) {
    for (let c = 0; c < BOARD_SIZE; c += 1) {
      if (state.board[r][c] === null) moves.push([r, c]);
    }
  }
  return moves;
}

export function findWinningLine(board, row, col) {
  const player = board[row]?.[col];
  if (!player) return null;

  for (const [dr, dc] of AXES) {
    const cells = [[row, col]];
    // Walk forward
    let r = row + dr;
    let c = col + dc;
    while (inBounds(r, c) && board[r][c] === player) {
      cells.push([r, c]);
      r += dr;
      c += dc;
    }
    // Walk backward
    r = row - dr;
    c = col - dc;
    while (inBounds(r, c) && board[r][c] === player) {
      cells.unshift([r, c]);
      r -= dr;
      c -= dc;
    }
    if (cells.length >= WIN_LENGTH) {
      return cells;
    }
  }
  return null;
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
  const nextBoard = cloneBoard(state.board);
  nextBoard[row][col] = player;

  const winningCells = findWinningLine(nextBoard, row, col);
  const nextMoveCount = state.moveCount + 1;

  let status = 'playing';
  let winner = null;
  if (winningCells) {
    status = 'won';
    winner = player;
  } else if (nextMoveCount >= BOARD_SIZE * BOARD_SIZE) {
    status = 'draw';
  }

  const lastMove = { row, col, player };
  return {
    ok: true,
    move: lastMove,
    state: {
      ...state,
      board: nextBoard,
      currentPlayer: status === 'playing' ? otherPlayer(player) : player,
      status,
      winner,
      winningCells,
      lastMove,
      moveCount: nextMoveCount,
    },
  };
}

function getCandidateMoves(board) {
  const seen = new Set();
  const candidates = [];
  let hasAnyStone = false;

  for (let r = 0; r < BOARD_SIZE; r += 1) {
    for (let c = 0; c < BOARD_SIZE; c += 1) {
      if (board[r][c] === null) continue;
      hasAnyStone = true;
      for (let dr = -2; dr <= 2; dr += 1) {
        for (let dc = -2; dc <= 2; dc += 1) {
          const nr = r + dr;
          const nc = c + dc;
          if (!inBounds(nr, nc) || board[nr][nc] !== null) continue;
          const key = nr * BOARD_SIZE + nc;
          if (!seen.has(key)) {
            seen.add(key);
            candidates.push([nr, nc]);
          }
        }
      }
    }
  }

  if (!hasAnyStone) {
    const mid = Math.floor(BOARD_SIZE / 2);
    return [[mid, mid]];
  }
  return candidates;
}

function scoreLineAt(board, row, col, dr, dc, player) {
  let count = 1;
  let openEnds = 0;

  let r = row + dr;
  let c = col + dc;
  while (inBounds(r, c) && board[r][c] === player) {
    count += 1;
    r += dr;
    c += dc;
  }
  if (inBounds(r, c) && board[r][c] === null) openEnds += 1;

  r = row - dr;
  c = col - dc;
  while (inBounds(r, c) && board[r][c] === player) {
    count += 1;
    r -= dr;
    c -= dc;
  }
  if (inBounds(r, c) && board[r][c] === null) openEnds += 1;

  if (count >= 5) return 100_000;
  if (count === 4) return openEnds === 2 ? 15_000 : openEnds === 1 ? 2_500 : 0;
  if (count === 3) return openEnds === 2 ? 1_200 : openEnds === 1 ? 150 : 0;
  if (count === 2) return openEnds === 2 ? 120 : openEnds === 1 ? 20 : 0;
  return openEnds === 2 ? 8 : 1;
}

function scorePoint(board, row, col, player) {
  const opp = otherPlayer(player);
  let attack = 0;
  let defense = 0;

  board[row][col] = player;
  for (const [dr, dc] of AXES) {
    attack += scoreLineAt(board, row, col, dr, dc, player);
  }
  board[row][col] = opp;
  for (const [dr, dc] of AXES) {
    defense += scoreLineAt(board, row, col, dr, dc, opp);
  }
  board[row][col] = null;

  const centerBias = 14 - (Math.abs(row - 7) + Math.abs(col - 7));
  return attack + defense * 0.92 + centerBias;
}

function findImmediateWin(board, candidates, player) {
  for (const [r, c] of candidates) {
    board[r][c] = player;
    const won = Boolean(findWinningLine(board, r, c));
    board[r][c] = null;
    if (won) return { row: r, col: c };
  }
  return null;
}

export function chooseAiMove(state, rng = createRng(1)) {
  if (!state || state.status !== 'playing') return null;
  const boardCopy = cloneBoard(state.board);
  const candidates = getCandidateMoves(boardCopy);
  if (candidates.length === 0) return null;

  const aiPlayer = state.currentPlayer;
  const opp = otherPlayer(aiPlayer);

  if (state.difficulty === 'easy') {
    const winNow = findImmediateWin(boardCopy, candidates, aiPlayer);
    if (winNow && rng.next() < 0.5) return winNow;
    const scored = candidates
      .map(([r, c]) => ({ row: r, col: c, s: scorePoint(boardCopy, r, c, aiPlayer) }))
      .sort((a, b) => b.s - a.s);
    const pool = scored.slice(0, Math.min(6, scored.length));
    const pick = rng.pick(pool);
    return { row: pick.row, col: pick.col };
  }

  // Immediate win or mandatory block
  const winNow = findImmediateWin(boardCopy, candidates, aiPlayer);
  if (winNow) return winNow;
  const blockNow = findImmediateWin(boardCopy, candidates, opp);
  if (blockNow) return blockNow;

  const scored = candidates
    .map(([r, c]) => ({ row: r, col: c, s: scorePoint(boardCopy, r, c, aiPlayer) }))
    .sort((a, b) => b.s - a.s);

  if (state.difficulty === 'medium') {
    const topScore = scored[0].s;
    const tied = scored.filter((m) => m.s >= topScore * 0.94).slice(0, 3);
    const pick = rng.pick(tied);
    return { row: pick.row, col: pick.col };
  }

  // Hard: 2-ply lookahead over top 10 tactical candidates
  const topCandidates = scored.slice(0, Math.min(10, scored.length));
  let bestVal = -Infinity;
  let bestMoves = [];

  for (const cand of topCandidates) {
    boardCopy[cand.row][cand.col] = aiPlayer;
    const oppCands = getCandidateMoves(boardCopy);
    const oppWin = findImmediateWin(boardCopy, oppCands, opp);

    let val;
    if (oppWin) {
      val = -90_000;
    } else {
      let worstOppReply = 0;
      const oppScored = oppCands
        .map(([r, c]) => ({ row: r, col: c, s: scorePoint(boardCopy, r, c, opp) }))
        .sort((a, b) => b.s - a.s)
        .slice(0, 6);
      if (oppScored.length > 0) {
        worstOppReply = oppScored[0].s;
      }
      val = cand.s - worstOppReply * 0.65;
    }

    boardCopy[cand.row][cand.col] = null;

    if (val > bestVal) {
      bestVal = val;
      bestMoves = [{ row: cand.row, col: cand.col }];
    } else if (val === bestVal) {
      bestMoves.push({ row: cand.row, col: cand.col });
    }
  }

  return rng.pick(bestMoves);
}
