# Game 001: Tic Tac Toe

## Identity
- ID: `001`
- Slug: `tic-tac-toe`
- Category: `Board strategy`
- Title (EN): `Tic Tac Toe`
- Title (HE): `איקס עיגול`
- Description (EN): `Alternate X and O on a 3x3 board to form three in a row.`
- Description (HE): `הציבו X ו-O לסירוגין על לוח 3x3 וצרו רצף של שלושה לפני היריב.`
- Status: `complete`
- Variant and originality: Classic 3x3 noughts-and-crosses with original SVG marks, keyboard-accessible grid, local two-player mode, and three AI difficulty tiers (easy, medium, hard/optimal minimax).

## Rules and objective
- Setup: Empty 3x3 grid (indices 0..8, row-major top-left to bottom-right). Player X moves first.
- Turn order: Players alternate placing their mark (`X` or `O`) into any empty cell.
- Illegal actions: Placing a mark into an occupied cell, out-of-range index, or any cell after the game has ended is rejected without mutating state.
- Win condition: First player to align 3 of their marks horizontally (rows 0-2), vertically (columns 0-2), or diagonally (`[0,4,8]` or `[2,4,6]`) wins immediately. The winning 3-cell line is highlighted.
- Draw condition: If all 9 cells are filled with no 3-in-a-row, the game ends in a draw.
- Scoring: Session/persisted tally tracking X wins, O wins, and draws per mode.
- Undo / Hints: Not needed for a 9-cell classic game; excluded to keep the interface clean and match classic rules.

## Engine
- File: `games/001-tic-tac-toe/rules.js` (pure ES module, zero DOM/timer/storage dependencies).
- State schema:
  ```js
  {
    board: Array<null | 'X' | 'O'>, // length 9
    currentPlayer: 'X' | 'O',
    status: 'playing' | 'won' | 'draw',
    winner: null | 'X' | 'O',
    winningLine: null | [number, number, number],
    moveCount: number,
    history: Array<{ player: 'X' | 'O', index: number }>,
    mode: 'local-two-player' | 'computer',
    difficulty: 'easy' | 'medium' | 'hard',
    humanSymbol: 'X' | 'O',
  }
  ```
- Exported functions:
  - `WIN_LINES`: constant list of all 8 winning triplets.
  - `createInitialState(options = {})`: initializes clean empty board with validated options (`mode`, `difficulty`, `startingPlayer`, `humanSymbol`).
  - `evaluateBoard(board)`: returns `{ status, winner, winningLine }`.
  - `getLegalMoves(state)`: returns array of empty cell indices `0..8`, or `[]` if terminal.
  - `isValidMove(state, index)`: returns boolean.
  - `applyMove(state, index)`: returns `{ ok, state, reason? }`; pure (does not mutate input state).
  - `chooseAiMove(state, rng)`: returns a legal cell index or `null` when terminal.
    - `easy`: picks randomly among legal moves using provided deterministic RNG (or takes an immediate winning move 30% of the time).
    - `medium`: takes immediate winning move or blocks opponent's immediate win; otherwise picks randomly among legal moves.
    - `hard`: exact minimax with depth preference (`10 - depth` for AI win, `depth - 10` for opponent win, `0` for draw), breaking ties deterministically via `rng`. Bound: at most 9! leaf nodes (<1 ms on 3x3).
- Timer/AI cancellation: UI uses an incrementing `sessionId` and clears any pending `setTimeout` handle on restart, mode change, difficulty change, or page unload so stale AI moves can never apply to a new game.
- Persistence: `brain-games:v1:game:001` storing `{ version: 1, mode, difficulty, scores: { X, O, draw } }` via `shared/js/storage.js`; malformed or blocked storage falls back cleanly to defaults.

## Interface
- Page path: `games/001-tic-tac-toe/index.html`
- Controls: Mode selector (`Vs Computer` / `2 Players`), Difficulty selector (`Easy` / `Medium` / `Hard`, disabled/hidden in 2-player mode so no decorative controls exist), Restart button, collapsible "How to play" rules section, Reset score button.
- Board & Accessibility: 3x3 CSS grid wrapped in `.ltr-board` so coordinates stay logical (row 1..3, col 1..3) in both English LTR and Hebrew RTL. Each cell is a native `<button>` with localized `aria-label` describing row, column, and occupant. Arrow keys move focus across the 3x3 grid; Enter/Space places a mark. Non-color-only visual distinction: distinct `X` (cross strokes) and `O` (ring stroke) inline SVGs plus text/accessible state.
- Responsive breakpoints: Board scales cleanly with `min(100%, 340px)` and works on 375x667 mobile, desktop, and 200% zoom without horizontal overflow.

## Artwork
- Functional fallback: Original crisp inline SVG marks (`X` and `O`) and CSS board styling; catalog card uses shared geometric SVG fallback.
- Prompt file: `assets/prompts/001-tic-tac-toe.md` (optional catalog card illustration; gameplay itself is pure geometric SVG and requires no raster artwork).
- Missing/corrupt image handling: Optional card thumbnail is omitted until reviewed artwork exists; fallback renders cleanly with zero broken images.

## Acceptance tests
- Unit tests (`games/001-tic-tac-toe/tests/rules.test.mjs`):
  - Initial empty board, X starts, 9 legal moves.
  - Alternating X/O placement and move history tracking.
  - Occupied cell, out-of-range index, and post-terminal moves rejected without mutation.
  - All 8 winning lines (3 rows, 3 columns, 2 diagonals) detected for both X and O.
  - Full drawn board (e.g. X O X / X O O / O X X) yields `status: 'draw'`, `winner: null`.
  - AI always selects a legal move across all difficulties; Hard AI never loses against exhaustive play from empty board; deterministic with fixed seed.
- Browser E2E tests (`games/001-tic-tac-toe/tests/game.spec.mjs`):
  - Direct URL open and navigation from homepage catalog card.
  - Local 2-player win (X) and draw flows, occupied square ignored, restart resets board.
  - Vs Computer flow: player clicks cell, AI replies with legal O move; restarting immediately before AI fires cancels the stale AI move.
  - Keyboard arrow navigation and Enter placement.
  - Bilingual English/Hebrew switch (RTL page, `.ltr-board` preserved) and mobile 375x667 layout.
  - Zero console errors, zero failed requests, resilient to blocked/malformed `localStorage`.
- Exact test commands and results (2026-12-31):
  - `npm run validate`: PASSED (`1/120 complete, 0 in_progress, 0 blocked, 119 pending (registry: 1)`).
  - `npm test`: PASSED (`20/20` tests across 5 suites — 6 Game 001 rule/AI tests including exhaustive Hard minimax invincibility + 14 shared tests).
  - `npm run test:e2e`: PASSED (`8/8` Chromium tests at root `/` and `8/8` at subpath `/Brain-Games`).
  - Known limitations: None for core gameplay; optional decorative card illustration (`assets/images/001-tic-tac-toe/card.webp`) is pending in optional art backlog (SVG card fallback active).

## Evidence and handoff
- Completed: Pure rules engine (`rules.js`), bilingual strings (`i18n.js`), responsive accessible UI (`index.html`, `game.css`, `game.js`), unit & Playwright E2E tests, registry entry in `games.json`, standalone prompt file (`assets/prompts/001-tic-tac-toe.md`), and shared `[hidden]` CSS fix in `shared/css/base.css`.
- Optional art backlog: `assets/prompts/001-tic-tac-toe.md` (`card.webp`, low priority, not a release blocker).
- Next game: `002` (`connect-four`).
