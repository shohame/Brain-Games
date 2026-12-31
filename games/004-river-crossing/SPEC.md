# Game 004: Wolf, Sheep, and Carrot

## Identity
- ID: `004`
- Slug: `river-crossing`
- Category: `Board strategy`
- Title (EN): `Wolf, Sheep, and Carrot`
- Title (HE): `זאב, כבשה וגזר`
- Description (EN): `Ferry the wolf, sheep, and carrot across the river one at a time without leaving a dangerous pair unsupervised.`
- Description (HE): `העבירו את הזאב, הכבשה והגזר מעבר לנהר אחד בכל פעם מבלי להשאיר זוג מסוכן ללא השגחה.`
- Status: `complete`
- Variant and originality: Classic farmer-wolf-sheep-carrot river crossing logic puzzle with original inline SVG characters and river scene, interactive boat loading and crossing, clear hazard explanations, undo, live BFS shortest-path hint, and optimal crossing counter (7 trips).

## Rules and objective
- Setup: Farmer, Wolf (`wolf`), Sheep (`sheep`), and Carrot (`carrot`) all start on the Start Bank (`left`). The boat starts moored at the Start Bank with the Farmer aboard and 1 open passenger slot.
- Capacity: The boat carries the Farmer plus at most one item (`null`, `'wolf'`, `'sheep'`, or `'carrot'`). The Farmer must row the boat on every crossing.
- Safety invariants:
  - Wolf and Sheep may NOT be left together on a bank without the Farmer (`wolf_eats_sheep`).
  - Sheep and Carrot may NOT be left together on a bank without the Farmer (`sheep_eats_carrot`).
  - Wolf and Carrot are safe together without the Farmer.
- Legal actions:
  - Load/unload an item on the Farmer's current bank into/out of the boat's single passenger slot.
  - Cross the river with the Farmer and the selected passenger (or alone).
- Illegal actions:
  - Loading an item currently on the opposite bank.
  - Crossing in a way that leaves an unsafe pair (`wolf` + `sheep`, or `sheep` + `carrot`) unsupervised on the departing bank — rejected with specific hazard feedback without mutating state.
  - Any action after the puzzle is already solved.
- Win condition: Farmer, Wolf, Sheep, and Carrot are all safely on the Goal Bank (`right`) in a valid state (`isSafeState` and `isSolved` verified). Invalid states cannot trigger a false win.
- Known optimal 7-trip solution (`left` → `right`):
  1. `F + S →`
  2. `F ←`
  3. `F + W →`
  4. `F + S ←`
  5. `F + C →`
  6. `F ←`
  7. `F + S →`
  (Symmetric second 7-trip solution swaps steps 3 and 5: `F + C →` before `F + W →`.)

## Engine
- File: `games/004-river-crossing/rules.js` (pure ES module, zero DOM/timer/storage dependencies).
- Constants: `ITEMS = ['wolf', 'sheep', 'carrot']`, `BANKS = ['left', 'right']`, `OPTIMAL_TRIPS = 7`.
- State schema:
  ```js
  {
    positions: {
      farmer: 'left' | 'right',
      wolf: 'left' | 'right',
      sheep: 'left' | 'right',
      carrot: 'left' | 'right',
    },
    boatPassenger: null | 'wolf' | 'sheep' | 'carrot',
    moveCount: number,
    optimalTrips: 7,
    status: 'playing' | 'won',
    history: Array<{
      passenger: null | 'wolf' | 'sheep' | 'carrot',
      from: 'left' | 'right',
      to: 'left' | 'right',
    }>,
  }
  ```
- Exported functions:
  - `createInitialState()`: returns initial safe state with all entities on `'left'`.
  - `checkBankHazard(positions)`: returns `{ safe: true, hazard: null }` or `{ safe: false, hazard: 'wolf_eats_sheep' | 'sheep_eats_carrot', bank }`.
  - `isValidState(state)`: validates schema, bank values, passenger co-location with farmer, and bank safety.
  - `isSolved(state)`: returns true ONLY if `isValidState(state)` and all 4 entities are on `'right'`.
  - `selectPassenger(state, item)`: loads/unloads `item` (`'wolf' | 'sheep' | 'carrot' | null`) from farmer's current bank purely; rejects items on opposite bank or post-win.
  - `getLegalTrips(state)`: lists all safe crossings `{ passenger, from, to }` from the current state (or `[]` when solved/invalid).
  - `applyTrip(state, passenger = state.boatPassenger)`: validates passenger location and post-crossing safety, moves farmer (and passenger if present) to opposite bank, clears `boatPassenger`, updates `moveCount`/`history`/`status`. Rejects unsafe crossings with `{ ok: false, state, reason: 'wolf_eats_sheep' | 'sheep_eats_carrot' }`.
  - `undoTrip(state)`: reverses the last crossing cleanly.
  - `solveShortestPath(state = createInitialState())`: deterministic BFS over reachable valid states returning the shortest sequence of trips (length 7 from start) or `null` if unsolvable/invalid.
- Persistence: `brain-games:v1:game:004` storing `{ version: 1, bestTrips: number | null }` via `shared/js/storage.js`; malformed/blocked storage falls back cleanly.

## Interface
- Page path: `games/004-river-crossing/index.html`
- Controls: Click/tap any character on the farmer's current bank to board/unboard the boat; click **Row Across** (`Enter` / `Space` / `R`) to cross; **Undo** (`Z`), **Hint** (`H`, computed via live BFS), **Restart**, collapsible rules panel.
- Board & Accessibility: `.ltr-board` 3-column river stage (Start Bank on left, River & Boat in center, Goal Bank on right) so visual crossing direction stays consistent in both English LTR and Hebrew RTL. Every character button has distinct custom inline SVG + visible localized text label (never color-only or icon-only). Keyboard shortcuts: `1` (Wolf), `2` (Sheep), `3` (Carrot), `Enter`/`C` (Row Across), `Z` (Undo), `H` (Hint).
- Responsive breakpoints: Clean horizontal river view on desktop and compact stacked/grid bank layout on 375x667 mobile with zero horizontal overflow.

## Artwork
- Functional fallback: Original hand-crafted inline SVG illustrations for Farmer, Wolf, Sheep, Carrot, wooden rowboat, and grassy riverbanks with calm water ripples.
- Prompt file: `assets/prompts/004-river-crossing.md` (standalone prompts for `wolf.png`, `sheep.png`, `carrot.png`, `farmer.png`, `boat.png`, `river.webp`, and `card.webp` following `docs/ASSET_GUIDELINES.md`).
- Missing/corrupt image handling: Optional raster assets are not referenced until reviewed and added; inline SVG renders cleanly with zero broken images.

## Acceptance tests
- Unit tests (`games/004-river-crossing/tests/rules.test.mjs`):
  - Initial state safe, all entities on `'left'`, not solved.
  - Rejects leaving wolf+sheep alone (`wolf_eats_sheep`) and sheep+carrot alone (`sheep_eats_carrot`) without mutating state.
  - Rejects boarding an item on the opposite bank, unknown passenger, and moves after win.
  - Invalid/corrupted states cannot yield a false win (`isSolved` returns `false`).
  - Known 7-trip path (`F+S ->, F <-, F+W ->, F+S <-, F+C ->, F <-, F+S ->`) succeeds in 7 moves and sets `status: 'won'`.
  - BFS solver (`solveShortestPath`) proves solvability from initial state in exactly 7 trips and solves from intermediate states.
  - `undoTrip` accurately restores previous state.
- Browser E2E tests (`games/004-river-crossing/tests/game.spec.mjs`):
  - Open from homepage catalog and direct URL with zero console/network errors.
  - Attempt illegal crossing (farmer alone leaving wolf+sheep+carrot) shows hazard feedback without incrementing moves; play the full 7-trip optimal solution via UI; verify win status, best score persistence, undo, hint, and restart.
  - Keyboard shortcuts (`1`/`2`/`3`, `c`, `z`), Hebrew RTL with `.ltr-board`, mobile 375x667 no overflow, blocked storage resilience.
- Exact test commands and results (2026-12-31):
  - `npm run sync-index`: synced `index.html` static catalog snapshot with 4 complete games.
  - `npm run validate`: PASSED (`4/120 complete, 0 in_progress, 0 blocked, 116 pending (registry: 4)`).
  - `npm test`: PASSED (`36/36` tests across 8 suites — 5 Game 004 rule/hazard/BFS-solver/undo/anti-false-win tests + 31 prior tests).
  - `npm run test:e2e`: PASSED (`18/18` Chromium tests at root `/` and `18/18` at subpath `/Brain-Games`).
  - Known limitations: None for core gameplay; optional illustrated raster assets (`wolf.png`, `sheep.png`, `carrot.png`, `farmer.png`, `boat.png`, `river.webp`, `card.webp`) are pending in optional art backlog (inline SVG artwork active).

## Evidence and handoff
- Completed: Pure rules, hazard enforcement, undo, and BFS shortest-path solver (`rules.js`), bilingual strings (`i18n.js`), responsive accessible UI with custom inline SVG characters and crossing log (`index.html`, `game.css`, `game.js`), unit & Playwright E2E tests, registry entry in `games.json`, synced `index.html` catalog snapshot, standalone prompt file (`assets/prompts/004-river-crossing.md`).
- Optional art backlog: `assets/prompts/004-river-crossing.md` (`wolf.png`, `sheep.png`, `carrot.png`, `farmer.png`, `boat.png`, `river.webp`, `card.webp`; optional, not a release blocker).
- Next game: `005` (`checkers`).
