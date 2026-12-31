import { createRng } from '../../shared/js/rng.js';

export const VALID_SIZES = Object.freeze([7, 9, 11]);
export const VALID_MODES = Object.freeze(['computer', 'local-two-player']);
export const VALID_DIFFICULTIES = Object.freeze(['easy', 'medium', 'hard']);

export const HEX_NEIGHBORS = Object.freeze([
  [-1, 0],
  [-1, 1],
  [0, -1],
  [0, 1],
  [1, -1],
  [1, 0],
]);

export function otherPlayer(player) {
  return player === 'R' ? 'B' : 'R';
}

function inBounds(size, r, c) {
  return Number.isInteger(r) && Number.isInteger(c) && r >= 0 && r < size && c >= 0 && c < size;
}

function cloneBoard(board) {
  return board.map((row) => row.slice());
}

export function getNeighbors(size, r, c) {
  const out = [];
  for (const [dr, dc] of HEX_NEIGHBORS) {
    const nr = r + dr;
    const nc = c + dc;
    if (inBounds(size, nr, nc)) out.push([nr, nc]);
  }
  return out;
}

export function createInitialState(options = {}) {
  const size = VALID_SIZES.includes(Number(options.size)) ? Number(options.size) : 9;
  const mode = VALID_MODES.includes(options.mode) ? options.mode : 'computer';
  const difficulty = VALID_DIFFICULTIES.includes(options.difficulty) ? options.difficulty : 'medium';
  const startingPlayer = options.startingPlayer === 'B' ? 'B' : 'R';
  const humanSymbol = options.humanSymbol === 'B' ? 'B' : 'R';

  return {
    size,
    board: Array.from({ length: size }, () => Array(size).fill(null)),
    currentPlayer: startingPlayer,
    status: 'playing',
    winner: null,
    winningPath: null,
    lastMove: null,
    moveCount: 0,
    mode,
    difficulty,
    humanSymbol,
  };
}

export function isValidMove(state, r, c) {
  return (
    Boolean(state) &&
    state.status === 'playing' &&
    inBounds(state.size, r, c) &&
    state.board[r][c] === null
  );
}

export function getLegalMoves(state) {
  if (!state || state.status !== 'playing') return [];
  const moves = [];
  for (let r = 0; r < state.size; r += 1) {
    for (let c = 0; c < state.size; c += 1) {
      if (state.board[r][c] === null) moves.push([r, c]);
    }
  }
  return moves;
}

/**
 * BFS for shortest winning chain connecting opposite sides:
 * - 'R': Top (r=0) to Bottom (r=size-1)
 * - 'B': Left (c=0) to Right (c=size-1)
 */
export function findWinningPath(board, player) {
  const size = board.length;
  const parent = Array.from({ length: size }, () => Array(size).fill(null));
  const visited = Array.from({ length: size }, () => Array(size).fill(false));
  const queue = [];

  if (player === 'R') {
    for (let c = 0; c < size; c += 1) {
      if (board[0][c] === 'R') {
        visited[0][c] = true;
        queue.push([0, c]);
      }
    }
  } else {
    for (let r = 0; r < size; r += 1) {
      if (board[r][0] === 'B') {
        visited[r][0] = true;
        queue.push([r, 0]);
      }
    }
  }

  let head = 0;
  let target = null;
  while (head < queue.length) {
    const [r, c] = queue[head++];
    if ((player === 'R' && r === size - 1) || (player === 'B' && c === size - 1)) {
      target = [r, c];
      break;
    }
    for (const [dr, dc] of HEX_NEIGHBORS) {
      const nr = r + dr;
      const nc = c + dc;
      if (inBounds(size, nr, nc) && !visited[nr][nc] && board[nr][nc] === player) {
        visited[nr][nc] = true;
        parent[nr][nc] = [r, c];
        queue.push([nr, nc]);
      }
    }
  }

  if (!target) return null;
  const path = [];
  let cur = target;
  while (cur) {
    path.push(cur);
    cur = parent[cur[0]][cur[1]];
  }
  path.reverse();
  return path;
}

/**
 * 0-1 BFS computing minimum number of empty hexes needed to connect `player`'s sides.
 * Own stones cost 0, empty cells cost 1, opponent stones are blocked.
 */
export function computeConnectionDistance(board, player) {
  const size = board.length;
  const opp = otherPlayer(player);
  const dist = Array.from({ length: size }, () => Array(size).fill(Infinity));
  const deque = [];

  const pushFront = (item) => deque.unshift(item);
  const pushBack = (item) => deque.push(item);

  if (player === 'R') {
    for (let c = 0; c < size; c += 1) {
      if (board[0][c] === opp) continue;
      const cost = board[0][c] === player ? 0 : 1;
      dist[0][c] = cost;
      if (cost === 0) pushFront([0, c]);
      else pushBack([0, c]);
    }
  } else {
    for (let r = 0; r < size; r += 1) {
      if (board[r][0] === opp) continue;
      const cost = board[r][0] === player ? 0 : 1;
      dist[r][0] = cost;
      if (cost === 0) pushFront([r, 0]);
      else pushBack([r, 0]);
    }
  }

  while (deque.length > 0) {
    const [r, c] = deque.shift();
    const d = dist[r][c];
    if ((player === 'R' && r === size - 1) || (player === 'B' && c === size - 1)) {
      return d;
    }
    for (const [dr, dc] of HEX_NEIGHBORS) {
      const nr = r + dr;
      const nc = c + dc;
      if (!inBounds(size, nr, nc) || board[nr][nc] === opp) continue;
      const step = board[nr][nc] === player ? 0 : 1;
      if (d + step < dist[nr][nc]) {
        dist[nr][nc] = d + step;
        if (step === 0) pushFront([nr, nc]);
        else pushBack([nr, nc]);
      }
    }
  }
  return Infinity;
}

export function applyMove(state, r, c) {
  if (!state || state.status !== 'playing') {
    return { ok: false, state, reason: 'game_over' };
  }
  if (!inBounds(state.size, r, c)) {
    return { ok: false, state, reason: 'out_of_bounds' };
  }
  if (state.board[r][c] !== null) {
    return { ok: false, state, reason: 'cell_occupied' };
  }

  const player = state.currentPlayer;
  const nextBoard = cloneBoard(state.board);
  nextBoard[r][c] = player;

  const winningPath = findWinningPath(nextBoard, player);
  const status = winningPath ? 'won' : 'playing';
  const winner = winningPath ? player : null;
  const lastMove = { row: r, col: c, player };

  return {
    ok: true,
    move: lastMove,
    state: {
      ...state,
      board: nextBoard,
      currentPlayer: status === 'playing' ? otherPlayer(player) : player,
      status,
      winner,
      winningPath,
      lastMove,
      moveCount: state.moveCount + 1,
    },
  };
}

function evaluatePosition(board, player) {
  const opp = otherPlayer(player);
  const ownDist = computeConnectionDistance(board, player);
  const oppDist = computeConnectionDistance(board, opp);
  if (ownDist === 0) return 100_000;
  if (oppDist === 0) return -100_000;
  const clampedOwn = ownDist === Infinity ? 50 : ownDist;
  const clampedOpp = oppDist === Infinity ? 50 : oppDist;
  return (clampedOpp - clampedOwn) * 100;
}

export function chooseAiMove(state, rng = createRng(1)) {
  const legal = getLegalMoves(state);
  if (legal.length === 0) return null;

  const size = state.size;
  const aiPlayer = state.currentPlayer;
  const opp = otherPlayer(aiPlayer);
  const boardCopy = cloneBoard(state.board);

  // Opening center preference on empty board
  if (state.moveCount === 0) {
    const mid = Math.floor(size / 2);
    return { row: mid, col: mid };
  }

  // Check immediate win
  for (const [r, c] of legal) {
    boardCopy[r][c] = aiPlayer;
    const won = computeConnectionDistance(boardCopy, aiPlayer) === 0;
    boardCopy[r][c] = null;
    if (won) {
      if (state.difficulty !== 'easy' || rng.next() < 0.45) {
        return { row: r, col: c };
      }
    }
  }

  if (state.difficulty === 'easy') {
    const pick = rng.pick(legal);
    return { row: pick[0], col: pick[1] };
  }

  // Check immediate block (opponent one move from winning)
  const blockMoves = [];
  for (const [r, c] of legal) {
    boardCopy[r][c] = opp;
    const oppWins = computeConnectionDistance(boardCopy, opp) === 0;
    boardCopy[r][c] = null;
    if (oppWins) blockMoves.push([r, c]);
  }
  if (blockMoves.length > 0) {
    const pick = rng.pick(blockMoves);
    return { row: pick[0], col: pick[1] };
  }

  const center = (size - 1) / 2;
  const scored = legal
    .map(([r, c]) => {
      boardCopy[r][c] = aiPlayer;
      const base = evaluatePosition(boardCopy, aiPlayer);
      boardCopy[r][c] = null;
      const centerBonus = (size - (Math.abs(r - center) + Math.abs(c - center))) * 2.5;
      return { row: r, col: c, score: base + centerBonus };
    })
    .sort((a, b) => b.score - a.score);

  if (state.difficulty === 'medium') {
    const topScore = scored[0].score;
    const pool = scored.filter((m) => m.score >= topScore - 20).slice(0, 3);
    const pick = rng.pick(pool);
    return { row: pick.row, col: pick.col };
  }

  // Hard: 2-ply lookahead over top 8 candidates
  const topCandidates = scored.slice(0, Math.min(8, scored.length));
  let bestVal = -Infinity;
  let bestMoves = [];

  for (const cand of topCandidates) {
    boardCopy[cand.row][cand.col] = aiPlayer;
    let worstVal = Infinity;
    const oppReplies = topCandidates.filter((m) => m.row !== cand.row || m.col !== cand.col);
    if (oppReplies.length === 0) {
      worstVal = cand.score;
    } else {
      for (const reply of oppReplies) {
        boardCopy[reply.row][reply.col] = opp;
        const val = evaluatePosition(boardCopy, aiPlayer);
        boardCopy[reply.row][reply.col] = null;
        if (val < worstVal) worstVal = val;
      }
    }
    boardCopy[cand.row][cand.col] = null;

    const total = worstVal + (size - (Math.abs(cand.row - center) + Math.abs(cand.col - center)));
    if (total > bestVal) {
      bestVal = total;
      bestMoves = [{ row: cand.row, col: cand.col }];
    } else if (total === bestVal) {
      bestMoves.push({ row: cand.row, col: cand.col });
    }
  }

  return rng.pick(bestMoves);
}
