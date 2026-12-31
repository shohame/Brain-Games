# Game 023: Arithmetic Cage Grid

## Identity
- ID: `023`
- Slug: `arithmetic-grid`
- Category: `Logic grids`
- Title (EN): `Arithmetic Cage Grid`
- Title (HE): `רשת כלובי חשבון`
- Description (EN): `Fill an NxN Latin square with digits 1–N so every bold-outlined cage satisfies its target arithmetic operation (+, −, ×, ÷).`
- Description (HE): `מלאו ריבוע לטיני בגודל NxN בספרות 1–N כך שכל כלוב מודגש מקיים את פעולת החשבון המבוקשת (+, −, ×, ÷).`
- Status: `complete`
- Variant and originality: Classic generic Latin-square arithmetic-cage puzzle (`4×4 Easy`, `5×5 Medium`, `6×6 Hard`) with deterministic seeded generation and exact backtracking MRV uniqueness verification (`countSolutions(puzzle, 2) === 1`). Original clean UI with bold dynamic cage borders, cage clues, pencil notes, live Latin-square & cage-arithmetic validation, undo, and verified hints.

## Rules and objective
- Board: `N×N` grid (`4×4` Easy, `5×5` Medium, `6×6` Hard) partitioned into bold-outlined cages.
- Rules:
  1. Fill every cell with a digit from `1` to `N` such that **no digit repeats in any row or column** (Latin square).
  2. Each cage displays a target number and operator in its top-leftmost cell:
     - `+`: sum of all digits in the cage equals the target.
     - `×`: product of all digits in the cage equals the target.
     - `−` (2-cell cage): absolute difference `|a - b|` equals the target.
     - `÷` (2-cell cage): exact integer quotient `max(a, b) / min(a, b)` equals the target.
     - Bare number (1-cell cage): cell holds that exact digit.
  3. Digits may repeat inside a multi-cell non-collinear cage as long as row and column uniqueness holds.
- Win condition: Every cell is filled `1..N`, no row or column has duplicates, and every cage satisfies its target operation.

## Engine
- File: `games/023-arithmetic-grid/rules.js` (pure ES module, zero DOM/timer/storage dependencies).
- Constants: `VALID_DIFFICULTIES = ['easy', 'medium', 'hard']`, `DIFFICULTY_SIZE = { easy: 4, medium: 5, hard: 6 }`.
- State schema:
  ```js
  {
    difficulty: 'easy' | 'medium' | 'hard',
    size: 4 | 5 | 6,
    seed: string | number,
    cages: Array<{ id: number, cells: [number, number][], op: '+'|'-'|'*'|'/'|'=', target: number }>,
    cellCage: number[][],        // size x size cage ID lookup
    grid: number[][],            // 0 = empty, 1..size = digit
    solution: number[][],        // verified unique solution
    notes: number[][][],
    history: Array<{ grid: number[][], notes: number[][][] }>,
    status: 'playing' | 'won',
    hintsUsed: number,
    moves: number,
  }
  ```
- Exported functions:
  - `evaluateCage(cage, values)`: checks whether a completed cage matches its target & operator.
  - `findSolutions(puzzle, limit = 2)` and `countSolutions(puzzle, limit = 2)`: exact bitmask MRV backtracking solver with early cage pruning.
  - `generatePuzzle(difficulty, rng)`: generates a random Latin square, partitions connected cages with arithmetic clues, and repairs any ambiguity until `countSolutions(puzzle, 2) === 1`.
  - `createInitialState(options = {})` and `createStateFromPuzzle(puzzle, options = {})`.
  - `getBoardStatus(size, cages, grid)`: returns Latin-square duplicate cells, violated completed cages, and `solved` boolean.
  - `setCellValue(state, r, c, digit)`, `toggleCellNote(state, r, c, digit)`, `applyHint(state, preferredPos)`, `undoMove(state)`, `restartCurrentPuzzle(state)`: pure immutable transitions.
- Persistence: `brain-games:v1:game:023` storing `{ version: 1, difficulty, solved: { easy, medium, hard } }` with safe fallback.

## Interface
- Page path: `games/023-arithmetic-grid/index.html`
- Controls: Difficulty selector (`Easy 4×4` / `Medium 5×5` / `Hard 6×6`), New Puzzle, Restart, Undo, Hint, Notes toggle, dynamic `1..N` + Erase numpad, collapsible rules panel.
- Board & Accessibility: Crisp `N×N` grid inside `.ltr-board` with thick bold boundaries strictly separating distinct cages, top-left clue badges (`12×`, `3−`, `2÷`, `7+`), pencil-note mini-grids, live conflict highlights, full keyboard arrow + `1..N` + `Backspace`/`Delete` + `N` controls.
- Responsive breakpoints: Fits cleanly on desktop, 375×667 mobile, and 200% zoom with zero horizontal overflow.

## Artwork
- Functional fallback: Original bold-outlined arithmetic cage grid with crisp typographic operator badges and soft geometric contrast.
- Prompt file: `assets/prompts/023-arithmetic-grid.md` (optional catalog card illustration).
- Missing/corrupt image handling: Optional card thumbnail omitted until reviewed artwork exists; shared SVG card fallback active.

## Acceptance tests
- Unit tests (`games/023-arithmetic-grid/tests/rules.test.mjs`):
  - Generates deterministic uniquely solvable puzzles (`countSolutions === 1`) across `4×4`, `5×5`, and `6×6` with valid Latin-square solutions and exact cage arithmetic.
  - Evaluates all 5 cage operators (`+`, `-`, `*`, `/`, `=`) accurately and detects both row/column duplicates and cage arithmetic violations.
  - Supports pencil notes, undo, verified hints, restart, and transitions to `status: 'won'` on valid completion.
- Browser E2E tests (`games/023-arithmetic-grid/tests/game.spec.mjs`):
  - Open from homepage catalog and direct URL with zero console/network errors.
  - Selects cell, toggles notes, uses Hint & Undo, enters digit via numpad, switches difficulty (`4×4` -> `5×5`), and restarts cleanly.
  - Keyboard digit input & erase, Hebrew RTL with `.ltr-board`, mobile 375x667 no overflow, blocked storage resilience.
- Exact test commands and results:
  - `npm run sync-index`: Synced `index.html` static catalog snapshot with 23 complete games.
  - `npm run validate`: PASSED (`23/120 complete, 0 in_progress, 0 blocked, 97 pending`, registry: 23).
  - `npm test`: `121/121` passed across 27 suites (including 3 unit tests in `games/023-arithmetic-grid/tests/rules.test.mjs`).
  - `npm run test:e2e`: `91/91` passed at root (`/`) and `91/91` passed at subpath (`/Brain-Games`).

## Evidence and handoff
- Implemented complete Arithmetic Cage Grid (4×4 Easy, 5×5 Medium, 6×6 Hard) with deterministic Latin-square cage partitioning + MRV ambiguity-splitting unique-solution generator (`countSolutions === 1`), bold dynamic cage borders, `+ − × ÷ =` validation, pencil notes, undo/hint, bilingual EN/HE UI, unit and Playwright E2E tests, catalog sync, and optional prompt file `assets/prompts/023-arithmetic-grid.md`.
- Next pending game: `024` (`futoshiki`).
