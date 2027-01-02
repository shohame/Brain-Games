import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  VALID_DIFFICULTIES,
  LEVEL_DEFS,
  parseLevel,
  createStateFromLevel,
  createInitialState,
  movePlayer,
  getDeadlockedCrates,
  solveSokoban,
  applyHint,
  undoMove,
  restartCurrentPuzzle,
} from '../rules.js';

describe('Game 043: Sokoban rules engine', () => {
  it('verifies all 12 original warehouse levels are solvable via exact BFS solver', () => {
    for (const diff of VALID_DIFFICULTIES) {
      assert.equal(LEVEL_DEFS[diff].length, 4);
      for (let i = 0; i < LEVEL_DEFS[diff].length; i += 1) {
        const st = createInitialState({ difficulty: diff, levelIndex: i });
        assert.equal(st.status, 'playing');
        const path = solveSokoban(st, 80000);
        assert.ok(Array.isArray(path) && path.length > 0, `Level ${st.levelId} must be solvable`);

        let cur = st;
        for (const dir of path) {
          const res = movePlayer(cur, dir);
          assert.equal(res.ok, true);
          cur = res.state;
        }
        assert.equal(cur.status, 'won');
      }
    }
  });

  it('enforces wall blocking, no pulling, no pushing two crates at once, and corner deadlock detection', () => {
    const parsed = parseLevel('custom', 'easy', [
      '######',
      '# .  #',
      '# $$@#',
      '#    #',
      '######',
    ]);
    let st = createStateFromLevel(parsed);

    // Wall to the right -> blocked
    assert.equal(movePlayer(st, 'R').ok, false);
    // Two crates directly to the left -> cannot push two crates at once!
    const dbl = movePlayer(st, 'L');
    assert.equal(dbl.ok, false);
    assert.equal(dbl.reason, 'blocked_by_crate');

    // Step down then left -> does NOT pull the crate at (2,3)
    st = movePlayer(st, 'D').state;
    st = movePlayer(st, 'L').state;
    assert.equal(st.crates.some(([r, c]) => r === 2 && c === 3), true);

    // Push crate at (2,3) up into (1,3), then walk around and push it into corner (1,4) -> corner deadlock!
    const cornerParsed = parseLevel('corner', 'easy', [
      '#####',
      '# . #',
      '# $@#',
      '#####',
    ]);
    let cSt = createStateFromLevel(cornerParsed);
    // Push crate left from (2,2) to (2,1) -> non-goal corner (wall below & wall left)!
    cSt = movePlayer(cSt, 'L').state;
    const dead = getDeadlockedCrates(cSt.walls, cSt.goals, cSt.crates);
    assert.equal(dead.has('2,1'), true);
    assert.equal(solveSokoban(cSt), null);
  });

  it('supports undo, restart, exact hint solving, and locks state after winning', () => {
    let st = createInitialState({ difficulty: 'easy', levelIndex: 0 });
    const startPlayer = st.player.slice();

    const m1 = movePlayer(st, 'L');
    assert.equal(m1.ok, true);
    assert.equal(m1.state.moves, 1);

    const undone = undoMove(m1.state);
    assert.equal(undone.ok, true);
    assert.deepEqual(undone.state.player, startPlayer);
    assert.equal(undone.state.moves, 0);

    const restarted = restartCurrentPuzzle(m1.state);
    assert.deepEqual(restarted.player, startPlayer);
    assert.equal(restarted.history.length, 0);

    // Solve completely via exact hints
    st = restarted;
    let guard = 0;
    while (st.status === 'playing' && guard < 20) {
      const h = applyHint(st);
      assert.equal(h.ok, true);
      st = h.state;
      guard += 1;
    }
    assert.equal(st.status, 'won');
    assert.equal(movePlayer(st, 'U').ok, false);
  });
});
