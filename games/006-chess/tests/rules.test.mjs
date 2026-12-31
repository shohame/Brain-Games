import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createRng } from '../../../shared/js/rng.js';
import {
  parseSquare,
  createInitialState,
  fromFen,
  getLegalMoves,
  applyMove,
  perft,
  chooseAiMove,
} from '../rules.js';

function playSeq(state, moves) {
  let cur = state;
  for (const [fromStr, toStr, promo = null] of moves) {
    const res = applyMove(cur, parseSquare(fromStr), parseSquare(toStr), promo);
    assert.equal(res.ok, true, `Move ${fromStr}->${toStr} failed: ${res.reason}`);
    cur = res.state;
  }
  return cur;
}

describe('006 Chess rules engine', () => {
  it('matches exact standard starting-position perft counts at depths 1, 2, and 3', () => {
    const start = createInitialState({ mode: 'local-two-player' });
    assert.equal(perft(start, 1), 20);
    assert.equal(perft(start, 2), 400);
    assert.equal(perft(start, 3), 8902);
  });

  it('detects Fool’s Mate checkmate and rejects subsequent moves', () => {
    const start = createInitialState({ mode: 'local-two-player' });
    const mated = playSeq(start, [
      ['f2', 'f3'],
      ['e7', 'e5'],
      ['g2', 'g4'],
      ['d8', 'h4'],
    ]);
    assert.equal(mated.status, 'checkmate');
    assert.equal(mated.winner, 'b');
    assert.equal(mated.inCheck, true);
    assert.deepEqual(getLegalMoves(mated), []);

    const illegal = applyMove(mated, parseSquare('e2'), parseSquare('e3'));
    assert.equal(illegal.ok, false);
    assert.equal(illegal.reason, 'game_over');
  });

  it('enforces castling rights, clear path, and check-through/in-check prohibitions', () => {
    // Both sides can castle
    const clear = fromFen('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1');
    const kCastle = applyMove(clear, parseSquare('e1'), parseSquare('g1'));
    assert.equal(kCastle.ok, true);
    assert.equal(kCastle.state.board[7][6].type, 'K');
    assert.equal(kCastle.state.board[7][5].type, 'R');
    assert.equal(kCastle.state.castling.wK, false);
    assert.equal(kCastle.state.castling.wQ, false);

    // Queenside castling
    const qCastle = applyMove(clear, parseSquare('e1'), parseSquare('c1'));
    assert.equal(qCastle.ok, true);
    assert.equal(qCastle.state.board[7][2].type, 'K');
    assert.equal(qCastle.state.board[7][3].type, 'R');

    // Castling through attacked f1 square must be rejected (Black rook on f8)
    const attackedThrough = fromFen('4kr2/8/8/8/8/8/8/R3K2R w KQ - 0 1');
    const badK = applyMove(attackedThrough, parseSquare('e1'), parseSquare('g1'));
    assert.equal(badK.ok, false);
    // Queenside is still legal
    const okQ = applyMove(attackedThrough, parseSquare('e1'), parseSquare('c1'));
    assert.equal(okQ.ok, true);

    // Castling while in check must be rejected
    const inCheck = fromFen('4r2k/8/8/8/8/8/8/R3K2R w KQ - 0 1');
    assert.equal(applyMove(inCheck, parseSquare('e1'), parseSquare('g1')).ok, false);
    assert.equal(applyMove(inCheck, parseSquare('e1'), parseSquare('c1')).ok, false);
  });

  it('supports en passant capture, expiration, and rejects horizontal-pin en passant', () => {
    // Play 1. e4 a6 2. e5 d5 3. exd6 (en passant)
    let state = playSeq(createInitialState({ mode: 'local-two-player' }), [
      ['e2', 'e4'],
      ['a7', 'a6'],
      ['e4', 'e5'],
      ['d7', 'd5'],
    ]);
    assert.deepEqual(state.enPassant, parseSquare('d6'));
    const ep = applyMove(state, parseSquare('e5'), parseSquare('d6'));
    assert.equal(ep.ok, true);
    assert.equal(ep.move.enPassant, true);
    assert.equal(ep.state.board[3][3], null); // d5 pawn removed
    assert.equal(ep.state.board[2][3].type, 'P');

    // Horizontal en passant pin: White K on a5, White P on d5, Black P on e5 (just double-pushed to e5), Black R on h5
    const pinnedEp = fromFen('7k/8/8/K2Pp2r/8/8/8/8 w - e6 0 1');
    const badEp = applyMove(pinnedEp, parseSquare('d5'), parseSquare('e6'));
    assert.equal(badEp.ok, false);
  });

  it('supports promotion and underpromotion and rejects invalid promotion types', () => {
    const promoPos = fromFen('7k/P7/8/8/8/8/8/4K3 w - - 0 1');
    const bad = applyMove(promoPos, parseSquare('a7'), parseSquare('a8'), 'K');
    assert.equal(bad.ok, false);
    assert.equal(bad.reason, 'invalid_promotion');

    const knightPromo = applyMove(promoPos, parseSquare('a7'), parseSquare('a8'), 'N');
    assert.equal(knightPromo.ok, true);
    assert.equal(knightPromo.state.board[0][0].type, 'N');

    const queenPromo = applyMove(promoPos, parseSquare('a7'), parseSquare('a8'), 'Q');
    assert.equal(queenPromo.ok, true);
    assert.equal(queenPromo.state.board[0][0].type, 'Q');
  });

  it('detects stalemate, insufficient material, 50-move rule, and threefold repetition draws', () => {
    // Stalemate: Black king on h8, White king on f7, White queen on g6
    const stale = fromFen('7k/5K2/6Q1/8/8/8/8/8 b - - 0 1');
    assert.equal(stale.status, 'draw');
    assert.equal(stale.drawReason, 'stalemate');

    // Insufficient material: K+B vs K
    const insuff = fromFen('7k/8/8/8/8/8/4B3/4K3 w - - 0 1');
    assert.equal(insuff.status, 'draw');
    assert.equal(insuff.drawReason, 'insufficient_material');

    // 50-move rule (halfmoveClock 99 -> 100 on quiet rook move)
    const fifty = fromFen('7k/8/8/8/8/8/R7/4K3 w - - 99 60');
    const fiftyRes = applyMove(fifty, parseSquare('a2'), parseSquare('a3'));
    assert.equal(fiftyRes.ok, true);
    assert.equal(fiftyRes.state.status, 'draw');
    assert.equal(fiftyRes.state.drawReason, 'fifty_move');

    // Threefold repetition via knight shuffle
    let rep = createInitialState({ mode: 'local-two-player' });
    rep = playSeq(rep, [
      ['g1', 'f3'], ['g8', 'f6'],
      ['f3', 'g1'], ['f6', 'g8'], // 2nd occurrence
      ['g1', 'f3'], ['g8', 'f6'],
      ['f3', 'g1'], ['f6', 'g8'], // 3rd occurrence
    ]);
    assert.equal(rep.status, 'draw');
    assert.equal(rep.drawReason, 'repetition');
  });

  it('AI selects legal moves across difficulties, finds mate-in-1, and is deterministic for fixed seed', () => {
    // Forced mate-in-1 for White: Q on g7 delivers mate on g8? Let's use K on f6, Q on g6 vs K on h8 -> Qg7#
    const mateInOne = fromFen('7k/8/5KQ1/8/8/8/8/8 w - - 0 1', { mode: 'computer', difficulty: 'medium' });
    const best = chooseAiMove(mateInOne, createRng(1));
    assert.ok(best);
    const res = applyMove(mateInOne, best.from, best.to, best.promotion);
    assert.equal(res.ok, true);
    assert.equal(res.state.status, 'checkmate');

    for (const difficulty of ['easy', 'medium', 'hard']) {
      const start = createInitialState({ mode: 'computer', difficulty });
      const m1 = chooseAiMove(start, createRng('chess-seed'));
      const m2 = chooseAiMove(start, createRng('chess-seed'));
      assert.deepEqual(m1, m2);
      assert.equal(applyMove(start, m1.from, m1.to, m1.promotion).ok, true);
    }
  });
});
