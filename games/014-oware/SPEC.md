# Game 014: Oware

## Identity
- ID: `014`
- Slug: `oware`
- Category: `Board strategy`
- Title (EN): `Oware`
- Title (HE): `אווארה (Oware)`
- Description (EN): `Sow seeds counter-clockwise under traditional Oware Abapa rules, capturing 2s and 3s while respecting starvation rules.`
- Description (HE): `זרעו זרעים נגד כיוון השעון לפי חוקי אווארה (Abapa), לכדו 2 ו-3 זרעים ושמרו על חוקי ההזנה.`
- Status: `complete`
- Variant and originality: Traditional **Oware Abapa** (standard international rules) on a 12-pit board (4 seeds per pit = 48 total). Includes starting-pit skip on 12+ seeds, backward chain captures of 2s and 3s in opponent pits, Grand Slam no-capture preservation, mandatory feeding when opponent is empty, cycle-split termination on threefold repetition, local two-player mode, and depth-6 alpha-beta AI.

## Rules and objective
- Setup: 12 pits indexed counter-clockwise `0..11`, each starting with 4 seeds (48 seeds total).
  - South (`S`, Player 1) owns pits `0..5` (bottom row left-to-right) and moves first.
  - North (`N`, Player 2) owns pits `6..11` (top row right-to-left).
- Sowing: Choose any non-empty pit on your side, lift all its seeds, and drop 1 seed into each subsequent pit counter-clockwise (`(i + 1) % 12`). If a pit holds 12 or more seeds, skip the starting pit so it remains empty after sowing.
- Capturing: If the final seed lands in an opponent pit bringing it to **2 or 3 seeds**, capture those seeds and continue capturing backward through immediately preceding opponent pits that also have 2 or 3 seeds.
- Starvation / Grand Slam (Abapa rules):
  - **Grand Slam**: If a capture would remove every remaining seed on the opponent's side, the move is still played, but **no seeds are captured** (all sown seeds remain on the board).
  - **Mandatory Feeding**: If the opponent currently has 0 seeds on their side, you MUST play a move that drops at least one seed onto the opponent's side if any such move exists.
  - **Unfeedable Endgame**: If the opponent has 0 seeds and no legal move can feed them, the game ends immediately and each player adds the remaining seeds on their own side to their store.
- Repetition Split: If the exact `(pits, currentPlayer)` state repeats 3 times (infinite chase), the game ends and each player claims the remaining seeds on their own side.
- Win condition: First player to reach **25 or more** captured seeds wins immediately (or higher total after endgame/cycle collection; `24–24` is a draw).

## Engine
- File: `games/014-oware/rules.js` (pure ES module, zero DOM/timer/storage dependencies).
- Constants: `PIT_COUNT = 12`, `SEEDS_PER_PIT = 4`, `TOTAL_SEEDS = 48`, `WIN_THRESHOLD = 25`, `VALID_MODES`, `VALID_DIFFICULTIES`.
- State schema:
  ```js
  {
    pits: number[],              // length 12; S owns 0..5, N owns 6..11
    stores: { S: number, N: number },
    currentPlayer: 'S' | 'N',
    status: 'playing' | 'won' | 'draw',
    winner: null | 'S' | 'N',
    endReason: null | 'majority' | 'unfeedable' | 'cycle',
    positionCounts: Record<string, number>,
    lastMove: null | { pit: number, player: 'S'|'N', captured: number, grandSlamForgiven: boolean },
    moveCount: number,
    mode: 'computer' | 'local-two-player',
    difficulty: 'easy' | 'medium' | 'hard',
    humanSymbol: 'S' | 'N',
  }
  ```
- Exported functions:
  - `createInitialState(options = {})`: 12 pits × 4 seeds, stores 0–0, `S` starts.
  - `createCustomState(pits, stores, options = {})`: helper for deterministic testing of captures, Grand Slam, mandatory feeding, and cycles.
  - `getSideSeeds(pits, player)`: sum of seeds on `player`'s 6 pits.
  - `getLegalPits(state)`: returns legal pit indices for `state.currentPlayer`, enforcing mandatory feeding when opponent's side is empty.
  - `applyMove(state, pit)`: executes sowing, 12+ skip, chain capture with Grand Slam preservation, and terminal checks purely without mutating input state.
  - `chooseAiMove(state, rng)`: returns a legal pit index or `null`.
    - `easy`: random legal pit.
    - `medium`: depth-3 alpha-beta negamax.
    - `hard`: depth-6 alpha-beta negamax with store difference + mobility + vulnerability heuristic (< 15 ms/move).
- Timer/AI cancellation: Incrementing `sessionToken` and `clearTimeout` cancel pending AI moves on restart, mode/difficulty change, or pagehide.
- Persistence: `brain-games:v1:game:014` storing `{ version: 1, mode, difficulty, scores: { S, N, draw } }` with safe fallback.

## Interface
- Page path: `games/014-oware/index.html`
- Controls: Mode selector (`Vs Computer` / `2 Players`), Difficulty selector (hidden in 2-player mode), Restart button, Reset scores button, collapsible rules panel.
- Board & Accessibility: Warm carved wood board inside `.ltr-board` displaying North store (left), two rows of 6 pit buttons (top row `11..6` right-to-left, bottom row `0..5` left-to-right), and South store (right), with counter-clockwise flow indicators, visual seed dots + exact numeric counts, keyboard arrow navigation + Enter/Space + digit keys `1`–`6` for South pits.
- Responsive breakpoints: Fits cleanly on desktop, 375×667 mobile, and 200% zoom with zero horizontal overflow.

## Artwork
- Functional fallback: Original CSS wooden trough board, recessed oval pits, visual seed clusters, and large tabular numerals.
- Prompt file: `assets/prompts/014-oware.md` (optional catalog card illustration).
- Missing/corrupt image handling: Optional card thumbnail omitted until reviewed artwork exists; shared SVG card fallback active.

## Acceptance tests
- Unit tests (`games/014-oware/tests/rules.test.mjs`):
  - Initial 12×4 = 48 seeds, `S` starts with 6 legal pits (`0..5`), rejects opponent pits and empty pits without mutation.
  - Counter-clockwise sowing, skipping starting pit on 12+ seeds, and total seed conservation (`pits + stores === 48`) across random/full matches.
  - Chain capture of consecutive 2s and 3s in opponent pits; Grand Slam preserves opponent seeds instead of starving them.
  - Mandatory feeding restricts legal moves to feeding pits when opponent has 0 seeds; unfeedable position ends game and awards remaining seeds.
  - Majority win at 25+ seeds and threefold cycle split draw/win; AI legal, captures when available, deterministic with fixed seed.
- Browser E2E tests (`games/014-oware/tests/game.spec.mjs`):
  - Open from homepage catalog and direct URL with zero console/network errors.
  - Local 2-player sowing updates pit counts and turns, disables opponent/empty pits, and restarts cleanly.
  - Vs computer legal AI response and immediate restart cancelling stale pending AI move.
  - Keyboard digit/arrow controls, Hebrew RTL with `.ltr-board`, mobile 375x667 no overflow, blocked storage resilience.
- Exact test commands and results:
  - `npm run sync-index`: Synced `index.html` static catalog snapshot with 14 complete games.
  - `npm run validate`: PASSED (`14/120 complete, 0 in_progress, 0 blocked, 106 pending`, registry: 14).
  - `npm test`: `87/87` passed across 18 suites (including 7 unit tests in `games/014-oware/tests/rules.test.mjs`).
  - `npm run test:e2e`: `58/58` passed at root (`/`) and `58/58` passed at subpath (`/Brain-Games`).

## Evidence and handoff
- Implemented complete Oware Abapa engine, depth-6 alpha-beta AI, bilingual EN/HE UI, unit and Playwright E2E tests, catalog sync, and optional prompt file `assets/prompts/014-oware.md`.
- Next pending game: `015` (`kalah`).
