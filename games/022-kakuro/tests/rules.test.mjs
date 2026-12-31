import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createRng } from '../../../shared/js/rng.js';
import {
  TEMPLATES,
  extractRuns,
  countSolutions,
  generatePuzzle,
  getRunStatus,
  createInitialState,
  createStateFromPuzzle,
  setCellValue,
  toggleCellNote,
  applyHint,
  undoMove,
  restartCurrentPuzzle,
} from '../rules.js';

describe('022 Kakuro rules engine', () => {
  it('verifies all templates cover every white cell in both across and down runs and generates unique solutions', () => {
    for (const diff of ['easy', 'medium', 'hard']) {
      for (const layout of TEMPLATES[diff]) {
        const runs = extractRuns(layout);
        const acrossCovered = new Set();
        const downCovered = new Set();
        for (const run of runs) {
          assert.ok(run.cells.length >= 2);
          for (const [r, c] of run.cells) {
            if (run.dir === 'across') acrossCovered.add(`${r},${c}`);
            else downCovered.add(`${r},${c}`);
          }
        }
        for (let r = 0; r < layout.length; r += 1) {
          for (let c = 0; c < layout[r].length; c += 1) {
            if (layout[r][c] === '.') {
              assert.ok(acrossCovered.has(`${r},${c}`), `Missing across run at ${r},${c}`);
              assert.ok(downCovered.has(`${r},${c}`), `Missing down run at ${r},${c}`);
            }
          }
        }
      }

      const p1 = generatePuzzle(diff, createRng(`kakuro-unit-${diff}`));
      const p2 = generatePuzzle(diff, createRng(`kakuro-unit-${diff}`));
      assert.deepEqual(p1.solution, p2.solution);
      assert.equal(countSolutions(p1, 2), 1);
      assert.equal(getRunStatus(p1.runs, p1.solution).solved, true);
    }
  });

  it('rejects editing blocked/clue cells and detects duplicate digits and run sum errors', () => {
    const s = createInitialState({ difficulty: 'easy', seed: 'kakuro-conflict' });
    assert.equal(setCellValue(s, 0, 0, 5).reason, 'blocked_cell');

    const run = s.runs[0];
    const [r0, c0] = run.cells[0];
    const [r1, c1] = run.cells[1];

    // Put duplicate digit '4' in first two cells of run -> flagged as duplicate conflict
    const s1 = setCellValue(s, r0, c0, 4).state;
    const s2 = setCellValue(s1, r1, c1, 4).state;
    const statusDup = getRunStatus(s2.runs, s2.grid);
    assert.equal(statusDup.duplicateCells.has(`${r0},${c0}`), true);
    assert.equal(statusDup.duplicateCells.has(`${r1},${c1}`), true);

    // Complete a 2-cell run with distinct digits that do NOT sum to target -> flagged as sum error
    const twoRun = s.runs.find((r) => r.cells.length === 2);
    const [aR, aC] = twoRun.cells[0];
    const [bR, bC] = twoRun.cells[1];
    const wrongA = twoRun.sum === 3 ? 8 : 1;
    const wrongB = twoRun.sum === 3 ? 9 : (twoRun.sum === 4 ? 5 : 2);
    const sWrong = setCellValue(setCellValue(s, aR, aC, wrongA).state, bR, bC, wrongB).state;
    assert.equal(getRunStatus(sWrong.runs, sWrong.grid).sumErrorCells.has(`${aR},${aC}`), true);
  });

  it('supports pencil notes, undo, hint, restart, and transitions to won when all runs match', () => {
    const puzzle = generatePuzzle('easy', createRng('kakuro-win'));
    const nearSolved = puzzle.solution.map((row) => row.slice());
    const [tr, tc] = puzzle.runs[0].cells[0];
    nearSolved[tr][tc] = 0;

    const s0 = createStateFromPuzzle(puzzle, { grid: nearSolved });
    assert.equal(s0.status, 'playing');

    const withNote = toggleCellNote(s0, tr, tc, 3);
    assert.equal(withNote.ok, true);
    assert.deepEqual(withNote.state.notes[tr][tc], [3]);

    const undone = undoMove(withNote.state);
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
