import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  PIECE_DEFS,
  PUZZLES,
  applyHint,
  clipPolygon,
  createInitialState,
  evaluateBoard,
  flipPiece,
  getPieceVertices,
  movePiece,
  polygonArea,
  restartCurrentPuzzle,
  rotatePiece,
  selectPiece,
  snapPiecePosition,
  undoMove,
} from '../rules.js';

describe('Game 044: Tangram rules', () => {
  it('defines 7 classic pieces with total area 16 and 12 valid non-overlapping silhouettes', () => {
    assert.equal(PIECE_DEFS.length, 7);
    assert.equal(PUZZLES.length, 12);

    const totalPieceArea = PIECE_DEFS.reduce((acc, p) => acc + p.area, 0);
    assert.equal(totalPieceArea, 16);

    for (const puzzle of PUZZLES) {
      assert.equal(puzzle.solution.length, 7, `${puzzle.id} must have 7 pieces`);
      const polys = puzzle.solution.map((p) => getPieceVertices(p));
      let sumArea = 0;
      for (const poly of polys) sumArea += polygonArea(poly);
      assert.ok(Math.abs(sumArea - 16) < 0.01, `${puzzle.id} area should be 16, got ${sumArea}`);

      for (let i = 0; i < polys.length; i += 1) {
        for (let j = i + 1; j < polys.length; j += 1) {
          const ov = polygonArea(clipPolygon(polys[i], polys[j]));
          assert.ok(ov < 0.001, `${puzzle.id} overlap between ${puzzle.solution[i].id} and ${puzzle.solution[j].id}: ${ov}`);
        }
      }

      const solvedState = {
        ...createInitialState({
          difficulty: puzzle.difficulty,
          levelIndex: PUZZLES.filter((x) => x.difficulty === puzzle.difficulty).indexOf(puzzle),
        }),
        pieces: puzzle.solution.map((s) => ({ ...s, placed: true })),
      };
      const evalRes = evaluateBoard(solvedState);
      assert.equal(evalRes.won, true, `${puzzle.id} canonical solution must win`);
      assert.equal(evalRes.coveragePct, 100);
    }
  });

  it('accepts alternative valid tilings (swapped congruent triangles & rotated square)', () => {
    const base = createInitialState({ difficulty: 'easy', levelIndex: 0 });
    const solMap = new Map(base.solution.map((s) => [s.id, s]));

    // Swap LT1 and LT2, swap ST1 and ST2, and rotate SQ by 90deg (+2 steps)
    const altPieces = base.solution.map((s) => {
      if (s.id === 'LT1') return { ...solMap.get('LT2'), id: 'LT1', placed: true };
      if (s.id === 'LT2') return { ...solMap.get('LT1'), id: 'LT2', placed: true };
      if (s.id === 'ST1') return { ...solMap.get('ST2'), id: 'ST1', placed: true };
      if (s.id === 'ST2') return { ...solMap.get('ST1'), id: 'ST2', placed: true };
      if (s.id === 'SQ') return { ...s, rot: (s.rot + 2) % 8, placed: true };
      return { ...s, placed: true };
    });

    const evalRes = evaluateBoard({ ...base, pieces: altPieces });
    assert.equal(evalRes.won, true);
    assert.equal(evalRes.overlapping.size, 0);
  });

  it('detects overlaps, rotates in 45deg increments, and flips only the parallelogram', () => {
    let st = createInitialState({ difficulty: 'easy', levelIndex: 0 });
    // Move LT2 directly on top of LT1
    const lt1 = st.pieces.find((p) => p.id === 'LT1');
    st = movePiece(st, 'LT2', lt1.x, lt1.y, { snap: false });
    const ev = evaluateBoard(st);
    assert.equal(ev.won, false);
    assert.ok(ev.overlapping.has('LT1') && ev.overlapping.has('LT2'));

    // Rotate 45deg
    const beforeRot = st.pieces.find((p) => p.id === 'MT').rot;
    st = rotatePiece(st, 'MT', 1);
    assert.equal(st.pieces.find((p) => p.id === 'MT').rot, (beforeRot + 1) % 8);

    // Flipping non-flippable piece is a no-op; flipping PG toggles flipped
    const beforeSq = st.pieces.find((p) => p.id === 'SQ').flipped;
    st = flipPiece(st, 'SQ');
    assert.equal(st.pieces.find((p) => p.id === 'SQ').flipped, beforeSq);

    const beforePg = st.pieces.find((p) => p.id === 'PG').flipped;
    st = flipPiece(st, 'PG');
    assert.equal(st.pieces.find((p) => p.id === 'PG').flipped, !beforePg);
  });

  it('supports magnetic snapping, hint completion, undo, and restart', () => {
    let st = createInitialState({ difficulty: 'easy', levelIndex: 0 });
    const targetLt1 = st.solution.find((p) => p.id === 'LT1');

    // Near-target position snaps directly to exact target coordinates
    const snapped = snapPiecePosition(st, 'LT1', targetLt1.x + 0.15, targetLt1.y - 0.12);
    assert.equal(snapped.snapped, true);
    assert.ok(Math.abs(snapped.x - targetLt1.x) < 1e-4);
    assert.ok(Math.abs(snapped.y - targetLt1.y) < 1e-4);

    // 7 hints solve the puzzle completely
    for (let i = 0; i < 7; i += 1) {
      st = applyHint(st);
    }
    assert.equal(st.status, 'won');
    assert.equal(st.hintsUsed, 7);

    // Undo reverts win
    st = undoMove(st);
    assert.equal(st.status, 'playing');

    // Restart clears moves & history
    st = selectPiece(st, 'PG');
    st = restartCurrentPuzzle(st);
    assert.equal(st.moves, 0);
    assert.equal(st.history.length, 0);
  });
});
