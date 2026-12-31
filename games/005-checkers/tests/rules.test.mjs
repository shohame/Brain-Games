import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createRng } from '../../../shared/js/rng.js';
import {
  BOARD_SIZE,
  DRAW_QUIET_PLIES,
  isDarkSquare,
  createInitialState,
  createCustomState,
  getPieceCounts,
  getLegalMoves,
  applyMove,
  getLegalTurnSequences,
  chooseAiTurn,
} from '../rules.js';

function emptyBoard() {
  return Array.from({ length: BOARD_SIZE }, () => Array(BOARD_SIZE).fill(null));
}

describe('005 Checkers (American / English Draughts) rules engine', () => {
  it('initializes 12 Dark and 12 Light pieces on dark squares with Dark moving first', () => {
    const state = createInitialState();
    const counts = getPieceCounts(state.board);
    assert.equal(counts.B, 12);
    assert.equal(counts.W, 12);
    assert.equal(counts.B_kings, 0);
    assert.equal(counts.W_kings, 0);
    assert.equal(state.currentPlayer, 'B');
    assert.equal(state.status, 'playing');

    for (let r = 0; r < BOARD_SIZE; r += 1) {
      for (let c = 0; c < BOARD_SIZE; c += 1) {
        if (!isDarkSquare(r, c)) {
          assert.equal(state.board[r][c], null);
        }
      }
    }

    const openingMoves = getLegalMoves(state);
    assert.equal(openingMoves.length, 7);
  });

  it('enforces mandatory capture and rejects non-capture moves or illegal directions', () => {
    const board = emptyBoard();
    board[5][2] = { player: 'B', king: false };
    board[4][3] = { player: 'W', king: false };
    board[5][6] = { player: 'B', king: false }; // has simple move but must not move when capture exists

    const state = createCustomState(board, { currentPlayer: 'B', mode: 'local-two-player' });
    const legal = getLegalMoves(state);
    assert.equal(legal.length, 1);
    assert.deepEqual(legal[0].from, [5, 2]);
    assert.deepEqual(legal[0].to, [3, 4]);
    assert.deepEqual(legal[0].captured, [4, 3]);

    // Attempting non-capture move must be rejected
    const badSimple = applyMove(state, [5, 6], [4, 5]);
    assert.equal(badSimple.ok, false);
    assert.equal(badSimple.state, state);

    // Executing capture wins because W has 0 pieces left
    const capRes = applyMove(state, [5, 2], [3, 4]);
    assert.equal(capRes.ok, true);
    assert.equal(capRes.state.board[4][3], null);
    assert.equal(capRes.state.status, 'won');
    assert.equal(capRes.state.winner, 'B');
  });

  it('enforces mandatory multi-jump chaining with the same piece', () => {
    const board = emptyBoard();
    board[6][1] = { player: 'B', king: false };
    board[5][2] = { player: 'W', king: false };
    board[3][4] = { player: 'W', king: false };
    board[0][1] = { player: 'W', king: false }; // extra W piece so game continues after double jump

    let state = createCustomState(board, { currentPlayer: 'B', mode: 'local-two-player' });
    const step1 = applyMove(state, [6, 1], [4, 3]);
    assert.equal(step1.ok, true);
    state = step1.state;
    // Still B's turn, locked to [4, 3]
    assert.equal(state.currentPlayer, 'B');
    assert.deepEqual(state.mustContinueFrom, [4, 3]);

    const nextMoves = getLegalMoves(state);
    assert.equal(nextMoves.length, 1);
    assert.deepEqual(nextMoves[0].to, [2, 5]);

    const step2 = applyMove(state, [4, 3], [2, 5]);
    assert.equal(step2.ok, true);
    state = step2.state;
    assert.equal(state.currentPlayer, 'W');
    assert.equal(state.mustContinueFrom, null);
    assert.equal(getPieceCounts(state.board).W, 1);
  });

  it('promotes men on back rank, ends turn upon crowning, and allows kings to move/capture backward', () => {
    const board = emptyBoard();
    board[2][3] = { player: 'B', king: false };
    board[1][2] = { player: 'W', king: false };
    board[1][0] = { player: 'W', king: false }; // would be capturable backward if crowning did not end turn
    board[7][0] = { player: 'W', king: true };

    let state = createCustomState(board, { currentPlayer: 'B', mode: 'local-two-player' });
    const crownJump = applyMove(state, [2, 3], [0, 1]);
    assert.equal(crownJump.ok, true);
    assert.equal(crownJump.move.promoted, true);
    state = crownJump.state;
    assert.equal(state.board[0][1].king, true);
    // English Draughts: turn ends immediately on promotion
    assert.equal(state.currentPlayer, 'W');
    assert.equal(state.mustContinueFrom, null);

    // W moves king from [7,0] to [6,1]
    state = applyMove(state, [7, 0], [6, 1]).state;
    assert.equal(state.currentPlayer, 'B');

    // Now B king at [0,1] can move backward to [1,2] (or capture [1,0] if empty behind; [1,0] is edge so [1,2] is legal)
    const kingMoves = getLegalMoves(state);
    assert.ok(kingMoves.some((m) => m.from[0] === 0 && m.from[1] === 1 && m.to[0] === 1 && m.to[1] === 2));
  });

  it('detects immobilization win and 40-move quiet king draw', () => {
    // Immobilized W piece pinned in corner [7,0] by B kings
    const trapBoard = emptyBoard();
    trapBoard[0][1] = { player: 'W', king: false }; // W moves down: [1,0], [1,2]
    trapBoard[1][0] = { player: 'B', king: true };
    trapBoard[1][2] = { player: 'B', king: true };
    trapBoard[2][3] = { player: 'B', king: true }; // blocks jump over [1,2]
    const trapped = createCustomState(trapBoard, { currentPlayer: 'W' });
    assert.equal(trapped.status, 'won');
    assert.equal(trapped.winner, 'B');

    // Quiet king ply reaching DRAW_QUIET_PLIES triggers draw
    const drawBoard = emptyBoard();
    drawBoard[4][3] = { player: 'B', king: true };
    drawBoard[0][1] = { player: 'W', king: true };
    const nearDraw = createCustomState(drawBoard, {
      currentPlayer: 'B',
      quietPlies: DRAW_QUIET_PLIES - 1,
    });
    const res = applyMove(nearDraw, [4, 3], [3, 2]);
    assert.equal(res.ok, true);
    assert.equal(res.state.status, 'draw');
    assert.equal(res.state.drawReason, 'forty_move');
  });

  it('AI selects valid complete turns across all difficulties and is deterministic for fixed seed', () => {
    for (const difficulty of ['easy', 'medium', 'hard']) {
      const state = createInitialState({ mode: 'computer', difficulty });
      const t1 = chooseAiTurn(state, createRng('chk-seed'));
      const t2 = chooseAiTurn(state, createRng('chk-seed'));
      assert.deepEqual(t1, t2);
      assert.ok(Array.isArray(t1) && t1.length >= 1);

      let cur = state;
      for (const step of t1) {
        const res = applyMove(cur, step.from, step.to);
        assert.equal(res.ok, true);
        cur = res.state;
      }
      assert.equal(cur.currentPlayer, 'W');
    }

    // Verify getLegalTurnSequences expands a double jump into a 2-step sequence
    const board = emptyBoard();
    board[6][1] = { player: 'B', king: false };
    board[5][2] = { player: 'W', king: false };
    board[3][4] = { player: 'W', king: false };
    const multiState = createCustomState(board, { currentPlayer: 'B' });
    const turns = getLegalTurnSequences(multiState);
    assert.equal(turns.length, 1);
    assert.equal(turns[0].steps.length, 2);
  });
});
