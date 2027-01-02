import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  ALL_PIECE_IDS,
  PENTOMINOES,
  PUZZLES,
  applyHint,
  canPlacePiece,
  createInitialState,
  flipSelected,
  getCoveredCount,
  getUniqueOrientations,
  placePiece,
  removePiece,
  restartCurrentPuzzle,
  rotateSelected,
  selectPiece,
  solvePentominoes,
  undoMove,
} from '../rules.js';

describe('Game 045: Pentomino Packing rules', () => {
  it('defines all 12 classic pentominoes with 5 cells and exact symmetry orientation counts', () => {
    assert.equal(ALL_PIECE_IDS.length, 12);
    const expectedCounts = {
      X: 1,
      I: 2,
      T: 4,
      U: 4,
      V: 4,
      W: 4,
      Z: 4,
      F: 8,
      L: 8,
      N: 8,
      P: 8,
      Y: 8,
    };
    for (const id of ALL_PIECE_IDS) {
      assert.equal(PENTOMINOES[id].cells.length, 5);
      assert.equal(getUniqueOrientations(id).length, expectedCounts[id], `${id} orientation count`);
    }
  });

  it('verifies all 12 boards have exact cell counts and are solvable by solvePentominoes', () => {
    assert.equal(PUZZLES.length, 12);
    for (const puzzle of PUZZLES) {
      assert.equal(puzzle.targetCount, puzzle.pieces.length * 5, `${puzzle.id} target cell count`);
      const idx = PUZZLES.filter((x) => x.difficulty === puzzle.difficulty).indexOf(puzzle);
      const st = createInitialState({ difficulty: puzzle.difficulty, levelIndex: idx });
      const sol = solvePentominoes(st, 200000);
      assert.ok(sol && sol.length === puzzle.pieces.length, `${puzzle.id} must be solvable`);
    }
  });

  it('enforces legal placement, rejects overlaps/out-of-bounds/holes, and supports pickup & undo', () => {
    let st = createInitialState({ difficulty: 'easy', levelIndex: 0 });
    st = selectPiece(st, 'I');
    // I horizontal is 1x5, fits at (0, 0) on 4x5 board
    assert.equal(canPlacePiece(st, 'I', 0, 0), true);
    // Out of bounds at (0, 1)
    assert.equal(canPlacePiece(st, 'I', 0, 1), false);

    const placed = placePiece(st, 'I', 0, 0);
    assert.equal(placed.ok, true);
    st = placed.state;
    assert.equal(getCoveredCount(st), 5);

    // Overlap with I at (0, 0) is rejected
    st = selectPiece(st, 'P');
    assert.equal(canPlacePiece(st, 'P', 0, 0), false);

    // Rotate & flip change orientation cleanly
    st = rotateSelected(st, 1);
    assert.equal(st.orientations.P.rot, 1);
    st = flipSelected(st);
    assert.equal(st.orientations.P.flipped, true);

    // Pick up I restores 5 empty cells
    const removed = removePiece(st, 'I');
    assert.equal(removed.ok, true);
    st = removed.state;
    assert.equal(getCoveredCount(st), 0);

    // Undo restores I back onto the board
    const undone = undoMove(st);
    assert.equal(undone.ok, true);
    assert.equal(getCoveredCount(undone.state), 5);
  });

  it('solves an Easy board step-by-step via applyHint and resets cleanly', () => {
    let st = createInitialState({ difficulty: 'easy', levelIndex: 0 });
    for (let i = 0; i < 4; i += 1) {
      const res = applyHint(st);
      assert.equal(res.ok, true);
      st = res.state;
    }
    assert.equal(st.status, 'won');
    assert.equal(getCoveredCount(st), 20);
    assert.equal(st.hintsUsed, 4);

    st = restartCurrentPuzzle(st);
    assert.equal(st.status, 'playing');
    assert.equal(getCoveredCount(st), 0);
    assert.equal(st.moves, 0);
  });
});
