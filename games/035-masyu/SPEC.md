# Game 035: Masyu

## Identity
- ID: `035`
- Slug: `masyu`
- Category: `Logic grids`
- Title (EN): `Masyu`
- Title (HE): `מאסיו (Masyu)`
- Description (EN): `Draw a single closed loop through every pearl: go straight through white pearls (turning right before or after) and turn at black pearls with straight legs on both sides.`
- Description (HE): `שרטטו לולאה סגורה אחת העוברת דרך כל הפנינים: ישר דרך פנינים לבנות (עם פנייה מיד לפני או אחרי) ופנייה של 90° בפנינים שחורות עם המשך ישר משני הצדדים.`
- Status: `complete`
- Variant and originality: Classic Nikoli **Masyu (Pearl Loop)** across `Easy 5×5`, `Medium 6×6`, and `Hard 7×7` cell grids with deterministic dual-polyomino loop generation, pearl extraction, pearl pruning, and exact Masyu constraint-propagation + backtracking uniqueness verification (`countSolutions(pearls, 2) === 1`). Features an interactive SVG cell-center edge board with clickable Line (`━`) and Cross-out (`×`) tools, crisp hollow white and obsidian black pearls with live satisfaction/error rings, branch highlights, unlimited undo, verified hints, and full keyboard edge controls.

## Rules and objective
- Board: `N×N` cell grid (`5×5` Easy, `6×6` Medium, `7×7` Hard) containing white pearls (`○`) and black pearls (`●`). Loop segments connect orthogonally adjacent cell centers.
- Rules:
  1. Draw **one single continuous closed loop** passing through cell centers without crossing, branching, or leaving separate loops.
  2. The loop must pass through **every pearl**.
  3. **White pearl (`○`)**: The loop must go **straight through** the white pearl AND make a **90° turn in at least one** of the two immediately adjacent cells along the loop.
  4. **Black pearl (`●`)**: The loop must make a **90° turn at** the black pearl AND go **straight through both** immediately adjacent cells along the loop (each leg leaving a black pearl extends at least 2 cells straight).
- Controls: Click any edge between adjacent cell centers (or focus + Enter/Space) to toggle with the active tool (`Line` or `Cross ×`); right-click (or press `X`) to toggle `×` directly.

## Engine
- File: `games/035-masyu/rules.js` (pure ES module, zero DOM/timer/storage dependencies).
- Constants: `VALID_DIFFICULTIES = ['easy', 'medium', 'hard']`, `DIFFICULTY_SIZE = { easy: 5, medium: 6, hard: 7 }`, pearl types `NONE = 0`, `WHITE = 1`, `BLACK = 2`, edge states `BLANK = 0`, `LINE = 1`, `CROSS = 2`.
- State schema:
  ```js
  {
    difficulty: 'easy' | 'medium' | 'hard',
    size: 5 | 6 | 7,
    seed: string | number,
    pearls: number[][],          // 0 none, 1 white, 2 black
    hEdges: number[][],          // size x (size-1), connects (r,c)-(r,c+1)
    vEdges: number[][],          // (size-1) x size, connects (r,c)-(r+1,c)
    solution: { hEdges: number[][], vEdges: number[][] },
    history: Array<{ hEdges: number[][], vEdges: number[][] }>,
    status: 'playing' | 'won',
    hintsUsed: number,
    moves: number,
  }
  ```
- Exported functions:
  - `checkSingleClosedLoop(size, hEdges, vEdges)`: verifies every active cell has degree 2, zero degree > 2 branches, and 1 single connected loop.
  - `evaluateBoard(pearls, hEdges, vEdges)`: evaluates white/black pearl rules, branch cells, `singleLoop`, and `solved`.
  - `findSolutions(pearls, limit = 2)` and `countSolutions(pearls, limit = 2)`: exact Masyu pearl/degree propagation + premature-loop-pruning backtracking solver.
  - `generatePuzzle(difficulty, rng)`: grows a hole-free, pinch-free polyomino on the dual `(N-1)×(N-1)` face grid to obtain a valid simple cell-center loop, derives valid pearls, and prunes redundant pearls while strictly preserving `countSolutions(pearls, 2) === 1`.
  - `createInitialState(options = {})`, `createStateFromPuzzle(puzzle, options = {})`, `setEdgeState(state, type, r, c, value)`, `applyHint(state)`, `undoMove(state)`, `restartCurrentPuzzle(state)`.
- Persistence: `brain-games:v1:game:035` storing `{ version: 1, difficulty, solved: { easy, medium, hard } }` with safe fallback.

## Interface
- Page path: `games/035-masyu/index.html`
- Controls: Difficulty selector (`Easy 5×5` / `Medium 6×6` / `Hard 7×7`), Line (`━`) / Cross (`×`) tool toggle, New Puzzle, Restart, Undo, Hint, collapsible rules panel.
- Board & Accessibility: Interactive SVG cell grid inside `.ltr-board` with bold cobalt loop vectors passing cleanly through crisp white and black pearl tokens, emerald/coral pearl halo feedback, red branch alerts, live `Pearls` and `Single loop` status badges, and keyboard focus + Enter/Space/`X` edge toggles.
- Responsive breakpoints: Fits cleanly on desktop, 375×667 mobile, and 200% zoom with zero horizontal overflow.

## Artwork
- Functional fallback: Original crisp SVG pearl-and-loop board with luminous hollow white pearls and glossy obsidian black pearls.
- Prompt file: `assets/prompts/035-masyu.md` (optional catalog card illustration).
- Missing/corrupt image handling: Optional card thumbnail omitted until reviewed artwork exists; shared SVG card fallback active.

## Acceptance tests
- Unit tests (`games/035-masyu/tests/rules.test.mjs`):
  - Generates deterministic uniquely solvable Masyu puzzles (`countSolutions === 1`) across `5×5`, `6×6`, and `7×7`.
  - Enforces white pearl straight-with-adjacent-turn rule, black pearl turn-with-two-straight-legs rule, single closed loop rule, and branch detection.
  - Supports cross-out marks (`2` ignored as non-loop), undo, verified hint, restart, and winning transition.
- Browser E2E tests (`games/035-masyu/tests/game.spec.mjs`):
  - Open from homepage catalog and direct URL with zero console/network errors.
  - Toggles Line and Cross tools on SVG edges, uses Hint & Undo, switches difficulty (`5×5` -> `6×6`), and restarts cleanly.
  - Keyboard edge activation + `X`, Hebrew RTL with `.ltr-board`, mobile 375x667 no overflow, blocked storage resilience.
- Exact test commands and results:
  - `npm run sync-index`: synced `index.html` static catalog snapshot with 35 complete games.
  - `npm run validate`: PASSED (`35/120 complete, 0 in_progress, 0 blocked, 85 pending`, registry `35`).
  - `npm test`: `166/166` passed (39 suites, including 4 Masyu engine tests verifying deterministic unique-solution generation across `5×5`, `6×6`, `7×7`, white-pearl straight+adjacent-turn rule, black-pearl turn+two-straight-legs rule, single-loop & branch detection, cross marks, undo, hint, and win state).
  - `npm run test:e2e`: `127/127` passed at root `/` and `127/127` passed at `/Brain-Games` (including 3 Masyu E2E tests covering catalog & direct launch, Line/Cross SVG segment tools, Hint/Undo/Restart, difficulty switch, keyboard edge activation + `X`, Hebrew RTL with `.ltr-board`, mobile `375x667`, and blocked storage).

## Evidence and handoff
- Implemented complete Game `035-masyu` (`rules.js`, `i18n.js`, `game.css`, `game.js`, `index.html`, unit & E2E tests, optional artwork prompt `assets/prompts/035-masyu.md`), registered in `games.json`, synced `index.html`, and updated `docs/GAME_CATALOG.md`, `docs/PROJECT_STATUS.md`, and `docs/DEVELOPMENT_LOG.md`.
- Next pending game: `036` (`shikaku`).
