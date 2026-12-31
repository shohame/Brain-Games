import { createRng } from '../../shared/js/rng.js';

export const BLANK = 0;
export const LINE = 1;
export const CROSS = 2;

export const VALID_DIFFICULTIES = Object.freeze(['easy', 'medium', 'hard']);
export const DIFFICULTY_SIZE = Object.freeze({
  easy: 5,
  medium: 6,
  hard: 7,
});

const ORTHO_DIRS = Object.freeze([
  [-1, 0],
  [1, 0],
  [0, -1],
  [0, 1],
]);

function clone2D(grid) {
  return grid.map((row) => row.slice());
}

function emptyH(size, fill = BLANK) {
  return Array.from({ length: size + 1 }, () => Array(size).fill(fill));
}

function emptyV(size, fill = BLANK) {
  return Array.from({ length: size }, () => Array(size + 1).fill(fill));
}

function vertexIncidentEdges(size, vr, vc) {
  const list = [];
  if (vc > 0) list.push(['h', vr, vc - 1]);
  if (vc < size) list.push(['h', vr, vc]);
  if (vr > 0) list.push(['v', vr - 1, vc]);
  if (vr < size) list.push(['v', vr, vc]);
  return list;
}

export function checkSingleClosedLoop(size, hEdges, vEdges) {
  const branchVertices = new Set();
  const adj = new Map();
  let edgeCount = 0;
  let startKey = null;

  const addEdge = (r1, c1, r2, c2) => {
    const k1 = `${r1},${c1}`;
    const k2 = `${r2},${c2}`;
    if (!adj.has(k1)) adj.set(k1, []);
    if (!adj.has(k2)) adj.set(k2, []);
    adj.get(k1).push(k2);
    adj.get(k2).push(k1);
    edgeCount += 1;
    if (!startKey) startKey = k1;
  };

  for (let r = 0; r <= size; r += 1) {
    for (let c = 0; c < size; c += 1) {
      if (hEdges[r][c] === LINE) addEdge(r, c, r, c + 1);
    }
  }
  for (let r = 0; r < size; r += 1) {
    for (let c = 0; c <= size; c += 1) {
      if (vEdges[r][c] === LINE) addEdge(r, c, r + 1, c);
    }
  }

  let allDegTwo = edgeCount > 0;
  for (const [k, nbs] of adj.entries()) {
    if (nbs.length > 2) branchVertices.add(k);
    if (nbs.length !== 2) allDegTwo = false;
  }

  if (!allDegTwo || edgeCount === 0) {
    return { singleLoop: false, branchVertices, edgeCount };
  }

  // BFS from startKey must visit every active vertex -> guarantees 1 single loop (no 2nd disjoint loop!)
  const visited = new Set([startKey]);
  const queue = [startKey];
  while (queue.length > 0) {
    const cur = queue.shift();
    for (const nb of adj.get(cur)) {
      if (!visited.has(nb)) {
        visited.add(nb);
        queue.push(nb);
      }
    }
  }

  return {
    singleLoop: visited.size === adj.size,
    branchVertices,
    edgeCount,
  };
}

export function evaluateBoard(clues, hEdges, vEdges) {
  const size = clues.length;
  const satisfiedClues = new Set();
  const errorClues = new Set();
  let totalClues = 0;

  for (let r = 0; r < size; r += 1) {
    for (let c = 0; c < size; c += 1) {
      const target = clues[r][c];
      if (target < 0) continue;
      totalClues += 1;
      const count =
        (hEdges[r][c] === LINE ? 1 : 0) +
        (hEdges[r + 1][c] === LINE ? 1 : 0) +
        (vEdges[r][c] === LINE ? 1 : 0) +
        (vEdges[r][c + 1] === LINE ? 1 : 0);
      if (count === target) satisfiedClues.add(`${r},${c}`);
      else if (count > target) errorClues.add(`${r},${c}`);
    }
  }

  const loopInfo = checkSingleClosedLoop(size, hEdges, vEdges);
  const solved =
    loopInfo.singleLoop &&
    loopInfo.branchVertices.size === 0 &&
    satisfiedClues.size === totalClues &&
    errorClues.size === 0;

  return {
    satisfiedClues,
    errorClues,
    totalClues,
    singleLoop: loopInfo.singleLoop,
    branchVertices: loopInfo.branchVertices,
    solved,
  };
}

// Exact Slitherlink solver: edge values -1 unknown, 0 off, 1 on
export function findSolutions(clues, limit = 2) {
  const size = clues.length;
  const found = [];

  function getE(h, v, ref) {
    return ref[0] === 'h' ? h[ref[1]][ref[2]] : v[ref[1]][ref[2]];
  }
  function setE(h, v, ref, val) {
    if (ref[0] === 'h') h[ref[1]][ref[2]] = val;
    else v[ref[1]][ref[2]] = val;
  }

  function hasPrematureClosedLoop(h, v) {
    // Check if any closed loop exists that doesn't cover all edges or leaves a clue unsatisfied
    const adj = new Map();
    let totalOn = 0;
    for (let r = 0; r <= size; r += 1) {
      for (let c = 0; c < size; c += 1) {
        if (h[r][c] === 1) {
          const k1 = `${r},${c}`;
          const k2 = `${r},${c + 1}`;
          if (!adj.has(k1)) adj.set(k1, []);
          if (!adj.has(k2)) adj.set(k2, []);
          adj.get(k1).push(k2);
          adj.get(k2).push(k1);
          totalOn += 1;
        }
      }
    }
    for (let r = 0; r < size; r += 1) {
      for (let c = 0; c <= size; c += 1) {
        if (v[r][c] === 1) {
          const k1 = `${r},${c}`;
          const k2 = `${r + 1},${c}`;
          if (!adj.has(k1)) adj.set(k1, []);
          if (!adj.has(k2)) adj.set(k2, []);
          adj.get(k1).push(k2);
          adj.get(k2).push(k1);
          totalOn += 1;
        }
      }
    }
    if (totalOn === 0) return false;

    const visited = new Set();
    let closedLoops = 0;
    let totalLoopVertices = 0;
    for (const start of adj.keys()) {
      if (visited.has(start)) continue;
      const q = [start];
      visited.add(start);
      let allTwo = true;
      let count = 0;
      while (q.length > 0) {
        const u = q.shift();
        count += 1;
        if (adj.get(u).length !== 2) allTwo = false;
        for (const nb of adj.get(u)) {
          if (!visited.has(nb)) {
            visited.add(nb);
            q.push(nb);
          }
        }
      }
      if (allTwo) {
        closedLoops += 1;
        totalLoopVertices += count;
      }
    }

    if (closedLoops > 1) return true;
    if (closedLoops === 1) {
      if (totalLoopVertices < adj.size) return true; // Extra edges outside closed loop!
      // A single closed loop is complete -> check if EVERY clue is already satisfied!
      for (let r = 0; r < size; r += 1) {
        for (let c = 0; c < size; c += 1) {
          if (clues[r][c] < 0) continue;
          const cnt =
            (h[r][c] === 1 ? 1 : 0) +
            (h[r + 1][c] === 1 ? 1 : 0) +
            (v[r][c] === 1 ? 1 : 0) +
            (v[r][c + 1] === 1 ? 1 : 0);
          if (cnt !== clues[r][c]) return true;
        }
      }
    }
    return false;
  }

  function propagate(h, v) {
    let changed = true;
    while (changed) {
      changed = false;

      // Cell clue constraints
      for (let r = 0; r < size; r += 1) {
        for (let c = 0; c < size; c += 1) {
          const target = clues[r][c];
          if (target < 0) continue;
          const sides = [
            ['h', r, c],
            ['h', r + 1, c],
            ['v', r, c],
            ['v', r, c + 1],
          ];
          let on = 0;
          const unk = [];
          for (const s of sides) {
            const val = getE(h, v, s);
            if (val === 1) on += 1;
            else if (val === -1) unk.push(s);
          }
          if (on > target || on + unk.length < target) return false;
          if (unk.length > 0) {
            if (on === target) {
              for (const s of unk) setE(h, v, s, 0);
              changed = true;
            } else if (on + unk.length === target) {
              for (const s of unk) setE(h, v, s, 1);
              changed = true;
            }
          }
        }
      }

      // Vertex degree constraints (0 or 2 only)
      for (let vr = 0; vr <= size; vr += 1) {
        for (let vc = 0; vc <= size; vc += 1) {
          const inc = vertexIncidentEdges(size, vr, vc);
          let on = 0;
          const unk = [];
          for (const s of inc) {
            const val = getE(h, v, s);
            if (val === 1) on += 1;
            else if (val === -1) unk.push(s);
          }
          if (on > 2) return false;
          if (on === 1 && unk.length === 0) return false;
          if (on === 2 && unk.length > 0) {
            for (const s of unk) setE(h, v, s, 0);
            changed = true;
          } else if (on === 1 && unk.length === 1) {
            setE(h, v, unk[0], 1);
            changed = true;
          } else if (on === 0 && unk.length === 1) {
            setE(h, v, unk[0], 0);
            changed = true;
          }
        }
      }
    }

    if (hasPrematureClosedLoop(h, v)) return false;
    return true;
  }

  function dfs(h, v) {
    if (found.length >= limit) return;
    const hw = clone2D(h);
    const vw = clone2D(v);
    if (!propagate(hw, vw)) return;

    // Pick an unknown edge adjacent to a numbered cell or active vertex for fast branching
    let pick = null;
    for (let r = 0; r < size && !pick; r += 1) {
      for (let c = 0; c < size && !pick; c += 1) {
        if (clues[r][c] < 0) continue;
        const sides = [
          ['h', r, c],
          ['h', r + 1, c],
          ['v', r, c],
          ['v', r, c + 1],
        ];
        for (const s of sides) {
          if (getE(hw, vw, s) === -1) {
            pick = s;
            break;
          }
        }
      }
    }
    if (!pick) {
      for (let r = 0; r <= size && !pick; r += 1) {
        for (let c = 0; c < size; c += 1) {
          if (hw[r][c] === -1) {
            pick = ['h', r, c];
            break;
          }
        }
      }
    }
    if (!pick) {
      for (let r = 0; r < size && !pick; r += 1) {
        for (let c = 0; c <= size; c += 1) {
          if (vw[r][c] === -1) {
            pick = ['v', r, c];
            break;
          }
        }
      }
    }

    if (!pick) {
      if (evaluateBoard(clues, hw, vw).solved) {
        found.push({ hEdges: hw, vEdges: vw });
      }
      return;
    }

    setE(hw, vw, pick, 1);
    dfs(hw, vw);
    if (found.length >= limit) return;
    setE(hw, vw, pick, 0);
    dfs(hw, vw);
  }

  dfs(emptyH(size, -1), emptyV(size, -1));
  return found;
}

export function countSolutions(clues, limit = 2) {
  return findSolutions(clues, limit).length;
}

function buildPolyominoLoop(size, rng) {
  const inside = Array.from({ length: size }, () => Array(size).fill(false));
  const sr = rng.int(0, size - 1);
  const sc = rng.int(0, size - 1);
  inside[sr][sc] = true;
  const cells = [[sr, sc]];

  const isSimpleBoundary = () => {
    const h = emptyH(size, 0);
    const v = emptyV(size, 0);
    for (let r = 0; r < size; r += 1) {
      for (let c = 0; c < size; c += 1) {
        if (!inside[r][c]) continue;
        if (r === 0 || !inside[r - 1][c]) h[r][c] = 1;
        if (r === size - 1 || !inside[r + 1][c]) h[r + 1][c] = 1;
        if (c === 0 || !inside[r][c - 1]) v[r][c] = 1;
        if (c === size - 1 || !inside[r][c + 1]) v[r][c + 1] = 1;
      }
    }
    return checkSingleClosedLoop(size, h, v).singleLoop;
  };

  const targetCells = Math.floor(size * size * (0.42 + rng.next() * 0.16));
  let guard = 0;
  while (cells.length < targetCells && guard < 400) {
    guard += 1;
    const [r, c] = rng.pick(cells);
    const [dr, dc] = rng.pick(ORTHO_DIRS);
    const nr = r + dr;
    const nc = c + dc;
    if (nr < 0 || nr >= size || nc < 0 || nc >= size || inside[nr][nc]) continue;

    inside[nr][nc] = true;
    if (!isSimpleBoundary()) {
      inside[nr][nc] = false;
      continue;
    }
    cells.push([nr, nc]);
  }

  const hEdges = emptyH(size, BLANK);
  const vEdges = emptyV(size, BLANK);
  for (let r = 0; r < size; r += 1) {
    for (let c = 0; c < size; c += 1) {
      if (!inside[r][c]) continue;
      if (r === 0 || !inside[r - 1][c]) hEdges[r][c] = LINE;
      if (r === size - 1 || !inside[r + 1][c]) hEdges[r + 1][c] = LINE;
      if (c === 0 || !inside[r][c - 1]) vEdges[r][c] = LINE;
      if (c === size - 1 || !inside[r][c + 1]) vEdges[r][c + 1] = LINE;
    }
  }

  const clues = Array.from({ length: size }, (_, r) =>
    Array.from({ length: size }, (__, c) =>
      (hEdges[r][c] === LINE ? 1 : 0) +
      (hEdges[r + 1][c] === LINE ? 1 : 0) +
      (vEdges[r][c] === LINE ? 1 : 0) +
      (vEdges[r][c + 1] === LINE ? 1 : 0),
    ),
  );

  return { clues, solution: { hEdges, vEdges } };
}

export function generatePuzzle(difficulty = 'easy', rng = createRng(1)) {
  const diff = VALID_DIFFICULTIES.includes(difficulty) ? difficulty : 'easy';
  const size = DIFFICULTY_SIZE[diff];

  for (let attempt = 0; attempt < 30; attempt += 1) {
    const { clues, solution } = buildPolyominoLoop(size, rng);
    if (countSolutions(clues, 2) !== 1) continue;

    // Prune clues in random order while strictly preserving countSolutions === 1
    const coords = [];
    for (let r = 0; r < size; r += 1) {
      for (let c = 0; c < size; c += 1) coords.push([r, c]);
    }
    const maxBlankRatio = diff === 'easy' ? 0.42 : diff === 'medium' ? 0.52 : 0.6;
    const maxBlanks = Math.floor(size * size * maxBlankRatio);
    let blanks = 0;

    for (const [r, c] of rng.shuffle(coords)) {
      if (blanks >= maxBlanks) break;
      const backup = clues[r][c];
      clues[r][c] = -1;
      if (countSolutions(clues, 2) === 1) {
        blanks += 1;
      } else {
        clues[r][c] = backup;
      }
    }

    return { difficulty: diff, size, clues, solution };
  }

  throw new Error(`Failed to generate unique Slitherlink puzzle for difficulty: ${diff}`);
}

export function createStateFromClues(clues, solution, options = {}) {
  const size = clues.length;
  const difficulty = VALID_DIFFICULTIES.includes(options.difficulty) ? options.difficulty : 'easy';
  const hEdges = options.hEdges ? clone2D(options.hEdges) : emptyH(size, BLANK);
  const vEdges = options.vEdges ? clone2D(options.vEdges) : emptyV(size, BLANK);
  const check = evaluateBoard(clues, hEdges, vEdges);

  return {
    difficulty,
    size,
    seed: options.seed ?? 'custom',
    clues: clone2D(clues),
    hEdges,
    vEdges,
    solution: {
      hEdges: clone2D(solution.hEdges),
      vEdges: clone2D(solution.vEdges),
    },
    history: [],
    status: check.solved ? 'won' : 'playing',
    hintsUsed: 0,
    moves: 0,
  };
}

export function createInitialState(options = {}) {
  const difficulty = VALID_DIFFICULTIES.includes(options.difficulty) ? options.difficulty : 'easy';
  const seed = options.seed ?? `slither-${difficulty}-1`;
  const puzzle = generatePuzzle(difficulty, createRng(seed));
  return createStateFromClues(puzzle.clues, puzzle.solution, { difficulty, seed });
}

export function setEdgeState(state, type, r, c, value) {
  if (!state || state.status !== 'playing') {
    return { ok: false, state, reason: 'game_over' };
  }
  if (![BLANK, LINE, CROSS].includes(value)) {
    return { ok: false, state, reason: 'invalid_value' };
  }
  if (type === 'h') {
    if (r < 0 || r > state.size || c < 0 || c >= state.size) {
      return { ok: false, state, reason: 'out_of_bounds' };
    }
    if (state.hEdges[r][c] === value) return { ok: true, state };
  } else if (type === 'v') {
    if (r < 0 || r >= state.size || c < 0 || c > state.size) {
      return { ok: false, state, reason: 'out_of_bounds' };
    }
    if (state.vEdges[r][c] === value) return { ok: true, state };
  } else {
    return { ok: false, state, reason: 'invalid_type' };
  }

  const nextH = clone2D(state.hEdges);
  const nextV = clone2D(state.vEdges);
  if (type === 'h') nextH[r][c] = value;
  else nextV[r][c] = value;

  const check = evaluateBoard(state.clues, nextH, nextV);
  return {
    ok: true,
    state: {
      ...state,
      hEdges: nextH,
      vEdges: nextV,
      history: [...state.history, { hEdges: clone2D(state.hEdges), vEdges: clone2D(state.vEdges) }],
      status: check.solved ? 'won' : 'playing',
      moves: state.moves + 1,
    },
  };
}

export function cycleEdgeState(state, type, r, c) {
  const cur = type === 'h' ? state.hEdges[r]?.[c] : state.vEdges[r]?.[c];
  if (cur === undefined) return { ok: false, state, reason: 'out_of_bounds' };
  return setEdgeState(state, type, r, c, (cur + 1) % 3);
}

export function applyHint(state) {
  if (!state || state.status !== 'playing') {
    return { ok: false, state, reason: 'game_over' };
  }

  // First remove any wrongly placed line, then place a missing solution line
  for (let r = 0; r <= state.size; r += 1) {
    for (let c = 0; c < state.size; c += 1) {
      if (state.hEdges[r][c] === LINE && state.solution.hEdges[r][c] !== LINE) {
        const res = setEdgeState(state, 'h', r, c, CROSS);
        return { ...res, state: { ...res.state, hintsUsed: state.hintsUsed + 1 } };
      }
    }
  }
  for (let r = 0; r < state.size; r += 1) {
    for (let c = 0; c <= state.size; c += 1) {
      if (state.vEdges[r][c] === LINE && state.solution.vEdges[r][c] !== LINE) {
        const res = setEdgeState(state, 'v', r, c, CROSS);
        return { ...res, state: { ...res.state, hintsUsed: state.hintsUsed + 1 } };
      }
    }
  }
  for (let r = 0; r <= state.size; r += 1) {
    for (let c = 0; c < state.size; c += 1) {
      if (state.solution.hEdges[r][c] === LINE && state.hEdges[r][c] !== LINE) {
        const res = setEdgeState(state, 'h', r, c, LINE);
        return { ...res, state: { ...res.state, hintsUsed: state.hintsUsed + 1 } };
      }
    }
  }
  for (let r = 0; r < state.size; r += 1) {
    for (let c = 0; c <= state.size; c += 1) {
      if (state.solution.vEdges[r][c] === LINE && state.vEdges[r][c] !== LINE) {
        const res = setEdgeState(state, 'v', r, c, LINE);
        return { ...res, state: { ...res.state, hintsUsed: state.hintsUsed + 1 } };
      }
    }
  }

  return { ok: false, state, reason: 'no_hint_needed' };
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
      hEdges: clone2D(prev.hEdges),
      vEdges: clone2D(prev.vEdges),
      history: state.history.slice(0, -1),
    },
  };
}

export function restartCurrentPuzzle(state) {
  return {
    ...state,
    hEdges: emptyH(state.size, BLANK),
    vEdges: emptyV(state.size, BLANK),
    history: [],
    status: 'playing',
    hintsUsed: 0,
    moves: 0,
  };
}
