import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createRng } from '../../../shared/js/rng.js';
import {
  isStrongNode,
  getNeighbors,
  countPieces,
  createInitialState,
  createCustomState,
  getLegalActions,
  applyAction,
  chooseAiAction,
} from '../rules.js';

describe('016 Fanorona rules engine', () => {
  it('initializes Dimy (5x5, 12v12) and Tsivy (9x5, 22v22) with authentic strong/weak diagonal topology', () => {
    const dimy = createInitialState({ variant: 'dimy', mode: 'local-two-player' });
    assert.equal(dimy.rows, 5);
    assert.equal(dimy.cols, 5);
    assert.deepEqual(countPieces(dimy.board), { W: 12, B: 12 });
    assert.equal(dimy.board[2][2], null);
    assert.equal(dimy.currentPlayer, 'W');

    const tsivy = createInitialState({ variant: 'tsivy' });
    assert.equal(tsivy.cols, 9);
    assert.deepEqual(countPieces(tsivy.board), { W: 22, B: 22 });
    assert.equal(tsivy.board[2][4], null);

    // Strong center (2,2) has 8 neighbors; weak node (2,1) has 4 orthogonal neighbors only
    assert.equal(isStrongNode(2, 2), true);
    assert.equal(getNeighbors(5, 5, 2, 2).length, 8);
    assert.equal(isStrongNode(2, 1), false);
    assert.equal(getNeighbors(5, 5, 2, 1).length, 4);

    // Reject illegal diagonal move from weak node (2,1) to (1,2)
    const bad = applyAction(dimy, { type: 'move', from: [2, 1], to: [1, 2], captureType: 'none' });
    assert.equal(bad.ok, false);
    assert.equal(dimy.board[2][1], 'W');
  });

  it('captures contiguous lines by Approach and Withdrawal and offers both choices when eligible', () => {
    const s = createInitialState({ variant: 'dimy', mode: 'local-two-player' });
    const legal = getLegalActions(s);

    // Moving (2,1) -> (2,2) qualifies for BOTH approach (capturing 2,3) and withdrawal (capturing 2,0)
    const dual = legal.filter(
      (a) => a.type === 'move' && a.from[0] === 2 && a.from[1] === 1 && a.to[0] === 2 && a.to[1] === 2,
    );
    assert.equal(dual.length, 2);
    assert.deepEqual(dual.map((a) => a.captureType).sort(), ['approach', 'withdrawal']);

    // Approach capture from (3,2) -> (2,2) removes contiguous Black stones at (1,2) and (0,2)
    const appRes = applyAction(s, {
      type: 'move',
      from: [3, 2],
      to: [2, 2],
      captureType: 'approach',
    });
    assert.equal(appRes.ok, true);
    assert.equal(appRes.action.captured.length, 2);
    assert.equal(appRes.state.board[1][2], null);
    assert.equal(appRes.state.board[0][2], null);
    assert.equal(countPieces(appRes.state.board).B, 10);

    // Withdrawal capture from (2,1) -> (2,2) removes Black stone at (2,0) while keeping (2,3)
    const witRes = applyAction(s, {
      type: 'move',
      from: [2, 1],
      to: [2, 2],
      captureType: 'withdrawal',
    });
    assert.equal(witRes.ok, true);
    assert.equal(witRes.state.board[2][0], null);
    assert.equal(witRes.state.board[2][3], 'B');
  });

  it('enforces capture chain constraints: no revisit, no repeating same direction, and optional end_turn', () => {
    // Custom 5x5 board:
    // White at (2,0). Step 1: (2,0)->(2,1) approaches Black at (2,2) -> removes (2,2).
    // Now White is at (2,1) with lastDir (0, +1) and visited {(2,0), (2,1)}.
    // Place Black at (2,3) so moving (2,1)->(2,2) WOULD be same direction (0, +1) -> MUST BE FORBIDDEN!
    // Place Black at (0,1) so moving (2,1)->(1,1) changes direction (-1, 0) -> MUST BE LEGAL!
    // Also place Black at (2,4) so game doesn't end immediately.
    const board = [
      [null, 'B', null, null, null],
      [null, null, null, null, null],
      ['W', null, 'B', 'B', 'B'],
      [null, null, null, null, null],
      [null, null, null, null, null],
    ];
    // Wait: (2,0)->(2,1) captures contiguous (2,2), (2,3), (2,4) all at once! Leave gap at (2,3)=null, B at (2,4).
    board[2][3] = null;
    board[2][4] = 'B';
    // Put B at (2,3)? No, gap at (2,3) means (2,1)->(2,2) approaches (2,3)=null so wouldn't capture; put B at (2,3) only AFTER gap?
    // Better: put B at (2,2) and gap (2,3)=null, B at (2,4) doesn't test same-dir capture from (2,1)->(2,2).
    // To test same-dir (0,+1) from (2,1)->(2,2) capturing by WITHDRAWAL: put B behind (2,1) at (2,0)? No, (2,0) is empty.
    // To test same-dir (0,+1) from (2,1)->(2,2) capturing by APPROACH: put B at (2,2) removed on step 1, so step 1 is WITHDRAWAL!
    // Step 1: White at (2,1) -> (2,2) withdraws Black at (2,0)!
    // Then White at (2,2) with lastDir (0,+1) could approach Black at (2,4) via (2,2)->(2,3) in SAME direction (0,+1) -> MUST BE BLOCKED!
    // Meanwhile White at (2,2) -> (1,2) approaches Black at (0,2) in NEW direction (-1,0) -> MUST BE ALLOWED!
    const chainBoard = [
      [null, null, 'B', null, null],
      [null, null, null, null, null],
      ['B', 'W', null, null, 'B'],
      [null, null, null, null, null],
      [null, null, null, null, 'B'],
    ];
    const s0 = createCustomState(chainBoard, { currentPlayer: 'W', mode: 'local-two-player' });
    const step1 = applyAction(s0, {
      type: 'move',
      from: [2, 1],
      to: [2, 2],
      captureType: 'withdrawal',
    });
    assert.equal(step1.ok, true);
    assert.equal(step1.state.currentPlayer, 'W');
    assert.ok(step1.state.chain);

    const chainActions = getLegalActions(step1.state);
    // Same-direction move (2,2)->(2,3) capturing (2,4) MUST be forbidden
    const forbiddenSameDir = chainActions.some(
      (a) => a.type === 'move' && a.to[0] === 2 && a.to[1] === 3,
    );
    assert.equal(forbiddenSameDir, false);

    // Revisiting (2,1) MUST be forbidden
    const forbiddenRevisit = chainActions.some(
      (a) => a.type === 'move' && a.to[0] === 2 && a.to[1] === 1,
    );
    assert.equal(forbiddenRevisit, false);

    // Direction-changing capture (2,2)->(1,2) approaching (0,2) MUST be legal
    const allowedTurn = chainActions.some(
      (a) => a.type === 'move' && a.to[0] === 1 && a.to[1] === 2 && a.captureType === 'approach',
    );
    assert.equal(allowedTurn, true);

    // Voluntarily ending turn passes control to Black
    const ended = applyAction(step1.state, { type: 'end_turn' });
    assert.equal(ended.ok, true);
    assert.equal(ended.state.currentPlayer, 'B');
    assert.equal(ended.state.chain, null);
  });

  it('detects elimination win and 60-ply draw and keeps AI moves legal and deterministic', () => {
    const winBoard = [
      [null, null, null, null, null],
      [null, null, 'B', null, null],
      [null, null, null, null, null],
      [null, null, 'W', null, null],
      [null, null, null, null, null],
    ];
    const sWin = createCustomState(winBoard, { currentPlayer: 'W', difficulty: 'hard' });
    const aiWin = chooseAiAction(sWin, createRng(11));
    const aiWin2 = chooseAiAction(sWin, createRng(11));
    assert.deepEqual(aiWin, aiWin2);
    const res = applyAction(sWin, aiWin);
    assert.equal(res.ok, true);
    assert.equal(res.state.status, 'won');
    assert.equal(res.state.winner, 'W');
    assert.equal(res.state.endReason, 'elimination');

    // 60-ply no-capture draw
    const drawBoard = [
      ['W', null, null, null, null],
      [null, null, null, null, null],
      [null, null, null, null, null],
      [null, null, null, null, null],
      [null, null, null, null, 'B'],
    ];
    const sDraw = createCustomState(drawBoard, { currentPlayer: 'W', noCapturePlies: 59 });
    const rDraw = applyAction(sDraw, { type: 'move', from: [0, 0], to: [0, 1], captureType: 'none' });
    assert.equal(rDraw.ok, true);
    assert.equal(rDraw.state.status, 'draw');
    assert.equal(rDraw.state.endReason, 'draw_plies');

    // Deterministic AI playout on Dimy
    let sim = createInitialState({ variant: 'dimy', mode: 'computer', difficulty: 'medium' });
    const rng = createRng('fanorona-sim');
    for (let i = 0; i < 20 && sim.status === 'playing'; i += 1) {
      const act = chooseAiAction(sim, rng);
      assert.ok(act);
      const step = applyAction(sim, act);
      assert.equal(step.ok, true);
      sim = step.state;
    }
  });
});
