import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createRng } from '../../../shared/js/rng.js';
import {
  countStones,
  createInitialState,
  createCustomState,
  getLegalActions,
  applyAction,
  chooseAiAction,
} from '../rules.js';

describe('020 Konane rules engine', () => {
  it('initializes alternating checkerboards (6x6, 8x8, 10x10) and enforces two-step opening removals', () => {
    const s6 = createInitialState({ size: 6, mode: 'local-two-player' });
    assert.deepEqual(countStones(s6.board), { B: 18, W: 18 });
    assert.equal(s6.phase, 'remove_black');
    assert.equal(getLegalActions(s6).length, 4); // (2,2), (3,3), (0,0), (5,5)

    // Non-center/non-corner Black stone rejected without mutation
    const badRemove = applyAction(s6, { type: 'remove', pos: [0, 2] });
    assert.equal(badRemove.ok, false);
    assert.equal(s6.board[0][2], 'B');

    // Black removes (2,2) -> White must remove orthogonally adjacent White stone
    const afterB = applyAction(s6, { type: 'remove', pos: [2, 2] });
    assert.equal(afterB.ok, true);
    assert.equal(afterB.state.phase, 'remove_white');
    assert.equal(afterB.state.currentPlayer, 'W');
    assert.equal(getLegalActions(afterB.state).length, 4); // (1,2), (3,2), (2,1), (2,3)

    // Diagonal White stone rejected
    assert.equal(applyAction(afterB.state, { type: 'remove', pos: [0, 1] }).ok, false);

    // White removes (2,3) -> enters play phase with Black to jump
    const afterW = applyAction(afterB.state, { type: 'remove', pos: [2, 3] });
    assert.equal(afterW.ok, true);
    assert.equal(afterW.state.phase, 'play');
    assert.equal(afterW.state.currentPlayer, 'B');

    const s8 = createInitialState({ size: 8 });
    assert.deepEqual(countStones(s8.board), { B: 32, W: 32 });
    const s10 = createInitialState({ size: 10 });
    assert.deepEqual(countStones(s10.board), { B: 50, W: 50 });
  });

  it('executes single and multi-stone straight orthogonal jumps and rejects diagonals, 90-degree turns, and non-jumps', () => {
    // Row 2: B(2,0), W(2,1), empty(2,2), W(2,3), empty(2,4), null(2,5)
    // Also W(1,2) and null(0,2) to verify 90-degree turn (2,0)->(0,2) is forbidden!
    const board = Array.from({ length: 6 }, () => Array(6).fill(null));
    board[2][0] = 'B';
    board[2][1] = 'W';
    board[2][3] = 'W';
    board[1][2] = 'W';
    board[5][5] = 'W';
    board[5][4] = 'B';

    const s = createCustomState(board, { phase: 'play', currentPlayer: 'B' });
    const legal = getLegalActions(s);

    // Double straight jump (2,0) -> (2,4) capturing both (2,1) and (2,3)
    const doubleJump = legal.find(
      (a) => a.type === 'jump' && a.from[0] === 2 && a.from[1] === 0 && a.to[0] === 2 && a.to[1] === 4,
    );
    assert.ok(doubleJump);
    assert.equal(doubleJump.captured.length, 2);

    // 90-degree bent jump (2,0) -> (0,2) MUST NOT exist
    assert.equal(
      applyAction(s, { type: 'jump', from: [2, 0], to: [0, 2] }).ok,
      false,
    );
    // Non-capturing step (2,0) -> (1,0) MUST NOT exist
    assert.equal(
      applyAction(s, { type: 'jump', from: [2, 0], to: [1, 0] }).ok,
      false,
    );

    const res = applyAction(s, doubleJump);
    assert.equal(res.ok, true);
    assert.equal(res.state.board[2][0], null);
    assert.equal(res.state.board[2][1], null);
    assert.equal(res.state.board[2][3], null);
    assert.equal(res.state.board[2][4], 'B');
  });

  it('awards immediate win when opponent has zero legal jumps and AI plays legally and deterministically', () => {
    const board = Array.from({ length: 6 }, () => Array(6).fill(null));
    board[0][0] = 'B';
    board[0][1] = 'W';
    // After B jumps (0,0)->(0,2), W has 0 stones / 0 moves -> B wins immediately
    const s = createCustomState(board, { phase: 'play', currentPlayer: 'B', difficulty: 'hard' });
    const m1 = chooseAiAction(s, createRng(21));
    const m2 = chooseAiAction(s, createRng(21));
    assert.deepEqual(m1, m2);
    assert.deepEqual(m1.to, [0, 2]);
    const res = applyAction(s, m1);
    assert.equal(res.ok, true);
    assert.equal(res.state.status, 'won');
    assert.equal(res.state.winner, 'B');

    // Full 6x6 AI vs AI playout finishes cleanly with a definite winner (no draws in Konane!)
    let sim = createInitialState({ size: 6, mode: 'computer', difficulty: 'medium' });
    const rng = createRng('konane-sim');
    let plies = 0;
    while (sim.status === 'playing' && plies < 60) {
      const act = chooseAiAction(sim, rng);
      assert.ok(act);
      const r = applyAction(sim, act);
      assert.equal(r.ok, true);
      sim = r.state;
      plies += 1;
    }
    assert.equal(sim.status, 'won');
  });
});
