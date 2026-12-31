# Game 002: Four in a Row

## Identity
- ID: `002`
- Slug: `connect-four`
- Category: `Board strategy`
- Title (EN): `Four in a Row`
- Title (HE): `ארבע בשורה`
- Description (EN): `Drop discs into a 7x6 grid under gravity; first to align four wins.`
- Description (HE): `הפילו דיסקיות ללוח 7x6 בכוח הכבידה; הראשון שיוצר רצף של ארבע מנצח.`
- Status: `complete`
- Variant and originality: Classic 7-column by 6-row gravity disc-dropping strategy game with original accessible disc patterns (not color-only), local two-player mode, and three AI difficulty levels (easy, medium, hard alpha-beta).

## Rules and objective
- Setup: Empty 7 columns (0..6, left to right) by 6 rows (0..5, top to bottom). Player 1 (`R` / Red) moves first, Player 2 (`Y` / Yellow) moves second.
- Turn order: On each turn, the active player selects a column `0..6`. Their disc falls under gravity to the lowest unoccupied row in that column.
- Illegal actions: Dropping into a full column (top row `row = 0` already occupied), an out-of-range column, or after the game has ended is rejected without mutating state.
- Win condition: First player to align 4 or more of their discs consecutively horizontally, vertically, diagonally down-right (`\`), or diagonally up-right (`/`) wins immediately. Winning cells are highlighted.
- Draw condition: Only when all 42 cells are filled with no winning alignment of four.
- Scoring: Persisted tally of Red wins, Yellow wins, and draws.
- Undo / Hints: Excluded in favor of standard competitive turn rules.

## Engine
- File: `games/002-connect-four/rules.js` (pure ES module, zero DOM/timer/storage dependencies).
- Constants: `ROWS = 6`, `COLS = 7`, `CONNECT = 4`.
- State schema:
  ```js
  {
    rows: 6,
    cols: 7,
    board: Array<Array<null | 'R' | 'Y'>>, // 6 rows x 7 cols; row 0 is top, row 5 is bottom
    currentPlayer: 'R' | 'Y',
    status: 'playing' | 'won' | 'draw',
    winner: null | 'R' | 'Y',
    winningCells: null | Array<[number, number]>,
    lastMove: null | { row: number, col: number, player: 'R' | 'Y' },
    moveCount: number,
    history: Array<{ row: number, col: number, player: 'R' | 'Y' }>,
    mode: 'computer' | 'local-two-player',
    difficulty: 'easy' | 'medium' | 'hard',
    humanSymbol: 'R' | 'Y',
  }
  ```
- Exported functions:
  - `createInitialState(options = {})`: initializes empty 6x7 grid.
  - `getDropRow(board, col)`: returns lowest empty row index (`5..0`) or `-1` if column full/invalid.
  - `getLegalColumns(state)`: returns array of columns with space, or `[]` if terminal.
  - `isValidMove(state, col)`: returns boolean.
  - `findWinningCells(board)`: checks all horizontal, vertical, and both diagonal directions for 4-in-a-row; returns `{ winner, cells }` or `null`.
  - `applyMove(state, col)`: drops disc under gravity, evaluates win/draw, returns `{ ok, state, row?, reason? }` purely without mutating input state.
  - `chooseAiMove(state, rng)`: returns a legal column or `null` if terminal.
    - `easy`: takes immediate winning move 40% of the time, otherwise random legal column.
    - `medium`: takes immediate win or blocks immediate opponent win; otherwise shallow 2-ply evaluation with slight randomness.
    - `hard`: alpha-beta negamax search to depth 5 with center-first column ordering `[3, 2, 4, 1, 5, 0, 6]` and 4-cell window heuristic. Bounded well under 15 ms per move.
- Timer/AI cancellation: Incrementing `sessionToken` and `clearTimeout` cancel pending AI moves on restart, mode/difficulty change, or pagehide.
- Persistence: `brain-games:v1:game:002` storing `{ version: 1, mode, difficulty, scores: { R, Y, draw } }` with safe fallback.

## Interface
- Page path: `games/002-connect-four/index.html`
- Controls: Mode selector (`Vs Computer` / `2 Players`), Difficulty selector (hidden in 2-player mode), Restart button, Reset scores button, collapsible rules panel.
- Board & Accessibility: `.ltr-board` 7-column layout with 7 dedicated column drop buttons across the top (supporting `ArrowLeft` / `ArrowRight` + `Enter` / `Space` / `ArrowDown` and number keys `1`–`7`) plus clicking any grid cell drops into its column. Discs distinguish Red (crimson fill + solid inner center dot) vs Yellow (amber fill + crisp hollow inner ring) so color is never the sole cue. Full bilingual EN/HE labels and live status region.
- Responsive breakpoints: Board scales cleanly inside `min(100%, 490px)` with square cells, verified at 375x667 mobile, desktop, and 200% zoom.

## Artwork
- Functional fallback: Original CSS/SVG framed board with distinct patterned discs (crimson + inner dot, amber + inner ring) and winning highlight rings.
- Prompt file: `assets/prompts/002-connect-four.md` (optional catalog card illustration).
- Missing/corrupt image handling: Optional card thumbnail omitted until reviewed artwork exists; SVG card fallback renders cleanly.

## Acceptance tests
- Unit tests (`games/002-connect-four/tests/rules.test.mjs`):
  - Empty 7x6 grid, R starts, 7 legal columns.
  - Gravity stacks discs from bottom row 5 up to row 0; 7th drop in a column rejected (`column_full`) without mutation.
  - Out-of-bounds and post-terminal drops rejected.
  - Four in a row detected in all 4 directions: horizontal, vertical, diagonal `\`, diagonal `/`.
  - Full 42-disc board without 4-in-a-row yields `draw`; non-full board without winner stays `playing`.
  - AI chooses legal columns across all difficulties, blocks immediate threats and takes immediate wins on medium/hard, deterministic with fixed seed.
- Browser E2E tests (`games/002-connect-four/tests/game.spec.mjs`):
  - Open from homepage catalog and direct URL with zero console/network errors.
  - Local 2-player gravity drop, full column button disabled/rejected, horizontal & diagonal win detection, restart resets board.
  - Vs computer legal AI reply and immediate restart canceling pending AI move.
  - Keyboard controls (`ArrowRight` + `Enter`, digit keys), Hebrew RTL with `.ltr-board`, mobile 375x667 no overflow, blocked storage resilience.
- Exact test commands and results (2026-12-31):
  - `npm run validate`: PASSED (`2/120 complete, 0 in_progress, 0 blocked, 118 pending (registry: 2)`).
  - `npm test`: PASSED (`25/25` tests across 6 suites — 5 Game 002 tests including gravity, full-column rejection, all 4 win directions, 42-move draw, and AI threat/win/determinism + 20 prior tests).
  - `npm run test:e2e`: PASSED (`12/12` Chromium tests at root `/` and `12/12` at subpath `/Brain-Games`).
  - Known limitations: None for core gameplay; optional decorative card illustration (`assets/images/002-connect-four/card.webp`) is pending in optional art backlog (SVG card fallback active).

## Evidence and handoff
- Completed: Pure 7x6 rules & depth-5 alpha-beta AI (`rules.js`), bilingual strings (`i18n.js`), responsive accessible UI with non-color-only patterned discs (`index.html`, `game.css`, `game.js`), unit & Playwright E2E tests, registry entry in `games.json`, standalone prompt file (`assets/prompts/002-connect-four.md`).
- Optional art backlog: `assets/prompts/002-connect-four.md` (`card.webp`, low priority, not a release blocker).
- Next game: `003` (`tower-of-hanoi`).
