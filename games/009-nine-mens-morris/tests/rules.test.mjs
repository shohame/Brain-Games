import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createRng } from '../../../shared/js/rng.js';
import {
  NODE_COUNT,
  QUIET_DRAW_LIMIT,
  createInitialState,
  createCustomState,
  getPlayerPhase,
  getRemovableTargets,
  getLegalActions,
  applyAction,
  chooseAiTurn,
} from '../rules.js';

describe('009 Nine Mens Morris rules engine', () => {
  it('starts empty with 9 unplaced stones each, 24 legal placements, and Dark moving first', () => {
    const state = createInitialState();
    assert.equal(state.board.length, NODE_COUNT);
    assert.deepEqual(state.unplaced, { B: 9, W: 9 });
    assert.equal(state.currentPlayer, 'B');
    assert.equal(getPlayerPhase(state, 'B'), 'placing');
    assert.equal(getLegalActions(state).length, 24);
  });

  it('triggers capture on mill formation and enforces protected-mill capture rule', () => {
    // Set up B at 0, 1 (one away from mill [0,1,2]); W has a mill [4,5,6] AND an unprotected stone at 10
    const board = Array(NODE_COUNT).fill(null);
    board[0] = 'B';
    board[1] = 'B';
    board[4] = 'W';
    board[5] = 'W';
    board[6] = 'W';
    board[10] = 'W';

    let state = createCustomState(board, { currentPlayer: 'B', unplaced: { B: 2, W: 2 } });
    // Placing B at 2 forms mill [0,1,2]
    const millRes = applyAction(state, { type: 'place', to: 2 });
    assert.equal(millRes.ok, true);
    state = millRes.state;
    assert.equal(state.pendingCapture, true);
    assert.equal(state.currentPlayer, 'B');

    // Non-capture action rejected while capture pending
    assert.equal(applyAction(state, { type: 'place', to: 8 }).reason, 'capture_required');

    // Protected W mill stone (4) rejected because unprotected stone (10) exists
    assert.deepEqual(getRemovableTargets(state.board, 'W'), [10]);
    assert.equal(applyAction(state, { type: 'capture', target: 4 }).reason, 'invalid_capture_target');

    // Removing unprotected stone 10 succeeds and passes turn to W
    const capRes = applyAction(state, { type: 'capture', target: 10 });
    assert.equal(capRes.ok, true);
    assert.equal(capRes.state.board[10], null);
    assert.equal(capRes.state.pendingCapture, false);
    assert.equal(capRes.state.currentPlayer, 'W');

    // When ALL W stones are in mills ([4,5,6]), mill stones become removable!
    assert.deepEqual(getRemovableTargets(capRes.state.board, 'W'), [4, 5, 6]);
  });

  it('enforces adjacent movement in moving phase and global flying at 3 stones', () => {
    const moveBoard = Array(NODE_COUNT).fill(null);
    moveBoard[0] = 'B';
    moveBoard[2] = 'B';
    moveBoard[4] = 'B';
    moveBoard[6] = 'B'; // 4 B stones -> moving phase
    moveBoard[8] = 'W';
    moveBoard[10] = 'W';
    moveBoard[12] = 'W'; // 3 W stones -> flying phase

    const state = createCustomState(moveBoard, { currentPlayer: 'B', unplaced: { B: 0, W: 0 } });
    assert.equal(getPlayerPhase(state, 'B'), 'moving');
    assert.equal(getPlayerPhase(state, 'W'), 'flying');

    // Non-adjacent jump from 0 -> 16 rejected in moving phase
    assert.equal(applyAction(state, { type: 'move', from: 0, to: 16 }).reason, 'not_adjacent');
    // Adjacent move 0 -> 1 succeeds
    const resB = applyAction(state, { type: 'move', from: 0, to: 1 });
    assert.equal(resB.ok, true);

    // W has 3 stones -> flying allows jumping 8 -> 20
    const resW = applyAction(resB.state, { type: 'move', from: 8, to: 20 });
    assert.equal(resW.ok, true);
    assert.equal(resW.state.board[20], 'W');
  });

  it('detects reduction victory (< 3 stones), immobilization victory, and 50-move quiet draw', () => {
    // Reduction victory: B forms mill [0,1,2] and removes one of W's 3 stones -> W drops to 2 stones -> B wins
    const redBoard = Array(NODE_COUNT).fill(null);
    redBoard[0] = 'B';
    redBoard[1] = 'B';
    redBoard[3] = 'B';
    redBoard[20] = 'B';
    redBoard[8] = 'W';
    redBoard[10] = 'W';
    redBoard[12] = 'W';
    let s = createCustomState(redBoard, { currentPlayer: 'B', unplaced: { B: 0, W: 0 } });
    s = applyAction(s, { type: 'move', from: 3, to: 2 }).state; // forms [0,1,2]
    assert.equal(s.pendingCapture, true);
    s = applyAction(s, { type: 'capture', target: 8 }).state;
    assert.equal(s.status, 'won');
    assert.equal(s.winner, 'B');

    // Immobilization victory: W has 4 stones completely surrounded (0, 2, 4, 6 blocked by B on 1, 3, 5, 7)
    const immBoard = Array(NODE_COUNT).fill(null);
    immBoard[0] = 'W';
    immBoard[2] = 'W';
    immBoard[4] = 'W';
    immBoard[6] = 'W';
    immBoard[1] = 'B';
    immBoard[3] = 'B';
    immBoard[5] = 'B';
    immBoard[7] = 'B';
    const immState = createCustomState(immBoard, { currentPlayer: 'W', unplaced: { B: 0, W: 0 } });
    assert.equal(immState.status, 'won');
    assert.equal(immState.winner, 'B');

    // Quiet 50-move draw
    const drawBoard = Array(NODE_COUNT).fill(null);
    drawBoard[0] = 'B';
    drawBoard[2] = 'B';
    drawBoard[4] = 'B';
    drawBoard[6] = 'B';
    drawBoard[8] = 'W';
    drawBoard[10] = 'W';
    drawBoard[12] = 'W';
    drawBoard[14] = 'W';
    const nearDraw = createCustomState(drawBoard, {
      currentPlayer: 'B',
      unplaced: { B: 0, W: 0 },
      quietMoves: QUIET_DRAW_LIMIT - 1,
    });
    const drawRes = applyAction(nearDraw, { type: 'move', from: 0, to: 1 });
    assert.equal(drawRes.ok, true);
    assert.equal(drawRes.state.status, 'draw');
    assert.equal(drawRes.state.drawReason, 'fifty_move');
  });

  it('AI returns legal complete turns across difficulties, completes mills, and is deterministic', () => {
    const millBoard = Array(NODE_COUNT).fill(null);
    millBoard[0] = 'W';
    millBoard[1] = 'W';
    millBoard[8] = 'B';
    millBoard[10] = 'B';
    const state = createCustomState(millBoard, {
      currentPlayer: 'W',
      unplaced: { B: 7, W: 7 },
      mode: 'computer',
      difficulty: 'medium',
    });
    const actions = chooseAiTurn(state, createRng(1));
    assert.ok(Array.isArray(actions));
    assert.equal(actions.length, 2); // place at 2 + capture a B stone
    assert.equal(actions[0].to, 2);
    assert.equal(actions[1].type, 'capture');

    for (const difficulty of ['easy', 'medium', 'hard']) {
      const init = createInitialState({ mode: 'computer', difficulty });
      const t1 = chooseAiTurn(init, createRng('nmm-seed'));
      const t2 = chooseAiTurn(init, createRng('nmm-seed'));
      assert.deepEqual(t1, t2);
      let cur = init;
      for (const act of t1) {
        const r = applyAction(cur, act);
        assert.equal(r.ok, true);
        cur = r.state;
      }
      assert.equal(cur.currentPlayer, 'W');
    }
  });
});
