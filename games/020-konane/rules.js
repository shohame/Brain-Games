import { createRng } from '../../shared/js/rng.js';

export const VALID_SIZES = Object.freeze([6, 8, 10]);
export const VALID_MODES = Object.freeze(['computer', 'local-two-player']);
export const VALID_DIFFICULTIES = Object.freeze(['easy', 'medium', 'hard']);

const ORTHO_DIRS = Object.freeze([
  [-1, 0],
  [1, 0],
  [0, -1],
  [0, 1],
]);

export function otherPlayer(player) {
  return player === 'B' ? 'W' : 'B';
}

function inBounds(size, r, c) {
  return r >= 0 && r < size && c >= 0 && c < size;
}

function cloneBoard(board) {
  return board.map((row) => row.slice());
}

export function countStones(board) {
  let B = 0;
  let W = 0;
  for (let r = 0; r < board.length; r += 1) {
    for (let c = 0; c < board[r].length; c += 1) {
      if (board[r][c] === 'B') B += 1;
      else if (board[r][c] === 'W') W += 1;
    }
  }
  return { B, W };
}

export function getLegalActions(state) {
  if (!state || state.status !== 'playing') return [];
  const { size, board, phase, currentPlayer, firstRemoved } = state;

  if (phase === 'remove_black') {
    const mid = size / 2;
    const candidates = [
      [mid - 1, mid - 1],
      [mid, mid],
      [0, 0],
      [size - 1, size - 1],
    ];
    return candidates
      .filter(([r, c]) => board[r][c] === 'B')
      .map(([r, c]) => ({ type: 'remove', pos: [r, c] }));
  }

  if (phase === 'remove_white') {
    if (!firstRemoved) return [];
    const [fr, fc] = firstRemoved;
    const actions = [];
    for (const [dr, dc] of ORTHO_DIRS) {
      const nr = fr + dr;
      const nc = fc + dc;
      if (inBounds(size, nr, nc) && board[nr][nc] === 'W') {
        actions.push({ type: 'remove', pos: [nr, nc] });
      }
    }
    return actions;
  }

  // Main play phase: straight-line orthogonal single or multi-stone jumps
  const opp = otherPlayer(currentPlayer);
  const actions = [];

  for (let r = 0; r < size; r += 1) {
    for (let c = 0; c < size; c += 1) {
      if (board[r][c] !== currentPlayer) continue;
      for (const [dr, dc] of ORTHO_DIRS) {
        const captured = [];
        let curR = r;
        let curC = c;
        while (true) {
          const midR = curR + dr;
          const midC = curC + dc;
          const landR = curR + dr * 2;
          const landC = curC + dc * 2;
          if (!inBounds(size, landR, landC)) break;
          if (board[midR][midC] !== opp || board[landR][landC] !== null) break;
          captured.push([midR, midC]);
          actions.push({
            type: 'jump',
            from: [r, c],
            to: [landR, landC],
            captured: captured.map((p) => [...p]),
          });
          curR = landR;
          curC = landC;
        }
      }
    }
  }
  return actions;
}

function finalizeTurnStart(state) {
  if (state.phase !== 'play') return state;
  const legal = getLegalActions({ ...state, status: 'playing' });
  if (legal.length === 0) {
    return {
      ...state,
      status: 'won',
      winner: otherPlayer(state.currentPlayer),
    };
  }
  return state;
}

export function createCustomState(board, options = {}) {
  const size = board.length;
  const mode = VALID_MODES.includes(options.mode) ? options.mode : 'computer';
  const difficulty = VALID_DIFFICULTIES.includes(options.difficulty) ? options.difficulty : 'medium';
  const phase = options.phase || 'play';
  const currentPlayer = options.currentPlayer === 'W' ? 'W' : 'B';
  const humanSymbol = options.humanSymbol === 'W' ? 'W' : 'B';

  const base = {
    size,
    board: cloneBoard(board),
    phase,
    firstRemoved: options.firstRemoved ? [...options.firstRemoved] : null,
    currentPlayer,
    status: 'playing',
    winner: null,
    lastAction: null,
    moveCount: options.moveCount ?? 0,
    mode,
    difficulty,
    humanSymbol,
  };
  return finalizeTurnStart(base);
}

export function createInitialState(options = {}) {
  const size = VALID_SIZES.includes(options.size) ? options.size : 6;
  const board = Array.from({ length: size }, (_, r) =>
    Array.from({ length: size }, (__, c) => ((r + c) % 2 === 0 ? 'B' : 'W')),
  );
  return createCustomState(board, {
    ...options,
    phase: 'remove_black',
    firstRemoved: null,
    currentPlayer: 'B',
  });
}

function sameAction(a, b) {
  if (!a || !b || a.type !== b.type) return false;
  if (a.type === 'remove') {
    return a.pos && b.pos && a.pos[0] === b.pos[0] && a.pos[1] === b.pos[1];
  }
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

  const nextBoard = cloneBoard(state.board);
  const player = state.currentPlayer;

  if (matched.type === 'remove') {
    const [r, c] = matched.pos;
    nextBoard[r][c] = null;
    if (state.phase === 'remove_black') {
      return {
        ok: true,
        action: matched,
        state: {
          ...state,
          board: nextBoard,
          phase: 'remove_white',
          firstRemoved: [r, c],
          currentPlayer: 'W',
          lastAction: { type: 'remove', player, pos: [r, c] },
          moveCount: state.moveCount + 1,
        },
      };
    }

    // phase === 'remove_white' -> begin play phase with Black moving first
    return {
      ok: true,
      action: matched,
      state: finalizeTurnStart({
        ...state,
        board: nextBoard,
        phase: 'play',
        currentPlayer: 'B',
        lastAction: { type: 'remove', player, pos: [r, c] },
        moveCount: state.moveCount + 1,
      }),
    };
  }

  // Jump move
  const [fr, fc] = matched.from;
  const [tr, tc] = matched.to;
  nextBoard[tr][tc] = player;
  nextBoard[fr][fc] = null;
  for (const [cr, cc] of matched.captured) {
    nextBoard[cr][cc] = null;
  }

  const candidate = {
    ...state,
    board: nextBoard,
    currentPlayer: otherPlayer(player),
    lastAction: {
      type: 'jump',
      player,
      from: [fr, fc],
      to: [tr, tc],
      captured: matched.captured.map((p) => [...p]),
    },
    moveCount: state.moveCount + 1,
  };

  return {
    ok: true,
    action: matched,
    state: finalizeTurnStart(candidate),
  };
}

function countMobility(board, size, player) {
  const opp = otherPlayer(player);
  let moves = 0;
  for (let r = 0; r < size; r += 1) {
    for (let c = 0; c < size; c += 1) {
      if (board[r][c] !== player) continue;
      for (const [dr, dc] of ORTHO_DIRS) {
        let curR = r;
        let curC = c;
        while (true) {
          const midR = curR + dr;
          const midC = curC + dc;
          const landR = curR + dr * 2;
          const landC = curC + dc * 2;
          if (!inBounds(size, landR, landC)) break;
          if (board[midR][midC] !== opp || board[landR][landC] !== null) break;
          moves += 1;
          curR = landR;
          curC = landC;
        }
      }
    }
  }
  return moves;
}

function evaluateHeuristic(state, perspective) {
  if (state.status === 'won') {
    return state.winner === perspective ? 10_000 : -10_000;
  }
  const opp = otherPlayer(perspective);
  const myMob = countMobility(state.board, state.size, perspective);
  const oppMob = countMobility(state.board, state.size, opp);
  const counts = countStones(state.board);
  return (myMob - oppMob) * 35 + (counts[perspective] - counts[opp]) * 6;
}

function negamax(state, depth, alpha, beta, perspective) {
  if (state.status !== 'playing') {
    return state.winner === perspective ? 10_000 + depth * 10 : -10_000 - depth * 10;
  }
  if (depth === 0) return evaluateHeuristic(state, perspective);

  const actions = getLegalActions(state);
  if (actions.length === 0) return -10_000 - depth * 10;

  const opp = otherPlayer(perspective);
  let best = -Infinity;

  for (const action of actions) {
    const res = applyAction(state, action);
    if (!res.ok) continue;
    const score = -negamax(res.state, depth - 1, -beta, -alpha, opp);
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
    return rng.pick(legal);
  }

  // On large 10x10 opening/midgame, cap depth slightly when branching is wide
  const baseDepth = state.difficulty === 'hard' ? (state.size >= 10 && legal.length > 18 ? 3 : 4) : 2;
  const opp = otherPlayer(state.currentPlayer);
  let bestScore = -Infinity;
  let bestActions = [];

  for (const action of legal) {
    const res = applyAction(state, action);
    if (!res.ok) continue;
    const score = -negamax(res.state, baseDepth - 1, -Infinity, Infinity, opp);
    if (score > bestScore) {
      bestScore = score;
      bestActions = [action];
    } else if (score === bestScore) {
      bestActions.push(action);
    }
  }
  return rng.pick(bestActions);
}
