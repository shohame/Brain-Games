import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createRng } from '../../../shared/js/rng.js';
import {
  UNMARKED,
  RIVER,
  LAND,
  findPools,
  evaluateBoard,
  countSolutions,
  generatePuzzle,
  createStateFromClues,
  setCellMark,
  applyHint,
  undoMove,
  restartCurrentPuzzle,
} from '../rules.js';

describe('028 Nurikabe rules engine', () => {
  it('generates deterministic uniquely solvable Nurikabe puzzles across 5x5, 6x6, and 7x7', () => {
    for (const [diff, expectedSize] of [['easy', 5], ['medium', 6], ['hard', 7]]) {
      const p1 = generatePuzzle(diff, createRng(`nuri-unit-${diff}`));
      const p2 = generatePuzzle(diff, createRng(`nuri-unit-${diff}`));
      assert.equal(p1.size, expectedSize);
      assert.deepEqual(p1.clues, p2.clues);
      assert.deepEqual(p1.solution, p2.solution);
      assert.equal(countSolutions(p1.clues, 2), 1);

      const solvedMarks = p1.solution.map((row) => row.map((b) => (b ? RIVER : UNMARKED)));
      assert.equal(evaluateBoard(p1.clues, solvedMarks).solved, true);
    }
  });

  it('rejects shading fixed clue cells and detects 2x2 pools, disconnected river, and merged islands', () => {
    const clues = [
      [1, 0, 1],
      [0, 0, 0],
      [0, 0, 2],
    ];
    const sol = [
      [false, true, false],
      [true, true, true],
      [true, false, false],
    ];
    const s0 = createStateFromClues(clues, sol);
    assert.equal(setCellMark(s0, 0, 0, RIVER).reason, 'fixed_clue');

    // Initial board: clues (0,0), (0,2), (2,2) all merged in one big white component -> errorClues flagged
    const evInit = evaluateBoard(clues, s0.marks);
    assert.equal(evInit.errorClues.has('0,0'), true);
    assert.equal(evInit.solved, false);

    // 2x2 black pool at bottom-left
    const poolMarks = [
      [0, 0, 0],
      [RIVER, RIVER, 0],
      [RIVER, RIVER, 0],
    ];
    assert.equal(findPools(3, (r, c) => poolMarks[r][c] === RIVER).size, 4);
    assert.equal(evaluateBoard(clues, poolMarks).solved, false);

    // Disconnected river: (0,1) and (2,0) shaded only
    const discMarks = [
      [0, RIVER, 0],
      [0, 0, 0],
      [RIVER, 0, 0],
    ];
    assert.equal(evaluateBoard(clues, discMarks).riverConnected, false);
  });

  it('supports land dots, undo, verified hint, restart, and win transition', () => {
    const puzzle = generatePuzzle('easy', createRng('nuri-win'));
    const marks = puzzle.solution.map((row) => row.map((b) => (b ? RIVER : LAND)));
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
    const s0 = createStateFromClues(puzzle.clues, puzzle.solution, { marks });
    assert.equal(s0.status, 'playing');

    const dotted = setCellMark(s0, tr, tc, LAND);
    assert.equal(dotted.ok, true);
    const undone = undoMove(dotted.state);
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
