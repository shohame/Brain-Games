import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createRng } from '../../../shared/js/rng.js';
import {
  GOAL,
  DIFFICULTY_BANDS,
  isSolvable,
  isSolved,
  solveOptimal,
  generateChallenge,
  createInitialState,
  createStateFromTiles,
  slideTile,
  slideDirection,
  applyHint,
  undoMove,
  restartCurrentPuzzle,
} from '../rules.js';

describe('Game 042: Eight Puzzle rules engine', () => {
  it('verifies exact 3x3 even-inversion solvability and rejects odd-inversion boards', () => {
    assert.equal(isSolvable(GOAL), true);
    assert.deepEqual(solveOptimal(GOAL), []);

    // Impossible 7-8 swap (1 inversion -> odd -> unsolvable)
    const unsolvable = [1, 2, 3, 4, 5, 6, 8, 7, 0];
    assert.equal(isSolvable(unsolvable), false);
    assert.equal(solveOptimal(unsolvable), null);
  });

  it('generates deterministic challenges inside exact optimal-move bands across easy, medium, and hard', () => {
    for (const diff of ['easy', 'medium', 'hard']) {
      const [minOpt, maxOpt] = DIFFICULTY_BANDS[diff];
      const c1 = generateChallenge(diff, createRng(`ep-det-${diff}`));
      const c2 = generateChallenge(diff, createRng(`ep-det-${diff}`));
      assert.deepEqual(c1.tiles, c2.tiles);
      assert.equal(c1.optimalMoves, c2.optimalMoves);
      assert.equal(isSolvable(c1.tiles), true);
      assert.ok(c1.optimalMoves >= minOpt && c1.optimalMoves <= maxOpt);

      // Following exact A* optimal hints solves in exact optimalMoves!
      let st = createStateFromTiles(c1.tiles, { difficulty: diff, optimalMoves: c1.optimalMoves });
      for (let step = 0; step < c1.optimalMoves; step += 1) {
        const res = applyHint(st);
        assert.equal(res.ok, true);
        st = res.state;
      }
      assert.equal(st.status, 'won');
      assert.equal(st.moves, c1.optimalMoves);
      assert.equal(isSolved(st.tiles), true);
    }
  });

  it('supports single-tile slides, multi-tile slides, directional slides, undo, and restart', () => {
    // 2 moves from goal: [1,2,3,4,5,6,0,7,8]
    const start = [1, 2, 3, 4, 5, 6, 0, 7, 8];
    const st = createStateFromTiles(start, { difficulty: 'easy', seed: 'line' });
    assert.equal(st.optimalMoves, 2);

    // Non-aligned tile (index 1) rejected
    assert.equal(slideTile(st, 1).ok, false);
    assert.equal(slideTile(st, 6).ok, false);
    assert.equal(slideTile(st, 99).ok, false);

    // Multi-tile slide on index 8 solves in exact 2 moves!
    const win = slideTile(st, 8);
    assert.equal(win.ok, true);
    assert.equal(win.state.status, 'won');
    assert.equal(win.state.moves, 2);
    assert.equal(slideTile(win.state, 7).ok, false);

    // Directional slide + undo + restart
    const r1 = slideDirection(st, 'left');
    assert.equal(r1.ok, true);
    assert.equal(r1.state.tiles[6], 7);
    assert.equal(r1.state.tiles[7], 0);

    const undone = undoMove(r1.state);
    assert.equal(undone.ok, true);
    assert.deepEqual(undone.state.tiles, start);

    const restarted = restartCurrentPuzzle(r1.state);
    assert.deepEqual(restarted.tiles, start);
    assert.equal(restarted.history.length, 0);
  });

  it('creates initial state cleanly across difficulties', () => {
    const st = createInitialState({ difficulty: 'easy', seed: 'ep-init-1' });
    assert.equal(st.status, 'playing');
    assert.ok(st.optimalMoves >= 6 && st.optimalMoves <= 10);
  });
});
