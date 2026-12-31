# Game 025: Nonogram

## Identity
- ID: `025`
- Slug: `nonogram`
- Category: `Logic grids`
- Title (EN): `Nonogram`
- Title (HE): `נונוגרם (שחור ופתור)`
- Description (EN): `Shade grid cells to match the contiguous run-length clues on every row and column and reveal the hidden pattern.`
- Description (HE): `צבעו משבצות בלוח בהתאם לרמזי הרצפים של כל שורה ועמודה וגלו את התבנית הנסתרת.`
- Status: `complete`
- Variant and originality: Classic **Nonogram (Picture Cross)** across `Easy 5×5`, `Medium 7×7`, and `Hard 10×10` grids with an exact line-propagation + backtracking uniqueness solver (`countSolutions === 1`). Features Fill (`■`) and Cross-out (`×`) tools, right-click cross-out, live satisfied/over-filled row & column clue indicators, 5×5 quadrant guides on 10×10 boards, unlimited undo, verified hints, and full keyboard controls.

## Rules and objective
- Board: `N×N` grid (`5×5` Easy, `7×7` Medium, `10×10` Hard) with numeric run-length clues along the left of each row and above each column.
- Clues: Each sequence of numbers lists the lengths of contiguous shaded blocks in that row or column in order, separated by at least one empty cell (`0` means no shaded cells in that line).
- Controls:
  - **Fill (`■`)**: Shade a cell (left-click in Fill mode, or press `Space`/`Enter`).
  - **Cross (`×`)**: Mark a cell as known-empty for deduction (left-click in Cross mode, right-click any cell, or press `X`). Crosses are visual helpers and do not affect win validation.
- Win condition: Every row's contiguous shaded runs exactly match its row clues AND every column's contiguous shaded runs exactly match its column clues.

## Engine
- File: `games/025-nonogram/rules.js` (pure ES module, zero DOM/timer/storage dependencies).
- Constants: `VALID_DIFFICULTIES = ['easy', 'medium', 'hard']`, `DIFFICULTY_SIZE = { easy: 5, medium: 7, hard: 10 }`, cell values `EMPTY = 0`, `FILLED = 1`, `CROSSED = 2`.
- State schema:
  ```js
  {
    difficulty: 'easy' | 'medium' | 'hard',
    size: 5 | 7 | 10,
    seed: string | number,
    rowClues: number[][],
    colClues: number[][],
    grid: number[][],            // 0 = blank, 1 = filled, 2 = crossed
    solution: number[][],        // 0 or 1, verified unique solution
    history: number[][][],
    status: 'playing' | 'won',
    hintsUsed: number,
    moves: number,
  }
  ```
- Exported functions:
  - `computeLineClues(line)`: derives contiguous run-length clues (`[0]` when all empty).
  - `findSolutions(rowClues, colClues, limit = 2)` and `countSolutions(rowClues, colClues, limit = 2)`: exact line-propagation + backtracking solver verifying unique solvability.
  - `generatePuzzle(difficulty, rng)`: generates a balanced pattern and repairs any ambiguity until `countSolutions(rowClues, colClues, 2) === 1`.
  - `createInitialState(options = {})` and `createStateFromSolution(solution, options = {})`.
  - `getLineStatuses(rowClues, colClues, grid)`: returns per-row and per-column `'pending' | 'matched' | 'error'` statuses and overall `solved` boolean.
  - `setCellState(state, r, c, value)`, `applyHint(state, preferredPos)`, `undoMove(state)`, `restartCurrentPuzzle(state)`: pure immutable transitions.
- Persistence: `brain-games:v1:game:025` storing `{ version: 1, difficulty, solved: { easy, medium, hard } }` with safe fallback.

## Interface
- Page path: `games/025-nonogram/index.html`
- Controls: Difficulty selector (`Easy 5×5` / `Medium 7×7` / `Hard 10×10`), Fill (`■`) / Cross (`×`) tool toggle, New Puzzle, Restart, Undo, Hint, collapsible rules panel.
- Board & Accessibility: Crisp clue headers aligned above columns and left of rows inside `.ltr-board`, 5-cell block dividers on 10×10 boards, live clue completion styling (emerald check / coral error), pointer drag-to-paint, right-click cross-out, full keyboard arrow + `Space`/`Enter` + `X` + `Backspace` controls.
- Responsive breakpoints: Fits cleanly on desktop, 375×667 mobile, and 200% zoom with zero horizontal overflow.

## Artwork
- Functional fallback: Original high-contrast pixel-art grid with crisp clue headers, deep indigo filled blocks, and subtle cross-out glyphs.
- Prompt file: `assets/prompts/025-nonogram.md` (optional catalog card illustration).
- Missing/corrupt image handling: Optional card thumbnail omitted until reviewed artwork exists; shared SVG card fallback active.

## Acceptance tests
- Unit tests (`games/025-nonogram/tests/rules.test.mjs`):
  - `computeLineClues` handles empty, single-run, multi-run, and full lines accurately.
  - Generates deterministic uniquely solvable puzzles (`countSolutions === 1`) across `5×5`, `7×7`, and `10×10`.
  - Validates row/column clue match, flags over-filled lines as errors, treats cross-outs (`2`) as non-filled, and supports undo, verified hint, restart, and win completion.
- Browser E2E tests (`games/025-nonogram/tests/game.spec.mjs`):
  - Open from homepage catalog and direct URL with zero console/network errors.
  - Toggles Fill/Cross tools, marks cells, uses Hint & Undo, switches difficulty (`5×5` -> `7×7`), and restarts cleanly.
  - Keyboard arrows + Space/X play, Hebrew RTL with `.ltr-board`, mobile 375x667 no overflow, blocked storage resilience.
- Exact test commands and results:
  - `npm run sync-index`: Synced `index.html` static catalog snapshot with 25 complete games.
  - `npm run validate`: PASSED (`25/120 complete, 0 in_progress, 0 blocked, 95 pending`, registry: 25).
  - `npm test`: `127/127` passed across 29 suites (including 3 unit tests in `games/025-nonogram/tests/rules.test.mjs`).
  - `npm run test:e2e`: `97/97` passed at root (`/`) and `97/97` passed at subpath (`/Brain-Games`).

## Evidence and handoff
- Implemented complete Nonogram (5×5 Easy, 7×7 Medium, 10×10 Hard) with deterministic line-propagation + backtracking unique-solution generator (`countSolutions === 1`), Fill/Cross tools, right-click cross-out, live clue satisfaction/error feedback, 5×5 block guides, undo/hint, bilingual EN/HE UI, unit and Playwright E2E tests, catalog sync, and optional prompt file `assets/prompts/025-nonogram.md`.
- Next pending game: `026` (`hitori`).
