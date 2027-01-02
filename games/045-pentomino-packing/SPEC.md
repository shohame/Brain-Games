# Game 045: Pentomino Packing

## Identity
- ID: `045`
- Slug: `pentomino-packing`
- Category: `Spatial puzzles`
- Title (EN): `Pentomino Packing`
- Title (HE): `אריזת פנטומינו`
- Description (EN): `Rotate and flip five-cell pentomino shapes to tile target boards completely with zero overlap, from 4-piece warmups to full 12-piece classics.`
- Description (HE): `סובבו והפכו צורות פנטומינו בנות 5 משבצות כדי לרצף את הלוח במלואו ללא חפיפה, מחימום של 4 חלקים ועד אתגרי 12 חלקים מלאים.`
- Status: `complete`
- Variant and originality: Classic **Pentomino Packing** with **12 original verified board challenges** (4 Easy with 4–6 pieces, 4 Medium with 7–9 pieces including holed boards, 4 Hard using all 12 classic pentominoes on `6×10`, `5×12`, `4×15`, and `8×8` center-hole boards). Powered by an exact backtracking solver with MRV + mod-5 connected-component pruning (`solvePentominoes`) that verifies every board and powers live context-aware hints.

## Rules and objective
- Pieces: Subset (Easy/Medium) or full set of all 12 free pentominoes (`F, I, L, N, P, T, U, V, W, X, Y, Z`), each composed of 5 orthogonally connected unit squares.
- Rules:
  1. Select an unplaced pentomino from the tray.
  2. Rotate in 90° increments (`R` / `Q` / `E`) or reflect/flip (`F`) as needed.
  3. Place it onto open target cells—pieces must stay strictly inside the target region and never overlap.
  4. Click any placed piece on the board to pick it back up and reposition it.
  5. **Win**: Cover every target cell on the board using all available pieces with zero overlaps.

## Engine
- File: `games/045-pentomino-packing/rules.js` (pure ES module, zero DOM/timer/storage dependencies).
- Constants: `VALID_DIFFICULTIES = ['easy', 'medium', 'hard']`, `PENTOMINOES` (12 canonical 5-cell shapes with distinct colors), `PUZZLES` (12 verified board layouts).
- Exported functions:
  - `transformCells(cells, rot, flipped)`: normalizes rotated/reflected coordinates to `(0, 0)` origin.
  - `getUniqueOrientations(pieceId)`: enumerates all distinct `(rot, flipped)` orientations of a pentomino.
  - `createInitialState(options = {})`
  - `selectPiece(state, pieceId)`
  - `rotateSelected(state, delta = 1)`
  - `flipSelected(state)`
  - `canPlacePiece(state, pieceId, anchorR, anchorC, rot, flipped)`
  - `placePiece(state, pieceId, anchorR, anchorC)`
  - `removePiece(state, pieceId)`
  - `solvePentominoes(state, maxNodes = 80000)`: exact MRV + mod-5 island-pruned backtracking solver.
  - `applyHint(state)`
  - `undoMove(state)`
  - `restartCurrentPuzzle(state)`
- Persistence: `brain-games:v1:game:045` storing `{ version: 1, difficulty, levelIndex, cleared: string[] }` with safe fallback.

## Interface
- Page path: `games/045-pentomino-packing/index.html`
- Controls: Difficulty selector (`Easy` / `Medium` / `Hard`), Board selector (`1`–`4`), Next Board, Rotate -90°, Rotate +90°, Flip, Hint, Undo, Reset, and visual pentomino tray with live orientation previews.
- Board & Accessibility: Crisp CSS grid inside `.ltr-board` with hover ghost placement preview, blocked/hole tiles, color-coded placed pentominoes, live `Covered`, `Pieces`, `Moves`, and `Cleared` pills, and full pointer + keyboard controls.
- Responsive breakpoints: Fits cleanly on desktop, 375×667 mobile, and 200% zoom with zero horizontal overflow.

## Artwork
- Functional fallback: Tactile color-coded CSS pentomino tiles with beveled highlights and mini-SVG tray piece previews.
- Prompt file: `assets/prompts/045-pentomino-packing.md` (optional catalog card illustration).
- Missing/corrupt image handling: Optional card thumbnail omitted until reviewed artwork exists; shared SVG card fallback active.

## Acceptance tests
- Unit tests (`games/045-pentomino-packing/tests/rules.test.mjs`):
  - Verifies all 12 pentominoes have 5 connected cells and expected symmetry counts (1, 2, 4, or 8 orientations).
  - Verifies all 12 puzzle boards have exact target cell count `5 * pieces.length` and are solvable by `solvePentominoes`.
  - Verifies placement, overlap & out-of-bounds rejection, hole rejection, pickup/removal, rotation, reflection, hint solving, undo, and restart.
- Browser E2E tests (`games/045-pentomino-packing/tests/game.spec.mjs`):
  - Open from homepage catalog and direct URL with zero console/network errors.
  - Selects, rotates, flips, places & removes pieces, uses Hint & Undo, switches boards & difficulties, and resets cleanly.
  - Keyboard controls (Arrow cursor, `Enter`, `R`, `F`), Hebrew RTL with `.ltr-board`, mobile 375x667 no overflow, blocked storage resilience.
- Exact test commands and results:
  - `npm run validate`: passed (45/120 complete, 0 in_progress, 0 blocked, 75 pending; registry: 45; `index.html` synced)
  - `npm test`: passed (205/205 tests across 49 suites, including all 12 pentominoes symmetry counts and all 12 boards verified solvable by `solvePentominoes`)
  - `npm run test:e2e`: passed (157/157 at `/` and 157/157 at `/Brain-Games`)

## Evidence and handoff
- All 12 Pentomino Packing boards (4 Easy, 4 Medium, 4 Hard including `6×10`, `5×12`, `4×15`, and `8×8` center-hole) verified solvable by `solvePentominoes`, registered in `games.json`, synced to `index.html`, and verified across desktop, mobile 375x667, Hebrew RTL, keyboard, and blocked-storage E2E tests.
- Next action: implement game `046` (`traffic-puzzle`).
