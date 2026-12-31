import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createRng } from '../../../shared/js/rng.js';
import {
  EMPTY,
  ZERO,
  ONE,
  evaluateBoard,
  countSolutions,
  generatePuzzle,
  createInitialState,
  createStateFromPuzzle,
  setCellValue,
  cycleCellValue,
  applyHint,
  undoMove,
  restartCurrentPuzzle,
} from '../rules.js';

describe('Game 033: Binary Puzzle rules engine', () => {
  it('generates deterministic uniquely solvable puzzles across easy (6x6), medium (8x8), and hard (10x10)', () => {
    for (const [difficulty, expectedSize] of [
      ['easy', 6],
      ['medium', 8],
      ['hard', 10],
    ]) {
      const p1 = generatePuzzle(difficulty, createRng(`bin-det-${difficulty}`));
      const p2 = generatePuzzle(difficulty, createRng(`bin-det-${difficulty}`));
      assert.equal(p1.size, expectedSize);
      assert.deepEqual(p1.givens, p2.givens);
      assert.deepEqual(p1.solution, p2.solution);
      assert.equal(countSolutions(p1.givens, 2), 1);

      const check = evaluateBoard(p1.solution);
      assert.equal(check.solved, true);
      assert.equal(check.noTriples, true);
      assert.equal(check.balanced, true);
      assert.equal(check.uniqueLines, true);
    }
  });

  it('flags 000/111 triples, over-balanced lines, and duplicate completed rows or columns', () => {
    // 4x4 grid with triple 000 in row 0 -> triple + over-balanced
    const gTriple = [
      [0, 0, 0, 1],
      [1, 1, 0, 0],
      [0, 1, 1, 0],
      [1, 0, 1, 0],
    ];
    const c1 = evaluateBoard(gTriple);
    assert.equal(c1.noTriples, false);
    assert.equal(c1.tripleCells.has('0,0'), true);
    assert.equal(c1.tripleCells.has('0,1'), true);
    assert.equal(c1.tripleCells.has('0,2'), true);
    assert.equal(c1.balanceErrorRows.has(0), true);
    assert.equal(c1.solved, false);

    // 4x4 grid with duplicate completed rows 0 and 2 (each balanced & triple-free)
    const gDup = [
      [0, 1, 0, 1],
      [1, 0, 1, 0],
      [0, 1, 0, 1],
      [1, 0, 1, 0],
    ];
    const c2 = evaluateBoard(gDup);
    assert.equal(c2.noTriples, true);
    assert.equal(c2.balanced, true);
    assert.equal(c2.uniqueLines, false);
    assert.equal(c2.duplicateRows.has(0), true);
    assert.equal(c2.duplicateRows.has(2), true);
    assert.equal(c2.solved, false);
  });

  it('rejects edits on givens/out-of-bounds and supports cycling, undo, hint, restart, and win', () => {
    let state = createInitialState({ difficulty: 'easy', seed: 'bin-play-1' });
    assert.equal(state.status, 'playing');

    let givenPos = null;
    let openPos = null;
    for (let r = 0; r < state.size; r += 1) {
      for (let c = 0; c < state.size; c += 1) {
        if (state.givens[r][c] !== EMPTY && !givenPos) givenPos = [r, c];
        if (state.givens[r][c] === EMPTY && !openPos) openPos = [r, c];
      }
    }
    assert.ok(givenPos && openPos);
    assert.equal(setCellValue(state, givenPos[0], givenPos[1], ZERO).ok, false);
    assert.equal(setCellValue(state, 99, 0, ZERO).ok, false);

    // Cycle empty -> 0 -> 1 -> empty
    let res = cycleCellValue(state, openPos[0], openPos[1], false);
    assert.equal(res.ok, true);
    assert.equal(res.state.grid[openPos[0]][openPos[1]], ZERO);
    res = cycleCellValue(res.state, openPos[0], openPos[1], false);
    assert.equal(res.state.grid[openPos[0]][openPos[1]], ONE);
    res = cycleCellValue(res.state, openPos[0], openPos[1], false);
    assert.equal(res.state.grid[openPos[0]][openPos[1]], EMPTY);

    // Undo restores ONE
    const undone = undoMove(res.state);
    assert.equal(undone.ok, true);
    assert.equal(undone.state.grid[openPos[0]][openPos[1]], ONE);

    // Restart clears edits
    const restarted = restartCurrentPuzzle(undone.state);
    assert.equal(restarted.grid[openPos[0]][openPos[1]], EMPTY);
    assert.equal(restarted.history.length, 0);

    // Solve completely via hints
    state = restarted;
    let guard = 0;
    while (state.status === 'playing' && guard < 40) {
      const hRes = applyHint(state);
      assert.equal(hRes.ok, true);
      state = hRes.state;
      guard += 1;
    }
    assert.equal(state.status, 'won');
    assert.ok(state.hintsUsed > 0);
    assert.equal(setCellValue(state, openPos[0], openPos[1], ZERO).ok, false);
  });

  it('creates custom state cleanly and validates invalid values', () => {
    const puzzle = generatePuzzle('easy', createRng('bin-custom'));
    const st = createStateFromPuzzle(puzzle, { seed: 'custom' });
    assert.equal(setCellValue(st, 0, 0, 5).ok, false);
    assert.equal(st.status, 'playing');
  });
});
