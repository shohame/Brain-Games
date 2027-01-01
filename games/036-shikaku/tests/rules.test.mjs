import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createRng } from '../../../shared/js/rng.js';
import {
  normalizeRect,
  rectsOverlap,
  evaluateBoard,
  countSolutions,
  generatePuzzle,
  createInitialState,
  createStateFromPuzzle,
  addRectangle,
  removeRectangleAt,
  applyHint,
  undoMove,
  restartCurrentPuzzle,
} from '../rules.js';

describe('Game 036: Shikaku rules engine', () => {
  it('generates deterministic uniquely solvable puzzles across easy (5x5), medium (7x7), and hard (9x9)', () => {
    for (const [difficulty, expectedSize] of [
      ['easy', 5],
      ['medium', 7],
      ['hard', 9],
    ]) {
      const p1 = generatePuzzle(difficulty, createRng(`shk-det-${difficulty}`));
      const p2 = generatePuzzle(difficulty, createRng(`shk-det-${difficulty}`));
      assert.equal(p1.size, expectedSize);
      assert.deepEqual(p1.clues, p2.clues);
      assert.deepEqual(p1.solution, p2.solution);
      assert.equal(countSolutions(p1.size, p1.clues, 2), 1);

      const rects = p1.solution.map((rc, i) => ({ id: i + 1, ...rc }));
      const check = evaluateBoard(p1.size, p1.clues, rects);
      assert.equal(check.solved, true);
      assert.equal(check.coveredCells, expectedSize * expectedSize);
    }
  });

  it('normalizes rectangles and evaluates wrong-area, clueless, and multi-clue rectangles', () => {
    assert.deepEqual(normalizeRect(2, 3, 0, 1), { r1: 0, c1: 1, r2: 2, c2: 3 });
    assert.equal(rectsOverlap({ r1: 0, c1: 0, r2: 1, c2: 1 }, { r1: 1, c1: 1, r2: 2, c2: 2 }), true);
    assert.equal(rectsOverlap({ r1: 0, c1: 0, r2: 0, c2: 1 }, { r1: 1, c1: 0, r2: 1, c2: 1 }), false);

    // 2x2 board: clue 2 at (0,0), clue 2 at (1,1)
    const clues = [
      [2, 0],
      [0, 2],
    ];
    const valid = evaluateBoard(2, clues, [
      { id: 1, r1: 0, c1: 0, r2: 0, c2: 1 },
      { id: 2, r1: 1, c1: 0, r2: 1, c2: 1 },
    ]);
    assert.equal(valid.solved, true);

    const multi = evaluateBoard(2, clues, [{ id: 1, r1: 0, c1: 0, r2: 1, c2: 1 }]);
    assert.equal(multi.errorRectIds.has(1), true);
    assert.equal(multi.solved, false);

    const clueless = evaluateBoard(2, clues, [{ id: 1, r1: 0, c1: 1, r2: 0, c2: 1 }]);
    assert.equal(clueless.errorRectIds.has(1), true);

    const wrongArea = evaluateBoard(2, clues, [{ id: 1, r1: 0, c1: 0, r2: 0, c2: 0 }]);
    assert.equal(wrongArea.errorRectIds.has(1), true);

    // This tiny puzzle has two partitions (horizontal and vertical pairs)
    assert.equal(countSolutions(2, clues, 3), 2);
  });

  it('replaces overlapping rectangles, removes, undoes, hints, restarts, and wins', () => {
    let state = createInitialState({ difficulty: 'easy', seed: 'shk-play-1' });
    assert.equal(state.status, 'playing');

    let res = addRectangle(state, 0, 0, 1, 1);
    assert.equal(res.ok, true);
    assert.equal(res.state.rects.length, 1);

    // Overlapping draw replaces the previous rectangle
    res = addRectangle(res.state, 1, 1, 2, 2);
    assert.equal(res.state.rects.length, 1);
    assert.deepEqual(
      { r1: res.state.rects[0].r1, c1: res.state.rects[0].c1, r2: res.state.rects[0].r2, c2: res.state.rects[0].c2 },
      { r1: 1, c1: 1, r2: 2, c2: 2 },
    );

    const removed = removeRectangleAt(res.state, 2, 2);
    assert.equal(removed.ok, true);
    assert.equal(removed.state.rects.length, 0);
    assert.equal(removeRectangleAt(removed.state, 2, 2).ok, false);

    const undone = undoMove(removed.state);
    assert.equal(undone.ok, true);
    assert.equal(undone.state.rects.length, 1);

    const restarted = restartCurrentPuzzle(undone.state);
    assert.equal(restarted.rects.length, 0);
    assert.equal(restarted.history.length, 0);

    state = restarted;
    let guard = 0;
    while (state.status === 'playing' && guard < 40) {
      const hRes = applyHint(state);
      assert.equal(hRes.ok, true);
      state = hRes.state;
      guard += 1;
    }
    assert.equal(state.status, 'won');
    assert.equal(state.hintsUsed, state.solution.length);
    assert.equal(addRectangle(state, 0, 0, 0, 0).ok, false);
  });

  it('rejects out-of-bounds rectangles cleanly', () => {
    const puzzle = generatePuzzle('easy', createRng('shk-bounds'));
    const st = createStateFromPuzzle(puzzle, { seed: 'bounds' });
    assert.equal(addRectangle(st, 0, 0, 9, 9).ok, false);
    assert.equal(addRectangle(st, -1, 0, 0, 0).ok, false);
  });
});
