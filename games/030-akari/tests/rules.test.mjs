import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createRng } from '../../../shared/js/rng.js';
import {
  WHITE,
  WALL,
  EMPTY,
  LAMP,
  CROSS,
  evaluateBoard,
  countSolutions,
  generatePuzzle,
  createInitialState,
  createStateFromBoard,
  setCellMark,
  applyHint,
  undoMove,
  restartCurrentPuzzle,
} from '../rules.js';

describe('Game 030: Akari rules engine', () => {
  it('generates deterministic uniquely solvable puzzles across easy (5x5), medium (7x7), and hard (9x9)', () => {
    for (const [difficulty, expectedSize] of [
      ['easy', 5],
      ['medium', 7],
      ['hard', 9],
    ]) {
      const p1 = generatePuzzle(difficulty, createRng(`akari-det-${difficulty}`));
      const p2 = generatePuzzle(difficulty, createRng(`akari-det-${difficulty}`));
      assert.equal(p1.size, expectedSize);
      assert.deepEqual(p1.board, p2.board);
      assert.deepEqual(p1.solution, p2.solution);
      assert.equal(countSolutions(p1.board, 2), 1);

      const check = evaluateBoard(p1.board, p1.solution);
      assert.equal(check.solved, true);
      assert.equal(check.allLit, true);
      assert.equal(check.noConflicts, true);
      assert.equal(check.allWallsOk, true);
    }
  });

  it('computes rays blocked by walls, flags lamp glare conflicts, and checks numbered walls', () => {
    // 3x3 board with wall '1' at center (1,1)
    const board = [
      [WHITE, WHITE, WHITE],
      [WHITE, 1, WHITE],
      [WHITE, WHITE, WHITE],
    ];
    // Lamps at (0,1) and (2,1) are separated by wall (1,1) -> NO conflict, but center wall sees 2 lamps (>1) -> errorWall!
    const marksWallErr = [
      [EMPTY, LAMP, EMPTY],
      [EMPTY, EMPTY, EMPTY],
      [EMPTY, LAMP, EMPTY],
    ];
    const check1 = evaluateBoard(board, marksWallErr);
    assert.equal(check1.noConflicts, true);
    assert.equal(check1.errorWalls.has('1,1'), true);
    assert.equal(check1.solved, false);

    // Lamps at (0,0) and (0,2) share unobstructed row 0 -> glare conflict!
    const marksGlare = [
      [LAMP, EMPTY, LAMP],
      [EMPTY, EMPTY, EMPTY],
      [EMPTY, EMPTY, EMPTY],
    ];
    const check2 = evaluateBoard(board, marksGlare);
    assert.equal(check2.noConflicts, false);
    assert.equal(check2.conflictLamps.has('0,0'), true);
    assert.equal(check2.conflictLamps.has('0,2'), true);

    // Valid solution: lamps at (0,0), (1,2), (2,0)? Wait: (0,0) & (2,0) conflict!
    // Valid solution with wall '1' at (1,1): lamps at (0,0), (2,1), (0,2)? (0,0) & (0,2) conflict.
    // Valid: lamps at (0,1), (1,0)? That's 2 adjacent to (1,1).
    // Valid for wall '2' at (1,1): lamps at (0,0) lights row0+col0, (2,1) lights row2+col1-below, (1,2) lights col2+row1-right -> ALL 8 white cells lit, 2 adj to (1,1), 0 conflicts!
    const board2 = [
      [WHITE, WHITE, WHITE],
      [WHITE, 2, WHITE],
      [WHITE, WHITE, WHITE],
    ];
    const sol2 = [
      [LAMP, EMPTY, EMPTY],
      [EMPTY, EMPTY, LAMP],
      [EMPTY, LAMP, CROSS],
    ];
    const checkSol = evaluateBoard(board2, sol2);
    assert.equal(checkSol.solved, true);
    assert.equal(checkSol.allLit, true);
    assert.equal(checkSol.noConflicts, true);
    assert.equal(checkSol.allWallsOk, true);
  });

  it('rejects edits on walls or out-of-bounds and supports cross marks, undo, hint, restart, and win', () => {
    let state = createInitialState({ difficulty: 'easy', seed: 'akari-play-1' });
    assert.equal(state.status, 'playing');

    // Find a wall and a white cell
    let wallPos = null;
    let whitePos = null;
    for (let r = 0; r < state.size; r += 1) {
      for (let c = 0; c < state.size; c += 1) {
        if (state.board[r][c] >= WALL && !wallPos) wallPos = [r, c];
        if (state.board[r][c] === WHITE && !whitePos) whitePos = [r, c];
      }
    }
    assert.ok(wallPos && whitePos);
    assert.equal(setCellMark(state, wallPos[0], wallPos[1], LAMP).ok, false);
    assert.equal(setCellMark(state, 99, 0, LAMP).ok, false);

    // Toggle lamp -> cross -> undo -> restart
    const r1 = setCellMark(state, whitePos[0], whitePos[1], LAMP);
    assert.equal(r1.ok, true);
    assert.equal(r1.state.marks[whitePos[0]][whitePos[1]], LAMP);

    const r2 = setCellMark(r1.state, whitePos[0], whitePos[1], CROSS);
    assert.equal(r2.ok, true);
    assert.equal(r2.state.marks[whitePos[0]][whitePos[1]], CROSS);

    const undone = undoMove(r2.state);
    assert.equal(undone.ok, true);
    assert.equal(undone.state.marks[whitePos[0]][whitePos[1]], LAMP);

    const restarted = restartCurrentPuzzle(undone.state);
    assert.equal(restarted.marks[whitePos[0]][whitePos[1]], EMPTY);
    assert.equal(restarted.history.length, 0);

    // Solve via hints
    state = restarted;
    let guard = 0;
    while (state.status === 'playing' && guard < 60) {
      const hRes = applyHint(state);
      assert.equal(hRes.ok, true);
      state = hRes.state;
      guard += 1;
    }
    assert.equal(state.status, 'won');
    assert.ok(state.hintsUsed > 0);
    assert.equal(setCellMark(state, whitePos[0], whitePos[1], EMPTY).ok, false);
  });

  it('creates state cleanly from custom board and solution', () => {
    const board = [
      [WHITE, 1],
      [WALL, WHITE],
    ];
    const sol = [
      [LAMP, EMPTY],
      [EMPTY, EMPTY],
    ];
    // (1,1) needs a lamp too if wall is 1? Actually wall (0,1) touches (0,0) and (1,1), so 1 lamp can't light both (0,0) and (1,1)
    const boardValid = [
      [WHITE, 2],
      [WALL, WHITE],
    ];
    const solValid = [
      [LAMP, EMPTY],
      [EMPTY, LAMP],
    ];
    const st = createStateFromBoard(boardValid, solValid, { difficulty: 'easy', seed: 'custom' });
    assert.equal(st.status, 'playing');
    assert.equal(countSolutions(boardValid, 2), 1);
    const s1 = setCellMark(st, 0, 0, LAMP).state;
    const s2 = setCellMark(s1, 1, 1, LAMP).state;
    assert.equal(s2.status, 'won');
  });
});
