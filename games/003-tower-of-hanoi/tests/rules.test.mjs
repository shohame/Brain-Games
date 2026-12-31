import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  MIN_DISKS,
  MAX_DISKS,
  getMinMoves,
  createInitialState,
  isSolved,
  isValidMove,
  getLegalMoves,
  applyMove,
  undoMove,
  getOptimalNextMove,
  solveOptimal,
} from '../rules.js';

describe('003 Tower of Hanoi rules engine', () => {
  it('initializes 3 to 8 disks on peg 0 with minMoves = 2^n - 1', () => {
    for (let n = MIN_DISKS; n <= MAX_DISKS; n += 1) {
      const state = createInitialState({ diskCount: n });
      assert.equal(state.diskCount, n);
      assert.equal(state.minMoves, Math.pow(2, n) - 1);
      assert.equal(getMinMoves(n), Math.pow(2, n) - 1);
      assert.equal(state.pegs[0].length, n);
      assert.equal(state.pegs[0][0], n);
      assert.equal(state.pegs[0][n - 1], 1);
      assert.deepEqual(state.pegs[1], []);
      assert.deepEqual(state.pegs[2], []);
      assert.equal(isSolved(state), false);
    }
  });

  it('rejects empty source, same peg, larger-on-smaller, out-of-bounds, and post-win moves', () => {
    let state = createInitialState({ diskCount: 3 });

    const emptySrc = applyMove(state, 1, 2);
    assert.equal(emptySrc.ok, false);
    assert.equal(emptySrc.reason, 'empty_source');

    const samePeg = applyMove(state, 0, 0);
    assert.equal(samePeg.ok, false);
    assert.equal(samePeg.reason, 'same_peg');

    const badBounds = applyMove(state, -1, 2);
    assert.equal(badBounds.ok, false);
    assert.equal(badBounds.reason, 'out_of_bounds');

    // Move disk 1 from 0 -> 2
    state = applyMove(state, 0, 2).state;
    // Try placing disk 2 (peg 0) onto disk 1 (peg 2) -> must reject
    assert.equal(isValidMove(state, 0, 2), false);
    const largerOnSmaller = applyMove(state, 0, 2);
    assert.equal(largerOnSmaller.ok, false);
    assert.equal(largerOnSmaller.reason, 'larger_on_smaller');
    assert.equal(largerOnSmaller.state, state);
  });

  it('solves n=3 with the known 7-move optimal sequence and locks after win', () => {
    const known7 = [
      [0, 2],
      [0, 1],
      [2, 1],
      [0, 2],
      [1, 0],
      [1, 2],
      [0, 2],
    ];
    let state = createInitialState({ diskCount: 3 });
    for (let i = 0; i < known7.length; i += 1) {
      const [from, to] = known7[i];
      const res = applyMove(state, from, to);
      assert.equal(res.ok, true, `Move ${i + 1} (${from}->${to}) failed`);
      state = res.state;
    }
    assert.equal(state.status, 'won');
    assert.equal(state.moveCount, 7);
    assert.deepEqual(state.pegs, [[], [], [3, 2, 1]]);
    assert.deepEqual(getLegalMoves(state), []);
    assert.equal(getOptimalNextMove(state), null);

    const afterWin = applyMove(state, 2, 0);
    assert.equal(afterWin.ok, false);
    assert.equal(afterWin.reason, 'game_over');
  });

  it('solveOptimal and getOptimalNextMove solve every size 3..8 in exactly 2^n - 1 moves', () => {
    for (let n = MIN_DISKS; n <= MAX_DISKS; n += 1) {
      const seq = solveOptimal(n);
      assert.equal(seq.length, getMinMoves(n));

      let state = createInitialState({ diskCount: n });
      for (const step of seq) {
        const hint = getOptimalNextMove(state);
        assert.deepEqual(hint, step);
        const res = applyMove(state, step.from, step.to);
        assert.equal(res.ok, true);
        state = res.state;
      }
      assert.equal(state.status, 'won');
      assert.equal(state.moveCount, getMinMoves(n));
    }
  });

  it('getOptimalNextMove recovers from a suboptimal state and undo restores cleanly', () => {
    let state = createInitialState({ diskCount: 3 });
    // Suboptimal opening: move disk 1 to peg 1 instead of peg 2
    state = applyMove(state, 0, 1).state;
    // Follow getOptimalNextMove until solved
    let steps = 0;
    while (state.status === 'playing' && steps < 20) {
      const hint = getOptimalNextMove(state);
      assert.ok(hint);
      const res = applyMove(state, hint.from, hint.to);
      assert.equal(res.ok, true);
      state = res.state;
      steps += 1;
    }
    assert.equal(state.status, 'won');
    assert.equal(steps, 7); // Optimal recovery from [3,2],[1],[] takes 7 moves

    // Undo brings it back to playing
    const undone = undoMove(state);
    assert.equal(undone.ok, true);
    assert.equal(undone.state.status, 'playing');
    assert.equal(undone.state.moveCount, state.moveCount - 1);
  });
});
