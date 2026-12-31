import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createRng } from '../../../shared/js/rng.js';
import {
  countVisible,
  evaluateBoard,
  countSolutions,
  generatePuzzle,
  createInitialState,
  createStateFromPuzzle,
  setCellValue,
  toggleNote,
  applyHint,
  undoMove,
  restartCurrentPuzzle,
} from '../rules.js';

describe('Game 032: Skyscrapers rules engine', () => {
  it('accurately counts visible skyscrapers along any height sequence', () => {
    assert.equal(countVisible([1, 2, 3, 4]), 4);
    assert.equal(countVisible([4, 3, 2, 1]), 1);
    assert.equal(countVisible([2, 4, 1, 3]), 2);
    assert.equal(countVisible([3, 1, 4, 2]), 2);
    assert.equal(countVisible([2, 1, 3, 5, 4]), 3);
  });

  it('generates deterministic uniquely solvable puzzles across easy (4x4), medium (5x5), and hard (6x6)', () => {
    for (const [difficulty, expectedSize] of [
      ['easy', 4],
      ['medium', 5],
      ['hard', 6],
    ]) {
      const p1 = generatePuzzle(difficulty, createRng(`sky-det-${difficulty}`));
      const p2 = generatePuzzle(difficulty, createRng(`sky-det-${difficulty}`));
      assert.equal(p1.size, expectedSize);
      assert.deepEqual(p1.clues, p2.clues);
      assert.deepEqual(p1.solution, p2.solution);
      assert.equal(countSolutions(p1.size, p1.clues, p1.givens, 2), 1);

      const check = evaluateBoard(p1.size, p1.clues, p1.solution);
      assert.equal(check.solved, true);
      assert.equal(check.latinOk, true);
      assert.equal(check.allCluesOk, true);
      assert.equal(check.emptyCount, 0);
    }
  });

  it('detects row/column duplicates and sightline clue mismatches', () => {
    const clues = {
      top: [4, 2, 2, 1],
      bottom: [1, 2, 2, 2],
      left: [4, 3, 2, 1],
      right: [1, 2, 2, 2],
    };
    // Valid Latin square with wrong visibility on row 0: [4,3,2,1] has left=1 != 4
    const wrongVis = [
      [4, 3, 2, 1],
      [3, 4, 1, 2],
      [2, 1, 4, 3],
      [1, 2, 3, 4],
    ];
    const check1 = evaluateBoard(4, clues, wrongVis);
    assert.equal(check1.latinOk, true);
    assert.equal(check1.leftStatus[0], 'err');
    assert.equal(check1.solved, false);

    // Duplicate in row 0
    const dupGrid = [
      [2, 2, 0, 0],
      [0, 0, 0, 0],
      [0, 0, 0, 0],
      [0, 0, 0, 0],
    ];
    const check2 = evaluateBoard(4, clues, dupGrid);
    assert.equal(check2.latinOk, false);
    assert.equal(check2.duplicateCells.has('0,0'), true);
    assert.equal(check2.duplicateCells.has('0,1'), true);
  });

  it('supports notes with peer pruning, undo, hint, restart, and winning transition', () => {
    let state = createInitialState({ difficulty: 'easy', seed: 'sky-play-1' });
    assert.equal(state.status, 'playing');

    // Add note 3 in (0,0) and (0,1), then place 3 in (0,0) -> prunes note 3 from (0,1)
    let res = toggleNote(state, 0, 0, 3);
    assert.equal(res.ok, true);
    res = toggleNote(res.state, 0, 1, 3);
    assert.equal(res.ok, true);
    assert.deepEqual(res.state.notes[0][1], [3]);

    res = setCellValue(res.state, 0, 0, 3);
    assert.equal(res.ok, true);
    assert.equal(res.state.grid[0][0], 3);
    assert.deepEqual(res.state.notes[0][1], []);

    // Undo restores note 3 in (0,1) and clears (0,0)
    const undone = undoMove(res.state);
    assert.equal(undone.ok, true);
    assert.equal(undone.state.grid[0][0], 0);
    assert.deepEqual(undone.state.notes[0][1], [3]);

    // Restart clears everything
    const restarted = restartCurrentPuzzle(undone.state);
    assert.deepEqual(restarted.notes[0][1], []);
    assert.equal(restarted.history.length, 0);

    // Solve completely via hints
    state = restarted;
    let guard = 0;
    while (state.status === 'playing' && guard < 30) {
      const hRes = applyHint(state);
      assert.equal(hRes.ok, true);
      state = hRes.state;
      guard += 1;
    }
    assert.equal(state.status, 'won');
    assert.equal(state.hintsUsed, 16);
    assert.equal(setCellValue(state, 0, 0, 1).ok, false);
  });

  it('rejects invalid values and out-of-bounds edits cleanly', () => {
    const puzzle = generatePuzzle('easy', createRng('sky-bounds'));
    const st = createStateFromPuzzle(puzzle, { seed: 'bounds' });
    assert.equal(setCellValue(st, 9, 0, 1).ok, false);
    assert.equal(setCellValue(st, 0, 0, 9).ok, false);
    assert.equal(toggleNote(st, 0, 0, 0).ok, false);
  });
});
