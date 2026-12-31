import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createRng } from '../../../shared/js/rng.js';
import {
  BOARD_SIZE,
  INITIAL_WALLS,
  createInitialState,
  isEdgeBlocked,
  shortestPathDistance,
  getLegalPawnMoves,
  canPlaceWall,
  applyAction,
  chooseAiAction,
} from '../rules.js';

describe('013 Maze Race rules engine', () => {
  it('initializes 9x9 board with P1 at (8,4), P2 at (0,4), 10 walls each, and BFS distance 8', () => {
    const state = createInitialState();
    assert.deepEqual(state.pawns.P1, [8, 4]);
    assert.deepEqual(state.pawns.P2, [0, 4]);
    assert.deepEqual(state.wallsLeft, { P1: INITIAL_WALLS, P2: INITIAL_WALLS });
    assert.equal(shortestPathDistance(state.hWalls, state.vWalls, state.pawns.P1, 0), 8);
    assert.equal(shortestPathDistance(state.hWalls, state.vWalls, state.pawns.P2, 8), 8);

    const p1Moves = getLegalPawnMoves(state, 'P1').map(([r, c]) => `${r},${c}`).sort();
    assert.deepEqual(p1Moves, ['7,4', '8,3', '8,5']);
  });

  it('blocks movement across walls, rejects overlapping/crossing walls, and rejects walls that trap a player', () => {
    let state = createInitialState({ mode: 'local-two-player' });
    // P1 places horizontal wall at (7, 4) -> blocks (7,4)<->(8,4) and (7,5)<->(8,5)
    const w1 = applyAction(state, { type: 'wall', orientation: 'h', row: 7, col: 4 });
    assert.equal(w1.ok, true);
    state = w1.state;
    assert.equal(state.wallsLeft.P1, 9);
    assert.equal(isEdgeBlocked(state.hWalls, state.vWalls, 8, 4, 7, 4), true);
    assert.equal(isEdgeBlocked(state.hWalls, state.vWalls, 8, 5, 7, 5), true);

    // Crossing vertical wall at (7,4) and overlapping horizontal wall at (7,5) must be rejected
    assert.equal(canPlaceWall(state, 'v', 7, 4, 'P2').reason, 'wall_collision');
    assert.equal(canPlaceWall(state, 'h', 7, 5, 'P2').reason, 'wall_collision');
    assert.equal(canPlaceWall(state, 'h', 7, 3, 'P2').reason, 'wall_collision');

    // Verify P1 cannot step up to (7,4) on its turn
    state = applyAction(state, { type: 'move', to: [1, 4] }).state; // P2 moves
    const badUp = applyAction(state, { type: 'move', to: [7, 4] });
    assert.equal(badUp.ok, false);

    // Build a full barrier across row 4 leaving only col 8 open, then try closing col 8 -> must fail with blocks_path!
    let trapState = createInitialState({ mode: 'local-two-player' });
    for (const [ori, r, c] of [
      ['h', 4, 0], // P1
      ['h', 4, 2], // P2
      ['h', 4, 4], // P1
      ['h', 4, 6], // P2 (now cols 0..7 are walled along row 4; only col 8 is open!)
      ['v', 3, 7], // P1 walls between col 7 and col 8 on rows 3..4
    ]) {
      const res = applyAction(trapState, { type: 'wall', orientation: ori, row: r, col: c });
      assert.equal(res.ok, true, `Setup wall ${ori}(${r},${c}) failed: ${res.reason}`);
      trapState = res.state;
    }
    // Now placing horizontal wall at (2,7) would still allow going around; let's instead wall (3,7)h? Wait: col 8 is open between row 4 and 5!
    // Putting h(4,7) collides with h(4,6). Instead seal the pocket at row 5 col 7..8 using v(5,7) + h(6,7) or simpler:
    // Trap P2 in top-left corner (0,0): place v(0,0) and then h(1,0) -> wait: P2 is at (0,4). Move P2 to (0,0) in a fresh board?
    // Even simpler: seal columns 0..7 on row 4 (4 horizontal walls) AND seal column 8 at row 3 with h(2,7)? No, h(4,0), h(4,2), h(4,4), h(4,6) leaves col 8 open between row 4 and 5; adding v(4,7) blocks col 7<->8 on rows 4,5; adding h(5,7) blocks row 5<->6 on cols 7,8 -> WAIT: let's check!
    // Row 4<->5 is blocked for cols 0..7; col 7<->8 is blocked for rows 4,5 (v(4,7)); row 5<->6 is blocked for cols 7,8 (h(5,7)) -> NO path from row 0..4 to row 6..8!
    let s2 = createInitialState({ mode: 'local-two-player' });
    for (const [ori, r, c] of [
      ['h', 4, 0],
      ['h', 4, 2],
      ['h', 4, 4],
      ['h', 4, 6],
      ['v', 4, 7],
    ]) {
      s2 = applyAction(s2, { type: 'wall', orientation: ori, row: r, col: c }).state;
    }
    const sealAttempt = canPlaceWall(s2, 'h', 5, 7, 'P2');
    assert.equal(sealAttempt.ok, false);
    assert.equal(sealAttempt.reason, 'blocks_path');
  });

  it('supports straight jump over adjacent opponent and diagonal sidestep when blocked behind opponent', () => {
    let state = createInitialState({ mode: 'local-two-player' });
    // Advance pawns straight toward each other until P1=(5,4) and P2=(4,4)
    const march = [
      [7, 4], [1, 4],
      [6, 4], [2, 4],
      [5, 4], [3, 4],
      [4, 4], // P1=(4,4), P2=(3,4) — face to face!
    ];
    for (const to of march) {
      state = applyAction(state, { type: 'move', to }).state;
    }
    // Now P2 is at (3,4) facing P1 at (4,4): P2 can jump straight over P1 to (5,4)!
    const p2JumpMoves = getLegalPawnMoves(state, 'P2').map(([r, c]) => `${r},${c}`);
    assert.ok(p2JumpMoves.includes('5,4'), 'P2 should be able to jump straight over P1 to (5,4)');

    // Place wall behind P1 at h(4,4) (blocks (4,4)<->(5,4)) so P2's straight jump is blocked -> diagonal sidesteps (4,3) & (4,5) open!
    state = applyAction(state, { type: 'wall', orientation: 'h', row: 4, col: 4 }).state; // P2 places wall
    state = applyAction(state, { type: 'move', to: [2, 4] }).state; // wait, P1 at (4,4) can jump over P2 at (3,4) to (2,4)!
    // Instead test P1 jumping when blocked behind P2:
    let diagState = createInitialState({ mode: 'local-two-player' });
    for (const to of [[7, 4], [1, 4], [6, 4], [2, 4], [5, 4], [3, 4]]) {
      diagState = applyAction(diagState, { type: 'move', to }).state;
    }
    // P1=(5,4), P2=(3,4); P1 places wall h(2,4) behind P2, P2 steps to (4,4) right in front of P1!
    diagState = applyAction(diagState, { type: 'wall', orientation: 'h', row: 2, col: 4 }).state;
    // Wait h(2,4) blocks (2,4)<->(3,4), not (3,4)<->(4,4). Put wall at h(3,4) behind P2 when P2 is at (4,4) -> blocks (3,4)<->(4,4)!
    diagState = applyAction(diagState, { type: 'move', to: [4, 4] }).state; // P2 moves to (4,4)
    // Wait: P1 is at (5,4), P2 is at (4,4), wall h(2,4) is behind (3,4). Let's place h(3,4) while P1 moves first:
    let diag2 = createInitialState({ mode: 'local-two-player' });
    for (const to of [[7, 4], [1, 4], [6, 4], [2, 4], [5, 4], [3, 4]]) {
      diag2 = applyAction(diag2, { type: 'move', to }).state;
    }
    diag2 = applyAction(diag2, { type: 'move', to: [4, 4] }).state; // P1=(4,4), P2=(3,4)
    diag2 = applyAction(diag2, { type: 'wall', orientation: 'h', row: 4, col: 4 }).state; // P2 places wall behind P1 (blocks 4,4<->5,4)
    // Now on P1's turn, P1 places a dummy wall? No, P1 moves? Wait P2 needs to move to test P2 jumping over P1!
    diag2 = applyAction(diag2, { type: 'wall', orientation: 'h', row: 0, col: 0 }).state; // P1 places irrelevant wall
    // Now it's P2's turn: P2=(3,4), P1=(4,4), wall blocks (4,4)<->(5,4) -> P2 CANNOT jump to (5,4) and CAN sidestep to (4,3) and (4,5)!
    const p2Diag = getLegalPawnMoves(diag2, 'P2').map(([r, c]) => `${r},${c}`);
    assert.equal(p2Diag.includes('5,4'), false);
    assert.ok(p2Diag.includes('4,3'));
    assert.ok(p2Diag.includes('4,5'));
  });

  it('wins when reaching goal row and AI chooses legal actions deterministically', () => {
    let state = createInitialState({ mode: 'computer', difficulty: 'hard' });
    // Advance P1 to row 1, then let P1 win on row 0
    for (let step = 7; step >= 1; step -= 1) {
      state = applyAction(state, { type: 'move', to: [step, 4] }).state;
      // P2 moves sideways on row 0 so pawns don't collide
      const p2Col = state.pawns.P2[1] === 4 ? 3 : 4;
      state = applyAction(state, { type: 'move', to: [0, p2Col] }).state;
    }
    // P1 is at (1,4); AI as P1 must take immediate winning step to (0,4)!
    const winAct = chooseAiAction(state, createRng(1));
    assert.deepEqual(winAct, { type: 'move', to: [0, 4] });
    const won = applyAction(state, winAct);
    assert.equal(won.ok, true);
    assert.equal(won.state.status, 'won');
    assert.equal(won.state.winner, 'P1');
    assert.equal(applyAction(won.state, { type: 'move', to: [1, 4] }).reason, 'game_over');

    // Determinism across all difficulties
    for (const difficulty of ['easy', 'medium', 'hard']) {
      let s = createInitialState({ mode: 'computer', difficulty });
      s = applyAction(s, { type: 'move', to: [7, 4] }).state;
      const a1 = chooseAiAction(s, createRng('mr-seed'));
      const a2 = chooseAiAction(s, createRng('mr-seed'));
      assert.deepEqual(a1, a2);
      assert.equal(applyAction(s, a1).ok, true);
    }
  });
});
