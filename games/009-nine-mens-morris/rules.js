import { createRng } from '../../shared/js/rng.js';

export const NODE_COUNT = 24;
export const STONES_PER_PLAYER = 9;
export const QUIET_DRAW_LIMIT = 50;
export const VALID_MODES = Object.freeze(['computer', 'local-two-player']);
export const VALID_DIFFICULTIES = Object.freeze(['easy', 'medium', 'hard']);

// [row, col] on a 0..6 grid
export const NODE_COORDS = Object.freeze([
  // Outer ring (0..7)
  [0, 0], [0, 3], [0, 6], [3, 6], [6, 6], [6, 3], [6, 0], [3, 0],
  // Middle ring (8..15)
  [1, 1], [1, 3], [1, 5], [3, 5], [5, 5], [5, 3], [5, 1], [3, 1],
  // Inner ring (16..23)
  [2, 2], [2, 3], [2, 4], [3, 4], [4, 4], [4, 3], [4, 2], [3, 2],
]);

export const MILLS = Object.freeze([
  // Outer
  [0, 1, 2], [2, 3, 4], [4, 5, 6], [6, 7, 0],
  // Middle
  [8, 9, 10], [10, 11, 12], [12, 13, 14], [14, 15, 8],
  // Inner
  [16, 17, 18], [18, 19, 20], [20, 21, 22], [22, 23, 16],
  // Cross spokes
  [1, 9, 17], [3, 11, 19], [5, 13, 21], [7, 15, 23],
]);

export const ADJACENCY = Object.freeze([
  [1, 7],           // 0
  [0, 2, 9],        // 1
  [1, 3],           // 2
  [2, 4, 11],       // 3
  [3, 5],           // 4
  [4, 6, 13],       // 5
  [5, 7],           // 6
  [6, 0, 15],       // 7
  [9, 15],          // 8
  [8, 10, 1, 17],   // 9
  [9, 11],          // 10
  [10, 12, 3, 19],  // 11
  [11, 13],         // 12
  [12, 14, 5, 21],  // 13
  [13, 15],         // 14
  [14, 8, 7, 23],   // 15
  [17, 23],         // 16
  [16, 18, 9],      // 17
  [17, 19],         // 18
  [18, 20, 11],     // 19
  [19, 21],         // 20
  [20, 22, 13],     // 21
  [21, 23],         // 22
  [22, 16, 15],     // 23
]);

const MILLS_BY_NODE = Array.from({ length: NODE_COUNT }, (_, idx) =>
  MILLS.filter((m) => m.includes(idx)),
);

export function otherPlayer(player) {
  return player === 'B' ? 'W' : 'B';
}

export function countStonesOnBoard(board, player) {
  let count = 0;
  for (let i = 0; i < NODE_COUNT; i += 1) {
    if (board[i] === player) count += 1;
  }
  return count;
}

export function getPlayerPhase(state, player = state.currentPlayer) {
  if (state.unplaced[player] > 0) return 'placing';
  const onBoard = countStonesOnBoard(state.board, player);
  return onBoard === 3 ? 'flying' : 'moving';
}

export function isInMill(board, index, player = board[index]) {
  if (!player || board[index] !== player) return false;
  return MILLS_BY_NODE[index].some(
    ([a, b, c]) => board[a] === player && board[b] === player && board[c] === player,
  );
}

export function getRemovableTargets(board, opponent) {
  const nonMill = [];
  const allOpp = [];
  for (let i = 0; i < NODE_COUNT; i += 1) {
    if (board[i] !== opponent) continue;
    allOpp.push(i);
    if (!isInMill(board, i, opponent)) {
      nonMill.push(i);
    }
  }
  return nonMill.length > 0 ? nonMill : allOpp;
}

function encodePos(board, currentPlayer, unplaced) {
  return `${currentPlayer}:${unplaced.B},${unplaced.W}:${board.map((c) => c || '.').join('')}`;
}

export function getLegalActions(state) {
  if (!state || state.status !== 'playing') return [];

  if (state.pendingCapture) {
    const opp = otherPlayer(state.currentPlayer);
    return getRemovableTargets(state.board, opp).map((target) => ({ type: 'capture', target }));
  }

  const player = state.currentPlayer;
  const phase = getPlayerPhase(state, player);

  if (phase === 'placing') {
    const actions = [];
    for (let i = 0; i < NODE_COUNT; i += 1) {
      if (state.board[i] === null) actions.push({ type: 'place', to: i });
    }
    return actions;
  }

  const actions = [];
  if (phase === 'flying') {
    const empty = [];
    for (let i = 0; i < NODE_COUNT; i += 1) {
      if (state.board[i] === null) empty.push(i);
    }
    for (let from = 0; from < NODE_COUNT; from += 1) {
      if (state.board[from] !== player) continue;
      for (const to of empty) {
        actions.push({ type: 'move', from, to });
      }
    }
    return actions;
  }

  // Moving phase: adjacent empty only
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

function evaluateEndOfTurn(state) {
  const nextPlayer = state.currentPlayer;
  const opp = otherPlayer(nextPlayer);

  // Check reduction or immobilization when nextPlayer has finished placing
  if (state.unplaced[nextPlayer] === 0) {
    const onBoard = countStonesOnBoard(state.board, nextPlayer);
    if (onBoard < 3) {
      return { ...state, status: 'won', winner: opp, drawReason: null };
    }
    const nextActions = getLegalActions({ ...state, status: 'playing', pendingCapture: false });
    if (nextActions.length === 0) {
      return { ...state, status: 'won', winner: opp, drawReason: null };
    }
  }

  if (state.quietMoves >= QUIET_DRAW_LIMIT) {
    return { ...state, status: 'draw', winner: null, drawReason: 'fifty_move' };
  }
  const key = encodePos(state.board, state.currentPlayer, state.unplaced);
  if ((state.positionCounts[key] || 0) >= 3) {
    return { ...state, status: 'draw', winner: null, drawReason: 'repetition' };
  }
  return state;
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

  const base = {
    board: boardCopy,
    unplaced,
    currentPlayer,
    pendingCapture: Boolean(options.pendingCapture),
    status: 'playing',
    winner: null,
    drawReason: null,
    quietMoves: options.quietMoves ?? 0,
    positionCounts: { [key]: 1 },
    lastAction: null,
    moveCount: options.moveCount ?? 0,
    mode,
    difficulty,
    humanSymbol,
  };
  return base.pendingCapture ? base : evaluateEndOfTurn(base);
}

export function createInitialState(options = {}) {
  return createCustomState(Array(NODE_COUNT).fill(null), {
    ...options,
    currentPlayer: options.startingPlayer === 'W' ? 'W' : 'B',
    unplaced: { B: STONES_PER_PLAYER, W: STONES_PER_PLAYER },
  });
}

export function applyAction(state, action) {
  if (!state || state.status !== 'playing') {
    return { ok: false, state, reason: 'game_over' };
  }
  if (!action || typeof action !== 'object') {
    return { ok: false, state, reason: 'invalid_action' };
  }

  const player = state.currentPlayer;
  const opp = otherPlayer(player);

  if (state.pendingCapture) {
    if (action.type !== 'capture') {
      return { ok: false, state, reason: 'capture_required' };
    }
    const removable = getRemovableTargets(state.board, opp);
    if (!removable.includes(action.target)) {
      return { ok: false, state, reason: 'invalid_capture_target' };
    }

    const nextBoard = state.board.slice();
    nextBoard[action.target] = null;
    const nextPlayer = opp;
    const key = encodePos(nextBoard, nextPlayer, state.unplaced);
    const nextCounts = {
      ...state.positionCounts,
      [key]: (state.positionCounts[key] || 0) + 1,
    };

    const nextState = evaluateEndOfTurn({
      ...state,
      board: nextBoard,
      currentPlayer: nextPlayer,
      pendingCapture: false,
      quietMoves: 0,
      positionCounts: nextCounts,
      lastAction: { type: 'capture', target: action.target, player },
      moveCount: state.moveCount + 1,
    });
    return { ok: true, state: nextState };
  }

  const phase = getPlayerPhase(state, player);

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

    const nextBoard = state.board.slice();
    nextBoard[action.to] = player;
    const nextUnplaced = { ...state.unplaced, [player]: state.unplaced[player] - 1 };
    const formedMill = isInMill(nextBoard, action.to, player);
    const canCapture = formedMill && countStonesOnBoard(nextBoard, opp) > 0;

    if (canCapture) {
      return {
        ok: true,
        state: {
          ...state,
          board: nextBoard,
          unplaced: nextUnplaced,
          pendingCapture: true,
          quietMoves: 0,
          lastAction: { type: 'place', to: action.to, player },
          moveCount: state.moveCount + 1,
        },
      };
    }

    const nextPlayer = opp;
    const key = encodePos(nextBoard, nextPlayer, nextUnplaced);
    const nextCounts = {
      ...state.positionCounts,
      [key]: (state.positionCounts[key] || 0) + 1,
    };
    const nextState = evaluateEndOfTurn({
      ...state,
      board: nextBoard,
      unplaced: nextUnplaced,
      currentPlayer: nextPlayer,
      pendingCapture: false,
      quietMoves: 0,
      positionCounts: nextCounts,
      lastAction: { type: 'place', to: action.to, player },
      moveCount: state.moveCount + 1,
    });
    return { ok: true, state: nextState };
  }

  if (action.type === 'move') {
    if (phase === 'placing') {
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
    if (phase === 'moving' && !ADJACENCY[from].includes(to)) {
      return { ok: false, state, reason: 'not_adjacent' };
    }

    const nextBoard = state.board.slice();
    nextBoard[from] = null;
    nextBoard[to] = player;
    const formedMill = isInMill(nextBoard, to, player);
    const canCapture = formedMill && countStonesOnBoard(nextBoard, opp) > 0;

    if (canCapture) {
      return {
        ok: true,
        state: {
          ...state,
          board: nextBoard,
          pendingCapture: true,
          quietMoves: 0,
          lastAction: { type: 'move', from, to, player },
          moveCount: state.moveCount + 1,
        },
      };
    }

    const nextPlayer = opp;
    const key = encodePos(nextBoard, nextPlayer, state.unplaced);
    const nextCounts = {
      ...state.positionCounts,
      [key]: (state.positionCounts[key] || 0) + 1,
    };
    const nextState = evaluateEndOfTurn({
      ...state,
      board: nextBoard,
      currentPlayer: nextPlayer,
      pendingCapture: false,
      quietMoves: state.quietMoves + 1,
      positionCounts: nextCounts,
      lastAction: { type: 'move', from, to, player },
      moveCount: state.moveCount + 1,
    });
    return { ok: true, state: nextState };
  }

  return { ok: false, state, reason: 'invalid_action' };
}

function getCompleteTurns(state) {
  const actions = getLegalActions(state);
  const turns = [];
  for (const act of actions) {
    const r1 = applyAction(state, act);
    if (!r1.ok) continue;
    if (r1.state.status === 'playing' && r1.state.pendingCapture) {
      const caps = getLegalActions(r1.state);
      for (const cap of caps) {
        const r2 = applyAction(r1.state, cap);
        if (r2.ok) {
          turns.push({ actions: [act, cap], endState: r2.state });
        }
      }
    } else {
      turns.push({ actions: [act], endState: r1.state });
    }
  }
  return turns;
}

function evaluateHeuristic(state, perspective) {
  if (state.status === 'won') {
    return state.winner === perspective ? 100_000 : -100_000;
  }
  if (state.status === 'draw') return 0;

  const opp = otherPlayer(perspective);
  const ownTotal = countStonesOnBoard(state.board, perspective) + state.unplaced[perspective];
  const oppTotal = countStonesOnBoard(state.board, opp) + state.unplaced[opp];

  let ownMills = 0;
  let oppMills = 0;
  let ownTwos = 0;
  let oppTwos = 0;
  for (const [a, b, c] of MILLS) {
    const cells = [state.board[a], state.board[b], state.board[c]];
    const o = cells.filter((x) => x === perspective).length;
    const e = cells.filter((x) => x === opp).length;
    if (o === 3) ownMills += 1;
    else if (e === 3) oppMills += 1;
    else if (o === 2 && e === 0) ownTwos += 1;
    else if (e === 2 && o === 0) oppTwos += 1;
  }

  let ownDegree = 0;
  let oppDegree = 0;
  for (let i = 0; i < NODE_COUNT; i += 1) {
    if (state.board[i] === perspective) {
      ownDegree += ADJACENCY[i].filter((n) => state.board[n] === null).length;
    } else if (state.board[i] === opp) {
      oppDegree += ADJACENCY[i].filter((n) => state.board[n] === null).length;
    }
  }

  return (
    (ownTotal - oppTotal) * 140 +
    (ownMills - oppMills) * 65 +
    (ownTwos - oppTwos) * 28 +
    (ownDegree - oppDegree) * 6
  );
}

function negamax(state, depth, alpha, beta) {
  if (state.status !== 'playing') {
    if (state.status === 'draw') return 0;
    return state.winner === state.currentPlayer ? 100_000 + depth : -100_000 - depth;
  }
  if (depth === 0) return evaluateHeuristic(state, state.currentPlayer);

  const turns = getCompleteTurns(state);
  if (turns.length === 0) return -100_000 - depth;

  // Keep branching bounded during flying phase
  const ordered =
    turns.length > 24
      ? turns
          .map((t) => ({ t, h: evaluateHeuristic(t.endState, state.currentPlayer) }))
          .sort((a, b) => b.h - a.h)
          .slice(0, 18)
          .map((x) => x.t)
      : turns;

  let best = -Infinity;
  for (const turn of ordered) {
    const score = -negamax(turn.endState, depth - 1, -beta, -alpha);
    if (score > best) best = score;
    if (best > alpha) alpha = best;
    if (alpha >= beta) break;
  }
  return best;
}

export function chooseAiTurn(state, rng = createRng(1)) {
  const turns = getCompleteTurns(state);
  if (turns.length === 0) return null;

  if (state.difficulty === 'easy') {
    const captures = turns.filter((t) => t.actions.length === 2);
    if (captures.length > 0 && rng.next() < 0.5) return rng.pick(captures).actions;
    return rng.pick(turns).actions;
  }

  const depth = state.difficulty === 'hard' ? 3 : 1;
  let bestScore = -Infinity;
  let bestTurns = [];

  for (const turn of turns) {
    const score =
      depth === 1
        ? evaluateHeuristic(turn.endState, state.currentPlayer)
        : -negamax(turn.endState, depth - 1, -Infinity, Infinity);
    if (score > bestScore) {
      bestScore = score;
      bestTurns = [turn.actions];
    } else if (score === bestScore) {
      bestTurns.push(turn.actions);
    }
  }
  return rng.pick(bestTurns);
}
