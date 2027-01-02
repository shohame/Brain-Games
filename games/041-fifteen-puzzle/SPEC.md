# Game 041: Fifteen Puzzle

## Identity
- ID: `041`
- Slug: `fifteen-puzzle`
- Category: `Spatial puzzles`
- Title (EN): `Fifteen Puzzle`
- Title (HE): `חידת ה-15 (Fifteen Puzzle)`
- Description (EN): `Slide numbered tiles 1–15 across a 4×4 tray using the single empty space until every tile rests in ascending order.`
- Description (HE): `החליקו אריחים ממוספרים 1–15 על לוח 4×4 בעזרת המשבצת הריקה עד שכל האריחים מסודרים בסדר עולה.`
- Status: `complete`
- Variant and originality: Classic **4×4 Fifteen Puzzle** with mathematically verified reachability (`isSolvable` inversion + blank-row parity invariant), three deterministic scramble tiers (`Easy` 20-step scramble, `Medium` 55-step scramble, `Hard` uniform reachable permutation over all `16!/2` valid states), single-tile & same-line multi-tile sliding, bounded IDA* (Manhattan + Linear Conflict) hint solver, move/best-score tracking, unlimited undo, and full arrow-key sliding controls.

## Rules and objective
- Board: `4×4` tray containing 15 numbered tiles (`1`–`15`) and 1 blank space (`0`).
- Goal: Arrange tiles in ascending order `1, 2, 3, ..., 15` left-to-right, top-to-bottom, with the blank space in the bottom-right corner.
- Controls: Click any tile adjacent to the blank (or anywhere in the same row/column to slide the whole line), or press Arrow keys (`↑`, `↓`, `←`, `→`) to slide the adjacent tile into the empty space.

## Engine
- File: `games/041-fifteen-puzzle/rules.js` (pure ES module, zero DOM/timer/storage dependencies).
- Constants: `SIZE = 4`, `GOAL = [1..15, 0]`, `VALID_DIFFICULTIES = ['easy', 'medium', 'hard']`.
- State schema:
  ```js
  {
    difficulty: 'easy' | 'medium' | 'hard',
    seed: string | number,
    initialTiles: number[],  // length 16, reachable non-solved start
    tiles: number[],         // length 16, values 0..15
    history: Array<{ tiles: number[], moves: number }>,
    status: 'playing' | 'won',
    moves: number,
    hintsUsed: number,
  }
  ```
- Exported functions:
  - `countInversions(tiles)` and `isSolvable(tiles)`: exact `4×4` parity solvability check (`inversions + blankRowFromBottom` is odd).
  - `isSolved(tiles)`, `countInPlace(tiles)`, `manhattanDistance(tiles)`, `linearConflictHeuristic(tiles)`.
  - `generateScramble(difficulty, rng)`: deterministically generates a strictly reachable, non-solved `4×4` scramble.
  - `createInitialState(options = {})`, `createStateFromTiles(tiles, options = {})`, `getMovableIndices(tiles)`, `slideTile(state, index)`, `slideDirection(state, dir)`, `getHintTile(state)`, `applyHint(state)`, `undoMove(state)`, `restartCurrentPuzzle(state)`.
- Persistence: `brain-games:v1:game:041` storing `{ version: 1, difficulty, solved: { easy, medium, hard }, bestMoves: { easy, medium, hard } }` with safe fallback.

## Interface
- Page path: `games/041-fifteen-puzzle/index.html`
- Controls: Difficulty selector (`Easy` / `Medium` / `Hard`), New Puzzle, Restart, Undo, Hint, collapsible rules panel.
- Board & Accessibility: Tactile `4×4` sliding tray inside `.ltr-board` with distinct home-positioned tile accents, smooth focusable tile buttons, live `Moves`, `Best`, and `In place` pills, and full arrow-key sliding + Enter/Space tile activation.
- Responsive breakpoints: Fits cleanly on desktop, 375×667 mobile, and 200% zoom with zero horizontal overflow.

## Artwork
- Functional fallback: Tactile beveled ivory-and-slate CSS sliding tiles inside a framed 4×4 tray with emerald home-tile highlights.
- Prompt file: `assets/prompts/041-fifteen-puzzle.md` (optional catalog card illustration).
- Missing/corrupt image handling: Optional card thumbnail omitted until reviewed artwork exists; shared SVG card fallback active.

## Acceptance tests
- Unit tests (`games/041-fifteen-puzzle/tests/rules.test.mjs`):
  - Accurately verifies solvability parity (accepting reachable states and rejecting the famous impossible 14–15 swap).
  - Generates deterministic reachable non-solved scrambles across `easy`, `medium`, and `hard`.
  - Supports single-tile slides, multi-tile same-line slides, directional slides, invalid-move rejection, undo, restart, bounded IDA* hint solving, and win detection.
- Browser E2E tests (`games/041-fifteen-puzzle/tests/game.spec.mjs`):
  - Open from homepage catalog and direct URL with zero console/network errors.
  - Slides movable tiles, uses Undo, Hint, Restart, and switches difficulty (`easy` -> `hard`).
  - Arrow-key sliding, Hebrew RTL with `.ltr-board`, mobile 375x667 no overflow, blocked storage resilience.
- Exact test commands and results:
  - `npm run sync-index`: synced `index.html` static catalog snapshot with 41 complete games.
  - `npm run validate`: PASSED (`41/120 complete, 0 in_progress, 0 blocked, 79 pending`, registry `41`).
  - `npm test`: `190/190` passed (45 suites, including 4 Fifteen Puzzle engine tests verifying 4×4 solvability parity & 14–15 swap rejection, deterministic reachable scrambles across easy/medium/hard, single & multi-tile slides, directional slides, undo, restart, bounded IDA* hint solving, and win state).
  - `npm run test:e2e`: `145/145` passed at root `/` and `145/145` passed at `/Brain-Games` (including 3 Fifteen Puzzle E2E tests covering catalog & direct launch, tile sliding, Undo/Hint/Restart, difficulty switch, arrow-key sliding, Hebrew RTL with `.ltr-board`, mobile `375x667`, and blocked storage).

## Evidence and handoff
- Implemented complete Game `041-fifteen-puzzle` (`rules.js`, `i18n.js`, `game.css`, `game.js`, `index.html`, unit & E2E tests, optional artwork prompt `assets/prompts/041-fifteen-puzzle.md`), registered in `games.json`, synced `index.html`, and updated `docs/GAME_CATALOG.md`, `docs/PROJECT_STATUS.md`, and `docs/DEVELOPMENT_LOG.md`.
- Next pending game: `042` (`eight-puzzle`).
