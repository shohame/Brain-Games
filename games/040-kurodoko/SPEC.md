# Game 040: Kurodoko

## Identity
- ID: `040`
- Slug: `kurodoko`
- Category: `Logic grids`
- Title (EN): `Kurodoko`
- Title (HE): `קורודוקו (שדות ראייה)`
- Description (EN): `Shade non-adjacent black cells while keeping all white cells connected so every numbered clue sees that exact total of white squares including itself.`
- Description (HE): `הצלילו משבצות שחורות שאינן צמודות תוך שמירה על אזור לבן מחובר אחד כך שכל מספר יראה בדיוק כמות זו של משבצות לבנות כולל עצמו.`
- Status: `complete`
- Variant and originality: Classic Nikoli **Kurodoko (Where is Black Cells)** across `Easy 5×5`, `Medium 6×6`, and `Hard 7×7` grids with deterministic non-adjacent white-connected shading generation, clue pruning, and exact ray-bound propagation + MRV backtracking uniqueness verification (`countSolutions === 1`). Features crisp circular clue tokens with live visibility-match feedback, Shade (`■`) and White-dot (`·`) tools, live 3-rule status pills (`Clues`, `No touching`, `White connected`), unlimited undo, verified hints, and full keyboard navigation.

## Rules and objective
- Board: `N×N` grid (`5×5` Easy, `6×6` Medium, `7×7` Hard) containing positive integer clues in circled white squares.
- Rules:
  1. **Visible white count**: Numbered squares are always white (never shaded). Each number shows the **total number of white squares visible** from that square horizontally and vertically—**including the numbered square itself**—until blocked by a shaded black cell or the edge of the board.
  2. **No adjacent blacks**: Shaded black cells may never share an orthogonal edge (diagonals are allowed).
  3. **Connected white area**: All unshaded (white) squares must form **one single orthogonally connected region**.
- Controls: Click any non-clue square (or focus + Enter/Space) to toggle with the active tool (`Shade ■` or `White ·`); right-click (or press `D`) to place a confirmed white dot directly.

## Engine
- File: `games/040-kurodoko/rules.js` (pure ES module, zero DOM/timer/storage dependencies).
- Constants: `VALID_DIFFICULTIES = ['easy', 'medium', 'hard']`, `DIFFICULTY_SIZE = { easy: 5, medium: 6, hard: 7 }`, mark states `EMPTY = 0`, `BLACK = 1`, `WHITE = 2`.
- State schema:
  ```js
  {
    difficulty: 'easy' | 'medium' | 'hard',
    size: 5 | 6 | 7,
    seed: string | number,
    clues: number[][],       // 0 = open, >0 = exact visible white count including self
    marks: number[][],       // 0 empty, 1 shaded black, 2 confirmed white dot
    solution: number[][],    // 0 or 1 black matrix
    history: number[][][],
    status: 'playing' | 'won',
    hintsUsed: number,
    moves: number,
  }
  ```
- Exported functions:
  - `countVisibleWhite(size, isBlackFn, r, c)`: counts orthogonally visible white cells from `(r, c)` including itself.
  - `evaluateBoard(clues, marks)`: checks every clue's current visible white count (`satisfiedClues`, `tooSmallClues`), orthogonal black adjacency (`adjacentBlacks`), white connectivity (`whiteConnected`), and `solved`.
  - `findSolutions(clues, limit = 2)` and `countSolutions(clues, limit = 2)`: exact ray-bound propagation + connectivity + MRV backtracking solver verifying unique Kurodoko solutions.
  - `generatePuzzle(difficulty, rng)`: deterministically generates a valid non-adjacent white-connected shading pattern, extracts visible counts, and prunes clues while strictly preserving `countSolutions(clues, 2) === 1`.
  - `createInitialState(options = {})`, `createStateFromPuzzle(puzzle, options = {})`, `setCellMark(state, r, c, value)`, `applyHint(state)`, `undoMove(state)`, `restartCurrentPuzzle(state)`.
- Persistence: `brain-games:v1:game:040` storing `{ version: 1, difficulty, solved: { easy, medium, hard } }` with safe fallback.

## Interface
- Page path: `games/040-kurodoko/index.html`
- Controls: Difficulty selector (`Easy 5×5` / `Medium 6×6` / `Hard 7×7`), `Shade ■` / `White ·` tool toggle, New Puzzle, Restart, Undo, Hint, collapsible rules panel.
- Board & Accessibility: Clean CSS grid inside `.ltr-board` with circled numeric clues (emerald when matched, coral when pinched below target), deep charcoal shaded tiles, emerald white-dot markers, coral highlights on adjacent blacks, live 3-rule status pills, and keyboard arrow/Enter/Space/`D` controls.
- Responsive breakpoints: Fits cleanly on desktop, 375×667 mobile, and 200% zoom with zero horizontal overflow.

## Artwork
- Functional fallback: Original Go-inspired minimalist CSS grid with crisp circled sightline clues and deep charcoal shaded stones.
- Prompt file: `assets/prompts/040-kurodoko.md` (optional catalog card illustration).
- Missing/corrupt image handling: Optional card thumbnail omitted until reviewed artwork exists; shared SVG card fallback active.

## Acceptance tests
- Unit tests (`games/040-kurodoko/tests/rules.test.mjs`):
  - Generates deterministic uniquely solvable Kurodoko puzzles (`countSolutions === 1`) across `5×5`, `6×6`, and `7×7`.
  - Accurately computes visible white counts (including self, stopped by black cells), detects adjacent blacks, detects split white areas, and rejects shading clue cells.
  - Supports white-dot marks (`2` treated as white), undo, verified hint, restart, and winning transition.
- Browser E2E tests (`games/040-kurodoko/tests/game.spec.mjs`):
  - Open from homepage catalog and direct URL with zero console/network errors.
  - Toggles Shade and White-dot tools, uses Hint & Undo, switches difficulty (`5×5` -> `6×6`), and restarts cleanly.
  - Keyboard input + `D`, Hebrew RTL with `.ltr-board`, mobile 375x667 no overflow, blocked storage resilience.
- Exact test commands and results:
  - `npm run sync-index`: synced `index.html` static catalog snapshot with 40 complete games.
  - `npm run validate`: PASSED (`40/120 complete, 0 in_progress, 0 blocked, 80 pending`, registry `40`).
  - `npm test`: `186/186` passed (44 suites, including 4 Kurodoko engine tests verifying deterministic unique-solution generation across `5×5`, `6×6`, `7×7`, visible white counting including self, orthogonal black adjacency & white connectivity checks, clue protection, white-dot marks, undo, hint, and win state).
  - `npm run test:e2e`: `142/142` passed at root `/` and `142/142` passed at `/Brain-Games` (including 3 Kurodoko E2E tests covering catalog & direct launch, Shade/White tools, Hint/Undo/Restart, difficulty switch, keyboard input + `D`, Hebrew RTL with `.ltr-board`, mobile `375x667`, and blocked storage).

## Evidence and handoff
- Implemented complete Game `040-kurodoko` (`rules.js`, `i18n.js`, `game.css`, `game.js`, `index.html`, unit & E2E tests, optional artwork prompt `assets/prompts/040-kurodoko.md`), registered in `games.json`, synced `index.html`, and updated `docs/GAME_CATALOG.md`, `docs/PROJECT_STATUS.md`, and `docs/DEVELOPMENT_LOG.md`.
- All 20 Logic Grids (`021`–`040`) are complete! Next pending game: `041` (`fifteen-puzzle`, Spatial puzzles).
