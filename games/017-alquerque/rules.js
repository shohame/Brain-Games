import { createRng } from '../../shared/js/rng.js';

export const SIZE = 5;
export const VALID_MODES = Object.freeze(['computer', 'local-two-player']);
export const VALID_DIFFICULTIES = Object.freeze(['easy', 'medium', 'hard']);
export const MAX_NO_CAPTURE_PLIES = 50;

export function otherPlayer(player) {
  return player === 'L' ? 'D' : 'L';
}

export function isStrongNode(r, c) {
  return (r + c) % 2 === 0;
}

export function inBounds(r, c) {
  return r >= 0 && r < SIZE && c >= 0 && c < SIZE;
}

export function getAllowedDirections(r, c) {
  const dirs = [
    [-1, 0],
    [1, 0],
    [0, -1],
    [0, 1],
  ];
  if (isStrongNode(r, c)) {
    dirs.push([-1, -1], [-1, 1], [1, -1], [1, 1]);
  }
  return dirs;
}

export function countPieces(board) {
  let L = 0;
  let D = 0;
  for (let r = 0; r < SIZE; r += 1) {
    for (let c = 0; c < SIZE; c += 1) {
      if (board[r][c] === 'L') L += 1;
      else if (board[r][c] === 'D') D += 1;
    }
  }
  return { L, D };
}

function cloneBoard(board) {
  return board.map((row) => row.slice());
}

function encodePosition(board, currentPlayer) {
  return `${currentPlayer}:${board.map((row) => row.map((v) => v || '.').join('')).join('/')}`;
}

function getJumpsFrom(board, r, c, player) {
  const opp = otherPlayer(player);
  const jumps = [];
  for (const [dr, dc] of getAllowedDirections(r, c)) {
    const mr = r + dr;
    const mc = c + dc;
    const lr = r + dr * 2;
    const lc = c + dc * 2;
    if (inBounds(lr, lc) && board[mr][mc] === opp && board[lr][lc] === null) {
      jumps.push({ from: [r, c], to: [lr, lc], captured: [mr, mc] });
    }
  }
  return jumps;
}

export function getLegalMoves(state) {
  if (!state || state.status !== 'playing') return [];
  const { board, currentPlayer, mustContinueFrom } = state;

  if (mustContinueFrom) {
    return getJumpsFrom(board, mustContinueFrom[0], mustContinueFrom[1], currentPlayer);
  }

  const jumps = [];
  const steps = [];

  for (let r = 0; r < SIZE; r += 1) {
    for (let c = 0; c < SIZE; c += 1) {
      if (board[r][c] !== currentPlayer) continue;
      const pieceJumps = getJumpsFrom(board, r, c, currentPlayer);
      for (const j of pieceJumps) jumps.push(j);

      if (jumps.length === 0) {
        for (const [dr, dc] of getAllowedDirections(r, c)) {
          const nr = r + dr;
          const nc = c + dc;
          if (inBounds(nr, nc) && board[nr][nc] === null) {
            steps.push({ from: [r, c], to: [nr, nc], captured: null });
          }
        }
      }
    }
  }

  return jumps.length > 0 ? jumps : steps;
}

function finalizeTurnStart(state) {
  const counts = countPieces(state.board);
  if (counts.D === 0) {
    return { ...state, status: 'won', winner: 'L', endReason: 'elimination', mustContinueFrom: null };
  }
  if (counts.L === 0) {
    return { ...state, status: 'won', winner: 'D', endReason: 'elimination', mustContinueFrom: null };
  }
  if (state.noCapturePlies >= MAX_NO_CAPTURE_PLIES) {
    return { ...state, status: 'draw', winner: null, endReason: 'draw_plies', mustContinueFrom: null };
  }
  const key = encodePosition(state.board, state.currentPlayer);
  if ((state.positionCounts[key] || 0) >= 3) {
    return { ...state, status: 'draw', winner: null, endReason: 'draw_repetition', mustContinueFrom: null };
  }
  const legal = getLegalMoves({ ...state, status: 'playing', mustContinueFrom: null });
  if (legal.length === 0) {
    return {
      ...state,
      status: 'won',
      winner: otherPlayer(state.currentPlayer),
      endReason: 'immobilized',
      mustContinueFrom: null,
    };
  }
  return state;
}

export function createCustomState(board, options = {}) {
  const mode = VALID_MODES.includes(options.mode) ? options.mode : 'computer';
  const difficulty = VALID_DIFFICULTIES.includes(options.difficulty) ? options.difficulty : 'medium';
  const currentPlayer = options.currentPlayer === 'D' ? 'D' : 'L';
  const humanSymbol = options.humanSymbol === 'D' ? 'D' : 'L';
  const bCopy = cloneBoard(board);
  const key = encodePosition(bCopy, currentPlayer);

  const base = {
    board: bCopy,
    currentPlayer,
    mustContinueFrom: options.mustContinueFrom ?? null,
    status: 'playing',
    winner: null,
    endReason: null,
    noCapturePlies: options.noCapturePlies ?? 0,
    positionCounts: { [key]: 1 },
    lastMove: null,
    mode,
    difficulty,
    humanSymbol,
  };

  return base.mustContinueFrom ? base : finalizeTurnStart(base);
}

export function createInitialState(options = {}) {
  const board = [
    ['D', 'D', 'D', 'D', 'D'],
    ['D', 'D', 'D', 'D', 'D'],
    ['D', 'D', null, 'L', 'L'],
    ['L', 'L', 'L', 'L', 'L'],
    ['L', 'L', 'L', 'L', 'L'],
  ];
  return createCustomState(board, {
    ...options,
    currentPlayer: options.startingPlayer === 'D' ? 'D' : 'L',
  });
}

export function applyMove(state, move) {
  if (!state || state.status !== 'playing') {
    return { ok: false, state, reason: 'game_over' };
  }
  const legal = getLegalMoves(state);
  const matched = legal.find(
    (m) =>
      move &&
      move.from &&
      move.to &&
      m.from[0] === move.from[0] &&
      m.from[1] === move.from[1] &&
      m.to[0] === move.to[0] &&
      m.to[1] === move.to[1],
  );
  if (!matched) {
    return { ok: false, state, reason: 'illegal_move' };
  }

  const player = state.currentPlayer;
  const opp = otherPlayer(player);
  const nextBoard = cloneBoard(state.board);
  const [fr, fc] = matched.from;
  const [tr, tc] = matched.to;

  nextBoard[tr][tc] = player;
  nextBoard[fr][fc] = null;
  if (matched.captured) {
    nextBoard[matched.captured[0]][matched.captured[1]] = null;
  }

  const lastMove = {
    from: [fr, fc],
    to: [tr, tc],
    captured: matched.captured ? [...matched.captured] : null,
    player,
  };

  // Check elimination immediately
  const counts = countPieces(nextBoard);
  if (counts[opp] === 0) {
    return {
      ok: true,
      move: matched,
      state: {
        ...state,
        board: nextBoard,
        mustContinueFrom: null,
        status: 'won',
        winner: player,
        endReason: 'elimination',
        noCapturePlies: 0,
        lastMove,
      },
    };
  }

  // Mandatory multi-jump continuation if a capture just happened
  if (matched.captured) {
    const furtherJumps = getJumpsFrom(nextBoard, tr, tc, player);
    if (furtherJumps.length > 0) {
      return {
        ok: true,
        move: matched,
        state: {
          ...state,
          board: nextBoard,
          mustContinueFrom: [tr, tc],
          noCapturePlies: 0,
          lastMove,
        },
      };
    }
  }

  const nextNoCap = matched.captured ? 0 : state.noCapturePlies + 1;
  const key = encodePosition(nextBoard, opp);
  const nextCounts = {
    ...state.positionCounts,
    [key]: (state.positionCounts[key] || 0) + 1,
  };

  return {
    ok: true,
    move: matched,
    state: finalizeTurnStart({
      ...state,
      board: nextBoard,
      currentPlayer: opp,
      mustContinueFrom: null,
      noCapturePlies: nextNoCap,
      positionCounts: nextCounts,
      lastMove,
    }),
  };
}

function evaluateHeuristic(state, perspective) {
  if (state.status === 'won') {
    return state.winner === perspective ? 10_000 : -10_000;
  }
  if (state.status === 'draw') return 0;

  const opp = otherPlayer(perspective);
  const counts = countPieces(state.board);
  let score = (counts[perspective] - counts[opp]) * 120;

  for (let r = 0; r < SIZE; r += 1) {
    for (let c = 0; c < SIZE; c += 1) {
      const piece = state.board[r][c];
      if (!piece) continue;
      const bonus = (isStrongNode(r, c) ? 10 : 0) + (4 - Math.abs(r - 2) - Math.abs(c - 2)) * 3;
      score += piece === perspective ? bonus : -bonus;
    }
  }
  return score;
}

function negamax(state, depth, alpha, beta, perspective) {
  if (state.status !== 'playing') {
    if (state.status === 'draw') return 0;
    return state.winner === perspective ? 10_000 + depth * 10 : -10_000 - depth * 10;
  }
  if (depth === 0) return evaluateHeuristic(state, perspective);

  const moves = getLegalMoves(state);
  if (moves.length === 0) return evaluateHeuristic(state, perspective);

  const opp = otherPlayer(perspective);
  let best = -Infinity;

  for (const move of moves) {
    const res = applyMove(state, move);
    if (!res.ok) continue;
    const sameTurn = res.state.status === 'playing' && res.state.currentPlayer === perspective;
    const score = sameTurn
      ? negamax(res.state, depth - 1, alpha, beta, perspective)
      : -negamax(res.state, depth - 1, -beta, -alpha, opp);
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

  const depth = state.difficulty === 'hard' ? 5 : 3;
  const perspective = state.currentPlayer;
  const opp = otherPlayer(perspective);
  let bestScore = -Infinity;
  let bestMoves = [];

  for (const move of legal) {
    const res = applyMove(state, move);
    if (!res.ok) continue;
    const sameTurn = res.state.status === 'playing' && res.state.currentPlayer === perspective;
    const score = sameTurn
      ? negamax(res.state, depth - 1, -Infinity, Infinity, perspective)
      : -negamax(res.state, depth - 1, -Infinity, Infinity, opp);
    if (score > bestScore) {
      bestScore = score;
      bestMoves = [move];
    } else if (score === bestScore) {
      bestMoves.push(move);
    }
  }
  return rng.pick(bestMoves);
}
