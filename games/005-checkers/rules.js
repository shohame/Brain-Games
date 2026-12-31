import { createRng } from '../../shared/js/rng.js';

export const BOARD_SIZE = 8;
export const DRAW_QUIET_PLIES = 80;
export const VALID_MODES = Object.freeze(['computer', 'local-two-player']);
export const VALID_DIFFICULTIES = Object.freeze(['easy', 'medium', 'hard']);

export function otherPlayer(player) {
  return player === 'B' ? 'W' : 'B';
}

export function isDarkSquare(r, c) {
  return (r + c) % 2 === 1;
}

function inBounds(r, c) {
  return Number.isInteger(r) && Number.isInteger(c) && r >= 0 && r < BOARD_SIZE && c >= 0 && c < BOARD_SIZE;
}

function cloneBoard(board) {
  return board.map((row) => row.map((cell) => (cell ? { player: cell.player, king: cell.king } : null)));
}

export function encodePosition(board, currentPlayer) {
  let out = currentPlayer + ':';
  for (let r = 0; r < BOARD_SIZE; r += 1) {
    for (let c = 0; c < BOARD_SIZE; c += 1) {
      if (!isDarkSquare(r, c)) continue;
      const p = board[r][c];
      if (!p) out += '.';
      else if (p.player === 'B') out += p.king ? 'B' : 'b';
      else out += p.king ? 'W' : 'w';
    }
  }
  return out;
}

function createStartingBoard() {
  const board = Array.from({ length: BOARD_SIZE }, () => Array(BOARD_SIZE).fill(null));
  for (let r = 0; r < 3; r += 1) {
    for (let c = 0; c < BOARD_SIZE; c += 1) {
      if (isDarkSquare(r, c)) {
        board[r][c] = { player: 'W', king: false };
      }
    }
  }
  for (let r = 5; r < BOARD_SIZE; r += 1) {
    for (let c = 0; c < BOARD_SIZE; c += 1) {
      if (isDarkSquare(r, c)) {
        board[r][c] = { player: 'B', king: false };
      }
    }
  }
  return board;
}

export function getPieceCounts(board) {
  const counts = { B: 0, W: 0, B_kings: 0, W_kings: 0 };
  for (let r = 0; r < BOARD_SIZE; r += 1) {
    for (let c = 0; c < BOARD_SIZE; c += 1) {
      const cell = board[r][c];
      if (!cell) continue;
      counts[cell.player] += 1;
      if (cell.king) counts[`${cell.player}_kings`] += 1;
    }
  }
  return counts;
}

function getMoveDirections(piece) {
  if (piece.king) {
    return [
      [-1, -1],
      [-1, 1],
      [1, -1],
      [1, 1],
    ];
  }
  return piece.player === 'B'
    ? [
        [-1, -1],
        [-1, 1],
      ]
    : [
        [1, -1],
        [1, 1],
      ];
}

function getPieceCaptures(board, r, c) {
  const piece = board[r][c];
  if (!piece) return [];
  const opp = otherPlayer(piece.player);
  const captures = [];
  for (const [dr, dc] of getMoveDirections(piece)) {
    const midR = r + dr;
    const midC = c + dc;
    const landR = r + dr * 2;
    const landC = c + dc * 2;
    if (!inBounds(landR, landC)) continue;
    const midPiece = board[midR][midC];
    if (midPiece && midPiece.player === opp && board[landR][landC] === null) {
      captures.push({
        from: [r, c],
        to: [landR, landC],
        captured: [midR, midC],
      });
    }
  }
  return captures;
}

function getPieceSimpleMoves(board, r, c) {
  const piece = board[r][c];
  if (!piece) return [];
  const moves = [];
  for (const [dr, dc] of getMoveDirections(piece)) {
    const nr = r + dr;
    const nc = c + dc;
    if (inBounds(nr, nc) && board[nr][nc] === null) {
      moves.push({
        from: [r, c],
        to: [nr, nc],
        captured: null,
      });
    }
  }
  return moves;
}

export function getLegalMoves(state) {
  if (!state || state.status !== 'playing') return [];

  if (state.mustContinueFrom) {
    const [r, c] = state.mustContinueFrom;
    const piece = state.board[r]?.[c];
    if (!piece || piece.player !== state.currentPlayer) return [];
    return getPieceCaptures(state.board, r, c);
  }

  const captures = [];
  const simples = [];

  for (let r = 0; r < BOARD_SIZE; r += 1) {
    for (let c = 0; c < BOARD_SIZE; c += 1) {
      const piece = state.board[r][c];
      if (!piece || piece.player !== state.currentPlayer) continue;
      const cap = getPieceCaptures(state.board, r, c);
      if (cap.length > 0) {
        captures.push(...cap);
      } else if (captures.length === 0) {
        simples.push(...getPieceSimpleMoves(state.board, r, c));
      }
    }
  }

  return captures.length > 0 ? captures : simples;
}

export function createCustomState(board, options = {}) {
  const mode = VALID_MODES.includes(options.mode) ? options.mode : 'computer';
  const difficulty = VALID_DIFFICULTIES.includes(options.difficulty)
    ? options.difficulty
    : 'medium';
  const currentPlayer = options.currentPlayer === 'W' ? 'W' : 'B';
  const humanSymbol = options.humanSymbol === 'W' ? 'W' : 'B';
  const cloned = cloneBoard(board);
  const posKey = encodePosition(cloned, currentPlayer);

  const state = {
    board: cloned,
    currentPlayer,
    mustContinueFrom: options.mustContinueFrom || null,
    status: 'playing',
    winner: null,
    drawReason: null,
    quietPlies: options.quietPlies ?? 0,
    positionCounts: { [posKey]: 1 },
    moveCount: options.moveCount ?? 0,
    lastMove: null,
    mode,
    difficulty,
    humanSymbol,
  };

  // Check if starting custom position is already terminal
  const counts = getPieceCounts(state.board);
  if (counts[currentPlayer] === 0 || getLegalMoves(state).length === 0) {
    state.status = 'won';
    state.winner = otherPlayer(currentPlayer);
  }
  return state;
}

export function createInitialState(options = {}) {
  return createCustomState(createStartingBoard(), {
    ...options,
    currentPlayer: options.startingPlayer === 'W' ? 'W' : 'B',
  });
}

function shouldPromote(piece, destRow) {
  if (piece.king) return false;
  return (piece.player === 'B' && destRow === 0) || (piece.player === 'W' && destRow === BOARD_SIZE - 1);
}

export function applyMove(state, from, to) {
  if (!state || state.status !== 'playing') {
    return { ok: false, state, reason: 'game_over' };
  }
  if (!Array.isArray(from) || !Array.isArray(to) || from.length !== 2 || to.length !== 2) {
    return { ok: false, state, reason: 'invalid_coordinates' };
  }
  const [fr, fc] = from;
  const [tr, tc] = to;
  if (!inBounds(fr, fc) || !inBounds(tr, tc)) {
    return { ok: false, state, reason: 'out_of_bounds' };
  }

  const legal = getLegalMoves(state);
  const matched = legal.find(
    (m) => m.from[0] === fr && m.from[1] === fc && m.to[0] === tr && m.to[1] === tc,
  );
  if (!matched) {
    return { ok: false, state, reason: 'illegal_move' };
  }

  const nextBoard = cloneBoard(state.board);
  const movingPiece = nextBoard[fr][fc];
  const wasMan = !movingPiece.king;
  const promoted = shouldPromote(movingPiece, tr);

  nextBoard[fr][fc] = null;
  if (matched.captured) {
    nextBoard[matched.captured[0]][matched.captured[1]] = null;
  }
  nextBoard[tr][tc] = {
    player: movingPiece.player,
    king: movingPiece.king || promoted,
  };

  const moveRecord = {
    from: [fr, fc],
    to: [tr, tc],
    captured: matched.captured ? [...matched.captured] : null,
    promoted,
  };

  // In English Draughts, if this was a capture and the piece did NOT just promote,
  // check for mandatory continuation jump with the same piece.
  if (matched.captured && !promoted) {
    const furtherCaptures = getPieceCaptures(nextBoard, tr, tc);
    if (furtherCaptures.length > 0) {
      return {
        ok: true,
        move: moveRecord,
        state: {
          ...state,
          board: nextBoard,
          mustContinueFrom: [tr, tc],
          quietPlies: 0,
          moveCount: state.moveCount + 1,
          lastMove: moveRecord,
        },
      };
    }
  }

  // Turn completes: switch player and evaluate terminal conditions
  const nextPlayer = otherPlayer(state.currentPlayer);
  const nextQuietPlies = matched.captured || wasMan ? 0 : state.quietPlies + 1;
  const posKey = encodePosition(nextBoard, nextPlayer);
  const nextPositionCounts = {
    ...state.positionCounts,
    [posKey]: (state.positionCounts[posKey] || 0) + 1,
  };

  const candidate = {
    ...state,
    board: nextBoard,
    currentPlayer: nextPlayer,
    mustContinueFrom: null,
    status: 'playing',
    winner: null,
    drawReason: null,
    quietPlies: nextQuietPlies,
    positionCounts: nextPositionCounts,
    moveCount: state.moveCount + 1,
    lastMove: moveRecord,
  };

  const counts = getPieceCounts(nextBoard);
  if (counts[nextPlayer] === 0 || getLegalMoves(candidate).length === 0) {
    candidate.status = 'won';
    candidate.winner = state.currentPlayer;
  } else if (nextQuietPlies >= DRAW_QUIET_PLIES) {
    candidate.status = 'draw';
    candidate.drawReason = 'forty_move';
  } else if (nextPositionCounts[posKey] >= 3) {
    candidate.status = 'draw';
    candidate.drawReason = 'repetition';
  }

  return { ok: true, state: candidate, move: moveRecord };
}

/**
 * Expands all complete turns (single step or full multi-jump chain) from `state`.
 */
export function getLegalTurnSequences(state) {
  if (!state || state.status !== 'playing') return [];
  const results = [];
  const activePlayer = state.currentPlayer;

  function dfs(curState, steps) {
    const moves = getLegalMoves(curState);
    for (const mv of moves) {
      const res = applyMove(curState, mv.from, mv.to);
      if (!res.ok) continue;
      const nextSteps = [...steps, mv];
      if (res.state.status === 'playing' && res.state.currentPlayer === activePlayer && res.state.mustContinueFrom) {
        dfs(res.state, nextSteps);
      } else {
        results.push({ steps: nextSteps, endState: res.state });
      }
    }
  }

  dfs(state, []);
  return results;
}

function evaluateBoardHeuristic(state, perspective) {
  if (state.status === 'won') {
    return state.winner === perspective ? 100_000 : -100_000;
  }
  if (state.status === 'draw') return 0;

  let score = 0;
  for (let r = 0; r < BOARD_SIZE; r += 1) {
    for (let c = 0; c < BOARD_SIZE; c += 1) {
      const piece = state.board[r][c];
      if (!piece) continue;
      const sign = piece.player === perspective ? 1 : -1;
      let val = piece.king ? 175 : 100;

      // Center control bonus
      if (c >= 2 && c <= 5 && r >= 2 && r <= 5) {
        val += piece.king ? 14 : 10;
      }
      // Advancement for men
      if (!piece.king) {
        const progress = piece.player === 'B' ? BOARD_SIZE - 1 - r : r;
        val += progress * 5;
        // Back-row defense
        if ((piece.player === 'B' && r === BOARD_SIZE - 1) || (piece.player === 'W' && r === 0)) {
          val += 12;
        }
      }
      score += sign * val;
    }
  }
  return score;
}

function negamax(state, depth, alpha, beta) {
  if (state.status !== 'playing') {
    if (state.status === 'draw') return 0;
    return state.winner === state.currentPlayer ? 100_000 + depth : -100_000 - depth;
  }
  if (depth === 0) {
    return evaluateBoardHeuristic(state, state.currentPlayer);
  }

  const turns = getLegalTurnSequences(state);
  if (turns.length === 0) return -100_000 - depth;

  let best = -Infinity;
  for (const turn of turns) {
    const score = -negamax(turn.endState, depth - 1, -beta, -alpha);
    if (score > best) best = score;
    if (best > alpha) alpha = best;
    if (alpha >= beta) break;
  }
  return best;
}

export function chooseAiTurn(state, rng = createRng(1)) {
  const turns = getLegalTurnSequences(state);
  if (turns.length === 0) return null;
  if (turns.length === 1) return turns[0].steps;

  if (state.difficulty === 'easy') {
    return rng.pick(turns).steps;
  }

  const depth = state.difficulty === 'hard' ? 4 : 2;
  let bestScore = -Infinity;
  let bestTurns = [];

  for (const turn of turns) {
    const score = -negamax(turn.endState, depth - 1, -Infinity, Infinity);
    if (score > bestScore) {
      bestScore = score;
      bestTurns = [turn.steps];
    } else if (score === bestScore) {
      bestTurns.push(turn.steps);
    }
  }

  return rng.pick(bestTurns);
}
