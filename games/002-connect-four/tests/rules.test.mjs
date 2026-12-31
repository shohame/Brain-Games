import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createRng } from '../../../shared/js/rng.js';
import {
  ROWS,
  COLS,
  createInitialState,
  getDropRow,
  getLegalColumns,
  isValidMove,
  applyMove,
  findWinningCells,
  chooseAiMove,
} from '../rules.js';

function playMoves(cols, options = { mode: 'local-two-player' }) {
  let state = createInitialState(options);
  for (const col of cols) {
    const res = applyMove(state, col);
    assert.equal(res.ok, true, `Expected move in col ${col} to succeed (reason: ${res.reason})`);
    state = res.state;
  }
  return state;
}

describe('002 Four in a Row rules engine', () => {
  it('initializes empty 7x6 board with R starting and 7 legal columns', () => {
    const state = createInitialState();
    assert.equal(state.rows, 6);
    assert.equal(state.cols, 7);
    assert.equal(state.board.length, ROWS);
    assert.equal(state.board[0].length, COLS);
    assert.equal(state.currentPlayer, 'R');
    assert.equal(state.status, 'playing');
    assert.deepEqual(getLegalColumns(state), [0, 1, 2, 3, 4, 5, 6]);
  });

  it('applies gravity bottom-up and rejects drops into a full column', () => {
    let state = createInitialState({ mode: 'local-two-player' });
    for (let i = 0; i < ROWS; i += 1) {
      const expectedRow = ROWS - 1 - i;
      assert.equal(getDropRow(state.board, 0), expectedRow);
      const res = applyMove(state, 0);
      assert.equal(res.ok, true);
      assert.equal(res.row, expectedRow);
      state = res.state;
    }

    assert.equal(getDropRow(state.board, 0), -1);
    assert.equal(isValidMove(state, 0), false);
    const fullAttempt = applyMove(state, 0);
    assert.equal(fullAttempt.ok, false);
    assert.equal(fullAttempt.reason, 'column_full');
    assert.equal(fullAttempt.state, state);

    const outOfBounds = applyMove(state, 7);
    assert.equal(outOfBounds.ok, false);
    assert.equal(outOfBounds.reason, 'out_of_bounds');
  });

  it('detects horizontal, vertical, and both diagonal wins', () => {
    // Horizontal win for R on bottom row: cols 0,1,2,3
    const hWin = playMoves([0, 0, 1, 1, 2, 2, 3]);
    assert.equal(hWin.status, 'won');
    assert.equal(hWin.winner, 'R');
    assert.equal(hWin.winningCells.length, 4);

    // Vertical win for R in col 4
    const vWin = playMoves([4, 5, 4, 5, 4, 5, 4]);
    assert.equal(vWin.status, 'won');
    assert.equal(vWin.winner, 'R');

    // Diagonal up-right (/) win for R: (5,0), (4,1), (3,2), (2,3)
    const diagUp = playMoves([
      0, // R (5,0)
      1, // Y (5,1)
      1, // R (4,1)
      2, // Y (5,2)
      2, // R (4,2)
      3, // Y (5,3)
      2, // R (3,2)
      3, // Y (4,3)
      3, // R (3,3)
      6, // Y (5,6)
      3, // R (2,3) -> diagonal /
    ]);
    assert.equal(diagUp.status, 'won');
    assert.equal(diagUp.winner, 'R');

    // Diagonal down-right (\) win for R: (2,0), (3,1), (4,2), (5,3)
    const diagDown = playMoves([
      3, // R (5,3)
      2, // Y (5,2)
      2, // R (4,2)
      1, // Y (5,1)
      1, // R (4,1)
      0, // Y (5,0)
      1, // R (3,1)
      0, // Y (4,0)
      0, // R (3,0)
      6, // Y (5,6)
      0, // R (2,0) -> diagonal \
    ]);
    assert.equal(diagDown.status, 'won');
    assert.equal(diagDown.winner, 'R');

    // Post-terminal moves rejected
    const afterWin = applyMove(diagDown, 5);
    assert.equal(afterWin.ok, false);
    assert.equal(afterWin.reason, 'game_over');
  });

  it('ends in a draw only when all 42 slots fill without a four-in-a-row', () => {
    const drawSequence = [
      // Fill cols 0 & 2 alternating without 4-in-a-row
      0, 2, 2, 0, 0, 2, 2, 0, 0, 2, 2, 0,
      // Fill cols 1 & 3
      1, 3, 3, 1, 1, 3, 3, 1, 1, 3, 3, 1,
      // Fill cols 4 & 6
      4, 6, 6, 4, 4, 6, 6, 4, 4, 6, 6, 4,
      // Fill col 5
      5, 5, 5, 5, 5, 5,
    ];
    assert.equal(drawSequence.length, 42);

    let state = createInitialState({ mode: 'local-two-player' });
    for (let i = 0; i < drawSequence.length; i += 1) {
      const res = applyMove(state, drawSequence[i]);
      assert.equal(res.ok, true, `Move ${i} col ${drawSequence[i]} failed`);
      state = res.state;
      if (i < 41) {
        assert.equal(state.status, 'playing', `Unexpected early end at move ${i}`);
      }
    }
    assert.equal(state.status, 'draw');
    assert.equal(state.winner, null);
    assert.equal(findWinningCells(state.board), null);
    assert.deepEqual(getLegalColumns(state), []);
  });

  it('AI takes immediate win, blocks opponent threat, and is deterministic for fixed seed', () => {
    // R threatens immediate horizontal win at col 3
    const threatState = playMoves([0, 6, 1, 6, 2], { mode: 'computer', difficulty: 'medium' });
    assert.equal(threatState.currentPlayer, 'Y');
    const blockMove = chooseAiMove(threatState, createRng(10));
    assert.equal(blockMove, 3);

    // Y has immediate vertical win in col 6
    const winState = playMoves([0, 6, 1, 6, 5, 6, 4], { mode: 'computer', difficulty: 'hard' });
    assert.equal(winState.currentPlayer, 'Y');
    const winMove = chooseAiMove(winState, createRng(10));
    assert.equal(winMove, 6);

    // Determinism across difficulties
    for (const difficulty of ['easy', 'medium', 'hard']) {
      const init = createInitialState({ mode: 'computer', difficulty });
      const m1 = chooseAiMove(init, createRng('c4-seed'));
      const m2 = chooseAiMove(init, createRng('c4-seed'));
      assert.equal(m1, m2);
      assert.equal(isValidMove(init, m1), true);
    }
  });
});
