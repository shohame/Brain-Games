import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createRng } from '../../../shared/js/rng.js';
import {
  isStrongNode,
  getAllowedDirections,
  countPieces,
  createInitialState,
  createCustomState,
  getLegalMoves,
  applyMove,
  chooseAiMove,
} from '../rules.js';

describe('017 Alquerque rules engine', () => {
  it('initializes 12v12 setup with empty center, honors strong/weak diagonals, and rejects illegal moves', () => {
    const s = createInitialState({ mode: 'local-two-player' });
    assert.deepEqual(countPieces(s.board), { L: 12, D: 12 });
    assert.equal(s.board[2][2], null);
    assert.equal(s.currentPlayer, 'L');
    assert.equal(isStrongNode(2, 2), true);
    assert.equal(getAllowedDirections(2, 2).length, 8);
    assert.equal(isStrongNode(2, 3), false);
    assert.equal(getAllowedDirections(2, 3).length, 4);

    // Initially 4 Light pieces can step into (2,2): (2,3), (3,2), (3,1) diag, (3,3) diag
    const legal = getLegalMoves(s);
    assert.equal(legal.length, 4);

    // Reject moving a Dark piece on Light's turn without mutation
    const bad = applyMove(s, { from: [2, 1], to: [2, 2] });
    assert.equal(bad.ok, false);
    assert.equal(s.board[2][1], 'D');
  });

  it('enforces mandatory jump capture over non-capturing step moves and removes jumped stone', () => {
    const s0 = createInitialState({ mode: 'local-two-player' });
    // Light steps (2,3) -> (2,2)
    const s1 = applyMove(s0, { from: [2, 3], to: [2, 2] }).state;
    assert.equal(s1.currentPlayer, 'D');

    // Now Dark at (2,1) MUST jump over Light (2,2) to (2,3) — non-capturing step (1,2)->(2,3) isn't even connected,
    // and step (1,3)->(2,3) must be forbidden because a jump exists!
    const darkLegal = getLegalMoves(s1);
    assert.ok(darkLegal.every((m) => m.captured !== null));
    const stepBlocked = applyMove(s1, { from: [1, 3], to: [2, 3] });
    assert.equal(stepBlocked.ok, false);

    const jumpRes = applyMove(s1, { from: [2, 1], to: [2, 3] });
    assert.equal(jumpRes.ok, true);
    assert.deepEqual(jumpRes.move.captured, [2, 2]);
    assert.equal(jumpRes.state.board[2][2], null);
    assert.equal(countPieces(jumpRes.state.board).L, 11);
  });

  it('enforces mandatory chained multi-jumps with the same stone until no further jump exists', () => {
    // Light at (4,0) jumps diagonally over Dark at (3,1) to (2,2), then MUST jump orthogonally over Dark at (1,2) to (0,2)
    const board = [
      [null, null, null, null, 'D'],
      [null, null, 'D', null, null],
      [null, null, null, null, null],
      [null, 'D', null, null, null],
      ['L', null, null, null, 'L'],
    ];
    const s0 = createCustomState(board, { currentPlayer: 'L', mode: 'local-two-player' });
    const j1 = applyMove(s0, { from: [4, 0], to: [2, 2] });
    assert.equal(j1.ok, true);
    assert.equal(j1.state.currentPlayer, 'L');
    assert.deepEqual(j1.state.mustContinueFrom, [2, 2]);
    assert.equal(j1.state.board[3][1], null);

    // Other Light piece at (4,4) cannot move while multi-jump is active
    assert.equal(applyMove(j1.state, { from: [4, 4], to: [4, 3] }).ok, false);

    const j2 = applyMove(j1.state, { from: [2, 2], to: [0, 2] });
    assert.equal(j2.ok, true);
    assert.equal(j2.state.currentPlayer, 'D');
    assert.equal(j2.state.mustContinueFrom, null);
    assert.equal(j2.state.board[1][2], null);
    assert.deepEqual(countPieces(j2.state.board), { L: 2, D: 1 });
  });

  it('detects elimination win and 50-ply draw and keeps AI deterministic and legal', () => {
    const winBoard = [
      [null, null, null, null, null],
      [null, null, 'D', null, null],
      [null, null, 'L', null, null],
      [null, null, null, null, null],
      [null, null, null, null, null],
    ];
    const sWin = createCustomState(winBoard, { currentPlayer: 'L', difficulty: 'hard' });
    const ai1 = chooseAiMove(sWin, createRng(9));
    const ai2 = chooseAiMove(sWin, createRng(9));
    assert.deepEqual(ai1, ai2);
    const rWin = applyMove(sWin, ai1);
    assert.equal(rWin.ok, true);
    assert.equal(rWin.state.status, 'won');
    assert.equal(rWin.state.winner, 'L');
    assert.equal(rWin.state.endReason, 'elimination');

    // 50-ply draw
    const drawBoard = [
      ['L', null, null, null, null],
      [null, null, null, null, null],
      [null, null, null, null, null],
      [null, null, null, null, null],
      [null, null, null, null, 'D'],
    ];
    const sDraw = createCustomState(drawBoard, { currentPlayer: 'L', noCapturePlies: 49 });
    const rDraw = applyMove(sDraw, { from: [0, 0], to: [0, 1] });
    assert.equal(rDraw.state.status, 'draw');
    assert.equal(rDraw.state.endReason, 'draw_plies');

    // Short deterministic AI playout
    let sim = createInitialState({ mode: 'computer', difficulty: 'medium' });
    const rng = createRng('alquerque-sim');
    for (let i = 0; i < 20 && sim.status === 'playing'; i += 1) {
      const m = chooseAiMove(sim, rng);
      assert.ok(m);
      const r = applyMove(sim, m);
      assert.equal(r.ok, true);
      sim = r.state;
    }
  });
});
