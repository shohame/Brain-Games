# Game 036: Shikaku

## Identity
- ID: `036`
- Slug: `shikaku`
- Category: `Logic grids`
- Title (EN): `Shikaku`
- Title (HE): `שיקאקו (חלוקה למלבנים)`
- Description (EN): `Divide the grid into non-overlapping rectangles so every rectangle contains exactly one number matching its cell area.`
- Description (HE): `חלקו את הלוח למלבנים שאינם חופפים כך שכל מלבן יכיל מספר אחד בלבד השווה לשטחו במשבצות.`
- Status: `complete`
- Variant and originality: Classic Nikoli **Shikaku (Divide by Squares)** across `Easy 5×5`, `Medium 7×7`, and `Hard 9×9` grids with deterministic recursive rectangle partitioning, targeted clue-relocation ambiguity repair, and exact-cover MRV uniqueness verification (`countSolutions === 1`). Supports smooth drag-to-draw rectangles, two-corner click & full keyboard corner selection (`Enter`/`Space`/`Escape`/`Backspace`), right-click & Erase-tool removal, live validity/area tinting, unlimited undo, and verified hints.

## Rules and objective
- Board: `N×N` grid (`5×5` Easy, `7×7` Medium, `9×9` Hard) containing positive integer area clues.
- Rules:
  1. Partition the entire grid into **non-overlapping rectangles** so every cell belongs to a rectangle.
  2. Each rectangle must contain **exactly one numbered clue**.
  3. The **area** (`width × height`) of each rectangle must **equal the number inside it**.
- Controls: Drag from one corner cell to the opposite corner to draw a rectangle (or click/press Enter on the first corner, then click/press Enter on the opposite corner). Drawing over an existing rectangle replaces it cleanly; right-click (or use the `Erase` tool, or press `Backspace`/`Delete`) to remove a rectangle.

## Engine
- File: `games/036-shikaku/rules.js` (pure ES module, zero DOM/timer/storage dependencies).
- Constants: `VALID_DIFFICULTIES = ['easy', 'medium', 'hard']`, `DIFFICULTY_SIZE = { easy: 5, medium: 7, hard: 9 }`.
- State schema:
  ```js
  {
    difficulty: 'easy' | 'medium' | 'hard',
    size: 5 | 7 | 9,
    seed: string | number,
    clues: number[][],       // 0 = blank, >0 = target area
    rects: Array<{ id: number, r1: number, c1: number, r2: number, c2: number }>,
    solution: Array<{ r1: number, c1: number, r2: number, c2: number }>,
    nextRectId: number,
    history: Array<Array<{ id: number, r1: number, c1: number, r2: number, c2: number }>>,
    status: 'playing' | 'won',
    hintsUsed: number,
    moves: number,
  }
  ```
- Exported functions:
  - `normalizeRect(r1, c1, r2, c2)` and `rectsOverlap(a, b)`: canonical rectangle bounds and overlap checks.
  - `evaluateBoard(size, clues, rects)`: checks each placed rectangle for exact 1-clue containment and area match (`validRectIds`, `errorRectIds`), covered cell count, overlap errors, and `solved`.
  - `findSolutions(size, clues, limit = 2)` and `countSolutions(...)`: exact-cover MRV backtracking solver verifying unique Shikaku partitions.
  - `generatePuzzle(difficulty, rng)`: deterministically splits the grid into non-overlapping rectangles, assigns area clues, and applies targeted clue-relocation repair until `countSolutions === 1`.
  - `createInitialState(options = {})`, `createStateFromPuzzle(puzzle, options = {})`, `addRectangle(state, r1, c1, r2, c2)`, `removeRectangleAt(state, r, c)`, `applyHint(state)`, `undoMove(state)`, `restartCurrentPuzzle(state)`.
- Persistence: `brain-games:v1:game:036` storing `{ version: 1, difficulty, solved: { easy, medium, hard } }` with safe fallback.

## Interface
- Page path: `games/036-shikaku/index.html`
- Controls: Difficulty selector (`Easy 5×5` / `Medium 7×7` / `Hard 9×9`), Draw / Erase tool toggle, New Puzzle, Restart, Undo, Hint, collapsible rules panel.
- Board & Accessibility: Crisp CSS grid inside `.ltr-board` with bold per-rectangle perimeter borders, soft pastel fills (distinct per rectangle, coral when invalid), dashed interactive selection preview with live `W×H` dimension readout, live `Covered` and `Valid rectangles` badges, pointer drag + two-click + full keyboard arrow/Enter/Space/Escape/Backspace navigation.
- Responsive breakpoints: Fits cleanly on desktop, 375×667 mobile, and 200% zoom with zero horizontal overflow.

## Artwork
- Functional fallback: Original Mondrian-inspired geometric CSS rectangle-partition grid with crisp bold borders and pastel region fills.
- Prompt file: `assets/prompts/036-shikaku.md` (optional catalog card illustration).
- Missing/corrupt image handling: Optional card thumbnail omitted until reviewed artwork exists; shared SVG card fallback active.

## Acceptance tests
- Unit tests (`games/036-shikaku/tests/rules.test.mjs`):
  - Generates deterministic uniquely solvable Shikaku puzzles (`countSolutions === 1`) across `5×5`, `7×7`, and `9×9`.
  - Accurately evaluates valid vs wrong-area, 0-clue, and multi-clue rectangles, handles overlap replacement, removal, undo, verified hint, restart, and winning transition.
- Browser E2E tests (`games/036-shikaku/tests/game.spec.mjs`):
  - Open from homepage catalog and direct URL with zero console/network errors.
  - Draws a rectangle via two-corner clicks, removes it via Erase tool, uses Hint & Undo, switches difficulty (`5×5` -> `7×7`), and restarts cleanly.
  - Keyboard corner selection + Enter + Backspace, Hebrew RTL with `.ltr-board`, mobile 375x667 no overflow, blocked storage resilience.
- Exact test commands and results:
  - `npm run sync-index`: synced `index.html` static catalog snapshot with 36 complete games.
  - `npm run validate`: PASSED (`36/120 complete, 0 in_progress, 0 blocked, 84 pending`, registry `36`).
  - `npm test`: `170/170` passed (including 4 Shikaku engine tests: deterministic unique generation across `5×5`, `7×7`, `9×9`; wrong-area / clueless / multi-clue detection; overlap replacement, removal, undo, hint, restart, win).
  - `npm run test:e2e`: `130/130` passed at root `/` and `130/130` passed at `/Brain-Games` (including 3 Shikaku E2E tests: catalog & direct launch, two-corner draw, Erase tool, Hint/Undo/Restart, difficulty switch, keyboard corner selection + Backspace, Hebrew RTL with `.ltr-board`, mobile `375x667`, blocked storage).

## Evidence and handoff
- Implemented complete Game `036-shikaku`, registered in `games.json`, synced `index.html`, and updated catalog, status, and development log.
- Next pending game: `037` (`fillomino`).
