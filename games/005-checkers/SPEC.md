# Game 005: Checkers

## Identity
- ID: `005`
- Slug: `checkers`
- Category: `Board strategy`
- Title (EN): `Checkers`
- Title (HE): `דמקה`
- Description (EN): `Move diagonally on an 8x8 board, capture by jumping, and crown kings.`
- Description (HE): `הזיזו כלים באלכסון על לוח 8x8, דלגו כדי לאכול והכתירו מלכים.`
- Status: `complete`
- Variant and originality: **American Checkers (English Draughts)** on an 8×8 board. Standard 12-per-side setup on dark squares, mandatory captures, multi-jump chaining, promotion to single-step flying-free kings (promotion immediately ends the turn per English Draughts), 40-move quiet draw rule, local two-player mode, and three AI tiers (easy, medium, hard alpha-beta). Original CSS/SVG pieces with non-color-only motifs and crown markers.

## Rules and objective
- Setup: 8×8 checkerboard (`rows 0..7`, `cols 0..7`). Play uses only the 32 dark squares where `(row + col) % 2 === 1`.
  - Dark (`B`) starts with 12 men on rows 5, 6, 7 and moves **first** (moving upward toward row 0).
  - Light (`W`) starts with 12 men on rows 0, 1, 2 (moving downward toward row 7).
- Simple moves: When no capture is available, a man moves 1 diagonal square forward onto an empty dark square; a king moves 1 diagonal square forward or backward onto an empty dark square.
- Mandatory captures & multi-jumps:
  - If any capture jump is available for the active player, capturing is mandatory; non-capture moves are illegal.
  - A piece jumps over an adjacent opponent piece onto the empty square immediately beyond (forward only for men; forward or backward for kings) and removes the jumped piece.
  - If the same piece can capture again from its landing square (and was not just promoted on this jump), it must continue jumping (`mustContinueFrom` locks selection to that piece) until no further jumps exist for it.
- Promotion (Crowning): Reaching the opponent's back rank (row `0` for `B`, row `7` for `W`) crowns a man into a King. Per English Draughts rules, crowning immediately ends the turn.
- Win condition: A player wins when the opponent has no pieces left or no legal moves at the start of their turn.
- Draw condition: 80 consecutive half-moves (40 moves per side) without any capture or non-king man movement, or threefold repetition of the same board+turn state.
- Illegal actions: Moving onto light squares, moving opponent's piece, moving backward with a man, skipping a mandatory capture, switching pieces mid-multi-jump, or acting after terminal state are all rejected without mutating state.

## Engine
- File: `games/005-checkers/rules.js` (pure ES module, zero DOM/timer/storage dependencies).
- Constants: `BOARD_SIZE = 8`, `VALID_MODES = ['computer', 'local-two-player']`, `VALID_DIFFICULTIES = ['easy', 'medium', 'hard']`, `DRAW_QUIET_PLIES = 80`.
- State schema:
  ```js
  {
    board: Array<Array<null | { player: 'B' | 'W', king: boolean }>>, // 8x8
    currentPlayer: 'B' | 'W',
    mustContinueFrom: null | [number, number], // set during mandatory multi-jump chain
    status: 'playing' | 'won' | 'draw',
    winner: null | 'B' | 'W',
    drawReason: null | 'forty_move' | 'repetition',
    quietPlies: number,
    positionCounts: Record<string, number>,
    moveCount: number,
    lastMove: null | { from: [number, number], to: [number, number], captured: [number, number] | null, promoted: boolean },
    mode: 'computer' | 'local-two-player',
    difficulty: 'easy' | 'medium' | 'hard',
    humanSymbol: 'B' | 'W',
  }
  ```
- Exported functions:
  - `createInitialState(options = {})`: creates standard 12 vs 12 starting board (`B` moves first).
  - `createCustomState(board, options = {})`: helper for deterministic testing of promotions, multi-jumps, and endgame traps.
  - `isDarkSquare(r, c)`: returns `(r + c) % 2 === 1`.
  - `getPieceCounts(board)`: returns `{ B, W, B_kings, W_kings }`.
  - `getLegalMoves(state)`: returns all legal single-step moves `{ from: [r,c], to: [r2,c2], captured: [cr,cc] | null }` enforcing mandatory captures and `mustContinueFrom`.
  - `applyMove(state, from, to)`: validates and applies one step (continuing turn if multi-jump available and not just promoted, else switching turn and checking win/draw); returns `{ ok, state, move?, reason? }` purely.
  - `getLegalTurnSequences(state)`: expands all complete legal turns (including full multi-jump chains) for AI search.
  - `chooseAiTurn(state, rng)`: returns a complete legal turn sequence (array of `{ from, to, captured }` steps) or `null` when terminal.
    - `easy`: random legal turn.
    - `medium`: depth-2 alpha-beta negamax.
    - `hard`: depth-4 alpha-beta negamax with king/piece/advancement/center/back-row evaluation (bounded < 20 ms/move).
- Timer/AI cancellation: Incrementing `sessionToken` and `clearTimeout` cancel pending AI moves (including between multi-jump steps) on restart, mode/difficulty change, or pagehide.
- Persistence: `brain-games:v1:game:005` storing `{ version: 1, mode, difficulty, scores: { B, W, draw } }` with safe fallback.

## Interface
- Page path: `games/005-checkers/index.html`
- Controls: Mode selector (`Vs Computer` / `2 Players`), Difficulty selector (hidden in 2-player mode), Restart button, Reset scores button, collapsible rules panel.
- Board & Accessibility: 8×8 checkerboard inside `.ltr-board` with native `<button>` squares, algebraic labels (`a8`–`h1`), keyboard arrow navigation (`ArrowUp`/`Down`/`Left`/`Right`) + `Enter`/`Space` to select and move. Pieces distinguish Dark (deep charcoal-crimson + solid inner dot) vs Light (ivory-gold + hollow concentric ring) plus a crisp crown icon on Kings so meaning is never color-only. Legal destinations and mandatory-jump sources are clearly highlighted.
- Responsive breakpoints: Board fits `min(100%, 480px)` with square cells, verified at 375x667 mobile, desktop, and 200% zoom with zero overflow.

## Artwork
- Functional fallback: Original CSS/SVG 8×8 board, tactile dual-motif checker pieces, and vector king crowns.
- Prompt file: `assets/prompts/005-checkers.md` (optional catalog card illustration).
- Missing/corrupt image handling: Optional card thumbnail omitted until reviewed artwork exists; shared SVG card fallback active.

## Acceptance tests
- Unit tests (`games/005-checkers/tests/rules.test.mjs`):
  - Initial board: 12 `B` pieces on rows 5–7, 12 `W` pieces on rows 0–2, all on dark squares, `B` starts, 7 legal opening moves.
  - Rejects light squares, backward moves for men, moving opponent pieces, and non-capture moves when a capture exists.
  - Single jump removes jumped piece; mandatory multi-jump locks `mustContinueFrom` until chain finishes.
  - Reaching back rank promotes man to King and immediately ends the turn (English Draughts); Kings move and capture in all 4 diagonal directions.
  - Win detected on zero opponent pieces AND on opponent immobilization (0 legal moves); 80-ply quiet draw detected.
  - AI always produces legal complete turns across all difficulties, takes winning captures, and is deterministic with fixed seed.
- Browser E2E tests (`games/005-checkers/tests/game.spec.mjs`):
  - Open from homepage catalog and direct URL with zero console/network errors.
  - Local 2-player opening move, mandatory capture flow (non-capturing piece cannot move while jump is required), piece count updates, and restart.
  - Vs computer legal AI response and immediate restart cancelling stale pending AI move.
  - Keyboard arrow navigation + Enter, Hebrew RTL with `.ltr-board`, mobile 375x667 no overflow, blocked storage resilience.
- Exact test commands and results (2026-12-31):
  - `npm run sync-index`: synced `index.html` static catalog snapshot with 5 complete games.
  - `npm run validate`: PASSED (`5/120 complete, 0 in_progress, 0 blocked, 115 pending (registry: 5)`).
  - `npm test`: PASSED (`42/42` tests across 9 suites — 6 Game 005 rule/mandatory-capture/multi-jump/promotion/immobilization/draw/AI tests + 36 prior tests).
  - `npm run test:e2e`: PASSED (`22/22` Chromium tests at root `/` and `22/22` at subpath `/Brain-Games`).
  - Known limitations: None for core American Checkers gameplay; optional decorative card illustration (`assets/images/005-checkers/card.webp`) is pending in optional art backlog.

## Evidence and handoff
- Completed: Pure American Checkers (English Draughts) engine with mandatory captures, multi-jump chaining, back-rank promotion, 40-move/repetition draw, and alpha-beta AI (`rules.js`), bilingual strings (`i18n.js`), responsive accessible 8×8 board with dual-motif pieces & crown SVGs (`index.html`, `game.css`, `game.js`), unit & Playwright E2E tests, registry entry in `games.json`, synced `index.html` catalog snapshot, standalone prompt file (`assets/prompts/005-checkers.md`).
- Optional art backlog: `assets/prompts/005-checkers.md` (`card.webp`, low priority, not a release blocker).
- Next game: `006` (`chess`).
