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

export const DIR_VECTORS = Object.freeze({
  U: [-1, 0],
  D: [1, 0],
  L: [0, -1],
  R: [0, 1],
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
  return Array.from({ length: size }, () => Array(size - 1).fill(fill));
}

function emptyV(size, fill = BLANK) {
  return Array.from({ length: size - 1 }, () => Array(size).fill(fill));
}

function getEdgeRef(size, r, c, dr, dc) {
  const nr = r + dr;
  const nc = c + dc;
  if (nr < 0 || nr >= size || nc < 0 || nc >= size) return null;
  if (dr === 0) return ['h', r, Math.min(c, nc)];
  return ['v', Math.min(r, nr), c];
}

function readEdge(h, v, ref) {
  if (!ref) return 0;
  return ref[0] === 'h' ? h[ref[1]][ref[2]] : v[ref[1]][ref[2]];
}

function writeEdge(h, v, ref, val) {
  if (ref[0] === 'h') h[ref[1]][ref[2]] = val;
  else v[ref[1]][ref[2]] = val;
}

export function getRayCells(size, r, c, dir) {
  const [dr, dc] = DIR_VECTORS[dir];
  const list = [];
  let nr = r + dr;
  let nc = c + dc;
  while (nr >= 0 && nr < size && nc >= 0 && nc < size) {
    list.push([nr, nc]);
    nr += dr;
    nc += dc;
  }
  return list;
}

export function checkSingleClosedLoop(size, hEdges, vEdges) {
  const branchCells = new Set();
  const adj = new Map();
  let edgeCount = 0;
  let startKey = null;

  const add = (r1, c1, r2, c2) => {
    const k1 = `${r1},${c1}`;
    const k2 = `${r2},${c2}`;
    if (!adj.has(k1)) adj.set(k1, []);
    if (!adj.has(k2)) adj.set(k2, []);
    adj.get(k1).push(k2);
    adj.get(k2).push(k1);
    edgeCount += 1;
    if (!startKey) startKey = k1;
  };

  for (let r = 0; r < size; r += 1) {
    for (let c = 0; c < size - 1; c += 1) {
      if (hEdges[r][c] === LINE) add(r, c, r, c + 1);
    }
  }
  for (let r = 0; r < size - 1; r += 1) {
    for (let c = 0; c < size; c += 1) {
      if (vEdges[r][c] === LINE) add(r, c, r + 1, c);
    }
  }

  let allDegTwo = edgeCount > 0;
  for (const [k, nbs] of adj.entries()) {
    if (nbs.length > 2) branchCells.add(k);
    if (nbs.length !== 2) allDegTwo = false;
  }

  if (!allDegTwo || edgeCount === 0) {
    return { singleLoop: false, branchCells, adj, edgeCount };
  }

  const visited = new Set([startKey]);
  const q = [startKey];
  while (q.length > 0) {
    const u = q.shift();
    for (const nb of adj.get(u)) {
      if (!visited.has(nb)) {
        visited.add(nb);
        q.push(nb);
      }
    }
  }

  return {
    singleLoop: visited.size === adj.size,
    branchCells,
    adj,
    edgeCount,
  };
}

export function evaluateBoard(clues, shaded, hEdges, vEdges) {
  const size = clues.length;
  const satisfiedClues = new Set();
  const errorClues = new Set();
  const adjacentBlacks = new Set();
  const collisionCells = new Set();
  let totalClues = 0;

  // Rule 1: Arrow clue counts
  for (let r = 0; r < size; r += 1) {
    for (let c = 0; c < size; c += 1) {
      const clue = clues[r][c];
      if (!clue) continue;
      totalClues += 1;
      let cnt = 0;
      for (const [rr, cc] of getRayCells(size, r, c, clue.dir)) {
        if (!clues[rr][cc] && shaded[rr][cc]) cnt += 1;
      }
      if (cnt === clue.count) satisfiedClues.add(`${r},${c}`);
      else if (cnt > clue.count) errorClues.add(`${r},${c}`);
    }
  }

  // Rule 2: Non-adjacent blacks
  for (let r = 0; r < size; r += 1) {
    for (let c = 0; c < size; c += 1) {
      if (!shaded[r][c]) continue;
      if (r + 1 < size && shaded[r + 1][c]) {
        adjacentBlacks.add(`${r},${c}`);
        adjacentBlacks.add(`${r + 1},${c}`);
      }
      if (c + 1 < size && shaded[r][c + 1]) {
        adjacentBlacks.add(`${r},${c}`);
        adjacentBlacks.add(`${r},${c + 1}`);
      }
    }
  }

  // Rule 3 & 4: Single closed loop visiting EVERY non-clue, non-shaded cell (and zero clue/shaded cells!)
  const loopInfo = checkSingleClosedLoop(size, hEdges, vEdges);
  let neededLoopCells = 0;
  let visitedLoopCells = 0;

  for (let r = 0; r < size; r += 1) {
    for (let c = 0; c < size; c += 1) {
      const key = `${r},${c}`;
      const hasEdge = loopInfo.adj.has(key);
      if (clues[r][c] || shaded[r][c]) {
        if (hasEdge) collisionCells.add(key);
      } else {
        neededLoopCells += 1;
        if (hasEdge && loopInfo.adj.get(key).length === 2) visitedLoopCells += 1;
      }
    }
  }

  const allCluesOk = satisfiedClues.size === totalClues && errorClues.size === 0;
  const noAdjacent = adjacentBlacks.size === 0;
  const allCovered = neededLoopCells > 0 && visitedLoopCells === neededLoopCells && collisionCells.size === 0;
  const solved =
    allCluesOk &&
    noAdjacent &&
    loopInfo.singleLoop &&
    loopInfo.branchCells.size === 0 &&
    allCovered;

  return {
    satisfiedClues,
    errorClues,
    totalClues,
    adjacentBlacks,
    collisionCells,
    branchCells: loopInfo.branchCells,
    singleLoop: loopInfo.singleLoop,
    neededLoopCells,
    visitedLoopCells,
    allCluesOk,
    noAdjacent,
    allCovered,
    solved,
  };
}

// Exact coupled cell + edge Yajilin solver
// cell: -1 unknown, 0 loop cell, 1 shaded black, 2 clue
// edge: -1 unknown, 0 off, 1 on
export function findSolutions(clues, limit = 2) {
  const size = clues.length;
  const found = [];

  const clueList = [];
  const initCell = Array.from({ length: size }, (_, r) =>
    Array.from({ length: size }, (__, c) => {
      if (clues[r][c]) {
        clueList.push({
          r,
          c,
          count: clues[r][c].count,
          ray: getRayCells(size, r, c, clues[r][c].dir).filter(([rr, cc]) => !clues[rr][cc]),
        });
        return 2;
      }
      return -1;
    }),
  );

  function setE(h, v, ref, val) {
    if (!ref) return val === 0;
    const cur = readEdge(h, v, ref);
    if (cur === val) return true;
    if (cur !== -1) return false;
    writeEdge(h, v, ref, val);
    return true;
  }

  function setCell(cells, h, v, r, c, val) {
    if (cells[r][c] === val) return true;
    if (cells[r][c] !== -1) return false;
    cells[r][c] = val;
    if (val === 1) {
      // Black cell: zero incident edges, all non-clue ortho neighbors must be loop cells (0)
      for (const [dr, dc] of ORTHO_DIRS) {
        const ref = getEdgeRef(size, r, c, dr, dc);
        if (ref && !setE(h, v, ref, 0)) return false;
        const nr = r + dr;
        const nc = c + dc;
        if (nr >= 0 && nr < size && nc >= 0 && nc < size && cells[nr][nc] !== 2) {
          if (cells[nr][nc] === 1) return false;
          if (cells[nr][nc] === -1) cells[nr][nc] = 0;
        }
      }
    }
    return true;
  }

  function hasInvalidClosedLoop(cells, h, v) {
    const adj = new Map();
    for (let r = 0; r < size; r += 1) {
      for (let c = 0; c < size - 1; c += 1) {
        if (h[r][c] === 1) {
          const k1 = `${r},${c}`;
          const k2 = `${r},${c + 1}`;
          if (!adj.has(k1)) adj.set(k1, []);
          if (!adj.has(k2)) adj.set(k2, []);
          adj.get(k1).push(k2);
          adj.get(k2).push(k1);
        }
      }
    }
    for (let r = 0; r < size - 1; r += 1) {
      for (let c = 0; c < size; c += 1) {
        if (v[r][c] === 1) {
          const k1 = `${r},${c}`;
          const k2 = `${r + 1},${c}`;
          if (!adj.has(k1)) adj.set(k1, []);
          if (!adj.has(k2)) adj.set(k2, []);
          adj.get(k1).push(k2);
          adj.get(k2).push(k1);
        }
      }
    }
    if (adj.size === 0) return false;

    const visited = new Set();
    let closedLoops = 0;
    let closedVerts = 0;
    for (const start of adj.keys()) {
      if (visited.has(start)) continue;
      const q = [start];
      visited.add(start);
      let allTwo = true;
      let cnt = 0;
      while (q.length > 0) {
        const u = q.shift();
        cnt += 1;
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
        closedVerts += cnt;
      }
    }

    if (closedLoops > 1) return true;
    if (closedLoops === 1) {
      if (closedVerts < adj.size) return true;
      // Every confirmed loop cell (0) must already be in this closed loop!
      for (let r = 0; r < size; r += 1) {
        for (let c = 0; c < size; c += 1) {
          if (cells[r][c] === 0 && !adj.has(`${r},${c}`)) return true;
        }
      }
    }
    return false;
  }

  function propagate(cells, h, v) {
    let changed = true;
    while (changed) {
      changed = false;

      // 1. Arrow clue counts
      for (const cl of clueList) {
        let blacks = 0;
        const unk = [];
        for (const [rr, cc] of cl.ray) {
          if (cells[rr][cc] === 1) blacks += 1;
          else if (cells[rr][cc] === -1) unk.push([rr, cc]);
        }
        if (blacks > cl.count || blacks + unk.length < cl.count) return false;
        if (unk.length > 0) {
          if (blacks === cl.count) {
            for (const [rr, cc] of unk) {
              if (!setCell(cells, h, v, rr, cc, 0)) return false;
            }
            changed = true;
          } else if (blacks + unk.length === cl.count) {
            for (const [rr, cc] of unk) {
              if (!setCell(cells, h, v, rr, cc, 1)) return false;
            }
            changed = true;
          }
        }
      }

      // 2. Coupled cell/edge degrees
      for (let r = 0; r < size; r += 1) {
        for (let c = 0; c < size; c += 1) {
          const st = cells[r][c];
          const refs = [];
          for (const [dr, dc] of ORTHO_DIRS) {
            const ref = getEdgeRef(size, r, c, dr, dc);
            if (ref) refs.push(ref);
          }

          if (st === 1 || st === 2) {
            for (const ref of refs) {
              const ev = readEdge(h, v, ref);
              if (ev === 1) return false;
              if (ev === -1) {
                writeEdge(h, v, ref, 0);
                changed = true;
              }
            }
            continue;
          }

          let on = 0;
          const unk = [];
          for (const ref of refs) {
            const ev = readEdge(h, v, ref);
            if (ev === 1) on += 1;
            else if (ev === -1) unk.push(ref);
          }

          if (on > 2) return false;
          if (st === -1 && on >= 1) {
            cells[r][c] = 0;
            changed = true;
            continue;
          }
          if (st === -1 && on === 0 && unk.length < 2) {
            if (!setCell(cells, h, v, r, c, 1)) return false;
            changed = true;
            continue;
          }
          if (st === 0) {
            if (on + unk.length < 2) return false;
            if (on === 2 && unk.length > 0) {
              for (const ref of unk) writeEdge(h, v, ref, 0);
              changed = true;
            } else if (on + unk.length === 2 && unk.length > 0) {
              for (const ref of unk) writeEdge(h, v, ref, 1);
              changed = true;
            }
          }
        }
      }
    }

    if (hasInvalidClosedLoop(cells, h, v)) return false;
    return true;
  }

  function dfs(cells, h, v) {
    if (found.length >= limit) return;
    const cw = clone2D(cells);
    const hw = clone2D(h);
    const vw = clone2D(v);
    if (!propagate(cw, hw, vw)) return;

    // 1. Branch on unknown cell in tightest unsatisfied arrow clue
    let cellPick = null;
    let bestUnk = Infinity;
    for (const cl of clueList) {
      let blacks = 0;
      let unkCnt = 0;
      let firstU = null;
      for (const [rr, cc] of cl.ray) {
        if (cw[rr][cc] === 1) blacks += 1;
        else if (cw[rr][cc] === -1) {
          if (!firstU) firstU = [rr, cc];
          unkCnt += 1;
        }
      }
      if (unkCnt > 0 && unkCnt < bestUnk) {
        bestUnk = unkCnt;
        cellPick = firstU;
        if (unkCnt <= 2) break;
      }
    }
    if (!cellPick) {
      for (let r = 0; r < size && !cellPick; r += 1) {
        for (let c = 0; c < size; c += 1) {
          if (cw[r][c] === -1) {
            cellPick = [r, c];
            break;
          }
        }
      }
    }

    if (cellPick) {
      const [pr, pc] = cellPick;
      const c1 = clone2D(cw);
      const h1 = clone2D(hw);
      const v1 = clone2D(vw);
      if (setCell(c1, h1, v1, pr, pc, 1)) dfs(c1, h1, v1);
      if (found.length >= limit) return;

      const c0 = clone2D(cw);
      const h0 = clone2D(hw);
      const v0 = clone2D(vw);
      if (setCell(c0, h0, v0, pr, pc, 0)) dfs(c0, h0, v0);
      return;
    }

    // 2. All cells decided -> branch on unknown edge incident to a degree-1 loop cell first
    let edgePick = null;
    for (let r = 0; r < size && !edgePick; r += 1) {
      for (let c = 0; c < size && !edgePick; c += 1) {
        if (cw[r][c] !== 0) continue;
        let on = 0;
        let firstRef = null;
        for (const [dr, dc] of ORTHO_DIRS) {
          const ref = getEdgeRef(size, r, c, dr, dc);
          if (!ref) continue;
          const ev = readEdge(hw, vw, ref);
          if (ev === 1) on += 1;
          else if (ev === -1 && !firstRef) firstRef = ref;
        }
        if (on === 1 && firstRef) edgePick = firstRef;
      }
    }
    if (!edgePick) {
      for (let r = 0; r < size && !edgePick; r += 1) {
        for (let c = 0; c < size - 1; c += 1) {
          if (hw[r][c] === -1) {
            edgePick = ['h', r, c];
            break;
          }
        }
      }
    }
    if (!edgePick) {
      for (let r = 0; r < size - 1 && !edgePick; r += 1) {
        for (let c = 0; c < size; c += 1) {
          if (vw[r][c] === -1) {
            edgePick = ['v', r, c];
            break;
          }
        }
      }
    }

    if (!edgePick) {
      const shaded = cw.map((row) => row.map((v) => v === 1));
      if (evaluateBoard(clues, shaded, hw, vw).solved) {
        found.push({ shaded, hEdges: hw, vEdges: vw });
      }
      return;
    }

    writeEdge(hw, vw, edgePick, 1);
    dfs(cw, hw, vw);
    if (found.length >= limit) return;
    writeEdge(hw, vw, edgePick, 0);
    dfs(cw, hw, vw);
  }

  dfs(initCell, emptyH(size, -1), emptyV(size, -1));
  return found;
}

export function countSolutions(clues, limit = 2) {
  return findSolutions(clues, limit).length;
}

function extractBoundary(size, inside) {
  const fSize = size - 1;
  const h = emptyH(size, BLANK);
  const v = emptyV(size, BLANK);
  for (let r = 0; r < fSize; r += 1) {
    for (let c = 0; c < fSize; c += 1) {
      if (!inside[r][c]) continue;
      if (r === 0 || !inside[r - 1][c]) h[r][c] = LINE;
      if (r === fSize - 1 || !inside[r + 1][c]) h[r + 1][c] = LINE;
      if (c === 0 || !inside[r][c - 1]) v[r][c] = LINE;
      if (c === fSize - 1 || !inside[r][c + 1]) v[r][c + 1] = LINE;
    }
  }
  return { hEdges: h, vEdges: v };
}

function buildHighCoverageLoop(size, rng) {
  const fSize = size - 1;
  const inside = Array.from({ length: fSize }, () => Array(fSize).fill(true));
  let faceCount = fSize * fSize;
  const targetFaces = Math.max(2, Math.floor(fSize * fSize * (0.45 + rng.next() * 0.25)));

  let guard = 0;
  while (faceCount > targetFaces && guard < 300) {
    guard += 1;
    const boundary = [];
    for (let r = 0; r < fSize; r += 1) {
      for (let c = 0; c < fSize; c += 1) {
        if (!inside[r][c]) continue;
        const onEdge =
          r === 0 ||
          r === fSize - 1 ||
          c === 0 ||
          c === fSize - 1 ||
          !inside[r - 1][c] ||
          !inside[r + 1][c] ||
          !inside[r][c - 1] ||
          !inside[r][c + 1];
        if (onEdge) boundary.push([r, c]);
      }
    }
    if (boundary.length === 0) break;
    const [r, c] = rng.pick(boundary);
    inside[r][c] = false;
    const { hEdges, vEdges } = extractBoundary(size, inside);
    if (!checkSingleClosedLoop(size, hEdges, vEdges).singleLoop) {
      inside[r][c] = true;
      continue;
    }
    faceCount -= 1;
  }

  return extractBoundary(size, inside);
}

export function generatePuzzle(difficulty = 'easy', rng = createRng(1)) {
  const diff = VALID_DIFFICULTIES.includes(difficulty) ? difficulty : 'easy';
  const size = DIFFICULTY_SIZE[diff];

  for (let attempt = 0; attempt < 250; attempt += 1) {
    const loop = buildHighCoverageLoop(size, rng);
    const loopInfo = checkSingleClosedLoop(size, loop.hEdges, loop.vEdges);

    // Collect unvisited cells (outside the loop)
    const unvisited = [];
    for (let r = 0; r < size; r += 1) {
      for (let c = 0; c < size; c += 1) {
        if (!loopInfo.adj.has(`${r},${c}`)) unvisited.push([r, c]);
      }
    }
    if (unvisited.length < 3) continue;

    // Partition unvisited cells into non-adjacent black cells + clue cells
    const shaded = Array.from({ length: size }, () => Array(size).fill(false));
    const clueCells = [];
    let blackCount = 0;
    const targetBlacks = Math.max(2, Math.floor(unvisited.length * 0.45));

    for (const [r, c] of rng.shuffle(unvisited.slice())) {
      let adjBlack = false;
      for (const [dr, dc] of ORTHO_DIRS) {
        const nr = r + dr;
        const nc = c + dc;
        if (nr >= 0 && nr < size && nc >= 0 && nc < size && shaded[nr][nc]) {
          adjBlack = true;
          break;
        }
      }
      if (!adjBlack && blackCount < targetBlacks) {
        shaded[r][c] = true;
        blackCount += 1;
      } else {
        clueCells.push([r, c]);
      }
    }

    if (blackCount < 2 || clueCells.length < 2) continue;

    const clues = Array.from({ length: size }, () => Array(size).fill(null));
    const pickDirForClue = (r, c) => {
      const validDirs = [];
      const positiveDirs = [];
      for (const dir of ['U', 'D', 'L', 'R']) {
        const ray = getRayCells(size, r, c, dir);
        if (ray.length === 0) continue;
        const cnt = ray.filter(([rr, cc]) => shaded[rr][cc]).length;
        validDirs.push({ dir, count: cnt });
        if (cnt > 0) positiveDirs.push({ dir, count: cnt });
      }
      return positiveDirs.length > 0 && rng.next() < 0.78
        ? rng.pick(positiveDirs)
        : rng.pick(validDirs);
    };

    for (const [r, c] of clueCells) {
      clues[r][c] = pickDirForClue(r, c);
    }

    // Check uniqueness; if 2 solutions exist, try rotating arrow clues to break ambiguity
    let sols = findSolutions(clues, 2);
    for (let repair = 0; sols.length === 2 && repair < 12; repair += 1) {
      let rotated = false;
      for (const [r, c] of rng.shuffle(clueCells.slice())) {
        const old = clues[r][c];
        for (const dir of rng.shuffle(['U', 'D', 'L', 'R'])) {
          if (dir === old.dir) continue;
          const ray = getRayCells(size, r, c, dir);
          if (ray.length === 0) continue;
          const c0 = ray.filter(([rr, cc]) => sols[0].shaded[rr][cc]).length;
          const c1 = ray.filter(([rr, cc]) => sols[1].shaded[rr][cc]).length;
          if (c0 !== c1) {
            const trueCount = ray.filter(([rr, cc]) => shaded[rr][cc]).length;
            clues[r][c] = { dir, count: trueCount };
            rotated = true;
            break;
          }
        }
        if (rotated) break;
      }
      if (!rotated) break;
      sols = findSolutions(clues, 2);
    }

    if (sols.length === 1) {
      return {
        difficulty: diff,
        size,
        clues,
        solution: { shaded, hEdges: loop.hEdges, vEdges: loop.vEdges },
      };
    }
  }

  throw new Error(`Failed to generate unique Yajilin puzzle for difficulty: ${diff}`);
}

export function createStateFromPuzzle(puzzle, options = {}) {
  const size = puzzle.clues.length;
  const difficulty = VALID_DIFFICULTIES.includes(options.difficulty)
    ? options.difficulty
    : puzzle.difficulty || 'easy';
  const shaded = options.shaded
    ? clone2D(options.shaded)
    : Array.from({ length: size }, () => Array(size).fill(false));
  const hEdges = options.hEdges ? clone2D(options.hEdges) : emptyH(size, BLANK);
  const vEdges = options.vEdges ? clone2D(options.vEdges) : emptyV(size, BLANK);
  const check = evaluateBoard(puzzle.clues, shaded, hEdges, vEdges);

  return {
    difficulty,
    size,
    seed: options.seed ?? 'custom',
    clues: puzzle.clues.map((row) => row.map((c) => (c ? { ...c } : null))),
    shaded,
    hEdges,
    vEdges,
    solution: {
      shaded: clone2D(puzzle.solution.shaded),
      hEdges: clone2D(puzzle.solution.hEdges),
      vEdges: clone2D(puzzle.solution.vEdges),
    },
    history: [],
    status: check.solved ? 'won' : 'playing',
    hintsUsed: 0,
    moves: 0,
  };
}

export function createInitialState(options = {}) {
  const difficulty = VALID_DIFFICULTIES.includes(options.difficulty) ? options.difficulty : 'easy';
  const seed = options.seed ?? `yajilin-${difficulty}-1`;
  const puzzle = generatePuzzle(difficulty, createRng(seed));
  return createStateFromPuzzle(puzzle, { difficulty, seed });
}

function pushHistory(state) {
  return [
    ...state.history,
    {
      shaded: clone2D(state.shaded),
      hEdges: clone2D(state.hEdges),
      vEdges: clone2D(state.vEdges),
    },
  ];
}

export function toggleShade(state, r, c) {
  if (!state || state.status !== 'playing') return { ok: false, state, reason: 'game_over' };
  if (r < 0 || r >= state.size || c < 0 || c >= state.size) {
    return { ok: false, state, reason: 'out_of_bounds' };
  }
  if (state.clues[r][c]) return { ok: false, state, reason: 'clue_cell' };

  const nextShaded = clone2D(state.shaded);
  const nextH = clone2D(state.hEdges);
  const nextV = clone2D(state.vEdges);
  nextShaded[r][c] = !nextShaded[r][c];

  // If shading a cell, clear any incident loop lines cleanly
  if (nextShaded[r][c]) {
    for (const [dr, dc] of ORTHO_DIRS) {
      const ref = getEdgeRef(state.size, r, c, dr, dc);
      if (ref && readEdge(nextH, nextV, ref) === LINE) writeEdge(nextH, nextV, ref, BLANK);
    }
  }

  const check = evaluateBoard(state.clues, nextShaded, nextH, nextV);
  return {
    ok: true,
    state: {
      ...state,
      shaded: nextShaded,
      hEdges: nextH,
      vEdges: nextV,
      history: pushHistory(state),
      status: check.solved ? 'won' : 'playing',
      moves: state.moves + 1,
    },
  };
}

export function setEdgeState(state, type, r, c, value) {
  if (!state || state.status !== 'playing') return { ok: false, state, reason: 'game_over' };
  if (![BLANK, LINE, CROSS].includes(value)) return { ok: false, state, reason: 'invalid_value' };

  let r2;
  let c2;
  if (type === 'h') {
    if (r < 0 || r >= state.size || c < 0 || c >= state.size - 1) {
      return { ok: false, state, reason: 'out_of_bounds' };
    }
    if (state.hEdges[r][c] === value) return { ok: true, state };
    r2 = r;
    c2 = c + 1;
  } else if (type === 'v') {
    if (r < 0 || r >= state.size - 1 || c < 0 || c >= state.size) {
      return { ok: false, state, reason: 'out_of_bounds' };
    }
    if (state.vEdges[r][c] === value) return { ok: true, state };
    r2 = r + 1;
    c2 = c;
  } else {
    return { ok: false, state, reason: 'invalid_type' };
  }

  if (value === LINE && (state.clues[r][c] || state.clues[r2][c2])) {
    return { ok: false, state, reason: 'clue_cell' };
  }

  const nextShaded = clone2D(state.shaded);
  const nextH = clone2D(state.hEdges);
  const nextV = clone2D(state.vEdges);
  if (type === 'h') nextH[r][c] = value;
  else nextV[r][c] = value;
  if (value === LINE) {
    nextShaded[r][c] = false;
    nextShaded[r2][c2] = false;
  }

  const check = evaluateBoard(state.clues, nextShaded, nextH, nextV);
  return {
    ok: true,
    state: {
      ...state,
      shaded: nextShaded,
      hEdges: nextH,
      vEdges: nextV,
      history: pushHistory(state),
      status: check.solved ? 'won' : 'playing',
      moves: state.moves + 1,
    },
  };
}

export function applyHint(state) {
  if (!state || state.status !== 'playing') return { ok: false, state, reason: 'game_over' };

  // 1. Fix wrong black cell or shade missing black cell
  for (let r = 0; r < state.size; r += 1) {
    for (let c = 0; c < state.size; c += 1) {
      if (state.clues[r][c]) continue;
      if (state.shaded[r][c] !== state.solution.shaded[r][c]) {
        const res = toggleShade(state, r, c);
        return { ...res, state: { ...res.state, hintsUsed: state.hintsUsed + 1 } };
      }
    }
  }
  // 2. Fix wrong loop line, then draw missing loop line
  for (let r = 0; r < state.size; r += 1) {
    for (let c = 0; c < state.size - 1; c += 1) {
      if (state.hEdges[r][c] === LINE && state.solution.hEdges[r][c] !== LINE) {
        const res = setEdgeState(state, 'h', r, c, CROSS);
        return { ...res, state: { ...res.state, hintsUsed: state.hintsUsed + 1 } };
      }
    }
  }
  for (let r = 0; r < state.size - 1; r += 1) {
    for (let c = 0; c < state.size; c += 1) {
      if (state.vEdges[r][c] === LINE && state.solution.vEdges[r][c] !== LINE) {
        const res = setEdgeState(state, 'v', r, c, CROSS);
        return { ...res, state: { ...res.state, hintsUsed: state.hintsUsed + 1 } };
      }
    }
  }
  for (let r = 0; r < state.size; r += 1) {
    for (let c = 0; c < state.size - 1; c += 1) {
      if (state.solution.hEdges[r][c] === LINE && state.hEdges[r][c] !== LINE) {
        const res = setEdgeState(state, 'h', r, c, LINE);
        return { ...res, state: { ...res.state, hintsUsed: state.hintsUsed + 1 } };
      }
    }
  }
  for (let r = 0; r < state.size - 1; r += 1) {
    for (let c = 0; c < state.size; c += 1) {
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
      shaded: clone2D(prev.shaded),
      hEdges: clone2D(prev.hEdges),
      vEdges: clone2D(prev.vEdges),
      history: state.history.slice(0, -1),
    },
  };
}

export function restartCurrentPuzzle(state) {
  return {
    ...state,
    shaded: Array.from({ length: state.size }, () => Array(state.size).fill(false)),
    hEdges: emptyH(state.size, BLANK),
    vEdges: emptyV(state.size, BLANK),
    history: [],
    status: 'playing',
    hintsUsed: 0,
    moves: 0,
  };
}
