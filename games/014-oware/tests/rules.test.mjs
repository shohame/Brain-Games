import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createRng } from '../../../shared/js/rng.js';
import {
  PIT_COUNT,
  TOTAL_SEEDS,
  createInitialState,
  createCustomState,
  getSideSeeds,
  getLegalPits,
  applyMove,
  chooseAiMove,
} from '../rules.js';

function totalSeeds(state) {
  return state.pits.reduce((a, b) => a + b, 0) + state.stores.S + state.stores.N;
}

describe('014 Oware rules engine', () => {
  it('initializes 12 pits x 4 seeds = 48, South starts with 6 legal pits, and rejects invalid moves', () => {
    const s = createInitialState({ mode: 'local-two-player' });
    assert.equal(s.pits.length, PIT_COUNT);
    assert.equal(totalSeeds(s), TOTAL_SEEDS);
    assert.equal(s.currentPlayer, 'S');
    assert.deepEqual(getLegalPits(s), [0, 1, 2, 3, 4, 5]);

    assert.equal(applyMove(s, -1).reason, 'out_of_bounds');
    assert.equal(applyMove(s, 12).reason, 'out_of_bounds');
    assert.equal(applyMove(s, 6).reason, 'wrong_side');

    const custom = createCustomState([0, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4]);
    const bad = applyMove(custom, 0);
    assert.equal(bad.ok, false);
    assert.equal(bad.reason, 'empty_pit');
    assert.equal(custom.pits[0], 0);
  });

  it('sows counter-clockwise, skips starting pit on 12+ seeds, and conserves all 48 seeds', () => {
    const pits = [1, 1, 13, 1, 1, 1, 5, 5, 5, 5, 5, 5];
    const s = createCustomState(pits, { S: 0, N: 0 }, { currentPlayer: 'S' });
    const res = applyMove(s, 2);
    assert.equal(res.ok, true);
    assert.equal(res.state.pits[2], 0);
    assert.equal(res.state.pits[3], 3);
    assert.equal(res.state.pits[4], 3);
    assert.equal(res.state.pits[5], 2);
    assert.equal(res.state.pits[0], 2);
    assert.equal(res.state.pits[1], 2);
    assert.equal(res.state.pits[6], 6);
    assert.equal(totalSeeds(res.state), TOTAL_SEEDS);
  });

  it('captures backward chains of 2s and 3s on opponent side only', () => {
    const pits = [4, 4, 4, 4, 4, 3, 1, 2, 1, 5, 5, 5];
    const s = createCustomState(pits, { S: 3, N: 3 }, { currentPlayer: 'S' });
    const res = applyMove(s, 4);
    assert.equal(res.ok, true);
    assert.equal(res.move.captured, 7);
    assert.equal(res.move.grandSlamForgiven, false);
    assert.equal(res.state.pits[6], 0);
    assert.equal(res.state.pits[7], 0);
    assert.equal(res.state.pits[8], 0);
    assert.equal(res.state.pits[5], 4);
    assert.equal(res.state.stores.S, 10);
    assert.equal(totalSeeds(res.state), TOTAL_SEEDS);
  });

  it('Grand Slam allows the move but preserves all opponent seeds with zero capture', () => {
    const pits = [4, 4, 4, 4, 4, 2, 1, 2, 0, 0, 0, 0];
    const s = createCustomState(pits, { S: 12, N: 11 }, { currentPlayer: 'S' });
    const res = applyMove(s, 5);
    assert.equal(res.ok, true);
    assert.equal(res.move.captured, 0);
    assert.equal(res.move.grandSlamForgiven, true);
    assert.equal(res.state.pits[6], 2);
    assert.equal(res.state.pits[7], 3);
    assert.equal(res.state.stores.S, 12);
    assert.equal(getSideSeeds(res.state.pits, 'N'), 5);
    assert.equal(totalSeeds(res.state), TOTAL_SEEDS);
  });

  it('enforces mandatory feeding when opponent is empty and collects seeds when unfeedable', () => {
    const pits = [1, 0, 0, 0, 0, 2, 0, 0, 0, 0, 0, 0];
    const s = createCustomState(pits, { S: 22, N: 23 }, { currentPlayer: 'S' });
    assert.deepEqual(getLegalPits(s), [5]);
    assert.equal(applyMove(s, 0).reason, 'must_feed_opponent');
    const fed = applyMove(s, 5);
    assert.equal(fed.ok, true);
    assert.equal(getSideSeeds(fed.state.pits, 'N'), 2);

    const unfeedable = createCustomState([1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], { S: 23, N: 24 }, { currentPlayer: 'S' });
    assert.equal(unfeedable.status, 'draw');
    assert.equal(unfeedable.endReason, 'unfeedable');
    assert.equal(unfeedable.stores.S, 24);
    assert.equal(unfeedable.stores.N, 24);
  });

  it('detects 25-seed majority win and threefold repetition cycle split', () => {
    const pitsWin = [0, 0, 0, 0, 0, 1, 2, 4, 0, 0, 0, 0];
    const sWin = createCustomState(pitsWin, { S: 22, N: 19 }, { currentPlayer: 'S' });
    const resWin = applyMove(sWin, 5);
    assert.equal(resWin.ok, true);
    assert.equal(resWin.state.stores.S, 25);
    assert.equal(resWin.state.status, 'won');
    assert.equal(resWin.state.winner, 'S');
    assert.equal(resWin.state.endReason, 'majority');

    let loop = createCustomState([0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1], { S: 23, N: 23 }, { currentPlayer: 'S' });
    let steps = 0;
    while (loop.status === 'playing' && steps < 40) {
      const legal = getLegalPits(loop);
      loop = applyMove(loop, legal[0]).state;
      steps += 1;
    }
    assert.equal(loop.status, 'draw');
    assert.equal(loop.endReason, 'cycle');
    assert.equal(loop.stores.S, 24);
    assert.equal(loop.stores.N, 24);
    assert.equal(totalSeeds(loop), TOTAL_SEEDS);
  });

  it('AI picks legal winning capture, is deterministic with fixed RNG, and conserves seeds in full playout', () => {
    const tactical = createCustomState(
      [1, 0, 0, 0, 0, 1, 2, 4, 4, 4, 0, 0],
      { S: 22, N: 10 },
      { currentPlayer: 'S', difficulty: 'hard' },
    );
    const m1 = chooseAiMove(tactical, createRng(42));
    const m2 = chooseAiMove(tactical, createRng(42));
    assert.equal(m1, 5);
    assert.equal(m1, m2);

    let sim = createInitialState({ mode: 'computer', difficulty: 'medium' });
    const rng = createRng('oware-sim');
    for (let i = 0; i < 60 && sim.status === 'playing'; i += 1) {
      const move = chooseAiMove(sim, rng);
      assert.ok(getLegalPits(sim).includes(move));
      const r = applyMove(sim, move);
      assert.equal(r.ok, true);
      sim = r.state;
      assert.equal(totalSeeds(sim), TOTAL_SEEDS);
    }
  });
});
