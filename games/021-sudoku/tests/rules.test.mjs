import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createRng } from '../../../shared/js/rng.js';
import {
  SIZE,
  countSolutions,
  generatePuzzle,
  getConflicts,
  isSolvedGrid,
  createInitialState,
  createStateFromPuzzle,
  setCellValue,
  toggleCellNote,
  applyHint,
  undoMove,
  restartCurrentPuzzle,
} from '../rules.js';

describe('021 Sudoku rules engine', () => {
  it('generates deterministic uniquely solvable puzzles across easy, medium, and hard', () => {
    for (const diff of ['easy', 'medium', 'hard']) {
      const p1 = generatePuzzle(diff, createRng(`seed-${diff}`));
      const p2 = generatePuzzle(diff, createRng(`seed-${diff}`));
      assert.deepEqual(p1.givens, p2.givens);
      assert.deepEqual(p1.solution, p2.solution);
      assert.equal(isSolvedGrid(p1.solution), true);
      assert.equal(countSolutions(p1.givens, 2), 1);

      let blanks = 0;
      for (let r = 0; r < SIZE; r += 1) {
        for (let c = 0; c < SIZE; c += 1) {
          if (p1.givens[r][c] === 0) blanks += 1;
          else assert.equal(p1.givens[r][c], p1.solution[r][c]);
        }
      }
      assert.ok(blanks >= 30, `Expected meaningful blanks for ${diff}, got ${blanks}`);
    }
  });

  it('rejects editing fixed givens without mutation and detects row, column, and box conflicts', () => {
    const s = createInitialState({ difficulty: 'easy', seed: 'conflict-test' });
    let givenPos = null;
    let emptyPos = null;
    for (let r = 0; r < SIZE; r += 1) {
      for (let c = 0; c < SIZE; c += 1) {
        if (!givenPos && s.givens[r][c] !== 0) givenPos = [r, c];
        if (!emptyPos && s.givens[r][c] === 0) emptyPos = [r, c];
      }
    }

    const bad = setCellValue(s, givenPos[0], givenPos[1], 1);
    assert.equal(bad.ok, false);
    assert.equal(bad.reason, 'fixed_given');

    // Place a digit that already exists in emptyPos's row -> must flag conflict
    const [er, ec] = emptyPos;
    const rowDigit = s.givens[er].find((v) => v !== 0);
    const conflictRes = setCellValue(s, er, ec, rowDigit);
    assert.equal(conflictRes.ok, true);
    const conflicts = getConflicts(conflictRes.state.grid);
    assert.equal(conflicts.has(`${er},${ec}`), true);
    assert.equal(conflictRes.state.mistakes, 1);
  });

  it('toggles pencil notes, auto-prunes peer notes on placement, and supports undo & restart', () => {
    const s0 = createInitialState({ difficulty: 'easy', seed: 'notes-test' });
    // Find two empty cells in the same row
    let row = -1;
    let c1 = -1;
    let c2 = -1;
    for (let r = 0; r < SIZE && row === -1; r += 1) {
      const empties = [];
      for (let c = 0; c < SIZE; c += 1) {
        if (s0.givens[r][c] === 0) empties.push(c);
      }
      if (empties.length >= 2) {
        row = r;
        [c1, c2] = empties;
      }
    }

    const d = s0.solution[row][c1];
    const s1 = toggleCellNote(s0, row, c2, d).state;
    assert.deepEqual(s1.notes[row][c2], [d]);

    // Placing d in (row, c1) auto-prunes d from peer note at (row, c2)
    const s2 = setCellValue(s1, row, c1, d).state;
    assert.deepEqual(s2.notes[row][c2], []);

    // Undo restores the note and empties (row, c1)
    const undone = undoMove(s2);
    assert.equal(undone.ok, true);
    assert.equal(undone.state.grid[row][c1], 0);
    assert.deepEqual(undone.state.notes[row][c2], [d]);

    // Restart clears all edits and notes
    const restarted = restartCurrentPuzzle(s2);
    assert.equal(restarted.grid[row][c1], 0);
    assert.deepEqual(restarted.notes[row][c2], []);
    assert.equal(restarted.history.length, 0);
  });

  it('applies verified hints and transitions to won when all 81 valid cells are completed', () => {
    const { solution } = generatePuzzle('easy', createRng('win-test'));
    const givens = solution.map((row) => row.slice());
    givens[0][0] = 0;
    givens[8][8] = 0;

    const s0 = createStateFromPuzzle(givens, solution, { difficulty: 'easy' });
    assert.equal(s0.status, 'playing');

    const h1 = applyHint(s0, [0, 0]);
    assert.equal(h1.ok, true);
    assert.equal(h1.state.grid[0][0], solution[0][0]);
    assert.equal(h1.state.hintsUsed, 1);
    assert.equal(h1.state.status, 'playing');

    const h2 = applyHint(h1.state);
    assert.equal(h2.ok, true);
    assert.equal(h2.state.grid[8][8], solution[8][8]);
    assert.equal(h2.state.status, 'won');
  });
});
