# Game 034: Star Battle

## Identity
- ID: `034`
- Slug: `star-battle`
- Category: `Logic grids`
- Title (EN): `Star Battle`
- Title (HE): `קרב כוכבים (Star Battle)`
- Description (EN): `Place an exact count of stars in every row, column, and bold-outlined region so no two stars touch—not even diagonally.`
- Description (HE): `הציבו מספר קבוע של כוכבים בכל שורה, עמודה ואזור תחום כך שאף שני כוכבים לא ייגעו זה בזה—אפילו לא באלכסון.`
- Status: `complete`
- Variant and originality: Classic **Star Battle (Two Not Touch)** featuring `Easy 5×5 (1★)`, `Medium 7×7 (1★)`, and `Hard 8×8 (2★)` modes with deterministic contiguous-region generation, adjacent-region pairing for 2-star grids, boundary-swap ambiguity repair, and exact propagation + MRV backtracking uniqueness verification (`countSolutions === 1`). Features pastel region tinting with bold region borders, Star (`★`) and Cross-out (`×`) tools, live row/column/region/adjacency status pills, unlimited undo, verified hints, and full keyboard navigation.

## Rules and objective
- Board: `N×N` grid divided into `N` bold-outlined contiguous regions (`5×5` with `1★` Easy, `7×7` with `1★` Medium, `8×8` with `2★` Hard).
- Rules:
  1. Every **row**, every **column**, and every **bold-outlined region** must contain **exactly `K` stars** (`1` on Easy/Medium, `2` on Hard).
  2. **No two stars may touch**, horizontally, vertically, or diagonally (8-neighbor exclusion).
- Controls: Click any square (or focus + Enter/Space) to toggle with the active tool (`Star ★` or `No-star ×`); right-click (or press `X`) to toggle `×` directly.

## Engine
- File: `games/034-star-battle/rules.js` (pure ES module, zero DOM/timer/storage dependencies).
- Constants: `VALID_DIFFICULTIES = ['easy', 'medium', 'hard']`, `DIFFICULTY_CONFIG = { easy: { size: 5, stars: 1 }, medium: { size: 7, stars: 1 }, hard: { size: 8, stars: 2 } }`, mark values `EMPTY = 0`, `STAR = 1`, `CROSS = 2`.
- State schema:
  ```js
  {
    difficulty: 'easy' | 'medium' | 'hard',
    size: 5 | 7 | 8,
    starsPerGroup: 1 | 2,
    seed: string | number,
    regions: number[][],     // region ID 0..size-1
    marks: number[][],       // 0 empty, 1 star, 2 cross-out
    solution: number[][],    // 0 or 1 star matrix
    history: number[][][],
    status: 'playing' | 'won',
    hintsUsed: number,
    moves: number,
  }
  ```
- Exported functions:
  - `evaluateBoard(regions, starsPerGroup, marks)`: computes per-row, per-column, and per-region star counts, flags overloaded groups and 8-neighbor touching stars (`touchingStars`), and returns `solved`.
  - `findSolutions(regions, starsPerGroup, limit = 2)` and `countSolutions(...)`: exact constraint-propagation + MRV backtracking solver verifying unique Star Battle solutions.
  - `generatePuzzle(difficulty, rng)`: generates a valid `K`-star placement, partitions the grid into `N` contiguous regions (using Voronoi growth + adjacent-region matching for `2★`), and applies contiguity-preserving boundary-swap ambiguity repair until `countSolutions === 1`.
  - `createInitialState(options = {})`, `createStateFromPuzzle(puzzle, options = {})`, `setCellMark(state, r, c, value)`, `applyHint(state)`, `undoMove(state)`, `restartCurrentPuzzle(state)`.
- Persistence: `brain-games:v1:game:034` storing `{ version: 1, difficulty, solved: { easy, medium, hard } }` with safe fallback.

## Interface
- Page path: `games/034-star-battle/index.html`
- Controls: Difficulty selector (`Easy 5×5 (1★)` / `Medium 7×7 (1★)` / `Hard 8×8 (2★)`), Star (`★`) / No-star (`×`) tool toggle, New Puzzle, Restart, Undo, Hint, collapsible rules panel.
- Board & Accessibility: Crisp CSS grid inside `.ltr-board` with bold dynamic borders between distinct regions, subtle color-blind-safe region tinting, golden 5-point SVG stars, subtle `×` markers, coral conflict outlines on touching stars or overloaded groups, live `Rows`, `Columns`, `Regions`, and `No touching` status pills, and keyboard arrow/Enter/Space/`X` controls.
- Responsive breakpoints: Fits cleanly on desktop, 375×667 mobile, and 200% zoom with zero horizontal overflow.

## Artwork
- Functional fallback: Original CSS puzzle grid with crisp bold polyomino region borders and vector golden stars.
- Prompt file: `assets/prompts/034-star-battle.md` (optional catalog card illustration).
- Missing/corrupt image handling: Optional card thumbnail omitted until reviewed artwork exists; shared SVG card fallback active.

## Acceptance tests
- Unit tests (`games/034-star-battle/tests/rules.test.mjs`):
  - Generates deterministic uniquely solvable Star Battle puzzles (`countSolutions === 1`) across `5×5 (1★)`, `7×7 (1★)`, and `8×8 (2★)` with every region strictly contiguous.
  - Accurately flags diagonal/orthogonal touching stars and overloaded rows, columns, or regions.
  - Supports cross-out marks (`2` ignored as non-star), undo, verified hint, restart, and winning transition.
- Browser E2E tests (`games/034-star-battle/tests/game.spec.mjs`):
  - Open from homepage catalog and direct URL with zero console/network errors.
  - Toggles Star and Cross tools, uses Hint & Undo, switches difficulty (`5×5` -> `7×7` -> `8×8`), and restarts cleanly.
  - Keyboard input + `X`, Hebrew RTL with `.ltr-board`, mobile 375x667 no overflow, blocked storage resilience.
- Exact test commands and results:
  - `npm run sync-index`: synced `index.html` static catalog snapshot with 34 complete games.
  - `npm run validate`: PASSED (`34/120 complete, 0 in_progress, 0 blocked, 86 pending`, registry `34`).
  - `npm test`: `162/162` passed (38 suites, including 4 Star Battle engine tests verifying deterministic unique-solution generation with contiguous regions across `5×5 (1★)`, `7×7 (1★)`, and `8×8 (2★)`, diagonal/orthogonal touch & overload detection, cross marks, undo, hint, and win state).
  - `npm run test:e2e`: `124/124` passed at root `/` and `124/124` passed at `/Brain-Games` (including 3 Star Battle E2E tests covering catalog & direct launch, Star/Cross tools, Hint/Undo/Restart, difficulty switch to `8×8 2★`, keyboard input + `X`, Hebrew RTL with `.ltr-board`, mobile `375x667`, and blocked storage).

## Evidence and handoff
- Implemented complete Game `034-star-battle` (`rules.js`, `i18n.js`, `game.css`, `game.js`, `index.html`, unit & E2E tests, optional artwork prompt `assets/prompts/034-star-battle.md`), registered in `games.json`, synced `index.html`, and updated `docs/GAME_CATALOG.md`, `docs/PROJECT_STATUS.md`, and `docs/DEVELOPMENT_LOG.md`.
- Next pending game: `035` (`masyu`).
