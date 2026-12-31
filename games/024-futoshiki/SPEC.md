# Game 024: Futoshiki

## Identity
- ID: `024`
- Slug: `futoshiki`
- Category: `Logic grids`
- Title (EN): `Futoshiki`
- Title (HE): `פוטושיקי (אי-שוויון)`
- Description (EN): `Fill an NxN Latin square with digits 1–N while satisfying every horizontal and vertical less-than / greater-than inequality sign.`
- Description (HE): `מלאו ריבוע לטיני בגודל NxN בספרות 1–N תוך שמירה על כל סימני הגדול-מ וקטן-מ האופקיים והאנכיים.`
- Status: `complete`
- Variant and originality: Classic Japanese **Futoshiki** across `4×4 Easy`, `5×5 Medium`, and `6×6 Hard` boards with deterministic seeded generation, ambiguity-repair + redundancy pruning, and exact MRV uniqueness verification (`countSolutions(puzzle, 2) === 1`). Features crisp gap-rendered inequality markers that highlight violations live, pencil notes, undo, verified hints, and full keyboard + numpad controls.

## Rules and objective
- Board: `N×N` grid (`4×4` Easy, `5×5` Medium, `6×6` Hard) with locked starting digits and inequality signs (`<`, `>`, `∧`, `∨`) placed between selected orthogonally adjacent cells.
- Rules:
  1. Fill every empty cell with a digit `1..N` so **no digit repeats in any row or column** (Latin square).
  2. Every inequality sign between two adjacent cells must hold:
     - `<` means left cell < right cell; `>` means left cell > right cell.
     - `∧` means top cell < bottom cell; `∨` means top cell > bottom cell.
  3. Locked starting givens cannot be overwritten.
- Win condition: Every cell is filled `1..N`, every row and column contains distinct digits `1..N`, and every marked inequality is satisfied.

## Engine
- File: `games/024-futoshiki/rules.js` (pure ES module, zero DOM/timer/storage dependencies).
- Constants: `VALID_DIFFICULTIES = ['easy', 'medium', 'hard']`, `DIFFICULTY_SIZE = { easy: 4, medium: 5, hard: 6 }`.
- State schema:
  ```js
  {
    difficulty: 'easy' | 'medium' | 'hard',
    size: 4 | 5 | 6,
    seed: string | number,
    givens: number[][],          // 0 = editable, 1..size = locked clue
    hSigns: string[][],          // size x (size-1): '' | '<' | '>'
    vSigns: string[][],          // (size-1) x size: '' | '<' (top<bottom) | '>' (top>bottom)
    grid: number[][],
    solution: number[][],        // verified unique solution
    notes: number[][][],
    history: Array<{ grid: number[][], notes: number[][][] }>,
    status: 'playing' | 'won',
    hintsUsed: number,
    moves: number,
  }
  ```
- Exported functions:
  - `findSolutions(puzzle, limit = 2)` and `countSolutions(puzzle, limit = 2)`: exact bitmask MRV backtracking solver checking Latin-square uniqueness and all adjacent inequality bounds.
  - `generatePuzzle(difficulty, rng)`: generates a shuffled Latin square, constructs minimal inequalities + givens, and verifies `countSolutions(puzzle, 2) === 1`.
  - `createInitialState(options = {})` and `createStateFromPuzzle(puzzle, options = {})`.
  - `getBoardStatus(size, hSigns, vSigns, grid)`: returns duplicate cells, violated inequality edges (`hBad`, `vBad`), `conflictCells`, and `solved`.
  - `setCellValue(state, r, c, digit)`, `toggleCellNote(state, r, c, digit)`, `applyHint(state, preferredPos)`, `undoMove(state)`, `restartCurrentPuzzle(state)`: pure immutable transitions.
- Persistence: `brain-games:v1:game:024` storing `{ version: 1, difficulty, solved: { easy, medium, hard } }` with safe fallback.

## Interface
- Page path: `games/024-futoshiki/index.html`
- Controls: Difficulty selector (`Easy 4×4` / `Medium 5×5` / `Hard 6×6`), New Puzzle, Restart, Undo, Hint, Notes toggle, dynamic `1..N` + Erase numpad, collapsible rules panel.
- Board & Accessibility: Spaced `(2N−1)×(2N−1)` board inside `.ltr-board` placing crisp SVG inequality chevrons in the gaps between rounded square cells, live red highlights on violated inequalities and duplicate digits, locked-given distinction, pencil notes, keyboard arrow + `1..N` + `Backspace`/`Delete` + `N` controls.
- Responsive breakpoints: Fits cleanly on desktop, 375×667 mobile, and 200% zoom with zero horizontal overflow.

## Artwork
- Functional fallback: Original Japanese paper-and-ink rounded tile grid with bold vermilion/indigo inequality chevrons.
- Prompt file: `assets/prompts/024-futoshiki.md` (optional catalog card illustration).
- Missing/corrupt image handling: Optional card thumbnail omitted until reviewed artwork exists; shared SVG card fallback active.

## Acceptance tests
- Unit tests (`games/024-futoshiki/tests/rules.test.mjs`):
  - Generates deterministic uniquely solvable puzzles (`countSolutions === 1`) across `4×4`, `5×5`, and `6×6` with valid Latin-square solutions matching all givens and inequalities.
  - Rejects editing fixed givens without mutation; detects row/column duplicates and both horizontal and vertical inequality violations accurately.
  - Supports pencil notes, undo, verified hints, restart, and transitions to `status: 'won'` on valid completion.
- Browser E2E tests (`games/024-futoshiki/tests/game.spec.mjs`):
  - Open from homepage catalog and direct URL with zero console/network errors.
  - Selects empty cell, toggles notes, uses Hint & Undo, switches difficulty (`4×4` -> `5×5`), and restarts cleanly.
  - Keyboard digit input & erase, Hebrew RTL with `.ltr-board`, mobile 375x667 no overflow, blocked storage resilience.
- Exact test commands and results:
  - `npm run sync-index`: Synced `index.html` static catalog snapshot with 24 complete games.
  - `npm run validate`: PASSED (`24/120 complete, 0 in_progress, 0 blocked, 96 pending`, registry: 24).
  - `npm test`: `124/124` passed across 28 suites (including 3 unit tests in `games/024-futoshiki/tests/rules.test.mjs`).
  - `npm run test:e2e`: `94/94` passed at root (`/`) and `94/94` passed at subpath (`/Brain-Games`).

## Evidence and handoff
- Implemented complete Futoshiki (4×4 Easy, 5×5 Medium, 6×6 Hard) with deterministic MRV inequality-pruning unique-solution generator (`countSolutions === 1`), SVG gap inequality chevrons with live violation highlights, pencil notes, undo/hint, bilingual EN/HE UI, unit and Playwright E2E tests, catalog sync, and optional prompt file `assets/prompts/024-futoshiki.md`.
- Next pending game: `025` (`nonogram`).
