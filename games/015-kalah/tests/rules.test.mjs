import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createRng } from '../../../shared/js/rng.js';
import {
  HOUSE_COUNT,
  SOUTH_STORE,
  NORTH_STORE,
  oppositePit,
  createInitialState,
  createCustomState,
  getLegalPits,
  applyMove,
  chooseAiMove,
} from '../rules.js';

function totalSeeds(state) {
  return state.houses.reduce((a, b) => a + b, 0);
}

describe('015 Kalah rules engine', () => {
  it('initializes 4-seed (48) and 6-seed (72) boards and rejects invalid moves without mutation', () => {
    const s4 = createInitialState({ seedsPerPit: 4, mode: 'local-two-player' });
    assert.equal(s4.houses.length, HOUSE_COUNT);
    assert.equal(totalSeeds(s4), 48);
    assert.equal(s4.houses[SOUTH_STORE], 0);
    assert.equal(s4.houses[NORTH_STORE], 0);
    assert.deepEqual(getLegalPits(s4), [0, 1, 2, 3, 4, 5]);

    const s6 = createInitialState({ seedsPerPit: 6 });
    assert.equal(totalSeeds(s6), 72);

    assert.equal(applyMove(s4, -1).reason, 'out_of_bounds');
    assert.equal(applyMove(s4, 14).reason, 'out_of_bounds');
    assert.equal(applyMove(s4, SOUTH_STORE).reason, 'store_not_playable');
    assert.equal(applyMove(s4, NORTH_STORE).reason, 'store_not_playable');
    assert.equal(applyMove(s4, 7).reason, 'wrong_side');

    const emptyStart = createCustomState([0, 4, 4, 4, 4, 4, 0, 4, 4, 4, 4, 4, 4, 0]);
    const bad = applyMove(emptyStart, 0);
    assert.equal(bad.ok, false);
    assert.equal(bad.reason, 'empty_pit');
    assert.equal(emptyStart.houses[0], 0);
  });

  it('sows into own store, skips opponent store on wrap-around, and awards chained extra turns', () => {
    // Classic opening extra turn: South pit 2 has 4 seeds -> lands in South store 6!
    const s = createInitialState({ seedsPerPit: 4, mode: 'local-two-player' });
    const r1 = applyMove(s, 2);
    assert.equal(r1.ok, true);
    assert.equal(r1.move.extraTurn, true);
    assert.equal(r1.state.currentPlayer, 'S');
    assert.equal(r1.state.houses[SOUTH_STORE], 1);
    assert.equal(r1.state.houses[2], 0);
    assert.equal(r1.state.houses[5], 5);

    // Wrap-around skipping North store (13): South pit 5 holds 9 seeds ->
    // drops into 6 (S store), 7..12, skips 13!, drops into 0, 1 (non-empty, so no opposite capture).
    const wrap = createCustomState([0, 1, 0, 0, 0, 9, 10, 1, 1, 1, 1, 1, 1, 22], { currentPlayer: 'S' });
    const rWrap = applyMove(wrap, 5);
    assert.equal(rWrap.ok, true);
    assert.equal(rWrap.state.houses[NORTH_STORE], 22); // opponent store untouched!
    assert.equal(rWrap.state.houses[SOUTH_STORE], 11);
    assert.equal(rWrap.state.houses[0], 1);
    assert.equal(rWrap.state.houses[1], 2);
    assert.equal(totalSeeds(rWrap.state), 48);
  });

  it('captures landing seed plus opposite pit seeds only when landing in empty own pit across from non-empty pit', () => {
    assert.equal(oppositePit(0), 12);
    assert.equal(oppositePit(4), 8);
    assert.equal(oppositePit(12), 0);

    // South pit 1 has 3 seeds -> lands in empty South pit 4; opposite pit 8 has 6 seeds -> capture 7!
    const capState = createCustomState([2, 3, 1, 1, 0, 1, 10, 2, 6, 2, 2, 2, 2, 14], { currentPlayer: 'S' });
    const rCap = applyMove(capState, 1);
    assert.equal(rCap.ok, true);
    assert.equal(rCap.move.captured, 7);
    assert.equal(rCap.state.houses[4], 0);
    assert.equal(rCap.state.houses[8], 0);
    assert.equal(rCap.state.houses[SOUTH_STORE], 17);
    assert.equal(totalSeeds(rCap.state), 48);

    // Opposite pit empty -> NO capture, single seed remains in pit 4
    const noCapState = createCustomState([2, 3, 1, 1, 0, 1, 10, 2, 0, 2, 2, 2, 8, 14], { currentPlayer: 'S' });
    const rNoCap = applyMove(noCapState, 1);
    assert.equal(rNoCap.ok, true);
    assert.equal(rNoCap.move.captured, 0);
    assert.equal(rNoCap.state.houses[4], 1);
    assert.equal(rNoCap.state.houses[SOUTH_STORE], 10);
  });

  it('sweeps remaining seeds when either side empties and detects win or draw accurately', () => {
    // South has 1 seed in pit 5; sowing lands in store 6, emptying South -> North's 5 seeds sweep to North store
    const endWin = createCustomState([0, 0, 0, 0, 0, 1, 25, 1, 1, 1, 1, 1, 0, 17], { currentPlayer: 'S' });
    const rWin = applyMove(endWin, 5);
    assert.equal(rWin.ok, true);
    assert.equal(rWin.state.status, 'won');
    assert.equal(rWin.state.winner, 'S');
    assert.equal(rWin.state.houses[SOUTH_STORE], 26);
    assert.equal(rWin.state.houses[NORTH_STORE], 22);
    assert.equal(totalSeeds(rWin.state), 48);

    // Draw 24-24 after sweep
    const endDraw = createCustomState([0, 0, 0, 0, 0, 1, 23, 2, 0, 0, 0, 0, 0, 22], { currentPlayer: 'S' });
    const rDraw = applyMove(endDraw, 5);
    assert.equal(rDraw.state.status, 'draw');
    assert.equal(rDraw.state.winner, null);
    assert.equal(rDraw.state.houses[SOUTH_STORE], 24);
    assert.equal(rDraw.state.houses[NORTH_STORE], 24);
  });

  it('AI takes winning extra-turn/capture combos, is deterministic for fixed seed, and conserves seeds in full playout', () => {
    // Pit 5 (1 seed) lands in South store -> empties South -> South wins 26-22 immediately
    // Pit 0 (1 seed) lands in pit 1 -> South does NOT win immediately (North sweeps/plays on)
    const winNow = createCustomState(
      [0, 0, 0, 0, 2, 1, 24, 2, 2, 2, 2, 2, 2, 9],
      { currentPlayer: 'S', difficulty: 'hard' },
    );
    const m1 = chooseAiMove(winNow, createRng(7));
    const m2 = chooseAiMove(winNow, createRng(7));
    assert.equal(m1, m2);
    // Pit 5 gives extra turn (25 in store), then pit 4 finishes!
    assert.equal(m1, 5);

    // Full playout verifying legality & 48-seed conservation every ply
    let sim = createInitialState({ mode: 'computer', difficulty: 'medium', seedsPerPit: 4 });
    const rng = createRng('kalah-sim');
    let plies = 0;
    while (sim.status === 'playing' && plies < 120) {
      const move = chooseAiMove(sim, rng);
      assert.ok(getLegalPits(sim).includes(move));
      const res = applyMove(sim, move);
      assert.equal(res.ok, true);
      sim = res.state;
      assert.equal(totalSeeds(sim), 48);
      plies += 1;
    }
    assert.notEqual(sim.status, 'playing');
  });
});
