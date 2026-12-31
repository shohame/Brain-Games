# Game 012: Dots and Boxes

## Identity
- ID: `012`
- Slug: `dots-and-boxes`
- Category: `Board strategy`
- Title (EN): `Dots and Boxes`
- Title (HE): `קווים וריבועים`
- Description (EN): `Draw one edge per turn; complete a box to score and earn an extra turn. Most boxes wins.`
- Description (HE): `מתחו קו אחד בכל תור; סגירת ריבוע מזכה בנקודה ובתור נוסף. בעל מירב הריבועים מנצח.`
- Status: `complete`
- Variant and originality: Classic paper-and-pencil **Dots and Boxes** supporting `3×3`, `4×4` (default), and `5×5` box grids, double-box closures, extra-turn chaining, draw support on even grids, chain-aware AI (claims boxes, plays safe edges, sacrifices shortest chain on hard), and letter-labeled accessible boxes.

## Rules and objective
- Setup: Grid of `(N + 1) × (N + 1)` dots forming `N × N` boxes (`N ∈ {3, 4, 5}`). All horizontal and vertical edges start undrawn. Player 1 (`A`) moves first, Player 2 (`B`) moves second.
- Turn order: On your turn, draw any single unclaimed horizontal or vertical edge between two adjacent dots.
- Closing boxes & extra turn:
  - If the drawn edge completes the 4th side of 1 or 2 boxes, the active player claims those box(es), increments their box score, and immediately takes another turn.
  - If no box is completed, the turn passes to the opponent.
- End condition: The game ends when all `N × N` boxes are claimed. The player with more boxes wins; equal box counts (possible on even grids such as `4×4`) result in a draw.
- Illegal actions: Drawing an already-claimed edge, out-of-bounds edge coordinates, or acting after game over are rejected without mutating state.

## Engine
- File: `games/012-dots-and-boxes/rules.js` (pure ES module, zero DOM/timer/storage dependencies).
- Constants: `VALID_SIZES = [3, 4, 5]`, `VALID_MODES = ['computer', 'local-two-player']`, `VALID_DIFFICULTIES = ['easy', 'medium', 'hard']`.
- State schema:
  ```js
  {
    size: 3 | 4 | 5,
    hEdges: Array<Array<null | 'A' | 'B'>>, // (size+1) x size
    vEdges: Array<Array<null | 'A' | 'B'>>, // size x (size+1)
    boxes: Array<Array<null | 'A' | 'B'>>,  // size x size
    boxScores: { A: number, B: number },
    currentPlayer: 'A' | 'B',
    status: 'playing' | 'won' | 'draw',
    winner: null | 'A' | 'B',
    lastMove: null | { orientation: 'h'|'v', row: number, col: number, player: 'A'|'B', completed: Array<[number, number]> },
    moveCount: number,
    mode: 'computer' | 'local-two-player',
    difficulty: 'easy' | 'medium' | 'hard',
    humanSymbol: 'A' | 'B',
  }
  ```
- Exported functions:
  - `createInitialState(options = {})`: initializes clean `N × N` box grid (`size` default 4, `A` starts).
  - `countBoxSides(state, r, c)`: returns number of drawn sides (`0..4`) around box `(r, c)`.
  - `getLegalMoves(state)`: returns all undrawn `{ orientation: 'h'|'v', row, col }` moves, or `[]` if terminal.
  - `applyMove(state, orientation, row, col)`: validates, draws edge, awards any newly completed box(es), grants extra turn on closure, evaluates terminal win/draw purely without mutating input state.
  - `chooseAiMove(state, rng)`: returns a legal `{ orientation, row, col }` or `null`.
    - `easy`: takes available scoring edge 50% of the time, else random legal edge.
    - `medium`: always claims 3-sided boxes, otherwise plays safe edges (avoiding creating 3-sided boxes), else picks edge creating fewest 3-sided boxes.
    - `hard`: claims available boxes, prefers safe edges, and when forced to sacrifice, simulates chain capture length to give away the shortest chain (< 10 ms/move).
- Timer/AI cancellation: Incrementing `sessionToken` and `clearTimeout` cancel pending AI moves (including chained extra-turn AI moves) on restart, size/mode/difficulty change, or pagehide.
- Persistence: `brain-games:v1:game:012` storing `{ version: 1, size, mode, difficulty, scores: { A, B, draw } }` with safe fallback.

## Interface
- Page path: `games/012-dots-and-boxes/index.html`
- Controls: Grid Size selector (`3×3`, `4×4`, `5×5`), Mode selector (`Vs Computer` / `2 Players`), Difficulty selector (hidden in 2-player mode), Restart button, Reset scores button, collapsible rules panel.
- Board & Accessibility: Responsive CSS grid inside `.ltr-board` alternating dots, clickable horizontal/vertical edge buttons, and box cells labeled visibly with `A` / `B` (non-color-only), live box scores for the current match, and full keyboard Tab + Enter/Space support.
- Responsive breakpoints: Fits `min(100%, 440px)` cleanly on desktop, 375x667 mobile, and 200% zoom without horizontal overflow.

## Artwork
- Functional fallback: Crisp geometric CSS/DOM dots, thick rounded edge bars, and tinted letter-monogrammed boxes.
- Prompt file: `assets/prompts/012-dots-and-boxes.md` (optional catalog card illustration).
- Missing/corrupt image handling: Optional card thumbnail omitted until reviewed artwork exists; shared SVG card fallback active.

## Acceptance tests
- Unit tests (`games/012-dots-and-boxes/tests/rules.test.mjs`):
  - Initializes `3×3`, `4×4`, `5×5` grids with `2*N*(N+1)` legal edges and `A` starting.
  - Rejects already-drawn edge, out-of-bounds edge, invalid orientation, and post-terminal moves without mutation.
  - Closing 1 box awards 1 point and keeps `currentPlayer` for an extra turn; closing 2 adjacent boxes with one shared edge awards 2 points and keeps turn.
  - Completing all boxes ends the game with majority winner (and detects draw on even grid with equal box counts).
  - AI claims 3-sided boxes, avoids unsafe 3rd-side moves when safe moves exist, sacrifices shortest chain on hard, and is deterministic for a fixed seed.
- Browser E2E tests (`games/012-dots-and-boxes/tests/game.spec.mjs`):
  - Open from homepage catalog and direct URL with zero console/network errors.
  - Local 2-player box closure grants point + extra turn, rejects clicking already-drawn edge, switches grid size, and restarts cleanly.
  - Vs computer legal AI response (including extra-turn chaining) and immediate restart cancelling stale pending AI move.
  - Keyboard play, Hebrew RTL with `.ltr-board`, mobile 375x667 no overflow, blocked storage resilience.
- Exact test commands and results (2026-12-31):
  - `npm run sync-index`: synced `index.html` static catalog snapshot with 12 complete games.
  - `npm run validate`: PASSED (`12/120 complete, 0 in_progress, 0 blocked, 108 pending (registry: 12)`).
  - `npm test`: PASSED (`76/76` tests across 16 suites — 5 Game 012 tests covering 3×3/4×4/5×5 initialization, edge rejection, single & double box closures + extra turn, complete match end, chain-aware AI & determinism + 71 prior tests).
  - `npm run test:e2e`: PASSED (`50/50` Chromium tests at root `/` and `50/50` at subpath `/Brain-Games`).
  - Known limitations: None for core Dots and Boxes gameplay; optional decorative card illustration (`assets/images/012-dots-and-boxes/card.webp`) is pending in optional art backlog.

## Evidence and handoff
- Completed: Pure Dots and Boxes engine with extra-turn closures, double-box scoring, and chain-aware 3-tier AI (`rules.js`), bilingual strings (`i18n.js`), responsive accessible dot/edge/box CSS grid with letter monograms (`index.html`, `game.css`, `game.js`), unit & Playwright E2E tests, registry entry in `games.json`, synced `index.html` catalog snapshot, standalone prompt file (`assets/prompts/012-dots-and-boxes.md`).
- Optional art backlog: `assets/prompts/012-dots-and-boxes.md` (`card.webp`, low priority, not a release blocker).
- Next game: `013` (`maze-race`).
