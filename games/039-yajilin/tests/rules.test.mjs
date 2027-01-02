import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createRng } from '../../../shared/js/rng.js';
import {
  BLANK,
  LINE,
  CROSS,
  evaluateBoard,
  countSolutions,
  generatePuzzle,
  createInitialState,
  createStateFromPuzzle,
  toggleShade,
  setEdgeState,
  applyHint,
  undoMove,
  restartCurrentPuzzle,
} from '../rules.js';

describe('Game 039: Yajilin rules engine', () => {
  it('generates deterministic uniquely solvable puzzles across easy (5x5), medium (6x6), and hard (7x7)', () => {
    for (const [difficulty, expectedSize] of [
      ['easy', 5],
      ['medium', 6],
      ['hard', 7],
    ]) {
      const p1 = generatePuzzle(difficulty, createRng(`yj-det-${difficulty}`));
      const p2 = generatePuzzle(difficulty, createRng(`yj-det-${difficulty}`));
      assert.equal(p1.size, expectedSize);
      assert.deepEqual(p1.clues, p2.clues);
      assert.deepEqual(p1.solution, p2.solution);
      assert.equal(countSolutions(p1.clues, 2), 1);

      const check = evaluateBoard(
        p1.clues,
        p1.solution.shaded,
        p1.solution.hEdges,
        p1.solution.vEdges,
      );
      assert.equal(check.solved, true);
      assert.equal(check.allCluesOk, true);
      assert.equal(check.noAdjacent, true);
      assert.equal(check.singleLoop, true);
      assert.equal(check.allCovered, true);
    }
  });

  it('detects arrow clue errors, adjacent shaded cells, and uncovered open cells', () => {
    // 3x3 board: clue (0,0) = 1R -> requires 1 black in (0,1) or (0,2);
    // Solution: black at (0,2), loop around (1,0)-(1,1)-(1,2)-(2,2)-(2,1)-(2,0)-(1,0)? Wait (0,1) left out!
    // Simpler 3x3: clue at (0,0) = 1R, black at (0,1) -> (0,2) isolated!
    // Valid 3x3: clue at (0,0) = 0R, clue at (0,1) = 0D, black at (0,2)? No:
    // Valid 3x3: clue at (0,0) = 1D, black at (2,0), loop through (0,1)-(0,2)-(1,2)-(2,2)-(2,1)-(1,1)-(0,1) -> leaves (1,0) unvisited!
    // Valid 3x3: clue at (0,0) = 1R, clue at (0,1) = 0D, black at (0,2), loop through 2x3 bottom rectangle:
    // (1,0)-(1,1)-(1,2)-(2,2)-(2,1)-(2,0)-(1,0)! Every cell accounted for!
    const clues = [
      [{ dir: 'R', count: 1 }, { dir: 'D', count: 0 }, null],
      [null, null, null],
      [null, null, null],
    ];
    const shaded = [
      [false, false, true],
      [false, false, false],
      [false, false, false],
    ];
    const hEdges = [
      [BLANK, BLANK],
      [LINE, LINE],
      [LINE, LINE],
    ];
    const vEdges = [
      [BLANK, BLANK, BLANK],
      [LINE, BLANK, LINE],
    ];
    assert.equal(evaluateBoard(clues, shaded, hEdges, vEdges).solved, true);

    // Adjacent black at (1,2) -> both adjacentBlacks AND breaks loop coverage
    const badShade = [
      [false, false, true],
      [false, false, true],
      [false, false, false],
    ];
    const cAdj = evaluateBoard(clues, badShade, hEdges, vEdges);
    assert.equal(cAdj.noAdjacent, false);
    assert.equal(cAdj.adjacentBlacks.has('0,2'), true);
    assert.equal(cAdj.adjacentBlacks.has('1,2'), true);
    assert.equal(cAdj.solved, false);

    // Exceed clue (0,1) = 0D by shading (1,1)
    const badClue = [
      [false, false, true],
      [false, true, false],
      [false, false, false],
    ];
    const cErr = evaluateBoard(clues, badClue, hEdges, vEdges);
    assert.equal(cErr.errorClues.has('0,1'), true);
  });

  it('rejects shading or drawing into clue cells and supports undo, hint, restart, and win', () => {
    let state = createInitialState({ difficulty: 'easy', seed: 'yj-play-1' });
    assert.equal(state.status, 'playing');

    let cluePos = null;
    let openPos = null;
    for (let r = 0; r < state.size; r += 1) {
      for (let c = 0; c < state.size; c += 1) {
        if (state.clues[r][c] && !cluePos) cluePos = [r, c];
        if (!state.clues[r][c] && !openPos) openPos = [r, c];
      }
    }
    assert.ok(cluePos && openPos);
    assert.equal(toggleShade(state, cluePos[0], cluePos[1]).ok, false);
    assert.equal(toggleShade(state, 99, 0).ok, false);

    let res = toggleShade(state, openPos[0], openPos[1]);
    assert.equal(res.ok, true);
    assert.equal(res.state.shaded[openPos[0]][openPos[1]], true);

    const undone = undoMove(res.state);
    assert.equal(undone.ok, true);
    assert.equal(undone.state.shaded[openPos[0]][openPos[1]], false);

    const restarted = restartCurrentPuzzle(res.state);
    assert.equal(restarted.shaded[openPos[0]][openPos[1]], false);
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
    assert.equal(toggleShade(state, openPos[0], openPos[1]).ok, false);
  });

  it('rejects invalid edge types and out-of-bounds edges cleanly', () => {
    const puzzle = generatePuzzle('easy', createRng('yj-bounds'));
    const st = createStateFromPuzzle(puzzle, { seed: 'bounds' });
    assert.equal(setEdgeState(st, 'h', 9, 0, LINE).ok, false);
    assert.equal(setEdgeState(st, 'v', 0, 9, LINE).ok, false);
    assert.equal(setEdgeState(st, 'x', 0, 0, LINE).ok, false);
    assert.equal(setEdgeState(st, 'h', 0, 0, 99).ok, false);
    assert.equal(setEdgeState(st, 'h', 0, 0, CROSS).ok, true);
  });
});
