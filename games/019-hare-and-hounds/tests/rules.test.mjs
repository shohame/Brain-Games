import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createRng } from '../../../shared/js/rng.js';
import {
  NODE_COUNT,
  ADJACENCY,
  createInitialState,
  createCustomState,
  getLegalMoves,
  applyMove,
  chooseAiMove,
} from '../rules.js';

describe('019 Hare and Hounds rules engine', () => {
  it('initializes 11-node symmetric graph, Hounds [0,1,3] vs Hare 10, and forbids leftward Hound moves', () => {
    assert.equal(ADJACENCY.length, NODE_COUNT);
    for (let u = 0; u < NODE_COUNT; u += 1) {
      for (const v of ADJACENCY[u]) {
        assert.ok(ADJACENCY[v].includes(u), `Edge ${u}->${v} must be symmetric`);
      }
    }

    const s = createInitialState({ mode: 'local-two-player' });
    assert.deepEqual(s.hounds, [0, 1, 3]);
    assert.equal(s.hare, 10);
    assert.equal(s.currentPlayer, 'D');

    // Move Hound 0 -> 2 (advancing rightward), Hare 10 -> 8, then verify Hound 2 CANNOT move back left to 0
    const s1 = applyMove(s, { from: 0, to: 2 }).state;
    const s2 = applyMove(s1, { from: 10, to: 8 }).state;
    const back = applyMove(s2, { from: 2, to: 0 });
    assert.equal(back.ok, false);
    assert.equal(back.reason, 'illegal_move');
  });

  it('detects Hounds win when Hare is cornered with zero legal moves', () => {
    // Hounds at [7, 8, 9] trap Hare at 10
    const trappedEnd = createCustomState([5, 7, 9], 10, { currentPlayer: 'D' });
    const res = applyMove(trappedEnd, { from: 5, to: 8 });
    assert.equal(res.ok, true);
    assert.equal(res.state.status, 'won');
    assert.equal(res.state.winner, 'D');
    assert.equal(res.state.endReason, 'hare_trapped');

    // Pocket trap: Hounds at [1, 5, 7] trap Hare at 4
    const pocket = createCustomState([1, 5, 7], 4, { currentPlayer: 'H' });
    assert.equal(pocket.status, 'won');
    assert.equal(pocket.winner, 'D');
    assert.equal(pocket.endReason, 'hare_trapped');
  });

  it('detects Hare breakthrough escape and 10-move vertical Hound stall rule (resetting on advance)', () => {
    // Hare slips to col 2 while all Hounds are in col >= 2 -> Hare wins by escape
    const escapePos = createCustomState([5, 6, 7], 8, { currentPlayer: 'H' });
    // Actually move Hare from 8 (col 3) to 4 (col 2)? No 8 doesn't connect to 4; put Hounds at [5, 6, 9] and Hare at 7 -> moves to 4 (col 2 <= minHoundCol 2!)
    const esc = createCustomState([5, 6, 9], 7, { currentPlayer: 'H' });
    const rEsc = applyMove(esc, { from: 7, to: 4 });
    assert.equal(rEsc.ok, true);
    assert.equal(rEsc.state.status, 'won');
    assert.equal(rEsc.state.winner, 'H');
    assert.equal(rEsc.state.endReason, 'hare_escaped');

    // Vertical Hound move increments stallCount; advancing resets to 0; reaching 10 awards Hare win
    const s0 = createInitialState({ mode: 'local-two-player' });
    const vert = applyMove(s0, { from: 1, to: 2 });
    assert.equal(vert.ok, true);
    assert.equal(vert.state.stallCount, 1);

    const afterHare = applyMove(vert.state, { from: 10, to: 8 }).state;
    const adv = applyMove(afterHare, { from: 2, to: 5 });
    assert.equal(adv.ok, true);
    assert.equal(adv.state.stallCount, 0);

    const nearStall = createCustomState([0, 1, 3], 10, { currentPlayer: 'D', stallCount: 9 });
    const stalled = applyMove(nearStall, { from: 1, to: 2 });
    assert.equal(stalled.ok, true);
    assert.equal(stalled.state.status, 'won');
    assert.equal(stalled.state.winner, 'H');
    assert.equal(stalled.state.endReason, 'hound_stall');
  });

  it('Hard AI finds immediate trapping move and immediate escape move deterministically', () => {
    // Hounds at [5, 7, 9], Hare at 10 -> Hound 5 -> 8 wins immediately!
    const trapNow = createCustomState([5, 7, 9], 10, { currentPlayer: 'D', difficulty: 'hard' });
    const m1 = chooseAiMove(trapNow, createRng(13));
    const m2 = chooseAiMove(trapNow, createRng(13));
    assert.deepEqual(m1, m2);
    assert.deepEqual(m1, { from: 5, to: 8 });

    // Hare at 7, Hounds at [5, 6, 9] -> Hare 7 -> 4 escapes immediately!
    const escNow = createCustomState([5, 6, 9], 7, { currentPlayer: 'H', difficulty: 'hard' });
    const hMove = chooseAiMove(escNow, createRng(13));
    assert.deepEqual(hMove, { from: 7, to: 4 });

    // Full AI vs AI game finishes cleanly in legal moves
    let sim = createInitialState({ mode: 'computer', difficulty: 'medium' });
    const rng = createRng('hh-sim');
    let plies = 0;
    while (sim.status === 'playing' && plies < 80) {
      const m = chooseAiMove(sim, rng);
      assert.ok(getLegalMoves(sim).some((cand) => cand.from === m.from && cand.to === m.to));
      sim = applyMove(sim, m).state;
      plies += 1;
    }
    assert.equal(sim.status, 'won');
  });
});
