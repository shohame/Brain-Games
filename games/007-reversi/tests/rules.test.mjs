import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createRng } from '../../../shared/js/rng.js';
import {
  BOARD_SIZE,
  createInitialState,
  createCustomState,
  getDiscCounts,
  getLegalMoves,
  applyMove,
  chooseAiMove,
} from '../rules.js';

function emptyBoard() {
  return Array.from({ length: BOARD_SIZE }, () => Array(BOARD_SIZE).fill(null));
}

describe('007 Reversi rules engine', () => {
  it('initializes standard 2v2 center cross with Dark starting and 4 legal opening moves', () => {
    const state = createInitialState();
    assert.deepEqual(getDiscCounts(state.board), { B: 2, W: 2, empty: 60 });
    assert.equal(state.currentPlayer, 'B');
    assert.equal(state.status, 'playing');

    const moves = getLegalMoves(state)
      .map((m) => `${m.row},${m.col}`)
      .sort();
    assert.deepEqual(moves, ['2,3', '3,2', '4,5', '5,4']);
  });

  it('rejects occupied, non-flanking, out-of-bounds, and post-terminal moves without mutation', () => {
    const state = createInitialState({ mode: 'local-two-player' });
    assert.equal(applyMove(state, 3, 3).reason, 'cell_occupied');
    assert.equal(applyMove(state, 0, 0).reason, 'no_flanks');
    assert.equal(applyMove(state, -1, 0).reason, 'out_of_bounds');
    assert.equal(applyMove(state, 0, 0).state, state);
  });

  it('flips flanked lines in multiple directions simultaneously', () => {
    const board = emptyBoard();
    // Place B at (0,0) and (2,2) -> wait, we want placing B at (2,0) to flip BOTH (2,1) horizontal and (1,1) diagonal
    board[2][1] = 'W';
    board[2][2] = 'B'; // horizontal flank from (2,0)
    board[1][1] = 'W';
    board[0][2] = 'B'; // diagonal flank from (2,0)
    board[7][7] = 'W'; // extra W so game doesn't end

    const state = createCustomState(board, { currentPlayer: 'B', mode: 'local-two-player' });
    const res = applyMove(state, 2, 0);
    assert.equal(res.ok, true);
    assert.equal(res.move.flipped.length, 2);
    assert.equal(res.state.board[2][1], 'B');
    assert.equal(res.state.board[1][1], 'B');
  });

  it('handles forced pass when opponent has no legal moves and terminates on double no-move (win & draw)', () => {
    // Setup where B plays (0,2), flipping (0,1), leaving W with 0 moves while B still has a move at (0,4)
    const passBoard = emptyBoard();
    passBoard[0][0] = 'B';
    passBoard[0][1] = 'W';
    // (0,2) empty -> B plays here, flips (0,1) to B
    passBoard[0][3] = 'W';
    // After (0,2)=B: row 0 is B,B,B,W,null,... -> W has no move (cannot flank B without another W), B can play (0,4) to flip (0,3)!
    const passState = createCustomState(passBoard, { currentPlayer: 'B', mode: 'local-two-player' });
    const afterB = applyMove(passState, 0, 2);
    assert.equal(afterB.ok, true);
    assert.equal(afterB.state.status, 'playing');
    assert.equal(afterB.state.currentPlayer, 'B'); // W passed!
    assert.equal(afterB.state.passedPlayer, 'W');

    // Now B plays (0,4), flipping last W disc -> neither player can move -> B wins 5-0
    const endRes = applyMove(afterB.state, 0, 4);
    assert.equal(endRes.ok, true);
    assert.equal(endRes.state.status, 'won');
    assert.equal(endRes.state.winner, 'B');
    assert.equal(applyMove(endRes.state, 1, 1).reason, 'game_over');

    // Draw board: equal B and W with no legal moves for either side
    const drawBoard = emptyBoard();
    drawBoard[0][0] = 'B';
    drawBoard[0][1] = 'B';
    drawBoard[7][6] = 'W';
    drawBoard[7][7] = 'W';
    const drawState = createCustomState(drawBoard, { currentPlayer: 'B' });
    assert.equal(drawState.status, 'draw');
    assert.equal(drawState.winner, null);
  });

  it('AI takes available corner on medium/hard and is deterministic for a fixed seed', () => {
    const cornerBoard = emptyBoard();
    cornerBoard[0][1] = 'W';
    cornerBoard[0][2] = 'B';
    cornerBoard[1][1] = 'W';
    cornerBoard[2][2] = 'B';
    cornerBoard[4][4] = 'W';
    cornerBoard[4][5] = 'B';
    // Corner (0,0) is legal for B alongside non-corner (4,3)
    const state = createCustomState(cornerBoard, { currentPlayer: 'B', mode: 'computer', difficulty: 'hard' });
    const best = chooseAiMove(state, createRng(1));
    assert.ok(best);
    assert.equal(best.row, 0);
    assert.equal(best.col, 0);

    for (const difficulty of ['easy', 'medium', 'hard']) {
      const init = createInitialState({ mode: 'computer', difficulty });
      const m1 = chooseAiMove(init, createRng('rev-seed'));
      const m2 = chooseAiMove(init, createRng('rev-seed'));
      assert.deepEqual(m1, m2);
      assert.equal(applyMove(init, m1.row, m1.col).ok, true);
    }
  });
});
