# Game 033: Binary Puzzle (Takuzu)

## Identity
- ID: `033`
- Slug: `binary-puzzle`
- Category: `Logic grids`
- Title (EN): `Binary Puzzle`
- Title (HE): `חידה בינארית (0 ו-1)`
- Description (EN): `Fill every cell with 0 or 1 so rows and columns have equal counts, no three identical digits sit side by side, and every row and column is unique.`
- Description (HE): `מלאו כל משבצת ב-0 או 1 כך שבכל שורה ועמודה יהיו כמויות שוות, ללא שלישייה רצופה זהה וללא שורות או עמודות זהות.`
- Status: `complete`
- Variant and originality: Classic **Binary Puzzle (Takuzu / Binairo)** across `Easy 6×6`, `Medium 8×8`, and `Hard 10×10` grids with deterministic valid-row backtracking generation, clue pruning, and exact triple/balance/uniqueness propagation + MRV backtracking verification (`countSolutions === 1`). Features color-coded `0`/`1` chips, click-cycle & direct `0`/`1` tools, live `No triples`, `Balanced`, and `Unique lines` badges, unlimited undo, verified hints, and full keyboard input (`0`, `1`, `Backspace`, arrows).

## Rules and objective
- Board: Even `N×N` grid (`6×6` Easy, `8×8` Medium, `10×10` Hard) with locked pre-filled `0` and `1` clues.
- Rules:
  1. **No triples**: Never place three identical digits (`000` or `111`) consecutively in any row or column.
  2. **Equal balance**: Every row and every column must contain exactly `N / 2` zeros and `N / 2` ones.
  3. **Unique lines**: No two completed rows may be identical, and no two completed columns may be identical.
- Controls: Click any open cell (or focus + Enter/Space) to cycle `empty → 0 → 1 → empty` (or apply the active `0` / `1` tool); right-click cycles in reverse; type `0`, `1`, or `Backspace`/`Delete` directly on focused cells.

## Engine
- File: `games/033-binary-puzzle/rules.js` (pure ES module, zero DOM/timer/storage dependencies).
- Constants: `VALID_DIFFICULTIES = ['easy', 'medium', 'hard']`, `DIFFICULTY_SIZE = { easy: 6, medium: 8, hard: 10 }`, cell values `EMPTY = -1`, `ZERO = 0`, `ONE = 1`.
- State schema:
  ```js
  {
    difficulty: 'easy' | 'medium' | 'hard',
    size: 6 | 8 | 10,
    seed: string | number,
    givens: number[][],      // -1 open, 0 or 1 locked clue
    grid: number[][],        // -1 empty, 0 or 1 filled
    solution: number[][],    // 0 or 1 complete valid grid
    history: number[][][],
    status: 'playing' | 'won',
    hintsUsed: number,
    moves: number,
  }
  ```
- Exported functions:
  - `evaluateBoard(grid)`: detects all `000`/`111` triple cells (`tripleCells`), over-balanced rows/columns (`balanceErrorRows`, `balanceErrorCols`), duplicate completed rows/columns (`duplicateRows`, `duplicateCols`), remaining empty count, and `solved`.
  - `findSolutions(givens, limit = 2)` and `countSolutions(givens, limit = 2)`: exact triple/balance/uniqueness propagation + MRV backtracking solver verifying unique Binary Puzzle solutions.
  - `generatePuzzle(difficulty, rng)`: deterministically constructs a valid complete Binary Puzzle via precomputed valid lines, then prunes clues while strictly maintaining `countSolutions(givens, 2) === 1`.
  - `createInitialState(options = {})`, `createStateFromPuzzle(puzzle, options = {})`, `setCellValue(state, r, c, value)`, `cycleCellValue(state, r, c, reverse = false)`, `applyHint(state)`, `undoMove(state)`, `restartCurrentPuzzle(state)`.
- Persistence: `brain-games:v1:game:033` storing `{ version: 1, difficulty, solved: { easy, medium, hard } }` with safe fallback.

## Interface
- Page path: `games/033-binary-puzzle/index.html`
- Controls: Difficulty selector (`Easy 6×6` / `Medium 8×8` / `Hard 10×10`), Cycle / `0` / `1` tool toggle, New Puzzle, Restart, Undo, Hint, collapsible rules panel.
- Board & Accessibility: Crisp CSS grid inside `.ltr-board` with distinct cobalt `0` tiles, warm amber `1` tiles, locked bold styling for givens, coral highlights on triples, over-balanced lines, and duplicate rows/columns, live `Empty`, `No triples`, `Balanced`, and `Unique lines` pills, and full keyboard arrow/`0`/`1`/`Backspace` controls.
- Responsive breakpoints: Fits cleanly on desktop, 375×667 mobile, and 200% zoom with zero horizontal overflow.

## Artwork
- Functional fallback: Minimalist geometric CSS grid with high-contrast cobalt `0` and warm amber `1` tiles.
- Prompt file: `assets/prompts/033-binary-puzzle.md` (optional catalog card illustration).
- Missing/corrupt image handling: Optional card thumbnail omitted until reviewed artwork exists; shared SVG card fallback active.

## Acceptance tests
- Unit tests (`games/033-binary-puzzle/tests/rules.test.mjs`):
  - Generates deterministic uniquely solvable Binary Puzzles (`countSolutions === 1`) across `6×6`, `8×8`, and `10×10`.
  - Accurately flags horizontal/vertical `000` & `111` triples, over-balanced rows/columns, and duplicate completed rows/columns.
  - Rejects edits on locked givens and out-of-bounds coordinates; supports cycling, undo, verified hint, restart, and winning transition.
- Browser E2E tests (`games/033-binary-puzzle/tests/game.spec.mjs`):
  - Open from homepage catalog and direct URL with zero console/network errors.
  - Cycles cell values, switches `0`/`1` tools, uses Hint & Undo, switches difficulty (`6×6` -> `8×8`), and restarts cleanly.
  - Keyboard `0`/`1`/`Backspace` input, Hebrew RTL with `.ltr-board`, mobile 375x667 no overflow, blocked storage resilience.
- Exact test commands and results:
  - `npm run sync-index`: synced `index.html` static catalog snapshot with 33 complete games.
  - `npm run validate`: PASSED (`33/120 complete, 0 in_progress, 0 blocked, 87 pending`, registry `33`).
  - `npm test`: `158/158` passed (37 suites, including 4 Binary Puzzle engine tests verifying deterministic unique-solution generation across `6×6`, `8×8`, `10×10`, triple/balance/duplicate-line detection, given protection, cycling, undo, hint, and win state).
  - `npm run test:e2e`: `121/121` passed at root `/` and `121/121` passed at `/Brain-Games` (including 3 Binary Puzzle E2E tests covering catalog & direct launch, cycling/direct `0`/`1` tools, Hint/Undo/Restart, difficulty switch, keyboard `0`/`1`/`Backspace`, Hebrew RTL with `.ltr-board`, mobile `375x667`, and blocked storage).

## Evidence and handoff
- Implemented complete Game `033-binary-puzzle` (`rules.js`, `i18n.js`, `game.css`, `game.js`, `index.html`, unit & E2E tests, optional artwork prompt `assets/prompts/033-binary-puzzle.md`), registered in `games.json`, synced `index.html`, and updated `docs/GAME_CATALOG.md`, `docs/PROJECT_STATUS.md`, and `docs/DEVELOPMENT_LOG.md`.
- Next pending game: `034` (`star-battle`).
