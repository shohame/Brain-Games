# Game 010: Three Men's Morris

## Identity
- ID: `010`
- Slug: `three-mens-morris`
- Category: `Board strategy`
- Title (EN): `Three Men's Morris`
- Title (HE): `שלושה אבנים (טחנה קטנה)`
- Description (EN): `Place three stones each, then slide along board lines to form three in a row.`
- Description (HE): `הניחו שלוש אבנים לכל שחקן ולאחר מכן החליקו לאורך הקווים כדי ליצור שורה של שלוש.`
- Status: `complete`
- Variant and originality: Classic 9-point **Three Men's Morris** (including center diagonals) with distinct Placing and Moving phases, threefold-repetition and 50-ply move-limit draw safeguards to prevent endless loops, local two-player mode, and three AI difficulty tiers. Note: materially distinct from Tic Tac Toe (001) because only 3 stones per player exist and play continues dynamically along graph connections after placement.

## Rules and objective
- Setup: 9-point 3×3 board (`0..8`) connected by all orthogonal edges and the two main diagonals through the center (`0-4-8` and `2-4-6`). Each player has 3 stones; Dark (`B`) moves first, Light (`W`) moves second.
- Phase 1 (Placing): Players alternate placing one stone onto any empty point until all 6 stones are on the board. Aligning 3 stones along any of the 8 lines during placement wins immediately.
- Phase 2 (Moving): Once all 3 of a player's stones are placed, on each turn they slide one stone along a drawn connection to an adjacent empty point.
- Win condition: First player to align their 3 stones along any horizontal, vertical, or main diagonal line wins immediately.
- Repetition / Loop prevention:
  - **Threefold repetition**: If the exact same board + active player occurs 3 times, the match ends in a draw (`drawReason: 'repetition'`).
  - **50-ply moving limit**: If 50 consecutive sliding moves occur without a winner, the match ends in a draw (`drawReason: 'move_limit'`).
- Illegal actions: Placing on an occupied point, sliding to a non-adjacent or occupied point, moving opponent's stone, or acting after terminal state are rejected without mutating state.

## Engine
- File: `games/010-three-mens-morris/rules.js` (pure ES module, zero DOM/timer/storage dependencies).
- Constants: `NODE_COUNT = 9`, `STONES_PER_PLAYER = 3`, `WIN_LINES` (8 triplets), `ADJACENCY`, `MOVE_DRAW_LIMIT = 50`.
- State schema:
  ```js
  {
    board: Array<null | 'B' | 'W'>, // length 9
    unplaced: { B: number, W: number },
    currentPlayer: 'B' | 'W',
    status: 'playing' | 'won' | 'draw',
    winner: null | 'B' | 'W',
    winningLine: null | [number, number, number],
    drawReason: null | 'repetition' | 'move_limit',
    slidePlies: number,
    positionCounts: Record<string, number>,
    moveCount: number,
    lastAction: null | { type: 'place'|'move', from?: number, to: number, player: 'B'|'W' },
    mode: 'computer' | 'local-two-player',
    difficulty: 'easy' | 'medium' | 'hard',
    humanSymbol: 'B' | 'W',
  }
  ```
- Exported functions:
  - `createInitialState(options = {})`: empty 9-point board, 3 unplaced stones each, `B` starts.
  - `createCustomState(board, options = {})`: helper for testing sliding moves, wins, and repetition draws.
  - `getPhase(state, player)`: `'placing' | 'moving'`.
  - `findWinningLine(board, player)`: returns winning triplet or `null`.
  - `getLegalActions(state)`: returns `{ type: 'place', to }` or `{ type: 'move', from, to }`.
  - `applyAction(state, action)`: validates and applies action purely without mutating input state.
  - `chooseAiAction(state, rng)`: returns legal action or `null`.
    - `easy`: random legal action (occasional immediate win).
    - `medium`: immediate win/block + depth-2 alpha-beta.
    - `hard`: depth-6 alpha-beta negamax with line-threat and center-control evaluation (< 10 ms/move).
- Timer/AI cancellation: Incrementing `sessionToken` and `clearTimeout` cancel pending AI moves on restart, mode/difficulty change, or pagehide.
- Persistence: `brain-games:v1:game:010` storing `{ version: 1, mode, difficulty, scores: { B, W, draw } }` with safe fallback.

## Interface
- Page path: `games/010-three-mens-morris/index.html`
- Controls: Mode selector (`Vs Computer` / `2 Players`), Difficulty selector (hidden in 2-player mode), Restart button, Reset scores button, collapsible rules panel.
- Board & Accessibility: Crisp SVG 3×3 board showing orthogonal and diagonal connections with 9 native `<button>` intersection nodes inside `.ltr-board`, dual-motif stones (Dark solid dot / Light hollow ring), legal-destination highlights, winning-line highlight, and full keyboard arrow navigation + Enter/Space.
- Responsive breakpoints: Fits `min(100%, 380px)` cleanly on desktop, 375x667 mobile, and 200% zoom without horizontal overflow.

## Artwork
- Functional fallback: Original SVG geometric board with orthogonal and diagonal lines and dual-motif stones.
- Prompt file: `assets/prompts/010-three-mens-morris.md` (optional catalog card illustration).
- Missing/corrupt image handling: Optional card thumbnail omitted until reviewed artwork exists; shared SVG card fallback active.

## Acceptance tests
- Unit tests (`games/010-three-mens-morris/tests/rules.test.mjs`):
  - Initial empty board, 3 unplaced each, 9 legal placements, `B` starts.
  - Transitions cleanly from placing to moving phase after 6 placements; enforces adjacency (rejects non-adjacent slide e.g. `0 -> 8` or `1 -> 3`).
  - Detects win during both placement and sliding phases and locks state after win.
  - Detects threefold repetition draw and 50-slide move-limit draw.
  - AI chooses legal actions across difficulties, takes immediate win & blocks threats, deterministic for fixed seed.
- Browser E2E tests (`games/010-three-mens-morris/tests/game.spec.mjs`):
  - Open from homepage catalog and direct URL with zero console/network errors.
  - Local 2-player placing -> sliding phase transition, winning alignment via sliding move, score update, and restart.
  - Vs computer legal AI response and immediate restart cancelling stale pending AI move.
  - Keyboard arrow navigation + Enter, Hebrew RTL with `.ltr-board`, mobile 375x667 no overflow, blocked storage resilience.
- Exact test commands and results (2026-12-31):
  - `npm run sync-index`: synced `index.html` static catalog snapshot with 10 complete games.
  - `npm run validate`: PASSED (`10/120 complete, 0 in_progress, 0 blocked, 110 pending (registry: 10)`).
  - `npm test`: PASSED (`67/67` tests across 14 suites — 4 Game 010 tests covering placing/sliding transitions, adjacency, wins, threefold repetition & 50-ply move-limit draws, AI threat-blocking & determinism + 63 prior tests).
  - `npm run test:e2e`: PASSED (`42/42` Chromium tests at root `/` and `42/42` at subpath `/Brain-Games`).
  - Known limitations: None for core Three Men's Morris gameplay; optional decorative card illustration (`assets/images/010-three-mens-morris/card.webp`) is pending in optional art backlog.

## Evidence and handoff
- Completed: Pure 9-point Three Men's Morris engine with placing & sliding phases, repetition/move-limit draw safeguards, and depth-6 alpha-beta AI (`rules.js`), bilingual strings (`i18n.js`), responsive accessible SVG board (`index.html`, `game.css`, `game.js`), unit & Playwright E2E tests, registry entry in `games.json`, synced `index.html` catalog snapshot, standalone prompt file (`assets/prompts/010-three-mens-morris.md`).
- Optional art backlog: `assets/prompts/010-three-mens-morris.md` (`card.webp`, low priority, not a release blocker).
- Next game: `011` (`hex`).
