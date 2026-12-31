import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createRng } from '../../../shared/js/rng.js';
import {
  NONE,
  WHITE,
  BLACK,
  BLANK,
  LINE,
  CROSS,
  checkSingleClosedLoop,
  evaluateBoard,
  countSolutions,
  generatePuzzle,
  createInitialState,
  createStateFromPuzzle,
  setEdgeState,
  applyHint,
  undoMove,
  restartCurrentPuzzle,
} from '../rules.js';

describe('Game 035: Masyu rules engine', () => {
  it('generates deterministic uniquely solvable puzzles across easy (5x5), medium (6x6), and hard (7x7)', () => {
    for (const [difficulty, expectedSize] of [
      ['easy', 5],
      ['medium', 6],
      ['hard', 7],
    ]) {
      const p1 = generatePuzzle(difficulty, createRng(`masyu-det-${difficulty}`));
      const p2 = generatePuzzle(difficulty, createRng(`masyu-det-${difficulty}`));
      assert.equal(p1.size, expectedSize);
      assert.deepEqual(p1.pearls, p2.pearls);
      assert.deepEqual(p1.solution, p2.solution);
      assert.equal(countSolutions(p1.pearls, 2), 1);

      const check = evaluateBoard(p1.pearls, p1.solution.hEdges, p1.solution.vEdges);
      assert.equal(check.solved, true);
      assert.equal(check.singleLoop, true);
      assert.equal(check.branchCells.size, 0);
      assert.equal(check.errorPearls.size, 0);
    }
  });

  it('enforces white pearl straight+adjacent-turn and black pearl turn+two-straight-legs rules', () => {
    // 3x3 outer rectangle loop:
    // top row: (0,0)-(0,1)-(0,2), right col: (0,2)-(1,2)-(2,2), bottom: (2,2)-(2,1)-(2,0), left: (2,0)-(1,0)-(0,0)
    const hLoop = [
      [LINE, LINE],
      [BLANK, BLANK],
      [LINE, LINE],
    ];
    const vLoop = [
      [LINE, BLANK, LINE],
      [LINE, BLANK, LINE],
    ];
    assert.equal(checkSingleClosedLoop(3, hLoop, vLoop).singleLoop, true);

    // Valid pearls: black at corner (0,0) (legs go straight 2 steps to (0,2) and (2,0)!),
    // white at edge midpoint (0,1) (goes straight horizontally and turns at both (0,0) and (0,2)!)
    const validPearls = [
      [BLACK, WHITE, NONE],
      [NONE, NONE, NONE],
      [NONE, NONE, NONE],
    ];
    assert.equal(evaluateBoard(validPearls, hLoop, vLoop).solved, true);

    // Invalid: white pearl placed at corner (0,0) where loop turns -> errorPearl!
    const badWhite = [
      [WHITE, NONE, NONE],
      [NONE, NONE, NONE],
      [NONE, NONE, NONE],
    ];
    const cBadW = evaluateBoard(badWhite, hLoop, vLoop);
    assert.equal(cBadW.errorPearls.has('0,0'), true);
    assert.equal(cBadW.solved, false);

    // Invalid: black pearl placed at (0,1) where loop goes straight -> errorPearl!
    const badBlack = [
      [NONE, BLACK, NONE],
      [NONE, NONE, NONE],
      [NONE, NONE, NONE],
    ];
    const cBadB = evaluateBoard(badBlack, hLoop, vLoop);
    assert.equal(cBadB.errorPearls.has('0,1'), true);
    assert.equal(cBadB.solved, false);

    // Invalid: white pearl in middle of a 4-cell straight run (no turn in either adjacent cell!)
    const hLong = Array.from({ length: 4 }, () => Array(3).fill(BLANK));
    const vLong = Array.from({ length: 3 }, () => Array(4).fill(BLANK));
    // 4x4 outer loop: top row (0,0)-(0,1)-(0,2)-(0,3), white pearl at (0,1) touches turn (0,0) -> ok,
    // let's test 5x5 top row (0,0)..(0,4) with white pearl at (0,2): neighbors (0,1) & (0,3) BOTH go straight -> ERROR!
    const h5 = Array.from({ length: 5 }, () => Array(4).fill(BLANK));
    const v5 = Array.from({ length: 4 }, () => Array(5).fill(BLANK));
    for (let c = 0; c < 4; c += 1) {
      h5[0][c] = LINE;
      h5[4][c] = LINE;
    }
    for (let r = 0; r < 4; r += 1) {
      v5[r][0] = LINE;
      v5[r][4] = LINE;
    }
    const pMid = Array.from({ length: 5 }, () => Array(5).fill(NONE));
    pMid[0][2] = WHITE;
    const cMid = evaluateBoard(pMid, h5, v5);
    assert.equal(cMid.errorPearls.has('0,2'), true);
    assert.equal(cMid.solved, false);
  });

  it('supports cross-out marks, undo, hint, restart, and winning transition', () => {
    let state = createInitialState({ difficulty: 'easy', seed: 'masyu-play-1' });
    assert.equal(state.status, 'playing');

    let res = setEdgeState(state, 'h', 0, 0, LINE);
    assert.equal(res.ok, true);
    assert.equal(res.state.hEdges[0][0], LINE);

    res = setEdgeState(res.state, 'h', 0, 0, CROSS);
    assert.equal(res.ok, true);
    assert.equal(res.state.hEdges[0][0], CROSS);

    const undone = undoMove(res.state);
    assert.equal(undone.ok, true);
    assert.equal(undone.state.hEdges[0][0], LINE);

    const restarted = restartCurrentPuzzle(undone.state);
    assert.equal(restarted.hEdges[0][0], BLANK);
    assert.equal(restarted.history.length, 0);

    // Solve completely via hints
    state = restarted;
    let guard = 0;
    while (state.status === 'playing' && guard < 80) {
      const hRes = applyHint(state);
      assert.equal(hRes.ok, true);
      state = hRes.state;
      guard += 1;
    }
    assert.equal(state.status, 'won');
    assert.ok(state.hintsUsed > 0);
    assert.equal(setEdgeState(state, 'h', 0, 0, BLANK).ok, false);
  });

  it('rejects out-of-bounds and invalid edge operations cleanly', () => {
    const puzzle = generatePuzzle('easy', createRng('masyu-bounds'));
    const st = createStateFromPuzzle(puzzle, { seed: 'bounds' });
    assert.equal(setEdgeState(st, 'h', 9, 0, LINE).ok, false);
    assert.equal(setEdgeState(st, 'v', 0, 9, LINE).ok, false);
    assert.equal(setEdgeState(st, 'x', 0, 0, LINE).ok, false);
    assert.equal(setEdgeState(st, 'h', 0, 0, 99).ok, false);
  });
});
