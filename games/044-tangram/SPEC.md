# Game 044: Tangram

## Identity
- ID: `044`
- Slug: `tangram`
- Category: `Spatial puzzles`
- Title (EN): `Tangram`
- Title (HE): `טנגרם`
- Description (EN): `Arrange all seven classic geometric tans—rotating in 45° steps and flipping the parallelogram—to fill 12 original silhouettes with zero overlap.`
- Description (HE): `סדרו את שבעת חלקי הטנגרם הקלאסיים—בסיבובי 45° והיפוך המקבילית—כדי למלא 12 צלליות מקוריות ללא חפיפה.`
- Status: `complete`
- Variant and originality: Classic 7-piece **Tangram** featuring **12 original target silhouettes** (4 Easy, 4 Medium, 4 Hard) verified by exact **Sutherland–Hodgman convex polygon clipping** (`clipPolygon`) so **any** valid non-overlapping arrangement covering the target silhouette is accepted (not just a single canonical piece assignment). Includes magnetic vertex snapping, 45° rotation, parallelogram flip, exact placement Hint, Undo, Reset, and full mouse/touch/keyboard controls.

## Rules and objective
- Pieces (total area = 16 square units):
  - 2 Large Right Triangles (`LT1`, `LT2`, area 4 each)
  - 1 Medium Right Triangle (`MT`, area 2)
  - 2 Small Right Triangles (`ST1`, `ST2`, area 1 each)
  - 1 Square (`SQ`, area 2)
  - 1 Parallelogram (`PG`, area 2, flippable)
- Rules:
  1. Place all 7 tans inside the dark target silhouette.
  2. Pieces may be rotated in 45° increments; the parallelogram may also be flipped.
  3. No two pieces may overlap, and no piece may extend outside the silhouette.
  4. **Win**: All 7 pieces are placed with zero overlap and 100% coverage of the target silhouette.
- Controls: Drag pieces directly on the canvas (magnetic snapping aligns vertices on release), or select a piece (`1`–`7` / click), move with Arrow keys (`Shift+Arrow` for fine steps), rotate with `Q`/`E` or `R`, and flip with `F`.

## Engine
- File: `games/044-tangram/rules.js` (pure ES module, zero DOM/timer/storage dependencies).
- Constants: `VALID_DIFFICULTIES = ['easy', 'medium', 'hard']`, `PIECE_DEFS` (7 classic tans), `PUZZLES` (12 original silhouettes, 4 per difficulty).
- Geometry helpers:
  - `getPieceVertices(piece)`: transforms local centered vertices by `rot * 45°` and `flipped`, translated to `(x, y)`.
  - `clipPolygon(subject, clip)` and `polygonArea(poly)`: exact Sutherland–Hodgman convex polygon intersection & area.
  - `evaluateBoard(state)`: computes per-piece overlap flags, per-piece target coverage ratio, total coverage percentage, and exact `won` condition.
  - `snapPiecePosition(state, pieceId, x, y)`: snaps dragged piece vertices to nearby silhouette vertices, other placed piece vertices, or the 0.5 grid.
- Exported functions:
  - `createInitialState(options = {})`
  - `selectPiece(state, pieceId)`
  - `movePiece(state, pieceId, x, y, options = {})`
  - `nudgePiece(state, pieceId, dx, dy)`
  - `rotatePiece(state, pieceId, deltaSteps = 1)`
  - `flipPiece(state, pieceId)`
  - `applyHint(state)`
  - `undoMove(state)`
  - `restartCurrentPuzzle(state)`
- Persistence: `brain-games:v1:game:044` storing `{ version: 1, difficulty, levelIndex, cleared: string[] }` with safe fallback.

## Interface
- Page path: `games/044-tangram/index.html`
- Controls: Difficulty selector (`Easy` / `Medium` / `Hard`), Silhouette selector (`1`–`4`), Next Puzzle, Rotate -45°, Rotate +45°, Flip, Hint, Undo, Reset, and piece selector pills (`1`–`7`).
- Board & Accessibility: Interactive SVG canvas inside `.ltr-board` displaying the crisp target silhouette, color-coded geometric tans with subtle bevel strokes, overlap warning highlights, live `Coverage`, `Placed`, `Moves`, and `Cleared` pills, and full pointer + keyboard controls.
- Responsive breakpoints: Fits cleanly on desktop, 375×667 mobile, and 200% zoom with zero horizontal overflow.

## Artwork
- Functional fallback: Crisp vector SVG silhouettes and vibrant flat-shaded geometric tans with subtle inner bevels and selection rings.
- Prompt file: `assets/prompts/044-tangram.md` (optional catalog card illustration).
- Missing/corrupt image handling: Optional card thumbnail omitted until reviewed artwork exists; shared SVG card fallback active.

## Acceptance tests
- Unit tests (`games/044-tangram/tests/rules.test.mjs`):
  - Verifies ALL 12 original silhouettes have exact total area 16, zero internal overlap among canonical pieces, and pass `evaluateBoard` as won.
  - Verifies alternative valid tilings (e.g. swapping `LT1` and `LT2`, rotating `SQ` by 90°) are accepted as valid wins.
  - Verifies overlap detection, out-of-bounds rejection, 45° rotation, parallelogram flipping, magnetic snapping, Hint solving, Undo, and Reset.
- Browser E2E tests (`games/044-tangram/tests/game.spec.mjs`):
  - Open from homepage catalog and direct URL with zero console/network errors.
  - Selects pieces, rotates/flips, uses Hint & Undo, switches silhouettes & difficulties, and resets cleanly.
  - Keyboard controls (`1`–`7`, Arrow keys, `R`, `F`), Hebrew RTL with `.ltr-board`, mobile 375x667 no overflow, blocked storage resilience.
- Exact test commands and results:
  - `npm run validate`: passed (44/120 complete, 0 in_progress, 0 blocked, 76 pending; registry: 44; `index.html` synced)
  - `npm test`: passed (201/201 tests across 48 suites, including all 12 original silhouettes verified with exact area 16 and zero internal overlap, plus alternative valid tiling acceptance)
  - `npm run test:e2e`: passed (154/154 at `/` and 154/154 at `/Brain-Games`)

## Evidence and handoff
- All 12 original Tangram silhouettes (4 Easy, 4 Medium, 4 Hard) verified via exact Sutherland–Hodgman polygon clipping, registered in `games.json`, synced to `index.html`, and verified across desktop, mobile 375x667, Hebrew RTL, keyboard, and blocked-storage E2E tests.
- Next action: implement game `045` (`pentomino-packing`).
