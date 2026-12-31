# Game 019: Hare and Hounds

## Identity
- ID: `019`
- Slug: `hare-and-hounds`
- Category: `Board strategy`
- Title (EN): `Hare and Hounds`
- Title (HE): `ארנב וכלבי ציד`
- Description (EN): `Three hounds advance across an 11-node board to corner the hare, while the hare tries to slip past them or force 10 non-advancing turns.`
- Description (HE): `שלושה כלבי ציד מתקדמים על לוח בן 11 צמתים כדי ללכוד את הארנב, בעוד הארנב מנסה לחמוק מאחוריהם או לגרור 10 מהלכי סרק.`
- Status: `complete`
- Variant and originality: Classic 19th-century **Hare and Hounds (*Le Jeu Militaire*)** on the iconic 11-node horizontal diamond-rectangle graph. Pure capture-free positional hunt (materially distinct from Fox and Geese `018`): 3 Hounds move forward/vertically without ever retreating; 1 Hare moves in any connected direction; includes selectable playable side (`Hounds` or `Hare`) in Vs Computer mode, local 2-player play, and depth-10 alpha-beta AI.

## Rules and objective
- Board topology: 11 nodes indexed `0..10` arranged across 5 columns (`col 0..4`) and 3 rows (`row 0..2`):
  - `0 (1,0)` left tip; `1 (0,1), 2 (1,1), 3 (2,1)`; `4 (0,2), 5 (1,2), 6 (2,2)`; `7 (0,3), 8 (1,3), 9 (2,3)`; `10 (1,4)` right tip.
  - Orthogonal edges connect adjacent nodes horizontally and vertically; diagonal edges connect left tip `0` to `1,3`, right tip `10` to `7,9`, and center `5` to `1,3,7,9`.
- Setup:
  - **3 Hounds (`D`)** start at `0`, `1`, and `3` (left end).
  - **1 Hare (`H`)** starts at `10` (right tip).
  - **Hounds (`D`) move first**.
- Movement (zero captures):
  - **Hounds (`D`)**: Move 1 step along a connected edge to an empty node **rightward (`to.col > from.col`) or vertically (`to.col === from.col`)**. Hounds cannot move leftward (`to.col < from.col`).
  - **Hare (`H`)**: Moves 1 step along any connected edge in **any direction** (left, right, up, down, or diagonal) to an empty node.
- Win conditions:
  - **Hounds win** when the Hare has **zero legal moves** (completely cornered).
  - **Hare wins** when:
    1. **Breakthrough / Escape**: The Hare reaches a column less than or equal to the leftmost Hound (`hare.col <= minHoundCol`), since Hounds can never move left to catch it.
    2. **Stall rule**: Hounds make **10 consecutive vertical-only moves** without advancing any Hound rightward (`stallCount >= 10`), OR Hounds have zero legal moves.

## Engine
- File: `games/019-hare-and-hounds/rules.js` (pure ES module, zero DOM/timer/storage dependencies).
- Constants: `NODE_COUNT = 11`, `MAX_STALL_MOVES = 10`, `NODES`, `ADJACENCY`, `VALID_SIDES = ['D', 'H']`, `VALID_MODES`, `VALID_DIFFICULTIES`.
- State schema:
  ```js
  {
    hounds: number[],          // sorted 3 node indices
    hare: number,              // node index 0..10
    currentPlayer: 'D' | 'H',
    stallCount: number,        // consecutive vertical Hound moves (resets to 0 on rightward Hound move)
    status: 'playing' | 'won',
    winner: null | 'D' | 'H',
    endReason: null | 'hare_trapped' | 'hare_escaped' | 'hound_stall' | 'hounds_blocked',
    lastMove: null | { player: 'D' | 'H', from: number, to: number },
    moveCount: number,
    mode: 'computer' | 'local-two-player',
    difficulty: 'easy' | 'medium' | 'hard',
    humanSymbol: 'D' | 'H',
  }
  ```
- Exported functions:
  - `createInitialState(options = {})`: Hounds at `[0, 1, 3]`, Hare at `10`, `D` moves first.
  - `createCustomState(hounds, hare, options = {})`: helper for deterministic testing of corner trap, breakthrough escape, stall win, and backward-hound rejection.
  - `getLegalMoves(state)`: returns all legal `{ from, to }` moves for `currentPlayer`.
  - `applyMove(state, move)`: pure immutable transition returning `{ ok, state, move, reason }`.
  - `chooseAiMove(state, rng)`: alpha-beta negamax (`easy`: random; `medium`: depth 4; `hard`: depth 10 — near-perfect play on the 1,320-state board in < 5 ms).
- Timer/AI cancellation: Incrementing `sessionToken` and `clearTimeout` cancel pending AI moves on restart, mode/difficulty/side change, or pagehide.
- Persistence: `brain-games:v1:game:019` storing `{ version: 1, mode, difficulty, humanSymbol, scores: { D, H } }` with safe fallback.

## Interface
- Page path: `games/019-hare-and-hounds/index.html`
- Controls: Mode selector (`Vs Computer` / `2 Players`), Play-as side selector (`Hounds` / `Hare`, shown in Vs Computer mode), Difficulty selector (hidden in 2-player mode), Restart, Reset scores, collapsible rules panel.
- Board & Accessibility: Vintage parlor navy-and-brass 11-node horizontal SVG board inside `.ltr-board`, brass Hound tokens (`D`, 3) and pearl-violet Hare token (`H`, 1) with distinct SVG icons, live stall counter (`0 / 10`), auto-selected Hare on Hare's turn, full keyboard arrow + Enter/Space navigation.
- Responsive breakpoints: Fits cleanly on desktop, 375×667 mobile, and 200% zoom with zero horizontal overflow.

## Artwork
- Functional fallback: Original SVG brass-inlaid 11-point military board with distinct Hound and Hare emblem medallions.
- Prompt file: `assets/prompts/019-hare-and-hounds.md` (optional catalog card illustration).
- Missing/corrupt image handling: Optional card thumbnail omitted until reviewed artwork exists; shared SVG card fallback active.

## Acceptance tests
- Unit tests (`games/019-hare-and-hounds/tests/rules.test.mjs`):
  - Initial setup (`[0,1,3]` vs `10`), exact symmetric 11-node adjacency, Hounds cannot move leftward, Hare moves in all connected directions.
  - Detects Hounds win when Hare is trapped at `10` (by `[7,8,9]`) or side pocket (`4` by `[1,5,7]`).
  - Detects Hare win on breakthrough (`hare.col <= minHoundCol`) and after 10 consecutive vertical-only Hound moves (and resets stall counter on rightward advance).
  - Hard AI finds forced trap / escape moves and is deterministic for fixed seed.
- Browser E2E tests (`games/019-hare-and-hounds/tests/game.spec.mjs`):
  - Open from homepage catalog and direct URL with zero console/network errors.
  - Local 2-player hound move, hare move, stall counter increment/reset, and restart cleanly.
  - Vs computer works as Hounds and as Hare (AI plays opening Hound move) and immediate restart cancels pending AI move.
  - Keyboard arrow/Enter play, Hebrew RTL with `.ltr-board`, mobile 375x667 no overflow, blocked storage resilience.
- Exact test commands and results:
  - `npm run sync-index`: Synced `index.html` static catalog snapshot with 19 complete games.
  - `npm run validate`: PASSED (`19/120 complete, 0 in_progress, 0 blocked, 101 pending`, registry: 19).
  - `npm test`: `108/108` passed across 23 suites (including 4 unit tests in `games/019-hare-and-hounds/tests/rules.test.mjs`).
  - `npm run test:e2e`: `78/78` passed at root (`/`) and `78/78` passed at subpath (`/Brain-Games`).

## Evidence and handoff
- Implemented complete Hare and Hounds (11-node French Military Game) engine with playable side selection (Hounds or Hare), forward/vertical Hound rules, Hare escape & 10-move vertical stall win conditions, depth-10 alpha-beta AI, bilingual EN/HE UI, unit and Playwright E2E tests, catalog sync, and optional prompt file `assets/prompts/019-hare-and-hounds.md`.
- Next pending game: `020` (`konane`).
