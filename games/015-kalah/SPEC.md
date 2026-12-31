# Game 015: Kalah

## Identity
- ID: `015`
- Slug: `kalah`
- Category: `Board strategy`
- Title (EN): `Kalah`
- Title (HE): `קלאה (מנקלה)`
- Description (EN): `Sow seeds into pits and your own store to earn extra turns and capture opposite pits; most seeds wins.`
- Description (HE): `זרעו זרעים אל הגומות ואל המחסן שלכם כדי לזכות בתורות נוספים וללכוד גומות נגדיות; המרבה בזרעים מנצח.`
- Status: `complete`
- Variant and originality: Classic **Kalah (6,4)** and tournament **Kalah (6,6)** on a 14-house board (6 pits + 1 store per side). Materially distinct from Oware (`014`): players sow into their own store (skipping only the opponent's store), earn chained **extra turns** when landing in their own store, execute **opposite-pit captures** when landing in an empty own pit across from a non-empty opponent pit, and sweep remaining seeds when either side empties.

## Rules and objective
- Setup: 12 playable pits plus 2 end stores indexed counter-clockwise `0..13`:
  - South (`S`, Player 1) owns pits `0..5` (bottom row left-to-right) and store `6` (right).
  - North (`N`, Player 2) owns pits `7..12` (top row right-to-left) and store `13` (left).
  - Starting seeds per pit: `4` (48 total, default) or `6` (72 total).
- Sowing: Choose any non-empty pit on your side, lift all its seeds, and drop 1 seed into each subsequent house counter-clockwise (`(i + 1) % 14`), **including your own store** and **skipping the opponent's store**.
- Extra Turn: If the last seed lands in your own store (`6` for South, `13` for North), you immediately take another turn (chaining allowed).
- Opposite-Pit Capture: If the last seed lands in an **empty pit on your own side** (now holding 1 seed) and the directly opposite pit (`12 - lastPit`) holds at least 1 seed, capture both your landing seed and all seeds from the opposite pit into your store.
- Endgame Sweep: Immediately after any move that leaves all 6 pits of either South or North empty, the other player sweeps all remaining seeds on their side into their own store and the game ends.
- Win condition: Player with more seeds in their store wins; equal store totals result in a draw.

## Engine
- File: `games/015-kalah/rules.js` (pure ES module, zero DOM/timer/storage dependencies).
- Constants: `HOUSE_COUNT = 14`, `SOUTH_STORE = 6`, `NORTH_STORE = 13`, `VALID_SEEDS_PER_PIT = [4, 6]`, `VALID_MODES`, `VALID_DIFFICULTIES`.
- State schema:
  ```js
  {
    houses: number[],          // length 14; S pits 0..5, S store 6, N pits 7..12, N store 13
    seedsPerPit: 4 | 6,
    currentPlayer: 'S' | 'N',
    status: 'playing' | 'won' | 'draw',
    winner: null | 'S' | 'N',
    lastMove: null | { pit: number, player: 'S'|'N', extraTurn: boolean, captured: number, landedAt: number },
    moveCount: number,
    mode: 'computer' | 'local-two-player',
    difficulty: 'easy' | 'medium' | 'hard',
    humanSymbol: 'S' | 'N',
  }
  ```
- Exported functions:
  - `createInitialState(options = {})`: 6 pits per side with `seedsPerPit` (4 or 6), stores 0–0, `S` starts.
  - `createCustomState(houses, options = {})`: helper for deterministic testing of extra turns, opposite captures, wrap-around store skip, and sweeps.
  - `oppositePit(pit)`: returns `12 - pit` for playable pits `0..5` and `7..12`.
  - `getLegalPits(state)`: returns non-empty pit indices on `state.currentPlayer`'s side while `playing`.
  - `applyMove(state, pit)`: executes sowing, opponent-store skip, opposite capture, extra turn, and empty-side sweep purely without mutating input state.
  - `chooseAiMove(state, rng)`: returns a legal pit index or `null`.
    - `easy`: random legal pit.
    - `medium`: depth-3 extra-turn-aware alpha-beta negamax.
    - `hard`: depth-6 extra-turn-aware alpha-beta negamax evaluating store lead, home-side seed control, and extra-turn tempo (< 15 ms/move).
- Timer/AI cancellation: Incrementing `sessionToken` and `clearTimeout` cancel pending AI moves (including chained AI extra turns) on restart, mode/difficulty/seeds change, or pagehide.
- Persistence: `brain-games:v1:game:015` storing `{ version: 1, mode, difficulty, seedsPerPit, scores: { S, N, draw } }` with safe fallback.

## Interface
- Page path: `games/015-kalah/index.html`
- Controls: Mode selector (`Vs Computer` / `2 Players`), Difficulty selector (hidden in 2-player mode), Seeds/pit selector (`4` / `6`), Restart button, Reset scores button, collapsible rules panel.
- Board & Accessibility: Slate-emerald stone Mancala board inside `.ltr-board` with tall North Kalah (left), top row `12..7` right-to-left, bottom row `0..5` left-to-right, and tall South Kalah (right). Displays gem pebble pips + exact tabular seed count, highlights extra-turn and capture events, and supports keyboard digit keys `1`–`6` and standard button focus/Enter/Space.
- Responsive breakpoints: Fits cleanly on desktop, 375×667 mobile, and 200% zoom with zero horizontal overflow.

## Artwork
- Functional fallback: Original CSS carved stone board with emerald/amber gemstone pebble clusters and tall inlaid end stores.
- Prompt file: `assets/prompts/015-kalah.md` (optional catalog card illustration).
- Missing/corrupt image handling: Optional card thumbnail omitted until reviewed artwork exists; shared SVG card fallback active.

## Acceptance tests
- Unit tests (`games/015-kalah/tests/rules.test.mjs`):
  - Initial 4-seed (48) and 6-seed (72) setups, rejects wrong-side, store index, empty, out-of-bounds, and post-game moves without mutation.
  - Sows into own store, skips opponent store on wrap-around, and grants chained extra turns when landing in own store.
  - Captures landing seed + opposite pit seeds only when landing in an empty own pit with non-empty opposite pit (no capture if opposite is empty or landing in opponent pit).
  - Sweeps remaining seeds when either side empties and determines win/draw accurately with total seed conservation.
  - AI prioritizes extra-turn/capture combos, handles chained turns cleanly, is deterministic for fixed seed, and conserves seeds across full playouts.
- Browser E2E tests (`games/015-kalah/tests/game.spec.mjs`):
  - Open from homepage catalog and direct URL with zero console/network errors.
  - Local 2-player extra-turn move (pit 2 with 4 seeds lands in South store 6, keeps South's turn), second move switches to North, seeds selector switches to 6, and restart resets cleanly.
  - Vs computer replies legally (handling extra turns) and immediate restart cancels pending AI move.
  - Keyboard digit control, Hebrew RTL with `.ltr-board`, mobile 375x667 no overflow, blocked storage resilience.
- Exact test commands and results:
  - `npm run sync-index`: Synced `index.html` static catalog snapshot with 15 complete games.
  - `npm run validate`: PASSED (`15/120 complete, 0 in_progress, 0 blocked, 105 pending`, registry: 15).
  - `npm test`: `92/92` passed across 19 suites (including 5 unit tests in `games/015-kalah/tests/rules.test.mjs`).
  - `npm run test:e2e`: `62/62` passed at root (`/`) and `62/62` passed at subpath (`/Brain-Games`).

## Evidence and handoff
- Implemented complete Kalah (6,4 & 6,6) engine with extra turns, opposite-pit captures, empty-side sweep, extra-turn-aware depth-6 alpha-beta AI, bilingual EN/HE UI, unit and Playwright E2E tests, catalog sync, and optional prompt file `assets/prompts/015-kalah.md`.
- Next pending game: `016` (`fanorona`).
