import { createRng } from '../../shared/js/rng.js';

export const NODE_COUNT = 9;
export const STONES_PER_PLAYER = 3;
export const MOVE_DRAW_LIMIT = 50;
export const VALID_MODES = Object.freeze(['computer', 'local-two-player']);
export const VALID_DIFFICULTIES = Object.freeze(['easy', 'medium', 'hard']);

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

// Orthogonal edges + center diagonals
export const ADJACENCY = Object.freeze([
  [1, 3, 4],                // 0
  [0, 2, 4],                // 1
  [1, 5, 4],                // 2
  [0, 6, 4],                // 3
  [0, 1, 2, 3, 5, 6, 7, 8], // 4 (center)
  [2, 8, 4],                // 5
  [3, 7, 4],                // 6
  [6, 8, 4],                // 7
  [5, 7, 4],                // 8
]);

export function otherPlayer(player) {
  return player === 'B' ? 'W' : 'B';
}

export function getPhase(state, player = state.currentPlayer) {
  return state.unplaced[player] > 0 ? 'placing' : 'moving';
}

export function findWinningLine(board, player) {
  for (const line of WIN_LINES) {
    const [a, b, c] = line;
    if (board[a] === player && board[b] === player && board[c] === player) {
      return [...line];
    }
  }
  return null;
}

function encodePos(board, currentPlayer, unplaced) {
  return `${currentPlayer}:${unplaced.B},${unplaced.W}:${board.map((c) => c || '.').join('')}`;
}

export function createCustomState(board, options = {}) {
  const mode = VALID_MODES.includes(options.mode) ? options.mode : 'computer';
  const difficulty = VALID_DIFFICULTIES.includes(options.difficulty) ? options.difficulty : 'medium';
  const currentPlayer = options.currentPlayer === 'W' ? 'W' : 'B';
  const humanSymbol = options.humanSymbol === 'W' ? 'W' : 'B';
  const unplaced = {
    B: options.unplaced?.B ?? 0,
    W: options.unplaced?.W ?? 0,
  };
  const boardCopy = board.slice();
  const key = encodePos(boardCopy, currentPlayer, unplaced);

  const bWin = findWinningLine(boardCopy, 'B');
  const wWin = findWinningLine(boardCopy, 'W');

  let status = 'playing';
  let winner = null;
  let winningLine = null;
  if (bWin) {
    status = 'won';
    winner = 'B';
    winningLine = bWin;
  } else if (wWin) {
    status = 'won';
    winner = 'W';
    winningLine = wWin;
  }

  return {
    board: boardCopy,
    unplaced,
    currentPlayer,
    status,
    winner,
    winningLine,
    drawReason: null,
    slidePlies: options.slidePlies ?? 0,
    positionCounts: { [key]: 1 },
    moveCount: options.moveCount ?? 0,
    lastAction: null,
    mode,
    difficulty,
    humanSymbol,
  };
}

export function createInitialState(options = {}) {
  return createCustomState(Array(NODE_COUNT).fill(null), {
    ...options,
    currentPlayer: options.startingPlayer === 'W' ? 'W' : 'B',
    unplaced: { B: STONES_PER_PLAYER, W: STONES_PER_PLAYER },
  });
}

export function getLegalActions(state) {
  if (!state || state.status !== 'playing') return [];
  const player = state.currentPlayer;
  if (getPhase(state, player) === 'placing') {
    const actions = [];
    for (let i = 0; i < NODE_COUNT; i += 1) {
      if (state.board[i] === null) actions.push({ type: 'place', to: i });
    }
    return actions;
  }

  const actions = [];
  for (let from = 0; from < NODE_COUNT; from += 1) {
    if (state.board[from] !== player) continue;
    for (const to of ADJACENCY[from]) {
      if (state.board[to] === null) {
        actions.push({ type: 'move', from, to });
      }
    }
  }
  return actions;
}

export function applyAction(state, action) {
  if (!state || state.status !== 'playing') {
    return { ok: false, state, reason: 'game_over' };
  }
  if (!action || typeof action !== 'object') {
    return { ok: false, state, reason: 'invalid_action' };
  }

  const player = state.currentPlayer;
  const phase = getPhase(state, player);
  const nextBoard = state.board.slice();
  let nextUnplaced = state.unplaced;
  let nextSlidePlies = state.slidePlies;
  let lastAction = null;

  if (action.type === 'place') {
    if (phase !== 'placing') {
      return { ok: false, state, reason: 'not_placing_phase' };
    }
    if (!Number.isInteger(action.to) || action.to < 0 || action.to >= NODE_COUNT) {
      return { ok: false, state, reason: 'out_of_bounds' };
    }
    if (state.board[action.to] !== null) {
      return { ok: false, state, reason: 'node_occupied' };
    }
    nextBoard[action.to] = player;
    nextUnplaced = { ...state.unplaced, [player]: state.unplaced[player] - 1 };
    lastAction = { type: 'place', to: action.to, player };
  } else if (action.type === 'move') {
    if (phase !== 'moving') {
      return { ok: false, state, reason: 'must_place_first' };
    }
    const { from, to } = action;
    if (
      !Number.isInteger(from) ||
      !Number.isInteger(to) ||
      from < 0 ||
      from >= NODE_COUNT ||
      to < 0 ||
      to >= NODE_COUNT
    ) {
      return { ok: false, state, reason: 'out_of_bounds' };
    }
    if (state.board[from] !== player || state.board[to] !== null) {
      return { ok: false, state, reason: 'illegal_move' };
    }
    if (!ADJACENCY[from].includes(to)) {
      return { ok: false, state, reason: 'not_adjacent' };
    }
    nextBoard[from] = null;
    nextBoard[to] = player;
    nextSlidePlies = state.slidePlies + 1;
    lastAction = { type: 'move', from, to, player };
  } else {
    return { ok: false, state, reason: 'invalid_action' };
  }

  const winningLine = findWinningLine(nextBoard, player);
  const nextPlayer = otherPlayer(player);
  const key = encodePos(nextBoard, nextPlayer, nextUnplaced);
  const nextCounts = {
    ...state.positionCounts,
    [key]: (state.positionCounts[key] || 0) + 1,
  };

  let status = 'playing';
  let winner = null;
  let drawReason = null;

  if (winningLine) {
    status = 'won';
    winner = player;
  } else if (nextCounts[key] >= 3) {
    status = 'draw';
    drawReason = 'repetition';
  } else if (nextSlidePlies >= MOVE_DRAW_LIMIT) {
    status = 'draw';
    drawReason = 'move_limit';
  }

  const nextState = {
    ...state,
    board: nextBoard,
    unplaced: nextUnplaced,
    currentPlayer: status === 'playing' ? nextPlayer : player,
    status,
    winner,
    winningLine,
    drawReason,
    slidePlies: nextSlidePlies,
    positionCounts: nextCounts,
    moveCount: state.moveCount + 1,
    lastAction,
  };

  if (nextState.status === 'playing' && getLegalActions(nextState).length === 0) {
    nextState.status = 'won';
    nextState.winner = player;
  }

  return { ok: true, state: nextState };
}

function evaluateHeuristic(state, perspective) {
  if (state.status === 'won') {
    return state.winner === perspective ? 10_000 : -10_000;
  }
  if (state.status === 'draw') return 0;

  const opp = otherPlayer(perspective);
  let score = 0;

  if (state.board[4] === perspective) score += 25;
  else if (state.board[4] === opp) score -= 25;

  for (const [a, b, c] of WIN_LINES) {
    const cells = [state.board[a], state.board[b], state.board[c]];
    const own = cells.filter((x) => x === perspective).length;
    const foe = cells.filter((x) => x === opp).length;
    if (own === 2 && foe === 0) score += 35;
    else if (foe === 2 && own === 0) score -= 38;
  }
  return score;
}

function negamax(state, depth, alpha, beta, perspective) {
  if (state.status !== 'playing') {
    if (state.status === 'draw') return 0;
    return state.winner === perspective ? 10_000 + depth * 10 : -10_000 - depth * 10;
  }
  if (depth === 0) return evaluateHeuristic(state, perspective);

  const actions = getLegalActions(state);
  if (actions.length === 0) return -10_000 - depth * 10;

  const opp = otherPlayer(perspective);
  let best = -Infinity;
  for (const act of actions) {
    const res = applyAction(state, act);
    if (!res.ok) continue;
    const score = -negamax(res.state, depth - 1, -beta, -alpha, opp);
    if (score > best) best = score;
    if (best > alpha) alpha = best;
    if (alpha >= beta) break;
  }
  return best;
}

export function chooseAiAction(state, rng = createRng(1)) {
  const actions = getLegalActions(state);
  if (actions.length === 0) return null;

  if (state.difficulty === 'easy') {
    for (const act of actions) {
      const res = applyAction(state, act);
      if (res.ok && res.state.status === 'won' && rng.next() < 0.45) return act;
    }
    return rng.pick(actions);
  }

  const depth = state.difficulty === 'hard' ? 6 : 2;
  const opp = otherPlayer(state.currentPlayer);
  let bestScore = -Infinity;
  let bestActions = [];

  for (const act of actions) {
    const res = applyAction(state, act);
    if (!res.ok) continue;
    const score = -negamax(res.state, depth - 1, -Infinity, Infinity, opp);
    if (score > bestScore) {
      bestScore = score;
      bestActions = [act];
    } else if (score === bestScore) {
      bestActions.push(act);
    }
  }
  return rng.pick(bestActions);
}
