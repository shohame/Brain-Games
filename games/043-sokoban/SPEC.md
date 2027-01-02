# Game 043: Sokoban

## Identity
- ID: `043`
- Slug: `sokoban`
- Category: `Spatial puzzles`
- Title (EN): `Sokoban`
- Title (HE): `סוקובן (דחיפת ארגזים)`
- Description (EN): `Push wooden crates onto every storage goal across original warehouse puzzles—never pull crates and never push two crates at once.`
- Description (HE): `דחפו ארגזי עץ אל כל נקודות האחסון בחידות מחסן מקוריות—בלי למשוך ארגזים ובלי לדחוף שני ארגזים יחד.`
- Status: `complete`
- Variant and originality: Classic **Sokoban** featuring **12 completely original warehouse levels** (4 Easy, 4 Medium, 4 Hard), every single one verified solvable by our built-in exact **BFS Sokoban solver with corner-deadlock detection (`solveSokoban`)**. Includes real-time corner-deadlock warnings, exact shortest-path Hint, unlimited Undo, Restart, Arrow/WASD + click-to-step + on-screen D-pad controls, and per-level completion tracking.

## Rules and objective
- Board: Walled warehouse grid containing floor tiles, storage goal pads, wooden crates, and the warehouse keeper.
- Rules:
  1. Walk orthogonally (`Up`, `Down`, `Left`, `Right`) onto open floor or goal squares.
  2. Walk into a crate to **push** it one square forward—only if the square directly behind the crate is open floor or a goal pad.
  3. You **cannot pull** crates, **cannot push two crates at once**, and **cannot pass through walls**.
  4. **Win**: Place every crate onto a goal pad simultaneously.
- Controls: Arrow keys or `WASD` to move/push, click any orthogonally adjacent square to step/push toward it, or use the on-screen D-pad. Press `Z` to undo, `R` to restart.

## Engine
- File: `games/043-sokoban/rules.js` (pure ES module, zero DOM/timer/storage dependencies).
- Constants: `VALID_DIFFICULTIES = ['easy', 'medium', 'hard']`, `LEVELS` (12 original ASCII-parsed warehouse layouts, 4 per difficulty).
- State schema:
  ```js
  {
    difficulty: 'easy' | 'medium' | 'hard',
    levelIndex: number,      // 0..3 within difficulty
    levelId: string,
    rows: number,
    cols: number,
    walls: boolean[][],
    goals: boolean[][],
    initialPlayer: [number, number],
    initialCrates: Array<[number, number]>,
    player: [number, number],
    crates: Array<[number, number]>,
    history: Array<{ player: [number, number], crates: Array<[number, number]>, moves: number, pushes: number }>,
    status: 'playing' | 'won',
    moves: number,
    pushes: number,
    hintsUsed: number,
  }
  ```
- Exported functions:
  - `parseLevel(id, difficulty, lines)`: parses ASCII warehouse layout (`#` wall, `.` goal, `$` crate, `*` crate on goal, `@` player, `+` player on goal, space floor).
  - `isSimpleDeadlock(walls, goals, r, c)` and `hasDeadlock(state)`: detects non-goal wall-corner crate traps immediately.
  - `solveSokoban(state, maxNodes = 40000)`: exact BFS solver returning shortest array of directions (`'U'|'D'|'L'|'R'`) to solve the level, or `null` if deadlocked/unsolvable.
  - `createInitialState(options = {})`, `movePlayer(state, dir)`, `applyHint(state)`, `undoMove(state)`, `restartCurrentPuzzle(state)`.
- Persistence: `brain-games:v1:game:043` storing `{ version: 1, difficulty, levelIndex, cleared: string[] }` with safe fallback.

## Interface
- Page path: `games/043-sokoban/index.html`
- Controls: Difficulty selector (`Easy` / `Medium` / `Hard`), Level selector (`1`–`4`), Next Level, Restart, Undo, Hint, on-screen directional pad (`↑`, `↓`, `←`, `→`), collapsible rules panel.
- Board & Accessibility: Crisp CSS warehouse grid inside `.ltr-board` with masonry wall tiles, recessed emerald goal pads, inline SVG wooden crates (glowing emerald when docked on goals, coral border when corner-trapped), crisp keeper avatar, live `Moves`, `Pushes`, `On goals`, and `Cleared` pills, and full keyboard + touch controls.
- Responsive breakpoints: Fits cleanly on desktop, 375×667 mobile, and 200% zoom with zero horizontal overflow.

## Artwork
- Functional fallback: Original CSS masonry walls, glowing goal targets, and inline SVG wooden crates and warehouse keeper.
- Prompt file: `assets/prompts/043-sokoban.md` (optional catalog card illustration).
- Missing/corrupt image handling: Optional card thumbnail omitted until reviewed artwork exists; shared SVG card fallback active.

## Acceptance tests
- Unit tests (`games/043-sokoban/tests/rules.test.mjs`):
  - Verifies ALL 12 original levels (4 Easy, 4 Medium, 4 Hard) are non-trivial and mathematically solvable via `solveSokoban`.
  - Enforces wall collisions, double-crate push blocking, no pulling, corner deadlock detection, undo, restart, exact hint solving, and win transition.
- Browser E2E tests (`games/043-sokoban/tests/game.spec.mjs`):
  - Open from homepage catalog and direct URL with zero console/network errors.
  - Moves keeper via D-pad & keyboard, uses Hint & Undo, switches level & difficulty, and restarts cleanly.
  - Keyboard Arrow/WASD controls, Hebrew RTL with `.ltr-board`, mobile 375x667 no overflow, blocked storage resilience.
- Exact test commands and results:
  - `npm run validate`: passed (43/120 complete, 0 in_progress, 0 blocked, 77 pending; registry: 43; `index.html` synced)
  - `npm test`: passed (197/197 tests across 47 suites, including all 12 original Sokoban levels verified solvable by exact BFS `solveSokoban`)
  - `npm run test:e2e`: passed (151/151 at `/` and 151/151 at `/Brain-Games`)

## Evidence and handoff
- All 12 original warehouse levels (4 Easy, 4 Medium, 4 Hard) mathematically verified solvable by `solveSokoban`, registered in `games.json`, synced to `index.html`, and verified across desktop, mobile 375x667, Hebrew RTL, keyboard, and blocked-storage E2E tests.
- Next action: implement game `044` (`tangram`).
