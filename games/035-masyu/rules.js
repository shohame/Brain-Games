import { createRng } from '../../shared/js/rng.js';

export const NONE = 0;
export const WHITE = 1;
export const BLACK = 2;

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

function readEdge(hEdges, vEdges, ref) {
  if (!ref) return 0;
  return ref[0] === 'h' ? hEdges[ref[1]][ref[2]] : vEdges[ref[1]][ref[2]];
}

function writeEdge(hEdges, vEdges, ref, val) {
  if (ref[0] === 'h') hEdges[ref[1]][ref[2]] = val;
  else vEdges[ref[1]][ref[2]] = val;
}

function cellEdgeState(size, hEdges, vEdges, r, c) {
  const U = r > 0 && vEdges[r - 1][c] === LINE;
  const D = r < size - 1 && vEdges[r][c] === LINE;
  const L = c > 0 && hEdges[r][c - 1] === LINE;
  const R = c < size - 1 && hEdges[r][c] === LINE;
  const deg = (U ? 1 : 0) + (D ? 1 : 0) + (L ? 1 : 0) + (R ? 1 : 0);
  const straightH = L && R && !U && !D;
  const straightV = U && D && !L && !R;
  const turn = deg === 2 && (U || D) && (L || R);
  return { U, D, L, R, deg, straightH, straightV, straight: straightH || straightV, turn };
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
    return { singleLoop: false, branchCells, edgeCount };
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
    edgeCount,
  };
}

export function evaluateBoard(pearls, hEdges, vEdges) {
  const size = pearls.length;
  const satisfiedPearls = new Set();
  const errorPearls = new Set();
  let totalPearls = 0;

  for (let r = 0; r < size; r += 1) {
    for (let c = 0; c < size; c += 1) {
      const p = pearls[r][c];
      if (p === NONE) continue;
      totalPearls += 1;
      const key = `${r},${c}`;
      const st = cellEdgeState(size, hEdges, vEdges, r, c);

      if (st.deg > 2) {
        errorPearls.add(key);
        continue;
      }

      if (p === WHITE) {
        if (st.turn) {
          errorPearls.add(key);
          continue;
        }
        if (st.straightH) {
          const left = cellEdgeState(size, hEdges, vEdges, r, c - 1);
          const right = cellEdgeState(size, hEdges, vEdges, r, c + 1);
          if (left.straightH && right.straightH) {
            errorPearls.add(key);
          } else if (left.deg === 2 && right.deg === 2 && (left.turn || right.turn)) {
            satisfiedPearls.add(key);
          }
        } else if (st.straightV) {
          const up = cellEdgeState(size, hEdges, vEdges, r - 1, c);
          const down = cellEdgeState(size, hEdges, vEdges, r + 1, c);
          if (up.straightV && down.straightV) {
            errorPearls.add(key);
          } else if (up.deg === 2 && down.deg === 2 && (up.turn || down.turn)) {
            satisfiedPearls.add(key);
          }
        }
      } else if (p === BLACK) {
        if (st.straight) {
          errorPearls.add(key);
          continue;
        }
        // Check any active outgoing arm for premature turn or hitting wall
        const activeDirs = [];
        if (st.U) activeDirs.push([-1, 0]);
        if (st.D) activeDirs.push([1, 0]);
        if (st.L) activeDirs.push([0, -1]);
        if (st.R) activeDirs.push([0, 1]);

        let badArm = false;
        let allArmsStraight2 = st.turn;
        for (const [dr, dc] of activeDirs) {
          const nr = r + dr;
          const nc = c + dc;
          const nextRef = getEdgeRef(size, nr, nc, dr, dc);
          const nSt = cellEdgeState(size, hEdges, vEdges, nr, nc);
          if (!nextRef) {
            badArm = true;
            allArmsStraight2 = false;
          } else if (nSt.turn || nSt.deg > 2) {
            badArm = true;
            allArmsStraight2 = false;
          } else if (readEdge(hEdges, vEdges, nextRef) !== LINE || nSt.deg !== 2) {
            allArmsStraight2 = false;
          }
        }

        if (badArm) errorPearls.add(key);
        else if (allArmsStraight2) satisfiedPearls.add(key);
      }
    }
  }

  const loopInfo = checkSingleClosedLoop(size, hEdges, vEdges);
  const solved =
    loopInfo.singleLoop &&
    loopInfo.branchCells.size === 0 &&
    errorPearls.size === 0 &&
    satisfiedPearls.size === totalPearls;

  return {
    satisfiedPearls,
    errorPearls,
    totalPearls,
    singleLoop: loopInfo.singleLoop,
    branchCells: loopInfo.branchCells,
    solved,
  };
}

// Exact Masyu solver: edge state -1 unknown, 0 off, 1 on
export function findSolutions(pearls, limit = 2) {
  const size = pearls.length;
  const found = [];

  const pearlCoords = [];
  for (let r = 0; r < size; r += 1) {
    for (let c = 0; c < size; c += 1) {
      if (pearls[r][c] !== NONE) pearlCoords.push([r, c, pearls[r][c]]);
    }
  }

  function setE(h, v, ref, val) {
    if (!ref) return val === 0;
    const cur = readEdge(h, v, ref);
    if (cur === val) return true;
    if (cur !== -1) return false;
    writeEdge(h, v, ref, val);
    return true;
  }

  function getE(h, v, ref) {
    if (!ref) return 0;
    return readEdge(h, v, ref);
  }

  function hasInvalidClosedLoop(h, v) {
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
      for (const [r, c] of pearlCoords) {
        if (!adj.has(`${r},${c}`)) return true;
      }
    }
    return false;
  }

  function propagate(h, v) {
    let changed = true;
    while (changed) {
      changed = false;

      // 1. Cell degree rules (0 or 2; pearls must be 2)
      for (let r = 0; r < size; r += 1) {
        for (let c = 0; c < size; c += 1) {
          const refs = [];
          for (const [dr, dc] of ORTHO_DIRS) {
            const ref = getEdgeRef(size, r, c, dr, dc);
            if (ref) refs.push(ref);
          }
          let on = 0;
          const unk = [];
          for (const ref of refs) {
            const val = getE(h, v, ref);
            if (val === 1) on += 1;
            else if (val === -1) unk.push(ref);
          }
          const isPearl = pearls[r][c] !== NONE;
          if (on > 2) return false;
          if (isPearl && on + unk.length < 2) return false;
          if (on === 1 && unk.length === 0) return false;

          if (on === 2 && unk.length > 0) {
            for (const ref of unk) {
              if (!setE(h, v, ref, 0)) return false;
            }
            changed = true;
          } else if (on === 1 && unk.length === 1) {
            if (!setE(h, v, unk[0], 1)) return false;
            changed = true;
          } else if (!isPearl && on === 0 && unk.length === 1) {
            if (!setE(h, v, unk[0], 0)) return false;
            changed = true;
          } else if (isPearl && on + unk.length === 2 && unk.length > 0) {
            for (const ref of unk) {
              if (!setE(h, v, ref, 1)) return false;
            }
            changed = true;
          }
        }
      }

      // 2. Pearl-specific Masyu rules
      for (const [r, c, type] of pearlCoords) {
        const refU = getEdgeRef(size, r, c, -1, 0);
        const refD = getEdgeRef(size, r, c, 1, 0);
        const refL = getEdgeRef(size, r, c, 0, -1);
        const refR = getEdgeRef(size, r, c, 0, 1);

        const u = getE(h, v, refU);
        const d = getE(h, v, refD);
        const l = getE(h, v, refL);
        const rt = getE(h, v, refR);

        if (type === WHITE) {
          // Straight through: either (U=1,D=1,L=0,R=0) or (L=1,R=1,U=0,D=0)
          const canV = u !== 0 && d !== 0 && l !== 1 && rt !== 1;
          const canH = l !== 0 && rt !== 0 && u !== 1 && d !== 1;
          if (!canV && !canH) return false;

          if (canV && !canH) {
            if (u === -1 || d === -1 || l === -1 || rt === -1) changed = true;
            if (!setE(h, v, refU, 1) || !setE(h, v, refD, 1) || !setE(h, v, refL, 0) || !setE(h, v, refR, 0)) {
              return false;
            }
          } else if (canH && !canV) {
            if (u === -1 || d === -1 || l === -1 || rt === -1) changed = true;
            if (!setE(h, v, refL, 1) || !setE(h, v, refR, 1) || !setE(h, v, refU, 0) || !setE(h, v, refD, 0)) {
              return false;
            }
          }

          // Adjacent turn requirement along the active straight axis
          if (getE(h, v, refU) === 1 && getE(h, v, refD) === 1) {
            const extU = getEdgeRef(size, r - 1, c, -1, 0);
            const extD = getEdgeRef(size, r + 1, c, 1, 0);
            const eU = getE(h, v, extU);
            const eD = getE(h, v, extD);
            if (eU === 1 && eD === 1) return false;
            if (eU === 1 && eD === -1) {
              if (!setE(h, v, extD, 0)) return false;
              changed = true;
            } else if (eD === 1 && eU === -1) {
              if (!setE(h, v, extU, 0)) return false;
              changed = true;
            }
          } else if (getE(h, v, refL) === 1 && getE(h, v, refR) === 1) {
            const extL = getEdgeRef(size, r, c - 1, 0, -1);
            const extR = getEdgeRef(size, r, c + 1, 0, 1);
            const eL = getE(h, v, extL);
            const eR = getE(h, v, extR);
            if (eL === 1 && eR === 1) return false;
            if (eL === 1 && eR === -1) {
              if (!setE(h, v, extR, 0)) return false;
              changed = true;
            } else if (eR === 1 && eL === -1) {
              if (!setE(h, v, extL, 0)) return false;
              changed = true;
            }
          }
        } else if (type === BLACK) {
          // Each leg leaving a black pearl must extend 2 straight segments!
          const dirInfo = [
            [refU, getEdgeRef(size, r - 1, c, -1, 0)],
            [refD, getEdgeRef(size, r + 1, c, 1, 0)],
            [refL, getEdgeRef(size, r, c - 1, 0, -1)],
            [refR, getEdgeRef(size, r, c + 1, 0, 1)],
          ];

          for (const [e1, e2] of dirInfo) {
            const v1 = getE(h, v, e1);
            const v2 = getE(h, v, e2);
            if (v1 === 1 && v2 !== 1) {
              if (!setE(h, v, e2, 1)) return false;
              changed = true;
            } else if (v2 === 0 && v1 === -1) {
              if (!setE(h, v, e1, 0)) return false;
              changed = true;
            }
          }

          // Must turn: exactly 1 of {U, D} is 1, and exactly 1 of {L, R} is 1
          for (const [ea, eb] of [
            [refU, refD],
            [refL, refR],
          ]) {
            const va = getE(h, v, ea);
            const vb = getE(h, v, eb);
            if ((va === 1 && vb === 1) || (va === 0 && vb === 0)) return false;
            if (va === 1 && vb === -1) {
              if (!setE(h, v, eb, 0)) return false;
              changed = true;
            } else if (vb === 1 && va === -1) {
              if (!setE(h, v, ea, 0)) return false;
              changed = true;
            } else if (va === 0 && vb === -1) {
              if (!setE(h, v, eb, 1)) return false;
              changed = true;
            } else if (vb === 0 && va === -1) {
              if (!setE(h, v, ea, 1)) return false;
              changed = true;
            }
          }
        }
      }
    }

    if (hasInvalidClosedLoop(h, v)) return false;
    return true;
  }

  function dfs(h, v) {
    if (found.length >= limit) return;
    const hw = clone2D(h);
    const vw = clone2D(v);
    if (!propagate(hw, vw)) return;

    // Pick an unknown edge near a pearl or active endpoint first
    let pick = null;
    for (const [r, c] of pearlCoords) {
      for (const [dr, dc] of ORTHO_DIRS) {
        const ref = getEdgeRef(size, r, c, dr, dc);
        if (ref && getE(hw, vw, ref) === -1) {
          pick = ref;
          break;
        }
      }
      if (pick) break;
    }
    if (!pick) {
      for (let r = 0; r < size && !pick; r += 1) {
        for (let c = 0; c < size && !pick; c += 1) {
          let on = 0;
          let unkRef = null;
          for (const [dr, dc] of ORTHO_DIRS) {
            const ref = getEdgeRef(size, r, c, dr, dc);
            if (!ref) continue;
            const val = getE(hw, vw, ref);
            if (val === 1) on += 1;
            else if (val === -1 && !unkRef) unkRef = ref;
          }
          if (on === 1 && unkRef) pick = unkRef;
        }
      }
    }
    if (!pick) {
      for (let r = 0; r < size && !pick; r += 1) {
        for (let c = 0; c < size - 1; c += 1) {
          if (hw[r][c] === -1) {
            pick = ['h', r, c];
            break;
          }
        }
      }
    }
    if (!pick) {
      for (let r = 0; r < size - 1 && !pick; r += 1) {
        for (let c = 0; c < size; c += 1) {
          if (vw[r][c] === -1) {
            pick = ['v', r, c];
            break;
          }
        }
      }
    }

    if (!pick) {
      if (evaluateBoard(pearls, hw, vw).solved) {
        found.push({ hEdges: hw, vEdges: vw });
      }
      return;
    }

    writeEdge(hw, vw, pick, 1);
    dfs(hw, vw);
    if (found.length >= limit) return;
    writeEdge(hw, vw, pick, 0);
    dfs(hw, vw);
  }

  dfs(emptyH(size, -1), emptyV(size, -1));
  return found;
}

export function countSolutions(pearls, limit = 2) {
  return findSolutions(pearls, limit).length;
}

function extractBoundaryFromInside(size, inside) {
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

// Build a rich full-board simple closed loop on the N×N cell grid by starting with a full
// (N-1)×(N-1) dual face grid and carving boundary notches while keeping a single closed boundary loop.
// High board coverage eliminates dead margins where unpearled detour ambiguities hide!
function buildCellLoop(size, rng) {
  const fSize = size - 1;
  const inside = Array.from({ length: fSize }, () => Array(fSize).fill(true));
  let faceCount = fSize * fSize;

  const targetFaces = Math.max(
    3,
    Math.floor(fSize * fSize * (0.58 + rng.next() * 0.2)),
  );
  let guard = 0;
  while (faceCount > targetFaces && guard < 350) {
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
    const { hEdges, vEdges } = extractBoundaryFromInside(size, inside);
    if (!checkSingleClosedLoop(size, hEdges, vEdges).singleLoop) {
      inside[r][c] = true;
      continue;
    }
    faceCount -= 1;
  }

  return { inside, ...extractBoundaryFromInside(size, inside) };
}

function extractCandidatePearls(size, hEdges, vEdges) {
  const pearls = Array.from({ length: size }, () => Array(size).fill(NONE));

  for (let r = 0; r < size; r += 1) {
    for (let c = 0; c < size; c += 1) {
      const st = cellEdgeState(size, hEdges, vEdges, r, c);
      if (st.deg !== 2) continue;

      if (st.straightH) {
        const left = cellEdgeState(size, hEdges, vEdges, r, c - 1);
        const right = cellEdgeState(size, hEdges, vEdges, r, c + 1);
        if (left.turn || right.turn) pearls[r][c] = WHITE;
      } else if (st.straightV) {
        const up = cellEdgeState(size, hEdges, vEdges, r - 1, c);
        const down = cellEdgeState(size, hEdges, vEdges, r + 1, c);
        if (up.turn || down.turn) pearls[r][c] = WHITE;
      } else if (st.turn) {
        const dirs = [];
        if (st.U) dirs.push([-1, 0]);
        if (st.D) dirs.push([1, 0]);
        if (st.L) dirs.push([0, -1]);
        if (st.R) dirs.push([0, 1]);
        let bothStraight = true;
        for (const [dr, dc] of dirs) {
          const nextRef = getEdgeRef(size, r + dr, c + dc, dr, dc);
          if (!nextRef || readEdge(hEdges, vEdges, nextRef) !== LINE) {
            bothStraight = false;
            break;
          }
        }
        if (bothStraight) pearls[r][c] = BLACK;
      }
    }
  }

  return pearls;
}

export function generatePuzzle(difficulty = 'easy', rng = createRng(1)) {
  const diff = VALID_DIFFICULTIES.includes(difficulty) ? difficulty : 'easy';
  const size = DIFFICULTY_SIZE[diff];
  const fSize = size - 1;

  for (let attempt = 0; attempt < 250; attempt += 1) {
    const built = buildCellLoop(size, rng);
    const inside = built.inside;
    let solution = { hEdges: built.hEdges, vEdges: built.vEdges };
    let pearls = extractCandidatePearls(size, solution.hEdges, solution.vEdges);

    // Repair local detour ambiguities by flipping a face bordering a differing edge between two solutions
    let sols = findSolutions(pearls, 2);
    for (let repair = 0; sols.length === 2 && repair < 8; repair += 1) {
      const diffFaces = new Set();
      for (let r = 0; r < size; r += 1) {
        for (let c = 0; c < size - 1; c += 1) {
          if (sols[0].hEdges[r][c] !== sols[1].hEdges[r][c]) {
            if (r > 0) diffFaces.add(`${r - 1},${c}`);
            if (r < fSize) diffFaces.add(`${r},${c}`);
          }
        }
      }
      for (let r = 0; r < size - 1; r += 1) {
        for (let c = 0; c < size; c += 1) {
          if (sols[0].vEdges[r][c] !== sols[1].vEdges[r][c]) {
            if (c > 0) diffFaces.add(`${r},${c - 1}`);
            if (c < fSize) diffFaces.add(`${r},${c}`);
          }
        }
      }

      let flipped = false;
      for (const key of rng.shuffle([...diffFaces])) {
        const [fr, fc] = key.split(',').map(Number);
        inside[fr][fc] = !inside[fr][fc];
        const nextSol = extractBoundaryFromInside(size, inside);
        if (checkSingleClosedLoop(size, nextSol.hEdges, nextSol.vEdges).singleLoop) {
          solution = nextSol;
          pearls = extractCandidatePearls(size, solution.hEdges, solution.vEdges);
          flipped = true;
          break;
        }
        inside[fr][fc] = !inside[fr][fc];
      }
      if (!flipped) break;
      sols = findSolutions(pearls, 2);
    }

    if (sols.length !== 1) continue;

    // Ensure puzzle has both white and black pearls for authentic Masyu gameplay
    let whites = 0;
    let blacks = 0;
    const coords = [];
    for (let r = 0; r < size; r += 1) {
      for (let c = 0; c < size; c += 1) {
        if (pearls[r][c] === WHITE) {
          whites += 1;
          coords.push([r, c]);
        } else if (pearls[r][c] === BLACK) {
          blacks += 1;
          coords.push([r, c]);
        }
      }
    }
    if (whites < 2 || blacks < 1) continue;

    // Prune redundant pearls while preserving uniqueness and keeping >= 1 black + >= 2 white pearls
    const maxPruneFraction = diff === 'easy' ? 0.35 : diff === 'medium' ? 0.65 : 0.85;
    const maxPrune = Math.floor(coords.length * maxPruneFraction);
    let pruned = 0;

    for (const [r, c] of rng.shuffle(coords)) {
      if (pruned >= maxPrune) break;
      const backup = pearls[r][c];
      if (backup === WHITE && whites <= 2) continue;
      if (backup === BLACK && blacks <= 1) continue;
      pearls[r][c] = NONE;
      if (countSolutions(pearls, 2) === 1) {
        pruned += 1;
        if (backup === WHITE) whites -= 1;
        else blacks -= 1;
      } else {
        pearls[r][c] = backup;
      }
    }

    return { difficulty: diff, size, pearls, solution };
  }

  throw new Error(`Failed to generate unique Masyu puzzle for difficulty: ${diff}`);
}

export function createStateFromPuzzle(puzzle, options = {}) {
  const size = puzzle.pearls.length;
  const difficulty = VALID_DIFFICULTIES.includes(options.difficulty)
    ? options.difficulty
    : puzzle.difficulty || 'easy';
  const hEdges = options.hEdges ? clone2D(options.hEdges) : emptyH(size, BLANK);
  const vEdges = options.vEdges ? clone2D(options.vEdges) : emptyV(size, BLANK);
  const check = evaluateBoard(puzzle.pearls, hEdges, vEdges);

  return {
    difficulty,
    size,
    seed: options.seed ?? 'custom',
    pearls: clone2D(puzzle.pearls),
    hEdges,
    vEdges,
    solution: {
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
  const seed = options.seed ?? `masyu-${difficulty}-1`;
  const puzzle = generatePuzzle(difficulty, createRng(seed));
  return createStateFromPuzzle(puzzle, { difficulty, seed });
}

export function setEdgeState(state, type, r, c, value) {
  if (!state || state.status !== 'playing') {
    return { ok: false, state, reason: 'game_over' };
  }
  if (![BLANK, LINE, CROSS].includes(value)) {
    return { ok: false, state, reason: 'invalid_value' };
  }
  if (type === 'h') {
    if (r < 0 || r >= state.size || c < 0 || c >= state.size - 1) {
      return { ok: false, state, reason: 'out_of_bounds' };
    }
    if (state.hEdges[r][c] === value) return { ok: true, state };
  } else if (type === 'v') {
    if (r < 0 || r >= state.size - 1 || c < 0 || c >= state.size) {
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

  const check = evaluateBoard(state.pearls, nextH, nextV);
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

export function applyHint(state) {
  if (!state || state.status !== 'playing') {
    return { ok: false, state, reason: 'game_over' };
  }

  // First remove any wrongly placed line, then draw a missing solution segment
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
