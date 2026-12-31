# Game 026: Hitori

## Identity
- ID: `026`
- Slug: `hitori`
- Category: `Logic grids`
- Title (EN): `Hitori`
- Title (HE): `היטורי (Hitori)`
- Description (EN): `Shade duplicate numbers so no row or column repeats, no two shaded squares touch orthogonally, and all white squares stay connected.`
- Description (HE): `השחירו מספרים כפולים כך שלא יהיו חזרות בשורות ובעמודות, שתי משבצות מושחרות לא יגעו זו בזו, וכל הלבנות יישארו מחוברות.`
- Status: `complete`
- Variant and originality: Classic Japanese **Hitori** across `Easy 5×5`, `Medium 6×6`, and `Hard 8×8` grids with deterministic seeded generation and exact constraint-propagation + backtracking uniqueness verification (`countSolutions(numbers, 2) === 1`). Features Shade (`■`) and Circle-keep (`○`) tools, right-click circling, live rule-by-rule feedback (duplicates, touching blacks, disconnected whites), unlimited undo, verified hints, and full keyboard controls.

## Rules and objective
- Board: `N×N` grid (`5×5` Easy, `6×6` Medium, `8×8` Hard) completely filled with numbers `1..N`.
- Three Hitori rules:
  1. **No repeats**: Every unshaded (white) number in a row or column must be unique.
  2. **No touching blacks**: Shaded (black) cells cannot share a horizontal or vertical edge (diagonal corners are allowed).
  3. **Connected white region**: All unshaded (white) cells must form one single orthogonally connected area (no isolated pockets).
- Controls:
  - Click (or press `Space`/`Enter`) to Shade (`■`) or Circle (`○`, confirming a kept white cell), or right-click / press `C` to Circle directly.
- Win condition: All three Hitori rules hold simultaneously across the entire grid.

## Engine
- File: `games/026-hitori/rules.js` (pure ES module, zero DOM/timer/storage dependencies).
- Constants: `VALID_DIFFICULTIES = ['easy', 'medium', 'hard']`, `DIFFICULTY_SIZE = { easy: 5, medium: 6, hard: 8 }`, cell states `UNMARKED = 0`, `SHADED = 1`, `CIRCLED = 2`.
- State schema:
  ```js
  {
    difficulty: 'easy' | 'medium' | 'hard',
    size: 5 | 6 | 8,
    seed: string | number,
    numbers: number[][],         // size x size digits 1..size
    marks: number[][],           // 0 = unmarked, 1 = shaded, 2 = circled
    solution: boolean[][],       // true = shaded, false = unshaded (unique solution)
    history: number[][][],
    status: 'playing' | 'won',
    hintsUsed: number,
    moves: number,
  }
  ```
- Exported functions:
  - `isWhiteConnected(size, isShadedFn)`: BFS flood-fill confirming all unshaded cells form 1 orthogonal component.
  - `findSolutions(numbers, limit = 2)` and `countSolutions(numbers, limit = 2)`: exact propagation + backtracking solver verifying unique Hitori solutions.
  - `generatePuzzle(difficulty, rng)`: builds a valid independent non-disconnecting shaded mask over a random Latin square, populates shaded duplicates, and repairs ambiguities until `countSolutions(numbers, 2) === 1`.
  - `createInitialState(options = {})` and `createStateFromNumbers(numbers, solution, options = {})`.
  - `evaluateBoard(numbers, marks)`: returns `{ duplicateCells, adjacentBlackCells, whiteConnected, solved }`.
  - `setCellMark(state, r, c, mark)`, `applyHint(state, preferredPos)`, `undoMove(state)`, `restartCurrentPuzzle(state)`: pure immutable transitions.
- Persistence: `brain-games:v1:game:026` storing `{ version: 1, difficulty, solved: { easy, medium, hard } }` with safe fallback.

## Interface
- Page path: `games/026-hitori/index.html`
- Controls: Difficulty selector (`Easy 5×5` / `Medium 6×6` / `Hard 8×8`), Shade (`■`) / Circle (`○`) tool toggle, New Puzzle, Restart, Undo, Hint, collapsible rules panel.
- Board & Accessibility: Crisp `N×N` grid inside `.ltr-board` with dark ink-shaded tiles, emerald-ringed confirmed white tiles, live 3-rule status pills (No Duplicates / No Touching Blacks / Whites Connected), keyboard arrow + `Space`/`Enter` + `C` + `Backspace` controls.
- Responsive breakpoints: Fits cleanly on desktop, 375×667 mobile, and 200% zoom with zero horizontal overflow.

## Artwork
- Functional fallback: Original Japanese charcoal-and-ivory Hitori tile grid with crisp tabular numerals, ink-shaded cells, and emerald confirmation circles.
- Prompt file: `assets/prompts/026-hitori.md` (optional catalog card illustration).
- Missing/corrupt image handling: Optional card thumbnail omitted until reviewed artwork exists; shared SVG card fallback active.

## Acceptance tests
- Unit tests (`games/026-hitori/tests/rules.test.mjs`):
  - Generates deterministic uniquely solvable Hitori puzzles (`countSolutions === 1`) across `5×5`, `6×6`, and `8×8`.
  - Accurately detects unshaded row/column duplicates, orthogonally adjacent shaded cells, and disconnected white regions (while allowing diagonal shaded neighbors).
  - Supports circling, undo, verified hints, restart, and transitions to `status: 'won'` when all three Hitori rules hold.
- Browser E2E tests (`games/026-hitori/tests/game.spec.mjs`):
  - Open from homepage catalog and direct URL with zero console/network errors.
  - Toggles Shade/Circle tools, updates rule badges, uses Hint & Undo, switches difficulty (`5×5` -> `6×6`), and restarts cleanly.
  - Keyboard arrows + Enter/C controls, Hebrew RTL with `.ltr-board`, mobile 375x667 no overflow, blocked storage resilience.
- Exact test commands and results:
  - `npm run sync-index`: Synced `index.html` static catalog snapshot with 26 complete games.
  - `npm run validate`: PASSED (`26/120 complete, 0 in_progress, 0 blocked, 94 pending`, registry: 26).
  - `npm test`: `130/130` passed across 30 suites (including 3 unit tests in `games/026-hitori/tests/rules.test.mjs`).
  - `npm run test:e2e`: `100/100` passed at root (`/`) and `100/100` passed at subpath (`/Brain-Games`).

## Evidence and handoff
- Implemented complete Hitori (5×5 Easy, 6×6 Medium, 8×8 Hard) with deterministic propagation + backtracking unique-solution generator (`countSolutions === 1`), Shade/Circle tools, live 3-rule status pills (No Repeats, No Touching Blacks, Whites Connected), undo/hint, bilingual EN/HE UI, unit and Playwright E2E tests, catalog sync, and optional prompt file `assets/prompts/026-hitori.md`.
- Next pending game: `027` (`hashiwokakero`).
