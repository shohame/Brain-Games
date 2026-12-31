# Game 029: Slitherlink

## Identity
- ID: `029`
- Slug: `slitherlink`
- Category: `Logic grids`
- Title (EN): `Slitherlink`
- Title (HE): `סלית'רלינק (לולאת מספרים)`
- Description (EN): `Draw a single continuous closed loop along grid edges without branches or crossings so every numbered cell touches that exact number of loop edges.`
- Description (HE): `שרטטו לולאה סגורה רציפה אחת לאורך צלעות הלוח ללא הסתעפויות כך שכל משבצת ממוספרת תיגע בדיוק במספר הצלעות הרשום בה.`
- Status: `complete`
- Variant and originality: Classic Nikoli **Slitherlink (Fences)** across `Easy 5×5`, `Medium 6×6`, and `Hard 7×7` grids with deterministic simply-connected polyomino loop generation, clue pruning, and exact propagation + backtracking uniqueness verification (`countSolutions(clues, 2) === 1`). Features clickable SVG edges cycling `blank → line → ×` (plus right-click `×` helper), live cell-clue satisfaction & vertex-branch alerts, unlimited undo, verified hints, and full keyboard edge navigation.

## Rules and objective
- Board: `N×N` grid of cells (`5×5` Easy, `6×6` Medium, `7×7` Hard) framed by `(N+1)×(N+1)` dots and `2N(N+1)` horizontal/vertical edges.
- Rules:
  1. Draw edges between adjacent dots to form **one single closed loop** with **no branches, no loose ends, and no separate second loop**.
  2. Each numbered cell (`0`, `1`, `2`, `3`) indicates the **exact count of loop edges** among its 4 bordering sides. Blank cells may have any number of bordering loop edges (`0`–`3`).
- Controls: Click any edge (or focus + Enter/Space) to cycle `blank → line → × (ruled out) → blank`; right-click (or press `X`) to mark `×` directly.

## Engine
- File: `games/029-slitherlink/rules.js` (pure ES module, zero DOM/timer/storage dependencies).
- Constants: `VALID_DIFFICULTIES = ['easy', 'medium', 'hard']`, `DIFFICULTY_SIZE = { easy: 5, medium: 6, hard: 7 }`, edge states `BLANK = 0`, `LINE = 1`, `CROSS = 2`.
- State schema:
  ```js
  {
    difficulty: 'easy' | 'medium' | 'hard',
    size: 5 | 6 | 7,
    seed: string | number,
    clues: number[][],           // -1 = blank cell, 0..3 = exact bordering edge count
    hEdges: number[][],          // (size+1) x size, values 0 | 1 | 2
    vEdges: number[][],          // size x (size+1), values 0 | 1 | 2
    solution: { hEdges: number[][], vEdges: number[][] },
    history: Array<{ hEdges: number[][], vEdges: number[][] }>,
    status: 'playing' | 'won',
    hintsUsed: number,
    moves: number,
  }
  ```
- Exported functions:
  - `checkSingleClosedLoop(size, hEdges, vEdges)`: verifies every active vertex has degree 2, zero branches (`deg > 2`), and all active edges form 1 single connected cycle.
  - `evaluateBoard(clues, hEdges, vEdges)`: returns satisfied/overloaded clue cells, branched vertices, `singleLoop`, and `solved`.
  - `findSolutions(clues, limit = 2)` and `countSolutions(clues, limit = 2)`: exact cell/vertex propagation + backtracking solver verifying unique Slitherlink solutions.
  - `generatePuzzle(difficulty, rng)`: grows a hole-free, pinch-free polyomino loop, extracts full cell clues, and prunes redundant clues while preserving `countSolutions(clues, 2) === 1`.
  - `createInitialState(options = {})`, `createStateFromClues(clues, solution, options = {})`, `setEdgeState(state, type, r, c, value)`, `cycleEdgeState(state, type, r, c)`, `applyHint(state)`, `undoMove(state)`, `restartCurrentPuzzle(state)`.
- Persistence: `brain-games:v1:game:029` storing `{ version: 1, difficulty, solved: { easy, medium, hard } }` with safe fallback.

## Interface
- Page path: `games/029-slitherlink/index.html`
- Controls: Difficulty selector (`Easy 5×5` / `Medium 6×6` / `Hard 7×7`), Line (`━`) / Cross (`×`) tool toggle, New Puzzle, Restart, Undo, Hint, collapsible rules panel.
- Board & Accessibility: Clean SVG dot-and-edge canvas inside `.ltr-board` with large accessible `<button>` / SVG edge triggers, bold cobalt loop strokes, subtle `×` markers on ruled-out edges, emerald/coral clue states, red branch vertex dots, live `Clues matched` & `Single loop` badges, keyboard edge focus + Enter/Space + `X` controls.
- Responsive breakpoints: Fits cleanly on desktop, 375×667 mobile, and 200% zoom with zero horizontal overflow.

## Artwork
- Functional fallback: Original architectural dot-grid SVG canvas with bold cobalt loop vectors and subtle cross-out ticks.
- Prompt file: `assets/prompts/029-slitherlink.md` (optional catalog card illustration).
- Missing/corrupt image handling: Optional card thumbnail omitted until reviewed artwork exists; shared SVG card fallback active.

## Acceptance tests
- Unit tests (`games/029-slitherlink/tests/rules.test.mjs`):
  - Generates deterministic uniquely solvable Slitherlink puzzles (`countSolutions === 1`) across `5×5`, `6×6`, and `7×7`.
  - Accurately distinguishes a single closed loop from two disjoint loops, open chains, and degree-3 branches; flags overloaded clues.
  - Supports cross-out marks (`2` ignored as non-loop), undo, verified hint, restart, and transitions to `status: 'won'` on valid completion.
- Browser E2E tests (`games/029-slitherlink/tests/game.spec.mjs`):
  - Open from homepage catalog and direct URL with zero console/network errors.
  - Toggles edge line and cross-out marks, uses Hint & Undo, switches difficulty (`5×5` -> `6×6`), and restarts cleanly.
  - Keyboard edge activation, Hebrew RTL with `.ltr-board`, mobile 375x667 no overflow, blocked storage resilience.
- Exact test commands and results:
  - `npm run sync-index`: synced `index.html` static catalog snapshot with 29 complete games.
  - `npm run validate`: PASSED (`29/120 complete, 0 in_progress, 0 blocked, 91 pending`, registry `29`).
  - `npm test`: `141/141` passed (33 suites, including 5 Slitherlink engine tests verifying unique-solution generation across `5×5`, `6×6`, `7×7`, single-loop vs disjoint/open/branch detection, cross-out marks, undo, hint, and win state).
  - `npm run test:e2e`: `109/109` passed at root `/` and `109/109` passed at `/Brain-Games` (including 3 Slitherlink E2E tests covering catalog & direct launch, Line/Cross tools, Hint/Undo/Restart, difficulty switch, keyboard edge activation, Hebrew RTL with `.ltr-board`, mobile `375x667`, and blocked storage).

## Evidence and handoff
- Implemented complete Game `029-slitherlink` (`rules.js`, `i18n.js`, `game.css`, `game.js`, `index.html`, unit & E2E tests, optional artwork prompt `assets/prompts/029-slitherlink.md`), registered in `games.json`, synced `index.html`, and updated `docs/GAME_CATALOG.md`, `docs/PROJECT_STATUS.md`, and `docs/DEVELOPMENT_LOG.md`.
- Next pending game: `030` (`akari`).
