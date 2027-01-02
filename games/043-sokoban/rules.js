export const VALID_DIFFICULTIES = Object.freeze(['easy', 'medium', 'hard']);

export const DIR_VECTORS = Object.freeze({
  U: [-1, 0],
  D: [1, 0],
  L: [0, -1],
  R: [0, 1],
});

// 12 original warehouse puzzles (4 Easy, 4 Medium, 4 Hard), all BFS-verified solvable.
// Symbols: '#' wall, '.' goal, '$' crate, '*' crate on goal, '@' player, '+' player on goal, ' ' floor.
export const LEVEL_DEFS = Object.freeze({
  easy: [
    {
      id: 'easy-1',
      lines: [
        '#######',
        '#  .  #',
        '#  $  #',
        '#. $@ #',
        '#     #',
        '#######',
      ],
    },
    {
      id: 'easy-2',
      lines: [
        '#######',
        '# . . #',
        '# $ $ #',
        '#  @  #',
        '#     #',
        '#######',
      ],
    },
    {
      id: 'easy-3',
      lines: [
        '#######',
        '#..   #',
        '# $$  #',
        '#  @  #',
        '#     #',
        '#######',
      ],
    },
    {
      id: 'easy-4',
      lines: [
        '########',
        '#   .  #',
        '# #$$  #',
        '# . @  #',
        '#      #',
        '########',
      ],
    },
  ],
  medium: [
    {
      id: 'medium-1',
      lines: [
        '########',
        '# .  . #',
        '#  $$  #',
        '# #@ . #',
        '#  $   #',
        '#      #',
        '########',
      ],
    },
    {
      id: 'medium-2',
      lines: [
        '########',
        '#   .  #',
        '# #$#$ #',
        '# .@.  #',
        '#  $   #',
        '#      #',
        '########',
      ],
    },
    {
      id: 'medium-3',
      lines: [
        '########',
        '#..#   #',
        '#  $$  #',
        '#. @ $ #',
        '#   #  #',
        '#      #',
        '########',
      ],
    },
    {
      id: 'medium-4',
      lines: [
        '########',
        '#  .   #',
        '# $$$  #',
        '# .@.  #',
        '#  #   #',
        '#      #',
        '########',
      ],
    },
  ],
  hard: [
    {
      id: 'hard-1',
      lines: [
        '########',
        '#.. #  #',
        '#  $$  #',
        '# .@#  #',
        '#  $   #',
        '#      #',
        '########',
      ],
    },
    {
      id: 'hard-2',
      lines: [
        '########',
        '# .  . #',
        '# $$#  #',
        '#  @$. #',
        '#  #   #',
        '#      #',
        '########',
      ],
    },
    {
      id: 'hard-3',
      lines: [
        '########',
        '#..    #',
        '# #$$  #',
        '# .@ $ #',
        '#  #   #',
        '#      #',
        '########',
      ],
    },
    {
      id: 'hard-4',
      lines: [
        '#########',
        '#..#    #',
        '#  $$ # #',
        '#. @ $  #',
        '#  #    #',
        '#       #',
        '#########',
      ],
    },
  ],
});

function cloneCrates(crates) {
  return crates.map(([r, c]) => [r, c]);
}

export function parseLevel(id, difficulty, lines) {
  const rows = lines.length;
  const cols = Math.max(...lines.map((l) => l.length));
  const walls = Array.from({ length: rows }, () => Array(cols).fill(false));
  const goals = Array.from({ length: rows }, () => Array(cols).fill(false));
  let player = [1, 1];
  const crates = [];

  for (let r = 0; r < rows; r += 1) {
    const line = lines[r];
    for (let c = 0; c < cols; c += 1) {
      const ch = line[c] || ' ';
      if (ch === '#') walls[r][c] = true;
      else if (ch === '.') goals[r][c] = true;
      else if (ch === '$') crates.push([r, c]);
      else if (ch === '*') {
        goals[r][c] = true;
        crates.push([r, c]);
      } else if (ch === '@') player = [r, c];
      else if (ch === '+') {
        goals[r][c] = true;
        player = [r, c];
      }
    }
  }

  return { id, difficulty, rows, cols, walls, goals, player, crates };
}

export function isSolved(goals, crates) {
  return crates.length > 0 && crates.every(([r, c]) => goals[r][c]);
}

export function countCratesOnGoals(goals, crates) {
  return crates.reduce((acc, [r, c]) => acc + (goals[r][c] ? 1 : 0), 0);
}

export function isSimpleDeadlock(walls, goals, r, c) {
  if (goals[r][c]) return false;
  const up = walls[r - 1]?.[c] ?? true;
  const down = walls[r + 1]?.[c] ?? true;
  const left = walls[r]?.[c - 1] ?? true;
  const right = walls[r]?.[c + 1] ?? true;
  return (up || down) && (left || right);
}

export function getDeadlockedCrates(walls, goals, crates) {
  const dead = new Set();
  for (const [r, c] of crates) {
    if (isSimpleDeadlock(walls, goals, r, c)) dead.add(`${r},${c}`);
  }
  return dead;
}

export function createStateFromLevel(parsed) {
  return {
    difficulty: parsed.difficulty,
    levelIndex: parsed.levelIndex ?? 0,
    levelId: parsed.id,
    rows: parsed.rows,
    cols: parsed.cols,
    walls: parsed.walls.map((r) => r.slice()),
    goals: parsed.goals.map((r) => r.slice()),
    initialPlayer: parsed.player.slice(),
    initialCrates: cloneCrates(parsed.crates),
    player: parsed.player.slice(),
    crates: cloneCrates(parsed.crates),
    history: [],
    status: isSolved(parsed.goals, parsed.crates) ? 'won' : 'playing',
    moves: 0,
    pushes: 0,
    hintsUsed: 0,
  };
}

export function createInitialState(options = {}) {
  const difficulty = VALID_DIFFICULTIES.includes(options.difficulty) ? options.difficulty : 'easy';
  const list = LEVEL_DEFS[difficulty];
  const idx =
    Number.isInteger(options.levelIndex) && options.levelIndex >= 0 && options.levelIndex < list.length
      ? options.levelIndex
      : 0;
  const def = list[idx];
  const parsed = parseLevel(def.id, difficulty, def.lines);
  parsed.levelIndex = idx;
  return createStateFromLevel(parsed);
}

export function movePlayer(state, dir) {
  if (!state || state.status !== 'playing') return { ok: false, state, reason: 'game_over' };
  const delta = DIR_VECTORS[dir];
  if (!delta) return { ok: false, state, reason: 'invalid_dir' };

  const [pr, pc] = state.player;
  const nr = pr + delta[0];
  const nc = pc + delta[1];
  if (nr < 0 || nr >= state.rows || nc < 0 || nc >= state.cols || state.walls[nr][nc]) {
    return { ok: false, state, reason: 'wall' };
  }

  const crateIdx = state.crates.findIndex(([cr, cc]) => cr === nr && cc === nc);
  const nextCrates = cloneCrates(state.crates);
  let pushed = false;

  if (crateIdx !== -1) {
    const br = nr + delta[0];
    const bc = nc + delta[1];
    if (br < 0 || br >= state.rows || bc < 0 || bc >= state.cols || state.walls[br][bc]) {
      return { ok: false, state, reason: 'blocked_by_wall' };
    }
    if (state.crates.some(([cr, cc]) => cr === br && cc === bc)) {
      return { ok: false, state, reason: 'blocked_by_crate' };
    }
    nextCrates[crateIdx] = [br, bc];
    pushed = true;
  }

  return {
    ok: true,
    pushed,
    state: {
      ...state,
      player: [nr, nc],
      crates: nextCrates,
      history: [
        ...state.history,
        {
          player: state.player.slice(),
          crates: cloneCrates(state.crates),
          moves: state.moves,
          pushes: state.pushes,
        },
      ],
      status: isSolved(state.goals, nextCrates) ? 'won' : 'playing',
      moves: state.moves + 1,
      pushes: state.pushes + (pushed ? 1 : 0),
    },
  };
}

// Exact BFS shortest-path Sokoban solver with simple corner-deadlock pruning.
// Returns array of directions ('U'|'D'|'L'|'R') or null if unsolvable within budget.
export function solveSokoban(state, maxNodes = 40000) {
  if (isSolved(state.goals, state.crates)) return [];
  const { rows, cols, walls, goals } = state;

  const encode = (pr, pc, crates) => {
    const sorted = crates
      .map(([r, c]) => r * cols + c)
      .sort((a, b) => a - b)
      .join(',');
    return `${pr * cols + pc}|${sorted}`;
  };

  const startKey = encode(state.player[0], state.player[1], state.crates);
  const visited = new Set([startKey]);
  const parent = new Map(); // key -> { prevKey, dir }
  const queue = [{ pr: state.player[0], pc: state.player[1], crates: cloneCrates(state.crates), key: startKey }];
  let head = 0;

  while (head < queue.length && visited.size <= maxNodes) {
    const cur = queue[head++];
    for (const dir of ['U', 'D', 'L', 'R']) {
      const [dr, dc] = DIR_VECTORS[dir];
      const nr = cur.pr + dr;
      const nc = cur.pc + dc;
      if (nr < 0 || nr >= rows || nc < 0 || nc >= cols || walls[nr][nc]) continue;

      let cIdx = -1;
      for (let i = 0; i < cur.crates.length; i += 1) {
        if (cur.crates[i][0] === nr && cur.crates[i][1] === nc) {
          cIdx = i;
          break;
        }
      }

      let nextCrates = cur.crates;
      if (cIdx !== -1) {
        const br = nr + dr;
        const bc = nc + dc;
        if (br < 0 || br >= rows || bc < 0 || bc >= cols || walls[br][bc]) continue;
        let hitOther = false;
        for (let i = 0; i < cur.crates.length; i += 1) {
          if (cur.crates[i][0] === br && cur.crates[i][1] === bc) {
            hitOther = true;
            break;
          }
        }
        if (hitOther) continue;
        if (isSimpleDeadlock(walls, goals, br, bc)) continue;

        nextCrates = cloneCrates(cur.crates);
        nextCrates[cIdx] = [br, bc];
        if (isSolved(goals, nextCrates)) {
          const path = [dir];
          let k = cur.key;
          while (k !== startKey) {
            const p = parent.get(k);
            path.push(p.dir);
            k = p.prevKey;
          }
          path.reverse();
          return path;
        }
      }

      const nKey = encode(nr, nc, nextCrates);
      if (!visited.has(nKey)) {
        visited.add(nKey);
        parent.set(nKey, { prevKey: cur.key, dir });
        queue.push({ pr: nr, pc: nc, crates: nextCrates, key: nKey });
      }
    }
  }

  return null;
}

export function applyHint(state) {
  if (!state || state.status !== 'playing') return { ok: false, state, reason: 'game_over' };
  const path = solveSokoban(state);
  if (!path || path.length === 0) return { ok: false, state, reason: 'deadlock' };
  const res = movePlayer(state, path[0]);
  if (!res.ok) return res;
  return { ...res, dir: path[0], state: { ...res.state, hintsUsed: state.hintsUsed + 1 } };
}

export function undoMove(state) {
  if (!state || state.history.length === 0 || state.status === 'won') {
    return { ok: false, state, reason: 'nothing_to_undo' };
  }
  const prev = state.history[state.history.length - 1];
  return {
    ok: true,
    state: {
      ...state,
      player: prev.player.slice(),
      crates: cloneCrates(prev.crates),
      moves: prev.moves,
      pushes: prev.pushes,
      history: state.history.slice(0, -1),
    },
  };
}

export function restartCurrentPuzzle(state) {
  return {
    ...state,
    player: state.initialPlayer.slice(),
    crates: cloneCrates(state.initialCrates),
    history: [],
    status: isSolved(state.goals, state.initialCrates) ? 'won' : 'playing',
    moves: 0,
    pushes: 0,
    hintsUsed: 0,
  };
}
