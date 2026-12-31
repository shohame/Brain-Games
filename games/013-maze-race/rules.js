import { createRng } from '../../shared/js/rng.js';

export const BOARD_SIZE = 9;
export const WALL_GRID = 8;
export const INITIAL_WALLS = 10;
export const VALID_MODES = Object.freeze(['computer', 'local-two-player']);
export const VALID_DIFFICULTIES = Object.freeze(['easy', 'medium', 'hard']);

const ORTHO_DIRS = Object.freeze([
  [-1, 0],
  [1, 0],
  [0, -1],
  [0, 1],
]);

export function otherPlayer(player) {
  return player === 'P1' ? 'P2' : 'P1';
}

export function goalRowFor(player) {
  return player === 'P1' ? 0 : BOARD_SIZE - 1;
}

function inCellBounds(r, c) {
  return Number.isInteger(r) && Number.isInteger(c) && r >= 0 && r < BOARD_SIZE && c >= 0 && c < BOARD_SIZE;
}

function inWallBounds(r, c) {
  return Number.isInteger(r) && Number.isInteger(c) && r >= 0 && r < WALL_GRID && c >= 0 && c < WALL_GRID;
}

function clone2D(grid) {
  return grid.map((row) => row.slice());
}

export function createInitialState(options = {}) {
  const mode = VALID_MODES.includes(options.mode) ? options.mode : 'computer';
  const difficulty = VALID_DIFFICULTIES.includes(options.difficulty) ? options.difficulty : 'medium';
  const startingPlayer = options.startingPlayer === 'P2' ? 'P2' : 'P1';
  const humanSymbol = options.humanSymbol === 'P2' ? 'P2' : 'P1';

  return {
    pawns: {
      P1: [BOARD_SIZE - 1, 4],
      P2: [0, 4],
    },
    wallsLeft: {
      P1: INITIAL_WALLS,
      P2: INITIAL_WALLS,
    },
    hWalls: Array.from({ length: WALL_GRID }, () => Array(WALL_GRID).fill(false)),
    vWalls: Array.from({ length: WALL_GRID }, () => Array(WALL_GRID).fill(false)),
    currentPlayer: startingPlayer,
    status: 'playing',
    winner: null,
    lastAction: null,
    moveCount: 0,
    mode,
    difficulty,
    humanSymbol,
  };
}

/**
 * Checks whether a placed wall separates orthogonal neighbors (r1, c1) and (r2, c2).
 */
export function isEdgeBlocked(hWalls, vWalls, r1, c1, r2, c2) {
  if (!inCellBounds(r1, c1) || !inCellBounds(r2, c2)) return true;
  const dr = r2 - r1;
  const dc = c2 - c1;
  if (Math.abs(dr) + Math.abs(dc) !== 1) return true;

  if (dr !== 0) {
    // Vertical step between topRow and topRow + 1 along column c1
    const topRow = Math.min(r1, r2);
    const leftBlock = c1 < WALL_GRID && hWalls[topRow][c1];
    const rightBlock = c1 > 0 && hWalls[topRow][c1 - 1];
    return Boolean(leftBlock || rightBlock);
  }

  // Horizontal step between leftCol and leftCol + 1 along row r1
  const leftCol = Math.min(c1, c2);
  const topBlock = r1 < WALL_GRID && vWalls[r1][leftCol];
  const bottomBlock = r1 > 0 && vWalls[r1 - 1][leftCol];
  return Boolean(topBlock || bottomBlock);
}

/**
 * Exact BFS returning shortest distance from startPos to any cell in goalRow, or Infinity if blocked.
 */
export function shortestPathDistance(hWalls, vWalls, startPos, goalRow) {
  const [sr, sc] = startPos;
  if (sr === goalRow) return 0;

  const visited = Array.from({ length: BOARD_SIZE }, () => Array(BOARD_SIZE).fill(false));
  visited[sr][sc] = true;
  const queue = [[sr, sc, 0]];
  let head = 0;

  while (head < queue.length) {
    const [r, c, d] = queue[head++];
    for (const [dr, dc] of ORTHO_DIRS) {
      const nr = r + dr;
      const nc = c + dc;
      if (!inCellBounds(nr, nc) || visited[nr][nc]) continue;
      if (isEdgeBlocked(hWalls, vWalls, r, c, nr, nc)) continue;
      if (nr === goalRow) return d + 1;
      visited[nr][nc] = true;
      queue.push([nr, nc, d + 1]);
    }
  }
  return Infinity;
}

export function getLegalPawnMoves(state, player = state.currentPlayer) {
  if (!state || state.status !== 'playing') return [];
  const [r, c] = state.pawns[player];
  const [or, oc] = state.pawns[otherPlayer(player)];
  const moves = [];
  const seen = new Set();

  const addMove = (nr, nc) => {
    const key = `${nr},${nc}`;
    if (!seen.has(key)) {
      seen.add(key);
      moves.push([nr, nc]);
    }
  };

  for (const [dr, dc] of ORTHO_DIRS) {
    const nr = r + dr;
    const nc = c + dc;
    if (!inCellBounds(nr, nc)) continue;
    if (isEdgeBlocked(state.hWalls, state.vWalls, r, c, nr, nc)) continue;

    if (nr === or && nc === oc) {
      // Opponent occupies adjacent square: try straight jump first
      const jr = nr + dr;
      const jc = nc + dc;
      if (inCellBounds(jr, jc) && !isEdgeBlocked(state.hWalls, state.vWalls, nr, nc, jr, jc)) {
        addMove(jr, jc);
      } else {
        // Straight jump blocked -> diagonal sidesteps from opponent square
        const sideDirs = dr !== 0 ? [[0, -1], [0, 1]] : [[-1, 0], [1, 0]];
        for (const [sdr, sdc] of sideDirs) {
          const sr = nr + sdr;
          const sc = nc + sdc;
          if (inCellBounds(sr, sc) && !isEdgeBlocked(state.hWalls, state.vWalls, nr, nc, sr, sc)) {
            addMove(sr, sc);
          }
        }
      }
    } else {
      addMove(nr, nc);
    }
  }

  return moves;
}

export function canPlaceWall(state, orientation, r, c, player = state.currentPlayer) {
  if (!state || state.status !== 'playing') return { ok: false, reason: 'game_over' };
  if (orientation !== 'h' && orientation !== 'v') return { ok: false, reason: 'invalid_orientation' };
  if (!inWallBounds(r, c)) return { ok: false, reason: 'out_of_bounds' };
  if (state.wallsLeft[player] <= 0) return { ok: false, reason: 'no_walls_left' };

  if (orientation === 'h') {
    if (
      state.hWalls[r][c] ||
      state.vWalls[r][c] ||
      (c > 0 && state.hWalls[r][c - 1]) ||
      (c < WALL_GRID - 1 && state.hWalls[r][c + 1])
    ) {
      return { ok: false, reason: 'wall_collision' };
    }
  } else {
    if (
      state.vWalls[r][c] ||
      state.hWalls[r][c] ||
      (r > 0 && state.vWalls[r - 1][c]) ||
      (r < WALL_GRID - 1 && state.vWalls[r + 1][c])
    ) {
      return { ok: false, reason: 'wall_collision' };
    }
  }

  const nextH = orientation === 'h' ? clone2D(state.hWalls) : state.hWalls;
  const nextV = orientation === 'v' ? clone2D(state.vWalls) : state.vWalls;
  if (orientation === 'h') nextH[r][c] = true;
  else nextV[r][c] = true;

  const d1 = shortestPathDistance(nextH, nextV, state.pawns.P1, goalRowFor('P1'));
  if (!Number.isFinite(d1)) return { ok: false, reason: 'blocks_path' };
  const d2 = shortestPathDistance(nextH, nextV, state.pawns.P2, goalRowFor('P2'));
  if (!Number.isFinite(d2)) return { ok: false, reason: 'blocks_path' };

  return { ok: true, nextH, nextV };
}

export function applyAction(state, action) {
  if (!state || state.status !== 'playing') {
    return { ok: false, state, reason: 'game_over' };
  }
  if (!action || typeof action !== 'object') {
    return { ok: false, state, reason: 'invalid_action' };
  }

  const player = state.currentPlayer;

  if (action.type === 'move') {
    if (!Array.isArray(action.to) || action.to.length !== 2) {
      return { ok: false, state, reason: 'invalid_coordinates' };
    }
    const [tr, tc] = action.to;
    const legal = getLegalPawnMoves(state, player);
    if (!legal.some(([lr, lc]) => lr === tr && lc === tc)) {
      return { ok: false, state, reason: 'illegal_move' };
    }

    const nextPawns = {
      P1: [...state.pawns.P1],
      P2: [...state.pawns.P2],
      [player]: [tr, tc],
    };
    const won = tr === goalRowFor(player);
    const lastAction = { type: 'move', player, to: [tr, tc] };

    return {
      ok: true,
      action: lastAction,
      state: {
        ...state,
        pawns: nextPawns,
        currentPlayer: won ? player : otherPlayer(player),
        status: won ? 'won' : 'playing',
        winner: won ? player : null,
        lastAction,
        moveCount: state.moveCount + 1,
      },
    };
  }

  if (action.type === 'wall') {
    const check = canPlaceWall(state, action.orientation, action.row, action.col, player);
    if (!check.ok) {
      return { ok: false, state, reason: check.reason };
    }
    const nextWallsLeft = {
      ...state.wallsLeft,
      [player]: state.wallsLeft[player] - 1,
    };
    const lastAction = {
      type: 'wall',
      player,
      orientation: action.orientation,
      row: action.row,
      col: action.col,
    };

    return {
      ok: true,
      action: lastAction,
      state: {
        ...state,
        hWalls: action.orientation === 'h' ? check.nextH : clone2D(state.hWalls),
        vWalls: action.orientation === 'v' ? check.nextV : clone2D(state.vWalls),
        wallsLeft: nextWallsLeft,
        currentPlayer: otherPlayer(player),
        lastAction,
        moveCount: state.moveCount + 1,
      },
    };
  }

  return { ok: false, state, reason: 'invalid_action' };
}

export function chooseAiAction(state, rng = createRng(1)) {
  if (!state || state.status !== 'playing') return null;

  const ai = state.currentPlayer;
  const opp = otherPlayer(ai);
  const aiGoal = goalRowFor(ai);
  const oppGoal = goalRowFor(opp);
  const pawnMoves = getLegalPawnMoves(state, ai);

  // Immediate win check
  for (const [r, c] of pawnMoves) {
    if (r === aiGoal) {
      return { type: 'move', to: [r, c] };
    }
  }

  const baseAiDist = shortestPathDistance(state.hWalls, state.vWalls, state.pawns[ai], aiGoal);
  const baseOppDist = shortestPathDistance(state.hWalls, state.vWalls, state.pawns[opp], oppGoal);

  // Score all pawn moves
  const moveOptions = pawnMoves.map(([r, c]) => {
    const d = shortestPathDistance(state.hWalls, state.vWalls, [r, c], aiGoal);
    const centerTie = 0.05 * (4 - Math.abs(c - 4));
    return {
      action: { type: 'move', to: [r, c] },
      score: (baseOppDist - d) * 10 + centerTie,
    };
  });

  if (state.difficulty === 'easy') {
    moveOptions.sort((a, b) => b.score - a.score);
    if (state.wallsLeft[ai] > 0 && rng.next() < 0.25) {
      const [or, oc] = state.pawns[opp];
      const nearWalls = [];
      for (let r = Math.max(0, or - 1); r <= Math.min(WALL_GRID - 1, or + 1); r += 1) {
        for (let c = Math.max(0, oc - 1); c <= Math.min(WALL_GRID - 1, oc + 1); c += 1) {
          for (const orientation of ['h', 'v']) {
            if (canPlaceWall(state, orientation, r, c, ai).ok) {
              nearWalls.push({ type: 'wall', orientation, row: r, col: c });
            }
          }
        }
      }
      if (nearWalls.length > 0) return rng.pick(nearWalls);
    }
    const pool = moveOptions.slice(0, Math.min(2, moveOptions.length));
    return rng.pick(pool).action;
  }

  // Medium & Hard: evaluate pawn moves + high-impact walls near opponent & own pawn
  const allOptions = [...moveOptions];

  if (state.wallsLeft[ai] > 0) {
    const [or, oc] = state.pawns[opp];
    const [ar, ac] = state.pawns[ai];
    const radius = state.difficulty === 'hard' ? 2 : 1;
    const seenWalls = new Set();

    const considerAround = (cr, cc) => {
      for (let r = Math.max(0, cr - radius); r <= Math.min(WALL_GRID - 1, cr + radius); r += 1) {
        for (let c = Math.max(0, cc - radius); c <= Math.min(WALL_GRID - 1, cc + radius); c += 1) {
          for (const orientation of ['h', 'v']) {
            const key = `${orientation}-${r}-${c}`;
            if (seenWalls.has(key)) continue;
            seenWalls.add(key);
            const check = canPlaceWall(state, orientation, r, c, ai);
            if (!check.ok) continue;
            const nextAiDist = shortestPathDistance(check.nextH, check.nextV, state.pawns[ai], aiGoal);
            const nextOppDist = shortestPathDistance(check.nextH, check.nextV, state.pawns[opp], oppGoal);
            const gain = (nextOppDist - baseOppDist) - (nextAiDist - baseAiDist);
            // Require meaningful net gain so AI conserves walls
            if (gain >= 1) {
              const wallCost = state.difficulty === 'hard' ? 5 : 7;
              allOptions.push({
                action: { type: 'wall', orientation, row: r, col: c },
                score: (nextOppDist - nextAiDist) * 10 - wallCost,
              });
            }
          }
        }
      }
    };

    considerAround(or, oc);
    if (state.difficulty === 'hard') considerAround(ar, ac);
  }

  allOptions.sort((a, b) => b.score - a.score);
  const topScore = allOptions[0].score;
  const best = allOptions.filter((o) => o.score >= topScore - 0.01);
  return rng.pick(best).action;
}
