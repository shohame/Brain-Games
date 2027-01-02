import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createRng } from '../../../shared/js/rng.js';
import {
  GOAL,
  isSolvable,
  isSolved,
  manhattanDistance,
  generateScramble,
  createInitialState,
  createStateFromTiles,
  slideTile,
  slideDirection,
  applyHint,
  undoMove,
  restartCurrentPuzzle,
} from '../rules.js';

describe('Game 041: Fifteen Puzzle rules engine', () => {
  it('verifies exact 4x4 parity solvability and rejects the impossible 14-15 swap', () => {
    assert.equal(isSolvable(GOAL), true);
    assert.equal(isSolved(GOAL), true);
    assert.equal(manhattanDistance(GOAL), 0);

    // Classic Sam Loyd impossible 14-15 swap (1 inversion, blank on bottom row 1 -> 1+1=2 even -> unsolvable!)
    const impossible = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 15, 14, 0];
    assert.equal(isSolvable(impossible), false);

    // 1 move away from solved (blank at 14, tile 15 at 15) -> solvable!
    const oneMove = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 0, 15];
    assert.equal(isSolvable(oneMove), true);
  });

  it('generates deterministic strictly reachable non-solved scrambles across easy, medium, and hard', () => {
    for (const difficulty of ['easy', 'medium', 'hard']) {
      const s1 = generateScramble(difficulty, createRng(`fp-det-${difficulty}`));
      const s2 = generateScramble(difficulty, createRng(`fp-det-${difficulty}`));
      assert.deepEqual(s1, s2);
      assert.equal(s1.length, 16);
      assert.equal(isSolvable(s1), true);
      assert.equal(isSolved(s1), false);
    }
  });

  it('supports single-tile slides, multi-tile line slides, directional slides, undo, restart, and win', () => {
    // 2 moves from goal: [1..12, 0, 13, 14, 15] -> clicking index 15 slides 3 tiles (13,14,15) in one gesture!
    const lineStart = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 0, 13, 14, 15];
    let st = createStateFromTiles(lineStart, { difficulty: 'easy', seed: 'line' });
    assert.equal(st.status, 'playing');

    // Non-aligned tile (index 1) rejected
    assert.equal(slideTile(st, 1).ok, false);
    assert.equal(slideTile(st, 12).ok, false); // blank itself rejected
    assert.equal(slideTile(st, 99).ok, false);

    // Multi-tile slide on index 15 -> solves in 3 steps!
    const winRes = slideTile(st, 15);
    assert.equal(winRes.ok, true);
    assert.equal(winRes.state.status, 'won');
    assert.equal(winRes.state.moves, 3);
    assert.equal(slideTile(winRes.state, 14).ok, false); // locked after win

    // Directional slide + undo + restart
    const r1 = slideDirection(st, 'left'); // moves tile 13 (idx 13) left into blank (idx 12)
    assert.equal(r1.ok, true);
    assert.equal(r1.state.tiles[12], 13);
    assert.equal(r1.state.tiles[13], 0);
    assert.equal(r1.state.moves, 1);

    const undone = undoMove(r1.state);
    assert.equal(undone.ok, true);
    assert.deepEqual(undone.state.tiles, lineStart);
    assert.equal(undone.state.moves, 0);

    const restarted = restartCurrentPuzzle(r1.state);
    assert.deepEqual(restarted.tiles, lineStart);
    assert.equal(restarted.history.length, 0);
  });

  it('solves near-solved and easy scrambles via IDA* hint helper', () => {
    // 4 moves away from goal
    const near = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 0, 12, 13, 14, 11, 15];
    let st = createStateFromTiles(near, { difficulty: 'easy', seed: 'hint' });
    let guard = 0;
    while (st.status === 'playing' && guard < 10) {
      const hRes = applyHint(st);
      assert.equal(hRes.ok, true);
      st = hRes.state;
      guard += 1;
    }
    assert.equal(st.status, 'won');
    assert.equal(st.moves, 2);
    assert.equal(st.hintsUsed, 2);

    // Easy initial state returns a valid hint
    const easy = createInitialState({ difficulty: 'easy', seed: 'fp-easy-hint' });
    assert.equal(applyHint(easy).ok, true);
  });
});
