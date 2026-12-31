# Game 011: Hex

## Identity
- ID: `011`
- Slug: `hex`
- Category: `Board strategy`
- Title (EN): `Hex`
- Title (HE): `הקס (Hex)`
- Description (EN): `Place stones on a diamond hex grid to connect your two opposite sides before your opponent.`
- Description (HE): `הניחו אבנים על לוח משושים כדי לחבר את שתי הצלעות הנגדיות שלכם לפני היריב.`
- Status: `complete`
- Variant and originality: Classic connection strategy game **Hex** supporting `7×7`, `9×9` (default), and `11×11` rhombus hex grids. Straight alternating placement (no pie/swap rule for accessible family play), exact BFS winning-chain detection, 0-1 Dijkstra shortest-connection AI across three difficulty tiers, and non-color-only stone motifs.

## Rules and objective
- Setup: Empty `N × N` (`N ∈ {7, 9, 11}`) diamond grid of hexagons. Each cell `(r, c)` has up to 6 neighbors: `(r-1,c)`, `(r-1,c+1)`, `(r,c-1)`, `(r,c+1)`, `(r+1,c-1)`, `(r+1,c)`.
- Side assignments:
  - **Red (`R`)** moves first and wins by forming a continuous chain of Red hexes connecting the **Top edge (`row = 0`)** to the **Bottom edge (`row = N - 1`)**.
  - **Blue (`B`)** moves second and wins by forming a continuous chain of Blue hexes connecting the **Left edge (`col = 0`)** to the **Right edge (`col = N - 1`)**.
- Turn order: Players alternate placing one stone of their color on any unoccupied hexagon. Stones never move or get removed.
- End condition: By the Hex Theorem, a full board always contains a winning path for exactly one player (draws are impossible). The game ends immediately as soon as a player connects their opposite edges; the shortest winning path is highlighted.
- Illegal actions: Placing on an occupied hex, out-of-bounds coordinates, or acting after game over are rejected without mutating state.

## Engine
- File: `games/011-hex/rules.js` (pure ES module, zero DOM/timer/storage dependencies).
- Constants: `VALID_SIZES = [7, 9, 11]`, `VALID_MODES = ['computer', 'local-two-player']`, `VALID_DIFFICULTIES = ['easy', 'medium', 'hard']`, `HEX_NEIGHBORS`.
- State schema:
  ```js
  {
    size: 7 | 9 | 11,
    board: Array<Array<null | 'R' | 'B'>>,
    currentPlayer: 'R' | 'B',
    status: 'playing' | 'won',
    winner: null | 'R' | 'B',
    winningPath: null | Array<[number, number]>,
    lastMove: null | { row: number, col: number, player: 'R' | 'B' },
    moveCount: number,
    mode: 'computer' | 'local-two-player',
    difficulty: 'easy' | 'medium' | 'hard',
    humanSymbol: 'R' | 'B',
  }
  ```
- Exported functions:
  - `createInitialState(options = {})`: initializes empty `N × N` board (`size` default 9, `R` starts).
  - `getNeighbors(size, r, c)`: returns valid hex neighbor coordinates.
  - `isValidMove(state, r, c)`: returns boolean.
  - `getLegalMoves(state)`: returns all empty `[r, c]` cells, or `[]` if terminal.
  - `findWinningPath(board, player)`: BFS returning shortest `[r, c][]` connecting opposite sides or `null`.
  - `computeConnectionDistance(board, player)`: 0-1 Dijkstra shortest empty-cell distance between `player`'s opposite edges (`0` = already won, `Infinity` = completely blocked).
  - `applyMove(state, r, c)`: validates, places stone, evaluates connection win purely without mutating input state.
  - `chooseAiMove(state, rng)`: returns `{ row, col }` or `null`.
    - `easy`: random empty cell (or immediate winning cell 40% of the time).
    - `medium`: immediate win / immediate block, else greedy `oppDist - ownDist` evaluation.
    - `hard`: immediate win / immediate block + bounded 2-ply search over top candidate hexes using shortest-path differential and center control (< 20 ms even on 11×11).
- Timer/AI cancellation: Incrementing `sessionToken` and `clearTimeout` cancel pending AI moves on restart, size/mode/difficulty change, or pagehide.
- Persistence: `brain-games:v1:game:011` storing `{ version: 1, size, mode, difficulty, scores: { R, B } }` with safe fallback.

## Interface
- Page path: `games/011-hex/index.html`
- Controls: Board Size selector (`7×7`, `9×9`, `11×11`), Mode selector (`Vs Computer` / `2 Players`), Difficulty selector (hidden in 2-player mode), Restart button, Reset scores button, collapsible rules panel.
- Board & Accessibility: Responsive rhombus hex layout inside `.ltr-board` using native `<button>` hex tiles with distinct Top/Bottom (Red) and Left/Right (Blue) labeled border bars, non-color-only stone motifs (Red solid dot / Blue hollow ring), winning-chain highlight, and full keyboard arrow navigation (`ArrowUp`/`Down`/`Left`/`Right`) + `Enter`/`Space`.
- Responsive breakpoints: Scales smoothly to fit 375×667 mobile, desktop, and 200% zoom with zero horizontal overflow.

## Artwork
- Functional fallback: Original CSS hex-polygon tiles, labeled colored side borders, and dual-motif SVG stones.
- Prompt file: `assets/prompts/011-hex.md` (optional catalog card illustration).
- Missing/corrupt image handling: Optional card thumbnail omitted until reviewed artwork exists; shared SVG card fallback active.

## Acceptance tests
- Unit tests (`games/011-hex/tests/rules.test.mjs`):
  - Initializes `7×7`, `9×9`, `11×11` empty boards with `N*N` legal moves and `R` starting.
  - Rejects occupied cell, out-of-bounds, and post-terminal moves without mutation.
  - Detects straight and zigzag Top-to-Bottom `R` winning paths and Left-to-Right `B` winning paths; non-adjacent diagonal `(r+1, c+1)` does NOT connect on a hex grid!
  - `computeConnectionDistance` accurately measures distance `0` on win, `1` when one cell away, and `Infinity` when opponent has a winning cut.
  - AI takes immediate winning connection, blocks opponent's distance-1 threat on medium/hard, and is deterministic for a fixed seed.
- Browser E2E tests (`games/011-hex/tests/game.spec.mjs`):
  - Open from homepage catalog and direct URL with zero console/network errors.
  - Local 2-player `7×7` Red Top-to-Bottom win, occupied hex disabled, score increment, winning path highlighted, board-size switch, and restart.
  - Vs computer legal AI response and immediate restart cancelling stale pending AI move.
  - Keyboard arrow navigation + Enter, Hebrew RTL with `.ltr-board`, mobile 375x667 no overflow, blocked storage resilience.
- Exact test commands and results (2026-12-31):
  - `npm run sync-index`: synced `index.html` static catalog snapshot with 11 complete games.
  - `npm run validate`: PASSED (`11/120 complete, 0 in_progress, 0 blocked, 109 pending (registry: 11)`).
  - `npm test`: PASSED (`71/71` tests across 15 suites — 4 Game 011 tests covering 7×7/9×9/11×11 initialization, hex neighbor geometry, Top-Bottom & Left-Right BFS wins, 0-1 Dijkstra shortest distance, AI blocking & determinism + 67 prior tests).
  - `npm run test:e2e`: PASSED (`46/46` Chromium tests at root `/` and `46/46` at subpath `/Brain-Games`).
  - Known limitations: Straight alternating Hex (pie/swap rule omitted by design for family clarity); optional decorative card illustration (`assets/images/011-hex/card.webp`) is pending in optional art backlog.

## Evidence and handoff
- Completed: Pure Hex engine with exact BFS winning-path finder, 0-1 BFS shortest-connection distance, and 3-tier AI (`rules.js`), bilingual strings (`i18n.js`), responsive diamond hex UI with colored border strips & dual-motif stones (`index.html`, `game.css`, `game.js`), unit & Playwright E2E tests, registry entry in `games.json`, synced `index.html` catalog snapshot, standalone prompt file (`assets/prompts/011-hex.md`).
- Optional art backlog: `assets/prompts/011-hex.md` (`card.webp`, low priority, not a release blocker).
- Next game: `012` (`dots-and-boxes`).
