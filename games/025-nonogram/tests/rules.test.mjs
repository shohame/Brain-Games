import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createRng } from '../../../shared/js/rng.js';
import {
  EMPTY,
  FILLED,
  CROSSED,
  computeLineClues,
  countSolutions,
  generatePuzzle,
  getLineStatuses,
  createStateFromSolution,
  setCellState,
  applyHint,
  undoMove,
  restartCurrentPuzzle,
} from '../rules.js';

describe('025 Nonogram rules engine', () => {
  it('computes run-length clues accurately for empty, single, multi-run, and full lines', () => {
    assert.deepEqual(computeLineClues([0, 0, 0, 0, 0]), [0]);
    assert.deepEqual(computeLineClues([1, 1, 1, 1, 1]), [5]);
    assert.deepEqual(computeLineClues([1, 0, 1, 1, 0]), [1, 2]);
    assert.deepEqual(computeLineClues([1, 1, 2, 1, 2]), [2, 1]); // CROSSED (2) treated as non-filled
  });

  it('generates deterministic uniquely solvable Nonograms across 5x5, 7x7, and 10x10', () => {
    for (const [diff, expectedSize] of [['easy', 5], ['medium', 7], ['hard', 10]]) {
      const p1 = generatePuzzle(diff, createRng(`nono-unit-${diff}`));
      const p2 = generatePuzzle(diff, createRng(`nono-unit-${diff}`));
      assert.equal(p1.size, expectedSize);
      assert.deepEqual(p1.solution, p2.solution);
      assert.equal(countSolutions(p1.rowClues, p1.colClues, 2), 1);
      assert.equal(getLineStatuses(p1.rowClues, p1.colClues, p1.solution).solved, true);
    }
  });

  it('tracks line match/error states, ignores cross-outs for win check, and supports hint, undo, and restart', () => {
    // Simple 3x3 cross:
    const sol = [
      [0, 1, 0],
      [1, 1, 1],
      [0, 1, 0],
    ];
    const s0 = createStateFromSolution(sol);
    assert.deepEqual(s0.rowClues, [[1], [3], [1]]);
    assert.deepEqual(s0.colClues, [[1], [3], [1]]);

    // Over-filling row 0 (clue [1]) with 2 shaded cells flags error
    const sErr = setCellState(setCellState(s0, 0, 0, FILLED).state, 0, 1, FILLED).state;
    assert.equal(getLineStatuses(sErr.rowClues, sErr.colClues, sErr.grid).rowStatus[0], 'error');

    // Fill exact solution + add a CROSSED mark in (0,0) -> still wins!
    const nearWin = [
      [CROSSED, FILLED, EMPTY],
      [FILLED, FILLED, FILLED],
      [EMPTY, EMPTY, EMPTY],
    ];
    const sNear = createStateFromSolution(sol, { grid: nearWin });
    assert.equal(sNear.status, 'playing');

    const hinted = applyHint(sNear, [2, 1]);
    assert.equal(hinted.ok, true);
    assert.equal(hinted.state.status, 'won');
    assert.equal(hinted.state.hintsUsed, 1);

    // Undo works on non-terminal move; restart clears grid
    const sOne = setCellState(s0, 1, 1, FILLED).state;
    const undone = undoMove(sOne);
    assert.equal(undone.ok, true);
    assert.equal(undone.state.grid[1][1], EMPTY);

    const reset = restartCurrentPuzzle(hinted.state);
    assert.equal(reset.status, 'playing');
    assert.equal(reset.grid[1][1], EMPTY);
    assert.equal(reset.hintsUsed, 0);
  });
});
