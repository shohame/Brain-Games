import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createRng } from '../../../shared/js/rng.js';
import {
  EMPTY,
  BLACK,
  WHITE,
  countVisibleWhite,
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

describe('Game 040: Kurodoko rules engine', () => {
  it('generates deterministic uniquely solvable puzzles across easy (5x5), medium (6x6), and hard (7x7)', () => {
    for (const [difficulty, expectedSize] of [
      ['easy', 5],
      ['medium', 6],
      ['hard', 7],
    ]) {
      const p1 = generatePuzzle(difficulty, createRng(`kd-det-${difficulty}`));
      const p2 = generatePuzzle(difficulty, createRng(`kd-det-${difficulty}`));
      assert.equal(p1.size, expectedSize);
      assert.deepEqual(p1.clues, p2.clues);
      assert.deepEqual(p1.solution, p2.solution);
      assert.equal(countSolutions(p1.clues, 2), 1);

      const check = evaluateBoard(p1.clues, p1.solution);
      assert.equal(check.solved, true);
      assert.equal(check.allCluesOk, true);
      assert.equal(check.noAdjacent, true);
      assert.equal(check.whiteConnected, true);
    }
  });

  it('computes visible white counts including self, detects adjacent blacks, and detects split white areas', () => {
    // 3x3 board with black at (0,1)
    const marks = [
      [EMPTY, BLACK, EMPTY],
      [EMPTY, EMPTY, EMPTY],
      [EMPTY, EMPTY, EMPTY],
    ];
    const isB = (r, c) => marks[r][c] === BLACK;
    // (0,0) sees itself + (1,0) + (2,0) = 3 (blocked to the right by (0,1))
    assert.equal(countVisibleWhite(3, isB, 0, 0), 3);
    // (1,1) sees itself + (1,0) + (1,2) + (2,1) = 4 (blocked up by (0,1))
    assert.equal(countVisibleWhite(3, isB, 1, 1), 4);

    const clues = [
      [3, 0, 0],
      [0, 4, 0],
      [0, 0, 0],
    ];
    assert.equal(evaluateBoard(clues, marks).solved, true);

    // Adjacent blacks at (0,1) and (1,1)
    const adj = [
      [EMPTY, BLACK, EMPTY],
      [EMPTY, BLACK, EMPTY],
      [EMPTY, EMPTY, EMPTY],
    ];
    const cAdj = evaluateBoard(clues, adj);
    assert.equal(cAdj.noAdjacent, false);
    assert.equal(cAdj.adjacentBlacks.has('0,1'), true);
    assert.equal(cAdj.adjacentBlacks.has('1,1'), true);

    // Diagonal blacks splitting white into two components: (0,1) and (1,0) isolate (0,0)!
    const split = [
      [EMPTY, BLACK, EMPTY],
      [BLACK, EMPTY, EMPTY],
      [EMPTY, EMPTY, EMPTY],
    ];
    const cSplit = evaluateBoard(clues, split);
    assert.equal(cSplit.whiteConnected, false);
    assert.equal(cSplit.tooSmallClues.has('0,0'), true);
    assert.equal(cSplit.solved, false);
  });

  it('rejects edits on clue cells/out-of-bounds and supports white dots, undo, hint, restart, and win', () => {
    let state = createInitialState({ difficulty: 'easy', seed: 'kd-play-1' });
    assert.equal(state.status, 'playing');

    let cluePos = null;
    let openPos = null;
    for (let r = 0; r < state.size; r += 1) {
      for (let c = 0; c < state.size; c += 1) {
        if (state.clues[r][c] > 0 && !cluePos) cluePos = [r, c];
        if (state.clues[r][c] === 0 && !openPos) openPos = [r, c];
      }
    }
    assert.ok(cluePos && openPos);
    assert.equal(setCellMark(state, cluePos[0], cluePos[1], BLACK).ok, false);
    assert.equal(setCellMark(state, 99, 0, BLACK).ok, false);

    let res = setCellMark(state, openPos[0], openPos[1], BLACK);
    assert.equal(res.ok, true);
    assert.equal(res.state.marks[openPos[0]][openPos[1]], BLACK);

    res = setCellMark(res.state, openPos[0], openPos[1], WHITE);
    assert.equal(res.ok, true);
    assert.equal(res.state.marks[openPos[0]][openPos[1]], WHITE);

    const undone = undoMove(res.state);
    assert.equal(undone.ok, true);
    assert.equal(undone.state.marks[openPos[0]][openPos[1]], BLACK);

    const restarted = restartCurrentPuzzle(undone.state);
    assert.equal(restarted.marks[openPos[0]][openPos[1]], EMPTY);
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
    assert.ok(state.hintsUsed > 0);
    assert.equal(setCellMark(state, openPos[0], openPos[1], EMPTY).ok, false);
  });

  it('creates custom state cleanly and rejects invalid mark values', () => {
    const puzzle = generatePuzzle('easy', createRng('kd-custom'));
    const st = createStateFromPuzzle(puzzle, { seed: 'custom' });
    assert.equal(setCellMark(st, 0, 0, 99).ok, false);
  });
});
