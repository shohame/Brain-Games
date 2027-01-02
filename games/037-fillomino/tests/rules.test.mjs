import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createRng } from '../../../shared/js/rng.js';
import {
  evaluateBoard,
  isProvablyUnique,
  generatePuzzle,
  createInitialState,
  createStateFromPuzzle,
  setCellValue,
  applyHint,
  undoMove,
  restartCurrentPuzzle,
} from '../rules.js';

describe('Game 037: Fillomino rules engine', () => {
  it('generates deterministic provably unique puzzles across easy (5x5), medium (6x6), and hard (7x7)', () => {
    for (const [difficulty, expectedSize] of [
      ['easy', 5],
      ['medium', 6],
      ['hard', 7],
    ]) {
      const p1 = generatePuzzle(difficulty, createRng(`fm-det-${difficulty}`));
      const p2 = generatePuzzle(difficulty, createRng(`fm-det-${difficulty}`));
      assert.equal(p1.size, expectedSize);
      assert.deepEqual(p1.givens, p2.givens);
      assert.deepEqual(p1.solution, p2.solution);
      assert.equal(isProvablyUnique(p1.givens, p1.maxValue), true);

      const check = evaluateBoard(p1.solution);
      assert.equal(check.solved, true);
      assert.equal(check.overCells.size, 0);
      assert.equal(check.stuckCells.size, 0);
    }
  });

  it('flags oversized regions and trapped incomplete regions accurately', () => {
    // 3x3 valid tiling: four 4s? No: 3-cell L of 3s, 2-cell 2, 1, 3-cell 3 separated -> valid!
    const valid = [
      [3, 3, 2],
      [3, 1, 2],
      [3, 3, 3],
    ];
    // Wait: (1,0) and (2,0) are BOTH 3 so they merge into a 6-cell component of 3s -> oversized!
    const overCheck = evaluateBoard(valid);
    assert.equal(overCheck.solved, false);
    assert.equal(overCheck.overCells.has('0,0'), true);
    assert.equal(overCheck.overCells.has('2,0'), true);

    // Valid 3x3:
    const trulyValid = [
      [3, 3, 2],
      [3, 1, 2],
      [2, 2, 1],
    ];
    // Wait: (1,2) is 2 and (2,1) is 2 -> diagonal only, NOT orthogonal! Let's check:
    // (0,0),(0,1),(1,0) = three 3s; (0,2),(1,2) = two 2s; (1,1) = one 1; (2,0),(2,1) = two 2s; (2,2) = one 1!
    assert.equal(evaluateBoard(trulyValid).solved, true);

    // Trapped region: a single '4' completely boxed in by 1s and 2s with no empty neighbors
    const trapped = [
      [4, 1, 0],
      [1, 2, 2],
      [0, 0, 0],
    ];
    const trapCheck = evaluateBoard(trapped);
    assert.equal(trapCheck.stuckCells.has('0,0'), true);
    assert.equal(trapCheck.solved, false);
  });

  it('rejects edits on givens/out-of-bounds and supports undo, hint, restart, and winning transition', () => {
    let state = createInitialState({ difficulty: 'easy', seed: 'fm-play-1' });
    assert.equal(state.status, 'playing');

    let givenPos = null;
    let openPos = null;
    for (let r = 0; r < state.size; r += 1) {
      for (let c = 0; c < state.size; c += 1) {
        if (state.givens[r][c] !== 0 && !givenPos) givenPos = [r, c];
        if (state.givens[r][c] === 0 && !openPos) openPos = [r, c];
      }
    }
    assert.ok(givenPos && openPos);
    assert.equal(setCellValue(state, givenPos[0], givenPos[1], 1).ok, false);
    assert.equal(setCellValue(state, 99, 0, 1).ok, false);
    assert.equal(setCellValue(state, openPos[0], openPos[1], 99).ok, false);

    const res = setCellValue(state, openPos[0], openPos[1], 2);
    assert.equal(res.ok, true);
    assert.equal(res.state.grid[openPos[0]][openPos[1]], 2);

    const undone = undoMove(res.state);
    assert.equal(undone.ok, true);
    assert.equal(undone.state.grid[openPos[0]][openPos[1]], 0);

    const restarted = restartCurrentPuzzle(res.state);
    assert.equal(restarted.grid[openPos[0]][openPos[1]], 0);
    assert.equal(restarted.history.length, 0);

    state = restarted;
    let guard = 0;
    while (state.status === 'playing' && guard < 30) {
      const hRes = applyHint(state);
      assert.equal(hRes.ok, true);
      state = hRes.state;
      guard += 1;
    }
    assert.equal(state.status, 'won');
    assert.ok(state.hintsUsed > 0);
    assert.equal(setCellValue(state, openPos[0], openPos[1], 0).ok, false);
  });

  it('creates custom state cleanly', () => {
    const puzzle = generatePuzzle('easy', createRng('fm-custom'));
    const st = createStateFromPuzzle(puzzle, { seed: 'custom' });
    assert.equal(st.status, 'playing');
  });
});
