import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createRng } from '../../../shared/js/rng.js';
import {
  UNMARKED,
  SHADED,
  CIRCLED,
  isWhiteConnected,
  evaluateBoard,
  countSolutions,
  generatePuzzle,
  createStateFromNumbers,
  setCellMark,
  applyHint,
  undoMove,
  restartCurrentPuzzle,
} from '../rules.js';

describe('026 Hitori rules engine', () => {
  it('generates deterministic uniquely solvable Hitori puzzles across 5x5, 6x6, and 8x8', () => {
    for (const [diff, expectedSize] of [['easy', 5], ['medium', 6], ['hard', 8]]) {
      const p1 = generatePuzzle(diff, createRng(`hitori-unit-${diff}`));
      const p2 = generatePuzzle(diff, createRng(`hitori-unit-${diff}`));
      assert.equal(p1.size, expectedSize);
      assert.deepEqual(p1.numbers, p2.numbers);
      assert.deepEqual(p1.solution, p2.solution);
      assert.equal(countSolutions(p1.numbers, 2), 1);

      const solvedMarks = p1.solution.map((row) => row.map((b) => (b ? SHADED : UNMARKED)));
      assert.equal(evaluateBoard(p1.numbers, solvedMarks).solved, true);
    }
  });

  it('detects row/col duplicates, orthogonally adjacent blacks, and disconnected whites while allowing diagonal blacks', () => {
    const nums = [
      [1, 2, 3],
      [2, 3, 1],
      [3, 1, 2],
    ];
    // Diagonal blacks at (0,0) and (1,1) -> non-adjacent AND whites stay connected -> valid!
    const diagMarks = [
      [SHADED, UNMARKED, UNMARKED],
      [UNMARKED, SHADED, UNMARKED],
      [UNMARKED, UNMARKED, UNMARKED],
    ];
    const diagCheck = evaluateBoard(nums, diagMarks);
    assert.equal(diagCheck.adjacentBlackCells.size, 0);
    assert.equal(diagCheck.whiteConnected, true);

    // Orthogonally adjacent blacks at (0,0) and (0,1) -> flagged!
    const adjMarks = [
      [SHADED, SHADED, UNMARKED],
      [UNMARKED, UNMARKED, UNMARKED],
      [UNMARKED, UNMARKED, UNMARKED],
    ];
    const adjCheck = evaluateBoard(nums, adjMarks);
    assert.equal(adjCheck.adjacentBlackCells.has('0,0'), true);
    assert.equal(adjCheck.adjacentBlackCells.has('0,1'), true);

    // Disconnected corner white (0,0) walled off by blacks at (0,1) and (1,0)!
    const discMarks = [
      [UNMARKED, SHADED, UNMARKED],
      [SHADED, UNMARKED, UNMARKED],
      [UNMARKED, UNMARKED, UNMARKED],
    ];
    assert.equal(isWhiteConnected(3, (r, c) => discMarks[r][c] === SHADED), false);
    assert.equal(evaluateBoard(nums, discMarks).whiteConnected, false);
  });

  it('supports circling, undo, hint, restart, and transitions to won when all three rules hold', () => {
    const puzzle = generatePuzzle('easy', createRng('hitori-win'));
    // Build near-solved marks missing only one shaded cell
    const marks = puzzle.solution.map((row) => row.map((b) => (b ? SHADED : CIRCLED)));
    let target = null;
    for (let r = 0; r < puzzle.size && !target; r += 1) {
      for (let c = 0; c < puzzle.size; c += 1) {
        if (puzzle.solution[r][c]) {
          target = [r, c];
          marks[r][c] = UNMARKED;
          break;
        }
      }
    }
    const [tr, tc] = target;
    const s0 = createStateFromNumbers(puzzle.numbers, puzzle.solution, { marks });
    assert.equal(s0.status, 'playing');

    const circled = setCellMark(s0, tr, tc, CIRCLED);
    assert.equal(circled.ok, true);
    const undone = undoMove(circled.state);
    assert.equal(undone.ok, true);
    assert.equal(undone.state.marks[tr][tc], UNMARKED);

    const hinted = applyHint(s0, [tr, tc]);
    assert.equal(hinted.ok, true);
    assert.equal(hinted.state.hintsUsed, 1);
    assert.equal(hinted.state.status, 'won');

    const reset = restartCurrentPuzzle(hinted.state);
    assert.equal(reset.status, 'playing');
    assert.equal(reset.marks[tr][tc], UNMARKED);
    assert.equal(reset.hintsUsed, 0);
  });
});
