import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createRng } from '../../../shared/js/rng.js';
import {
  buildCandidateEdges,
  isNetworkConnected,
  evaluateNetwork,
  countSolutions,
  generatePuzzle,
  createStateFromPuzzle,
  setEdgeBridge,
  cycleEdgeBridge,
  applyHint,
  undoMove,
  restartCurrentPuzzle,
} from '../rules.js';

describe('027 Hashiwokakero rules engine', () => {
  it('generates deterministic uniquely solvable puzzles across 7x7, 9x9, and 11x11', () => {
    for (const [diff, expectedSize] of [['easy', 7], ['medium', 9], ['hard', 11]]) {
      const p1 = generatePuzzle(diff, createRng(`hashi-unit-${diff}`));
      const p2 = generatePuzzle(diff, createRng(`hashi-unit-${diff}`));
      assert.equal(p1.size, expectedSize);
      assert.deepEqual(p1.islands, p2.islands);
      assert.deepEqual(p1.solution, p2.solution);
      assert.equal(countSolutions(p1.islands, p1.edges, 2), 1);
      assert.equal(evaluateNetwork(p1.islands, p1.edges, p1.solution).solved, true);
    }
  });

  it('rejects crossing bridges without mutation and distinguishes disconnected islands with matching counts', () => {
    // 4 islands arranged in a plus: Left (2,0), Right (2,4), Top (0,2), Bottom (4,2)
    // Horizontal edge (0-1) crosses Vertical edge (2-3)!
    const islands = [
      { id: 0, r: 2, c: 0, target: 1 },
      { id: 1, r: 2, c: 4, target: 1 },
      { id: 2, r: 0, c: 2, target: 1 },
      { id: 3, r: 4, c: 2, target: 1 },
    ];
    const edges = buildCandidateEdges(islands);
    assert.equal(edges.length, 2);
    assert.deepEqual(edges[0].crossings, [1]);

    const puzzle = { difficulty: 'easy', size: 5, islands, edges, solution: [1, 0] };
    const s0 = createStateFromPuzzle(puzzle);
    const s1 = setEdgeBridge(s0, 0, 1);
    assert.equal(s1.ok, true);

    // Attempting to place vertical bridge crossing active horizontal bridge MUST fail
    const badCross = setEdgeBridge(s1.state, 1, 1);
    assert.equal(badCross.ok, false);
    assert.equal(badCross.reason, 'crossing_bridge');
    assert.equal(s1.state.bridges[1], 0);

    // Disconnected check: 4 islands in 2 separate pairs, all targets matched but NOT connected!
    const pairs = [
      { id: 0, r: 0, c: 0, target: 1 },
      { id: 1, r: 0, c: 2, target: 1 },
      { id: 2, r: 2, c: 0, target: 1 },
      { id: 3, r: 2, c: 2, target: 1 },
    ];
    const pairEdges = buildCandidateEdges(pairs);
    // Horizontal edges are 0-1 and 2-3 (indices 0 and 1); vertical are 0-2 and 1-3 (indices 2 and 3)
    const bridges = [1, 1, 0, 0];
    const ev = evaluateNetwork(pairs, pairEdges, bridges);
    assert.equal(ev.satisfiedCount, 4);
    assert.equal(ev.connected, false);
    assert.equal(ev.solved, false);
    assert.equal(isNetworkConnected(pairs, pairEdges, [1, 1, 1, 0]), true);
  });

  it('cycles bridges 0->1->2->0, supports undo, verified hint, restart, and win transition', () => {
    const puzzle = generatePuzzle('easy', createRng('hashi-win'));
    const nearSolved = puzzle.solution.slice();
    const activeEdge = nearSolved.findIndex((v) => v > 0);
    nearSolved[activeEdge] = 0;

    const s0 = createStateFromPuzzle(puzzle, { bridges: nearSolved });
    assert.equal(s0.status, 'playing');

    const c1 = cycleEdgeBridge(s0, activeEdge);
    assert.equal(c1.ok, true);
    assert.equal(c1.state.bridges[activeEdge], 1);

    if (c1.state.status === 'playing') {
      const c2 = cycleEdgeBridge(c1.state, activeEdge);
      assert.equal(c2.state.bridges[activeEdge], 2);
      assert.equal(c2.state.status, 'won');
    } else {
      assert.equal(c1.state.status, 'won');
    }

    // Undo and Hint from s0
    const sEmpty = createStateFromPuzzle(puzzle);
    const sStep = cycleEdgeBridge(sEmpty, activeEdge).state;
    const undone = undoMove(sStep);
    assert.equal(undone.ok, true);
    assert.equal(undone.state.bridges[activeEdge], 0);

    const hinted = applyHint(s0);
    assert.equal(hinted.ok, true);
    assert.equal(hinted.state.hintsUsed, 1);
    assert.equal(hinted.state.status, 'won');

    const reset = restartCurrentPuzzle(hinted.state);
    assert.equal(reset.status, 'playing');
    assert.ok(reset.bridges.every((b) => b === 0));
    assert.equal(reset.hintsUsed, 0);
  });
});
