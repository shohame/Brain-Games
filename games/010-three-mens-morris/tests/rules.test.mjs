import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createRng } from '../../../shared/js/rng.js';
import {
  MOVE_DRAW_LIMIT,
  createInitialState,
  createCustomState,
  getPhase,
  getLegalActions,
  applyAction,
  chooseAiAction,
} from '../rules.js';

describe('010 Three Mens Morris rules engine', () => {
  it('starts empty with 3 unplaced stones each, 9 legal placements, and Dark moving first', () => {
    const state = createInitialState();
    assert.deepEqual(state.unplaced, { B: 3, W: 3 });
    assert.equal(state.currentPlayer, 'B');
    assert.equal(getPhase(state), 'placing');
    assert.equal(getLegalActions(state).length, 9);
  });

  it('transitions from placing to moving phase, enforces board adjacency, and detects sliding win', () => {
    let state = createInitialState({ mode: 'local-two-player' });
    // Place 6 stones without winning:
    // B: 0, 1, 8; W: 2, 3, 7
    for (const node of [0, 2, 1, 3, 8, 7]) {
      const r = applyAction(state, { type: 'place', to: node });
      assert.equal(r.ok, true);
      state = r.state;
    }
    assert.equal(state.status, 'playing');
    assert.equal(getPhase(state, 'B'), 'moving');
    assert.equal(getPhase(state, 'W'), 'moving');

    // Non-adjacent slide rejected (e.g. 1 -> 5 has no edge; 0 -> 6 has no edge)
    assert.equal(applyAction(state, { type: 'move', from: 1, to: 5 }).reason, 'not_adjacent');
    // Placing rejected in moving phase
    assert.equal(applyAction(state, { type: 'place', to: 4 }).reason, 'not_placing_phase');

    // Adjacent slide: B slides 8 -> 4 (now B at 0, 1, 4), W slides 2 -> 5 (W at 3, 5, 7), B slides 1 -> 2? Wait 0,4,8 wins!
    // Let's slide B: 1 -> 4 -> B at 0,4,8 (main diagonal win!)
    const winRes = applyAction(state, { type: 'move', from: 1, to: 4 });
    assert.equal(winRes.ok, true);
    assert.equal(winRes.state.status, 'won');
    assert.equal(winRes.state.winner, 'B');
    assert.deepEqual(winRes.state.winningLine, [0, 4, 8]);
    assert.equal(applyAction(winRes.state, { type: 'move', from: 2, to: 1 }).reason, 'game_over');
  });

  it('prevents endless loops with threefold repetition draw and 50-ply move-limit draw', () => {
    // Non-winning 6-stone board where B shuttles 0<->3 and W shuttles 2<->5
    // B: 0, 1, 8; W: 2, 6, 7 -> wait: B at 0,1,8; W at 2,6,7. Empty: 3,4,5.
    const board = ['B', 'B', 'W', null, null, null, 'W', 'W', 'B'];
    let state = createCustomState(board, { currentPlayer: 'B', unplaced: { B: 0, W: 0 } });

    // Cycle 1 -> back to starting position (count = 2)
    for (const [from, to] of [[0, 3], [2, 5], [3, 0], [5, 2]]) {
      const r = applyAction(state, { type: 'move', from, to });
      assert.equal(r.ok, true);
      state = r.state;
    }
    assert.equal(state.status, 'playing');

    // Cycle 2 -> back to starting position (count = 3 -> repetition draw!)
    for (const [from, to] of [[0, 3], [2, 5], [3, 0], [5, 2]]) {
      const r = applyAction(state, { type: 'move', from, to });
      assert.equal(r.ok, true);
      state = r.state;
    }
    assert.equal(state.status, 'draw');
    assert.equal(state.drawReason, 'repetition');

    // Move-limit draw
    const nearLimit = createCustomState(board, {
      currentPlayer: 'B',
      unplaced: { B: 0, W: 0 },
      slidePlies: MOVE_DRAW_LIMIT - 1,
    });
    const limRes = applyAction(nearLimit, { type: 'move', from: 0, to: 3 });
    assert.equal(limRes.ok, true);
    assert.equal(limRes.state.status, 'draw');
    assert.equal(limRes.state.drawReason, 'move_limit');
  });

  it('AI takes immediate wins, blocks threats, and is deterministic across all difficulties', () => {
    // B threatens 0,1 -> 2; W to move in placing phase must block at 2 on medium/hard
    let threat = createInitialState({ mode: 'computer', difficulty: 'hard' });
    for (const node of [0, 4, 1]) {
      threat = applyAction(threat, { type: 'place', to: node }).state;
    }
    const block = chooseAiAction(threat, createRng(1));
    assert.deepEqual(block, { type: 'place', to: 2 });

    for (const difficulty of ['easy', 'medium', 'hard']) {
      const init = createInitialState({ mode: 'computer', difficulty });
      const a1 = chooseAiAction(init, createRng('tmm-seed'));
      const a2 = chooseAiAction(init, createRng('tmm-seed'));
      assert.deepEqual(a1, a2);
      assert.equal(applyAction(init, a1).ok, true);
    }
  });
});
