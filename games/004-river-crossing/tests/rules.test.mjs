import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  OPTIMAL_TRIPS,
  createInitialState,
  checkBankHazard,
  isValidState,
  isSolved,
  selectPassenger,
  getLegalTrips,
  applyTrip,
  undoTrip,
  solveShortestPath,
} from '../rules.js';

describe('004 Wolf Sheep and Carrot rules engine', () => {
  it('starts safely with all entities on the left bank and only sheep crossing legal first', () => {
    const state = createInitialState();
    assert.equal(isValidState(state), true);
    assert.equal(isSolved(state), false);
    assert.deepEqual(state.positions, {
      farmer: 'left',
      wolf: 'left',
      sheep: 'left',
      carrot: 'left',
    });

    const legal = getLegalTrips(state);
    assert.equal(legal.length, 1);
    assert.equal(legal[0].passenger, 'sheep');
    assert.equal(legal[0].to, 'right');
  });

  it('rejects leaving wolf+sheep or sheep+carrot alone unsupervised without mutating state', () => {
    const init = createInitialState();

    // Farmer alone leaves wolf + sheep (and sheep + carrot)
    const alone = applyTrip(init, null);
    assert.equal(alone.ok, false);
    assert.equal(alone.reason, 'wolf_eats_sheep');
    assert.equal(alone.state, init);

    // Taking wolf leaves sheep + carrot
    const takeWolf = applyTrip(init, 'wolf');
    assert.equal(takeWolf.ok, false);
    assert.equal(takeWolf.reason, 'sheep_eats_carrot');

    // Taking carrot leaves wolf + sheep
    const takeCarrot = applyTrip(init, 'carrot');
    assert.equal(takeCarrot.ok, false);
    assert.equal(takeCarrot.reason, 'wolf_eats_sheep');
  });

  it('solves using the documented 7-trip path and locks state after winning', () => {
    // F+S ->, F <-, F+W ->, F+S <-, F+C ->, F <-, F+S ->
    const path = ['sheep', null, 'wolf', 'sheep', 'carrot', null, 'sheep'];
    let state = createInitialState();

    for (let i = 0; i < path.length; i += 1) {
      const passenger = path[i];
      if (passenger !== null) {
        const sel = selectPassenger(state, passenger);
        assert.equal(sel.ok, true);
        state = sel.state;
      }
      const res = applyTrip(state);
      assert.equal(res.ok, true, `Trip ${i + 1} (${passenger}) failed: ${res.reason}`);
      state = res.state;
    }

    assert.equal(state.moveCount, OPTIMAL_TRIPS);
    assert.equal(state.status, 'won');
    assert.equal(isSolved(state), true);
    assert.deepEqual(getLegalTrips(state), []);

    // Cannot move after winning
    const afterWin = applyTrip(state, null);
    assert.equal(afterWin.ok, false);
    assert.equal(afterWin.reason, 'game_over');
  });

  it('rejects boarding items on opposite bank and prevents invalid states from yielding a false win', () => {
    let state = createInitialState();
    state = applyTrip(state, 'sheep').state;
    state = applyTrip(state, null).state; // farmer on left, sheep on right

    const wrongBankSelect = selectPassenger(state, 'sheep');
    assert.equal(wrongBankSelect.ok, false);
    assert.equal(wrongBankSelect.reason, 'wrong_bank');

    const wrongBankTrip = applyTrip(state, 'sheep');
    assert.equal(wrongBankTrip.ok, false);
    assert.equal(wrongBankTrip.reason, 'wrong_bank');

    // Crafted invalid states must fail isValidState and isSolved
    const fakeWinBadPassenger = {
      positions: { farmer: 'right', wolf: 'right', sheep: 'right', carrot: 'right' },
      boatPassenger: 'dragon',
      moveCount: 1,
      optimalTrips: 7,
      status: 'won',
      history: [],
    };
    assert.equal(isValidState(fakeWinBadPassenger), false);
    assert.equal(isSolved(fakeWinBadPassenger), false);

    const hazardCheck = checkBankHazard({
      farmer: 'left',
      wolf: 'right',
      sheep: 'right',
      carrot: 'left',
    });
    assert.equal(hazardCheck.safe, false);
    assert.equal(hazardCheck.hazard, 'wolf_eats_sheep');
  });

  it('BFS solver proves 7-trip solvability from start and solves intermediate states, and undo restores cleanly', () => {
    const start = createInitialState();
    const solution = solveShortestPath(start);
    assert.ok(Array.isArray(solution));
    assert.equal(solution.length, 7);

    let state = start;
    for (const step of solution) {
      const res = applyTrip(state, step.passenger);
      assert.equal(res.ok, true);
      state = res.state;
    }
    assert.equal(isSolved(state), true);

    const undone = undoTrip(state);
    assert.equal(undone.ok, true);
    assert.equal(undone.state.status, 'playing');
    assert.equal(undone.state.moveCount, 6);
    const remaining = solveShortestPath(undone.state);
    assert.equal(remaining.length, 1);
    assert.equal(remaining[0].passenger, 'sheep');
  });
});
