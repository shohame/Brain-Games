# Game 009: Nine Men's Morris

## Identity
- ID: `009`
- Slug: `nine-mens-morris`
- Category: `Board strategy`
- Title (EN): `Nine Men's Morris`
- Title (HE): `טחנה (תשעה אבנים)`
- Description (EN): `Place and move nine stones to form mills of three, remove opposing stones, and reduce or immobilize your opponent.`
- Description (HE): `הניחו והזיזו תשע אבנים ליצירת טחנות של שלוש, הסירו אבני יריב והכניעו אותו בצמצום או בחסימה.`
- Status: `complete`
- Variant and originality: Classic standard 24-node **Nine Men's Morris** with three phases (Placing, Moving, and Flying when reduced to 3 stones), protected-mill capture rule, immobilization and reduction victories, 50-move quiet draw and threefold repetition draw, local two-player mode, and three AI difficulty tiers.

## Rules and objective
- Setup: 24-point board formed by three concentric squares connected at the midpoints of their four sides (16 possible mill lines of 3 points). Each player starts with 9 unplaced stones in hand; Dark (`B`) moves first, Light (`W`) moves second.
- Phases:
  1. **Placing**: While a player has unplaced stones (`unplaced[p] > 0`), they place one stone per turn on any empty point.
  2. **Moving**: Once all 9 stones have been placed and the player has more than 3 stones on the board, they slide one of their stones along a connecting line to an adjacent empty point.
  3. **Flying**: Once all 9 stones have been placed and a player is reduced to exactly 3 stones, they may move ("fly") any of their stones to any empty point on the board.
- Forming a Mill & Capturing:
  - Completing a line of 3 of your stones along one of the 16 mill lines triggers a mandatory capture (`pendingCapture = true`).
  - Remove one opposing stone from the board. Stones currently part of an opposing mill are protected and cannot be removed **unless** all opposing stones on the board are inside mills.
- Win condition: Once the opponent has finished placing (`unplaced[opp] === 0`), you win if the opponent is reduced to fewer than 3 stones (`< 3`) OR has zero legal moves at the start of their turn.
- Draw condition: 50 consecutive moving/flying half-moves without a capture, or threefold repetition of the identical board, turn, and unplaced counts.

## Engine
- File: `games/009-nine-mens-morris/rules.js` (pure ES module, zero DOM/timer/storage dependencies).
- Constants: `NODE_COUNT = 24`, `STONES_PER_PLAYER = 9`, `NODE_COORDS`, `MILLS` (16 triplets), `ADJACENCY`, `QUIET_DRAW_LIMIT = 50`.
- State schema:
  ```js
  {
    board: Array<null | 'B' | 'W'>, // length 24
    unplaced: { B: number, W: number },
    currentPlayer: 'B' | 'W',
    pendingCapture: boolean,
    status: 'playing' | 'won' | 'draw',
    winner: null | 'B' | 'W',
    drawReason: null | 'fifty_move' | 'repetition',
    quietMoves: number,
    positionCounts: Record<string, number>,
    lastAction: null | { type: 'place'|'move'|'capture', from?: number, to?: number, target?: number, player: 'B'|'W' },
    moveCount: number,
    mode: 'computer' | 'local-two-player',
    difficulty: 'easy' | 'medium' | 'hard',
    humanSymbol: 'B' | 'W',
  }
  ```
- Exported functions:
  - `createInitialState(options = {})`: empty 24-node board, 9 unplaced stones each, `B` starts.
  - `createCustomState(board, options = {})`: helper for deterministic testing of mills, protected-mill captures, flying, immobilization, and draws.
  - `getPlayerPhase(state, player)`: returns `'placing' | 'moving' | 'flying'`.
  - `isInMill(board, index, player)`: returns true if `index` is part of a completed mill for `player`.
  - `getRemovableTargets(board, opponent)`: returns removable opponent stone indices respecting the protected-mill rule.
  - `getLegalActions(state)`: returns all legal actions (`{ type: 'place', to }`, `{ type: 'move', from, to }`, or `{ type: 'capture', target }`).
  - `applyAction(state, action)`: validates and applies one action purely without mutating input state.
  - `chooseAiTurn(state, rng)`: returns a complete legal turn sequence (1 action, or `[place/move, capture]` if a mill is formed) using random (`easy`), 1-ply heuristic (`medium`), or depth-3 alpha-beta negamax (`hard`, bounded < 20 ms).
- Timer/AI cancellation: Incrementing `sessionToken` and `clearTimeout` cancel pending AI moves (including between placement/move and capture) on restart, mode/difficulty change, or pagehide.
- Persistence: `brain-games:v1:game:009` storing `{ version: 1, mode, difficulty, scores: { B, W, draw } }` with safe fallback.

## Interface
- Page path: `games/009-nine-mens-morris/index.html`
- Controls: Mode selector (`Vs Computer` / `2 Players`), Difficulty selector (hidden in 2-player mode), Restart button, Reset scores button, collapsible rules panel.
- Board & Accessibility: Crisp SVG three-concentric-square board with 24 native `<button>` point intersections inside `.ltr-board`, spatial keyboard arrow navigation (`ArrowUp`/`Down`/`Left`/`Right`) + `Enter`/`Space`, dual-motif stones (Dark solid dot / Light hollow ring), legal destination and removable-target highlights, and live stone/hand counters.
- Responsive breakpoints: Fits `min(100%, 480px)` cleanly on desktop, 375x667 mobile, and 200% zoom without horizontal overflow.

## Artwork
- Functional fallback: Original SVG geometric Morris board lines and tactile CSS/SVG dual-motif stones.
- Prompt file: `assets/prompts/009-nine-mens-morris.md` (optional catalog card illustration).
- Missing/corrupt image handling: Optional card thumbnail omitted until reviewed artwork exists; shared SVG card fallback active.

## Acceptance tests
- Unit tests (`games/009-nine-mens-morris/tests/rules.test.mjs`):
  - Initial board empty, 9 unplaced each, 24 legal placements, `B` starts.
  - Forming a mill sets `pendingCapture = true` and blocks non-capture actions; protected mill stones cannot be removed while unprotected opponent stones exist, but become removable when all opponent stones are in mills.
  - Moving phase restricts movement to adjacent empty nodes; flying phase activates at 3 stones and allows moving to any empty node.
  - Reduction below 3 stones and opponent immobilization both trigger victory; 50 quiet moves trigger draw.
  - AI always returns legal complete turns across all difficulties, completes mills when available, and is deterministic for a fixed seed.
- Browser E2E tests (`games/009-nine-mens-morris/tests/game.spec.mjs`):
  - Open from homepage catalog and direct URL with zero console/network errors.
  - Local 2-player placement, forming a mill, removing an opponent stone, verifying counters update, and restart.
  - Vs computer legal AI response and immediate restart cancelling stale pending AI move.
  - Keyboard arrow navigation + Enter, Hebrew RTL with `.ltr-board`, mobile 375x667 no overflow, blocked storage resilience.
- Exact test commands and results (2026-12-31):
  - `npm run sync-index`: synced `index.html` static catalog snapshot with 9 complete games.
  - `npm run validate`: PASSED (`9/120 complete, 0 in_progress, 0 blocked, 111 pending (registry: 9)`).
  - `npm test`: PASSED (`63/63` tests across 13 suites — 5 Game 009 tests covering placing, mill capture & protected-mill rule, moving/flying phases, reduction & immobilization wins, 50-move quiet draw, and AI mill completion & determinism + 58 prior tests).
  - `npm run test:e2e`: PASSED (`38/38` Chromium tests at root `/` and `38/38` at subpath `/Brain-Games`).
  - Known limitations: None for core Nine Men's Morris gameplay; optional decorative card illustration (`assets/images/009-nine-mens-morris/card.webp`) is pending in optional art backlog.

## Evidence and handoff
- Completed: Pure 24-node Nine Men's Morris engine with placing/moving/flying phases, protected-mill capture rule, immobilization/reduction wins, draw rules, and depth-3 alpha-beta AI (`rules.js`), bilingual strings (`i18n.js`), responsive accessible SVG board with spatial arrow navigation (`index.html`, `game.css`, `game.js`), unit & Playwright E2E tests, registry entry in `games.json`, synced `index.html` catalog snapshot, standalone prompt file (`assets/prompts/009-nine-mens-morris.md`).
- Optional art backlog: `assets/prompts/009-nine-mens-morris.md` (`card.webp`, low priority, not a release blocker).
- Next game: `010` (`three-mens-morris`).
