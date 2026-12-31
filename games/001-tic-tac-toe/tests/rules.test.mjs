import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createRng } from '../../../shared/js/rng.js';
import {
  WIN_LINES,
  createInitialState,
  getLegalMoves,
  isValidMove,
  applyMove,
  evaluateBoard,
  chooseAiMove,
} from '../rules.js';

describe('001 Tic Tac Toe rules engine', () => {
  it('initializes an empty 3x3 board with X starting and 9 legal moves', () => {
    const state = createInitialState();
    assert.deepEqual(state.board, Array(9).fill(null));
    assert.equal(state.currentPlayer, 'X');
    assert.equal(state.status, 'playing');
    assert.equal(state.winner, null);
    assert.deepEqual(getLegalMoves(state), [0, 1, 2, 3, 4, 5, 6, 7, 8]);
  });

  it('alternates X and O and rejects occupied or out-of-bounds squares without mutation', () => {
    let state = createInitialState({ mode: 'local-two-player' });
    const r1 = applyMove(state, 4);
    assert.equal(r1.ok, true);
    assert.equal(state.board[4], null); // pure, original untouched
    state = r1.state;
    assert.equal(state.board[4], 'X');
    assert.equal(state.currentPlayer, 'O');

    const badOccupied = applyMove(state, 4);
    assert.equal(badOccupied.ok, false);
    assert.equal(badOccupied.reason, 'cell_occupied');
    assert.equal(badOccupied.state, state);

    const badRange = applyMove(state, 9);
    assert.equal(badRange.ok, false);
    assert.equal(badRange.reason, 'out_of_bounds');
    assert.equal(isValidMove(state, -1), false);

    const r2 = applyMove(state, 0);
    assert.equal(r2.ok, true);
    assert.equal(r2.state.board[0], 'O');
    assert.equal(r2.state.currentPlayer, 'X');
  });

  it('detects all 8 winning lines (rows, columns, diagonals) and locks board after win', () => {
    for (const line of WIN_LINES) {
      for (const symbol of ['X', 'O']) {
        const board = Array(9).fill(null);
        for (const idx of line) board[idx] = symbol;
        const res = evaluateBoard(board);
        assert.equal(res.status, 'won');
        assert.equal(res.winner, symbol);
        assert.deepEqual(res.winningLine, line);
      }
    }

    // Play out a diagonal win for X: 0, 1, 4, 2, 8
    let state = createInitialState({ mode: 'local-two-player' });
    for (const idx of [0, 1, 4, 2, 8]) {
      const r = applyMove(state, idx);
      assert.equal(r.ok, true);
      state = r.state;
    }
    assert.equal(state.status, 'won');
    assert.equal(state.winner, 'X');
    assert.deepEqual(state.winningLine, [0, 4, 8]);
    assert.deepEqual(getLegalMoves(state), []);

    const afterWin = applyMove(state, 3);
    assert.equal(afterWin.ok, false);
    assert.equal(afterWin.reason, 'game_over');
  });

  it('detects a full drawn board with no winner', () => {
    // X O X / X O O / O X X -> draw
    const moves = [0, 1, 2, 4, 3, 5, 7, 6, 8];
    let state = createInitialState({ mode: 'local-two-player' });
    for (const idx of moves) {
      const r = applyMove(state, idx);
      assert.equal(r.ok, true);
      state = r.state;
    }
    assert.equal(state.status, 'draw');
    assert.equal(state.winner, null);
    assert.equal(state.winningLine, null);
    assert.deepEqual(getLegalMoves(state), []);
  });

  it('AI always makes legal moves across difficulties and is deterministic for a fixed seed', () => {
    for (const difficulty of ['easy', 'medium', 'hard']) {
      let state = createInitialState({ mode: 'computer', difficulty });
      const rng1 = createRng('seed-ttt-1');
      const rng2 = createRng('seed-ttt-1');
      const move1 = chooseAiMove(state, rng1);
      const move2 = chooseAiMove(state, rng2);
      assert.equal(move1, move2);
      assert.equal(isValidMove(state, move1), true);
    }
  });

  it('hard AI never loses against any possible human move sequence (as O)', () => {
    function verifyUnbeatable(state) {
      if (state.status !== 'playing') {
        assert.notEqual(state.winner, 'X', 'Hard AI (O) should never lose to X');
        return;
      }
      if (state.currentPlayer === 'X') {
        for (const move of getLegalMoves(state)) {
          const next = applyMove(state, move).state;
          verifyUnbeatable(next);
        }
      } else {
        const aiMove = chooseAiMove(state, createRng(7));
        assert.equal(isValidMove(state, aiMove), true);
        const next = applyMove(state, aiMove).state;
        verifyUnbeatable(next);
      }
    }
    verifyUnbeatable(createInitialState({ mode: 'computer', difficulty: 'hard' }));
  });
});
