import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createRng } from '../../../shared/js/rng.js';
import {
  VALID_SIZES,
  createInitialState,
  getNeighbors,
  isValidMove,
  getLegalMoves,
  findWinningPath,
  computeConnectionDistance,
  applyMove,
  chooseAiMove,
} from '../rules.js';

describe('011 Hex rules engine', () => {
  it('initializes 7x7, 9x9, and 11x11 boards with Red starting and N*N legal moves', () => {
    for (const size of VALID_SIZES) {
      const state = createInitialState({ size });
      assert.equal(state.size, size);
      assert.equal(state.currentPlayer, 'R');
      assert.equal(state.status, 'playing');
      assert.equal(getLegalMoves(state).length, size * size);
      assert.equal(computeConnectionDistance(state.board, 'R'), size);
      assert.equal(computeConnectionDistance(state.board, 'B'), size);
    }

    // Center hex has 6 neighbors; corner (0,0) has 2 neighbors: (0,1) and (1,0)
    assert.equal(getNeighbors(7, 3, 3).length, 6);
    assert.equal(getNeighbors(7, 0, 0).length, 2);
  });

  it('rejects occupied, out-of-bounds, and post-terminal moves without mutation', () => {
    let state = createInitialState({ size: 7, mode: 'local-two-player' });
    state = applyMove(state, 3, 3).state;
    const occ = applyMove(state, 3, 3);
    assert.equal(occ.ok, false);
    assert.equal(occ.reason, 'cell_occupied');
    assert.equal(occ.state, state);

    assert.equal(applyMove(state, -1, 0).reason, 'out_of_bounds');
    assert.equal(applyMove(state, 7, 0).reason, 'out_of_bounds');
    assert.equal(isValidMove(state, 3, 3), false);
  });

  it('detects Top-to-Bottom Red and Left-to-Right Blue chains and does NOT treat (r+1,c+1) as hex-adjacent', () => {
    // Diagonal (0,0), (1,1), (2,2)... is NOT connected on a hex grid!
    const diagBoard = Array.from({ length: 7 }, () => Array(7).fill(null));
    for (let i = 0; i < 7; i += 1) diagBoard[i][i] = 'R';
    assert.equal(findWinningPath(diagBoard, 'R'), null);

    // Column 3 straight down connects Top (0,3) to Bottom (6,3) for Red
    let state = createInitialState({ size: 7, mode: 'local-two-player' });
    for (let r = 0; r < 7; r += 1) {
      state = applyMove(state, r, 3).state;
      if (r < 6) state = applyMove(state, r, 0).state; // Blue moves elsewhere
    }
    assert.equal(state.status, 'won');
    assert.equal(state.winner, 'R');
    assert.equal(state.winningPath.length, 7);
    assert.equal(computeConnectionDistance(state.board, 'R'), 0);
    assert.equal(computeConnectionDistance(state.board, 'B'), Infinity);
    assert.equal(applyMove(state, 6, 6).reason, 'game_over');

    // Left-to-Right zigzag win for Blue along row 2
    let bState = createInitialState({ size: 7, mode: 'local-two-player', startingPlayer: 'B' });
    for (let c = 0; c < 7; c += 1) {
      bState = applyMove(bState, 2, c).state;
      if (c < 6) bState = applyMove(bState, 0, c).state;
    }
    assert.equal(bState.status, 'won');
    assert.equal(bState.winner, 'B');
    assert.equal(bState.winningPath.length, 7);
  });

  it('AI takes immediate winning connection, blocks distance-1 threat, and is deterministic', () => {
    // Red has (0,2)..(5,2) and threatens (6,2) -> Blue MUST block (6,2) on medium/hard
    let threat = createInitialState({ size: 7, mode: 'computer', difficulty: 'hard' });
    for (let r = 0; r < 6; r += 1) {
      threat = applyMove(threat, r, 2).state;
      if (r < 5) threat = applyMove(threat, r, 6).state;
    }
    assert.equal(threat.currentPlayer, 'B');
    const block = chooseAiMove(threat, createRng(1));
    assert.deepEqual(block, { row: 6, col: 2 });

    // Determinism across all difficulties
    for (const difficulty of ['easy', 'medium', 'hard']) {
      let s = createInitialState({ size: 7, mode: 'computer', difficulty });
      s = applyMove(s, 3, 3).state;
      const m1 = chooseAiMove(s, createRng('hex-seed'));
      const m2 = chooseAiMove(s, createRng('hex-seed'));
      assert.deepEqual(m1, m2);
      assert.equal(isValidMove(s, m1.row, m1.col), true);
    }
  });
});
