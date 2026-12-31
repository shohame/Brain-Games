# Game 017: Alquerque

## Identity
- ID: `017`
- Slug: `alquerque`
- Category: `Board strategy`
- Title (EN): `Alquerque`
- Title (HE): `אלקרקי (Alquerque)`
- Description (EN): `Move stones along connected lines on a 5x5 point grid and jump over opposing stones in mandatory multi-jump chains.`
- Description (HE): `הזיזו אבנים לאורך קווי רשת 5x5 ודלגו מעל אבני היריב בשרשראות אכילה מחייבות.`
- Status: `complete`
- Variant and originality: Classic **Alquerque (Qirkat)** on the traditional 5×5 connected-intersection board (25 points, 12 stones per side, empty center). Materially distinct from Checkers (`005`) and Fanorona (`016`): all stones move omni-directionally 1 step along marked orthogonal and strong-node diagonal lines, capture by jumping over adjacent opponent stones onto empty intersections beyond, and execute mandatory chained multi-jumps without king promotion.

## Rules and objective
- Board topology: 5×5 grid of 25 intersections `(r, c)`. Every intersection connects orthogonally; **strong intersections** (`(r + c) % 2 === 0`) also connect diagonally. Every diagonal line runs solely through strong intersections.
- Setup: 12 Blue (`L`, Light/Player 1) stones and 12 Amber (`D`, Dark/Player 2) stones:
  - Rows 0–1 and `(2, 0), (2, 1)` hold Dark (`D`) stones.
  - Center `(2, 2)` is empty.
  - `(2, 3), (2, 4)` and Rows 3–4 hold Light (`L`) stones.
  - Light (`L`) moves first.
- Movement & Jump Capture:
  - **Step move**: Slide one of your stones 1 step along a marked line to an adjacent empty intersection (omni-directional).
  - **Jump capture**: Leap 2 steps in a straight marked direction `(dr, dc)` from `(r, c)` over an adjacent opposing stone at `(r + dr, c + dc)` onto an empty intersection at `(r + 2*dr, c + 2*dc)`. The jumped stone is removed immediately.
  - **Mandatory capture & multi-jump**: If any jump capture is available on your turn, you must jump. If the jumping stone can capture again from its new intersection, it must continue jumping until no further jump exists.
- Win & Draw conditions:
  - Win by capturing all 12 opposing stones or immobilizing the opponent (no legal moves at turn start).
  - Draw after 50 consecutive non-capturing plies or threefold repetition of the turn-start position.

## Engine
- File: `games/017-alquerque/rules.js` (pure ES module, zero DOM/timer/storage dependencies).
- Constants: `SIZE = 5`, `VALID_MODES`, `VALID_DIFFICULTIES`, `MAX_NO_CAPTURE_PLIES = 50`.
- State schema:
  ```js
  {
    board: (null | 'L' | 'D')[][], // 5x5
    currentPlayer: 'L' | 'D',
    mustContinueFrom: null | [number, number],
    status: 'playing' | 'won' | 'draw',
    winner: null | 'L' | 'D',
    endReason: null | 'elimination' | 'immobilized' | 'draw_plies' | 'draw_repetition',
    noCapturePlies: number,
    positionCounts: Record<string, number>,
    lastMove: null | { from: [number, number], to: [number, number], captured: null | [number, number], player: 'L' | 'D' },
    mode: 'computer' | 'local-two-player',
    difficulty: 'easy' | 'medium' | 'hard',
    humanSymbol: 'L' | 'D',
  }
  ```
- Exported functions:
  - `isStrongNode(r, c)`: true when `(r + c) % 2 === 0`.
  - `getAllowedDirections(r, c)`: orthogonal 4 directions plus diagonal 4 directions on strong nodes.
  - `countPieces(board)`: `{ L, D }`.
  - `createInitialState(options = {})`: traditional 12v12 Alquerque setup, empty center, `L` moves first.
  - `createCustomState(board, options = {})`: helper for deterministic testing of multi-jumps, mandatory captures, immobilization, and draws.
  - `getLegalMoves(state)`: returns all legal moves (`{ from, to, captured }`), enforcing mandatory capture and mandatory multi-jump continuation from `mustContinueFrom`.
  - `applyMove(state, move)`: pure immutable transition returning `{ ok, state, move, reason }`.
  - `chooseAiMove(state, rng)`: multi-jump-aware alpha-beta negamax (`easy`: random; `medium`: depth 3; `hard`: depth 5).
- Timer/AI cancellation: Incrementing `sessionToken` and `clearTimeout` cancel pending AI moves (including chained AI multi-jumps) on restart, mode/difficulty change, or pagehide.
- Persistence: `brain-games:v1:game:017` storing `{ version: 1, mode, difficulty, scores: { L, D, draw } }` with safe fallback.

## Interface
- Page path: `games/017-alquerque/index.html`
- Controls: Mode selector (`Vs Computer` / `2 Players`), Difficulty selector (hidden in 2-player mode), Restart, Reset scores, collapsible rules panel.
- Board & Accessibility: Warm sandstone carved SVG board inside `.ltr-board` with bronze lines and interactive intersection buttons, dual-motif sapphire (`L`, ring) and terracotta (`D`, diamond dot) stones, piece counters, full keyboard arrow + Enter/Space navigation.
- Responsive breakpoints: Fits cleanly on desktop, 375×667 mobile, and 200% zoom with zero horizontal overflow.

## Artwork
- Functional fallback: Original carved sandstone SVG board with bronze grid lines and ceramic sapphire/terracotta pieces.
- Prompt file: `assets/prompts/017-alquerque.md` (optional catalog card illustration).
- Missing/corrupt image handling: Optional card thumbnail omitted until reviewed artwork exists; shared SVG card fallback active.

## Acceptance tests
- Unit tests (`games/017-alquerque/tests/rules.test.mjs`):
  - Initial 12v12 setup with empty `(2,2)`, strong/weak diagonal rules, rejects illegal moves without mutation.
  - Enforces mandatory jump capture over step moves and removes jumped opponent stone.
  - Enforces mandatory chained multi-jumps with the same stone until no further jump exists.
  - Detects elimination win, immobilization win, and 50-ply draw; AI takes winning jumps and multi-jumps deterministically.
- Browser E2E tests (`games/017-alquerque/tests/game.spec.mjs`):
  - Open from homepage catalog and direct URL with zero console/network errors.
  - Local 2-player step + mandatory jump capture updates stone counts and restarts cleanly.
  - Vs computer replies legally (including multi-jumps) and immediate restart cancels pending AI move.
  - Keyboard arrow/Enter play, Hebrew RTL with `.ltr-board`, mobile 375x667 no overflow, blocked storage resilience.
- Exact test commands and results:
  - `npm run sync-index`: Synced `index.html` static catalog snapshot with 17 complete games.
  - `npm run validate`: PASSED (`17/120 complete, 0 in_progress, 0 blocked, 103 pending`, registry: 17).
  - `npm test`: `100/100` passed across 21 suites (including 4 unit tests in `games/017-alquerque/tests/rules.test.mjs`).
  - `npm run test:e2e`: `70/70` passed at root (`/`) and `70/70` passed at subpath (`/Brain-Games`).

## Evidence and handoff
- Implemented complete Alquerque (5×5 connected grid) engine with strong/weak diagonal lines, mandatory jump captures and chained multi-jumps, elimination/immobilization/draw checks, depth-5 alpha-beta AI, bilingual EN/HE UI, unit and Playwright E2E tests, catalog sync, and optional prompt file `assets/prompts/017-alquerque.md`.
- Next pending game: `018` (`fox-and-geese`).
