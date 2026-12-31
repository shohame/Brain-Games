# Game 028: Nurikabe

## Identity
- ID: `028`
- Slug: `nurikabe`
- Category: `Logic grids`
- Title (EN): `Nurikabe`
- Title (HE): `נוריקאבה (Nurikabe)`
- Description (EN): `Shade a single connected river with no 2x2 black pools so every white island contains exactly one clue matching its area.`
- Description (HE): `צבעו נהר מחובר אחד ללא ריבועי 2x2 שחורים כך שכל אי לבן יכיל רמז אחד בלבד התואם לשטחו.`
- Status: `complete`
- Variant and originality: Classic Nikoli **Nurikabe** across `Easy 5×5`, `Medium 6×6`, and `Hard 7×7` grids with deterministic pool-free river generation and exact constraint-propagation + backtracking uniqueness verification (`countSolutions(clues, 2) === 1`). Features River (`■`) and Land-dot (`•`) tools, right-click dotting, live 3-rule badges (Islands matched, No 2×2 pools, River connected), unlimited undo, verified hints, and full keyboard controls.

## Rules and objective
- Board: `N×N` grid (`5×5` Easy, `6×6` Medium, `7×7` Hard) with locked numbered island clues.
- Four Nurikabe rules:
  1. Numbered cells are always **white (land)** and cannot be shaded.
  2. Every white orthogonally connected **island** must contain **exactly one clue number**, and its total area (cell count) must equal that number.
  3. All shaded (**river**) cells must form **one single orthogonally connected region**.
  4. **No 2×2 pool**: Shaded river cells may never form a 2×2 solid square.
- Controls: Click (or press `Space`/`Enter`) to shade River (`■`) or mark confirmed Land (`•`, or right-click / press `D`).

## Engine
- File: `games/028-nurikabe/rules.js` (pure ES module, zero DOM/timer/storage dependencies).
- Constants: `VALID_DIFFICULTIES = ['easy', 'medium', 'hard']`, `DIFFICULTY_SIZE = { easy: 5, medium: 6, hard: 7 }`, cell marks `UNMARKED = 0`, `RIVER = 1`, `LAND = 2`.
- State schema:
  ```js
  {
    difficulty: 'easy' | 'medium' | 'hard',
    size: 5 | 6 | 7,
    seed: string | number,
    clues: number[][],           // 0 = empty, >0 = island area clue
    marks: number[][],           // 0 = unmarked, 1 = river (black), 2 = land dot (white)
    solution: boolean[][],       // true = river (black), false = island (white)
    history: number[][][],
    status: 'playing' | 'won',
    hintsUsed: number,
    moves: number,
  }
  ```
- Exported functions:
  - `findPools(size, isBlackFn)`: returns `Set<string>` of `"r,c"` cells belonging to any 2×2 black block.
  - `evaluateBoard(clues, marks)`: checks 2×2 pools, river connectivity, island single-clue & exact-area matching, and overall `solved`.
  - `findSolutions(clues, limit = 2)` and `countSolutions(clues, limit = 2)`: exact propagation + backtracking solver verifying unique Nurikabe solutions.
  - `generatePuzzle(difficulty, rng)`: grows a pool-free connected river with well-formed islands, assigns one clue per island, and verifies `countSolutions(clues, 2) === 1`.
  - `createInitialState(options = {})`, `createStateFromClues(clues, solution, options = {})`, `setCellMark(state, r, c, mark)`, `applyHint(state, preferredPos)`, `undoMove(state)`, `restartCurrentPuzzle(state)`.
- Persistence: `brain-games:v1:game:028` storing `{ version: 1, difficulty, solved: { easy, medium, hard } }` with safe fallback.

## Interface
- Page path: `games/028-nurikabe/index.html`
- Controls: Difficulty selector (`Easy 5×5` / `Medium 6×6` / `Hard 7×7`), River (`■`) / Land (`•`) tool toggle, New Puzzle, Restart, Undo, Hint, collapsible rules panel.
- Board & Accessibility: Crisp ink-river & ivory-island grid inside `.ltr-board` with locked clue cells styled by live island satisfaction (`neutral` / `emerald` / `coral`), red 2×2 pool warnings, centered land confirmation dots, live 3-rule status pills, keyboard arrow + `Space`/`Enter` + `D` + `Backspace` controls.
- Responsive breakpoints: Fits cleanly on desktop, 375×667 mobile, and 200% zoom with zero horizontal overflow.

## Artwork
- Functional fallback: Original slate-stream and sunlit-island CSS tile grid with tactile land dots and live status rings.
- Prompt file: `assets/prompts/028-nurikabe.md` (optional catalog card illustration).
- Missing/corrupt image handling: Optional card thumbnail omitted until reviewed artwork exists; shared SVG card fallback active.

## Acceptance tests
- Unit tests (`games/028-nurikabe/tests/rules.test.mjs`):
  - Generates deterministic uniquely solvable Nurikabe puzzles (`countSolutions === 1`) across `5×5`, `6×6`, and `7×7`.
  - Rejects shading locked clue cells without mutation; detects 2×2 black pools, disconnected river pieces, merged two-clue islands, and unnumbered islands.
  - Supports land dots, undo, verified hint, restart, and transitions to `status: 'won'` when all Nurikabe rules hold.
- Browser E2E tests (`games/028-nurikabe/tests/game.spec.mjs`):
  - Open from homepage catalog and direct URL with zero console/network errors.
  - Shades cells, detects 2×2 pool alert, toggles Land-dot tool, uses Hint & Undo, switches difficulty (`5×5` -> `6×6`), and restarts cleanly.
  - Keyboard arrows + Enter/D controls, Hebrew RTL with `.ltr-board`, mobile 375x667 no overflow, blocked storage resilience.
- Exact test commands and results:
  - `npm run sync-index`: Synced `index.html` static catalog snapshot with 28 complete games.
  - `npm run validate`: PASSED (`28/120 complete, 0 in_progress, 0 blocked, 92 pending`, registry: 28).
  - `npm test`: `136/136` passed across 32 suites (including 3 unit tests in `games/028-nurikabe/tests/rules.test.mjs`).
  - `npm run test:e2e`: `106/106` passed at root (`/`) and `106/106` passed at subpath (`/Brain-Games`).

## Evidence and handoff
- Implemented complete Nurikabe (5×5 Easy, 6×6 Medium, 7×7 Hard) with deterministic pool-free river + compact island trimming + clue-relocation unique-solution generator (`countSolutions === 1`), River/Land tools, live 3-rule status badges (Islands, No 2×2 pools, River connected), undo/hint, bilingual EN/HE UI, unit and Playwright E2E tests, catalog sync, and optional prompt file `assets/prompts/028-nurikabe.md`.
- Next pending game: `029` (`slitherlink`).
