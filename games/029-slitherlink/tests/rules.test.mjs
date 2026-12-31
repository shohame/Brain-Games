import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createRng } from '../../../shared/js/rng.js';
import {
  BLANK,
  LINE,
  CROSS,
  checkSingleClosedLoop,
  evaluateBoard,
  countSolutions,
  generatePuzzle,
  createInitialState,
  createStateFromClues,
  setEdgeState,
  cycleEdgeState,
  applyHint,
  undoMove,
  restartCurrentPuzzle,
} from '../rules.js';

describe('Game 029: Slitherlink rules engine', () => {
  it('generates deterministic uniquely solvable puzzles across easy (5x5), medium (6x6), and hard (7x7)', () => {
    for (const [difficulty, expectedSize] of [
      ['easy', 5],
      ['medium', 6],
      ['hard', 7],
    ]) {
      const p1 = generatePuzzle(difficulty, createRng(`slither-det-${difficulty}`));
      const p2 = generatePuzzle(difficulty, createRng(`slither-det-${difficulty}`));
      assert.equal(p1.size, expectedSize);
      assert.deepEqual(p1.clues, p2.clues);
      assert.deepEqual(p1.solution, p2.solution);
      assert.equal(countSolutions(p1.clues, 2), 1);

      const check = evaluateBoard(p1.clues, p1.solution.hEdges, p1.solution.vEdges);
      assert.equal(check.solved, true);
      assert.equal(check.singleLoop, true);
      assert.equal(check.branchVertices.size, 0);
      assert.equal(check.errorClues.size, 0);
    }
  });

  it('distinguishes a single closed loop from disjoint loops, open chains, and degree-3 branches', () => {
    // 3x3 board
    const emptyH = () => Array.from({ length: 4 }, () => Array(3).fill(BLANK));
    const emptyV = () => Array.from({ length: 3 }, () => Array(4).fill(BLANK));

    // Single 1x1 loop at cell (0,0)
    const h1 = emptyH();
    const v1 = emptyV();
    h1[0][0] = LINE;
    h1[1][0] = LINE;
    v1[0][0] = LINE;
    v1[0][1] = LINE;
    assert.equal(checkSingleClosedLoop(3, h1, v1).singleLoop, true);

    // Two disjoint 1x1 loops at (0,0) and (2,2) -> NOT a single loop
    h1[2][2] = LINE;
    h1[3][2] = LINE;
    v1[2][2] = LINE;
    v1[2][3] = LINE;
    assert.equal(checkSingleClosedLoop(3, h1, v1).singleLoop, false);

    // Open chain -> NOT closed
    const hOpen = emptyH();
    const vOpen = emptyV();
    hOpen[0][0] = LINE;
    hOpen[0][1] = LINE;
    assert.equal(checkSingleClosedLoop(3, hOpen, vOpen).singleLoop, false);

    // Degree-3 branch vertex at (1,1)
    const hBr = emptyH();
    const vBr = emptyV();
    hBr[1][0] = LINE;
    hBr[1][1] = LINE;
    vBr[0][1] = LINE;
    const brRes = checkSingleClosedLoop(3, hBr, vBr);
    assert.equal(brRes.singleLoop, false);
    assert.equal(brRes.branchVertices.has('1,1'), true);
  });

  it('flags overloaded clues and ignores cross-out marks during evaluation', () => {
    // 2x2 puzzle whose solution is the top-left 1x1 loop (cell 0,0 = 4? No, 3 is max on normal puzzles; test 2x2 outer 1x2 loop)
    // Loop around cells (0,0) and (0,1):
    // h[0][0]=1, h[0][1]=1, h[1][0]=1, h[1][1]=1, v[0][0]=1, v[0][2]=1
    const clues = [
      [3, 3],
      [1, 1],
    ];
    const hSol = [
      [LINE, LINE],
      [LINE, LINE],
      [BLANK, BLANK],
    ];
    const vSol = [
      [LINE, BLANK, LINE],
      [BLANK, BLANK, BLANK],
    ];
    assert.equal(evaluateBoard(clues, hSol, vSol).solved, true);

    // Add CROSS marks on non-loop edges -> still solved!
    const hWithCross = hSol.map((r) => r.slice());
    const vWithCross = vSol.map((r) => r.slice());
    hWithCross[2][0] = CROSS;
    vWithCross[0][1] = CROSS;
    assert.equal(evaluateBoard(clues, hWithCross, vWithCross).solved, true);

    // Overloading cell (1,0) which has clue 1 with 2 lines flags an error
    const hErr = [
      [BLANK, BLANK],
      [LINE, BLANK],
      [LINE, BLANK],
    ];
    const vErr = [
      [BLANK, BLANK, BLANK],
      [BLANK, BLANK, BLANK],
    ];
    const evalErr = evaluateBoard(clues, hErr, vErr);
    assert.equal(evalErr.errorClues.has('1,0'), true);
    assert.equal(evalErr.solved, false);
  });

  it('supports edge cycling, undo, hint, restart, and winning transition', () => {
    let state = createInitialState({ difficulty: 'easy', seed: 'slither-play-1' });
    assert.equal(state.status, 'playing');

    // Cycle h(0,0): BLANK -> LINE -> CROSS -> BLANK
    let res = cycleEdgeState(state, 'h', 0, 0);
    assert.equal(res.ok, true);
    assert.equal(res.state.hEdges[0][0], LINE);
    res = cycleEdgeState(res.state, 'h', 0, 0);
    assert.equal(res.state.hEdges[0][0], CROSS);
    res = cycleEdgeState(res.state, 'h', 0, 0);
    assert.equal(res.state.hEdges[0][0], BLANK);

    // Undo restores CROSS
    const undone = undoMove(res.state);
    assert.equal(undone.ok, true);
    assert.equal(undone.state.hEdges[0][0], CROSS);

    // Restart clears board and history
    const restarted = restartCurrentPuzzle(undone.state);
    assert.equal(restarted.hEdges[0][0], BLANK);
    assert.equal(restarted.history.length, 0);
    assert.equal(restarted.moves, 0);

    // Apply hints sequentially until solved
    state = restarted;
    let guard = 0;
    while (state.status === 'playing' && guard < 120) {
      const hRes = applyHint(state);
      assert.equal(hRes.ok, true);
      state = hRes.state;
      guard += 1;
    }
    assert.equal(state.status, 'won');
    assert.ok(state.hintsUsed > 0);
    assert.equal(setEdgeState(state, 'h', 0, 0, BLANK).ok, false);
  });

  it('rejects out-of-bounds edges and invalid edge types cleanly', () => {
    const clues = [
      [3, 3],
      [1, 1],
    ];
    const sol = {
      hEdges: [
        [LINE, LINE],
        [LINE, LINE],
        [BLANK, BLANK],
      ],
      vEdges: [
        [LINE, BLANK, LINE],
        [BLANK, BLANK, BLANK],
      ],
    };
    const state = createStateFromClues(clues, sol, { difficulty: 'easy', seed: 'bounds' });
    assert.equal(setEdgeState(state, 'h', 9, 0, LINE).ok, false);
    assert.equal(setEdgeState(state, 'v', 0, 9, LINE).ok, false);
    assert.equal(setEdgeState(state, 'd', 0, 0, LINE).ok, false);
    assert.equal(setEdgeState(state, 'h', 0, 0, 99).ok, false);
  });
});
