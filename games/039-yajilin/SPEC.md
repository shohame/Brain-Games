# Game 039: Yajilin

## Identity
- ID: `039`
- Slug: `yajilin`
- Category: `Logic grids`
- Title (EN): `Yajilin`
- Title (HE): `יאג'ילין (Yajilin)`
- Description (EN): `Shade non-adjacent black cells to match every arrow clue and draw one continuous closed loop passing through every remaining open square.`
- Description (HE): `הצלילו משבצות שחורות שאינן צמודות בהתאם לכל רמזי החצים ושרטטו לולאה סגורה אחת העוברת בכל משבצת פנויה שנותרה.`
- Status: `complete`
- Variant and originality: Classic Nikoli **Yajilin (Arrow Ring)** across `Easy 5×5`, `Medium 6×6`, and `Hard 7×7` grids with deterministic border-carved loop generation, non-adjacent black/clue partitioning, arrow-rotation ambiguity repair, and exact coupled cell-and-edge propagation + backtracking uniqueness verification (`countSolutions === 1`). Features a unified interactive SVG board where players both shade cells and draw loop segments (with `Loop ━`, `Shade ■`, and `Cross ×` tools), live 4-rule badges (`Arrow clues`, `No touching`, `All cells visited`, `Single loop`), unlimited undo, verified hints, and full keyboard controls.

## Rules and objective
- Board: `N×N` grid (`5×5` Easy, `6×6` Medium, `7×7` Hard) containing fixed arrow-clue squares (`0↑`, `2→`, etc.) and open playable squares.
- Rules:
  1. **Arrow clues**: Each arrow clue tells the **exact number of shaded black cells** in that direction up to the edge of the board (clue cells themselves never count as shaded black cells).
  2. **No adjacent blacks**: Shaded black cells may never share an orthogonal edge (diagonals are allowed).
  3. **Single closed loop**: Draw **one single continuous closed loop** through the centers of open cells without crossing, branching, or entering clue/shaded cells.
  4. **Full coverage**: Every open (non-clue) square must be **either shaded black or visited by the loop**—never both and never left unused.
- Controls: Use `Loop ━` to toggle segments between adjacent cells, `Shade ■` (or click cell centers) to shade/unshade cells, and `Cross ×` (or right-click / `X`) to cross out segments; keyboard `Enter`/`Space`/`X` supported on all interactive SVG targets.

## Engine
- File: `games/039-yajilin/rules.js` (pure ES module, zero DOM/timer/storage dependencies).
- Constants: `VALID_DIFFICULTIES = ['easy', 'medium', 'hard']`, `DIFFICULTY_SIZE = { easy: 5, medium: 6, hard: 7 }`, edge states `BLANK = 0`, `LINE = 1`, `CROSS = 2`, arrow directions `U`, `D`, `L`, `R`.
- State schema:
  ```js
  {
    difficulty: 'easy' | 'medium' | 'hard',
    size: 5 | 6 | 7,
    seed: string | number,
    clues: Array<Array<{ dir: 'U'|'D'|'L'|'R', count: number } | null>>,
    shaded: boolean[][],
    hEdges: number[][],      // size x (size-1)
    vEdges: number[][],      // (size-1) x size
    solution: { shaded: boolean[][], hEdges: number[][], vEdges: number[][] },
    history: Array<{ shaded: boolean[][], hEdges: number[][], vEdges: number[][] }>,
    status: 'playing' | 'won',
    hintsUsed: number,
    moves: number,
  }
  ```
- Exported functions:
  - `evaluateBoard(clues, shaded, hEdges, vEdges)`: checks arrow counts (`satisfiedClues`, `errorClues`), orthogonal black adjacency (`adjacentBlacks`), loop-vs-shaded/clue collisions (`collisionCells`), single closed loop visiting every non-clue non-shaded cell (`singleLoop`, `allCovered`), and `solved`.
  - `findSolutions(clues, limit = 2)` and `countSolutions(clues, limit = 2)`: exact coupled cell/edge propagation + premature-loop-pruning backtracking solver.
  - `generatePuzzle(difficulty, rng)`: grows a high-coverage simple closed loop, partitions unvisited cells into non-adjacent blacks and arrow clues, and applies arrow-rotation ambiguity repair until `countSolutions === 1`.
  - `createInitialState(options = {})`, `createStateFromPuzzle(puzzle, options = {})`, `toggleShade(state, r, c)`, `setEdgeState(state, type, r, c, value)`, `applyHint(state)`, `undoMove(state)`, `restartCurrentPuzzle(state)`.
- Persistence: `brain-games:v1:game:039` storing `{ version: 1, difficulty, solved: { easy, medium, hard } }` with safe fallback.

## Interface
- Page path: `games/039-yajilin/index.html`
- Controls: Difficulty selector (`Easy 5×5` / `Medium 6×6` / `Hard 7×7`), `Loop ━` / `Shade ■` / `Cross ×` tool toggle, New Puzzle, Restart, Undo, Hint, collapsible rules panel.
- Board & Accessibility: Crisp SVG board inside `.ltr-board` with gray arrow-clue tiles (emerald when matched, coral when exceeded), charcoal shaded cells, cobalt loop vectors, subtle cross-out ticks, live 4-rule status pills, and keyboard focus + `Enter`/`Space`/`X` controls.
- Responsive breakpoints: Fits cleanly on desktop, 375×667 mobile, and 200% zoom with zero horizontal overflow.

## Artwork
- Functional fallback: Original SVG arrow-and-loop grid with crisp directional numerals, charcoal shaded blocks, and cobalt loop paths.
- Prompt file: `assets/prompts/039-yajilin.md` (optional catalog card illustration).
- Missing/corrupt image handling: Optional card thumbnail omitted until reviewed artwork exists; shared SVG card fallback active.

## Acceptance tests
- Unit tests (`games/039-yajilin/tests/rules.test.mjs`):
  - Generates deterministic uniquely solvable Yajilin puzzles (`countSolutions === 1`) across `5×5`, `6×6`, and `7×7`.
  - Accurately detects arrow clue mismatches, orthogonal adjacent blacks, unvisited open cells, and non-single loops.
  - Rejects shading clue cells or drawing edges into clue cells; supports undo, verified hint, restart, and winning transition.
- Browser E2E tests (`games/039-yajilin/tests/game.spec.mjs`):
  - Open from homepage catalog and direct URL with zero console/network errors.
  - Shades open cells, draws & crosses out loop segments, uses Hint & Undo, switches difficulty (`5×5` -> `6×6`), and restarts cleanly.
  - Keyboard activation, Hebrew RTL with `.ltr-board`, mobile 375x667 no overflow, blocked storage resilience.
- Exact test commands and results:
  - `npm run sync-index`: synced `index.html` static catalog snapshot with 39 complete games.
  - `npm run validate`: PASSED (`39/120 complete, 0 in_progress, 0 blocked, 81 pending`, registry `39`).
  - `npm test`: `182/182` passed (43 suites, including 4 Yajilin engine tests verifying deterministic unique-solution generation across `5×5`, `6×6`, `7×7`, arrow clue counts, non-adjacent blacks, full loop coverage, clue protection, undo, hint, and win state).
  - `npm run test:e2e`: `139/139` passed at root `/` and `139/139` passed at `/Brain-Games` (including 3 Yajilin E2E tests covering catalog & direct launch, shading & Loop/Cross SVG tools, Hint/Undo/Restart, difficulty switch, keyboard activation + `X`, Hebrew RTL with `.ltr-board`, mobile `375x667`, and blocked storage).

## Evidence and handoff
- Implemented complete Game `039-yajilin` (`rules.js`, `i18n.js`, `game.css`, `game.js`, `index.html`, unit & E2E tests, optional artwork prompt `assets/prompts/039-yajilin.md`), registered in `games.json`, synced `index.html`, and updated `docs/GAME_CATALOG.md`, `docs/PROJECT_STATUS.md`, and `docs/DEVELOPMENT_LOG.md`.
- Next pending game: `040` (`kurodoko`).
