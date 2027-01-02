import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createRng } from '../../../shared/js/rng.js';
import {
  EMPTY,
  BLACK,
  WHITE,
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

describe('Game 038: Heyawake rules engine', () => {
  it('generates deterministic uniquely solvable puzzles across easy (5x5), medium (6x6), and hard (7x7)', () => {
    for (const [difficulty, expectedSize] of [
      ['easy', 5],
      ['medium', 6],
      ['hard', 7],
    ]) {
      const p1 = generatePuzzle(difficulty, createRng(`hy-det-${difficulty}`));
      const p2 = generatePuzzle(difficulty, createRng(`hy-det-${difficulty}`));
      assert.equal(p1.size, expectedSize);
      assert.deepEqual(p1.rooms, p2.rooms);
      assert.deepEqual(p1.solution, p2.solution);
      assert.equal(countSolutions(p1.size, p1.rooms, 2), 1);

      const check = evaluateBoard(p1.size, p1.rooms, p1.solution);
      assert.equal(check.solved, true);
      assert.equal(check.allRoomsOk, true);
      assert.equal(check.noAdjacent, true);
      assert.equal(check.whiteConnected, true);
      assert.equal(check.noSpanError, true);
    }
  });

  it('detects all 4 Heyawake violations: room count, adjacent blacks, split white, and 3-room white span', () => {
    // 3x3 board with 3 vertical column rooms (col 0, col 1, col 2)
    const rooms = [
      { id: 0, r1: 0, c1: 0, r2: 2, c2: 0, clue: 1 },
      { id: 1, r1: 0, c1: 1, r2: 2, c2: 1, clue: 1 },
      { id: 2, r1: 0, c1: 2, r2: 2, c2: 2, clue: 1 },
    ];

    // Valid: diagonal blacks at (0,0), (1,1), (2,2) -> every row has a black so no white run crosses 2 borders,
    // white is split? Wait: (0,0), (1,1), (2,2) splits the 3x3 board into upper-right & lower-left white!
    const splitWhite = [
      [BLACK, EMPTY, EMPTY],
      [EMPTY, BLACK, EMPTY],
      [EMPTY, EMPTY, BLACK],
    ];
    const cSplit = evaluateBoard(3, rooms, splitWhite);
    assert.equal(cSplit.whiteConnected, false);
    assert.equal(cSplit.solved, false);

    // Valid: (0,0), (2,1), (1,2) -> wait: row 0 has black at (0,0), row 1 at (1,2), row 2 at (2,1);
    // no orthogonal adjacent blacks; white cells: (0,1),(0,2),(1,0),(1,1),(2,0),(2,2) -> (2,2) isolated? Yes!
    // Valid 3-col solution: (0,0), (1,2), (2,0) has 2 in room 0.
    // Let's test span-3 rule directly on empty board: every row crosses 2 room borders (col0|col1|col2)!
    const allEmpty = [
      [EMPTY, EMPTY, EMPTY],
      [EMPTY, EMPTY, EMPTY],
      [EMPTY, EMPTY, EMPTY],
    ];
    const cSpan = evaluateBoard(3, rooms, allEmpty);
    assert.equal(cSpan.noSpanError, false);
    assert.equal(cSpan.spanErrorCells.has('0,0'), true);
    assert.equal(cSpan.spanErrorCells.has('0,1'), true);
    assert.equal(cSpan.spanErrorCells.has('0,2'), true);

    // Adjacent blacks at (0,0) and (0,1)
    const adjBlacks = [
      [BLACK, BLACK, EMPTY],
      [EMPTY, EMPTY, EMPTY],
      [EMPTY, EMPTY, EMPTY],
    ];
    const cAdj = evaluateBoard(3, rooms, adjBlacks);
    assert.equal(cAdj.noAdjacent, false);
    assert.equal(cAdj.adjacentBlacks.has('0,0'), true);
    assert.equal(cAdj.adjacentBlacks.has('0,1'), true);

    // Overloaded room 0 (2 blacks > clue 1)
    const overRoom = [
      [BLACK, EMPTY, EMPTY],
      [EMPTY, EMPTY, EMPTY],
      [BLACK, EMPTY, EMPTY],
    ];
    const cOver = evaluateBoard(3, rooms, overRoom);
    assert.equal(cOver.errorRooms.has(0), true);
  });

  it('supports white dots, undo, hint, restart, and winning transition', () => {
    let state = createInitialState({ difficulty: 'easy', seed: 'hy-play-1' });
    assert.equal(state.status, 'playing');

    let res = setCellMark(state, 0, 0, BLACK);
    assert.equal(res.ok, true);
    assert.equal(res.state.marks[0][0], BLACK);

    res = setCellMark(res.state, 0, 0, WHITE);
    assert.equal(res.ok, true);
    assert.equal(res.state.marks[0][0], WHITE);

    const undone = undoMove(res.state);
    assert.equal(undone.ok, true);
    assert.equal(undone.state.marks[0][0], BLACK);

    const restarted = restartCurrentPuzzle(undone.state);
    assert.equal(restarted.marks[0][0], EMPTY);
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
    assert.equal(setCellMark(state, 0, 0, EMPTY).ok, false);
  });

  it('rejects out-of-bounds and invalid mark values cleanly', () => {
    const puzzle = generatePuzzle('easy', createRng('hy-bounds'));
    const st = createStateFromPuzzle(puzzle, { seed: 'bounds' });
    assert.equal(setCellMark(st, 99, 0, BLACK).ok, false);
    assert.equal(setCellMark(st, 0, 0, 99).ok, false);
  });
});
