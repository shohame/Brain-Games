/**
 * Game 044: Tangram — Pure geometric engine & 12 original silhouettes.
 * Zero DOM, timer, or storage dependencies.
 */

export const VALID_DIFFICULTIES = ['easy', 'medium', 'hard'];

const SQRT2 = Math.SQRT2;
const HALF_SQRT2 = Math.SQRT1_2;
const AREA_EPS = 0.03;
const TOTAL_AREA = 16;

/**
 * 7 classic tangram pieces cut from a 4x4 square (total area = 16).
 * Local vertices are centered at each piece's centroid in CCW order (math Y-up / SVG Y-down consistent).
 * In SVG Y-down coordinates, positive angle rotates clockwise.
 */
export const PIECE_DEFS = [
  {
    id: 'LT1',
    kind: 'LT',
    area: 4,
    flippable: false,
    color: '#ef476f',
    // Uncentered: (0,0), (4,0), (2,2) -> centroid (2, 2/3)
    localVertices: [
      [-2, -2 / 3],
      [2, -2 / 3],
      [0, 4 / 3],
    ],
  },
  {
    id: 'LT2',
    kind: 'LT',
    area: 4,
    flippable: false,
    color: '#f77f00',
    localVertices: [
      [-2, -2 / 3],
      [2, -2 / 3],
      [0, 4 / 3],
    ],
  },
  {
    id: 'MT',
    kind: 'MT',
    area: 2,
    flippable: false,
    color: '#fcbf49',
    // Uncentered: (0,0), (2,0), (0,2) -> centroid (2/3, 2/3)
    localVertices: [
      [-2 / 3, -2 / 3],
      [4 / 3, -2 / 3],
      [-2 / 3, 4 / 3],
    ],
  },
  {
    id: 'ST1',
    kind: 'ST',
    area: 1,
    flippable: false,
    color: '#06d6a0',
    // Uncentered: (0,0), (2,0), (1,1) -> centroid (1, 1/3)
    localVertices: [
      [-1, -1 / 3],
      [1, -1 / 3],
      [0, 2 / 3],
    ],
  },
  {
    id: 'ST2',
    kind: 'ST',
    area: 1,
    flippable: false,
    color: '#118ab2',
    localVertices: [
      [-1, -1 / 3],
      [1, -1 / 3],
      [0, 2 / 3],
    ],
  },
  {
    id: 'SQ',
    kind: 'SQ',
    area: 2,
    flippable: false,
    color: '#7b2cbf',
    // Diamond of side sqrt(2): (0,-1), (1,0), (0,1), (-1,0) -> centroid (0,0)
    localVertices: [
      [0, -1],
      [1, 0],
      [0, 1],
      [-1, 0],
    ],
  },
  {
    id: 'PG',
    kind: 'PG',
    area: 2,
    flippable: true,
    color: '#4361ee',
    // Parallelogram: (-1.5,-0.5), (0.5,-0.5), (1.5,0.5), (-0.5,0.5) -> centroid (0,0)
    localVertices: [
      [-1.5, -0.5],
      [0.5, -0.5],
      [1.5, 0.5],
      [-0.5, 0.5],
    ],
  },
];

const PIECE_MAP = new Map(PIECE_DEFS.map((p) => [p.id, p]));

/**
 * Rotate a 2D point by `rot * 45deg` clockwise in SVG Y-down coordinates.
 */
function rotatePoint(px, py, rot) {
  const step = ((rot % 8) + 8) % 8;
  const angle = (step * Math.PI) / 4;
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  return [px * c - py * s, px * s + py * c];
}

/**
 * Return the world-space polygon vertices (CCW in Y-down, i.e. positive signed area)
 * for a piece placement `{ id, x, y, rot, flipped }`.
 */
export function getPieceVertices(piece) {
  const def = PIECE_MAP.get(piece.id);
  if (!def) throw new Error(`Unknown piece id: ${piece.id}`);
  const flipped = Boolean(piece.flipped && def.flippable);
  let pts = def.localVertices.map(([lx, ly]) => (flipped ? [lx, -ly] : [lx, ly]));
  if (flipped) {
    // Preserve winding order after reflection
    pts = pts.slice().reverse();
  }
  const rot = ((piece.rot % 8) + 8) % 8;
  return pts.map(([lx, ly]) => {
    const [rx, ry] = rotatePoint(lx, ly, rot);
    return [piece.x + rx, piece.y + ry];
  });
}

/**
 * Compute unsigned area of a simple polygon.
 */
export function polygonArea(poly) {
  if (!poly || poly.length < 3) return 0;
  let sum = 0;
  for (let i = 0; i < poly.length; i += 1) {
    const [x1, y1] = poly[i];
    const [x2, y2] = poly[(i + 1) % poly.length];
    sum += x1 * y2 - x2 * y1;
  }
  return Math.abs(sum) * 0.5;
}

/**
 * Ensure polygon vertices are oriented with positive signed area (shoelace > 0).
 */
function orientPositive(poly) {
  let sum = 0;
  for (let i = 0; i < poly.length; i += 1) {
    const [x1, y1] = poly[i];
    const [x2, y2] = poly[(i + 1) % poly.length];
    sum += x1 * y2 - x2 * y1;
  }
  return sum < 0 ? poly.slice().reverse() : poly;
}

/**
 * Sutherland-Hodgman convex polygon clipping: returns intersection polygon of two convex polygons.
 */
export function clipPolygon(subjectPoly, clipPoly) {
  let output = orientPositive(subjectPoly);
  const clip = orientPositive(clipPoly);

  for (let i = 0; i < clip.length; i += 1) {
    const [ax, ay] = clip[i];
    const [bx, by] = clip[(i + 1) % clip.length];
    const input = output;
    output = [];
    if (input.length === 0) break;

    const ex = bx - ax;
    const ey = by - ay;
    const isInside = ([px, py]) => ex * (py - ay) - ey * (px - ax) >= -1e-9;

    const intersect = ([s1x, s1y], [s2x, s2y]) => {
      const dx = s2x - s1x;
      const dy = s2y - s1y;
      const denom = ex * dy - ey * dx;
      if (Math.abs(denom) < 1e-12) return [s2x, s2y];
      const t = ((ax - s1x) * ey - (ay - s1y) * ex) / -denom;
      return [s1x + t * dx, s1y + t * dy];
    };

    let s = input[input.length - 1];
    for (let j = 0; j < input.length; j += 1) {
      const e = input[j];
      const eIn = isInside(e);
      const sIn = isInside(s);
      if (eIn) {
        if (!sIn) output.push(intersect(s, e));
        output.push(e);
      } else if (sIn) {
        output.push(intersect(s, e));
      }
      s = e;
    }
  }
  return output;
}

/**
 * Helper to place a piece by specifying the exact world position of its vertex 0
 * after rotation (`rot` in 0..7) and optional `flipped`.
 */
function placeV0(id, rot, v0x, v0y, flipped = false) {
  const probe = getPieceVertices({ id, x: 0, y: 0, rot, flipped });
  const [dx, dy] = probe[0];
  return {
    id,
    x: Number((v0x - dx).toFixed(6)),
    y: Number((v0y - dy).toFixed(6)),
    rot: ((rot % 8) + 8) % 8,
    flipped: Boolean(flipped && PIECE_MAP.get(id).flippable),
  };
}

/**
 * Helper to place a piece by specifying the exact world coordinates of its centroid.
 */
function placeCenter(id, rot, cx, cy, flipped = false) {
  return {
    id,
    x: Number(cx.toFixed(6)),
    y: Number(cy.toFixed(6)),
    rot: ((rot % 8) + 8) % 8,
    flipped: Boolean(flipped && PIECE_MAP.get(id).flippable),
  };
}

/**
 * Helper: transforms an array of piece placements by translating (dx, dy) and/or rotating by `dRot * 45deg` around (0,0).
 */
function transformGroup(pieces, dRot, dx, dy) {
  return pieces.map((p) => {
    const [rx, ry] = rotatePoint(p.x, p.y, dRot);
    return {
      id: p.id,
      x: Number((rx + dx).toFixed(6)),
      y: Number((ry + dy).toFixed(6)),
      rot: (((p.rot + dRot) % 8) + 8) % 8,
      flipped: p.flipped,
    };
  });
}

// The 5 small/medium pieces forming the lower-right right-isosceles triangle (4,0)-(4,4)-(0,4) [legs=4, hyp=4*sqrt(2), area=8]:
const FIVE_TRIANGLE = [
  placeV0('MT', 4, 4, 4),                // (4,4), (2,4), (4,2)
  placeV0('ST1', 2, 4, 0),               // (4,0), (4,2), (3,1)
  placeV0('ST2', 4, 3, 3),               // (3,3), (1,3), (2,2)
  placeCenter('SQ', 0, 3, 2),            // (3,1), (4,2), (3,3), (2,2)
  placeCenter('PG', 0, 1.5, 3.5, true),  // (0,4), (1,3), (3,3), (2,4)
];

// The 5 pieces forming a 4x2 rectangle [0..4] x [0..2] (area 8):
// Let's verify:
// - MT: (0,0), (2,0), (0,2) -> placeV0('MT', 0, 0, 0) [area 2]
// - ST1: (2,0), (2,2), (1,1) -> placeV0('ST1', 2, 2, 0) [area 1]
// - ST2: (0,2), (2,2), (1,1) -> placeV0('ST2', 4, 2, 2) [area 1]
//   (Those 3 fill the left 2x2 square [0..2] x [0..2]!)
// - Right 2x2 square [2..4] x [0..2] needs SQ (area 2) + PG (area 2):
//   Wait: SQ is rotated 45deg (side sqrt(2)) so on integer grid it's a diamond!
//   Instead, on 45deg grid (1 unit = sqrt(2)), SQ is 1x1, MT is 2x1 triangle, etc.
//   On the integer grid, FIVE_TRIANGLE has legs 4,4 and hypotenuse 4*sqrt(2),
//   AND we also have:
//   - Diamond-bar (base 4, height 2): LT1 (4) + LT2 (4) = 4x2? No, two LTs on legs make a 4x2 parallelogram OR a 4-leg right triangle!

function createAllPuzzles() {
  const s = SQRT2;

  return [
    // ======================== EASY (4) ========================
    {
      id: 'easy-1',
      difficulty: 'easy',
      nameKey: 'puzzle_easy_1',
      // 1. Classic Square (4x4)
      solution: [
        placeV0('LT1', 0, 0, 0),
        placeV0('LT2', 6, 0, 4),
        ...FIVE_TRIANGLE,
      ],
    },
    {
      id: 'easy-2',
      difficulty: 'easy',
      nameKey: 'puzzle_easy_2',
      // 2. Grand Triangle (legs 4*sqrt(2), hyp 8, height 4):
      // Rotate FIVE_TRIANGLE by 45deg CW (dRot=1) so its legs (4,4) form the sloped sides and hyp (4*sqrt(2))?
      // Even simpler: keep FIVE_TRIANGLE as (4,0)-(4,4)-(0,4) and place LT1 & LT2 to form a big right triangle (0,0)-(8,0)-(0,8)? No, area 32.
      // Right isosceles triangle of area 16 has legs 4*sqrt(2) and hypotenuse 8!
      // Rotate FIVE_TRIANGLE by 45deg CW (dRot=1):
      // (4,0) -> (2s, 2s), (4,4) -> (0, 4s), (0,4) -> (-2s, 2s).
      // Wait: translate by (4, 0) after dRot=3 (135deg CW) so (4,4) is at top (4,0), (4,0) at (4-2s, 2s)?
      // Actually, keep it on pure integer grid!
      // In Grand Triangle (0,4)-(8,4)-(4,0) (base 8, height 4, area 16):
      // Rotate FIVE_TRIANGLE by dRot=5 (225deg CW):
      // Let's check: original FIVE_TRIANGLE has right angle at (4,4), legs of length 4 to (4,0) and (0,4).
      // Its hypotenuse is (4,0)-(0,4) of length 4*sqrt(2).
      // If we rotate FIVE_TRIANGLE by dRot=1 (45deg CW), its right angle is at bottom, legs go up-left and up-right at 45deg!
      // Wait: in Grand Triangle (0,4)-(8,4)-(4,0), the two 45deg sides have length 4*sqrt(2), and base has length 8!
      // Wait: HALF of Grand Triangle is a right triangle with legs 4, 4 (horizontal & vertical) and hyp 4*sqrt(2)!
      // YES!! Left half = (0,4)-(4,4)-(4,0) (exact copy of FIVE_TRIANGLE!!).
      // Right half = (4,4)-(8,4)-(4,0) = LT1 + LT2!
      // Check: LT1 = (4,0)-(4,4)-(6,2) [placeV0('LT1', 2, 4, 0)] -> (4,0),(4,4),(6,2)? Wait rot=2 of (0,0),(4,0),(2,2) is (0,0),(0,4),(-2,2)!
      // So placeV0('LT1', 6, 4, 4) -> (4,4),(4,0),(6,2)!
      // And LT2 = (8,4)-(4,4)-(6,2) -> placeV0('LT2', 4, 8, 4)!
      // Union of LT1 + LT2 = right triangle (4,0)-(4,4)-(8,4)!
      // Union with FIVE_TRIANGLE (0,4)-(4,4)-(4,0) = GRAND TRIANGLE (0,4)-(8,4)-(4,0)!!
      solution: [
        ...FIVE_TRIANGLE,
        placeV0('LT1', 6, 4, 4),
        placeV0('LT2', 4, 8, 4),
      ],
    },
    {
      id: 'easy-3',
      difficulty: 'easy',
      nameKey: 'puzzle_easy_3',
      // 3. House (4x2 pitched roof on top of 4x3? No, area 16:
      // Pitched roof = Grand top triangle (0,2)-(4,0)-(6,2)? No, (0,2)-(6,2)-(3,-1) is area 9.
      // Let's build a super cute House of exact area 16:
      // - Base rectangle [0..4] x [2..5]? Area 12 + roof area 4 = 16!
      //   Roof: LT1 at (0,2)-(4,2)-(2,0) -> placeV0('LT1', 4, 4, 2) [area 4]
      //   Body: [0..4] x [2..5]? No, FIVE_TRIANGLE (8) + LT2 (4) = 12!
      //   Place FIVE_TRIANGLE shifted down by +2: (0,6)-(4,6)-(4,2) [area 8]
      //   Place LT2 on left side: (0,6)-(0,2)-(2,4) -> placeV0('LT2', 6, 0, 6) [area 4]
      //   Together: [0..4] x [2..6] minus (0,2)-(4,2)-(2,4)!
      //   Wait: if roof LT1 is flipped down? No, put LT1 at (0,2)-(4,2)-(2,0) and LT2 at (0,2)-(4,2)-(2,4)!
      //   YES! LT2 fills (0,2)-(4,2)-(2,4) -> placeV0('LT2', 0, 0, 2),
      //   AND FIVE_TRIANGLE fills (0,6)-(4,6)-(4,2) -> wait (0,2)-(0,6)-(2,4) is empty!
      //   Instead, put LT1 as the wide roof: (0,2)-(4,2)-(2,0) [placeV0('LT1', 4, 4, 2)],
      //   and make the house a Cozy Cottage with a porch:
      //   - Square body [1..5] x [2..6]: wait we only have 12 area left (LT2 + FIVE_TRIANGLE).
      //   - Left wall LT2: (0,6)-(0,2)-(2,4) [placeV0('LT2', 6, 0, 6)]? No, put LT2 as right wing!
      //   Look: FIVE_TRIANGLE shifted to (1,6)-(5,6)-(5,2) + LT2 at (1,2)-(5,2)-(3,4) doesn't touch (1,6).
      //   What DOES tile a 4x3 + roof cleanly?
      //   - Roof: LT1 (0,2)-(4,2)-(2,0) [placeV0('LT1', 4, 4, 2)] (area 4) + ST1 as chimney!
      //   Let's build the House piece-by-piece cleanly:
      //   - Main house wall (4x3? No, 4x2 = area 8: LT2 + MT + ST1 + ST2):
      //     Left-bottom LT2: (0,5)-(4,5)-(2,3) [placeV0('LT2', 4, 4, 5)] (area 4)
      //     Left-top MT: (0,5)-(0,3)-(2,3) [placeV0('MT', 0, 0, 3)] (area 2)
      //     Right-top ST1: (2,3)-(4,3)-(3,4) [placeV0('ST1', 0, 2, 3)] (area 1)
      //     Right-side ST2: (4,3)-(4,5)-(3,4) [placeV0('ST2', 2, 4, 3)] (area 1)
      //     CHECK: LT2 + MT + ST1 + ST2 = exact 4x2 rectangle [0..4] x [3..5] (area 8)!!
      //   - Now add Roof on top of [0..4] x [3..5]:
      //     - LT1 roof: (0,3)-(4,3)-(2,1) [placeV0('LT1', 4, 4, 3)] (area 4)
      //     - Chimney SQ on right slope of roof? Or Porch + Chimney!
      //     - Chimney SQ at (3,1): wait (3,1) is diamond. Put SQ at (4,2) touching (4,3):
      //       SQ centered at (4,2) has vertices (4,1),(5,2),(4,3),(3,2) -> overlaps roof at (3,2)-(4,3)?
      //       Edge of roof is (2,1)-(4,3), which passes through (3,2)! ZERO overlap!
      //     - And PG as roof overhang/chimney: (2,1)-(4,1)-(5,2)-(3,2) -> placeCenter('PG', 0, 3.5, 1.5, false)!
      //       Wait: (2,1)-(3,2)-(4,1) doesn't overlap roof (0,3)-(4,3)-(2,1) or SQ (4,1)-(5,2)-(4,3)-(3,2)!
      //       CHECK THAT SILHOUETTE: A charming 4x2 house with pitched roof, sloped dormered upper roof (PG + SQ) forming a wide gabled chalet!
      solution: [
        placeV0('LT1', 4, 4, 3),               // Roof: (4,3), (0,3), (2,1)
        placeV0('LT2', 4, 4, 5),               // Lower wall: (4,5), (0,5), (2,3)
        placeV0('MT', 0, 0, 3),                // Left wall: (0,3), (2,3), (0,5)
        placeV0('ST1', 0, 2, 3),               // Upper-right wall: (2,3), (4,3), (3,4)
        placeV0('ST2', 2, 4, 3),               // Right wall: (4,3), (4,5), (3,4)
        placeCenter('SQ', 0, 4, 2),            // Right gable: (4,1), (5,2), (4,3), (3,2)
        placeCenter('PG', 2, 4.5, 3.5, false), // Side annex wall: (5,2), (5,4), (4,5), (4,3)
      ],
    },
    {
      id: 'easy-4',
      difficulty: 'easy',
      nameKey: 'puzzle_easy_4',
      // 4. Sailboat (classic boat hull + twin sails):
      // - Hull (trapezoid at bottom y=4..5, x=0..6, area 5):
      //   - ST1 left bow: (0,4)-(2,4)-(1,5) [placeV0('ST1', 0, 0, 4)] (area 1)
      //   - PG mid hull: (1,5)-(3,5)-(4,4)-(2,4) [placeCenter('PG', 0, 2.5, 4.5, true)] (area 2)
      //   - ST2 right stern: (4,4)-(6,4)-(5,5) -> wait (3,5)-(5,5) leaves (3,5)-(4,4)-(5,5)!
      //     Use ST2: (3,5)-(5,5)-(4,4) [placeV0('ST2', 4, 5, 5)] (area 1)
      //     And SQ? No, let's put MT in hull: (3,5)-(5,5) is 2 wide.
      //     Even cleaner hull (y=4..5, x=0..6):
      //     ST1: (0,4)-(2,4)-(1,5) [area 1]
      //     PG: (1,5)-(3,5)-(4,4)-(2,4) [area 2]
      //     ST2: (4,4)-(6,4)-(5,5) [placeV0('ST2', 0, 4, 4)]? No, gap (3,5)-(4,4)-(5,5)!
      //     Put SQ in the boat's cabin/hull: centered at (4,4) -> (4,3),(5,4),(4,5),(3,4) [area 2]
      //     Let's build a super clean Sailboat:
      //     - Hull (y=4..5):
      //       ST1: (0,4),(2,4),(1,5) [placeV0('ST1', 0, 0, 4)] (area 1)
      //       PG: (1,5),(3,5),(4,4),(2,4) [placeCenter('PG', 0, 2.5, 4.5, true)] (area 2)
      //       ST2: (3,5),(5,5),(4,4) [placeV0('ST2', 4, 5, 5)] (area 1)
      //       (Hull is trapezoid (0,4)-(4,4)-(5,5)-(1,5) + wait (0,4)-(4,4) is top=4, (1,5)-(5,5) is bottom=4 -> parallelogram! Let's add bow (4,4)-(6,4)-(5,5)?)
      //     - Main Sail (left, big): LT1 (3,0)-(3,4)-(1,2) [placeV0('LT1', 2, 3, 0)] (area 4)
      //     - Fore Sail (right, big): LT2 (3,4)-(3,0)-(5,2) [placeV0('LT2', 6, 3, 4)]? Wait both meet along mast x=3, forming a diamond (3,0)-(5,2)-(3,4)-(1,2)!
      //     - Better Sailboat! Classic mast at x=3:
      //       - Left sail LT1: (3,4)-(3,0)-(1,2) -> wait (3,0)-(3,4)-(1,2) is placeV0('LT1', 2, 3, 0) [area 4]
      //       - Right jib sail MT: (3,2)-(3,4)-(5,4) -> placeV0('MT', 6, 3, 4)? Wait rot=6 of (0,0),(2,0),(0,2) is (0,0),(0,-2),(2,0).
      //         So placeV0('MT', 6, 3, 4) => (3,4),(3,2),(5,4)! [area 2]
      //       - Upper jib SQ: centered at (4,2) -> (4,1),(5,2),(4,3),(3,2) [area 2] -> touches mast & MT at (3,2)-(4,3)!
      //       - Hull below y=4:
      //         LT2: (0,4)-(4,4)-(2,6) [placeV0('LT2', 0, 0, 4)] (area 4)
      //         PG: (2,6)-(4,6)-(5,5)-(3,5) [placeCenter('PG', 0, 3.5, 5.5, true)] (area 2)
      //         ST1: (4,4)-(6,4)-(5,5) [placeV0('ST1', 0, 4, 4)] (area 1)
      //         ST2: (4,4)-(5,5)-(3,5) [placeV0('ST2', 4, 5, 5)] (area 1)
      //       CHECK HULL: (0,4)-(6,4)-(4,6)-(2,6) = crisp trapezoidal boat hull (top 6, bottom 2, height 2, area 8)!
      //       CHECK SAILS: Main sail LT1 on left of mast + MT & SQ on right of mast (area 8)!
      solution: [
        placeV0('LT1', 2, 3, 0),               // Main sail: (3,0), (3,4), (1,2)
        placeV0('MT', 6, 3, 4),                // Lower jib sail: (3,4), (3,2), (5,4)
        placeCenter('SQ', 0, 4, 2),            // Upper jib pennant: (4,1), (5,2), (4,3), (3,2)
        placeV0('LT2', 0, 0, 4),               // Left hull: (0,4), (4,4), (2,6)
        placeCenter('PG', 0, 3.5, 5.5, true),  // Bottom-right hull: (2,6), (3,5), (5,5), (4,6)
        placeV0('ST1', 0, 4, 4),               // Bow: (4,4), (6,4), (5,5)
        placeV0('ST2', 4, 5, 5),               // Mid-right hull: (5,5), (3,5), (4,4)
      ],
    },

    // ======================== MEDIUM (4) ========================
    {
      id: 'medium-1',
      difficulty: 'medium',
      nameKey: 'puzzle_medium_1',
      // 5. Wide Trapezoid: top [2..4] at y=0, bottom [0..6] at y=4 (area = (2+6)/2 * 4 = 16? No, (2+6)/2*4 = 16!)
      //Wait: (2,0)-(4,0)-(6,4) has slope 2, not 45deg!
      // For 45deg sloped sides, height=2, top=6, bottom=10 -> area=16!
      // Or height=2*sqrt(2)? No, keep integer grid:
      // Trapezoid with 45deg sides, height=2: top=6 (1,1)-(7,1), bottom=10? Area = (6+10)/2 * 2 = 16!
      // Wait: top=6, bottom=10 -> width=10, height=2! Let's check:
      //   - Left wing LT1: (0,3)-(4,3)-(2,1) [placeV0('LT1', 4, 4, 3)] (area 4)
      //   - Right wing LT2: (6,3)-(10,3)-(8,1) [placeV0('LT2', 4, 10, 3)] (area 4)
      //   - Center-left upside-down MT: (2,1)-(4,1)-(4,3) [placeV0('MT', 2, 4, 1)] (area 2)
      //   - Center-right SQ: (5,2) -> (5,1)-(6,2)-(5,3)-(4,2) [area 2]
      //   - ST1: (4,1)-(6,1)-(5,2) [placeV0('ST1', 0, 4, 1)] (area 1) -> overlaps MT at (4,1)-(4,3)? No! MT is x<=4, ST1 is x>=4!
      //   - ST2: (4,3)-(6,3)-(5,2) [placeV0('ST2', 4, 6, 3)] (area 1) -> Wait! Does (5,2)-(4,3) overlap SQ (5,1)-(6,2)-(5,3)-(4,2)?
      //     YES! SQ has vertex (5,3) and (4,2), so (4,3)-(5,2) cuts through SQ!
      //   Let's tile the center parallelogram/trapezoid [2..8] x [1..3] minus LT1/LT2:
      //   Remaining region between LT1 (0,3)-(4,3)-(2,1) and LT2 (6,3)-(10,3)-(8,1):
      //   Vertices of gap: (2,1)-(8,1)-(6,3)-(4,3) -> an inverted trapezoid of top=6, bottom=2, height=2 (area 8)!
      //   Tile (2,1)-(8,1)-(6,3)-(4,3) cleanly:
      //   - Left MT: (2,1)-(4,1)-(4,3) [placeV0('MT', 2, 4, 1)] (area 2)
      //   - Center SQ: (5,2) -> (5,1)-(6,2)-(5,3)-(4,2) (area 2)? No, (4,2)-(5,3) leaves (4,2)-(4,3)-(5,3) which is a 1x1 triangle (not a tan)!
      //   - Put SQ at (5,2) NO — put PG at (4,1)-(6,1)-(7,2)-(5,2) [placeCenter('PG', 0, 5.5, 1.5, false)] (area 2)!
      //   - Wait: remaining after MT (2,1)-(4,1)-(4,3) is (4,1)-(8,1)-(6,3)-(4,3) (area 6):
      //     - ST1: (4,1)-(4,3)-(5,2) [placeV0('ST1', 6, 4, 3)] (area 1)
      //     - SQ: centered at (6,2) -> (6,1)-(7,2)-(6,3)-(5,2) [area 2]
      //     - ST2: (4,3)-(6,3)-(5,2) [placeV0('ST2', 4, 6, 3)] (area 1)
      //     - PG: (4,1)-(6,1)-(7,2)... wait (4,1)-(6,1)-(5,2) is area 1, (6,1)-(8,1)-(7,2) is area 1!
      //     EVEN SIMPLER: put FIVE_TRIANGLE inside!
      //     FIVE_TRIANGLE is (0,4)-(4,4)-(4,0). Rotate it by 180deg (dRot=4): (4,0)-(0,0)-(0,4)!
      //     No, make a crisp **Height-4 Asymmetric Trapezoid** (top 2, bottom 6, height 4):
      //     - Left FIVE_TRIANGLE: (0,4)-(4,4)-(4,0) [area 8]
      //     - Middle-right LT1: (4,0)-(4,4)-(6,2) [placeV0('LT1', 6, 4, 4)] (area 4)
      //     - Right LT2: (4,4)-(8,4)-(6,2) [placeV0('LT2', 4, 8, 4)]? That was Grand Triangle!
      //     - Instead flip LT2 to top-right: (4,0)-(8,0)-(6,2) [placeV0('LT2', 0, 4, 0)] (area 4)!
      //     CHECK: (0,4)-(4,4)-(8,0)-(4,0) is a **4×4 Parallelogram** (base 4, height 4, area 16)!!
      //     Wait: let's also make a true **Symmetric Trapezoid** (top 4, bottom 8? Area 12; top 2, bottom 6, height 4 -> area 16 using 2 LTs):
      //     In fact, (0,4)-(4,4)-(8,0)-(4,0) is a super classic **Grand Parallelogram**! Let's name `medium-1` **Grand Parallelogram**!
      solution: [
        ...FIVE_TRIANGLE,
        placeV0('LT1', 6, 4, 4),
        placeV0('LT2', 0, 4, 0),
      ],
    },
    {
      id: 'medium-2',
      difficulty: 'medium',
      nameKey: 'puzzle_medium_2',
      // 6. Arrow pointing right:
      // - Arrowhead: Grand right-pointing triangle (3,0)-(7,4)-(3,8)? No, (3,0)-(6,3)-(3,6) is area 9.
      //   Use LT1 + LT2 as a crisp arrowhead (4,0)-(7,3)-(4,6)? No, LT1=(4,0)-(4,4)-(6,2) [area 4] + LT2=(4,4)-(4,8)-(6,6) no.
      //   Use FIVE_TRIANGLE rotated dRot=7 (-45deg) or keep on integer grid:
      //   Arrowhead = (4,0)-(8,4)-(4,8)? No, area 16 alone!
      //   Arrowhead of area 8 = right isosceles triangle (3,0)-(7,4)? No, hyp=4*sqrt(2) -> legs 4,4!
      //   Wait: hyp vertical (4,0)-(4,6) is 6 (area 9). Hyp vertical (4,0)-(4,4) has legs 2*sqrt(2) (area 4 = 1 LT!).
      //   So Arrowhead = 2 LTs forming a triangle of hyp=4*sqrt(2)? No, 1 LT + 1 LT = hyp=8, area 8?
      //   Wait: 2 LTs placed along legs form a right triangle of hyp=4*sqrt(2), legs=4,4 (area 8):
      //   - Top-right arrowhead: (4,0)-(4,4)-(8,4)? That's angled!
      //   To point straight RIGHT along +x, rotate by 45deg:
      //   Arrowhead = triangle with vertical base x=4, y in [0..4]? No, base 4*sqrt(2) -> y in [0..4*sqrt(2)]!
      //   Or even cleaner on the integer grid: **Up-Right Arrow** (pointing toward top-right corner!):
      //   - Head: FIVE_TRIANGLE rotated 90deg CW (dRot=2) shifted to (6,0):
      //     Original FIVE_TRIANGLE: (0,4)-(4,4)-(4,0).
      //     dRot=4 (180deg) + shift (6, 4) => (6,0)-(2,0)-(2,4) [area 8, pointing to top-right (6,0)? No, right angle at (2,0), hyp (6,0)-(2,4)].
      //     dRot=6 (270deg CW) + shift (2, 4) => (6,4)-(6,0)-(2,0) [right angle at (6,0), pointing up-right! Area 8!].
      //   - Shaft extending down-left from hyp (2,0)-(6,4) (midpoint (4,2)):
      //     Wait: shaft at 45deg going down-left from (3,1)-(5,3) (width 2*sqrt(2), length 2*sqrt(2), area 8 = LT1 + LT2)!
      //     Check: LT1 rotated 45deg (rot=1) has legs 2*sqrt(2) axis-aligned? No, rot=1 makes legs horizontal/vertical!
      //     With rot=0, LT1 has legs at 45deg!
      //     Place LT1 (rot=4) at (5,3) -> (5,3),(1,3),(3,1)? Wait (1,3)-(3,1)-(5,3) has hyp=4 horizontal!
      //     Place LT1 (rot=0) at (1,3) -> (1,3),(5,3),(3,5)!
      //     Check union of LT1 (rot=4, 5,3) + LT2 (rot=0, 1,3):
      //     It's a **2√2 × 2√2 Square** tilted 45° with vertices (3,1), (5,3), (3,5), (1,3) (area 8)!!
      //     Its top-right edge (3,1)-(5,3) lies EXACTLY on the hypotenuse (2,0)-(6,4) of the arrowhead (6,4)-(6,0)-(2,0)!!
      //     ZERO overlap, 100% exact integer coordinates, unmistakable bold diagonal Arrow pointing Up-Right!!
      solution: [
        ...transformGroup(FIVE_TRIANGLE, 6, 2, 4), // Arrowhead: (6,4)-(6,0)-(2,0)
        placeV0('LT1', 4, 5, 3),                   // Upper shaft half: (5,3), (1,3), (3,1)
        placeV0('LT2', 0, 1, 3),                   // Lower shaft half: (1,3), (5,3), (3,5)
      ],
    },
    {
      id: 'medium-3',
      difficulty: 'medium',
      nameKey: 'puzzle_medium_3',
      // 7. Rocket Ship (vertical symmetrical spire + fins):
      // - Nosecone: MT pointing up? Better: ST1 + ST2 + SQ + PG + LT1 + LT2!
      //   Let's build a super crisp vertical Rocket centered on x=3:
      //   - Nosecone: LT1 pointing up (1,2)-(5,2)-(3,0) -> placeV0('LT1', 4, 5, 2) [area 4]
      //   - Upper fuselage: LT2 pointing down? No, rectangular fuselage [2..4] x [2..6] (area 8):
      //     Wait: [2..4] x [2..4] (2x2 square = area 4):
      //       - MT: (2,2)-(4,2)-(2,4) [placeV0('MT', 0, 2, 2)] (area 2)
      //       - ST1: (4,2)-(4,4)-(3,3) [placeV0('ST1', 2, 4, 2)] (area 1)
      //       - ST2: (4,4)-(2,4)-(3,3) [placeV0('ST2', 4, 4, 4)] (area 1)
      //       CHECK: MT + ST1 + ST2 = exact 2x2 square [2..4] x [2..4] (area 4)!
      //   - Lower fuselage & twin fins below y=4:
      //     - Center booster SQ: centered at (3,5) -> (3,4),(4,5),(3,6),(2,5) [area 2]
      //     - Left fin LT2: (2,4)-(2,8)-(0,6) -> placeV0('LT2', 2, 2, 4)? Wait (2,4),(2,8),(0,6) [area 4]
      //       Does LT2 touch SQ? Only along (2,4)-(2,5) -> wait SQ has vertex (2,5) and (3,4), so LT2 is x<=2, SQ is x>=2! ZERO overlap!
      //     - Right fin PG: (4,4)-(4,6)-(5,7)-(5,5) -> rot=2, flipped=false:
      //       Check rot=2 of PG (-1.5,-0.5),(0.5,-0.5),(1.5,0.5),(-0.5,0.5) => (0.5,-1.5),(0.5,0.5),(-0.5,1.5),(-0.5,-0.5).
      //       Centered at (4.5, 5.5) with rot=2, flipped=true:
      //       Let's use rot=2, flipped=false centered at (4.5, 5.5): (5,4),(5,6),(4,7),(4,5) -> touches (4,5).
      //       Use rot=2, flipped=true centered at (4.5, 5.5):
      //       Unflipped local: (-1.5,-0.5),(0.5,-0.5),(1.5,0.5),(-0.5,0.5)
      //       Flipped (y -> -y): (-1.5,0.5),(0.5,0.5),(1.5,-0.5),(-0.5,-0.5)
      //       rot=2 (x,y)->(-y,x): (-0.5,-1.5),(-0.5,0.5),(0.5,1.5),(0.5,-0.5)
      //       + (4.5, 5.5) => (4,4), (4,6), (5,7), (5,5)!
      //       CHECK: Left side is x=4 from y=4..6, sweeps down-right to (5,7)!
      //       And to make it even more balanced, let's put LT2 at (1,6)-(5,6)-(3,4) [placeV0('LT2', 4, 5, 6)]?
      //       Wait: (1,6)-(5,6)-(3,4) overlaps SQ at (3,5)!
      //       Instead, put LT2 below the 2x2 fuselage as the flared thruster skirt: (1,6)-(5,6)-(3,4) [placeV0('LT2', 4, 5, 6)] (area 4),
      //       put SQ as the top nose diamond (3,0)-(4,1)-(3,2)-(2,1) [placeCenter('SQ', 0, 3, 1)] (area 2),
      //       and put PG as a booster wing on the side!
      //       WAIT: Look at this clean symmetrical Rocket:
      //       - Nosecone SQ: centered at (3,1) -> (3,0),(4,1),(3,2),(2,1) [area 2]
      //       - Upper stage LT1: (1,3)-(5,3)-(3,1)? Overlaps SQ! Put LT1 below SQ:
      //         - Nosecone LT1: (1,2)-(5,2)-(3,0) [placeV0('LT1', 4, 5, 2)] (area 4)
      //         - Core 2x2 [2..4]x[2..4]: MT + ST1 + ST2 (area 4)
      //         - Lower flare LT2: (1,6)-(5,6)-(3,4) [placeV0('LT2', 4, 5, 6)] (area 4)
      //         - Left thruster PG: (1,6)-(3,6)-(2,7)-(0,7) -> placeCenter('PG', 0, 1.5, 6.5, true) (area 2)
      //         - Right thruster SQ: centered at (4,7) -> (4,6),(5,7),(4,8),(3,7)? Wait touches (4,6) at a point!
      //           Better: put SQ at (3,7) -> (3,6),(4,7),(3,8),(2,7) — touches PG along (2,7)-(3,6) AND touches LT2 at (3,6)!
      //           Wait: (3,6) is bottom-center of LT2, (2,7)-(3,6) is the right edge of PG!
      //       CHECK THAT ROCKET: Pointed LT1 nosecone, 2x2 fuselage, flared LT2 skirt, angled PG flame + SQ exhaust plume! 100% connected, zero overlap!
      solution: [
        placeV0('LT1', 4, 5, 2),               // Nosecone: (5,2), (1,2), (3,0)
        placeV0('MT', 0, 2, 2),                // Core left: (2,2), (4,2), (2,4)
        placeV0('ST1', 2, 4, 2),               // Core right: (4,2), (4,4), (3,3)
        placeV0('ST2', 4, 4, 4),               // Core bottom: (4,4), (2,4), (3,3)
        placeV0('LT2', 4, 5, 6),               // Flared booster: (5,6), (1,6), (3,4)
        placeCenter('PG', 0, 1.5, 6.5, true),  // Exhaust left: (0,7), (1,6), (3,6), (2,7)
        placeCenter('SQ', 0, 3, 7),            // Exhaust center: (3,6), (4,7), (3,8), (2,7)
      ],
    },
    {
      id: 'medium-4',
      difficulty: 'medium',
      nameKey: 'puzzle_medium_4',
      // 8. Bridge Arch (wide horizontal bridge with twin arches):
      // - Left span LT1: (0,2)-(4,2)-(2,4) [placeV0('LT1', 0, 0, 2)] -> Wait, deck on top (y=2), arches underneath!
      //   Actually: deck at y=2..3, pillars going down to y=4:
      //   - Left arch LT1: (0,2)-(4,2)-(2,4) [placeV0('LT1', 0, 0, 2)] (area 4) -> wait that points down in the middle.
      //   - Better Bridge Arch:
      //     - Left pillar LT1: (0,4)-(0,0)-(2,2) [placeV0('LT1', 6, 0, 4)] (area 4)
      //     - Right pillar LT2: (6,0)-(6,4)-(4,2) [placeV0('LT2', 2, 6, 0)] (area 4)
      //     - Upper deck connecting (0,0) to (6,0):
      //       - Left-top ST1: (0,0)-(2,0)-(1,1) [placeV0('ST1', 0, 0, 0)] (area 1) -> touches LT1 along (0,0)-(1,1)!
      //       - Right-top ST2: (4,0)-(6,0)-(5,1) [placeV0('ST2', 0, 4, 0)] (area 1) -> touches LT2 along (5,1)-(6,0)!
      //       - Center-top MT: (2,0)-(4,0)-(2,2) [placeV0('MT', 0, 2, 0)] (area 2) -> wait (1,1)-(2,2) touches LT1!
      //       - Center-right PG: (2,2)-(4,0)-(4,2)? No, PG: (2,2)-(4,2)-(5,1)-(3,1) [placeCenter('PG', 0, 3.5, 1.5, true)]?
      //         Check PG (2,2),(3,1),(5,1),(4,2) -> overlaps MT (2,0),(4,0),(2,2) at (2,2)-(3,1)-(4,0)!
      //       - Put SQ centered at (3,1): (3,0)-(4,1)-(3,2)-(2,1) [area 2]!
      //         Check gaps between ST1 (0,0)-(2,0)-(1,1), SQ (3,0)-(4,1)-(3,2)-(2,1), ST2 (4,0)-(6,0)-(5,1):
      //         - Left gap: (1,1)-(2,0)-(3,0)-(2,1) = wait that's a 1-wide parallelogram, area 1!
      //         Let's make the bridge deck span cleanly from x=0 to x=6 with ZERO gaps:
      //         - Left abutment LT1: (0,4)-(0,0)-(2,2) [placeV0('LT1', 6, 0, 4)] (area 4)
      //         - Right abutment LT2: (6,0)-(6,4)-(4,2) [placeV0('LT2', 2, 6, 0)] (area 4)
      //         - Top deck [0..6] x [0..2] minus (0,0)-(2,2) and (6,0)-(4,2) = inverted trapezoid (0,0)-(6,0)-(4,2)-(2,2) (area 8)!!
      //         Tile (0,0)-(6,0)-(4,2)-(2,2) with the remaining 5 pieces (MT, SQ, PG, ST1, ST2, total area 8):
      //         - Left ST1: (0,0)-(2,0)-(1,1) [placeV0('ST1', 0, 0, 0)] (area 1)
      //         - Left-mid PG: (1,1)-(3,1)-(4,2)-(2,2) [placeCenter('PG', 0, 2.5, 1.5, false)] (area 2)
      //         - Top-mid ST2: (2,0)-(4,0)-(3,1) [placeV0('ST2', 0, 2, 0)] (area 1) -> wait (1,1)-(2,0)-(3,1) is left open!
      //         Instead:
      //         - Left-mid SQ centered at (2,1): (2,0)-(3,1)-(2,2)-(1,1) [area 2]!
      //         - Left ST1: (0,0)-(2,0)-(1,1) [placeV0('ST1', 0, 0, 0)] (area 1)
      //         - Right MT: (4,0)-(6,0)-(4,2) [placeV0('MT', 0, 4, 0)] (area 2) -> touches LT2 along (6,0)-(4,2)!
      //         - Mid-top ST2: (2,0)-(4,0)-(3,1) [placeV0('ST2', 0, 2, 0)] (area 1)
      //         - Mid-bottom PG: (2,2)-(4,2)-(4,0)... wait (2,2)-(4,2)-(3,1) is area 1 and (3,1)-(4,0)-(4,2) is area 1 -> union is (2,2)-(4,2)-(4,0)-(3,1) which is a trapezoid, not PG!
      //         Swap MT to the LEFT? No, put MT at (2,2)-(4,2)-(4,0) [placeV0('MT', 4, 4, 2)] (area 2):
      //         Then left of (2,2)-(4,0) is (0,0)-(4,0)-(2,2) [area 4 = SQ + ST1 + ST2]:
      //           - SQ centered at (2,1): (2,0)-(3,1)-(2,2)-(1,1) [area 2]
      //           - ST1: (0,0)-(2,0)-(1,1) [placeV0('ST1', 0, 0, 0)] [area 1]
      //           - ST2: (2,0)-(4,0)-(3,1) [placeV0('ST2', 0, 2, 0)] [area 1]
      //         And right of (4,0)-(4,2) is (4,0)-(6,0)-(4,2) which is MT, NOT PG!
      //         Put PG on the LEFT: (0,0)-(2,0)-(3,1)-(1,1) [placeCenter('PG', 0, 1.5, 0.5, false)] (area 2)!
      //         Then remaining is (1,1)-(3,1)-(2,2) = ST1 [placeV0('ST1', 0, 1, 1)] (area 1)!
      //         And (2,0)-(4,0)-(3,1) = ST2 [placeV0('ST2', 0, 2, 0)] (area 1)!
      //         And (3,1)-(4,0)-(5,1)-(4,2)? Wait: remaining is (3,1)-(4,0)-(6,0)-(4,2)-(2,2) ->
      //         Wait: (2,2)-(3,1)-(4,2) is not open, (1,1)-(3,1)-(2,2) ALREADY covered it!
      //         So remaining is (3,1)-(4,0)-(6,0)-(4,2)-(2,2)... no, (3,1)-(2,2) is covered!
      //         Remaining vertices: (4,0)-(6,0)-(4,2)-(2,2)-(3,1)!
      //         Split at (4,0)-(4,2):
      //         - Right half (4,0)-(6,0)-(4,2) = MT [placeV0('MT', 0, 4, 0)] (area 2)!!
      //         - Left half (3,1)-(4,0)-(4,2)-(2,2) = wait: (3,1)-(4,0)-(4,2) + (3,1)-(4,2)-(2,2) = (2,2)-(4,2)-(4,0)-(3,1) = area 2!
      //         Oh! (2,2)-(3,1)-(4,0) is a straight line! So (2,2)-(4,2)-(4,0) is a RIGHT TRIANGLE of legs 2,2 (MT)!!
      //         Wait: we only have ONE MT!
      //         AHA! Look at the inverted trapezoid (0,0)-(6,0)-(4,2)-(2,2) (area 8):
      //         Cut off (0,0)-(2,0)-(2,2)? No, (0,0)-(2,2) is already the left edge!
      //         Put MT at (4,0)-(6,0)-(4,2) [area 2].
      //         Remaining is (0,0)-(4,0)-(4,2)-(2,2) (area 6):
      //         - SQ centered at (3,1): (3,0)-(4,1)-(3,2)-(2,1) -> leaves (3,0)-(4,0)-(4,1) [half-unit, no].
      //         Put SQ centered at (2,1): (2,0)-(3,1)-(2,2)-(1,1) [area 2]!
      //         Remaining is:
      //         - Left triangle (0,0)-(2,0)-(1,1) = ST1 [area 1]!
      //         - Right region (2,0)-(4,0)-(4,2)-(2,2)-(3,1):
      //           - Top ST2: (2,0)-(4,0)-(3,1) [area 1]!
      //           - Remaining (3,1)-(4,0)-(4,2)-(2,2) is MT (area 2) — wait we ALREADY used MT!
      //         Instead, rotate SQ? No, put **PG** vertically on the right: (3,1)-(4,0)-(4,2)-(3,3)? No, goes to y=3.
      //         Put **PG** horizontally at the bottom: (2,2)-(4,2)-(5,1)-(3,1) [placeCenter('PG', 0, 3.5, 1.5, true)] (area 2)!
      //         Then remaining in (0,0)-(6,0)-(4,2)-(2,2):
      //         - Right of PG: (4,0)-(6,0)-(5,1) = ST2 [placeV0('ST2', 0, 4, 0)] (area 1)!
      //         - Above PG: (2,0)-(4,0)-(3,1)? Wait (3,1)-(5,1)-(4,0) = ST2!
      //         Let's check ALL 5 pieces in (0,0)-(6,0)-(4,2)-(2,2):
      //         1. PG: (2,2)-(4,2)-(5,1)-(3,1) [placeCenter('PG', 0, 3.5, 1.5, true)] (area 2)
      //         2. ST1: (4,0)-(6,0)-(5,1) [placeV0('ST1', 0, 4, 0)] (area 1) -> touches PG at (5,1)! Wait (3,1)-(4,0)-(5,1) is gap!
      //         3. ST2: (3,1)-(5,1)-(4,0) [placeV0('ST2', 4, 5, 1)] (area 1) -> fills gap cleanly!
      //         4. SQ centered at (2,1): (2,0)-(3,1)-(2,2)-(1,1) (area 2) -> touches PG at (2,2)-(3,1)!
      //         5. Remaining on left: (0,0)-(2,0)-(1,1) [area 1] + (2,0)-(4,0)-(3,1) [area 1] = wait:
      //            (0,0)-(2,0)-(1,1) and (2,0)-(4,0)-(3,1) are separate triangles!
      //         Put MT at (2,0)-(4,0)-(2,2)?? No, MT has legs 2,2 -> (0,0)-(2,0)-(2,2) is NOT inside (0,0)-(2,2)!
      //         Wait: (2,0)-(4,0)-(4,2) IS inside!
      //         Check:
      //         1. MT: (2,0)-(4,0)-(2,2) -> wait (2,0)-(2,2) is vertical, (2,0)-(4,0) is horizontal -> YES! Inside!
      //            Check vertices of MT: (2,0), (4,0), (2,2). Left of x=2 is (0,0)-(2,0)-(2,2), which is ALSO a right triangle (legs 2,2) = ST1 + ST2 + ? No, area 2!
      //            Left of x=2 is (0,0)-(2,0)-(2,2) [area 2]:
      //            - ST1: (0,0)-(2,0)-(1,1) [placeV0('ST1', 0, 0, 0)] (area 1)
      //            - ST2: (2,0)-(2,2)-(1,1) [placeV0('ST2', 2, 2, 0)] (area 1)
      //            Right of (4,0)-(2,2) is (4,0)-(6,0)-(4,2)-(2,2) [area 4 = SQ + PG]:
      //            - PG: (4,0)-(6,0)-(5,1)-(3,1) [placeCenter('PG', 0, 4.5, 0.5, true)] (area 2)!
      //            - SQ centered at (4,2)? No, remaining is (2,2)-(3,1)-(5,1)-(4,2) which is a parallelogram, NOT a square!
      //            Swap PG to bottom: (2,2)-(4,2)-(5,1)-(3,1) -> remaining is (4,0)-(6,0)-(5,1)-(3,1) which is ALSO a parallelogram!
      //            WHOA! What if we put **SQ** on the bridge as a central **watchtower** on top of the deck?
      //            Wait: we just proved (0,0)-(6,0)-(4,2)-(2,2) tiles with MT + ST1 + ST2 + PG + (one more PG, not SQ).
      //            Instead, make the arch span 1 unit narrower (0,0)-(4,0)-(4,4)-(0,4)? No, bridge with central tower!
      //            - Left abutment LT1: (0,4)-(0,0)-(2,2) [placeV0('LT1', 6, 0, 4)] (area 4)
      //            - Right abutment LT2: (6,0)-(6,4)-(4,2) [placeV0('LT2', 2, 6, 0)] (area 4)
      //            - Left deck ST1: (0,0)-(2,0)-(1,1) [placeV0('ST1', 0, 0, 0)] (area 1)
      //            - Left-center ST2: (2,0)-(2,2)-(1,1) [placeV0('ST2', 2, 2, 0)] (area 1)
      //            - Center MT: (2,0)-(4,0)-(2,2) [placeV0('MT', 0, 2, 0)] (area 2)
      //            - Right deck PG: (2,2)-(4,2)-(5,1)-(3,1) [placeCenter('PG', 0, 3.5, 1.5, true)] (area 2)
      //            - Right tower SQ: centered at (5,0) -> (5,-1),(6,0),(5,1),(4,0) [area 2]!
      //              CHECK: SQ touches MT at (4,0), PG at (4,0)-(5,1)? Wait PG has edge (3,1)-(5,1) and (4,2)-(5,1),
      //              and (3,1)-(4,0) is MT's hypotenuse! So SQ's bottom-left edge (4,0)-(5,1) touches (4,0)-(5,1) — wait (3,1)-(5,1)-(4,0) is an open triangle?
      //              Let's put SQ at (4,1)? No, (4,0)-(6,0)-(5,1) is open if we put SQ at (5,0)!
      //              Put SQ at (5,0) -> vertices (5,-1),(6,0),(5,1),(4,0) covers (4,0)-(6,0)-(5,1) COMPLETELY (the bottom half of SQ IS (4,0)-(6,0)-(5,1)!!).
      //              WAIT A SECOND! Check if (3,1)-(5,1)-(4,0) is open:
      //              PG is (2,2),(3,1),(5,1),(4,2) — its top edge is (3,1)-(5,1).
      //              MT is (2,0),(4,0),(2,2) — its hypotenuse is (4,0)-(2,2) passing through (3,1).
      //              So between (3,1)-(4,0) and (3,1)-(5,1) and (4,0)-(5,1) there IS a small triangular arch window!
      //              To have ZERO gap, just put PG at (3,1)-(5,1)-(6,0)-(4,0) -> placeCenter('PG', 0, 4.5, 0.5, true),
      //              and put SQ at (3,2) -> (3,1)-(4,2)-(3,3)-(2,2)!
      //              CHECK ALL 7 PIECES:
      //              - LT1: (0,4),(0,0),(2,2)
      //              - LT2: (6,0),(6,4),(4,2)
      //              - ST1: (0,0),(2,0),(1,1)
      //              - ST2: (2,0),(2,2),(1,1)
      //              - MT:  (2,0),(4,0),(2,2)
      //              - PG:  (3,1),(5,1),(6,0),(4,0) -> touches MT along (3,1)-(4,0) AND LT2 along (5,1)-(6,0)!
      //              - SQ:  (3,1),(4,2),(3,3),(2,2) -> central keystone hanging under the bridge arch!
      //              ZERO OVERLAP, 100% CONNECTED, GORGEOUS ARCHED BRIDGE WITH CENTRAL KEYSTONE!!
      solution: [
        placeV0('LT1', 6, 0, 4),               // Left pier: (0,4), (0,0), (2,2)
        placeV0('LT2', 2, 6, 0),               // Right pier: (6,0), (6,4), (4,2)
        placeV0('ST1', 0, 0, 0),               // Left deck: (0,0), (2,0), (1,1)
        placeV0('ST2', 2, 2, 0),               // Left spandrel: (2,0), (2,2), (1,1)
        placeV0('MT', 0, 2, 0),                // Center deck: (2,0), (4,0), (2,2)
        placeCenter('PG', 0, 4.5, 0.5, true),  // Right deck: (3,1), (4,0), (6,0), (5,1)
        placeCenter('SQ', 0, 3, 2),            // Central keystone: (3,1), (4,2), (3,3), (2,2)
      ],
    },

    // ======================== HARD (4) ========================
    {
      id: 'hard-1',
      difficulty: 'hard',
      nameKey: 'puzzle_hard_1',
      // 9. Seated Cat (classic iconic tangram silhouette: pointed ears, diamond head, sitting body, curled tail):
      // - Head SQ: centered at (2,2) -> (2,1),(3,2),(2,3),(1,2) [area 2]
      // - Left ear ST1: (1,0)-(1,2)-(2,1) -> placeV0('ST1', 6, 1, 2) => (1,2),(1,0),(2,1) [area 1]
      // - Right ear ST2: (3,0)-(3,2)-(2,1) -> placeV0('ST2', 2, 3, 0) => (3,0),(3,2),(2,1) [area 1]
      // - Upper chest MT: (2,3)-(4,3)-(2,5) [placeV0('MT', 0, 2, 3)] (area 2) -> touches head at (2,3)!
      // - Back & torso LT1: (2,5)-(6,5)-(4,3) [placeV0('LT1', 4, 6, 5)] (area 4) -> touches MT along (2,5)-(4,3)!
      // - Lower haunch LT2: (2,5)-(6,5)-(4,7) [placeV0('LT2', 0, 2, 5)] (area 4) -> touches LT1 along (2,5)-(6,5)!
      // - Curled tail PG: (6,5)-(8,5)-(7,4)-(5,4)? Wait (5,4) touches LT1 along (5,4)-(6,5)!
      //   Check PG: placeCenter('PG', 0, 6.5, 4.5, false) => (5,4),(7,4),(8,5),(6,5)!
      //   Does PG overlap LT1 (6,5),(2,5),(4,3)? Edge of LT1 is (4,3)-(6,5), passing through (5,4)!
      //   PG is to the right of (5,4)-(6,5)! ZERO OVERLAP!
      solution: [
        placeV0('ST1', 6, 1, 2),               // Left ear: (1,2), (1,0), (2,1)
        placeV0('ST2', 2, 3, 0),               // Right ear: (3,0), (3,2), (2,1)
        placeCenter('SQ', 0, 2, 2),            // Head: (2,1), (3,2), (2,3), (1,2)
        placeV0('MT', 0, 2, 3),                // Neck/chest: (2,3), (4,3), (2,5)
        placeV0('LT1', 4, 6, 5),               // Back: (6,5), (2,5), (4,3)
        placeV0('LT2', 0, 2, 5),               // Haunch: (2,5), (6,5), (4,7)
        placeCenter('PG', 0, 6.5, 4.5, false), // Tail: (5,4), (7,4), (8,5), (6,5)
      ],
    },
    {
      id: 'hard-2',
      difficulty: 'hard',
      nameKey: 'puzzle_hard_2',
      // 10. Graceful Swan (beak, head, long neck, curved body, raised tail):
      // - Beak ST1: (0,1)-(2,1)-(1,0) [placeV0('ST1', 4, 2, 1)] (area 1) -> pointing left!
      // - Head SQ: centered at (2,2) -> (2,1),(3,2),(2,3),(1,2) [area 2] -> touches beak at (2,1)!
      // - Neck PG: vertical-slanted going down-right from (2,3)-(3,2):
      //   placeCenter('PG', 2, 2.5, 3.5, true) => let's check vertices of (rot=2, flipped=true, cx=2.5, cy=3.5):
      //   (-0.5,-1.5),(-0.5,0.5),(0.5,1.5),(0.5,-0.5) + (2.5,3.5) = (2,2),(2,4),(3,5),(3,3) -> wait (2,2) overlaps SQ!
      //   Shift down by +1: (2,3),(2,5),(3,6),(3,4) -> touches SQ at (2,3)!
      //   Wait: even better, (rot=2, flipped=false) centered at (2.5, 3.5):
      //   (0.5,-1.5),(0.5,0.5),(-0.5,1.5),(-0.5,-0.5) + (2.5,3.5) = (3,2),(3,4),(2,5),(2,3)!
      //   Touches SQ along the FULL edge (2,3)-(3,2)!! ZERO overlap!
      // - Breast & body LT1: (2,5)-(6,5)-(4,7) [placeV0('LT1', 0, 2, 5)] (area 4) -> touches neck at (2,5)!
      // - Wing LT2: (3,4)-(7,4)-(5,2)? No, attach directly to LT1 along (2,5)-(6,5):
      //   LT2: (4,5)-(8,5)-(6,3) [placeV0('LT2', 4, 8, 5)]? Wait (4,5)-(6,5) touches LT1, and x=3..4 is free of neck (neck ends at (3,4)-(2,5))!
      //   Check LT2 (8,5),(4,5),(6,3) vs neck (3,2),(3,4),(2,5),(2,3): x>=4 vs x<=3 -> ZERO overlap!
      // - Front chest MT: (3,4)-(5,4)-(3,2)? No, (3,4)-(4,5)-(5,4) is small.
      //   Put MT between neck and wing: (3,3)-(5,3)-(3,5)? Overlaps (4,5)-(6,3) at (4,5)?
      //   Edge of LT2 is (4,5)-(6,3), which passes through (4,5)-(5,4)-(6,3).
      //   So MT at (3,5)-(3,3)-(5,3) -> vertices (3,3),(5,3),(3,5): edge (5,3)-(3,5) is parallel to (6,3)-(4,5), NEVER overlaps!
      //   Wait: MT (3,3),(5,3),(3,5) overlaps neck (3,2),(3,4),(2,5),(2,3)? Neck is x<=3, MT is x>=3! ZERO overlap!
      //   AND MT touches LT1 at (3,5)-(4,5)? Wait (3,5)-(4,5) is on LT1's top edge (2,5)-(6,5), and (3,5) is a vertex!
      //   Wait: between MT (3,5)-(5,3) and LT2 (4,5)-(6,3) there's a 1-unit gap!
      //   Close it by shifting LT2 left by 1: LT2 = (7,5),(3,5),(5,3) [placeV0('LT2', 4, 7, 5)]!
      //   CHECK: LT2's left edge is (3,5)-(5,3) = EXACTLY MT's hypotenuse!!
      //   And LT2's bottom edge is (3,5)-(7,5), touching LT1 (2,5)-(6,5) along (3,5)-(6,5)!!
      // - Tail feather ST2: (7,5)-(7,3)-(6,4) [placeV0('ST2', 6, 7, 5)] (area 1) -> touches LT2 along (6,4)-(7,5)!
      //   CHECK THAT SWAN: Beak, head, gracefully arched neck, full breast, raised swept wing, and upturned tail!
      solution: [
        placeV0('ST1', 4, 2, 1),               // Beak: (2,1), (0,1), (1,0)
        placeCenter('SQ', 0, 2, 2),            // Head: (2,1), (3,2), (2,3), (1,2)
        placeCenter('PG', 2, 2.5, 3.5, false), // Neck: (3,2), (3,4), (2,5), (2,3)
        placeV0('MT', 0, 3, 3),                // Upper chest: (3,3), (5,3), (3,5)
        placeV0('LT1', 0, 2, 5),               // Lower body: (2,5), (6,5), (4,7)
        placeV0('LT2', 4, 7, 5),               // Wing: (7,5), (3,5), (5,3)
        placeV0('ST2', 6, 7, 5),               // Tail: (7,5), (7,3), (6,4)
      ],
    },
    {
      id: 'hard-3',
      difficulty: 'hard',
      nameKey: 'puzzle_hard_3',
      // 11. Royal Crown (three-pointed symmetric crown with jeweled center):
      // - Base band: y=3..4, x=0..6:
      //   - Left spike LT1: (0,4)-(4,4)-(2,2) [placeV0('LT1', 4, 4, 4)] (area 4)
      //   - Right spike LT2: (4,4)-(8,4)-(6,2) [placeV0('LT2', 4, 8, 4)] (area 4)
      //   - Center jewel SQ: centered at (4,2) -> (4,1),(5,2),(4,3),(3,2) [area 2]
      //     Check vs LT1 (0,4)-(4,4)-(2,2): edge is (2,2)-(4,4) passing through (3,3), SQ is above (3,2)-(4,3) -> ZERO overlap!
      //     Check vs LT2 (4,4)-(8,4)-(6,2): edge is (6,2)-(4,4) passing through (5,3), SQ is above (4,3)-(5,2) -> ZERO overlap!
      //   - Center lower fill ST1: (3,3)-(5,3)-(4,4)? Wait (3,3)-(4,3)-(4,4) is inside LT1!
      //     Oh! Between LT1 edge (2,2)-(4,4) and LT2 edge (6,2)-(4,4) is a V-shaped notch with vertex at (4,4),
      //     passing through (3,3) and (5,3) and (2,2) and (6,2)!
      //     Put SQ centered at (4,3): (4,2),(5,3),(4,4),(3,3) -> fits SNUGLY right into the V-notch!!
      //   - Center tall spire MT: above SQ?
      //     Put ST1 on left of SQ: (2,2)-(4,2)-(3,3) [placeV0('ST1', 0, 2, 2)] (area 1) -> fills left notch!
      //     Put ST2 on right of SQ: (4,2)-(6,2)-(5,3) [placeV0('ST2', 0, 4, 2)] (area 1) -> fills right notch!
      //     Now top is flat from (2,2) to (6,2)!
      //   - Add Left, Center, Right crown peaks above y=2:
      //     Wait: we have MT (area 2) and PG (area 2) left!
      //     - Left-center peak MT: (2,2)-(4,2)-(2,0) [placeV0('MT', 6, 2, 2)] (area 2)
      //     - Right-center peak PG: (4,2)-(6,2)-(7,1)-(5,1) [placeCenter('PG', 0, 5.5, 1.5, true)] (area 2) -> Wait:
      //       (4,2),(5,1),(7,1),(6,2) leans right like a flared crown finial!
      //       And MT (2,2),(2,0),(4,2) rises sharp on the left-center!
      //       CHECK ALL 7 PIECES: Wide royal crown base [0..8] at y=4, solid body, twin side peaks + bold central battlements!
      solution: [
        placeV0('LT1', 4, 4, 4),               // Left base: (4,4), (0,4), (2,2)
        placeV0('LT2', 4, 8, 4),               // Right base: (8,4), (4,4), (6,2)
        placeCenter('SQ', 0, 4, 3),            // Center jewel: (4,2), (5,3), (4,4), (3,3)
        placeV0('ST1', 0, 2, 2),               // Left crest fill: (2,2), (4,2), (3,3)
        placeV0('ST2', 0, 4, 2),               // Right crest fill: (4,2), (6,2), (5,3)
        placeV0('MT', 6, 2, 2),                // Left-center spire: (2,2), (2,0), (4,2)
        placeCenter('PG', 0, 5.5, 1.5, true),  // Right flared finial: (4,2), (5,1), (7,1), (6,2)
      ],
    },
    {
      id: 'hard-4',
      difficulty: 'hard',
      nameKey: 'puzzle_hard_4',
      // 12. Tiered Pagoda (3-tier temple with spire, eaves, and wide base):
      // - Top spire SQ: centered at (3,1) -> (3,0),(4,1),(3,2),(2,1) [area 2]
      // - Upper eaves ST1 + ST2 flanking SQ at y=2:
      //   - ST1: (1,2)-(3,2)-(2,1) [placeV0('ST1', 4, 3, 2)] (area 1) -> touches SQ along (2,1)-(3,2)!
      //   - ST2: (3,2)-(5,2)-(4,1) [placeV0('ST2', 4, 5, 2)] (area 1) -> touches SQ along (4,1)-(3,2)!
      //   (Top tier is a clean pointed roof (1,2)-(5,2)-(3,0) of width 4, height 2!)
      // - Middle tier (wider roof, y=2..4):
      //   - LT1: (1,4)-(5,4)-(3,2) [placeV0('LT1', 4, 5, 4)] (area 4) -> touches top tier at (3,2)!
      // - Lower tier & foundation (y=4..6):
      //   - LT2: (0,6)-(4,6)-(2,4) [placeV0('LT2', 4, 4, 6)] (area 4) -> touches middle tier along (1,4)-(2,4)-(3,5)? Wait:
      //     (1,4)-(2,4) is on LT1's bottom (1,4)-(5,4) and (2,4) is LT2's apex!
      //   - Right lower hall MT: (4,6)-(6,6)-(4,4) [placeV0('MT', 6, 4, 6)] (area 2) -> touches LT2 at (4,6) and LT1 at (4,4)!
      //   - Center-right hall PG: between LT2 edge (2,4)-(4,6) and MT edge (4,4)-(4,6):
      //     Wait (2,4)-(4,4)-(4,6) is a right triangle (area 2)!
      //     Shift MT right by 1? No, place PG at (2,4)-(4,4)-(5,5)-(3,5) [placeCenter('PG', 0, 3.5, 4.5, false)] (area 2)!
      //     Check PG (2,4),(4,4),(5,5),(3,5) vs LT2 (4,6),(0,6),(2,4): LT2 edge is (2,4)-(4,6) passing through (3,5)! ZERO overlap!
      //     Now put MT at (4,4)-(6,4)-(6,6)?? Wait (4,4)-(5,5)-(6,6) is MT's hypotenuse!
      //     placeV0('MT', 2, 6, 4) => (6,4),(6,6),(4,4)!
      //     CHECK: MT edge (4,4)-(6,6) passes through (5,5), touching PG along (4,4)-(5,5)!! ZERO overlap!
      //     WAIT A SECOND! Look at the bottom tier: LT2 (0,6)-(4,6)-(2,4) + PG (2,4)-(4,4)-(5,5)-(3,5) + MT (6,4)-(6,6)-(4,4)
      //     — symmetric pagoda eaves at top, wide middle roof, and grand tiered temple base!
      solution: [
        placeCenter('SQ', 0, 3, 1),            // Spire: (3,0), (4,1), (3,2), (2,1)
        placeV0('ST1', 4, 3, 2),               // Top left eave: (3,2), (1,2), (2,1)
        placeV0('ST2', 4, 5, 2),               // Top right eave: (5,2), (3,2), (4,1)
        placeV0('LT1', 4, 5, 4),               // Middle roof: (5,4), (1,4), (3,2)
        placeV0('LT2', 4, 4, 6),               // Lower left hall: (4,6), (0,6), (2,4)
        placeCenter('PG', 0, 3.5, 4.5, false), // Center terrace: (2,4), (4,4), (5,5), (3,5)
        placeV0('MT', 2, 6, 4),                // Lower right wing: (6,4), (6,6), (4,4)
      ],
    },
  ];
}

export const PUZZLES = createAllPuzzles();

export function getPuzzlesByDifficulty(difficulty) {
  return PUZZLES.filter((p) => p.difficulty === difficulty);
}

/**
 * Compute bounding box of a list of piece placements (for auto-centering the SVG viewport).
 */
export function getSolutionBounds(solution) {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const p of solution) {
    for (const [vx, vy] of getPieceVertices(p)) {
      if (vx < minX) minX = vx;
      if (vy < minY) minY = vy;
      if (vx > maxX) maxX = vx;
      if (vy > maxY) maxY = vy;
    }
  }
  return { minX, minY, maxX, maxY, width: maxX - minX, height: maxY - minY };
}

/**
 * Compute initial tray positions arranged neatly below the target silhouette.
 */
function buildInitialPieces(solution) {
  const bounds = getSolutionBounds(solution);
  const cx = (bounds.minX + bounds.maxX) / 2;
  const baseY = bounds.maxY + 2.3;
  // Arrange 7 pieces in two tidy rows below the silhouette
  const traySlots = [
    { id: 'LT1', x: cx - 3.6, y: baseY, rot: 0, flipped: false },
    { id: 'LT2', x: cx, y: baseY, rot: 0, flipped: false },
    { id: 'MT', x: cx + 3.2, y: baseY, rot: 0, flipped: false },
    { id: 'ST1', x: cx - 3.6, y: baseY + 2.6, rot: 0, flipped: false },
    { id: 'ST2', x: cx - 1.3, y: baseY + 2.6, rot: 0, flipped: false },
    { id: 'SQ', x: cx + 1.0, y: baseY + 2.5, rot: 0, flipped: false },
    { id: 'PG', x: cx + 3.6, y: baseY + 2.5, rot: 0, flipped: false },
  ];
  return traySlots.map((slot) => ({
    ...slot,
    placed: false,
  }));
}

/**
 * Evaluate current board:
 * - Per-piece overlap flags
 * - Per-piece target coverage ratio (0..1)
 * - Overall target coverage percentage (0..100)
 * - Exact win check: all 7 pieces non-overlapping AND total inside-target area == 16 (within tolerance)
 */
export function evaluateBoard(state) {
  const targetPolys = state.solution.map((p) => getPieceVertices(p));
  const piecePolys = state.pieces.map((p) => getPieceVertices(p));

  const overlapping = new Set();
  for (let i = 0; i < piecePolys.length; i += 1) {
    for (let j = i + 1; j < piecePolys.length; j += 1) {
      const inter = clipPolygon(piecePolys[i], piecePolys[j]);
      if (polygonArea(inter) > AREA_EPS) {
        overlapping.add(state.pieces[i].id);
        overlapping.add(state.pieces[j].id);
      }
    }
  }

  let totalInside = 0;
  let insideCount = 0;
  const pieceStatus = {};

  for (let i = 0; i < state.pieces.length; i += 1) {
    const p = state.pieces[i];
    const def = PIECE_MAP.get(p.id);
    let insideArea = 0;
    for (let j = 0; j < targetPolys.length; j += 1) {
      const inter = clipPolygon(piecePolys[i], targetPolys[j]);
      insideArea += polygonArea(inter);
    }
    const ratio = Math.min(1, insideArea / def.area);
    const fitsTarget = Math.abs(insideArea - def.area) <= AREA_EPS * 2;
    const hasOverlap = overlapping.has(p.id);
    if (fitsTarget && !hasOverlap) {
      insideCount += 1;
    }
    totalInside += insideArea;
    pieceStatus[p.id] = {
      insideRatio: ratio,
      fitsTarget,
      hasOverlap,
    };
  }

  // Only count non-overlapping coverage cleanly; cap at 100
  const coveragePct = overlapping.size === 0
    ? Math.min(100, Math.round((totalInside / TOTAL_AREA) * 100))
    : Math.min(99, Math.round((totalInside / TOTAL_AREA) * 100));

  const won = overlapping.size === 0 && insideCount === PIECE_DEFS.length && Math.abs(totalInside - TOTAL_AREA) <= 0.15;

  return {
    overlapping,
    pieceStatus,
    insideCount,
    coveragePct: won ? 100 : coveragePct,
    won,
  };
}

function clonePieces(pieces) {
  return pieces.map((p) => ({ ...p }));
}

function pushHistory(state) {
  return [
    ...state.history.slice(-49),
    {
      pieces: clonePieces(state.pieces),
      selectedId: state.selectedId,
      moves: state.moves,
    },
  ];
}

export function createInitialState(options = {}) {
  const difficulty = VALID_DIFFICULTIES.includes(options.difficulty) ? options.difficulty : 'easy';
  const group = getPuzzlesByDifficulty(difficulty);
  const rawIdx = Number.isInteger(options.levelIndex) ? options.levelIndex : 0;
  const levelIndex = ((rawIdx % group.length) + group.length) % group.length;
  const puzzle = group[levelIndex];
  const solution = puzzle.solution.map((p) => ({ ...p }));
  const pieces = buildInitialPieces(solution);
  const bounds = getSolutionBounds(solution);

  return {
    difficulty,
    levelIndex,
    puzzleId: puzzle.id,
    nameKey: puzzle.nameKey,
    solution,
    bounds,
    pieces,
    selectedId: 'LT1',
    history: [],
    status: 'playing',
    moves: 0,
    hintsUsed: 0,
  };
}

export function selectPiece(state, pieceId) {
  if (!PIECE_MAP.has(pieceId)) return state;
  return { ...state, selectedId: pieceId };
}

/**
 * Magnetic snapping: snaps a piece's position to nearby target silhouette vertices,
 * other placed piece vertices, or a 0.5 grid when close.
 */
export function snapPiecePosition(state, pieceId, x, y, snapRadius = 0.42) {
  const current = state.pieces.find((p) => p.id === pieceId);
  if (!current) return { x, y, snapped: false };

  const candidateVerts = getPieceVertices({ ...current, x, y });

  // Collect anchor vertices from target solution & other pieces
  const anchors = [];
  for (const sp of state.solution) {
    for (const v of getPieceVertices(sp)) {
      anchors.push(v);
    }
  }
  for (const op of state.pieces) {
    if (op.id === pieceId) continue;
    for (const v of getPieceVertices(op)) {
      anchors.push(v);
    }
  }

  let bestDist = snapRadius;
  let bestDx = 0;
  let bestDy = 0;
  let snapped = false;

  for (const [vx, vy] of candidateVerts) {
    for (const [ax, ay] of anchors) {
      const dist = Math.hypot(ax - vx, ay - vy);
      if (dist < bestDist) {
        bestDist = dist;
        bestDx = ax - vx;
        bestDy = ay - vy;
        snapped = true;
      }
    }
  }

  if (snapped) {
    return {
      x: Number((x + bestDx).toFixed(6)),
      y: Number((y + bestDy).toFixed(6)),
      snapped: true,
    };
  }

  // Gentle 0.5-unit grid snap if within 0.16 units
  const gx = Math.round(x * 2) / 2;
  const gy = Math.round(y * 2) / 2;
  if (Math.hypot(gx - x, gy - y) <= 0.16) {
    return { x: gx, y: gy, snapped: true };
  }

  return { x: Number(x.toFixed(4)), y: Number(y.toFixed(4)), snapped: false };
}

export function movePiece(state, pieceId, x, y, options = {}) {
  if (state.status === 'won') return state;
  const idx = state.pieces.findIndex((p) => p.id === pieceId);
  if (idx === -1) return state;

  const snap = options.snap !== false;
  const pos = snap ? snapPiecePosition(state, pieceId, x, y) : { x, y };
  const prev = state.pieces[idx];
  if (Math.abs(prev.x - pos.x) < 1e-5 && Math.abs(prev.y - pos.y) < 1e-5 && prev.placed) {
    return { ...state, selectedId: pieceId };
  }

  const nextPieces = clonePieces(state.pieces);
  nextPieces[idx] = { ...prev, x: pos.x, y: pos.y, placed: true };

  const recordHistory = options.recordHistory !== false;
  const nextState = {
    ...state,
    pieces: nextPieces,
    selectedId: pieceId,
    history: recordHistory ? pushHistory(state) : state.history,
    moves: recordHistory ? state.moves + 1 : state.moves,
  };

  const evalRes = evaluateBoard(nextState);
  return {
    ...nextState,
    status: evalRes.won ? 'won' : 'playing',
  };
}

export function nudgePiece(state, pieceId, dx, dy) {
  const piece = state.pieces.find((p) => p.id === pieceId);
  if (!piece) return state;
  return movePiece(state, pieceId, piece.x + dx, piece.y + dy, { snap: true });
}

export function rotatePiece(state, pieceId, deltaSteps = 1) {
  if (state.status === 'won') return state;
  const idx = state.pieces.findIndex((p) => p.id === pieceId);
  if (idx === -1) return state;

  const prev = state.pieces[idx];
  const nextRot = (((prev.rot + deltaSteps) % 8) + 8) % 8;
  const nextPieces = clonePieces(state.pieces);
  nextPieces[idx] = { ...prev, rot: nextRot };

  const nextState = {
    ...state,
    pieces: nextPieces,
    selectedId: pieceId,
    history: pushHistory(state),
    moves: state.moves + 1,
  };

  const evalRes = evaluateBoard(nextState);
  return {
    ...nextState,
    status: evalRes.won ? 'won' : 'playing',
  };
}

export function flipPiece(state, pieceId) {
  if (state.status === 'won') return state;
  const def = PIECE_MAP.get(pieceId);
  if (!def || !def.flippable) return state;
  const idx = state.pieces.findIndex((p) => p.id === pieceId);
  if (idx === -1) return state;

  const prev = state.pieces[idx];
  const nextPieces = clonePieces(state.pieces);
  nextPieces[idx] = { ...prev, flipped: !prev.flipped };

  const nextState = {
    ...state,
    pieces: nextPieces,
    selectedId: pieceId,
    history: pushHistory(state),
    moves: state.moves + 1,
  };

  const evalRes = evaluateBoard(nextState);
  return {
    ...nextState,
    status: evalRes.won ? 'won' : 'playing',
  };
}

/**
 * Hint: places one currently misplaced/unplaced piece into an unoccupied canonical slot of the same kind.
 */
export function applyHint(state) {
  if (state.status === 'won') return state;
  const evalRes = evaluateBoard(state);

  // Find which canonical slots are already occupied by a well-placed piece of the same kind
  const occupiedSolIdx = new Set();
  const wellPlacedIds = new Set();

  for (const p of state.pieces) {
    const st = evalRes.pieceStatus[p.id];
    if (st && st.fitsTarget && !st.hasOverlap) {
      const pPoly = getPieceVertices(p);
      const pKind = PIECE_MAP.get(p.id).kind;
      for (let j = 0; j < state.solution.length; j += 1) {
        if (occupiedSolIdx.has(j)) continue;
        if (PIECE_MAP.get(state.solution[j].id).kind !== pKind) continue;
        const inter = clipPolygon(pPoly, getPieceVertices(state.solution[j]));
        if (Math.abs(polygonArea(inter) - PIECE_MAP.get(p.id).area) <= AREA_EPS * 2) {
          occupiedSolIdx.add(j);
          wellPlacedIds.add(p.id);
          break;
        }
      }
    }
  }

  // Pick the first piece not yet matched to a canonical slot
  let targetPiece = state.pieces.find((p) => !wellPlacedIds.has(p.id));
  if (!targetPiece) {
    // Fallback: pick any piece whose current placement doesn't match its own canonical slot
    targetPiece = state.pieces.find((p) => {
      const st = evalRes.pieceStatus[p.id];
      return !st || !st.fitsTarget || st.hasOverlap;
    });
  }
  if (!targetPiece) return state;

  const targetKind = PIECE_MAP.get(targetPiece.id).kind;
  let targetSol = null;
  for (let j = 0; j < state.solution.length; j += 1) {
    if (occupiedSolIdx.has(j)) continue;
    if (PIECE_MAP.get(state.solution[j].id).kind === targetKind) {
      targetSol = state.solution[j];
      break;
    }
  }
  if (!targetSol) {
    targetSol = state.solution.find((sp) => sp.id === targetPiece.id);
  }
  if (!targetSol) return state;

  const nextPieces = clonePieces(state.pieces);
  const idx = nextPieces.findIndex((p) => p.id === targetPiece.id);
  nextPieces[idx] = {
    ...nextPieces[idx],
    x: targetSol.x,
    y: targetSol.y,
    rot: targetSol.rot,
    flipped: targetSol.flipped,
    placed: true,
  };

  const nextState = {
    ...state,
    pieces: nextPieces,
    selectedId: targetPiece.id,
    history: pushHistory(state),
    moves: state.moves + 1,
    hintsUsed: state.hintsUsed + 1,
  };

  const nextEval = evaluateBoard(nextState);
  return {
    ...nextState,
    status: nextEval.won ? 'won' : 'playing',
  };
}

export function undoMove(state) {
  if (!state.history.length) return state;
  const prev = state.history[state.history.length - 1];
  const nextState = {
    ...state,
    pieces: clonePieces(prev.pieces),
    selectedId: prev.selectedId,
    moves: prev.moves,
    history: state.history.slice(0, -1),
  };
  const evalRes = evaluateBoard(nextState);
  return {
    ...nextState,
    status: evalRes.won ? 'won' : 'playing',
  };
}

export function restartCurrentPuzzle(state) {
  return createInitialState({
    difficulty: state.difficulty,
    levelIndex: state.levelIndex,
  });
}
