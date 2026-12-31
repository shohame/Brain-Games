import { createRng } from '../../shared/js/rng.js';

export const BOARD_SIZE = 8;
export const PROMOTION_TYPES = Object.freeze(['Q', 'R', 'B', 'N']);
export const VALID_MODES = Object.freeze(['computer', 'local-two-player']);
export const VALID_DIFFICULTIES = Object.freeze(['easy', 'medium', 'hard']);
export const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

const FILES = 'abcdefgh';
const KNIGHT_DELTAS = [
  [-2, -1], [-2, 1], [-1, -2], [-1, 2],
  [1, -2], [1, 2], [2, -1], [2, 1],
];
const KING_DELTAS = [
  [-1, -1], [-1, 0], [-1, 1],
  [0, -1],           [0, 1],
  [1, -1],  [1, 0],  [1, 1],
];
const BISHOP_DIRS = [[-1, -1], [-1, 1], [1, -1], [1, 1]];
const ROOK_DIRS = [[-1, 0], [1, 0], [0, -1], [0, 1]];
const QUEEN_DIRS = [...BISHOP_DIRS, ...ROOK_DIRS];

const PIECE_VALUES = { P: 100, N: 320, B: 330, R: 500, Q: 900, K: 20000 };

// Piece-square tables from White's perspective (row 0 = rank 8, row 7 = rank 1)
const PST = {
  P: [
    [0, 0, 0, 0, 0, 0, 0, 0],
    [50, 50, 50, 50, 50, 50, 50, 50],
    [10, 10, 20, 30, 30, 20, 10, 10],
    [5, 5, 10, 25, 25, 10, 5, 5],
    [0, 0, 0, 22, 22, 0, 0, 0],
    [5, -5, -10, 0, 0, -10, -5, 5],
    [5, 10, 10, -20, -20, 10, 10, 5],
    [0, 0, 0, 0, 0, 0, 0, 0],
  ],
  N: [
    [-50, -40, -30, -30, -30, -30, -40, -50],
    [-40, -20, 0, 0, 0, 0, -20, -40],
    [-30, 0, 10, 15, 15, 10, 0, -30],
    [-30, 5, 15, 20, 20, 15, 5, -30],
    [-30, 0, 15, 20, 20, 15, 0, -30],
    [-30, 5, 10, 15, 15, 10, 5, -30],
    [-40, -20, 0, 5, 5, 0, -20, -40],
    [-50, -40, -30, -30, -30, -30, -40, -50],
  ],
  B: [
    [-20, -10, -10, -10, -10, -10, -10, -20],
    [-10, 0, 0, 0, 0, 0, 0, -10],
    [-10, 0, 5, 10, 10, 5, 0, -10],
    [-10, 5, 5, 10, 10, 5, 5, -10],
    [-10, 0, 10, 10, 10, 10, 0, -10],
    [-10, 10, 10, 10, 10, 10, 10, -10],
    [-10, 5, 0, 0, 0, 0, 5, -10],
    [-20, -10, -10, -10, -10, -10, -10, -20],
  ],
  R: [
    [0, 0, 0, 0, 0, 0, 0, 0],
    [5, 10, 10, 10, 10, 10, 10, 5],
    [-5, 0, 0, 0, 0, 0, 0, -5],
    [-5, 0, 0, 0, 0, 0, 0, -5],
    [-5, 0, 0, 0, 0, 0, 0, -5],
    [-5, 0, 0, 0, 0, 0, 0, -5],
    [-5, 0, 0, 0, 0, 0, 0, -5],
    [0, 0, 0, 5, 5, 0, 0, 0],
  ],
  Q: [
    [-20, -10, -10, -5, -5, -10, -10, -20],
    [-10, 0, 0, 0, 0, 0, 0, -10],
    [-10, 0, 5, 5, 5, 5, 0, -10],
    [-5, 0, 5, 5, 5, 5, 0, -5],
    [0, 0, 5, 5, 5, 5, 0, -5],
    [-10, 5, 5, 5, 5, 5, 0, -10],
    [-10, 0, 5, 0, 0, 0, 0, -10],
    [-20, -10, -10, -5, -5, -10, -10, -20],
  ],
  K: [
    [-30, -40, -40, -50, -50, -40, -40, -30],
    [-30, -40, -40, -50, -50, -40, -40, -30],
    [-30, -40, -40, -50, -50, -40, -40, -30],
    [-30, -40, -40, -50, -50, -40, -40, -30],
    [-20, -30, -30, -40, -40, -30, -30, -20],
    [-10, -20, -20, -20, -20, -20, -20, -10],
    [20, 20, 0, 0, 0, 0, 20, 20],
    [20, 30, 10, 0, 0, 10, 30, 20],
  ],
};

export function otherColor(color) {
  return color === 'w' ? 'b' : 'w';
}

function inBounds(r, c) {
  return r >= 0 && r < BOARD_SIZE && c >= 0 && c < BOARD_SIZE;
}

export function squareName(r, c) {
  return `${FILES[c]}${BOARD_SIZE - r}`;
}

export function parseSquare(name) {
  if (typeof name !== 'string' || name.length !== 2) return null;
  const c = FILES.indexOf(name[0]);
  const rank = Number(name[1]);
  if (c === -1 || !Number.isInteger(rank) || rank < 1 || rank > 8) return null;
  return [BOARD_SIZE - rank, c];
}

function cloneBoard(board) {
  return board.map((row) => row.map((p) => (p ? { color: p.color, type: p.type } : null)));
}

export function findKing(board, color) {
  for (let r = 0; r < BOARD_SIZE; r += 1) {
    for (let c = 0; c < BOARD_SIZE; c += 1) {
      const p = board[r][c];
      if (p && p.color === color && p.type === 'K') return [r, c];
    }
  }
  return null;
}

export function isSquareAttacked(board, r, c, byColor) {
  // Pawn attacks: a white pawn attacks upward (-1), so it attacks (r,c) from (r+1, c±1)
  const pawnRow = byColor === 'w' ? r + 1 : r - 1;
  if (inBounds(pawnRow, c - 1)) {
    const p = board[pawnRow][c - 1];
    if (p && p.color === byColor && p.type === 'P') return true;
  }
  if (inBounds(pawnRow, c + 1)) {
    const p = board[pawnRow][c + 1];
    if (p && p.color === byColor && p.type === 'P') return true;
  }

  // Knight attacks
  for (const [dr, dc] of KNIGHT_DELTAS) {
    const nr = r + dr;
    const nc = c + dc;
    if (!inBounds(nr, nc)) continue;
    const p = board[nr][nc];
    if (p && p.color === byColor && p.type === 'N') return true;
  }

  // King attacks
  for (const [dr, dc] of KING_DELTAS) {
    const nr = r + dr;
    const nc = c + dc;
    if (!inBounds(nr, nc)) continue;
    const p = board[nr][nc];
    if (p && p.color === byColor && p.type === 'K') return true;
  }

  // Diagonal rays (Bishop / Queen)
  for (const [dr, dc] of BISHOP_DIRS) {
    let nr = r + dr;
    let nc = c + dc;
    while (inBounds(nr, nc)) {
      const p = board[nr][nc];
      if (p) {
        if (p.color === byColor && (p.type === 'B' || p.type === 'Q')) return true;
        break;
      }
      nr += dr;
      nc += dc;
    }
  }

  // Orthogonal rays (Rook / Queen)
  for (const [dr, dc] of ROOK_DIRS) {
    let nr = r + dr;
    let nc = c + dc;
    while (inBounds(nr, nc)) {
      const p = board[nr][nc];
      if (p) {
        if (p.color === byColor && (p.type === 'R' || p.type === 'Q')) return true;
        break;
      }
      nr += dr;
      nc += dc;
    }
  }

  return false;
}

export function isKingInCheck(board, color) {
  const kingPos = findKing(board, color);
  if (!kingPos) return false;
  return isSquareAttacked(board, kingPos[0], kingPos[1], otherColor(color));
}

function positionKey(board, turn, castling, enPassant) {
  let out = '';
  for (let r = 0; r < BOARD_SIZE; r += 1) {
    for (let c = 0; c < BOARD_SIZE; c += 1) {
      const p = board[r][c];
      if (!p) out += '.';
      else out += p.color === 'w' ? p.type : p.type.toLowerCase();
    }
  }
  const cStr =
    (castling.wK ? 'K' : '') +
    (castling.wQ ? 'Q' : '') +
    (castling.bK ? 'k' : '') +
    (castling.bQ ? 'q' : '');
  const epStr = enPassant ? `${enPassant[0]},${enPassant[1]}` : '-';
  return `${out}|${turn}|${cStr || '-'}|${epStr}`;
}

export function isInsufficientMaterial(board) {
  const minors = [];
  for (let r = 0; r < BOARD_SIZE; r += 1) {
    for (let c = 0; c < BOARD_SIZE; c += 1) {
      const p = board[r][c];
      if (!p || p.type === 'K') continue;
      if (p.type === 'P' || p.type === 'R' || p.type === 'Q') return false;
      minors.push({ color: p.color, type: p.type, sqColor: (r + c) % 2 });
    }
  }
  if (minors.length <= 1) return true; // K vs K, K+B vs K, K+N vs K
  if (
    minors.length === 2 &&
    minors[0].type === 'B' &&
    minors[1].type === 'B' &&
    minors[0].color !== minors[1].color &&
    minors[0].sqColor === minors[1].sqColor
  ) {
    return true;
  }
  return false;
}

function applyMoveOnBoard(board, move) {
  const next = cloneBoard(board);
  const [fr, fc] = move.from;
  const [tr, tc] = move.to;
  const piece = next[fr][fc];
  next[fr][fc] = null;

  if (move.enPassant) {
    next[fr][tc] = null;
  }
  if (move.castling === 'K') {
    next[fr][5] = next[fr][7];
    next[fr][7] = null;
  } else if (move.castling === 'Q') {
    next[fr][3] = next[fr][0];
    next[fr][0] = null;
  }

  next[tr][tc] = {
    color: piece.color,
    type: move.promotion || piece.type,
  };
  return next;
}

function generatePseudoMoves(state) {
  const { board, turn, castling, enPassant } = state;
  const opp = otherColor(turn);
  const moves = [];

  for (let r = 0; r < BOARD_SIZE; r += 1) {
    for (let c = 0; c < BOARD_SIZE; c += 1) {
      const piece = board[r][c];
      if (!piece || piece.color !== turn) continue;

      if (piece.type === 'P') {
        const dir = turn === 'w' ? -1 : 1;
        const startRow = turn === 'w' ? 6 : 1;
        const promoRow = turn === 'w' ? 0 : 7;
        const oneR = r + dir;

        if (inBounds(oneR, c) && board[oneR][c] === null) {
          if (oneR === promoRow) {
            for (const promo of PROMOTION_TYPES) {
              moves.push({ from: [r, c], to: [oneR, c], promotion: promo, castling: null, enPassant: false, captured: null });
            }
          } else {
            moves.push({ from: [r, c], to: [oneR, c], promotion: null, castling: null, enPassant: false, captured: null });
            const twoR = r + dir * 2;
            if (r === startRow && board[twoR][c] === null) {
              moves.push({ from: [r, c], to: [twoR, c], promotion: null, castling: null, enPassant: false, captured: null });
            }
          }
        }

        // Diagonal captures & en passant
        for (const dc of [-1, 1]) {
          const nr = r + dir;
          const nc = c + dc;
          if (!inBounds(nr, nc)) continue;
          const target = board[nr][nc];
          if (target && target.color === opp) {
            if (nr === promoRow) {
              for (const promo of PROMOTION_TYPES) {
                moves.push({ from: [r, c], to: [nr, nc], promotion: promo, castling: null, enPassant: false, captured: target });
              }
            } else {
              moves.push({ from: [r, c], to: [nr, nc], promotion: null, castling: null, enPassant: false, captured: target });
            }
          } else if (enPassant && enPassant[0] === nr && enPassant[1] === nc) {
            const epVictim = board[r][nc];
            if (epVictim && epVictim.color === opp && epVictim.type === 'P') {
              moves.push({ from: [r, c], to: [nr, nc], promotion: null, castling: null, enPassant: true, captured: epVictim });
            }
          }
        }
      } else if (piece.type === 'N') {
        for (const [dr, dc] of KNIGHT_DELTAS) {
          const nr = r + dr;
          const nc = c + dc;
          if (!inBounds(nr, nc)) continue;
          const target = board[nr][nc];
          if (!target || target.color === opp) {
            moves.push({ from: [r, c], to: [nr, nc], promotion: null, castling: null, enPassant: false, captured: target || null });
          }
        }
      } else if (piece.type === 'B' || piece.type === 'R' || piece.type === 'Q') {
        const dirs = piece.type === 'B' ? BISHOP_DIRS : piece.type === 'R' ? ROOK_DIRS : QUEEN_DIRS;
        for (const [dr, dc] of dirs) {
          let nr = r + dr;
          let nc = c + dc;
          while (inBounds(nr, nc)) {
            const target = board[nr][nc];
            if (!target) {
              moves.push({ from: [r, c], to: [nr, nc], promotion: null, castling: null, enPassant: false, captured: null });
            } else {
              if (target.color === opp) {
                moves.push({ from: [r, c], to: [nr, nc], promotion: null, castling: null, enPassant: false, captured: target });
              }
              break;
            }
            nr += dr;
            nc += dc;
          }
        }
      } else if (piece.type === 'K') {
        for (const [dr, dc] of KING_DELTAS) {
          const nr = r + dr;
          const nc = c + dc;
          if (!inBounds(nr, nc)) continue;
          const target = board[nr][nc];
          if (!target || target.color === opp) {
            moves.push({ from: [r, c], to: [nr, nc], promotion: null, castling: null, enPassant: false, captured: target || null });
          }
        }

        // Castling
        const homeRow = turn === 'w' ? 7 : 0;
        if (r === homeRow && c === 4 && !isSquareAttacked(board, homeRow, 4, opp)) {
          const canK = turn === 'w' ? castling.wK : castling.bK;
          const canQ = turn === 'w' ? castling.wQ : castling.bQ;
          const kRook = board[homeRow][7];
          const qRook = board[homeRow][0];

          if (
            canK &&
            kRook &&
            kRook.color === turn &&
            kRook.type === 'R' &&
            board[homeRow][5] === null &&
            board[homeRow][6] === null &&
            !isSquareAttacked(board, homeRow, 5, opp) &&
            !isSquareAttacked(board, homeRow, 6, opp)
          ) {
            moves.push({ from: [homeRow, 4], to: [homeRow, 6], promotion: null, castling: 'K', enPassant: false, captured: null });
          }
          if (
            canQ &&
            qRook &&
            qRook.color === turn &&
            qRook.type === 'R' &&
            board[homeRow][1] === null &&
            board[homeRow][2] === null &&
            board[homeRow][3] === null &&
            !isSquareAttacked(board, homeRow, 3, opp) &&
            !isSquareAttacked(board, homeRow, 2, opp)
          ) {
            moves.push({ from: [homeRow, 4], to: [homeRow, 2], promotion: null, castling: 'Q', enPassant: false, captured: null });
          }
        }
      }
    }
  }
  return moves;
}

export function getLegalMoves(state) {
  if (!state || state.status !== 'playing') return [];
  const pseudo = generatePseudoMoves(state);
  const legal = [];
  for (const mv of pseudo) {
    const nextBoard = applyMoveOnBoard(state.board, mv);
    if (!isKingInCheck(nextBoard, state.turn)) {
      legal.push(mv);
    }
  }
  return legal;
}

function finalizeStateStatus(state) {
  const inCheck = isKingInCheck(state.board, state.turn);
  const legal = getLegalMoves({ ...state, status: 'playing' });
  const key = positionKey(state.board, state.turn, state.castling, state.enPassant);

  if (legal.length === 0) {
    if (inCheck) {
      return { ...state, inCheck: true, status: 'checkmate', winner: otherColor(state.turn), drawReason: null };
    }
    return { ...state, inCheck: false, status: 'draw', winner: null, drawReason: 'stalemate' };
  }
  if (isInsufficientMaterial(state.board)) {
    return { ...state, inCheck, status: 'draw', winner: null, drawReason: 'insufficient_material' };
  }
  if (state.halfmoveClock >= 100) {
    return { ...state, inCheck, status: 'draw', winner: null, drawReason: 'fifty_move' };
  }
  if ((state.positionCounts[key] || 0) >= 3) {
    return { ...state, inCheck, status: 'draw', winner: null, drawReason: 'repetition' };
  }
  return { ...state, inCheck, status: 'playing', winner: null, drawReason: null };
}

export function fromFen(fen, options = {}) {
  const parts = String(fen).trim().split(/\s+/);
  const rows = parts[0].split('/');
  if (rows.length !== 8) throw new Error('Invalid FEN board');

  const board = Array.from({ length: 8 }, () => Array(8).fill(null));
  for (let r = 0; r < 8; r += 1) {
    let c = 0;
    for (const ch of rows[r]) {
      if (ch >= '1' && ch <= '8') {
        c += Number(ch);
      } else {
        const isWhite = ch === ch.toUpperCase();
        board[r][c] = { color: isWhite ? 'w' : 'b', type: ch.toUpperCase() };
        c += 1;
      }
    }
  }

  const turn = parts[1] === 'b' ? 'b' : 'w';
  const castleStr = parts[2] || '-';
  const castling = {
    wK: castleStr.includes('K'),
    wQ: castleStr.includes('Q'),
    bK: castleStr.includes('k'),
    bQ: castleStr.includes('q'),
  };
  const ep = parts[3] && parts[3] !== '-' ? parseSquare(parts[3]) : null;
  const halfmoveClock = Number(parts[4] || 0) || 0;
  const fullmoveNumber = Number(parts[5] || 1) || 1;
  const mode = VALID_MODES.includes(options.mode) ? options.mode : 'computer';
  const difficulty = VALID_DIFFICULTIES.includes(options.difficulty) ? options.difficulty : 'medium';
  const humanColor = options.humanColor === 'b' ? 'b' : 'w';

  const key = positionKey(board, turn, castling, ep);
  const base = {
    board,
    turn,
    castling,
    enPassant: ep,
    halfmoveClock,
    fullmoveNumber,
    positionCounts: { [key]: 1 },
    status: 'playing',
    winner: null,
    drawReason: null,
    inCheck: false,
    lastMove: null,
    history: [],
    mode,
    difficulty,
    humanColor,
  };
  return finalizeStateStatus(base);
}

export function createInitialState(options = {}) {
  return fromFen(START_FEN, options);
}

function buildMoveNotation(piece, mv, nextState) {
  let text;
  if (mv.castling === 'K') {
    text = 'O-O';
  } else if (mv.castling === 'Q') {
    text = 'O-O-O';
  } else {
    const pPrefix = piece.type === 'P' ? (mv.captured ? FILES[mv.from[1]] : '') : piece.type;
    const cap = mv.captured ? 'x' : '';
    const dest = squareName(mv.to[0], mv.to[1]);
    const promo = mv.promotion ? `=${mv.promotion}` : '';
    text = `${pPrefix}${cap}${dest}${promo}`;
  }
  if (nextState.status === 'checkmate') text += '#';
  else if (nextState.inCheck) text += '+';
  return text;
}

export function applyMove(state, from, to, promotion = null) {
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
  if (promotion !== null && !PROMOTION_TYPES.includes(promotion)) {
    return { ok: false, state, reason: 'invalid_promotion' };
  }

  const legal = getLegalMoves(state);
  const candidates = legal.filter(
    (m) => m.from[0] === fr && m.from[1] === fc && m.to[0] === tr && m.to[1] === tc,
  );
  if (candidates.length === 0) {
    return { ok: false, state, reason: 'illegal_move' };
  }

  let matched;
  if (candidates[0].promotion !== null) {
    const desired = promotion || 'Q';
    matched = candidates.find((m) => m.promotion === desired);
    if (!matched) return { ok: false, state, reason: 'invalid_promotion' };
  } else {
    matched = candidates[0];
  }

  const piece = state.board[fr][fc];
  const nextBoard = applyMoveOnBoard(state.board, matched);
  const nextTurn = otherColor(state.turn);

  const nextCastling = { ...state.castling };
  if (piece.type === 'K') {
    if (piece.color === 'w') {
      nextCastling.wK = false;
      nextCastling.wQ = false;
    } else {
      nextCastling.bK = false;
      nextCastling.bQ = false;
    }
  }
  if ((fr === 7 && fc === 0) || (tr === 7 && tc === 0)) nextCastling.wQ = false;
  if ((fr === 7 && fc === 7) || (tr === 7 && tc === 7)) nextCastling.wK = false;
  if ((fr === 0 && fc === 0) || (tr === 0 && tc === 0)) nextCastling.bQ = false;
  if ((fr === 0 && fc === 7) || (tr === 0 && tc === 7)) nextCastling.bK = false;

  let nextEp = null;
  if (piece.type === 'P' && Math.abs(tr - fr) === 2) {
    nextEp = [(fr + tr) / 2, fc];
  }

  const nextHalfmove = piece.type === 'P' || matched.captured ? 0 : state.halfmoveClock + 1;
  const nextFullmove = state.turn === 'b' ? state.fullmoveNumber + 1 : state.fullmoveNumber;
  const key = positionKey(nextBoard, nextTurn, nextCastling, nextEp);
  const nextCounts = {
    ...state.positionCounts,
    [key]: (state.positionCounts[key] || 0) + 1,
  };

  const preFinal = {
    ...state,
    board: nextBoard,
    turn: nextTurn,
    castling: nextCastling,
    enPassant: nextEp,
    halfmoveClock: nextHalfmove,
    fullmoveNumber: nextFullmove,
    positionCounts: nextCounts,
  };

  const finalized = finalizeStateStatus(preFinal);
  const notation = buildMoveNotation(piece, matched, finalized);
  const moveRecord = {
    from: [fr, fc],
    to: [tr, tc],
    piece: { ...piece },
    captured: matched.captured ? { ...matched.captured } : null,
    promotion: matched.promotion,
    castling: matched.castling,
    enPassant: matched.enPassant,
    notation,
  };

  const finalState = {
    ...finalized,
    lastMove: moveRecord,
    history: [...state.history, moveRecord],
  };

  return { ok: true, state: finalState, move: moveRecord };
}

export function perft(state, depth) {
  if (depth === 0) return 1;
  const moves = getLegalMoves(state);
  if (depth === 1) return moves.length;
  let nodes = 0;
  for (const mv of moves) {
    const res = applyMove(state, mv.from, mv.to, mv.promotion);
    if (res.ok) {
      nodes += perft(res.state, depth - 1);
    }
  }
  return nodes;
}

function evaluateMaterialAndPosition(board, perspective) {
  let score = 0;
  for (let r = 0; r < BOARD_SIZE; r += 1) {
    for (let c = 0; c < BOARD_SIZE; c += 1) {
      const p = board[r][c];
      if (!p) continue;
      const pstRow = p.color === 'w' ? r : 7 - r;
      const val = PIECE_VALUES[p.type] + PST[p.type][pstRow][c];
      score += p.color === perspective ? val : -val;
    }
  }
  return score;
}

function scoreMoveOrder(board, mv) {
  let s = 0;
  if (mv.captured) {
    const attacker = board[mv.from[0]][mv.from[1]];
    s += 10 * PIECE_VALUES[mv.captured.type] - (attacker ? PIECE_VALUES[attacker.type] : 0);
  }
  if (mv.promotion) s += PIECE_VALUES[mv.promotion];
  if (mv.castling) s += 60;
  return s;
}

function negamax(state, depth, alpha, beta) {
  if (state.status === 'checkmate') {
    return -100_000 - depth * 10;
  }
  if (state.status === 'draw') {
    return 0;
  }
  if (depth === 0) {
    return evaluateMaterialAndPosition(state.board, state.turn);
  }

  const moves = getLegalMoves(state);
  if (moves.length === 0) {
    return state.inCheck ? -100_000 - depth * 10 : 0;
  }

  moves.sort((a, b) => scoreMoveOrder(state.board, b) - scoreMoveOrder(state.board, a));

  let best = -Infinity;
  for (const mv of moves) {
    const res = applyMove(state, mv.from, mv.to, mv.promotion);
    if (!res.ok) continue;
    const score = -negamax(res.state, depth - 1, -beta, -alpha);
    if (score > best) best = score;
    if (best > alpha) alpha = best;
    if (alpha >= beta) break;
  }
  return best;
}

export function chooseAiMove(state, rng = createRng(1)) {
  const moves = getLegalMoves(state);
  if (moves.length === 0) return null;

  if (state.difficulty === 'easy') {
    const captures = moves.filter((m) => m.captured);
    if (captures.length > 0 && rng.next() < 0.45) {
      return rng.pick(captures);
    }
    return rng.pick(moves);
  }

  const depth = state.difficulty === 'hard' ? 3 : 2;
  moves.sort((a, b) => scoreMoveOrder(state.board, b) - scoreMoveOrder(state.board, a));

  let bestScore = -Infinity;
  let bestMoves = [];
  for (const mv of moves) {
    const res = applyMove(state, mv.from, mv.to, mv.promotion);
    if (!res.ok) continue;
    const score = -negamax(res.state, depth - 1, -Infinity, Infinity);
    if (score > bestScore) {
      bestScore = score;
      bestMoves = [mv];
    } else if (score === bestScore) {
      bestMoves.push(mv);
    }
  }
  return rng.pick(bestMoves);
}
