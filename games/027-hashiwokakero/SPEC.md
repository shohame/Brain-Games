# Game 027: Hashiwokakero

## Identity
- ID: `027`
- Slug: `hashiwokakero`
- Category: `Logic grids`
- Title (EN): `Hashiwokakero`
- Title (HE): `גשרים (Hashiwokakero)`
- Description (EN): `Connect numbered islands with single or double orthogonal bridges without crossing so every island matches its count and all islands form one network.`
- Description (HE): `חברו איים ממוספרים בגשרים יחידים או כפולים ללא הצטלבויות כך שכל אי יתאים למספרו וכל האיים יהיו מחוברים לרשת אחת.`
- Status: `complete`
- Variant and originality: Classic Nikoli **Hashiwokakero (Bridges)** across `Easy 7×7`, `Medium 9×9`, and `Hard 11×11` grids with deterministic planar spanning-tree + cycle generation and exact backtracking uniqueness verification (`countSolutions(puzzle, 2) === 1`). Supports clicking directly on bridge corridors OR selecting two visible islands to cycle `0 → 1 → 2 → 0` bridges, enforces non-crossing bridges, shows live island satisfaction & global connectivity badges, unlimited undo, and verified hints.

## Rules and objective
- Board: `N×N` ocean grid (`7×7` Easy, `9×9` Medium, `11×11` Hard) containing numbered islands (`1`–`8`).
- Rules:
  1. Bridges connect two orthogonally aligned islands in a straight horizontal or vertical line with no other island in between.
  2. At most **2 bridges** (single or double) may connect any pair of islands.
  3. **No crossing**: Bridges cannot cross any other bridge.
  4. **Exact counts**: Every island must have a total number of incident bridges equal to its number.
  5. **Single connected network**: All islands must be reachable from one another via bridges (no disconnected groups).
- Controls: Click any visible corridor between two islands — OR click one island then a visible neighbor island — to cycle `0 → 1 → 2 → 0` bridges.

## Engine
- File: `games/027-hashiwokakero/rules.js` (pure ES module, zero DOM/timer/storage dependencies).
- Constants: `VALID_DIFFICULTIES = ['easy', 'medium', 'hard']`, `DIFFICULTY_CONFIG` (`easy`: 7×7 / 9–11 islands, `medium`: 9×9 / 13–16 islands, `hard`: 11×11 / 17–21 islands).
- State schema:
  ```js
  {
    difficulty: 'easy' | 'medium' | 'hard',
    size: 7 | 9 | 11,
    seed: string | number,
    islands: Array<{ id: number, r: number, c: number, target: number }>,
    edges: Array<{ id: number, a: number, b: number, dir: 'h' | 'v', crossings: number[] }>,
    bridges: number[],           // length = edges.length, values 0 | 1 | 2
    solution: number[],          // verified unique solution edge counts
    history: number[][],
    status: 'playing' | 'won',
    hintsUsed: number,
    moves: number,
  }
  ```
- Exported functions:
  - `buildCandidateEdges(islands)`: computes all directly visible orthogonal island pairs and their exact crossing relationships.
  - `isNetworkConnected(islands, edges, bridges)`: BFS confirming all islands belong to 1 connected component.
  - `evaluateNetwork(islands, edges, bridges)`: returns per-island bridge counts, satisfied/overloaded flags, `connected`, and `solved`.
  - `findSolutions(islands, edges, limit = 2)` and `countSolutions(islands, edges, limit = 2)`: exact constraint-propagation + MRV backtracking solver verifying unique Hashiwokakero solutions.
  - `generatePuzzle(difficulty, rng)`: grows a non-crossing archipelago + bridges and verifies `countSolutions === 1`.
  - `createInitialState(options = {})`, `createStateFromPuzzle(puzzle, options = {})`, `cycleEdgeBridge(state, edgeId)`, `setEdgeBridge(state, edgeId, count)`, `applyHint(state)`, `undoMove(state)`, `restartCurrentPuzzle(state)`.
- Persistence: `brain-games:v1:game:027` storing `{ version: 1, difficulty, solved: { easy, medium, hard } }` with safe fallback.

## Interface
- Page path: `games/027-hashiwokakero/index.html`
- Controls: Difficulty selector (`Easy 7×7` / `Medium 9×9` / `Hard 11×11`), New Puzzle, Restart, Undo, Hint, collapsible rules panel.
- Board & Accessibility: Ocean-blue SVG archipelago inside `.ltr-board` with clickable corridor hit-targets, single/double wooden-bridge lines, and interactive circular island buttons showing exact target number and live satisfaction color (`neutral` / `emerald` / `coral`), live network-connected badge, full keyboard island navigation + Enter/Space bridge cycling.
- Responsive breakpoints: Fits cleanly on desktop, 375×667 mobile, and 200% zoom with zero horizontal overflow.

## Artwork
- Functional fallback: Original maritime-chart SVG ocean grid with tactile island medallions and parallel timber-bridge vectors.
- Prompt file: `assets/prompts/027-hashiwokakero.md` (optional catalog card illustration).
- Missing/corrupt image handling: Optional card thumbnail omitted until reviewed artwork exists; shared SVG card fallback active.

## Acceptance tests
- Unit tests (`games/027-hashiwokakero/tests/rules.test.mjs`):
  - Generates deterministic uniquely solvable puzzles (`countSolutions === 1`) across `7×7`, `9×9`, and `11×11` with connected networks and non-crossing solutions.
  - Rejects placing a bridge that crosses an existing active bridge without mutation; detects overloaded islands and disconnected sub-networks accurately.
  - Supports cycling `0 -> 1 -> 2 -> 0`, undo, verified hint, restart, and transitions to `status: 'won'` when all island counts match and network is connected.
- Browser E2E tests (`games/027-hashiwokakero/tests/game.spec.mjs`):
  - Open from homepage catalog and direct URL with zero console/network errors.
  - Cycles bridge by clicking corridor and by selecting two visible islands, uses Hint & Undo, switches difficulty (`7×7` -> `9×9`), and restarts cleanly.
  - Keyboard island selection & bridge cycling, Hebrew RTL with `.ltr-board`, mobile 375x667 no overflow, blocked storage resilience.
- Exact test commands and results:
  - `npm run sync-index`: Synced `index.html` static catalog snapshot with 27 complete games.
  - `npm run validate`: PASSED (`27/120 complete, 0 in_progress, 0 blocked, 93 pending`, registry: 27).
  - `npm test`: `133/133` passed across 31 suites (including 3 unit tests in `games/027-hashiwokakero/tests/rules.test.mjs`).
  - `npm run test:e2e`: `103/103` passed at root (`/`) and `103/103` passed at subpath (`/Brain-Games`).

## Evidence and handoff
- Implemented complete Hashiwokakero (7×7 Easy, 9×9 Medium, 11×11 Hard) with deterministic planar spanning-tree + cycle unique-solution generator (`countSolutions === 1`), non-crossing bridge enforcement, clickable corridor + island-pair controls, live island satisfaction & global connectivity indicators, undo/hint, bilingual EN/HE UI, unit and Playwright E2E tests, catalog sync, and optional prompt file `assets/prompts/027-hashiwokakero.md`.
- Next pending game: `028` (`nurikabe`).
