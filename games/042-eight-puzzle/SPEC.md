# Game 042: Eight Puzzle

## Identity
- ID: `042`
- Slug: `eight-puzzle`
- Category: `Spatial puzzles`
- Title (EN): `Eight Puzzle`
- Title (HE): `חידת ה-8 (אתגר אופטימלי)`
- Description (EN): `Master the classic 3×3 sliding puzzle with exact A* move-optimal par challenges across Easy, Medium, and Hard depths.`
- Description (HE): `פתרו את חידת ה-3×3 הקלאסית באתגרי מספר מהלכים אופטימלי מדויק (A*) ברמות קל, בינוני וקשה.`
- Status: `complete`
- Variant and originality: Classic **3×3 Eight Puzzle** differentiated from Game 041 (`fifteen-puzzle`) by **exact A* shortest-path par targets**: every generated board is verified via exact A* (Manhattan + Linear Conflict) to lie in a precise optimal-depth band (`Easy`: 6–10 optimal moves, `Medium`: 12–17 optimal moves, `Hard`: 20–26 optimal moves), displays exact `Optimal Par`, awards Optimal Clear badges when solved in `moves === optimalMoves`, and provides exact shortest-path hints.

## Rules and objective
- Board: `3×3` tray containing 8 numbered tiles (`1`–`8`) and 1 blank space (`0`).
- Goal: Arrange tiles `1` through `8` left-to-right, top-to-bottom with the blank in the bottom-right corner—ideally matching the exact **Optimal Par** move count!
- Controls: Click any tile in the same row or column as the blank space to slide it, or press Arrow keys (`↑`, `↓`, `←`, `→`) to shift an adjacent tile into the empty space.

## Engine
- File: `games/042-eight-puzzle/rules.js` (pure ES module, zero DOM/timer/storage dependencies).
- Constants: `SIZE = 3`, `GOAL = [1, 2, 3, 4, 5, 6, 7, 8, 0]`, `VALID_DIFFICULTIES = ['easy', 'medium', 'hard']`, `DIFFICULTY_BANDS = { easy: [6, 10], medium: [12, 17], hard: [20, 26] }`.
- State schema:
  ```js
  {
    difficulty: 'easy' | 'medium' | 'hard',
    seed: string | number,
    initialTiles: number[],  // length 9, reachable
    tiles: number[],         // length 9, values 0..8
    optimalMoves: number,    // exact A* shortest path length from initialTiles
    history: Array<{ tiles: number[], moves: number }>,
    status: 'playing' | 'won',
    moves: number,
    hintsUsed: number,
  }
  ```
- Exported functions:
  - `countInversions(tiles)` and `isSolvable(tiles)`: exact `3×3` parity check (`inversions % 2 === 0`).
  - `isSolved(tiles)`, `manhattanDistance(tiles)`, `linearConflictHeuristic(tiles)`.
  - `solveOptimal(tiles)`: exact A* solver returning the shortest sequence of tile indices to slide to reach `GOAL` (guaranteed optimal!).
  - `generateChallenge(difficulty, rng)`: deterministically generates a reachable `3×3` board whose exact `optimalMoves` falls inside the difficulty's par band.
  - `createInitialState(options = {})`, `createStateFromTiles(tiles, options = {})`, `getMovableIndices(tiles)`, `slideTile(state, index)`, `slideDirection(state, dir)`, `applyHint(state)`, `undoMove(state)`, `restartCurrentPuzzle(state)`.
- Persistence: `brain-games:v1:game:042` storing `{ version: 1, difficulty, optimalClears: { easy, medium, hard }, solved: { easy, medium, hard } }` with safe fallback.

## Interface
- Page path: `games/042-eight-puzzle/index.html`
- Controls: Difficulty selector (`Easy 6–10` / `Medium 12–17` / `Hard 20–26`), New Challenge, Restart, Undo, Optimal Hint, collapsible rules panel.
- Board & Accessibility: Crisp `3×3` framed tile tray inside `.ltr-board`, emerald home-positioned tiles, live `Moves`, `Optimal Par`, `Optimal clears`, and `Hints` pills, and full arrow-key sliding + Enter/Space tile activation.
- Responsive breakpoints: Fits cleanly on desktop, 375×667 mobile, and 200% zoom with zero horizontal overflow.

## Artwork
- Functional fallback: Tactile beveled 3×3 sliding tiles with emerald home accents and golden par-target indicators.
- Prompt file: `assets/prompts/042-eight-puzzle.md` (optional catalog card illustration).
- Missing/corrupt image handling: Optional card thumbnail omitted until reviewed artwork exists; shared SVG card fallback active.

## Acceptance tests
- Unit tests (`games/042-eight-puzzle/tests/rules.test.mjs`):
  - Verifies exact `3×3` even-inversion solvability and rejects odd-inversion unsolvable boards.
  - Generates deterministic challenges inside exact optimal-move bands for `easy`, `medium`, and `hard`.
  - Verifies `solveOptimal` produces exact shortest-path solutions matching `optimalMoves`, and verifies sliding, undo, restart, optimal hint, and win state.
- Browser E2E tests (`games/042-eight-puzzle/tests/game.spec.mjs`):
  - Open from homepage catalog and direct URL with zero console/network errors.
  - Slides tiles, verifies Optimal Par display, uses Undo/Hint/Restart, and switches difficulty (`easy` -> `medium`).
  - Arrow-key sliding, Hebrew RTL with `.ltr-board`, mobile 375x667 no overflow, blocked storage resilience.
- Exact test commands and results:
  - `npm run sync-index`: synced `index.html` static catalog snapshot with 42 complete games.
  - `npm run validate`: PASSED (`42/120 complete, 0 in_progress, 0 blocked, 78 pending`, registry `42`).
  - `npm test`: `194/194` passed (46 suites, including 4 Eight Puzzle engine tests verifying 3×3 even-inversion parity, deterministic A* optimal-band generation across Easy 6–10 / Medium 12–17 / Hard 20–26, exact shortest-path optimal hint solving, sliding, undo, restart, and win state).
  - `npm run test:e2e`: `148/148` passed at root `/` and `148/148` passed at `/Brain-Games` (including 3 Eight Puzzle E2E tests covering catalog & direct launch, Optimal Par display, tile sliding, Undo/Hint/Restart, difficulty switch, arrow-key sliding, Hebrew RTL with `.ltr-board`, mobile `375x667`, and blocked storage).

## Evidence and handoff
- Implemented complete Game `042-eight-puzzle` (`rules.js`, `i18n.js`, `game.css`, `game.js`, `index.html`, unit & E2E tests, optional artwork prompt `assets/prompts/042-eight-puzzle.md`), registered in `games.json`, synced `index.html`, and updated `docs/GAME_CATALOG.md`, `docs/PROJECT_STATUS.md`, and `docs/DEVELOPMENT_LOG.md`.
- Next pending game: `043` (`sokoban`).
