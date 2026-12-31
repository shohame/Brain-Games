import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createRng } from '../../../shared/js/rng.js';
import {
  evaluateCage,
  countSolutions,
  generatePuzzle,
  getBoardStatus,
  createInitialState,
  createStateFromPuzzle,
  setCellValue,
  toggleCellNote,
  applyHint,
  undoMove,
  restartCurrentPuzzle,
} from '../rules.js';

describe('023 Arithmetic Cage Grid rules engine', () => {
  it('generates deterministic uniquely solvable puzzles across 4x4, 5x5, and 6x6', () => {
    for (const [diff, expectedSize] of [['easy', 4], ['medium', 5], ['hard', 6]]) {
      const p1 = generatePuzzle(diff, createRng(`arith-unit-${diff}`));
      const p2 = generatePuzzle(diff, createRng(`arith-unit-${diff}`));
      assert.equal(p1.size, expectedSize);
      assert.deepEqual(p1.solution, p2.solution);
      assert.equal(countSolutions(p1, 2), 1);
      assert.equal(getBoardStatus(p1.size, p1.cages, p1.solution).solved, true);
    }
  });

  it('evaluates +, -, *, /, and = cages accurately and detects row/col duplicates and cage errors', () => {
    assert.equal(evaluateCage({ cells: [[0, 0]], op: '=', target: 3 }, [3]), true);
    assert.equal(evaluateCage({ cells: [[0, 0], [0, 1]], op: '+', target: 7 }, [3, 4]), true);
    assert.equal(evaluateCage({ cells: [[0, 0], [0, 1]], op: '-', target: 2 }, [1, 3]), true);
    assert.equal(evaluateCage({ cells: [[0, 0], [0, 1]], op: '*', target: 12 }, [3, 4]), true);
    assert.equal(evaluateCage({ cells: [[0, 0], [0, 1]], op: '/', target: 2 }, [2, 4]), true);
    assert.equal(evaluateCage({ cells: [[0, 0], [0, 1]], op: '/', target: 2 }, [2, 3]), false);

    const s = createInitialState({ difficulty: 'easy', seed: 'arith-conflict' });
    // Duplicate digit 2 in row 0 -> flagged
    const sDup = setCellValue(setCellValue(s, 0, 0, 2).state, 0, 1, 2).state;
    const statusDup = getBoardStatus(sDup.size, sDup.cages, sDup.grid);
    assert.equal(statusDup.duplicateCells.has('0,0'), true);
    assert.equal(statusDup.duplicateCells.has('0,1'), true);

    // Out-of-range digit rejected without mutation
    const badDigit = setCellValue(s, 0, 0, 5);
    assert.equal(badDigit.ok, false);
    assert.equal(badDigit.reason, 'invalid_digit');
  });

  it('supports pencil notes, undo, hint, restart, and transitions to won on valid completion', () => {
    const puzzle = generatePuzzle('easy', createRng('arith-win'));
    const nearSolved = puzzle.solution.map((row) => row.slice());
    nearSolved[0][0] = 0;

    const s0 = createStateFromPuzzle(puzzle, { grid: nearSolved });
    assert.equal(s0.status, 'playing');

    const noted = toggleCellNote(s0, 0, 0, 2);
    assert.equal(noted.ok, true);
    assert.deepEqual(noted.state.notes[0][0], [2]);

    const undone = undoMove(noted.state);
    assert.equal(undone.ok, true);
    assert.deepEqual(undone.state.notes[0][0], []);

    const hinted = applyHint(s0, [0, 0]);
    assert.equal(hinted.ok, true);
    assert.equal(hinted.state.hintsUsed, 1);
    assert.equal(hinted.state.status, 'won');

    const reset = restartCurrentPuzzle(hinted.state);
    assert.equal(reset.status, 'playing');
    assert.equal(reset.grid[0][0], 0);
    assert.equal(reset.hintsUsed, 0);
  });
});
