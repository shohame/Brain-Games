# Game 018: Fox and Geese

## Identity
- ID: `018`
- Slug: `fox-and-geese`
- Category: `Board strategy`
- Title (EN): `Fox and Geese`
- Title (HE): `שועל ואווזים`
- Description (EN): `Asymmetric hunt on a 33-point cross board: 13 geese advance to trap the fox while the fox leaps over geese to shrink the flock.`
- Description (HE): `משחק ציד א-סימטרי על לוח צלב בעל 33 צמתים: 13 אווזים מתקדמים כדי ללכוד את השועל, בעוד השועל מדלג מעל אווזים כדי לדלל את הלהקה.`
- Status: `complete`
- Variant and originality: Classic Nordic/English **Fox and Geese (Halatafl)** on a 33-point 7×7 cross board (13 Geese vs 1 Fox). Includes selectable side (`Geese` or `Fox`) in Vs Computer mode as well as local 2-player play, forward/sideways goose herding, omni-directional fox movement with optional multi-jump capture chains, and asymmetric alpha-beta AI.

## Rules and objective
- Board topology: 33 valid intersections on a 7×7 cross (`(r >= 2 && r <= 4) || (c >= 2 && c <= 4)`). Every valid point connects orthogonally to adjacent valid points; strong points (`(r + c) % 2 === 0`) also connect diagonally to valid diagonal neighbors.
- Setup:
  - **13 Geese (`G`)** occupy row 4 (`c = 0..6`), row 5 (`c = 2..4`), and row 6 (`c = 2..4`).
  - **1 Fox (`F`)** starts at the center `(3, 3)`.
  - **Geese (`G`) move first**.
- Movement & Captures:
  - **Geese (`G`)**: Move 1 step along any connected line to an adjacent empty point **forward (`dr = -1`) or sideways (`dr = 0`)**. Geese cannot move backward (`dr = +1`) and cannot jump.
  - **Fox (`F`)**: Moves 1 step along any connected line in any direction (orthogonal or strong-node diagonal) to an adjacent empty point, OR jumps over an adjacent Goose along a connected straight line onto an empty point immediately beyond (`r + 2*dr, c + 2*dc`), removing that Goose.
  - **Multi-jump chains**: After jumping a Goose, if another jump is available from the landing point, the Fox may continue jumping OR click **End Turn** voluntarily. Jumping is optional at the start of the Fox's turn.
- Win & Draw conditions:
  - **Geese win** when the Fox has **zero legal moves** at the start of its turn (completely trapped).
  - **Fox wins** when the flock is reduced to **3 or fewer Geese** (`geese <= 3`, insufficient to trap the Fox) OR when Geese have zero legal moves.
  - **Draw**: 80 consecutive non-capturing plies or threefold repetition of the turn-start position.

## Engine
- File: `games/018-fox-and-geese/rules.js` (pure ES module, zero DOM/timer/storage dependencies).
- Constants: `GRID_SIZE = 7`, `FOX_WIN_MAX_GEESE = 3`, `VALID_SIDES = ['G', 'F']`, `VALID_MODES`, `VALID_DIFFICULTIES`, `MAX_NO_CAPTURE_PLIES = 80`.
- State schema:
  ```js
  {
    board: (null | 'G' | 'F')[][], // 7x7 cross; off-cross cells null
    currentPlayer: 'G' | 'F',
    foxChain: null | [number, number],
    status: 'playing' | 'won' | 'draw',
    winner: null | 'G' | 'F',
    endReason: null | 'fox_trapped' | 'flock_reduced' | 'geese_blocked' | 'draw_plies' | 'draw_repetition',
    noCapturePlies: number,
    positionCounts: Record<string, number>,
    lastAction: null | { type: 'move' | 'end_turn', player: 'G' | 'F', from?: [number, number], to?: [number, number], captured?: [number, number] | null },
    mode: 'computer' | 'local-two-player',
    difficulty: 'easy' | 'medium' | 'hard',
    humanSymbol: 'G' | 'F',
  }
  ```
- Exported functions:
  - `isValidPoint(r, c)`: true for the 33 cross intersections.
  - `isStrongPoint(r, c)`: true when `(r + c) % 2 === 0`.
  - `getAllowedDirections(r, c)`: orthogonal directions plus diagonal directions on strong points.
  - `countGeese(board)` and `findFox(board)`: fast piece queries.
  - `createInitialState(options = {})`: 13 Geese + 1 Fox at `(3,3)`, `G` starts.
  - `createCustomState(board, options = {})`: helper for deterministic testing of Fox multi-jumps, Fox trapping, flock reduction, and Goose forward/sideways restrictions.
  - `getLegalActions(state)`: returns legal actions for `currentPlayer` (including `{ type: 'end_turn' }` during a Fox multi-jump chain).
  - `applyAction(state, action)`: pure immutable transition returning `{ ok, state, action, reason }`.
  - `chooseAiAction(state, rng)`: asymmetric chain-aware alpha-beta negamax (`easy`: random; `medium`: depth 2; `hard`: depth 4) evaluating remaining geese, fox mobility, and goose advance cohesion.
- Timer/AI cancellation: Incrementing `sessionToken` and `clearTimeout` cancel pending AI moves (including Fox multi-jump chains) on restart, mode/difficulty/side change, or pagehide.
- Persistence: `brain-games:v1:game:018` storing `{ version: 1, mode, difficulty, humanSymbol, scores: { G, F, draw } }` with safe fallback.

## Interface
- Page path: `games/018-fox-and-geese/index.html`
- Controls: Mode selector (`Vs Computer` / `2 Players`), Play-as side selector (`Geese` / `Fox`, shown in Vs Computer mode), Difficulty selector (hidden in 2-player mode), inline **End Turn** button during Fox multi-jump chains, Restart, Reset scores, collapsible rules panel.
- Board & Accessibility: Forest-meadow wooden cross board SVG inside `.ltr-board` with interactive buttons on all 33 cross points, distinct SVG Fox emblem token (`F`) and Goose wing emblem tokens (`G`), live flock counter + Fox mobility badge, full keyboard arrow + Enter/Space navigation.
- Responsive breakpoints: Fits cleanly on desktop, 375×667 mobile, and 200% zoom with zero horizontal overflow.

## Artwork
- Functional fallback: Original carved pine-and-meadow SVG cross board with distinct Fox & Goose token emblems.
- Prompt file: `assets/prompts/018-fox-and-geese.md` (optional catalog card illustration).
- Missing/corrupt image handling: Optional card thumbnail omitted until reviewed artwork exists; shared SVG card fallback active.

## Acceptance tests
- Unit tests (`games/018-fox-and-geese/tests/rules.test.mjs`):
  - Exactly 33 cross points, 13 geese + 1 fox at `(3,3)`, Geese move forward/sideways only (never backward) and cannot jump.
  - Fox moves omni-directionally, jumps adjacent geese, supports optional multi-jump chains and voluntary `end_turn`.
  - Detects Geese win when Fox is trapped (0 moves) and Fox win when geese drop to <= 3.
  - AI plays legally as both Fox and Geese, captures when available, and is deterministic for fixed seed.
- Browser E2E tests (`games/018-fox-and-geese/tests/game.spec.mjs`):
  - Open from homepage catalog and direct URL with zero console/network errors.
  - Local 2-player goose advance and fox jump/step update positions & counts and restart cleanly.
  - Vs computer works as Geese and when switching to play as Fox (AI plays opening Goose move), and immediate restart cancels pending AI move.
  - Keyboard arrow/Enter play, Hebrew RTL with `.ltr-board`, mobile 375x667 no overflow, blocked storage resilience.
- Exact test commands and results:
  - `npm run sync-index`: Synced `index.html` static catalog snapshot with 18 complete games.
  - `npm run validate`: PASSED (`18/120 complete, 0 in_progress, 0 blocked, 102 pending`, registry: 18).
  - `npm test`: `104/104` passed across 22 suites (including 4 unit tests in `games/018-fox-and-geese/tests/rules.test.mjs`).
  - `npm run test:e2e`: `74/74` passed at root (`/`) and `74/74` passed at subpath (`/Brain-Games`).

## Evidence and handoff
- Implemented complete asymmetric Fox and Geese (Halatafl) engine on a 33-point cross board with playable side selection (Geese or Fox), forward/sideways goose herding, omni-directional fox jumps & optional multi-jump chains, trap/flock-reduction wins, depth-4 alpha-beta AI, bilingual EN/HE UI, unit and Playwright E2E tests, catalog sync, and optional prompt file `assets/prompts/018-fox-and-geese.md`.
- Next pending game: `019` (`hare-and-hounds`).
