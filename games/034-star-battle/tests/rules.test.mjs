import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createRng } from '../../../shared/js/rng.js';
import {
  EMPTY,
  STAR,
  CROSS,
  isRegionContiguous,
  evaluateBoard,
  countSolutions,
  generatePuzzle,
  createInitialState,
  createStateFromPuzzle,
  setCellMark,
  applyHint,
  undoMove,
  restartCurrentPuzzle,
} from '../rules.js';

describe('Game 034: Star Battle rules engine', () => {
  it('generates deterministic uniquely solvable puzzles with contiguous regions across easy (5x5 1★), medium (7x7 1★), and hard (8x8 2★)', () => {
    for (const [difficulty, expectedSize, expectedStars] of [
      ['easy', 5, 1],
      ['medium', 7, 1],
      ['hard', 8, 2],
    ]) {
      const p1 = generatePuzzle(difficulty, createRng(`sb-det-${difficulty}`));
      const p2 = generatePuzzle(difficulty, createRng(`sb-det-${difficulty}`));
      assert.equal(p1.size, expectedSize);
      assert.equal(p1.starsPerGroup, expectedStars);
      assert.deepEqual(p1.regions, p2.regions);
      assert.deepEqual(p1.solution, p2.solution);

      for (let g = 0; g < expectedSize; g += 1) {
        assert.equal(isRegionContiguous(p1.regions, g), true);
      }
      assert.equal(countSolutions(p1.regions, p1.starsPerGroup, 2), 1);

      const check = evaluateBoard(p1.regions, p1.starsPerGroup, p1.solution);
      assert.equal(check.solved, true);
      assert.equal(check.noTouching, true);
      assert.equal(check.allRowsOk, true);
      assert.equal(check.allColsOk, true);
      assert.equal(check.allRegionsOk, true);
    }
  });

  it('detects diagonal/orthogonal touching stars and overloaded rows, columns, and regions', () => {
    const regions = [
      [0, 0, 1, 1],
      [0, 2, 2, 1],
      [3, 2, 1, 1],
      [3, 3, 3, 2],
    ];
    // Diagonal touch between (0,0) and (1,1)
    const diagMarks = [
      [STAR, EMPTY, EMPTY, EMPTY],
      [EMPTY, STAR, EMPTY, EMPTY],
      [EMPTY, EMPTY, EMPTY, EMPTY],
      [EMPTY, EMPTY, EMPTY, EMPTY],
    ];
    const c1 = evaluateBoard(regions, 1, diagMarks);
    assert.equal(c1.noTouching, false);
    assert.equal(c1.touchingStars.has('0,0'), true);
    assert.equal(c1.touchingStars.has('1,1'), true);
    assert.equal(c1.solved, false);

    // Two stars in row 0 -> errorRows has 0
    const rowErrMarks = [
      [STAR, EMPTY, STAR, EMPTY],
      [EMPTY, EMPTY, EMPTY, EMPTY],
      [EMPTY, EMPTY, EMPTY, EMPTY],
      [EMPTY, EMPTY, EMPTY, EMPTY],
    ];
    const c2 = evaluateBoard(regions, 1, rowErrMarks);
    assert.equal(c2.errorRows.has(0), true);
    assert.equal(c2.solved, false);
  });

  it('supports cross-out marks, undo, hint, restart, and winning transition', () => {
    let state = createInitialState({ difficulty: 'easy', seed: 'sb-play-1' });
    assert.equal(state.status, 'playing');

    let res = setCellMark(state, 0, 0, STAR);
    assert.equal(res.ok, true);
    assert.equal(res.state.marks[0][0], STAR);

    res = setCellMark(res.state, 0, 0, CROSS);
    assert.equal(res.ok, true);
    assert.equal(res.state.marks[0][0], CROSS);

    const undone = undoMove(res.state);
    assert.equal(undone.ok, true);
    assert.equal(undone.state.marks[0][0], STAR);

    const restarted = restartCurrentPuzzle(undone.state);
    assert.equal(restarted.marks[0][0], EMPTY);
    assert.equal(restarted.history.length, 0);

    // Solve completely via hints
    state = restarted;
    let guard = 0;
    while (state.status === 'playing' && guard < 25) {
      const hRes = applyHint(state);
      assert.equal(hRes.ok, true);
      state = hRes.state;
      guard += 1;
    }
    assert.equal(state.status, 'won');
    assert.equal(state.hintsUsed, 5);
    assert.equal(setCellMark(state, 0, 0, EMPTY).ok, false);
  });

  it('rejects out-of-bounds and invalid values cleanly', () => {
    const puzzle = generatePuzzle('easy', createRng('sb-bounds'));
    const st = createStateFromPuzzle(puzzle, { seed: 'bounds' });
    assert.equal(setCellMark(st, 99, 0, STAR).ok, false);
    assert.equal(setCellMark(st, 0, 0, 99).ok, false);
  });
});
