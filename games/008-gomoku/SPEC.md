# Game 008: Gomoku

## Identity
- ID: `008`
- Slug: `gomoku`
- Category: `Board strategy`
- Title (EN): `Gomoku`
- Title (HE): `חמש בשורה (גומוקו)`
- Description (EN): `Alternate placing stones on a 15x15 grid; first to form an unbroken line of five wins.`
- Description (HE): `הניחו אבנים לסירוגין על לוח 15x15; הראשון שיוצר רצף של חמש אבנים מנצח.`
- Status: `complete`
- Variant and originality: Classic **Freestyle Gomoku** on a 15×15 board. Five or more unbroken stones horizontally, vertically, or diagonally win immediately (no Renju forbidden-move restrictions). Original CSS/SVG board with star points, dual-motif stones, local two-player mode, and three AI tiers (easy, medium, hard tactical search).

## Rules and objective
- Setup: Empty 15×15 grid (`rows 0..14`, `cols 0..14`). Dark (`B`) moves first; Light (`W`) moves second.
- Turn order: Players alternate placing one stone of their color onto any unoccupied cell. Placed stones never move or get removed.
- Win condition (Freestyle Gomoku): First player to create an unbroken line of **5 or more** consecutive stones horizontally, vertically, diagonally down-right (`\`), or diagonally up-right (`/`) wins immediately. Winning stones are highlighted.
- Draw condition: All 225 cells are filled with no line of five.
- Illegal actions: Placing on an occupied cell, out-of-bounds coordinates, or acting after game over are rejected without mutating state.

## Engine
- File: `games/008-gomoku/rules.js` (pure ES module, zero DOM/timer/storage dependencies).
- Constants: `BOARD_SIZE = 15`, `WIN_LENGTH = 5`, `VALID_MODES = ['computer', 'local-two-player']`, `VALID_DIFFICULTIES = ['easy', 'medium', 'hard']`.
- State schema:
  ```js
  {
    size: 15,
    board: Array<Array<null | 'B' | 'W'>>, // 15x15
    currentPlayer: 'B' | 'W',
    status: 'playing' | 'won' | 'draw',
    winner: null | 'B' | 'W',
    winningCells: null | Array<[number, number]>,
    lastMove: null | { row: number, col: number, player: 'B' | 'W' },
    moveCount: number,
    mode: 'computer' | 'local-two-player',
    difficulty: 'easy' | 'medium' | 'hard',
    humanSymbol: 'B' | 'W',
  }
  ```
- Exported functions:
  - `createInitialState(options = {})`: initializes empty 15×15 board with `B` starting.
  - `isValidMove(state, row, col)`: returns boolean.
  - `getLegalMoves(state)`: returns all empty `[row, col]` coordinates, or `[]` if terminal.
  - `findWinningLine(board, row, col)`: checks all 4 axes through `(row, col)` for 5+ consecutive matching stones.
  - `applyMove(state, row, col)`: validates, places stone, evaluates win/draw purely without mutating input state.
  - `chooseAiMove(state, rng)`: returns `{ row, col }` or `null` when terminal.
    - Candidate pruning: considers center `(7,7)` on empty board, otherwise empty cells within Chebyshev distance 2 of existing stones.
    - `easy`: picks among top neighborhood candidates with occasional immediate win capture.
    - `medium`: takes immediate 5-in-a-row, blocks opponent's immediate 5-in-a-row, else pattern-heuristic scoring of open/half-open 4s, 3s, and 2s.
    - `hard`: immediate win/block + bounded 2-ply alpha-beta search over top 12 scored neighborhood moves (< 15 ms per move).
- Timer/AI cancellation: Incrementing `sessionToken` and `clearTimeout` cancel pending AI moves on restart, mode/difficulty change, or pagehide.
- Persistence: `brain-games:v1:game:008` storing `{ version: 1, mode, difficulty, scores: { B, W, draw } }` with safe fallback.

## Interface
- Page path: `games/008-gomoku/index.html`
- Controls: Mode selector (`Vs Computer` / `2 Players`), Difficulty selector (hidden in 2-player mode), Restart button, Reset scores button, collapsible rules panel.
- Board & Accessibility: 15×15 grid wrapped in `.ltr-board` with subtle star-point markers (`hoshi`), native `<button>` cells with localized row/column `aria-label`, non-color-only stone motifs (Dark with solid center dot; Light with hollow inner ring), last-move marker, winning-line highlight, and full keyboard arrow navigation + Enter/Space.
- Responsive breakpoints: Board scales smoothly up to `min(100%, 540px)` and fits cleanly on 375×667 mobile, desktop, and 200% zoom without horizontal overflow.

## Artwork
- Functional fallback: Original CSS warm wood grid, star-point intersections, and SVG dual-motif black/white stones.
- Prompt file: `assets/prompts/008-gomoku.md` (optional catalog card illustration).
- Missing/corrupt image handling: Optional card thumbnail omitted until reviewed artwork exists; shared SVG card fallback active.

## Acceptance tests
- Unit tests (`games/008-gomoku/tests/rules.test.mjs`):
  - Empty 15×15 board (225 legal moves), `B` starts.
  - Rejects occupied cell, out-of-bounds, and post-terminal moves without mutation.
  - Detects 5-in-a-row in all 4 directions (horizontal, vertical, diagonal `\`, diagonal `/`) and accepts overlines (6+) per Freestyle rules.
  - AI takes immediate 5-in-a-row win, blocks opponent's immediate 4-in-a-row threat on medium/hard, and is deterministic for a fixed seed.
- Browser E2E tests (`games/008-gomoku/tests/game.spec.mjs`):
  - Open from homepage catalog and direct URL with zero console/network errors.
  - Local 2-player 5-in-a-row win, occupied cell rejection, score increment, board lock, and restart.
  - Vs computer legal AI response and immediate restart cancelling stale pending AI move.
  - Keyboard arrow navigation + Enter, Hebrew RTL with `.ltr-board`, mobile 375x667 no overflow, blocked storage resilience.
- Exact test commands and results (2026-12-31):
  - `npm run sync-index`: synced `index.html` static catalog snapshot with 8 complete games.
  - `npm run validate`: PASSED (`8/120 complete, 0 in_progress, 0 blocked, 112 pending (registry: 8)`).
  - `npm test`: PASSED (`58/58` tests across 12 suites — 4 Game 008 rule/4-direction/overline/AI tests + 54 prior tests).
  - `npm run test:e2e`: PASSED (`34/34` Chromium tests at root `/` and `34/34` at subpath `/Brain-Games`).
  - Known limitations: None for core Freestyle Gomoku gameplay; optional decorative card illustration (`assets/images/008-gomoku/card.webp`) is pending in optional art backlog.

## Evidence and handoff
- Completed: Pure 15×15 Freestyle Gomoku engine with neighborhood-pruned tactical AI (`rules.js`), bilingual strings (`i18n.js`), responsive accessible wood-grid board with star points & dual-motif stones (`index.html`, `game.css`, `game.js`), unit & Playwright E2E tests, registry entry in `games.json`, synced `index.html` catalog snapshot, standalone prompt file (`assets/prompts/008-gomoku.md`).
- Optional art backlog: `assets/prompts/008-gomoku.md` (`card.webp`, low priority, not a release blocker).
- Next game: `009` (`nine-mens-morris`).
