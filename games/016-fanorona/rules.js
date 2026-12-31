import { createRng } from '../../shared/js/rng.js';

export const ROWS = 5;
export const VARIANT_COLS = Object.freeze({ dimy: 5, tsivy: 9 });
export const VALID_VARIANTS = Object.freeze(['dimy', 'tsivy']);
export const VALID_MODES = Object.freeze(['computer', 'local-two-player']);
export const VALID_DIFFICULTIES = Object.freeze(['easy', 'medium', 'hard']);
export const MAX_NO_CAPTURE_PLIES = 60;

export function otherPlayer(player) {
  return player === 'W' ? 'B' : 'W';
}

export function isStrongNode(r, c) {
  return (r + c) % 2 === 0;
}

export function posKey(r, c) {
  return `${r},${c}`;
}

export function inBounds(rows, cols, r, c) {
  return r >= 0 && r < rows && c >= 0 && c < cols;
}

export function getNeighbors(rows, cols, r, c) {
  const dirs = [
    [-1, 0],
    [1, 0],
    [0, -1],
    [0, 1],
  ];
  if (isStrongNode(r, c)) {
    dirs.push([-1, -1], [-1, 1], [1, -1], [1, 1]);
  }
  const out = [];
  for (const [dr, dc] of dirs) {
    const nr = r + dr;
    const nc = c + dc;
    if (inBounds(rows, cols, nr, nc)) {
      out.push([nr, nc, dr, dc]);
    }
  }
  return out;
}

export function countPieces(board) {
  let W = 0;
  let B = 0;
  for (let r = 0; r < board.length; r += 1) {
    for (let c = 0; c < board[r].length; c += 1) {
      if (board[r][c] === 'W') W += 1;
      else if (board[r][c] === 'B') B += 1;
    }
  }
  return { W, B };
}

function cloneBoard(board) {
  return board.map((row) => row.slice());
}

function encodePosition(board, currentPlayer) {
  return `${currentPlayer}:${board.map((row) => row.map((v) => v || '.').join('')).join('/')}`;
}

function collectLineCaptures(board, rows, cols, startR, startC, dr, dc, opp) {
  const captured = [];
  let r = startR;
  let c = startC;
  while (inBounds(rows, cols, r, c) && board[r][c] === opp) {
    captured.push([r, c]);
    r += dr;
    c += dc;
  }
  return captured;
}

function getCapturesForStep(board, rows, cols, fromR, fromC, toR, toC, player) {
  const dr = toR - fromR;
  const dc = toC - fromC;
  const opp = otherPlayer(player);
  const approach = collectLineCaptures(board, rows, cols, toR + dr, toC + dc, dr, dc, opp);
  const withdrawal = collectLineCaptures(board, rows, cols, fromR - dr, fromC - dc, -dr, -dc, opp);
  return { approach, withdrawal };
}

export function getLegalActions(state) {
  if (!state || state.status !== 'playing') return [];
  const { board, rows, cols, currentPlayer, chain } = state;

  // Mid-chain: only capturing continuations from chain.pos, respecting visited & direction constraints, plus end_turn
  if (chain) {
    const [r, c] = chain.pos;
    const visitedSet = new Set(chain.visited);
    const [lastDr, lastDc] = chain.lastDir;
    const actions = [];

    for (const [nr, nc, dr, dc] of getNeighbors(rows, cols, r, c)) {
      if (board[nr][nc] !== null) continue;
      if (visitedSet.has(posKey(nr, nc))) continue;
      if (dr === lastDr && dc === lastDc) continue;

      const { approach, withdrawal } = getCapturesForStep(board, rows, cols, r, c, nr, nc, currentPlayer);
      if (approach.length > 0) {
        actions.push({ type: 'move', from: [r, c], to: [nr, nc], captureType: 'approach', captured: approach });
      }
      if (withdrawal.length > 0) {
        actions.push({ type: 'move', from: [r, c], to: [nr, nc], captureType: 'withdrawal', captured: withdrawal });
      }
    }

    actions.push({ type: 'end_turn' });
    return actions;
  }

  // Turn start: mandatory capture if any capture exists; else non-capturing paika moves
  const captures = [];
  const paikas = [];

  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      if (board[r][c] !== currentPlayer) continue;
      for (const [nr, nc] of getNeighbors(rows, cols, r, c)) {
        if (board[nr][nc] !== null) continue;
        const { approach, withdrawal } = getCapturesForStep(board, rows, cols, r, c, nr, nc, currentPlayer);
        if (approach.length > 0) {
          captures.push({ type: 'move', from: [r, c], to: [nr, nc], captureType: 'approach', captured: approach });
        }
        if (withdrawal.length > 0) {
          captures.push({ type: 'move', from: [r, c], to: [nr, nc], captureType: 'withdrawal', captured: withdrawal });
        }
        if (approach.length === 0 && withdrawal.length === 0) {
          paikas.push({ type: 'move', from: [r, c], to: [nr, nc], captureType: 'none', captured: [] });
        }
      }
    }
  }

  return captures.length > 0 ? captures : paikas;
}

function finalizeTurnStart(state) {
  const counts = countPieces(state.board);
  if (counts.B === 0) {
    return { ...state, status: 'won', winner: 'W', endReason: 'elimination', chain: null };
  }
  if (counts.W === 0) {
    return { ...state, status: 'won', winner: 'B', endReason: 'elimination', chain: null };
  }
  if (state.noCapturePlies >= MAX_NO_CAPTURE_PLIES) {
    return { ...state, status: 'draw', winner: null, endReason: 'draw_plies', chain: null };
  }
  const key = encodePosition(state.board, state.currentPlayer);
  if ((state.positionCounts[key] || 0) >= 3) {
    return { ...state, status: 'draw', winner: null, endReason: 'draw_repetition', chain: null };
  }

  const legal = getLegalActions({ ...state, status: 'playing', chain: null });
  if (legal.length === 0) {
    return {
      ...state,
      status: 'won',
      winner: otherPlayer(state.currentPlayer),
      endReason: 'immobilized',
      chain: null,
    };
  }
  return state;
}

export function createCustomState(board, options = {}) {
  const rows = board.length;
  const cols = board[0].length;
  const variant = cols === 9 ? 'tsivy' : 'dimy';
  const mode = VALID_MODES.includes(options.mode) ? options.mode : 'computer';
  const difficulty = VALID_DIFFICULTIES.includes(options.difficulty) ? options.difficulty : 'medium';
  const currentPlayer = options.currentPlayer === 'B' ? 'B' : 'W';
  const humanSymbol = options.humanSymbol === 'B' ? 'B' : 'W';
  const bCopy = cloneBoard(board);
  const key = encodePosition(bCopy, currentPlayer);

  const base = {
    variant,
    rows,
    cols,
    board: bCopy,
    currentPlayer,
    chain: options.chain ?? null,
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

  return base.chain ? base : finalizeTurnStart(base);
}

export function createInitialState(options = {}) {
  const variant = VALID_VARIANTS.includes(options.variant) ? options.variant : 'dimy';
  const cols = VARIANT_COLS[variant];
  const midR = Math.floor(ROWS / 2);
  const midC = Math.floor(cols / 2);
  const board = Array.from({ length: ROWS }, () => Array(cols).fill(null));

  for (let r = 0; r < ROWS; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      if (r < midR) {
        board[r][c] = 'B';
      } else if (r > midR) {
        board[r][c] = 'W';
      } else if (c < midC) {
        board[r][c] = c % 2 === 0 ? 'B' : 'W';
      } else if (c > midC) {
        board[r][c] = (c - midC) % 2 === 1 ? 'B' : 'W';
      }
    }
  }

  return createCustomState(board, {
    ...options,
    currentPlayer: options.startingPlayer === 'B' ? 'B' : 'W',
  });
}

function sameAction(a, b) {
  if (a.type !== b.type) return false;
  if (a.type === 'end_turn') return true;
  return (
    a.from &&
    b.from &&
    a.to &&
    b.to &&
    a.from[0] === b.from[0] &&
    a.from[1] === b.from[1] &&
    a.to[0] === b.to[0] &&
    a.to[1] === b.to[1] &&
    (a.captureType || 'none') === (b.captureType || 'none')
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
    const nextState = finalizeTurnStart({
      ...state,
      currentPlayer: opp,
      chain: null,
      positionCounts: nextCounts,
      lastAction: { type: 'end_turn', player },
    });
    return { ok: true, action: matched, state: nextState };
  }

  const nextBoard = cloneBoard(state.board);
  const [fr, fc] = matched.from;
  const [tr, tc] = matched.to;
  const dr = tr - fr;
  const dc = tc - fc;

  nextBoard[tr][tc] = player;
  nextBoard[fr][fc] = null;
  for (const [cr, cc] of matched.captured) {
    nextBoard[cr][cc] = null;
  }

  const lastAction = {
    type: 'move',
    player,
    from: [fr, fc],
    to: [tr, tc],
    captureType: matched.captureType,
    captured: matched.captured,
  };

  // Immediate win check if all opponent stones removed
  const counts = countPieces(nextBoard);
  if (counts[opp] === 0) {
    return {
      ok: true,
      action: matched,
      state: {
        ...state,
        board: nextBoard,
        chain: null,
        status: 'won',
        winner: player,
        endReason: 'elimination',
        noCapturePlies: 0,
        lastAction,
      },
    };
  }

  // If this move captured, check whether any further chain capture exists for this stone
  if (matched.captured.length > 0) {
    const visited = state.chain
      ? [...state.chain.visited, posKey(tr, tc)]
      : [posKey(fr, fc), posKey(tr, tc)];
    const candidateChain = { pos: [tr, tc], visited, lastDir: [dr, dc] };
    const probeState = {
      ...state,
      board: nextBoard,
      chain: candidateChain,
      noCapturePlies: 0,
      lastAction,
    };
    const followUps = getLegalActions(probeState).filter((a) => a.type === 'move');
    if (followUps.length > 0) {
      return { ok: true, action: matched, state: probeState };
    }

    // Chain ended automatically -> hand turn to opponent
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
        chain: null,
        noCapturePlies: 0,
        positionCounts: nextCounts,
        lastAction,
      }),
    };
  }

  // Non-capturing paika move -> hand turn to opponent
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
      chain: null,
      noCapturePlies: state.noCapturePlies + 1,
      positionCounts: nextCounts,
      lastAction,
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
  let score = (counts[perspective] - counts[opp]) * 100;

  // Favor strong intersections and central control
  const midR = Math.floor(state.rows / 2);
  const midC = Math.floor(state.cols / 2);
  for (let r = 0; r < state.rows; r += 1) {
    for (let c = 0; c < state.cols; c += 1) {
      const piece = state.board[r][c];
      if (!piece) continue;
      const bonus = (isStrongNode(r, c) ? 6 : 0) + (4 - Math.abs(r - midR) - Math.abs(c - midC) * 0.5);
      score += piece === perspective ? bonus : -bonus;
    }
  }
  return score;
}

function orderActions(actions) {
  return actions.slice().sort((a, b) => {
    const capA = a.type === 'move' ? a.captured.length : -1;
    const capB = b.type === 'move' ? b.captured.length : -1;
    return capB - capA;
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
    const moves = legal.filter((a) => a.type === 'move');
    return moves.length > 0 && rng.next() < 0.75 ? rng.pick(moves) : rng.pick(legal);
  }

  const depth = state.difficulty === 'hard' ? 3 : 2;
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
