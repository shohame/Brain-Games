# Game 037: Fillomino

## Identity
- ID: `037`
- Slug: `fillomino`
- Category: `Logic grids`
- Title (EN): `Fillomino`
- Title (HE): `פילומינו (Fillomino)`
- Description (EN): `Fill every square with a number so each connected region of identical numbers has that exact cell area—and no two equal-size regions share an edge.`
- Description (HE): `מלאו כל משבצת במספר כך שכל אזור מחובר של מספרים זהים יהיה בגודל שווה למספר עצמו, ובלי ששני אזורים באותו גודל יחלקו צלע.`
- Status: `complete`
- Variant and originality: Classic Nikoli **Fillomino** across `Easy 5×5 (1–5)`, `Medium 6×6 (1–6)`, and `Hard 7×7 (1–7)` grids with deterministic polyomino-partition generation, equal-size neighbor merge repair, and forced single-exit propagation + MRV backtracking uniqueness verification (`isProvablyUnique === true`). Features dynamic bold borders between different numbers, color-coded polyomino tints, live oversized/trapped region alerts, on-screen keypad, unlimited undo, verified hints, and full keyboard arrow/digit navigation.

## Rules and objective
- Board: `N×N` grid (`5×5` Easy, `6×6` Medium, `7×7` Hard) with locked pre-filled numeric clues (`1..N`).
- Rules:
  1. Fill every empty square with a positive integer (`1` through `N`).
  2. Every orthogonally connected region (polyomino) of identical numbers must contain **exactly that many squares** (e.g., every `4` belongs to a connected group of exactly four `4`s).
  3. Consequently, **no two distinct regions of the same size may share an orthogonal edge** (otherwise they merge into one oversized region!).
- Controls: Click any open square (or navigate with Arrow keys), then type `1`–`N` or use the keypad; `Backspace`/`Delete`/`0` clears a square.

## Engine
- File: `games/037-fillomino/rules.js` (pure ES module, zero DOM/timer/storage dependencies).
- Constants: `VALID_DIFFICULTIES = ['easy', 'medium', 'hard']`, `DIFFICULTY_CONFIG = { easy: { size: 5, maxValue: 5 }, medium: { size: 6, maxValue: 6 }, hard: { size: 7, maxValue: 7 } }`.
- State schema:
  ```js
  {
    difficulty: 'easy' | 'medium' | 'hard',
    size: 5 | 6 | 7,
    maxValue: 5 | 6 | 7,
    seed: string | number,
    givens: number[][],      // 0 open, 1..maxValue locked clue
    grid: number[][],        // 0 empty, 1..maxValue entered
    solution: number[][],
    history: number[][][],
    status: 'playing' | 'won',
    hintsUsed: number,
    moves: number,
  }
  ```
- Exported functions:
  - `labelComponents(grid)`: extracts all orthogonally connected same-value components.
  - `evaluateBoard(grid)`: detects oversized components (`overCells`), trapped components that can no longer grow to their value (`stuckCells`), completed region count, remaining empty count, and `solved`.
  - `findSolutions(givens, maxValue, limit = 2, nodeBudget = Infinity)`, `countSolutions(...)`, `isProvablyUnique(...)`: exact forced-single-exit propagation + MRV backtracking solver verifying unique Fillomino solutions.
  - `generatePuzzle(difficulty, rng)`: deterministically grows a polyomino tiling, merges equal-size adjacent regions cleanly, and removes clues while strictly preserving `isProvablyUnique(givens, maxValue)`.
  - `createInitialState(options = {})`, `createStateFromPuzzle(puzzle, options = {})`, `setCellValue(state, r, c, value)`, `applyHint(state, preferredPos)`, `undoMove(state)`, `restartCurrentPuzzle(state)`.
- Persistence: `brain-games:v1:game:037` storing `{ version: 1, difficulty, solved: { easy, medium, hard } }` with safe fallback.

## Interface
- Page path: `games/037-fillomino/index.html`
- Controls: Difficulty selector (`Easy 5×5` / `Medium 6×6` / `Hard 7×7`), New Puzzle, Restart, Undo, Hint, on-screen `1..maxValue` + Erase keypad, collapsible rules panel.
- Board & Accessibility: Crisp CSS grid inside `.ltr-board` with bold borders drawn automatically between adjacent cells of different values, color-coded pastel fills per digit, bold locked givens, coral highlights on oversized or trapped regions, live `Empty`, `Complete regions`, and `Valid` pills, and full keyboard arrow/digit/Backspace controls.
- Responsive breakpoints: Fits cleanly on desktop, 375×667 mobile, and 200% zoom with zero horizontal overflow.

## Artwork
- Functional fallback: Original CSS polyomino mosaic grid with dynamic region borders and value-coded pastel tints.
- Prompt file: `assets/prompts/037-fillomino.md` (optional catalog card illustration).
- Missing/corrupt image handling: Optional card thumbnail omitted until reviewed artwork exists; shared SVG card fallback active.

## Acceptance tests
- Unit tests (`games/037-fillomino/tests/rules.test.mjs`):
  - Generates deterministic uniquely solvable Fillomino puzzles (`isProvablyUnique === true`) across `5×5`, `6×6`, and `7×7`.
  - Accurately flags oversized regions (including merged equal-size neighbors) and trapped regions unable to reach their clue size.
  - Rejects edits on locked givens and out-of-bounds values; supports undo, verified hint, restart, and winning transition.
- Browser E2E tests (`games/037-fillomino/tests/game.spec.mjs`):
  - Open from homepage catalog and direct URL with zero console/network errors.
  - Enters digits via keypad, uses Hint & Undo, switches difficulty (`5×5` -> `6×6`), and restarts cleanly.
  - Keyboard digit input & Backspace, Hebrew RTL with `.ltr-board`, mobile 375x667 no overflow, blocked storage resilience.
- Exact test commands and results:
  - `npm run sync-index`: synced `index.html` static catalog snapshot with 37 complete games.
  - `npm run validate`: PASSED (`37/120 complete, 0 in_progress, 0 blocked, 83 pending`, registry `37`).
  - `npm test`: `174/174` passed (41 suites, including 4 Fillomino engine tests verifying deterministic provably-unique generation across `5×5`, `6×6`, `7×7`, oversized & trapped region detection, given protection, undo, hint, and win state).
  - `npm run test:e2e`: `133/133` passed at root `/` and `133/133` passed at `/Brain-Games` (including 3 Fillomino E2E tests covering catalog & direct launch, keypad input, Hint/Undo/Restart, difficulty switch, keyboard digit input + Backspace, Hebrew RTL with `.ltr-board`, mobile `375x667`, and blocked storage).

## Evidence and handoff
- Implemented complete Game `037-fillomino` (`rules.js`, `i18n.js`, `game.css`, `game.js`, `index.html`, unit & E2E tests, optional artwork prompt `assets/prompts/037-fillomino.md`), registered in `games.json`, synced `index.html`, and updated `docs/GAME_CATALOG.md`, `docs/PROJECT_STATUS.md`, and `docs/DEVELOPMENT_LOG.md`.
- Next pending game: `038` (`heyawake`).
