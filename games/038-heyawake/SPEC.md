# Game 038: Heyawake

## Identity
- ID: `038`
- Slug: `heyawake`
- Category: `Logic grids`
- Title (EN): `Heyawake`
- Title (HE): `הייוואקה (חדרים מוצללים)`
- Description (EN): `Shade cells inside rectangular rooms to match every room clue while keeping black cells non-adjacent, white cells connected, and white straight runs crossing at most one room border.`
- Description (HE): `הצלילו משבצות בתוך חדרים מלבניים בהתאם למספרים, בלי משבצות שחורות צמודות, כשהלבנות מחוברות ורצף לבן ישר חוצה לכל היותר גבול חדר אחד.`
- Status: `complete`
- Variant and originality: Classic Nikoli **Heyawake (Divided Rooms)** across `Easy 5×5`, `Medium 6×6`, and `Hard 7×7` grids with deterministic rectangular room partitioning, solver-backed valid shading generation, room-clue pruning, and exact 4-rule propagation + backtracking uniqueness verification (`countSolutions === 1`). Features bold room borders with top-left room clues, Shade (`■`) and White-dot (`·`) tools, live 4-rule status pills (`Rooms`, `No touching`, `White connected`, `Max 1 border`), unlimited undo, verified hints, and full keyboard navigation.

## Rules and objective
- Board: `N×N` grid (`5×5` Easy, `6×6` Medium, `7×7` Hard) divided into bold-outlined rectangular rooms; some rooms display a number in their top-left corner.
- Rules:
  1. **Room counts**: Every numbered room must contain **exactly that many shaded (black) cells**. Unnumbered rooms may contain any legal number of shaded cells.
  2. **No adjacent blacks**: Shaded cells may never share an orthogonal edge (diagonals are allowed).
  3. **Connected white area**: All unshaded (white) cells must form **one single orthogonally connected region**.
  4. **At most one border crossing**: No straight horizontal or vertical line of unshaded cells may cross **two or more room borders** (i.e., span 3 or more rooms without a shaded cell interrupting it).
- Controls: Click any square (or focus + Enter/Space) to toggle with the active tool (`Shade` or `White ·`); right-click (or press `D`) to mark a confirmed white dot directly.

## Engine
- File: `games/038-heyawake/rules.js` (pure ES module, zero DOM/timer/storage dependencies).
- Constants: `VALID_DIFFICULTIES = ['easy', 'medium', 'hard']`, `DIFFICULTY_SIZE = { easy: 5, medium: 6, hard: 7 }`, mark states `EMPTY = 0`, `BLACK = 1`, `WHITE = 2`.
- State schema:
  ```js
  {
    difficulty: 'easy' | 'medium' | 'hard',
    size: 5 | 6 | 7,
    seed: string | number,
    rooms: Array<{ id: number, r1: number, c1: number, r2: number, c2: number, clue: number }>,
    marks: number[][],       // 0 empty, 1 black, 2 white dot
    solution: number[][],    // 0 or 1 black matrix
    history: number[][][],
    status: 'playing' | 'won',
    hintsUsed: number,
    moves: number,
  }
  ```
- Exported functions:
  - `buildRoomGrid(size, rooms)`: maps each `(r, c)` to its room ID.
  - `evaluateBoard(size, rooms, marks)`: checks all 4 Heyawake rules—room counts (`satisfiedRooms`, `errorRooms`), orthogonal black adjacency (`adjacentBlacks`), single connected white area (`whiteConnected`), and straight white runs crossing 2+ room borders (`spanErrorCells`)—returning `solved`.
  - `findSolutions(size, rooms, limit = 2)` and `countSolutions(...)`: exact 4-rule propagation + MRV backtracking solver verifying unique Heyawake solutions.
  - `generatePuzzle(difficulty, rng)`: deterministically partitions the grid into rectangular rooms, generates a valid 4-rule shading pattern, assigns room clues, and prunes redundant clues while strictly preserving `countSolutions === 1`.
  - `createInitialState(options = {})`, `createStateFromPuzzle(puzzle, options = {})`, `setCellMark(state, r, c, value)`, `applyHint(state)`, `undoMove(state)`, `restartCurrentPuzzle(state)`.
- Persistence: `brain-games:v1:game:038` storing `{ version: 1, difficulty, solved: { easy, medium, hard } }` with safe fallback.

## Interface
- Page path: `games/038-heyawake/index.html`
- Controls: Difficulty selector (`Easy 5×5` / `Medium 6×6` / `Hard 7×7`), Shade / White-dot (`·`) tool toggle, New Puzzle, Restart, Undo, Hint, collapsible rules panel.
- Board & Accessibility: Architectural CSS grid inside `.ltr-board` with bold charcoal room borders, crisp top-left room clue badges, deep slate shaded tiles, subtle white-dot markers, coral highlights on adjacent blacks or 3-room white spans, live 4-rule status pills, and keyboard arrow/Enter/Space/`D` navigation.
- Responsive breakpoints: Fits cleanly on desktop, 375×667 mobile, and 200% zoom with zero horizontal overflow.

## Artwork
- Functional fallback: Original Japanese tatami-room CSS grid with bold charcoal room walls and crisp shaded tiles.
- Prompt file: `assets/prompts/038-heyawake.md` (optional catalog card illustration).
- Missing/corrupt image handling: Optional card thumbnail omitted until reviewed artwork exists; shared SVG card fallback active.

## Acceptance tests
- Unit tests (`games/038-heyawake/tests/rules.test.mjs`):
  - Generates deterministic uniquely solvable Heyawake puzzles (`countSolutions === 1`) across `5×5`, `6×6`, and `7×7`.
  - Accurately detects all 4 rule violations: room clue mismatch, orthogonal black adjacency, disconnected white areas, and straight white runs crossing 2+ room boundaries.
  - Supports white-dot marks (`2` treated as white), undo, verified hint, restart, and winning transition.
- Browser E2E tests (`games/038-heyawake/tests/game.spec.mjs`):
  - Open from homepage catalog and direct URL with zero console/network errors.
  - Toggles Shade and White-dot tools, uses Hint & Undo, switches difficulty (`5×5` -> `6×6`), and restarts cleanly.
  - Keyboard input + `D`, Hebrew RTL with `.ltr-board`, mobile 375x667 no overflow, blocked storage resilience.
- Exact test commands and results:
  - `npm run sync-index`: synced `index.html` static catalog snapshot with 38 complete games.
  - `npm run validate`: PASSED (`38/120 complete, 0 in_progress, 0 blocked, 82 pending`, registry `38`).
  - `npm test`: `178/178` passed (42 suites, including 4 Heyawake engine tests verifying deterministic unique-solution generation across `5×5`, `6×6`, `7×7`, all 4 Heyawake rules—room counts, non-adjacent blacks, connected white area, max 1 room border crossed—white-dot marks, undo, hint, and win state).
  - `npm run test:e2e`: `136/136` passed at root `/` and `136/136` passed at `/Brain-Games` (including 3 Heyawake E2E tests covering catalog & direct launch, Shade/White tools, Hint/Undo/Restart, difficulty switch, keyboard input + `D`, Hebrew RTL with `.ltr-board`, mobile `375x667`, and blocked storage).

## Evidence and handoff
- Implemented complete Game `038-heyawake` (`rules.js`, `i18n.js`, `game.css`, `game.js`, `index.html`, unit & E2E tests, optional artwork prompt `assets/prompts/038-heyawake.md`), registered in `games.json`, synced `index.html`, and updated `docs/GAME_CATALOG.md`, `docs/PROJECT_STATUS.md`, and `docs/DEVELOPMENT_LOG.md`.
- Next pending game: `039` (`yajilin`).
