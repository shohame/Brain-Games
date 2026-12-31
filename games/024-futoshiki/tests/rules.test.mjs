import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createRng } from '../../../shared/js/rng.js';
import {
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

describe('024 Futoshiki rules engine', () => {
  it('generates deterministic uniquely solvable puzzles across 4x4, 5x5, and 6x6', () => {
    for (const [diff, expectedSize] of [['easy', 4], ['medium', 5], ['hard', 6]]) {
      const p1 = generatePuzzle(diff, createRng(`futo-unit-${diff}`));
      const p2 = generatePuzzle(diff, createRng(`futo-unit-${diff}`));
      assert.equal(p1.size, expectedSize);
      assert.deepEqual(p1.solution, p2.solution);
      assert.equal(countSolutions(p1, 2), 1);
      assert.equal(getBoardStatus(p1.size, p1.hSigns, p1.vSigns, p1.solution).solved, true);
    }
  });

  it('rejects editing fixed givens and detects row/column duplicates and inequality violations', () => {
    const puzzle = {
      difficulty: 'easy',
      size: 4,
      givens: [
        [1, 0, 0, 0],
        [0, 0, 0, 0],
        [0, 0, 0, 0],
        [0, 0, 0, 0],
      ],
      hSigns: [
        ['<', '', ''],
        ['', '', ''],
        ['', '', ''],
        ['', '', ''],
      ],
      vSigns: [
        ['>', '', '', ''],
        ['', '', '', ''],
        ['', '', '', ''],
      ],
      solution: [
        [1, 2, 3, 4],
        [2, 3, 4, 1],
        [3, 4, 1, 2],
        [4, 1, 2, 3],
      ],
    };
    const s0 = createStateFromPuzzle(puzzle);
    assert.equal(setCellValue(s0, 0, 0, 2).reason, 'fixed_given');

    // Duplicate in row 0: put 1 in (0,1) -> duplicate AND violates 1 < 1!
    const s1 = setCellValue(s0, 0, 1, 1).state;
    const st1 = getBoardStatus(s1.size, s1.hSigns, s1.vSigns, s1.grid);
    assert.equal(st1.duplicateCells.has('0,1'), true);
    assert.equal(st1.hBad.has('0,0'), true);

    // Violate vertical '>' at (0,0) > (1,0): (0,0)=1, put 3 at (1,0) -> 1 > 3 false!
    const s2 = setCellValue(s0, 1, 0, 3).state;
    const st2 = getBoardStatus(s2.size, s2.hSigns, s2.vSigns, s2.grid);
    assert.equal(st2.vBad.has('0,0'), true);
    assert.equal(st2.signErrorCells.has('1,0'), true);
  });

  it('supports pencil notes, undo, hint, restart, and transitions to won on valid completion', () => {
    const puzzle = generatePuzzle('easy', createRng('futo-win'));
    // Find an editable cell
    let target = null;
    for (let r = 0; r < puzzle.size && !target; r += 1) {
      for (let c = 0; c < puzzle.size; c += 1) {
        if (puzzle.givens[r][c] === 0) {
          target = [r, c];
          break;
        }
      }
    }
    const [tr, tc] = target;
    const nearSolved = puzzle.solution.map((row) => row.slice());
    nearSolved[tr][tc] = 0;

    const s0 = createStateFromPuzzle(puzzle, { grid: nearSolved });
    assert.equal(s0.status, 'playing');

    const noted = toggleCellNote(s0, tr, tc, 2);
    assert.equal(noted.ok, true);
    assert.deepEqual(noted.state.notes[tr][tc], [2]);

    const undone = undoMove(noted.state);
    assert.equal(undone.ok, true);
    assert.deepEqual(undone.state.notes[tr][tc], []);

    const hinted = applyHint(s0, [tr, tc]);
    assert.equal(hinted.ok, true);
    assert.equal(hinted.state.hintsUsed, 1);
    assert.equal(hinted.state.status, 'won');

    const reset = restartCurrentPuzzle(hinted.state);
    assert.equal(reset.status, 'playing');
    assert.equal(reset.grid[tr][tc], 0);
    assert.equal(reset.hintsUsed, 0);
  });
});
