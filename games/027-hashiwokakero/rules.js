import { createRng } from '../../shared/js/rng.js';

export const VALID_DIFFICULTIES = Object.freeze(['easy', 'medium', 'hard']);
export const DIFFICULTY_CONFIG = Object.freeze({
  easy: { size: 7, targetIslands: 10 },
  medium: { size: 9, targetIslands: 15 },
  hard: { size: 11, targetIslands: 20 },
});

function edgesCross(e1, e2, islands) {
  if (e1.dir === e2.dir) return false;
  const h = e1.dir === 'h' ? e1 : e2;
  const v = e1.dir === 'v' ? e1 : e2;
  const hr = islands[h.a].r;
  const hc1 = Math.min(islands[h.a].c, islands[h.b].c);
  const hc2 = Math.max(islands[h.a].c, islands[h.b].c);
  const vc = islands[v.a].c;
  const vr1 = Math.min(islands[v.a].r, islands[v.b].r);
  const vr2 = Math.max(islands[v.a].r, islands[v.b].r);
  return vc > hc1 && vc < hc2 && hr > vr1 && hr < vr2;
}

export function buildCandidateEdges(islands) {
  const byRow = new Map();
  const byCol = new Map();
  for (const isl of islands) {
    if (!byRow.has(isl.r)) byRow.set(isl.r, []);
    byRow.get(isl.r).push(isl);
    if (!byCol.has(isl.c)) byCol.set(isl.c, []);
    byCol.get(isl.c).push(isl);
  }

  const edges = [];
  for (const rowList of byRow.values()) {
    rowList.sort((x, y) => x.c - y.c);
    for (let i = 0; i + 1 < rowList.length; i += 1) {
      edges.push({ id: edges.length, a: rowList[i].id, b: rowList[i + 1].id, dir: 'h', crossings: [] });
    }
  }
  for (const colList of byCol.values()) {
    colList.sort((x, y) => x.r - y.r);
    for (let i = 0; i + 1 < colList.length; i += 1) {
      edges.push({ id: edges.length, a: colList[i].id, b: colList[i + 1].id, dir: 'v', crossings: [] });
    }
  }

  for (let i = 0; i < edges.length; i += 1) {
    for (let j = i + 1; j < edges.length; j += 1) {
      if (edgesCross(edges[i], edges[j], islands)) {
        edges[i].crossings.push(j);
        edges[j].crossings.push(i);
      }
    }
  }
  return edges;
}

export function isNetworkConnected(islands, edges, bridges) {
  if (islands.length <= 1) return true;
  const adj = Array.from({ length: islands.length }, () => []);
  for (let i = 0; i < edges.length; i += 1) {
    if (bridges[i] > 0) {
      adj[edges[i].a].push(edges[i].b);
      adj[edges[i].b].push(edges[i].a);
    }
  }
  const visited = new Uint8Array(islands.length);
  const queue = [0];
  visited[0] = 1;
  let seen = 0;
  while (queue.length > 0) {
    const u = queue.shift();
    seen += 1;
    for (const v of adj[u]) {
      if (!visited[v]) {
        visited[v] = 1;
        queue.push(v);
      }
    }
  }
  return seen === islands.length;
}

export function evaluateNetwork(islands, edges, bridges) {
  const counts = new Array(islands.length).fill(0);
  for (let i = 0; i < edges.length; i += 1) {
    const b = bridges[i];
    if (b > 0) {
      counts[edges[i].a] += b;
      counts[edges[i].b] += b;
    }
  }

  let satisfiedCount = 0;
  let overloadedCount = 0;
  for (let i = 0; i < islands.length; i += 1) {
    if (counts[i] === islands[i].target) satisfiedCount += 1;
    else if (counts[i] > islands[i].target) overloadedCount += 1;
  }

  const connected = isNetworkConnected(islands, edges, bridges);
  const solved = satisfiedCount === islands.length && overloadedCount === 0 && connected;
  return { counts, satisfiedCount, overloadedCount, connected, solved };
}

export function findSolutions(islands, edges, limit = 2) {
  const nIslands = islands.length;
  const nEdges = edges.length;
  const incident = Array.from({ length: nIslands }, () => []);
  for (const e of edges) {
    incident[e.a].push(e.id);
    incident[e.b].push(e.id);
  }

  const found = [];

  // Propagation + backtracking on edge values (-1 unknown, 0, 1, 2)
  function propagate(vals) {
    let changed = true;
    while (changed) {
      changed = false;

      // Crossing constraint: if an edge > 0, all crossing edges MUST be 0
      for (let e = 0; e < nEdges; e += 1) {
        if (vals[e] > 0) {
          for (const cx of edges[e].crossings) {
            if (vals[cx] > 0) return false;
            if (vals[cx] === -1) {
              vals[cx] = 0;
              changed = true;
            }
          }
        }
      }

      // Island degree bounds
      for (let u = 0; u < nIslands; u += 1) {
        let sum = 0;
        const free = [];
        for (const e of incident[u]) {
          if (vals[e] === -1) free.push(e);
          else sum += vals[e];
        }
        const rem = islands[u].target - sum;
        if (rem < 0 || rem > free.length * 2) return false;
        if (free.length === 0) continue;

        if (rem === 0) {
          for (const e of free) {
            vals[e] = 0;
            changed = true;
          }
        } else if (rem === free.length * 2) {
          for (const e of free) {
            vals[e] = 2;
            changed = true;
          }
        } else if (free.length === 1) {
          vals[free[0]] = rem;
          changed = true;
        }
      }
    }
    return true;
  }

  function dfs(vals) {
    if (found.length >= limit) return;
    const work = vals.slice();
    if (!propagate(work)) return;

    // Pick an undecided edge incident to the most-constrained island
    let pickEdge = -1;
    let bestScore = Infinity;
    for (let u = 0; u < nIslands; u += 1) {
      let sum = 0;
      let freeCount = 0;
      let firstFree = -1;
      for (const e of incident[u]) {
        if (work[e] === -1) {
          freeCount += 1;
          if (firstFree === -1) firstFree = e;
        } else {
          sum += work[e];
        }
      }
      if (freeCount > 0) {
        const rem = islands[u].target - sum;
        const score = freeCount * 10 - rem;
        if (score < bestScore) {
          bestScore = score;
          pickEdge = firstFree;
        }
      }
    }

    if (pickEdge === -1) {
      if (isNetworkConnected(islands, edges, work)) {
        found.push(work);
      }
      return;
    }

    for (const candidate of [2, 1, 0]) {
      work[pickEdge] = candidate;
      dfs(work);
      if (found.length >= limit) return;
    }
  }

  dfs(new Array(nEdges).fill(-1));
  return found;
}

export function countSolutions(islands, edges, limit = 2) {
  return findSolutions(islands, edges, limit).length;
}

function tryBuildArchipelago(size, targetIslands, rng) {
  // Cell occupancy: 0 empty, 1 island, 2 horizontal bridge, 3 vertical bridge
  const occ = Array.from({ length: size }, () => Array(size).fill(0));
  const islands = [];
  const rawLinks = []; // { a, b, count }

  const startR = rng.int(1, size - 2);
  const startC = rng.int(1, size - 2);
  occ[startR][startC] = 1;
  islands.push({ id: 0, r: startR, c: startC, target: 0 });

  const dirs = [
    [-1, 0, 'v'],
    [1, 0, 'v'],
    [0, -1, 'h'],
    [0, 1, 'h'],
  ];

  let guard = 0;
  while (islands.length < targetIslands && guard < 400) {
    guard += 1;
    const base = rng.pick(islands);
    const [dr, dc, dir] = rng.pick(dirs);
    const dist = rng.int(2, Math.min(4, size - 1));
    const nr = base.r + dr * dist;
    const nc = base.c + dc * dist;
    if (nr < 0 || nr >= size || nc < 0 || nc >= size) continue;
    if (occ[nr][nc] !== 0) continue;

    // Keep no orthogonally touching islands (distance >= 2 along every axis)
    let adjacentIsland = false;
    for (const [adr, adc] of dirs) {
      const ar = nr + adr;
      const ac = nc + adc;
      if (ar >= 0 && ar < size && ac >= 0 && ac < size && occ[ar][ac] === 1) {
        adjacentIsland = true;
        break;
      }
    }
    if (adjacentIsland) continue;

    // Path cells strictly between base and (nr, nc) must be completely empty
    let pathClear = true;
    for (let step = 1; step < dist; step += 1) {
      if (occ[base.r + dr * step][base.c + dc * step] !== 0) {
        pathClear = false;
        break;
      }
    }
    if (!pathClear) continue;

    const newId = islands.length;
    occ[nr][nc] = 1;
    for (let step = 1; step < dist; step += 1) {
      occ[base.r + dr * step][base.c + dc * step] = dir === 'h' ? 2 : 3;
    }
    islands.push({ id: newId, r: nr, c: nc, target: 0 });
    rawLinks.push({ a: base.id, b: newId, count: rng.next() < 0.42 ? 2 : 1 });
  }

  if (islands.length < Math.max(6, targetIslands - 2)) return null;

  // Build full visible candidate edges on this island layout
  const edges = buildCandidateEdges(islands);
  const solution = new Array(edges.length).fill(0);

  for (const link of rawLinks) {
    const eIdx = edges.findIndex(
      (e) => (e.a === link.a && e.b === link.b) || (e.a === link.b && e.b === link.a),
    );
    if (eIdx === -1) return null;
    solution[eIdx] = link.count;
  }

  // Optionally add 1–3 extra non-crossing cycle bridges for richer puzzles
  const extraOrder = rng.shuffle(edges.map((_, idx) => idx));
  let extrasAdded = 0;
  for (const eIdx of extraOrder) {
    if (extrasAdded >= 2) break;
    if (solution[eIdx] > 0) continue;
    const crossesActive = edges[eIdx].crossings.some((cx) => solution[cx] > 0);
    if (crossesActive) continue;
    solution[eIdx] = rng.next() < 0.4 ? 2 : 1;
    extrasAdded += 1;
  }

  // Compute target degrees
  for (let i = 0; i < edges.length; i += 1) {
    islands[edges[i].a].target += solution[i];
    islands[edges[i].b].target += solution[i];
  }

  return { islands, edges, solution };
}

export function generatePuzzle(difficulty = 'easy', rng = createRng(1)) {
  const diff = VALID_DIFFICULTIES.includes(difficulty) ? difficulty : 'easy';
  const { size, targetIslands } = DIFFICULTY_CONFIG[diff];

  for (let attempt = 0; attempt < 150; attempt += 1) {
    const cand = tryBuildArchipelago(size, targetIslands, rng);
    if (!cand) continue;
    if (countSolutions(cand.islands, cand.edges, 2) === 1) {
      return {
        difficulty: diff,
        size,
        islands: cand.islands,
        edges: cand.edges,
        solution: cand.solution,
      };
    }
  }

  throw new Error(`Failed to generate unique Hashiwokakero puzzle for difficulty: ${diff}`);
}

export function createStateFromPuzzle(puzzle, options = {}) {
  const bridges = options.bridges
    ? options.bridges.slice()
    : new Array(puzzle.edges.length).fill(0);
  const check = evaluateNetwork(puzzle.islands, puzzle.edges, bridges);

  return {
    difficulty: puzzle.difficulty || 'easy',
    size: puzzle.size,
    seed: options.seed ?? 'custom',
    islands: puzzle.islands.map((isl) => ({ ...isl })),
    edges: puzzle.edges.map((e) => ({ ...e, crossings: e.crossings.slice() })),
    bridges,
    solution: puzzle.solution.slice(),
    history: [],
    status: check.solved ? 'won' : 'playing',
    hintsUsed: 0,
    moves: 0,
  };
}

export function createInitialState(options = {}) {
  const difficulty = VALID_DIFFICULTIES.includes(options.difficulty) ? options.difficulty : 'easy';
  const seed = options.seed ?? `hashi-${difficulty}-1`;
  const puzzle = generatePuzzle(difficulty, createRng(seed));
  return createStateFromPuzzle(puzzle, { seed });
}

export function setEdgeBridge(state, edgeId, count) {
  if (!state || state.status !== 'playing') {
    return { ok: false, state, reason: 'game_over' };
  }
  if (!Number.isInteger(edgeId) || edgeId < 0 || edgeId >= state.edges.length) {
    return { ok: false, state, reason: 'invalid_edge' };
  }
  if (![0, 1, 2].includes(count)) {
    return { ok: false, state, reason: 'invalid_count' };
  }
  if (state.bridges[edgeId] === count) {
    return { ok: true, state };
  }

  // Enforce non-crossing constraint whenever placing > 0 bridges
  if (count > 0) {
    const blocked = state.edges[edgeId].crossings.some((cx) => state.bridges[cx] > 0);
    if (blocked) {
      return { ok: false, state, reason: 'crossing_bridge' };
    }
  }

  const nextBridges = state.bridges.slice();
  nextBridges[edgeId] = count;
  const check = evaluateNetwork(state.islands, state.edges, nextBridges);

  return {
    ok: true,
    state: {
      ...state,
      bridges: nextBridges,
      history: [...state.history, state.bridges.slice()],
      status: check.solved ? 'won' : 'playing',
      moves: state.moves + 1,
    },
  };
}

export function cycleEdgeBridge(state, edgeId) {
  if (!state || edgeId < 0 || edgeId >= state.edges.length) {
    return { ok: false, state, reason: 'invalid_edge' };
  }
  const nextCount = (state.bridges[edgeId] + 1) % 3;
  return setEdgeBridge(state, edgeId, nextCount);
}

export function applyHint(state) {
  if (!state || state.status !== 'playing') {
    return { ok: false, state, reason: 'game_over' };
  }

  // First clear any wrongly placed bridge that blocks or exceeds solution
  let targetEdge = -1;
  for (let i = 0; i < state.edges.length; i += 1) {
    if (state.bridges[i] > 0 && state.solution[i] === 0) {
      targetEdge = i;
      break;
    }
  }
  // Next fix any bridge whose count doesn't match solution (and isn't crossed)
  if (targetEdge === -1) {
    for (let i = 0; i < state.edges.length; i += 1) {
      if (state.bridges[i] !== state.solution[i]) {
        const blocked =
          state.solution[i] > 0 &&
          state.edges[i].crossings.some((cx) => state.bridges[cx] > 0);
        if (!blocked) {
          targetEdge = i;
          break;
        }
      }
    }
  }

  if (targetEdge === -1) return { ok: false, state, reason: 'no_hint_needed' };
  const res = setEdgeBridge(state, targetEdge, state.solution[targetEdge]);
  if (!res.ok) return res;
  return {
    ok: true,
    edgeId: targetEdge,
    count: state.solution[targetEdge],
    state: {
      ...res.state,
      hintsUsed: state.hintsUsed + 1,
    },
  };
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
      bridges: prev.slice(),
      history: state.history.slice(0, -1),
    },
  };
}

export function restartCurrentPuzzle(state) {
  return {
    ...state,
    bridges: new Array(state.edges.length).fill(0),
    history: [],
    status: 'playing',
    hintsUsed: 0,
    moves: 0,
  };
}
