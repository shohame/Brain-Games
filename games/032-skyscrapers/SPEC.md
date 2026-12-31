# Game 032: Skyscrapers

## Identity
- ID: `032`
- Slug: `skyscrapers`
- Category: `Logic grids`
- Title (EN): `Skyscrapers`
- Title (HE): `גורדי שחקים`
- Description (EN): `Fill the city grid with building heights 1–N so every row and column has distinct heights and matches the number of visible skyscrapers from each street edge.`
- Description (HE): `מלאו את רשת העיר בגבהי בניינים 1 עד N כך שבכל שורה ועמודה יופיע כל גובה פעם אחת, בהתאם למספר גורדי השחקים הנראים מכל קצה רחוב.`
- Status: `complete`
- Variant and originality: Classic **Skyscrapers (Towers)** across `Easy 4×4`, `Medium 5×5`, and `Hard 6×6` grids with deterministic random Latin-square generation, edge-clue pruning, and exact permutation-filtered MRV backtracking uniqueness verification (`countSolutions === 1`). Features proportional building-height bars inside cells, live edge visibility clue states, pencil notes with automatic peer pruning, duplicate-height conflict alerts, unlimited undo, verified hints, on-screen keypad, and full keyboard navigation.

## Rules and objective
- Board: `N×N` city block grid (`4×4` Easy, `5×5` Medium, `6×6` Hard) surrounded by visibility clues on the top, bottom, left, and right edges.
- Rules:
  1. **Latin square**: Place building heights `1` through `N` so every row and every column contains each height **exactly once**.
  2. **Edge visibility**: A clue along an edge states how many buildings are **visible** looking along that row or column from that side. Taller buildings block all shorter buildings behind them (for example, `2 4 1 3` shows `2` buildings from the left—heights 2 and 4—and `2` buildings from the right—heights 3 and 4).
  3. Blank edges impose no extra visibility constraint.
- Controls: Click any cell (or navigate with Arrow keys), then type `1`–`N` or use the keypad. Toggle `Notes` (or press `N`) for pencil candidates; `Backspace`/`Delete`/`0` clears a cell.

## Engine
- File: `games/032-skyscrapers/rules.js` (pure ES module, zero DOM/timer/storage dependencies).
- Constants: `VALID_DIFFICULTIES = ['easy', 'medium', 'hard']`, `DIFFICULTY_SIZE = { easy: 4, medium: 5, hard: 6 }`.
- State schema:
  ```js
  {
    difficulty: 'easy' | 'medium' | 'hard',
    size: 4 | 5 | 6,
    seed: string | number,
    clues: { top: number[], bottom: number[], left: number[], right: number[] }, // 0 = unclued
    givens: number[][],      // 0 = open, 1..N = locked given
    grid: number[][],        // 0 = empty, 1..N = player entry
    notes: number[][][],
    solution: number[][],
    history: Array<{ grid: number[][], notes: number[][][] }>,
    status: 'playing' | 'won',
    hintsUsed: number,
    moves: number,
  }
  ```
- Exported functions:
  - `countVisible(line)`: exact skyline visibility counter for a 1D sequence of positive heights.
  - `evaluateBoard(size, clues, grid)`: detects row/column duplicate heights (`duplicateCells`), evaluates each edge clue (`ok` / `err` / `open`), checks completeness, and returns `solved`.
  - `findSolutions(size, clues, givens, limit = 2)` and `countSolutions(...)`: exact permutation-filtered MRV backtracking solver verifying unique Skyscrapers solutions.
  - `generatePuzzle(difficulty, rng)`: deterministically builds a random Latin square, derives visibility clues, and prunes redundant edge clues while preserving `countSolutions === 1`.
  - `createInitialState(options = {})`, `createStateFromPuzzle(puzzle, options = {})`, `setCellValue(state, r, c, value)`, `toggleNote(state, r, c, digit)`, `applyHint(state, preferredPos)`, `undoMove(state)`, `restartCurrentPuzzle(state)`.
- Persistence: `brain-games:v1:game:032` storing `{ version: 1, difficulty, solved: { easy, medium, hard } }` with safe fallback.

## Interface
- Page path: `games/032-skyscrapers/index.html`
- Controls: Difficulty selector (`Easy 4×4` / `Medium 5×5` / `Hard 6×6`), New Puzzle, Restart, Notes toggle, Undo, Hint, on-screen `1..N` + Erase keypad, collapsible rules panel.
- Board & Accessibility: Framed `(N+2)×(N+2)` city skyline grid inside `.ltr-board` with top/bottom/left/right clue headers, proportional architectural height bars inside filled cells, emerald/coral clue feedback, coral duplicate highlights, live `Empty cells`, `Latin square`, and `Visibility` status badges, and full keyboard input.
- Responsive breakpoints: Fits cleanly on desktop, 375×667 mobile, and 200% zoom with zero horizontal overflow.

## Artwork
- Functional fallback: Architectural city-block CSS grid with height-scaled skyline bars and crisp edge sightline clue badges.
- Prompt file: `assets/prompts/032-skyscrapers.md` (optional catalog card illustration).
- Missing/corrupt image handling: Optional card thumbnail omitted until reviewed artwork exists; shared SVG card fallback active.

## Acceptance tests
- Unit tests (`games/032-skyscrapers/tests/rules.test.mjs`):
  - Verifies `countVisible` across ascending, descending, and mixed skylines.
  - Generates deterministic uniquely solvable Skyscrapers puzzles (`countSolutions === 1`) across `4×4`, `5×5`, and `6×6`.
  - Detects duplicate row/column heights and edge visibility mismatches; supports pencil notes with peer pruning, undo, verified hint, restart, and winning transition.
- Browser E2E tests (`games/032-skyscrapers/tests/game.spec.mjs`):
  - Open from homepage catalog and direct URL with zero console/network errors.
  - Supports Notes, keypad digit entry, Hint, Undo, difficulty switch (`4×4` -> `5×5`), and Restart.
  - Keyboard digit input & Backspace, Hebrew RTL with `.ltr-board`, mobile 375x667 no overflow, blocked storage resilience.
- Exact test commands and results:
  - `npm run sync-index`: synced `index.html` static catalog snapshot with 32 complete games.
  - `npm run validate`: PASSED (`32/120 complete, 0 in_progress, 0 blocked, 88 pending`, registry `32`).
  - `npm test`: `154/154` passed (36 suites, including 5 Skyscrapers engine tests verifying `countVisible`, deterministic unique-solution generation across `4×4`, `5×5`, `6×6`, duplicate & sightline validation, pencil notes with peer pruning, undo, hint, and win state).
  - `npm run test:e2e`: `118/118` passed at root `/` and `118/118` passed at `/Brain-Games` (including 3 Skyscrapers E2E tests covering catalog & direct launch, Notes/keypad/Hint/Undo/Restart, difficulty switch, keyboard digit input, Hebrew RTL with `.ltr-board`, mobile `375x667`, and blocked storage).

## Evidence and handoff
- Implemented complete Game `032-skyscrapers` (`rules.js`, `i18n.js`, `game.css`, `game.js`, `index.html`, unit & E2E tests, optional artwork prompt `assets/prompts/032-skyscrapers.md`), registered in `games.json`, synced `index.html`, and updated `docs/GAME_CATALOG.md`, `docs/PROJECT_STATUS.md`, and `docs/DEVELOPMENT_LOG.md`.
- Next pending game: `033` (`binary-puzzle`).
