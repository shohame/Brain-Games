import { createRng } from '../../shared/js/rng.js';

export const UNMARKED = 0;
export const RIVER = 1;
export const LAND = 2;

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

function cloneGrid(grid) {
  return grid.map((row) => row.slice());
}

export function findPools(size, isBlackFn) {
  const poolCells = new Set();
  for (let r = 0; r < size - 1; r += 1) {
    for (let c = 0; c < size - 1; c += 1) {
      if (isBlackFn(r, c) && isBlackFn(r + 1, c) && isBlackFn(r, c + 1) && isBlackFn(r + 1, c + 1)) {
        poolCells.add(`${r},${c}`);
        poolCells.add(`${r + 1},${c}`);
        poolCells.add(`${r},${c + 1}`);
        poolCells.add(`${r + 1},${c + 1}`);
      }
    }
  }
  return poolCells;
}

function isRegionConnected(size, predicateFn) {
  let total = 0;
  let start = null;
  for (let r = 0; r < size; r += 1) {
    for (let c = 0; c < size; c += 1) {
      if (predicateFn(r, c)) {
        total += 1;
        if (!start) start = [r, c];
      }
    }
  }
  if (total <= 1) return true;

  const visited = Array.from({ length: size }, () => Array(size).fill(false));
  const queue = [start];
  visited[start[0]][start[1]] = true;
  let seen = 0;
  while (queue.length > 0) {
    const [r, c] = queue.shift();
    seen += 1;
    for (const [dr, dc] of ORTHO_DIRS) {
      const nr = r + dr;
      const nc = c + dc;
      if (nr >= 0 && nr < size && nc >= 0 && nc < size && !visited[nr][nc] && predicateFn(nr, nc)) {
        visited[nr][nc] = true;
        queue.push([nr, nc]);
      }
    }
  }
  return seen === total;
}

export function evaluateBoard(clues, marks) {
  const size = clues.length;
  const isBlack = (r, c) => marks[r][c] === RIVER;
  const poolCells = findPools(size, isBlack);

  let blackCount = 0;
  let totalClues = 0;
  for (let r = 0; r < size; r += 1) {
    for (let c = 0; c < size; c += 1) {
      if (isBlack(r, c)) blackCount += 1;
      if (clues[r][c] > 0) totalClues += 1;
    }
  }
  const riverConnected = blackCount > 0 && isRegionConnected(size, isBlack);

  // Inspect every orthogonal white component
  const visited = Array.from({ length: size }, () => Array(size).fill(false));
  const satisfiedClues = new Set();
  const errorClues = new Set();
  let badWhiteComponents = 0;

  for (let r = 0; r < size; r += 1) {
    for (let c = 0; c < size; c += 1) {
      if (isBlack(r, c) || visited[r][c]) continue;
      const comp = [];
      const compClues = [];
      const queue = [[r, c]];
      visited[r][c] = true;
      while (queue.length > 0) {
        const [cr, cc] = queue.shift();
        comp.push([cr, cc]);
        if (clues[cr][cc] > 0) compClues.push([cr, cc, clues[cr][cc]]);
        for (const [dr, dc] of ORTHO_DIRS) {
          const nr = cr + dr;
          const nc = cc + dc;
          if (nr >= 0 && nr < size && nc >= 0 && nc < size && !visited[nr][nc] && !isBlack(nr, nc)) {
            visited[nr][nc] = true;
            queue.push([nr, nc]);
          }
        }
      }

      if (compClues.length === 1) {
        const [kr, kc, target] = compClues[0];
        if (comp.length === target) {
          satisfiedClues.add(`${kr},${kc}`);
        } else {
          badWhiteComponents += 1;
        }
      } else {
        badWhiteComponents += 1;
        if (compClues.length > 1) {
          for (const [kr, kc] of compClues) errorClues.add(`${kr},${kc}`);
        }
      }
    }
  }

  const solved =
    poolCells.size === 0 &&
    riverConnected &&
    badWhiteComponents === 0 &&
    satisfiedClues.size === totalClues;

  return {
    poolCells,
    riverConnected,
    blackCount,
    satisfiedClues,
    errorClues,
    totalClues,
    solved,
  };
}

// Exact Nurikabe solver: board entries -1 unknown, 0 white/land, 1 black/river
export function findSolutions(clues, limit = 2) {
  const size = clues.length;
  const clueList = [];
  let totalTargetLand = 0;
  for (let r = 0; r < size; r += 1) {
    for (let c = 0; c < size; c += 1) {
      if (clues[r][c] > 0) {
        clueList.push({ id: clueList.length, r, c, target: clues[r][c] });
        totalTargetLand += clues[r][c];
      }
    }
  }
  const totalTargetRiver = size * size - totalTargetLand;
  if (totalTargetRiver <= 0) return [];

  const found = [];

  function has2x2Black(board) {
    for (let r = 0; r < size - 1; r += 1) {
      for (let c = 0; c < size - 1; c += 1) {
        if (board[r][c] === 1 && board[r + 1][c] === 1 && board[r][c + 1] === 1 && board[r + 1][c + 1] === 1) {
          return true;
        }
      }
    }
    return false;
  }

  // Check if all confirmed black cells can still connect via {1, -1}
  function canRiverConnect(board) {
    let blackTotal = 0;
    let start = null;
    for (let r = 0; r < size; r += 1) {
      for (let c = 0; c < size; c += 1) {
        if (board[r][c] === 1) {
          blackTotal += 1;
          if (!start) start = [r, c];
        }
      }
    }
    if (blackTotal <= 1) return true;

    const vis = Array.from({ length: size }, () => Array(size).fill(false));
    const q = [start];
    vis[start[0]][start[1]] = true;
    let seenBlack = 0;
    while (q.length > 0) {
      const [r, c] = q.shift();
      if (board[r][c] === 1) seenBlack += 1;
      for (const [dr, dc] of ORTHO_DIRS) {
        const nr = r + dr;
        const nc = c + dc;
        if (nr >= 0 && nr < size && nc >= 0 && nc < size && !vis[nr][nc] && board[nr][nc] !== 0) {
          vis[nr][nc] = true;
          q.push([nr, nc]);
        }
      }
    }
    return seenBlack === blackTotal;
  }

  // Propagate forced deductions and prune invalid partial boards
  function propagate(board) {
    let changed = true;
    while (changed) {
      changed = false;

      if (has2x2Black(board)) return false;

      // Prevent 2x2 black pools: 3 blacks + 1 unknown -> 4th must be white (0)
      for (let r = 0; r < size - 1; r += 1) {
        for (let c = 0; c < size - 1; c += 1) {
          const coords = [[r, c], [r + 1, c], [r, c + 1], [r + 1, c + 1]];
          let blacks = 0;
          let unk = null;
          for (const [rr, cc] of coords) {
            if (board[rr][cc] === 1) blacks += 1;
            else if (board[rr][cc] === -1) unk = [rr, cc];
          }
          if (blacks === 3 && unk) {
            board[unk[0]][unk[1]] = 0;
            changed = true;
          }
        }
      }

      // Check every confirmed white component (0): at most 1 clue, size <= clue target,
      // and if size === target, all orthogonal neighbors MUST be black (1)!
      const vis = Array.from({ length: size }, () => Array(size).fill(false));
      const ownerGrid = Array.from({ length: size }, () => Array(size).fill(-1));
      for (let r = 0; r < size; r += 1) {
        for (let c = 0; c < size; c += 1) {
          if (board[r][c] !== 0 || vis[r][c]) continue;
          const comp = [];
          const compClues = [];
          const q = [[r, c]];
          vis[r][c] = true;
          while (q.length > 0) {
            const [cr, cc] = q.shift();
            comp.push([cr, cc]);
            if (clues[cr][cc] > 0) compClues.push(clues[cr][cc]);
            for (const [dr, dc] of ORTHO_DIRS) {
              const nr = cr + dr;
              const nc = cc + dc;
              if (nr >= 0 && nr < size && nc >= 0 && nc < size && !vis[nr][nc] && board[nr][nc] === 0) {
                vis[nr][nc] = true;
                q.push([nr, nc]);
              }
            }
          }
          if (compClues.length > 1) return false;
          if (compClues.length === 1) {
            const target = compClues[0];
            if (comp.length > target) return false;
            const cid = clueList.findIndex((cl) => comp.some(([rr, cc]) => rr === cl.r && cc === cl.c));
            for (const [rr, cc] of comp) ownerGrid[rr][cc] = cid;

            if (comp.length === target) {
              // Complete island -> surround with black!
              for (const [rr, cc] of comp) {
                for (const [dr, dc] of ORTHO_DIRS) {
                  const nr = rr + dr;
                  const nc = cc + dc;
                  if (nr >= 0 && nr < size && nc >= 0 && nc < size) {
                    if (board[nr][nc] === 0 && ownerGrid[nr][nc] !== cid) return false;
                    if (board[nr][nc] === -1) {
                      board[nr][nc] = 1;
                      changed = true;
                    }
                  }
                }
              }
            } else {
              // Incomplete island: check max reachable white+unknown cells not adjacent to another clue island
              const rVis = Array.from({ length: size }, () => Array(size).fill(false));
              const rq = [];
              for (const [rr, cc] of comp) {
                rVis[rr][cc] = true;
                rq.push([rr, cc]);
              }
              let maxReach = 0;
              const frontierUnks = [];
              while (rq.length > 0) {
                const [rr, cc] = rq.shift();
                maxReach += 1;
                for (const [dr, dc] of ORTHO_DIRS) {
                  const nr = rr + dr;
                  const nc = cc + dc;
                  if (nr < 0 || nr >= size || nc < 0 || nc >= size || rVis[nr][nc]) continue;
                  if (board[nr][nc] === 1) continue;
                  // Skip unknowns orthogonally touching a DIFFERENT clue island
                  let touchesOther = false;
                  for (const [odr, odc] of ORTHO_DIRS) {
                    const or = nr + odr;
                    const oc = nc + odc;
                    if (or >= 0 && or < size && oc >= 0 && oc < size && ownerGrid[or][oc] !== -1 && ownerGrid[or][oc] !== cid) {
                      touchesOther = true;
                      break;
                    }
                  }
                  if (touchesOther) continue;
                  rVis[nr][nc] = true;
                  rq.push([nr, nc]);
                  if (board[nr][nc] === -1 && comp.some(([ar, ac]) => Math.abs(ar - nr) + Math.abs(ac - nc) === 1)) {
                    frontierUnks.push([nr, nc]);
                  }
                }
              }
              if (maxReach < target) return false;
              if (frontierUnks.length === 1) {
                board[frontierUnks[0][0]][frontierUnks[0][1]] = 0;
                changed = true;
              }
            }
          }
        }
      }

      // Any unknown adjacent to TWO distinct clue islands MUST be black (1)!
      for (let r = 0; r < size; r += 1) {
        for (let c = 0; c < size; c += 1) {
          if (board[r][c] !== -1) continue;
          const adjIds = new Set();
          for (const [dr, dc] of ORTHO_DIRS) {
            const nr = r + dr;
            const nc = c + dc;
            if (nr >= 0 && nr < size && nc >= 0 && nc < size && ownerGrid[nr][nc] !== -1) {
              adjIds.add(ownerGrid[nr][nc]);
            }
          }
          if (adjIds.size >= 2) {
            board[r][c] = 1;
            changed = true;
          }
        }
      }
    }

    // Count bounds & river connectivity check
    let blackCount = 0;
    let whiteCount = 0;
    for (let r = 0; r < size; r += 1) {
      for (let c = 0; c < size; c += 1) {
        if (board[r][c] === 1) blackCount += 1;
        else if (board[r][c] === 0) whiteCount += 1;
      }
    }
    if (blackCount > totalTargetRiver || whiteCount > totalTargetLand) return false;
    if (!canRiverConnect(board)) return false;

    return true;
  }

  function dfs(board) {
    if (found.length >= limit) return;
    const work = cloneGrid(board);
    if (!propagate(work)) return;

    // Pick an unknown cell adjacent to an existing white or black cell for fast pruning
    let pick = null;
    for (let r = 0; r < size && !pick; r += 1) {
      for (let c = 0; c < size; c += 1) {
        if (work[r][c] !== -1) continue;
        for (const [dr, dc] of ORTHO_DIRS) {
          const nr = r + dr;
          const nc = c + dc;
          if (nr >= 0 && nr < size && nc >= 0 && nc < size && work[nr][nc] !== -1) {
            pick = [r, c];
            break;
          }
        }
        if (pick) break;
      }
    }
    if (!pick) {
      for (let r = 0; r < size && !pick; r += 1) {
        for (let c = 0; c < size; c += 1) {
          if (work[r][c] === -1) {
            pick = [r, c];
            break;
          }
        }
      }
    }

    if (!pick) {
      const marks = work.map((row) => row.map((v) => (v === 1 ? RIVER : LAND)));
      if (evaluateBoard(clues, marks).solved) {
        found.push(work.map((row) => row.map((v) => v === 1)));
      }
      return;
    }

    const [pr, pc] = pick;
    work[pr][pc] = 1;
    dfs(work);
    if (found.length >= limit) return;
    work[pr][pc] = 0;
    dfs(work);
  }

  const init = Array.from({ length: size }, (_, r) =>
    Array.from({ length: size }, (__, c) => (clues[r][c] > 0 ? 0 : -1)),
  );
  dfs(init);
  return found;
}

export function countSolutions(clues, limit = 2) {
  return findSolutions(clues, limit).length;
}

function extractIslands(size, river) {
  const vis = Array.from({ length: size }, () => Array(size).fill(false));
  const islands = [];
  for (let r = 0; r < size; r += 1) {
    for (let c = 0; c < size; c += 1) {
      if (river[r][c] || vis[r][c]) continue;
      const comp = [];
      const q = [[r, c]];
      vis[r][c] = true;
      while (q.length > 0) {
        const [cr, cc] = q.shift();
        comp.push([cr, cc]);
        for (const [dr, dc] of ORTHO_DIRS) {
          const nr = cr + dr;
          const nc = cc + dc;
          if (nr >= 0 && nr < size && nc >= 0 && nc < size && !vis[nr][nc] && !river[nr][nc]) {
            vis[nr][nc] = true;
            q.push([nr, nc]);
          }
        }
      }
      islands.push(comp);
    }
  }
  return islands;
}

function buildRandomRiverSolution(size, rng) {
  const river = Array.from({ length: size }, () => Array(size).fill(false));
  const sr = rng.int(0, size - 1);
  const sc = rng.int(0, size - 1);
  river[sr][sc] = true;
  const riverCells = [[sr, sc]];

  // Grow a rich connected pool-free river (~56%..65%) so white islands stay compact (sizes 1..5)
  const targetRiver = Math.floor(size * size * (0.56 + rng.next() * 0.09));
  let guard = 0;

  while (riverCells.length < targetRiver && guard < 600) {
    guard += 1;
    const [r, c] = rng.pick(riverCells);
    const [dr, dc] = rng.pick(ORTHO_DIRS);
    const nr = r + dr;
    const nc = c + dc;
    if (nr < 0 || nr >= size || nc < 0 || nc >= size || river[nr][nc]) continue;

    river[nr][nc] = true;
    if (findPools(size, (rr, cc) => river[rr][cc]).size > 0) {
      river[nr][nc] = false;
      continue;
    }
    riverCells.push([nr, nc]);
  }

  // Also trim any oversized island (> 5 cells) by extending the river into its boundary without making a 2x2 pool
  let islands = extractIslands(size, river);
  for (let pass = 0; pass < 20; pass += 1) {
    const big = islands.find((isl) => isl.length > 5);
    if (!big) break;
    const borderCells = big.filter(([r, c]) =>
      ORTHO_DIRS.some(([dr, dc]) => {
        const nr = r + dr;
        const nc = c + dc;
        return nr >= 0 && nr < size && nc >= 0 && nc < size && river[nr][nc];
      }),
    );
    let trimmed = false;
    for (const [br, bc] of rng.shuffle(borderCells)) {
      river[br][bc] = true;
      if (findPools(size, (rr, cc) => river[rr][cc]).size === 0) {
        trimmed = true;
        break;
      }
      river[br][bc] = false;
    }
    if (!trimmed) break;
    islands = extractIslands(size, river);
  }

  if (islands.length < 3 || islands.some((isl) => isl.length > 6)) return null;
  return { river, islands };
}

export function generatePuzzle(difficulty = 'easy', rng = createRng(1)) {
  const diff = VALID_DIFFICULTIES.includes(difficulty) ? difficulty : 'easy';
  const size = DIFFICULTY_SIZE[diff];

  for (let attempt = 0; attempt < 250; attempt += 1) {
    const built = buildRandomRiverSolution(size, rng);
    if (!built) continue;
    const { river, islands } = built;

    // Pick initial clue positions and iteratively relocate clues to kill alternate solutions!
    const cluePos = islands.map((comp) => rng.pick(comp));
    for (let repair = 0; repair < 12; repair += 1) {
      const clues = Array.from({ length: size }, () => Array(size).fill(0));
      for (let i = 0; i < islands.length; i += 1) {
        const [cr, cc] = cluePos[i];
        clues[cr][cc] = islands[i].length;
      }
      const sols = findSolutions(clues, 2);
      if (sols.length === 1) {
        return { difficulty: diff, size, clues, solution: river };
      }
      if (sols.length < 2) break;

      // Find the competing solution (not equal to `river`) and relocate an island's clue onto a cell that is river in the competing solution!
      const altSol = sols.find((sol) =>
        sol.some((row, r) => row.some((v, c) => v !== river[r][c])),
      );
      if (!altSol) break;

      const relocatable = [];
      for (let i = 0; i < islands.length; i += 1) {
        const killingCells = islands[i].filter(([r, c]) => altSol[r][c] === true);
        if (killingCells.length > 0) {
          relocatable.push({ idx: i, cells: killingCells });
        }
      }
      if (relocatable.length === 0) break;
      const pick = rng.pick(relocatable);
      cluePos[pick.idx] = rng.pick(pick.cells);
    }
  }

  throw new Error(`Failed to generate unique Nurikabe puzzle for difficulty: ${diff}`);
}

export function createStateFromClues(clues, solution, options = {}) {
  const size = clues.length;
  const difficulty = VALID_DIFFICULTIES.includes(options.difficulty) ? options.difficulty : 'easy';
  const marks = options.marks
    ? cloneGrid(options.marks)
    : Array.from({ length: size }, () => Array(size).fill(UNMARKED));
  const check = evaluateBoard(clues, marks);

  return {
    difficulty,
    size,
    seed: options.seed ?? 'custom',
    clues: cloneGrid(clues),
    marks,
    solution: solution.map((row) => row.slice()),
    history: [],
    status: check.solved ? 'won' : 'playing',
    hintsUsed: 0,
    moves: 0,
  };
}

export function createInitialState(options = {}) {
  const difficulty = VALID_DIFFICULTIES.includes(options.difficulty) ? options.difficulty : 'easy';
  const seed = options.seed ?? `nurikabe-${difficulty}-1`;
  const puzzle = generatePuzzle(difficulty, createRng(seed));
  return createStateFromClues(puzzle.clues, puzzle.solution, { difficulty, seed });
}

export function setCellMark(state, r, c, mark) {
  if (!state || state.status !== 'playing') {
    return { ok: false, state, reason: 'game_over' };
  }
  if (r < 0 || r >= state.size || c < 0 || c >= state.size) {
    return { ok: false, state, reason: 'out_of_bounds' };
  }
  if (state.clues[r][c] > 0) {
    return { ok: false, state, reason: 'fixed_clue' };
  }
  if (![UNMARKED, RIVER, LAND].includes(mark)) {
    return { ok: false, state, reason: 'invalid_mark' };
  }
  if (state.marks[r][c] === mark) {
    return { ok: true, state };
  }

  const nextMarks = cloneGrid(state.marks);
  nextMarks[r][c] = mark;
  const check = evaluateBoard(state.clues, nextMarks);

  return {
    ok: true,
    state: {
      ...state,
      marks: nextMarks,
      history: [...state.history, cloneGrid(state.marks)],
      status: check.solved ? 'won' : 'playing',
      moves: state.moves + 1,
    },
  };
}

export function applyHint(state, preferredPos = null) {
  if (!state || state.status !== 'playing') {
    return { ok: false, state, reason: 'game_over' };
  }

  let target = null;
  if (preferredPos) {
    const [pr, pc] = preferredPos;
    if (pr >= 0 && pr < state.size && pc >= 0 && pc < state.size && state.clues[pr][pc] === 0) {
      const wantRiver = state.solution[pr][pc];
      const cur = state.marks[pr][pc];
      if ((wantRiver && cur !== RIVER) || (!wantRiver && cur === RIVER)) {
        target = [pr, pc];
      }
    }
  }

  if (!target) {
    for (let r = 0; r < state.size && !target; r += 1) {
      for (let c = 0; c < state.size; c += 1) {
        if (state.clues[r][c] === 0 && !state.solution[r][c] && state.marks[r][c] === RIVER) {
          target = [r, c];
          break;
        }
      }
    }
  }
  if (!target) {
    for (let r = 0; r < state.size && !target; r += 1) {
      for (let c = 0; c < state.size; c += 1) {
        if (state.clues[r][c] === 0 && state.solution[r][c] && state.marks[r][c] !== RIVER) {
          target = [r, c];
          break;
        }
      }
    }
  }

  if (!target) return { ok: false, state, reason: 'no_hint_needed' };
  const [tr, tc] = target;
  const wantMark = state.solution[tr][tc] ? RIVER : LAND;
  const res = setCellMark(state, tr, tc, wantMark);
  if (!res.ok) return res;
  return {
    ok: true,
    pos: [tr, tc],
    mark: wantMark,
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
      marks: cloneGrid(prev),
      history: state.history.slice(0, -1),
    },
  };
}

export function restartCurrentPuzzle(state) {
  return {
    ...state,
    marks: Array.from({ length: state.size }, () => Array(state.size).fill(UNMARKED)),
    history: [],
    status: 'playing',
    hintsUsed: 0,
    moves: 0,
  };
}
