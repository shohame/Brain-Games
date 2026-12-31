# Game 016: Fanorona

## Identity
- ID: `016`
- Slug: `fanorona`
- Category: `Board strategy`
- Title (EN): `Fanorona`
- Title (HE): `פנורונה (Fanorona)`
- Description (EN): `Slide stones along connected intersections to capture lines of opposing pieces by approach or withdrawal.`
- Description (HE): `החליקו אבנים לאורך צמתים מחוברים ולכדו שורות של אבני יריב בהתקרבות או בנסיגה.`
- Status: `complete`
- Variant and originality: Traditional Malagasy **Fanorona** supporting both **Fanorona Dimy (5×5, default)** and full **Fanorona Tsivy (9×5)** boards with authentic strong/weak intersection diagonals, mandatory opening captures, optional multi-capture chains with standard anti-revisit and direction-change constraints, and approach-vs-withdrawal selection.

## Rules and objective
- Board topology: `rows = 5`, `cols = 5` (Dimy, 12 stones each) or `cols = 9` (Tsivy, 22 stones each).
  - Every intersection `(r, c)` connects orthogonally to adjacent intersections.
  - **Strong intersections** (`(r + c) % 2 === 0`) also connect diagonally to adjacent intersections; **weak intersections** (`(r + c) % 2 === 1`) connect orthogonally only.
- Setup: Top two rows are Black (`B`), bottom two rows are White (`W`), middle row (`r = 2`) alternates `B, W, ...` around an empty center `(2, floor(cols / 2))` with exact 180° color-inversion symmetry. White (`W`) moves first.
- Movement & Capture:
  - Move one stone 1 step along a connected line to an adjacent empty intersection `(toR, toC)` in direction `(dr, dc)`.
  - **Approach capture**: Removes the contiguous line of opponent stones starting immediately ahead at `(toR + dr, toC + dc)` in direction `(dr, dc)`.
  - **Withdrawal capture**: Removes the contiguous line of opponent stones starting immediately behind at `(fromR - dr, fromC - dc)` in direction `(-dr, -dc)`.
  - If a move can capture by both approach and withdrawal, the player chooses one capture direction.
  - **Mandatory first capture**: If any capturing move exists at turn start, the player must capture; otherwise any 1-step non-capturing move (*paika*) is legal.
- Capture chain constraints:
  - After a capture, the same stone may optionally keep capturing in a chain (or the player may click **End Turn**).
  - **Constraint 1 (No revisit)**: The stone may not return to any intersection already visited during the current turn.
  - **Constraint 2 (Direction change)**: The stone may not move in the exact same `(dr, dc)` direction on two consecutive captures in the chain.
  - **Constraint 3 (Captures only)**: Only capturing moves are legal during a chain continuation; if none remain, the turn passes automatically.
- Win & Draw conditions:
  - Win by capturing all opposing stones or leaving the opponent with zero legal moves.
  - Draw after 60 consecutive non-capturing plies or threefold repetition of the turn-start position.

## Engine
- File: `games/016-fanorona/rules.js` (pure ES module, zero DOM/timer/storage dependencies).
- Constants: `ROWS = 5`, `VALID_VARIANTS = ['dimy', 'tsivy']` (`dimy` = 5×5, `tsivy` = 9×5), `VALID_MODES`, `VALID_DIFFICULTIES`, `MAX_NO_CAPTURE_PLIES = 60`.
- State schema:
  ```js
  {
    variant: 'dimy' | 'tsivy',
    rows: 5,
    cols: 5 | 9,
    board: (null | 'W' | 'B')[][],
    currentPlayer: 'W' | 'B',
    chain: null | {
      pos: [number, number],
      visited: string[],          // "r,c" keys visited this turn
      lastDir: [number, number],  // [dr, dc] of previous capture
    },
    status: 'playing' | 'won' | 'draw',
    winner: null | 'W' | 'B',
    endReason: null | 'elimination' | 'immobilized' | 'draw_plies' | 'draw_repetition',
    noCapturePlies: number,
    positionCounts: Record<string, number>,
    lastAction: null | {
      type: 'move' | 'end_turn',
      player: 'W' | 'B',
      from?: [number, number],
      to?: [number, number],
      captureType?: 'none' | 'approach' | 'withdrawal',
      captured?: [number, number][],
    },
    mode: 'computer' | 'local-two-player',
    difficulty: 'easy' | 'medium' | 'hard',
    humanSymbol: 'W' | 'B',
  }
  ```
- Exported functions:
  - `isStrongNode(r, c)`: true when `(r + c) % 2 === 0`.
  - `getNeighbors(rows, cols, r, c)`: valid orthogonal + strong-node diagonal neighbors.
  - `createInitialState(options = {})`: creates Dimy (5×5) or Tsivy (9×5) starting state with White to move.
  - `createCustomState(board, options = {})`: helper for deterministic testing of approach, withdrawal, chains, and terminal states.
  - `countPieces(board)`: `{ W, B }`.
  - `getLegalActions(state)`: returns all legal move actions (enforcing mandatory capture at turn start and chain constraints during a chain, plus `{ type: 'end_turn' }` during an active chain).
  - `applyAction(state, action)`: pure immutable transition returning `{ ok, state, action, reason }`.
  - `chooseAiAction(state, rng)`: chain-aware alpha-beta negamax (`easy`: random; `medium`: depth 2; `hard`: depth 3 with capture-first move ordering).
- Timer/AI cancellation: Incrementing `sessionToken` and `clearTimeout` cancel pending AI moves (including multi-step AI chains) on restart, mode/difficulty/variant change, or pagehide.
- Persistence: `brain-games:v1:game:016` storing `{ version: 1, mode, difficulty, variant, scores: { W, B, draw } }` with safe fallback.

## Interface
- Page path: `games/016-fanorona/index.html`
- Controls: Mode selector (`Vs Computer` / `2 Players`), Difficulty selector (hidden in 2-player mode), Board selector (`5×5 Dimy` / `9×5 Tsivy`), inline **End Turn** button (visible during optional capture chain), inline **Approach / Withdrawal** disambiguation bar (visible only when a chosen destination supports both capture directions), Restart, Reset scores, collapsible rules panel.
- Board & Accessibility: Responsive SVG board lines (showing exact strong/weak diagonals) with interactive intersection buttons overlaid inside `.ltr-board`, stone counters for White and Black, distinct color + inner-ring visual motifs, full keyboard arrow + Enter/Space navigation.
- Responsive breakpoints: Fits cleanly on desktop, 375×667 mobile, and 200% zoom with zero horizontal overflow.

## Artwork
- Functional fallback: Original carved warm-rosewood SVG board with crisp orthogonal/diagonal lines and dual-motif ivory/obsidian carved stones.
- Prompt file: `assets/prompts/016-fanorona.md` (optional catalog card illustration).
- Missing/corrupt image handling: Optional card thumbnail omitted until reviewed artwork exists; shared SVG card fallback active.

## Acceptance tests
- Unit tests (`games/016-fanorona/tests/rules.test.mjs`):
  - Initial Dimy (5×5, 12v12) and Tsivy (9×5, 22v22) setups, strong vs weak node diagonal adjacency, rejects illegal/non-capturing moves when capture is available.
  - Captures contiguous opponent line by Approach and by Withdrawal; offers both choices when a move qualifies for both.
  - Enforces multi-capture chain constraints: same stone continues, blocks revisiting visited nodes, blocks repeating the exact same direction consecutively, allows ending turn voluntarily.
  - Detects elimination win, immobilization win, and 60-ply draw; AI selects legal captures/chains, is deterministic with fixed seed.
- Browser E2E tests (`games/016-fanorona/tests/game.spec.mjs`):
  - Open from homepage catalog and direct URL with zero console/network errors.
  - Local 2-player opening capture reduces opponent stone count, supports variant switch (5×5 <-> 9×5), and restarts cleanly.
  - Vs computer replies legally (handling chains) and immediate restart cancels pending AI move.
  - Keyboard arrow/Enter play, Hebrew RTL with `.ltr-board`, mobile 375x667 no overflow, blocked storage resilience.
- Exact test commands and results:
  - `npm run sync-index`: Synced `index.html` static catalog snapshot with 16 complete games.
  - `npm run validate`: PASSED (`16/120 complete, 0 in_progress, 0 blocked, 104 pending`, registry: 16).
  - `npm test`: `96/96` passed across 20 suites (including 4 unit tests in `games/016-fanorona/tests/rules.test.mjs`).
  - `npm run test:e2e`: `66/66` passed at root (`/`) and `66/66` passed at subpath (`/Brain-Games`).

## Evidence and handoff
- Implemented complete Fanorona (Dimy 5×5 & Tsivy 9×5) engine with strong/weak diagonal topology, approach & withdrawal captures, capture-chain constraints (no revisit, direction change, optional end-turn), chain-aware alpha-beta AI, bilingual EN/HE UI, unit and Playwright E2E tests, catalog sync, and optional prompt file `assets/prompts/016-fanorona.md`.
- Next pending game: `017` (`alquerque`).
