import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createRng } from '../../../shared/js/rng.js';
import {
  VALID_SIZES,
  createInitialState,
  countBoxSides,
  getLegalMoves,
  applyMove,
  chooseAiMove,
} from '../rules.js';

describe('012 Dots and Boxes rules engine', () => {
  it('initializes 3x3, 4x4, and 5x5 grids with 2*N*(N+1) legal edges and Player A starting', () => {
    for (const size of VALID_SIZES) {
      const state = createInitialState({ size });
      assert.equal(state.size, size);
      assert.equal(state.currentPlayer, 'A');
      assert.equal(state.status, 'playing');
      assert.equal(getLegalMoves(state).length, 2 * size * (size + 1));
    }
  });

  it('rejects already-claimed, out-of-bounds, and invalid-orientation edges without mutation', () => {
    let state = createInitialState({ size: 3, mode: 'local-two-player' });
    state = applyMove(state, 'h', 0, 0).state;
    const dup = applyMove(state, 'h', 0, 0);
    assert.equal(dup.ok, false);
    assert.equal(dup.reason, 'edge_claimed');
    assert.equal(dup.state, state);

    assert.equal(applyMove(state, 'x', 0, 0).reason, 'invalid_orientation');
    assert.equal(applyMove(state, 'h', 4, 0).reason, 'out_of_bounds');
    assert.equal(applyMove(state, 'v', 0, 4).reason, 'out_of_bounds');
  });

  it('awards 1 box + extra turn on single closure and 2 boxes + extra turn on double closure', () => {
    let state = createInitialState({ size: 3, mode: 'local-two-player' });
    // Close box (0,0) and box (0,1) simultaneously using shared vertical edge v(0,1):
    // Draw outer 6 edges of the 1x2 rectangle: h(0,0), h(1,0), v(0,0), h(0,1), h(1,1), v(0,2)
    for (const [ori, r, c] of [
      ['h', 0, 0], // A
      ['h', 1, 0], // B
      ['v', 0, 0], // A
      ['h', 0, 1], // B
      ['h', 1, 1], // A
      ['v', 0, 2], // B
    ]) {
      const res = applyMove(state, ori, r, c);
      assert.equal(res.ok, true);
      state = res.state;
    }
    assert.equal(state.currentPlayer, 'A');
    assert.equal(countBoxSides(state, 0, 0), 3);
    assert.equal(countBoxSides(state, 0, 1), 3);

    // A draws shared edge v(0,1) -> closes BOTH boxes (0,0) and (0,1) and keeps turn!
    const doubleClose = applyMove(state, 'v', 0, 1);
    assert.equal(doubleClose.ok, true);
    assert.equal(doubleClose.move.completed.length, 2);
    assert.equal(doubleClose.state.boxScores.A, 2);
    assert.equal(doubleClose.state.currentPlayer, 'A'); // extra turn!
  });

  it('finishes a complete 3x3 match with winner and rejects further moves', () => {
    let state = createInitialState({ size: 3, mode: 'local-two-player' });
    const rng = createRng('dab-full-match');
    while (state.status === 'playing') {
      const mv = rng.pick(getLegalMoves(state));
      const res = applyMove(state, mv.orientation, mv.row, mv.col);
      assert.equal(res.ok, true);
      state = res.state;
    }
    assert.equal(state.boxScores.A + state.boxScores.B, 9);
    assert.equal(state.status, 'won');
    assert.equal(state.winner, state.boxScores.A > state.boxScores.B ? 'A' : 'B');
    assert.equal(applyMove(state, 'h', 0, 0).reason, 'game_over');
  });

  it('AI claims 3-sided boxes, plays safe moves when available, and is deterministic', () => {
    let state = createInitialState({ size: 3, mode: 'computer', difficulty: 'medium' });
    // Create a 3-sided box at (0,0) for AI (B) to claim
    state = applyMove(state, 'h', 0, 0).state; // A
    state = applyMove(state, 'h', 2, 2).state; // B
    state = applyMove(state, 'h', 1, 0).state; // A
    state = applyMove(state, 'v', 2, 3).state; // B
    state = applyMove(state, 'v', 0, 0).state; // A -> now box (0,0) has 3 sides, B's turn!

    const aiMv = chooseAiMove(state, createRng(1));
    assert.deepEqual(aiMv, { orientation: 'v', row: 0, col: 1 });

    // Determinism across all difficulties
    for (const difficulty of ['easy', 'medium', 'hard']) {
      const init = createInitialState({ size: 3, mode: 'computer', difficulty });
      const m1 = chooseAiMove(init, createRng('dab-seed'));
      const m2 = chooseAiMove(init, createRng('dab-seed'));
      assert.deepEqual(m1, m2);
      assert.equal(applyMove(init, m1.orientation, m1.row, m1.col).ok, true);
    }
  });
});
