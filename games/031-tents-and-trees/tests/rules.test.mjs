import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createRng } from '../../../shared/js/rng.js';
import {
  EMPTY,
  TENT,
  GRASS,
  hasPerfectTreeTentMatching,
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

describe('Game 031: Tents and Trees rules engine', () => {
  it('generates deterministic uniquely solvable puzzles across easy (6x6), medium (8x8), and hard (10x10)', () => {
    for (const [difficulty, expectedSize] of [
      ['easy', 6],
      ['medium', 8],
      ['hard', 10],
    ]) {
      const p1 = generatePuzzle(difficulty, createRng(`tents-det-${difficulty}`));
      const p2 = generatePuzzle(difficulty, createRng(`tents-det-${difficulty}`));
      assert.equal(p1.size, expectedSize);
      assert.deepEqual(p1.trees, p2.trees);
      assert.deepEqual(p1.rowClues, p2.rowClues);
      assert.deepEqual(p1.colClues, p2.colClues);
      assert.deepEqual(p1.solution, p2.solution);
      assert.equal(countSolutions(p1.trees, p1.rowClues, p1.colClues, 2), 1);

      const check = evaluateBoard(p1.trees, p1.rowClues, p1.colClues, p1.solution);
      assert.equal(check.solved, true);
      assert.equal(check.countsMatched, true);
      assert.equal(check.noTouching, true);
      assert.equal(check.matching.matched, true);
    }
  });

  it('detects diagonal/orthogonal touching tents, unattached tents, and imperfect bipartite matching', () => {
    // 3x3 with two trees at (0,1) and (2,1)
    const trees = [
      [false, true, false],
      [false, false, false],
      [false, true, false],
    ];
    const rowClues = [1, 0, 1];
    const colClues = [1, 0, 1];

    // Valid: tents at (0,0) and (2,2) -> no touching, perfect matching, counts match
    const validMarks = [
      [TENT, EMPTY, GRASS],
      [GRASS, GRASS, GRASS],
      [GRASS, EMPTY, TENT],
    ];
    assert.equal(evaluateBoard(trees, rowClues, colClues, validMarks).solved, true);

    // Diagonal touching tents at (0,0) and (1,1)
    const diagTouch = [
      [TENT, EMPTY, EMPTY],
      [EMPTY, TENT, EMPTY],
      [EMPTY, EMPTY, EMPTY],
    ];
    const cDiag = evaluateBoard(trees, [1, 1, 0], [1, 1, 0], diagTouch);
    assert.equal(cDiag.noTouching, false);
    assert.equal(cDiag.touchingTents.has('0,0'), true);
    assert.equal(cDiag.touchingTents.has('1,1'), true);
    assert.equal(cDiag.solved, false);

    // Imperfect bipartite matching: two trees at (0,1) & (2,1), tents at (0,0) & (0,2)
    // Both tents only touch tree (0,1); tree (2,1) has NO adjacent tent!
    const badMatch = [
      [TENT, EMPTY, TENT],
      [EMPTY, EMPTY, EMPTY],
      [EMPTY, EMPTY, EMPTY],
    ];
    const mRes = hasPerfectTreeTentMatching(trees, badMatch);
    assert.equal(mRes.matched, false);
    assert.equal(mRes.matchCount, 1);
    assert.equal(evaluateBoard(trees, [2, 0, 0], [1, 0, 1], badMatch).solved, false);
  });

  it('rejects edits on trees or out-of-bounds and supports grass, undo, hint, restart, and win', () => {
    let state = createInitialState({ difficulty: 'easy', seed: 'tents-play-1' });
    assert.equal(state.status, 'playing');

    let treePos = null;
    let openPos = null;
    for (let r = 0; r < state.size; r += 1) {
      for (let c = 0; c < state.size; c += 1) {
        if (state.trees[r][c] && !treePos) treePos = [r, c];
        if (!state.trees[r][c] && !openPos) openPos = [r, c];
      }
    }
    assert.ok(treePos && openPos);
    assert.equal(setCellMark(state, treePos[0], treePos[1], TENT).ok, false);
    assert.equal(setCellMark(state, 99, 0, TENT).ok, false);

    const r1 = setCellMark(state, openPos[0], openPos[1], TENT);
    assert.equal(r1.ok, true);
    assert.equal(r1.state.marks[openPos[0]][openPos[1]], TENT);

    const r2 = setCellMark(r1.state, openPos[0], openPos[1], GRASS);
    assert.equal(r2.ok, true);
    assert.equal(r2.state.marks[openPos[0]][openPos[1]], GRASS);

    const undone = undoMove(r2.state);
    assert.equal(undone.ok, true);
    assert.equal(undone.state.marks[openPos[0]][openPos[1]], TENT);

    const restarted = restartCurrentPuzzle(undone.state);
    assert.equal(restarted.marks[openPos[0]][openPos[1]], EMPTY);
    assert.equal(restarted.history.length, 0);

    // Solve via hints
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
    assert.equal(setCellMark(state, openPos[0], openPos[1], EMPTY).ok, false);
  });

  it('creates state cleanly from custom puzzle', () => {
    const puzzle = {
      difficulty: 'easy',
      trees: [
        [true, false],
        [false, false],
      ],
      rowClues: [1, 0],
      colClues: [0, 1],
      solution: [
        [EMPTY, TENT],
        [EMPTY, EMPTY],
      ],
    };
    const st = createStateFromPuzzle(puzzle, { seed: 'tiny' });
    assert.equal(st.status, 'playing');
    const win = setCellMark(st, 0, 1, TENT).state;
    assert.equal(win.status, 'won');
  });
});
