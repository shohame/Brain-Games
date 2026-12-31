import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createRng } from '../../../shared/js/rng.js';
import {
  GRID_SIZE,
  isValidPoint,
  countGeese,
  findFox,
  createInitialState,
  createCustomState,
  getLegalActions,
  applyAction,
  chooseAiAction,
} from '../rules.js';

function emptyBoard() {
  return Array.from({ length: GRID_SIZE }, () => Array(GRID_SIZE).fill(null));
}

describe('018 Fox and Geese rules engine', () => {
  it('initializes 33 cross points, 13 geese + 1 fox at (3,3), and prevents backward goose moves', () => {
    let validCount = 0;
    for (let r = 0; r < GRID_SIZE; r += 1) {
      for (let c = 0; c < GRID_SIZE; c += 1) {
        if (isValidPoint(r, c)) validCount += 1;
      }
    }
    assert.equal(validCount, 33);

    const s = createInitialState({ mode: 'local-two-player' });
    assert.equal(countGeese(s.board), 13);
    assert.deepEqual(findFox(s.board), [3, 3]);
    assert.equal(s.currentPlayer, 'G');

    // Move Goose (4,2) -> (3,2) forward (legal), then verify Goose cannot step backward (3,2) -> (4,2)
    const b = emptyBoard();
    b[3][2] = 'G';
    b[4][3] = 'G';
    b[4][4] = 'G';
    b[5][3] = 'G';
    b[0][3] = 'F';
    const custom = createCustomState(b, { currentPlayer: 'G' });
    const backMove = applyAction(custom, { type: 'move', from: [3, 2], to: [4, 2] });
    assert.equal(backMove.ok, false);
    assert.equal(custom.board[3][2], 'G');
  });

  it('allows Fox omni-directional movement, jump capture, optional multi-jump chain, and voluntary end_turn', () => {
    // Fox at (3,3) jumps over Goose at (3,2) to (3,1), then can jump over Goose at (2,2)? No (3,1) is strong? 3+1=4 EVEN!
    // Wait: (3,1) is strong, diagonal (-1,+1) jumps over (2,2) to (1,3)! No, (1,3) is valid! Wait: (3,1) -> over (2,2) -> (1,3)!
    // Wait: (3+1)=4 even -> (-1,+1) -> (2,2) valid, (1,3) valid! Let's double check: dr=-1, dc=+1 -> mr=2,mc=2, lr=1,lc=3!
    const b = emptyBoard();
    b[3][3] = 'F';
    b[3][2] = 'G';
    b[2][2] = 'G';
    b[5][2] = 'G';
    b[5][3] = 'G';
    b[5][4] = 'G';
    b[6][3] = 'G'; // 6 geese so after 2 jumps still 4 geese (game continues)

    const s0 = createCustomState(b, { currentPlayer: 'F', mode: 'local-two-player' });
    const j1 = applyAction(s0, { type: 'move', from: [3, 3], to: [3, 1] });
    assert.equal(j1.ok, true);
    assert.equal(j1.state.board[3][2], null);
    assert.deepEqual(j1.state.foxChain, [3, 1]);
    assert.equal(j1.state.currentPlayer, 'F');

    // Can stop voluntarily via end_turn
    const stopped = applyAction(j1.state, { type: 'end_turn' });
    assert.equal(stopped.ok, true);
    assert.equal(stopped.state.currentPlayer, 'G');
    assert.equal(stopped.state.foxChain, null);

    // Or continue multi-jump diagonally (3,1) -> (1,3) capturing (2,2)
    const j2 = applyAction(j1.state, { type: 'move', from: [3, 1], to: [1, 3] });
    assert.equal(j2.ok, true);
    assert.equal(j2.state.board[2][2], null);
    assert.equal(countGeese(j2.state.board), 4);
    assert.equal(j2.state.currentPlayer, 'G');
  });

  it('detects Geese win when Fox is completely trapped and Fox win when flock drops to 3 or fewer', () => {
    // Trap Fox at top corner (0,2): neighbors of (0,2) [strong: 0+2=2] are (0,3), (1,2), (1,3)
    // And jump landings from (0,2) are (0,4), (2,2), (2,4) — occupy all 6!
    const trap = emptyBoard();
    trap[0][2] = 'F';
    trap[0][3] = 'G';
    trap[0][4] = 'G';
    trap[1][2] = 'G';
    trap[2][2] = 'G';
    trap[1][3] = 'G';
    trap[2][4] = 'G';
    const trapped = createCustomState(trap, { currentPlayer: 'F' });
    assert.equal(trapped.status, 'won');
    assert.equal(trapped.winner, 'G');
    assert.equal(trapped.endReason, 'fox_trapped');

    // Fox reduces 4 geese to 3 -> immediate Fox win
    const flock = emptyBoard();
    flock[3][3] = 'F';
    flock[3][2] = 'G';
    flock[6][2] = 'G';
    flock[6][3] = 'G';
    flock[6][4] = 'G';
    const sFlock = createCustomState(flock, { currentPlayer: 'F', difficulty: 'hard' });
    const winMove = applyAction(sFlock, { type: 'move', from: [3, 3], to: [3, 1] });
    assert.equal(winMove.ok, true);
    assert.equal(winMove.state.status, 'won');
    assert.equal(winMove.state.winner, 'F');
    assert.equal(winMove.state.endReason, 'flock_reduced');
  });

  it('AI plays legally as both Fox and Geese, takes winning capture, and is deterministic for fixed seed', () => {
    const flock = emptyBoard();
    flock[3][3] = 'F';
    flock[3][2] = 'G';
    flock[6][2] = 'G';
    flock[6][3] = 'G';
    flock[6][4] = 'G';
    const sFox = createCustomState(flock, { currentPlayer: 'F', difficulty: 'hard' });
    const m1 = chooseAiAction(sFox, createRng(5));
    const m2 = chooseAiAction(sFox, createRng(5));
    assert.deepEqual(m1, m2);
    assert.deepEqual(m1.to, [3, 1]);

    // Short deterministic AI playout from initial state
    let sim = createInitialState({ mode: 'computer', difficulty: 'medium' });
    const rng = createRng('fg-sim');
    for (let i = 0; i < 14 && sim.status === 'playing'; i += 1) {
      const act = chooseAiAction(sim, rng);
      assert.ok(act);
      const r = applyAction(sim, act);
      assert.equal(r.ok, true);
      sim = r.state;
    }
  });
});
