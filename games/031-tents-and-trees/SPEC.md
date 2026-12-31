# Game 031: Tents and Trees

## Identity
- ID: `031`
- Slug: `tents-and-trees`
- Category: `Logic grids`
- Title (EN): `Tents and Trees`
- Title (HE): `אוהלים ועצים`
- Description (EN): `Pitch one tent orthogonally beside each tree so no two tents touch—not even diagonally—while matching every row and column count.`
- Description (HE): `הציבו אוהל אחד בצמוד במאונך או במאוזן לכל עץ כך שאף שני אוהלים לא ייגעו זה בזה (גם לא באלכסון), בהתאם לספירות השורות והעמודות.`
- Status: `complete`
- Variant and originality: Classic **Tents and Trees (Tents / Zeltlager)** across `Easy 6×6`, `Medium 8×8`, and `Hard 10×10` grids with deterministic unique-solution generation verified by exact constraint-propagation + MRV backtracking + Kuhn bipartite matching (`countSolutions === 1`). Features Tent (`⛺`) and Grass (`×`) tools, right-click grass shortcut, live row/column clue states, touching-tent conflict alerts, bipartite tree-pairing status, unlimited undo, verified hints, and full keyboard navigation.

## Rules and objective
- Board: `N×N` meadow grid (`6×6` Easy, `8×8` Medium, `10×10` Hard) with fixed pine trees and numeric row/column tent counts along the edges.
- Rules:
  1. Place exactly one **tent** per **tree**, such that every tree can be paired 1-to-1 with an orthogonally adjacent tent (up, down, left, or right).
  2. **No two tents may touch**, horizontally, vertically, or diagonally (8-neighbor exclusion).
  3. Each row and column must contain the **exact number of tents** indicated by its edge clue.
- Controls: Click any open square (or focus + Enter/Space) to toggle with the active tool (`Tent` or `Grass`); right-click (or press `G`) to toggle a grass marker directly.

## Engine
- File: `games/031-tents-and-trees/rules.js` (pure ES module, zero DOM/timer/storage dependencies).
- Constants: `VALID_DIFFICULTIES = ['easy', 'medium', 'hard']`, `DIFFICULTY_SIZE = { easy: 6, medium: 8, hard: 10 }`, mark states `EMPTY = 0`, `TENT = 1`, `GRASS = 2`.
- State schema:
  ```js
  {
    difficulty: 'easy' | 'medium' | 'hard',
    size: 6 | 8 | 10,
    seed: string | number,
    trees: boolean[][],      // true = fixed tree
    rowClues: number[],      // exact tents per row
    colClues: number[],      // exact tents per column
    marks: number[][],       // 0 empty, 1 tent, 2 grass
    solution: number[][],    // 0 or 1 tent matrix
    history: number[][][],
    status: 'playing' | 'won',
    hintsUsed: number,
    moves: number,
  }
  ```
- Exported functions:
  - `hasPerfectTreeTentMatching(trees, marks)`: exact augmenting-path bipartite matching verifying a valid 1-to-1 orthogonal tree-to-tent pairing.
  - `evaluateBoard(trees, rowClues, colClues, marks)`: checks row/column clue counts (matched vs overloaded), 8-neighbor touching tents (`touchingTents`), isolated tents without an adjacent tree (`unattachedTents`), perfect pairing, and `solved`.
  - `findSolutions(trees, rowClues, colClues, limit = 2)` and `countSolutions(...)`: exact constraint-propagation + MRV backtracking + bipartite-matching solver verifying uniqueness.
  - `generatePuzzle(difficulty, rng)`: deterministically generates a strictly unique (`countSolutions === 1`) Tents and Trees puzzle.
  - `createInitialState(options = {})`, `createStateFromPuzzle(puzzle, options = {})`, `setCellMark(state, r, c, value)`, `applyHint(state)`, `undoMove(state)`, `restartCurrentPuzzle(state)`.
- Persistence: `brain-games:v1:game:031` storing `{ version: 1, difficulty, solved: { easy, medium, hard } }` with safe fallback.

## Interface
- Page path: `games/031-tents-and-trees/index.html`
- Controls: Difficulty selector (`Easy 6×6` / `Medium 8×8` / `Hard 10×10`), Tent / Grass tool toggle, New Puzzle, Restart, Undo, Hint, collapsible rules panel.
- Board & Accessibility: Crisp CSS meadow grid inside `.ltr-board` with top column-clue headers and left row-clue headers, original inline SVG pine trees and warm terracotta camping tents, emerald grass tiles, coral conflict borders on touching or unattached tents, live `Counts`, `No touching`, and `Tree pairing` status pills, and keyboard arrow/Enter/Space/`G` navigation.
- Responsive breakpoints: Fits cleanly on desktop, 375×667 mobile, and 200% zoom with zero horizontal overflow.

## Artwork
- Functional fallback: Original CSS meadow grid with crisp inline SVG evergreen trees and canvas camping tents.
- Prompt file: `assets/prompts/031-tents-and-trees.md` (optional catalog card illustration).
- Missing/corrupt image handling: Optional card thumbnail omitted until reviewed artwork exists; shared SVG card fallback active.

## Acceptance tests
- Unit tests (`games/031-tents-and-trees/tests/rules.test.mjs`):
  - Generates deterministic uniquely solvable puzzles (`countSolutions === 1`) across `6×6`, `8×8`, and `10×10`.
  - Accurately detects diagonal/orthogonal touching tents, overloaded row/column counts, and invalid bipartite matching (e.g., two trees sharing a single tent while another tree has none).
  - Supports grass markers (`2` ignored as non-tent), tree-cell click rejection, undo, verified hint, restart, and winning transition.
- Browser E2E tests (`games/031-tents-and-trees/tests/game.spec.mjs`):
  - Open from homepage catalog and direct URL with zero console/network errors.
  - Toggles Tent and Grass tools, uses Hint & Undo, switches difficulty (`6×6` -> `8×8`), and restarts cleanly.
  - Keyboard input + `G` grass shortcut, Hebrew RTL with `.ltr-board`, mobile 375x667 no overflow, blocked storage resilience.
- Exact test commands and results:
  - `npm run sync-index`: synced `index.html` static catalog snapshot with 31 complete games.
  - `npm run validate`: PASSED (`31/120 complete, 0 in_progress, 0 blocked, 89 pending`, registry `31`).
  - `npm test`: `149/149` passed (35 suites, including 4 Tents and Trees engine tests verifying deterministic unique-solution generation across `6×6`, `8×8`, `10×10`, diagonal/orthogonal tent-touch detection, Kuhn bipartite tree-tent pairing, grass marks, undo, hint, and win state).
  - `npm run test:e2e`: `115/115` passed at root `/` and `115/115` passed at `/Brain-Games` (including 3 Tents and Trees E2E tests covering catalog & direct launch, Tent/Grass tools, Hint/Undo/Restart, difficulty switch, keyboard input + `G`, Hebrew RTL with `.ltr-board`, mobile `375x667`, and blocked storage).

## Evidence and handoff
- Implemented complete Game `031-tents-and-trees` (`rules.js`, `i18n.js`, `game.css`, `game.js`, `index.html`, unit & E2E tests, optional artwork prompt `assets/prompts/031-tents-and-trees.md`), registered in `games.json`, synced `index.html`, and updated `docs/GAME_CATALOG.md`, `docs/PROJECT_STATUS.md`, and `docs/DEVELOPMENT_LOG.md`.
- Next pending game: `032` (`skyscrapers`).
