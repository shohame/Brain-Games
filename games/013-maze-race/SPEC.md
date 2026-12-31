# Game 013: Maze Race

## Identity
- ID: `013`
- Slug: `maze-race`
- Category: `Board strategy`
- Title (EN): `Maze Race`
- Title (HE): `מירוץ מבוך`
- Description (EN): `Race your pawn to the opposite edge while placing walls that always preserve a valid path for both players.`
- Description (HE): `התחרו עם החייל שלכם אל הקצה הנגדי תוך הצבת קירות המשאירים נתיב פתוח לשני השחקנים.`
- Status: `complete`
- Variant and originality: Classic 9×9 pawn-and-wall corridor race (original generic implementation with 10 walls per player, face-to-face jumping and diagonal sidesteps when blocked behind the opponent, strict BFS path-preservation check for both players, shortest-path AI across three tiers, and accessible mode-assisted wall placement).

## Rules and objective
- Setup: 9×9 grid of cells (`rows 0..8`, `cols 0..8`) with 8×8 internal wall anchor intersections (`0..7 × 0..7`).
  - Player 1 (`P1`, Blue/Indigo) starts at `(8, 4)` with 10 walls and races to **Row 0** (top edge). Moves first.
  - Player 2 (`P2`, Amber/Gold) starts at `(0, 4)` with 10 walls and races to **Row 8** (bottom edge).
- Turn order: On your turn, choose ONE action:
  1. **Move your pawn**: Move 1 orthogonal square without crossing a wall. If facing the opponent pawn directly with no intervening wall, jump straight over them to the square behind them; if that square is blocked by a wall or board edge, sidestep diagonally left or right from the opponent's square if unblocked by a wall.
  2. **Place a 2-cell wall** (if `wallsLeft[player] > 0`): Place a horizontal (`h`) or vertical (`v`) length-2 wall centered at intersection `(r, c)` (`0 <= r, c < 8`).
- Wall legality constraints:
  - Cannot overlap any segment of an existing wall (`(r, c)`, `(r, c±1)` for `h`; `(r, c)`, `(r±1, c)` for `v`).
  - Cannot cross an existing perpendicular wall at the same intersection `(r, c)`.
  - **Path preservation**: Both `P1` (to row 0) and `P2` (to row 8) MUST retain at least one legal path to their goal row (verified via BFS).
- Win condition: First pawn to enter any cell on their goal row (`row === 0` for `P1`, `row === 8` for `P2`) wins immediately.

## Engine
- File: `games/013-maze-race/rules.js` (pure ES module, zero DOM/timer/storage dependencies).
- Constants: `BOARD_SIZE = 9`, `WALL_GRID = 8`, `INITIAL_WALLS = 10`, `VALID_MODES`, `VALID_DIFFICULTIES`.
- State schema:
  ```js
  {
    pawns: { P1: [number, number], P2: [number, number] },
    wallsLeft: { P1: number, P2: number },
    hWalls: Array<Array<boolean>>, // 8x8 horizontal wall anchors
    vWalls: Array<Array<boolean>>, // 8x8 vertical wall anchors
    currentPlayer: 'P1' | 'P2',
    status: 'playing' | 'won',
    winner: null | 'P1' | 'P2',
    lastAction: null | { type: 'move'|'wall', player: 'P1'|'P2', to?: [number, number], orientation?: 'h'|'v', row?: number, col?: number },
    moveCount: number,
    mode: 'computer' | 'local-two-player',
    difficulty: 'easy' | 'medium' | 'hard',
    humanSymbol: 'P1' | 'P2',
  }
  ```
- Exported functions:
  - `createInitialState(options = {})`: initializes 9×9 board, pawns at `(8,4)` and `(0,4)`, 10 walls each, `P1` starts.
  - `isEdgeBlocked(hWalls, vWalls, r1, c1, r2, c2)`: returns true iff a placed wall lies between orthogonal neighbors `(r1,c1)` and `(r2,c2)`.
  - `shortestPathDistance(hWalls, vWalls, startPos, goalRow)`: exact BFS returning minimum orthogonal steps to `goalRow`, or `Infinity` if completely blocked.
  - `getLegalPawnMoves(state, player)`: returns all legal destination `[r, c]` squares including straight jumps and blocked diagonal sidesteps.
  - `canPlaceWall(state, orientation, r, c)`: checks wall count, overlap, crossing, AND BFS path preservation for both players (`{ ok, reason? }`).
  - `applyAction(state, action)`: applies `{ type: 'move', to: [r, c] }` or `{ type: 'wall', orientation: 'h'|'v', row, col }` purely without mutating input state.
  - `chooseAiAction(state, rng)`: returns a legal move or wall action using BFS shortest-path differential (`oppDist - ownDist`), winning immediately if 1 step from goal, and evaluating candidate walls near opponent's path (< 15 ms/move).
- Timer/AI cancellation: Incrementing `sessionToken` and `clearTimeout` cancel pending AI moves on restart, mode/difficulty change, or pagehide.
- Persistence: `brain-games:v1:game:013` storing `{ version: 1, mode, difficulty, scores: { P1, P2 } }` with safe fallback.

## Interface
- Page path: `games/013-maze-race/index.html`
- Controls: Mode selector (`Vs Computer` / `2 Players`), Difficulty selector (hidden in 2-player mode), Action tool toggle (`Move Pawn` / `Horizontal Wall` / `Vertical Wall`), Restart button, Reset scores button, collapsible rules panel.
- Board & Accessibility: 9×9 grid inside `.ltr-board` with clearly marked goal edges (Top for P1, Bottom for P2), dual-motif pawns (P1 solid dot / P2 hollow ring), highlighted legal pawn moves, rendered 2-cell walls, and clickable 8×8 wall-anchor controls when placing walls (with clear localized rejection feedback if a wall would block a player's last path!). Keyboard navigation (`Arrow` keys + `Enter`/`Space`, plus `M`/`H`/`V` shortcuts to switch tool).
- Responsive breakpoints: Fits `min(100%, 490px)` cleanly on desktop, 375x667 mobile, and 200% zoom without horizontal overflow.

## Artwork
- Functional fallback: Crisp CSS grid cells, tactile wooden-styled 2-cell walls, and dual-motif SVG pawns.
- Prompt file: `assets/prompts/013-maze-race.md` (optional catalog card illustration).
- Missing/corrupt image handling: Optional card thumbnail omitted until reviewed artwork exists; shared SVG card fallback active.

## Acceptance tests
- Unit tests (`games/013-maze-race/tests/rules.test.mjs`):
  - Initial 9×9 board: P1 at `(8,4)`, P2 at `(0,4)`, 10 walls each, BFS distance 8 for both.
  - Rejects moves through walls, out-of-bounds, overlapping/crossing walls, placing with 0 walls left, and any wall that traps either player (`blocks_path`).
  - Supports face-to-face straight jump over opponent pawn AND diagonal sidestep when a wall stands behind the opponent.
  - Reaching goal row triggers immediate win and locks further actions.
  - AI chooses legal actions across difficulties, takes immediate winning step, and is deterministic for a fixed seed.
- Browser E2E tests (`games/013-maze-race/tests/game.spec.mjs`):
  - Open from homepage catalog and direct URL with zero console/network errors.
  - Local 2-player pawn move, horizontal wall placement decreasing wall count, verifying wall blocks movement through it, and restart.
  - Vs computer legal AI response and immediate restart cancelling stale pending AI move.
  - Keyboard controls, Hebrew RTL with `.ltr-board`, mobile 375x667 no overflow, blocked storage resilience.
- Exact test commands and results (2026-12-31):
  - `npm run sync-index`: synced `index.html` static catalog snapshot with 13 complete games.
  - `npm run validate`: PASSED (`13/120 complete, 0 in_progress, 0 blocked, 107 pending (registry: 13)`).
  - `npm test`: PASSED (`80/80` tests across 17 suites — 4 Game 013 tests covering wall edge blocking, collision/crossing rejection, BFS path preservation trap rejection, face-to-face jump & blocked diagonal sidestep, goal-row win, AI immediate win & determinism + 76 prior tests).
  - `npm run test:e2e`: PASSED (`54/54` Chromium tests at root `/` and `54/54` at subpath `/Brain-Games`).
  - Known limitations: None for core Maze Race gameplay; optional decorative card illustration (`assets/images/013-maze-race/card.webp`) is pending in optional art backlog.

## Evidence and handoff
- Completed: Pure 9×9 Maze Race engine with wall overlap/crossing checks, BFS path preservation for both players, pawn jumping & diagonal sidesteps, and shortest-path AI (`rules.js`), bilingual strings (`i18n.js`), responsive accessible board with mode-assisted wall placement (`index.html`, `game.css`, `game.js`), unit & Playwright E2E tests, registry entry in `games.json`, synced `index.html` catalog snapshot, standalone prompt file (`assets/prompts/013-maze-race.md`).
- Optional art backlog: `assets/prompts/013-maze-race.md` (`card.webp`, low priority, not a release blocker).
- Next game: `014` (`oware`).
