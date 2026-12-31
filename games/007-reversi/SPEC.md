# Game 007: Reversi

## Identity
- ID: `007`
- Slug: `reversi`
- Category: `Board strategy`
- Title (EN): `Reversi`
- Title (HE): `רברסי`
- Description (EN): `Flank opposing discs in straight lines to flip them to your color; majority wins when no moves remain.`
- Description (HE): `הקיפו דיסקיות של היריב בקווים ישרים כדי להפוך אותן לצבעכם; הרוב מנצח כשאין עוד מהלכים.`
- Status: `complete`
- Variant and originality: Classic 8×8 Reversi with standard diagonal center opening, multi-directional flanking flips, automatic pass when a player has no legal moves, majority disc victory/draw, non-color-only patterned discs, local two-player mode, and three AI tiers (easy, medium, hard alpha-beta).

## Rules and objective
- Setup: 8×8 board starting with four discs in the center: Light (`W`) at `d4` `(3,3)` and `e5` `(4,4)`, Dark (`B`) at `e4` `(3,4)` and `d5` `(4,3)`. Dark (`B`) moves first.
- Legal move: Place a disc on an empty square such that at least one straight line (orthogonal or diagonal, 8 directions) contains one or more contiguous opponent discs bounded by another of your own discs.
- Flipping: All flanked opponent discs in every valid direction flip immediately to the active player's color.
- Passing: If the next player has no legal moves, their turn is automatically passed back to the opponent (communicated clearly in the status bar).
- End condition: The game ends when neither player has a legal move (including a full 64-disc board). The player with more discs wins; equal counts produce a draw.
- Illegal moves: Placing on an occupied square, a square that flips zero discs, out-of-bounds coordinates, or acting after game over are rejected without mutating state.

## Engine
- File: `games/007-reversi/rules.js` (pure ES module, zero DOM/timer/storage dependencies).
- Constants: `BOARD_SIZE = 8`, `VALID_MODES = ['computer', 'local-two-player']`, `VALID_DIFFICULTIES = ['easy', 'medium', 'hard']`.
- State schema:
  ```js
  {
    board: Array<Array<null | 'B' | 'W'>>, // 8x8
    currentPlayer: 'B' | 'W',
    status: 'playing' | 'won' | 'draw',
    winner: null | 'B' | 'W',
    passedPlayer: null | 'B' | 'W', // set when opponent had to pass on the last move
    lastMove: null | { row: number, col: number, player: 'B' | 'W', flipped: Array<[number, number]> },
    moveCount: number,
    mode: 'computer' | 'local-two-player',
    difficulty: 'easy' | 'medium' | 'hard',
    humanSymbol: 'B' | 'W',
  }
  ```
- Exported functions:
  - `createInitialState(options = {})`: standard 8×8 opening cross, `B` starts.
  - `createCustomState(board, options = {})`: helper for deterministic testing of pass turns, multi-direction flips, and endgame scoring.
  - `getDiscCounts(board)`: returns `{ B, W, empty }`.
  - `getFlipsForMove(board, row, col, player)`: returns array of `[r, c]` coordinates that would flip, or `[]` if illegal.
  - `getLegalMoves(state)`: returns array of `{ row, col, flips }` for `state.currentPlayer`, or `[]` when terminal.
  - `applyMove(state, row, col)`: validates, flips discs, handles forced pass or game termination purely without mutating input state.
  - `chooseAiMove(state, rng)`: returns `{ row, col, flips }` or `null`.
    - `easy`: random legal move.
    - `medium`: positional + mobility 1-ply heuristic (corner priority, X-square avoidance).
    - `hard`: depth-4 alpha-beta negamax combining corner/edge positional weights, mobility, and endgame disc parity (< 15 ms per move).
- Timer/AI cancellation: Incrementing `sessionToken` and `clearTimeout` cancel pending AI moves on restart, mode/difficulty change, or pagehide.
- Persistence: `brain-games:v1:game:007` storing `{ version: 1, mode, difficulty, scores: { B, W, draw } }` with safe fallback.

## Interface
- Page path: `games/007-reversi/index.html`
- Controls: Mode selector (`Vs Computer` / `2 Players`), Difficulty selector (hidden in 2-player mode), Restart button, Reset scores button, collapsible rules panel.
- Board & Accessibility: 8×8 green felt-inspired board inside `.ltr-board`, native `<button>` squares with `a1`–`h8` labels, legal-move markers, distinct disc motifs (Dark with solid light center dot; Light with dark hollow inner ring), keyboard arrow navigation + Enter/Space, live disc counters (`B` vs `W`), and forced-pass notification.
- Responsive breakpoints: Fits `min(100%, 480px)` on desktop, 375x667 mobile, and 200% zoom with zero horizontal overflow.

## Artwork
- Functional fallback: Original CSS/SVG 8×8 board and dual-motif Dark/Light discs with flip highlight state.
- Prompt file: `assets/prompts/007-reversi.md` (optional catalog card illustration).
- Missing/corrupt image handling: Optional card thumbnail omitted until reviewed artwork exists; shared SVG card fallback active.

## Acceptance tests
- Unit tests (`games/007-reversi/tests/rules.test.mjs`):
  - Initial 2 vs 2 cross, Dark starts, exactly 4 legal opening moves (`(2,3)`, `(3,2)`, `(4,5)`, `(5,4)`).
  - Rejects occupied squares, non-flanking squares, out-of-bounds, and post-terminal moves without mutation.
  - Multi-directional flanking flips all lines simultaneously.
  - Forced pass keeps turn with the active player and sets `passedPlayer`; double no-move terminates with majority winner or draw.
  - AI always chooses legal moves across all difficulties, prefers available corners on medium/hard, and is deterministic for a fixed seed.
- Browser E2E tests (`games/007-reversi/tests/game.spec.mjs`):
  - Open from homepage catalog and direct URL with zero console/network errors.
  - Local 2-player opening moves flip discs accurately, update live disc counts (2-2 -> 4-1 -> 3-3), ignore non-flanking squares, and restart cleanly.
  - Vs computer legal AI response and immediate restart cancelling stale pending AI move.
  - Keyboard arrow navigation + Enter, Hebrew RTL with `.ltr-board`, mobile 375x667 no overflow, blocked storage resilience.
- Exact test commands and results (2026-12-31):
  - `npm run sync-index`: synced `index.html` static catalog snapshot with 7 complete games.
  - `npm run validate`: PASSED (`7/120 complete, 0 in_progress, 0 blocked, 113 pending (registry: 7)`).
  - `npm test`: PASSED (`54/54` tests across 11 suites — 5 Game 007 rule/multi-flank/forced-pass/terminal/AI tests + 49 prior tests).
  - `npm run test:e2e`: PASSED (`30/30` Chromium tests at root `/` and `30/30` at subpath `/Brain-Games`).
  - Known limitations: None for core Reversi gameplay; optional decorative card illustration (`assets/images/007-reversi/card.webp`) is pending in optional art backlog.

## Evidence and handoff
- Completed: Pure 8×8 Reversi engine with multi-directional flanking, forced pass detection, terminal scoring, and depth-4 alpha-beta AI (`rules.js`), bilingual strings (`i18n.js`), responsive accessible UI with dual-motif discs and legal-move markers (`index.html`, `game.css`, `game.js`), unit & Playwright E2E tests, registry entry in `games.json`, synced `index.html` catalog snapshot, standalone prompt file (`assets/prompts/007-reversi.md`).
- Optional art backlog: `assets/prompts/007-reversi.md` (`card.webp`, low priority, not a release blocker).
- Next game: `008` (`gomoku`).
