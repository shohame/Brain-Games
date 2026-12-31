import { createRng } from '../../shared/js/rng.js';

export const GRID_SIZE = 7;
export const FOX_WIN_MAX_GEESE = 3;
export const VALID_SIDES = Object.freeze(['G', 'F']);
export const VALID_MODES = Object.freeze(['computer', 'local-two-player']);
export const VALID_DIFFICULTIES = Object.freeze(['easy', 'medium', 'hard']);
export const MAX_NO_CAPTURE_PLIES = 80;

export function otherPlayer(player) {
  return player === 'G' ? 'F' : 'G';
}

export function isValidPoint(r, c) {
  if (r < 0 || r >= GRID_SIZE || c < 0 || c >= GRID_SIZE) return false;
  return (r >= 2 && r <= 4) || (c >= 2 && c <= 4);
}

export function isStrongPoint(r, c) {
  return (r + c) % 2 === 0;
}

export function getAllowedDirections(r, c) {
  const dirs = [
    [-1, 0],
    [1, 0],
    [0, -1],
    [0, 1],
  ];
  if (isStrongPoint(r, c)) {
    dirs.push([-1, -1], [-1, 1], [1, -1], [1, 1]);
  }
  return dirs;
}

export function countGeese(board) {
  let count = 0;
  for (let r = 0; r < GRID_SIZE; r += 1) {
    for (let c = 0; c < GRID_SIZE; c += 1) {
      if (isValidPoint(r, c) && board[r][c] === 'G') count += 1;
    }
  }
  return count;
}

export function findFox(board) {
  for (let r = 0; r < GRID_SIZE; r += 1) {
    for (let c = 0; c < GRID_SIZE; c += 1) {
      if (isValidPoint(r, c) && board[r][c] === 'F') return [r, c];
    }
  }
  return null;
}

function cloneBoard(board) {
  return board.map((row) => row.slice());
}

function encodePosition(board, currentPlayer) {
  const cells = [];
  for (let r = 0; r < GRID_SIZE; r += 1) {
    for (let c = 0; c < GRID_SIZE; c += 1) {
      if (isValidPoint(r, c)) cells.push(board[r][c] || '.');
    }
  }
  return `${currentPlayer}:${cells.join('')}`;
}

export function getFoxJumpsFrom(board, r, c) {
  const jumps = [];
  for (const [dr, dc] of getAllowedDirections(r, c)) {
    const mr = r + dr;
    const mc = c + dc;
    const lr = r + dr * 2;
    const lc = c + dc * 2;
    if (
      isValidPoint(mr, mc) &&
      isValidPoint(lr, lc) &&
      board[mr][mc] === 'G' &&
      board[lr][lc] === null
    ) {
      jumps.push({ type: 'move', from: [r, c], to: [lr, lc], captured: [mr, mc] });
    }
  }
  return jumps;
}

export function getFoxAllMoves(board) {
  const fox = findFox(board);
  if (!fox) return [];
  const [r, c] = fox;
  const moves = getFoxJumpsFrom(board, r, c);
  for (const [dr, dc] of getAllowedDirections(r, c)) {
    const nr = r + dr;
    const nc = c + dc;
    if (isValidPoint(nr, nc) && board[nr][nc] === null) {
      moves.push({ type: 'move', from: [r, c], to: [nr, nc], captured: null });
    }
  }
  return moves;
}

export function getLegalActions(state) {
  if (!state || state.status !== 'playing') return [];
  const { board, currentPlayer, foxChain } = state;

  if (currentPlayer === 'F') {
    if (foxChain) {
      const jumps = getFoxJumpsFrom(board, foxChain[0], foxChain[1]);
      return [...jumps, { type: 'end_turn' }];
    }
    return getFoxAllMoves(board);
  }

  // Geese move 1 step forward (dr = -1) or sideways (dr = 0) along connected lines
  const moves = [];
  for (let r = 0; r < GRID_SIZE; r += 1) {
    for (let c = 0; c < GRID_SIZE; c += 1) {
      if (!isValidPoint(r, c) || board[r][c] !== 'G') continue;
      for (const [dr, dc] of getAllowedDirections(r, c)) {
        if (dr > 0) continue; // No backward goose moves
        const nr = r + dr;
        const nc = c + dc;
        if (isValidPoint(nr, nc) && board[nr][nc] === null) {
          moves.push({ type: 'move', from: [r, c], to: [nr, nc], captured: null });
        }
      }
    }
  }
  return moves;
}

function finalizeTurnStart(state) {
  const geese = countGeese(state.board);
  if (geese <= FOX_WIN_MAX_GEESE) {
    return { ...state, status: 'won', winner: 'F', endReason: 'flock_reduced', foxChain: null };
  }
  if (state.noCapturePlies >= MAX_NO_CAPTURE_PLIES) {
    return { ...state, status: 'draw', winner: null, endReason: 'draw_plies', foxChain: null };
  }
  const key = encodePosition(state.board, state.currentPlayer);
  if ((state.positionCounts[key] || 0) >= 3) {
    return { ...state, status: 'draw', winner: null, endReason: 'draw_repetition', foxChain: null };
  }

  const legal = getLegalActions({ ...state, status: 'playing', foxChain: null });
  if (legal.length === 0) {
    return {
      ...state,
      status: 'won',
      winner: otherPlayer(state.currentPlayer),
      endReason: state.currentPlayer === 'F' ? 'fox_trapped' : 'geese_blocked',
      foxChain: null,
    };
  }
  return state;
}

export function createCustomState(board, options = {}) {
  const mode = VALID_MODES.includes(options.mode) ? options.mode : 'computer';
  const difficulty = VALID_DIFFICULTIES.includes(options.difficulty) ? options.difficulty : 'medium';
  const currentPlayer = options.currentPlayer === 'F' ? 'F' : 'G';
  const humanSymbol = VALID_SIDES.includes(options.humanSymbol) ? options.humanSymbol : 'G';
  const bCopy = cloneBoard(board);
  const key = encodePosition(bCopy, currentPlayer);

  const base = {
    board: bCopy,
    currentPlayer,
    foxChain: options.foxChain ?? null,
    status: 'playing',
    winner: null,
    endReason: null,
    noCapturePlies: options.noCapturePlies ?? 0,
    positionCounts: { [key]: 1 },
    lastAction: null,
    mode,
    difficulty,
    humanSymbol,
  };

  return base.foxChain ? base : finalizeTurnStart(base);
}

export function createInitialState(options = {}) {
  const board = Array.from({ length: GRID_SIZE }, () => Array(GRID_SIZE).fill(null));
  // 13 Geese on rows 4, 5, 6
  for (let c = 0; c < GRID_SIZE; c += 1) board[4][c] = 'G';
  for (let c = 2; c <= 4; c += 1) {
    board[5][c] = 'G';
    board[6][c] = 'G';
  }
  // 1 Fox at center
  board[3][3] = 'F';

  return createCustomState(board, {
    ...options,
    currentPlayer: options.startingPlayer === 'F' ? 'F' : 'G',
  });
}

function sameAction(a, b) {
  if (!a || !b || a.type !== b.type) return false;
  if (a.type === 'end_turn') return true;
  return (
    a.from &&
    b.from &&
    a.to &&
    b.to &&
    a.from[0] === b.from[0] &&
    a.from[1] === b.from[1] &&
    a.to[0] === b.to[0] &&
    a.to[1] === b.to[1]
  );
}

export function applyAction(state, action) {
  if (!state || state.status !== 'playing') {
    return { ok: false, state, reason: 'game_over' };
  }
  const legal = getLegalActions(state);
  const matched = legal.find((cand) => sameAction(cand, action));
  if (!matched) {
    return { ok: false, state, reason: 'illegal_action' };
  }

  const player = state.currentPlayer;
  const opp = otherPlayer(player);

  if (matched.type === 'end_turn') {
    const key = encodePosition(state.board, opp);
    const nextCounts = {
      ...state.positionCounts,
      [key]: (state.positionCounts[key] || 0) + 1,
    };
    return {
      ok: true,
      action: matched,
      state: finalizeTurnStart({
        ...state,
        currentPlayer: opp,
        foxChain: null,
        positionCounts: nextCounts,
        lastAction: { type: 'end_turn', player },
      }),
    };
  }

  const nextBoard = cloneBoard(state.board);
  const [fr, fc] = matched.from;
  const [tr, tc] = matched.to;

  nextBoard[tr][tc] = player;
  nextBoard[fr][fc] = null;
  if (matched.captured) {
    nextBoard[matched.captured[0]][matched.captured[1]] = null;
  }

  const lastAction = {
    type: 'move',
    player,
    from: [fr, fc],
    to: [tr, tc],
    captured: matched.captured ? [...matched.captured] : null,
  };

  // Immediate Fox win check if geese reduced to <= 3
  if (matched.captured && countGeese(nextBoard) <= FOX_WIN_MAX_GEESE) {
    return {
      ok: true,
      action: matched,
      state: {
        ...state,
        board: nextBoard,
        foxChain: null,
        status: 'won',
        winner: 'F',
        endReason: 'flock_reduced',
        noCapturePlies: 0,
        lastAction,
      },
    };
  }

  // Optional Fox multi-jump continuation
  if (player === 'F' && matched.captured) {
    const moreJumps = getFoxJumpsFrom(nextBoard, tr, tc);
    if (moreJumps.length > 0) {
      return {
        ok: true,
        action: matched,
        state: {
          ...state,
          board: nextBoard,
          foxChain: [tr, tc],
          noCapturePlies: 0,
          lastAction,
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
    action: matched,
    state: finalizeTurnStart({
      ...state,
      board: nextBoard,
      currentPlayer: opp,
      foxChain: null,
      noCapturePlies: nextNoCap,
      positionCounts: nextCounts,
      lastAction,
    }),
  };
}

function evaluateFromFoxPerspective(state) {
  if (state.status === 'won') {
    return state.winner === 'F' ? 10_000 : -10_000;
  }
  if (state.status === 'draw') return 0;

  const geese = countGeese(state.board);
  const foxMoves = getFoxAllMoves(state.board);
  const foxJumpCount = foxMoves.filter((m) => m.captured).length;

  // Geese want more geese, fewer fox moves, and compact forward advance
  let gooseProgress = 0;
  for (let r = 0; r < GRID_SIZE; r += 1) {
    for (let c = 0; c < GRID_SIZE; c += 1) {
      if (isValidPoint(r, c) && state.board[r][c] === 'G') {
        gooseProgress += 6 - r;
      }
    }
  }

  // Positive = good for Fox; Negative = good for Geese
  return (13 - geese) * 140 + foxMoves.length * 16 + foxJumpCount * 22 - gooseProgress * 4;
}

function evaluateHeuristic(state, perspective) {
  const foxScore = evaluateFromFoxPerspective(state);
  return perspective === 'F' ? foxScore : -foxScore;
}

function orderActions(actions) {
  return actions.slice().sort((a, b) => {
    const scoreA = a.type === 'move' ? (a.captured ? 2 : 1) : 0;
    const scoreB = b.type === 'move' ? (b.captured ? 2 : 1) : 0;
    return scoreB - scoreA;
  });
}

function negamax(state, depth, alpha, beta, perspective) {
  if (state.status !== 'playing') {
    if (state.status === 'draw') return 0;
    return state.winner === perspective ? 10_000 + depth * 10 : -10_000 - depth * 10;
  }
  if (depth === 0) return evaluateHeuristic(state, perspective);

  const actions = orderActions(getLegalActions(state));
  if (actions.length === 0) return evaluateHeuristic(state, perspective);

  const opp = otherPlayer(perspective);
  let best = -Infinity;

  for (const action of actions) {
    const res = applyAction(state, action);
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

export function chooseAiAction(state, rng = createRng(1)) {
  const legal = getLegalActions(state);
  if (legal.length === 0) return null;
  if (legal.length === 1) return legal[0];

  if (state.difficulty === 'easy') {
    const jumps = legal.filter((a) => a.type === 'move' && a.captured);
    if (jumps.length > 0 && rng.next() < 0.7) return rng.pick(jumps);
    return rng.pick(legal);
  }

  const depth = state.difficulty === 'hard' ? 4 : 2;
  const perspective = state.currentPlayer;
  const opp = otherPlayer(perspective);
  const ordered = orderActions(legal);
  let bestScore = -Infinity;
  let bestActions = [];

  for (const action of ordered) {
    const res = applyAction(state, action);
    if (!res.ok) continue;
    const sameTurn = res.state.status === 'playing' && res.state.currentPlayer === perspective;
    const score = sameTurn
      ? negamax(res.state, depth - 1, -Infinity, Infinity, perspective)
      : -negamax(res.state, depth - 1, -Infinity, Infinity, opp);
    if (score > bestScore) {
      bestScore = score;
      bestActions = [action];
    } else if (score === bestScore) {
      bestActions.push(action);
    }
  }
  return rng.pick(bestActions);
}
