# Game 030: Akari (Light Up)

## Identity
- ID: `030`
- Slug: `akari`
- Category: `Logic grids`
- Title (EN): `Akari (Light Up)`
- Title (HE): `אקארי (הדלקת אורות)`
- Description (EN): `Place glowing lamps on white squares to illuminate the entire grid without two lamps shining on each other, while matching every numbered black wall.`
- Description (HE): `הציבו מנורות במשבצות הלבנות כדי להאיר את כל הלוח בלי שמנורות יאירו זו על זו, בהתאם למספרים על הקירות השחורים.`
- Status: `complete`
- Variant and originality: Classic Nikoli **Akari / Light Up** across `Easy 5×5`, `Medium 7×7`, and `Hard 9×9` grids with deterministic wall/lamp generation, clue pruning, and exact propagation + MRV backtracking uniqueness verification (`countSolutions(board, 2) === 1`). Features warm real-time light beams, Lamp (`💡`) and Cross-out (`×`) tools, live conflict/wall/illumination badges, unlimited undo, verified hints, and full keyboard arrow/Enter/X navigation.

## Rules and objective
- Board: `N×N` grid (`5×5` Easy, `7×7` Medium, `9×9` Hard) containing white squares, unnumbered black walls, and numbered black walls (`0`–`4`).
- Rules:
  1. Place lamps in white squares. Each lamp lights its own square and projects horizontal and vertical beams until blocked by a black wall or the board edge.
  2. **No two lamps may illuminate each other** (no clear horizontal or vertical line of sight between two lamps).
  3. **Every white square must be illuminated** by at least one lamp.
  4. **Every numbered black wall (`0`–`4`) must have that exact count of orthogonally adjacent lamps**.
- Controls: Click any white square (or focus + Enter/Space) to place/remove with the active tool (`Lamp` or `No-lamp ×`); right-click (or press `X`) to toggle the `×` helper mark directly.

## Engine
- File: `games/030-akari/rules.js` (pure ES module, zero DOM/timer/storage dependencies).
- Constants: `VALID_DIFFICULTIES = ['easy', 'medium', 'hard']`, `DIFFICULTY_SIZE = { easy: 5, medium: 7, hard: 9 }`, board cell codes `WHITE = -2`, `WALL = -1`, `0..4`, and player mark codes `EMPTY = 0`, `LAMP = 1`, `CROSS = 2`.
- State schema:
  ```js
  {
    difficulty: 'easy' | 'medium' | 'hard',
    size: 5 | 7 | 9,
    seed: string | number,
    board: number[][],      // -2 white, -1 plain wall, 0..4 numbered wall
    marks: number[][],      // 0 empty, 1 lamp, 2 cross-out mark (ignored on walls)
    solution: number[][],   // 0 or 1 lamp matrix
    history: number[][][],
    status: 'playing' | 'won',
    hintsUsed: number,
    moves: number,
  }
  ```
- Exported functions:
  - `evaluateBoard(board, marks)`: computes illuminated cell grid, conflicting lamp pairs (`conflictLamps`), satisfied/error numbered walls, unlit white cell count, and `solved`.
  - `findSolutions(board, limit = 2)` and `countSolutions(board, limit = 2)`: exact constraint-propagation + MRV backtracking solver verifying unique Akari solutions.
  - `generatePuzzle(difficulty, rng)`: constructs a valid wall layout and non-conflicting full illumination cover, computes exact wall numbers, and prunes redundant wall clues while strictly preserving `countSolutions(board, 2) === 1`.
  - `createInitialState(options = {})`, `createStateFromBoard(board, solution, options = {})`, `setCellMark(state, r, c, value)`, `applyHint(state)`, `undoMove(state)`, `restartCurrentPuzzle(state)`.
- Persistence: `brain-games:v1:game:030` storing `{ version: 1, difficulty, solved: { easy, medium, hard } }` with safe fallback.

## Interface
- Page path: `games/030-akari/index.html`
- Controls: Difficulty selector (`Easy 5×5` / `Medium 7×7` / `Hard 9×9`), Lamp / No-lamp (`×`) tool toggle, New Puzzle, Restart, Undo, Hint, collapsible rules panel.
- Board & Accessibility: Crisp CSS grid inside `.ltr-board` with dark architectural wall tiles, warm golden illumination rays, SVG glowing bulb icons, coral conflict highlights on mutually shining lamps, emerald/coral numbered wall states, live `Lit cells`, `Walls`, and `No conflicts` status pills, and keyboard arrow/Enter/Space/`X` controls.
- Responsive breakpoints: Fits cleanly on desktop, 375×667 mobile, and 200% zoom with zero horizontal overflow.

## Artwork
- Functional fallback: Original CSS grid board with golden light-beam shading and inline SVG filament lamp icons.
- Prompt file: `assets/prompts/030-akari.md` (optional catalog card illustration).
- Missing/corrupt image handling: Optional card thumbnail omitted until reviewed artwork exists; shared SVG card fallback active.

## Acceptance tests
- Unit tests (`games/030-akari/tests/rules.test.mjs`):
  - Generates deterministic uniquely solvable Akari puzzles (`countSolutions === 1`) across `5×5`, `7×7`, and `9×9`.
  - Accurately computes illumination rays stopped by walls, detects mutually illuminating lamps across clear corridors, ignores lamps separated by a wall, and flags wall clue over/under counts.
  - Supports cross-out marks (`2` ignored for lighting), undo, verified hint, restart, wall-click rejection, and winning transition.
- Browser E2E tests (`games/030-akari/tests/game.spec.mjs`):
  - Open from homepage catalog and direct URL with zero console/network errors.
  - Places lamps illuminating row/col rays, toggles cross-out marks, uses Hint & Undo, switches difficulty (`5×5` -> `7×7`), and restarts cleanly.
  - Keyboard navigation + Enter/X, Hebrew RTL with `.ltr-board`, mobile 375x667 no overflow, blocked storage resilience.
- Exact test commands and results:
  - `npm run sync-index`: synced `index.html` static catalog snapshot with 30 complete games.
  - `npm run validate`: PASSED (`30/120 complete, 0 in_progress, 0 blocked, 90 pending`, registry `30`).
  - `npm test`: `145/145` passed (34 suites, including 4 Akari engine tests verifying unique-solution generation across `5×5`, `7×7`, `9×9`, wall-stopped ray illumination, lamp glare conflicts, wall clue evaluation, cross-out marks, undo, hint, and win state).
  - `npm run test:e2e`: `112/112` passed at root `/` and `112/112` passed at `/Brain-Games` (including 3 Akari E2E tests covering catalog & direct launch, Lamp/Cross tools, Hint/Undo/Restart, difficulty switch, keyboard input, Hebrew RTL with `.ltr-board`, mobile `375x667`, and blocked storage).

## Evidence and handoff
- Implemented complete Game `030-akari` (`rules.js`, `i18n.js`, `game.css`, `game.js`, `index.html`, unit & E2E tests, optional artwork prompt `assets/prompts/030-akari.md`), registered in `games.json`, synced `index.html`, and updated `docs/GAME_CATALOG.md`, `docs/PROJECT_STATUS.md`, and `docs/DEVELOPMENT_LOG.md`.
- Next pending game: `031` (`tents-and-trees`).
