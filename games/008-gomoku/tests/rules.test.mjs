import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createRng } from '../../../shared/js/rng.js';
import {
  BOARD_SIZE,
  createInitialState,
  isValidMove,
  getLegalMoves,
  applyMove,
  chooseAiMove,
} from '../rules.js';

function playMoves(coords, options = { mode: 'local-two-player' }) {
  let state = createInitialState(options);
  for (const [r, c] of coords) {
    const res = applyMove(state, r, c);
    assert.equal(res.ok, true, `Move (${r},${c}) failed: ${res.reason}`);
    state = res.state;
  }
  return state;
}

describe('008 Gomoku (Freestyle 15x15) rules engine', () => {
  it('initializes empty 15x15 board (225 moves) with Dark starting', () => {
    const state = createInitialState();
    assert.equal(state.size, BOARD_SIZE);
    assert.equal(state.currentPlayer, 'B');
    assert.equal(state.status, 'playing');
    assert.equal(getLegalMoves(state).length, 225);
  });

  it('rejects occupied, out-of-bounds, and post-terminal moves without mutation', () => {
    let state = createInitialState({ mode: 'local-two-player' });
    state = applyMove(state, 7, 7).state;
    const occ = applyMove(state, 7, 7);
    assert.equal(occ.ok, false);
    assert.equal(occ.reason, 'cell_occupied');
    assert.equal(occ.state, state);

    assert.equal(applyMove(state, -1, 0).reason, 'out_of_bounds');
    assert.equal(applyMove(state, 15, 0).reason, 'out_of_bounds');
    assert.equal(isValidMove(state, 7, 7), false);
  });

  it('detects 5-in-a-row horizontally, vertically, and both diagonals (plus 6+ overlines)', () => {
    // Horizontal win for B on row 7: (7,3..7)
    const hWin = playMoves([
      [7, 3], [0, 0],
      [7, 4], [0, 1],
      [7, 5], [0, 2],
      [7, 6], [0, 3],
      [7, 7],
    ]);
    assert.equal(hWin.status, 'won');
    assert.equal(hWin.winner, 'B');
    assert.equal(hWin.winningCells.length, 5);
    assert.equal(applyMove(hWin, 1, 1).reason, 'game_over');

    // Vertical win for B on col 5: (2..6, 5)
    const vWin = playMoves([
      [2, 5], [0, 0],
      [3, 5], [0, 1],
      [4, 5], [0, 2],
      [5, 5], [0, 3],
      [6, 5],
    ]);
    assert.equal(vWin.status, 'won');
    assert.equal(vWin.winner, 'B');

    // Diagonal \ win: (3,3)..(7,7)
    const d1Win = playMoves([
      [3, 3], [0, 0],
      [4, 4], [0, 1],
      [5, 5], [0, 2],
      [6, 6], [0, 3],
      [7, 7],
    ]);
    assert.equal(d1Win.status, 'won');
    assert.equal(d1Win.winner, 'B');

    // Diagonal / win + overline (6 in a row by bridging two 3/2 segments): (10,2),(9,3),(8,4),(6,6),(5,7) then (7,5)
    const d2Overline = playMoves([
      [10, 2], [0, 0],
      [9, 3], [0, 1],
      [8, 4], [0, 2],
      [6, 6], [0, 3],
      [5, 7], [1, 0],
      [7, 5],
    ]);
    assert.equal(d2Overline.status, 'won');
    assert.equal(d2Overline.winner, 'B');
    assert.equal(d2Overline.winningCells.length, 6);
  });

  it('AI takes immediate 5-in-a-row win, blocks 4-in-a-row threat, and is deterministic for fixed seed', () => {
    // B has 4 in a row at (7,3..6) with (7,2) blocked by W -> W MUST block at (7,7)
    const threat = playMoves(
      [
        [7, 3], [7, 2],
        [7, 4], [0, 0],
        [7, 5], [0, 1],
        [7, 6],
      ],
      { mode: 'computer', difficulty: 'hard' },
    );
    assert.equal(threat.currentPlayer, 'W');
    const block = chooseAiMove(threat, createRng(1));
    assert.deepEqual(block, { row: 7, col: 7 });

    // W has 4 in a row at (5,5..8) -> W takes immediate win
    const winState = playMoves(
      [
        [0, 0], [5, 5],
        [0, 1], [5, 6],
        [0, 2], [5, 7],
        [0, 3], [5, 8],
        [1, 0],
      ],
      { mode: 'computer', difficulty: 'medium' },
    );
    const winMv = chooseAiMove(winState, createRng(1));
    const afterWin = applyMove(winState, winMv.row, winMv.col);
    assert.equal(afterWin.ok, true);
    assert.equal(afterWin.state.status, 'won');
    assert.equal(afterWin.state.winner, 'W');

    // Determinism across difficulties
    for (const difficulty of ['easy', 'medium', 'hard']) {
      const s = playMoves([[7, 7]], { mode: 'computer', difficulty });
      const m1 = chooseAiMove(s, createRng('gom-seed'));
      const m2 = chooseAiMove(s, createRng('gom-seed'));
      assert.deepEqual(m1, m2);
      assert.equal(isValidMove(s, m1.row, m1.col), true);
    }
  });
});
