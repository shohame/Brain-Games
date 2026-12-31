# Game 021: Sudoku

## Identity
- ID: `021`
- Slug: `sudoku`
- Category: `Logic grids`
- Title (EN): `Sudoku`
- Title (HE): `סודוקו`
- Description (EN): `Fill every row, column, and 3x3 box with digits 1–9 without repeats in uniquely solvable generated puzzles.`
- Description (HE): `מלאו כל שורה, עמודה וריבוע 3x3 בספרות 1–9 ללא חזרות בחידות בעלות פתרון יחיד.`
- Status: `complete`
- Variant and originality: Classic 9×9 **Sudoku** with deterministic seeded generation and backtracking MRV uniqueness verification (`countSolutions(grid, 2) === 1`) across Easy, Medium, and Hard difficulties. Includes pencil candidate notes, automatic peer-note pruning, live duplicate-conflict highlighting, unlimited undo, exact single-cell hint, and keyboard + on-screen numpad controls.

## Rules and objective
- Board: 9×9 grid subdivided into nine 3×3 boxes.
- Givens: Locked starting clues (cannot be edited or erased).
- Goal: Fill every empty cell with a digit from `1` to `9` such that each row, each column, and each 3×3 box contains every digit `1`–`9` exactly once.
- Features:
  - **Notes mode** (`N` key or button): Toggle small candidate pencil marks `1`–`9` in any empty editable cell; entering a digit automatically removes that digit from peer notes in the same row, column, and 3×3 box.
  - **Conflict indicator**: Highlights any cell violating row, column, or 3×3 box uniqueness in real time.
  - **Hint**: Fills one empty or incorrect cell (preferring the currently selected cell if editable and not yet matching the solution) with its verified unique-solution digit.
  - **Undo**: Reverts previous cell edits and note toggles step by step.
  - **Restart** resets the current puzzle to its initial givens; **New Puzzle** generates a fresh uniquely solvable board at the selected difficulty.

## Engine
- File: `games/021-sudoku/rules.js` (pure ES module, zero DOM/timer/storage dependencies).
- Constants: `SIZE = 9`, `BOX = 3`, `VALID_DIFFICULTIES = ['easy', 'medium', 'hard']`, `TARGET_REMOVALS = { easy: 40, medium: 48, hard: 54 }`.
- State schema:
  ```js
  {
    difficulty: 'easy' | 'medium' | 'hard',
    seed: string | number,
    givens: number[][],          // 9x9; 0 = editable, 1..9 = fixed clue
    grid: number[][],            // 9x9; 0 = empty, 1..9 = current digit
    solution: number[][],        // 9x9; verified unique solution
    notes: number[][][],         // 9x9 arrays of sorted candidate digits 1..9
    history: Array<{ grid: number[][], notes: number[][][] }>,
    status: 'playing' | 'won',
    mistakes: number,
    hintsUsed: number,
    moves: number,
  }
  ```
- Exported functions:
  - `countSolutions(grid, limit = 2)`: bitmask MRV backtracking counter returning `0`, `1`, or `limit`.
  - `solveSudoku(grid)`: returns solved 9×9 grid or `null`.
  - `generatePuzzle(difficulty, rng)`: generates a complete valid solution and removes clues while strictly preserving `countSolutions(puzzle, 2) === 1`.
  - `createInitialState(options = {})`: creates a fresh uniquely solvable puzzle for `{ difficulty, seed }`.
  - `createStateFromPuzzle(givens, solution, options = {})`: helper for deterministic testing of conflicts, notes, hints, undo, and win completion.
  - `getConflicts(grid)`: returns `Set<string>` of `"r,c"` keys for cells sharing a duplicate digit in any row, column, or 3×3 box.
  - `setCellValue(state, r, c, digit)`: pure update (digit `0..9`, rejects givens, prunes peer notes, updates `status: 'won'` when grid is full & conflict-free).
  - `toggleCellNote(state, r, c, digit)`: pure note toggle on empty editable cells.
  - `applyHint(state, preferredPos)`: fills one verified solution digit without mutating input state.
  - `undoMove(state)` and `restartCurrentPuzzle(state)`: pure history rollback and puzzle reset.
- Persistence: `brain-games:v1:game:021` storing `{ version: 1, difficulty, solved: { easy, medium, hard } }` with safe fallback.

## Interface
- Page path: `games/021-sudoku/index.html`
- Controls: Difficulty selector (`Easy` / `Medium` / `Hard`), New Puzzle, Restart, Undo, Hint, Notes toggle, Erase, on-screen `1`–`9` numpad with remaining-count badges, collapsible rules panel.
- Board & Accessibility: Crisp 9×9 grid inside `.ltr-board` with bold 3×3 box borders, distinct styling for givens vs player entries, peer & same-digit highlights, conflict markers, 3×3 mini pencil-note grid inside cells, full keyboard arrow + `1`–`9` + `Backspace`/`Delete` + `N` shortcuts.
- Responsive breakpoints: Fits cleanly on desktop, 375×667 mobile, and 200% zoom with zero horizontal overflow.

## Artwork
- Functional fallback: Original high-contrast typographic Sudoku board with bold 3×3 box dividers, crisp tabular numerals, and structured pencil-mark sub-grids.
- Prompt file: `assets/prompts/021-sudoku.md` (optional catalog card illustration).
- Missing/corrupt image handling: Optional card thumbnail omitted until reviewed artwork exists; shared SVG card fallback active.

## Acceptance tests
- Unit tests (`games/021-sudoku/tests/rules.test.mjs`):
  - Generated puzzles across `easy`, `medium`, and `hard` have valid complete solutions, match all givens, are deterministic for fixed seed, and satisfy `countSolutions(givens, 2) === 1`.
  - Rejects editing fixed givens without mutation; detects row, column, and 3×3 box duplicate conflicts accurately.
  - Pencil notes toggle cleanly and auto-prune from row/col/box peers when a digit is placed; undo and restart restore prior state cleanly.
  - Hint fills a verified digit and completing all 81 valid cells triggers `status: 'won'`.
- Browser E2E tests (`games/021-sudoku/tests/game.spec.mjs`):
  - Open from homepage catalog and direct URL with zero console/network errors.
  - Selects empty cell, toggles pencil notes, enters a digit via numpad, uses Hint & Undo, switches difficulty, and restarts cleanly.
  - Keyboard arrows + digit input, Hebrew RTL with `.ltr-board`, mobile 375x667 no overflow, blocked storage resilience.
- Exact test commands and results:
  - `npm run sync-index`: Synced `index.html` static catalog snapshot with 21 complete games.
  - `npm run validate`: PASSED (`21/120 complete, 0 in_progress, 0 blocked, 99 pending`, registry: 21).
  - `npm test`: `115/115` passed across 25 suites (including 4 unit tests in `games/021-sudoku/tests/rules.test.mjs`).
  - `npm run test:e2e`: `85/85` passed at root (`/`) and `85/85` passed at subpath (`/Brain-Games`).

## Evidence and handoff
- Implemented complete 9×9 Sudoku with deterministic MRV backtracking generator verifying strict uniqueness (`countSolutions === 1`) across Easy/Medium/Hard, pencil notes with automatic peer pruning, live duplicate-conflict highlighting, unlimited undo, exact hint, bilingual EN/HE UI, unit and Playwright E2E tests, catalog sync, and optional prompt file `assets/prompts/021-sudoku.md`.
- Next pending game: `022` (`kakuro`).
