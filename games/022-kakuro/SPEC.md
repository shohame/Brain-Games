# Game 022: Kakuro

## Identity
- ID: `022`
- Slug: `kakuro`
- Category: `Logic grids`
- Title (EN): `Kakuro`
- Title (HE): `קאקורו`
- Description (EN): `Fill intersecting horizontal and vertical runs with distinct digits 1–9 whose sums match the diagonal clue cells.`
- Description (HE): `מלאו שורות ועמודות מצטלבות בספרות שונות 1–9 שסכומן תואם לרמזים האלכסוניים.`
- Status: `complete`
- Variant and originality: Classic **Kakuro (Cross Sums)** across three grid difficulties (`Easy 5×5`, `Medium 6×6`, `Hard 7×7`) with deterministic seeded generation and exact backtracking uniqueness verification (`countSolutions(puzzle, 2) === 1`). Features diagonal-split clue cells, active-run highlighting with live sum progress helper, pencil notes, duplicate/sum conflict detection, unlimited undo, verified single-cell hints, and full keyboard + numpad controls.

## Rules and objective
- Board: Grid of dark clue/block cells and white fillable cells.
  - A diagonal-split clue cell displays a **right clue** (top-right) for the contiguous horizontal run immediately to its right and/or a **down clue** (bottom-left) for the contiguous vertical run immediately below it.
- Rules:
  1. Enter a digit `1`–`9` in every white cell.
  2. Within any single contiguous horizontal or vertical run, **all digits must be distinct** (no repeats in the same run).
  3. The sum of the digits in each run must equal its clue number.
- Win condition: Every white cell is filled and every horizontal and vertical run satisfies both distinctness and exact target sum.

## Engine
- File: `games/022-kakuro/rules.js` (pure ES module, zero DOM/timer/storage dependencies).
- Constants: `VALID_DIFFICULTIES = ['easy', 'medium', 'hard']`, `TEMPLATES` (crossword-style masks for `5×5`, `6×6`, `7×7`).
- State schema:
  ```js
  {
    difficulty: 'easy' | 'medium' | 'hard',
    seed: string | number,
    rows: number,
    cols: number,
    layout: string[],            // '#' = block/clue, '.' = playable white cell
    clues: Array<Array<null | { right?: number, down?: number }>>,
    runs: Array<{ id: number, dir: 'across' | 'down', sum: number, cells: [number, number][] }>,
    grid: number[][],            // 0 = empty/block, 1..9 = entered digit
    solution: number[][],        // verified unique solution
    notes: number[][][],
    history: Array<{ grid: number[][], notes: number[][][] }>,
    status: 'playing' | 'won',
    hintsUsed: number,
    moves: number,
  }
  ```
- Exported functions:
  - `extractRuns(layout)`: derives all contiguous across & down runs from a template mask.
  - `countSolutions(puzzle, limit = 2)`: exact bitmask MRV + sum-bounds backtracking counter returning `0`, `1`, or `limit`.
  - `generatePuzzle(difficulty, rng)`: generates a valid digit fill over a symmetric template and verifies `countSolutions(puzzle, 2) === 1`.
  - `createInitialState(options = {})`: creates a uniquely solvable Kakuro puzzle for `{ difficulty, seed }`.
  - `createStateFromPuzzle(puzzle, options = {})`: helper for deterministic testing.
  - `getRunStatus(runs, grid)`: returns duplicate conflicts, sum-error runs, and exact `solved` boolean.
  - `setCellValue(state, r, c, digit)`, `toggleCellNote(state, r, c, digit)`, `applyHint(state, preferredPos)`, `undoMove(state)`, `restartCurrentPuzzle(state)`: pure immutable state transitions.
- Persistence: `brain-games:v1:game:022` storing `{ version: 1, difficulty, solved: { easy, medium, hard } }` with safe fallback.

## Interface
- Page path: `games/022-kakuro/index.html`
- Controls: Difficulty selector (`Easy 5×5` / `Medium 6×6` / `Hard 7×7`), New Puzzle, Restart, Undo, Hint, Notes toggle, on-screen `1`–`9` + Erase numpad, collapsible rules panel.
- Board & Accessibility: Crisp slate-and-ivory grid inside `.ltr-board` with SVG diagonal-split clue cells, active across/down run highlight, live run-sum indicator bar, conflict highlights (duplicates or mismatched/overflowing sums), keyboard arrow navigation skipping block cells, digits `1`–`9`, `Backspace`/`Delete`, `N` for notes.
- Responsive breakpoints: Fits cleanly on desktop, 375×667 mobile, and 200% zoom with zero horizontal overflow.

## Artwork
- Functional fallback: Original slate-indigo diagonal clue cells with crisp high-contrast numeric typography and structured pencil-note cells.
- Prompt file: `assets/prompts/022-kakuro.md` (optional catalog card illustration).
- Missing/corrupt image handling: Optional card thumbnail omitted until reviewed artwork exists; shared SVG card fallback active.

## Acceptance tests
- Unit tests (`games/022-kakuro/tests/rules.test.mjs`):
  - Generates deterministic uniquely solvable puzzles (`countSolutions === 1`) across `easy`, `medium`, and `hard`; solutions satisfy all run sums and distinct-digit rules.
  - Rejects editing blocked/clue cells without mutation; detects duplicate digits within a run, overflowing partial sums, and completed wrong-sum runs.
  - Supports pencil notes, undo, hint, restart, and transitions to `status: 'won'` when every run matches its target sum with distinct digits.
- Browser E2E tests (`games/022-kakuro/tests/game.spec.mjs`):
  - Open from homepage catalog and direct URL with zero console/network errors.
  - Selects white cell, toggles notes, uses Hint & Undo, enters a digit via numpad, switches difficulty, and restarts cleanly.
  - Keyboard digit input & erase, Hebrew RTL with `.ltr-board`, mobile 375x667 no overflow, blocked storage resilience.
- Exact test commands and results:
  - `npm run sync-index`: Synced `index.html` static catalog snapshot with 22 complete games.
  - `npm run validate`: PASSED (`22/120 complete, 0 in_progress, 0 blocked, 98 pending`, registry: 22).
  - `npm test`: `118/118` passed across 26 suites (including 3 unit tests in `games/022-kakuro/tests/rules.test.mjs`).
  - `npm run test:e2e`: `88/88` passed at root (`/`) and `88/88` passed at subpath (`/Brain-Games`).

## Evidence and handoff
- Implemented complete Kakuro (5×5 Easy, 6×6 Medium, 7×7 Hard) with deterministic MRV solver + ambiguity-breaking unique-solution generator (`countSolutions === 1`), SVG diagonal clue cells, active-run sum helper, pencil notes, duplicate/sum conflict checks, undo/hint, bilingual EN/HE UI, unit and Playwright E2E tests, catalog sync, and optional prompt file `assets/prompts/022-kakuro.md`.
- Next pending game: `023` (`arithmetic-grid`).
