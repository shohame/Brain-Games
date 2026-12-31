# Game 003: Tower of Hanoi

## Identity
- ID: `003`
- Slug: `tower-of-hanoi`
- Category: `Board strategy`
- Title (EN): `Tower of Hanoi`
- Title (HE): `מגדלי האנוי`
- Description (EN): `Move all disks to the target peg one at a time without placing a larger disk on a smaller one.`
- Description (HE): `העבירו את כל הדיסקיות לעמוד היעד אחת בכל פעם מבלי להניח דיסקית גדולה על קטנה.`
- Status: `complete`
- Variant and originality: Classic three-peg Tower of Hanoi supporting 3 to 8 disks, optimal move counter (`2^n - 1`), exact optimal next-move hint from any state, undo history, personal best tracking per disk count, and full keyboard/pointer/touch accessibility.

## Rules and objective
- Setup: Three pegs (`0` Start, `1` Auxiliary, `2` Target). All `n` disks (`3 <= n <= 8`) begin stacked on Peg 0 in strictly decreasing size from bottom (`n`) to top (`1`).
- Legal moves: Pick up the single top disk from any non-empty peg and place it onto another peg that is either empty or whose top disk has a strictly larger size number.
- Illegal moves:
  - Moving from an empty peg.
  - Moving a disk onto the same peg (`from === to`).
  - Placing a larger disk onto a smaller disk (`movingDisk > targetTopDisk`).
  - Out-of-bounds peg indices or moves after the puzzle is solved.
- Win condition: All `n` disks are stacked in valid decreasing order (`[n, n-1, ..., 1]`) on Target Peg `2`.
- Minimum moves: Exactly `2^n - 1` moves (e.g., `7` moves for 3 disks, `15` for 4 disks, `255` for 8 disks).
- Undo & Hint: Full undo stack reverses the last move (decrementing move count cleanly). Hint computes the exact shortest-path next move from the current state in `O(n)` time and highlights the source and destination pegs.

## Engine
- File: `games/003-tower-of-hanoi/rules.js` (pure ES module, zero DOM/timer/storage dependencies).
- Constants: `MIN_DISKS = 3`, `MAX_DISKS = 8`, `PEG_COUNT = 3`, `TARGET_PEG = 2`.
- State schema:
  ```js
  {
    diskCount: number,              // 3..8
    pegs: [number[], number[], number[]], // bottom-to-top stacks; largest at index 0, top disk at last index
    targetPeg: 2,
    moveCount: number,
    minMoves: number,               // 2^diskCount - 1
    status: 'playing' | 'won',
    history: Array<{ from: number, to: number, disk: number }>,
  }
  ```
- Exported functions:
  - `getMinMoves(diskCount)`: returns `2^diskCount - 1`.
  - `createInitialState(options = {})`: creates valid initial state for `diskCount` clamped to `3..8`.
  - `isSolved(state)`: returns true iff peg `targetPeg` holds all `diskCount` disks in strictly descending order `[diskCount, ..., 1]`.
  - `getLegalMoves(state)`: returns all legal `{ from, to, disk }` moves, or `[]` when solved.
  - `isValidMove(state, from, to)`: returns boolean.
  - `applyMove(state, from, to)`: validates and returns `{ ok, state, move?, reason? }` purely without mutating input state.
  - `undoMove(state)`: reverses the most recent move in `history` cleanly without mutating input state.
  - `getOptimalNextMove(state)`: computes the exact next `{ from, to, disk }` move along the shortest path to `targetPeg` from any legal state in `O(n)` time.
  - `solveOptimal(diskCount, from = 0, to = 2, aux = 1)`: returns the complete optimal `2^n - 1` move sequence.
- Persistence: `brain-games:v1:game:003` storing `{ version: 1, diskCount, bestMoves: { [n]: number } }` via `shared/js/storage.js`; malformed/blocked storage falls back cleanly.

## Interface
- Page path: `games/003-tower-of-hanoi/index.html`
- Controls: Disk count selector (`3`–`8`), Undo button, Hint button, Restart button, collapsible rules section. All controls are functional (no decorative difficulty/mode selectors since Tower of Hanoi is a solo puzzle scaled by disk count).
- Board & Accessibility: Three semantic peg buttons inside `.ltr-board` (Peg 1 Start, Peg 2 Auxiliary, Peg 3 Target) so peg numbering and spatial order stay logical in Hebrew RTL. Disks vary in both width, numbered label (`1..n`), and high-contrast color so meaning never relies on color alone. Clicking a peg lifts its top disk; clicking a destination peg moves it (clicking the same peg cancels selection). Keyboard: `ArrowLeft`/`ArrowRight` + `Enter`/`Space`, or digit keys `1`, `2`, `3`, plus `Z` (Undo) and `H` (Hint).
- Responsive breakpoints: 3-peg stage fits cleanly at 375x667 mobile, desktop, and 200% zoom with zero horizontal overflow.

## Artwork
- Functional fallback: Original CSS/DOM wooden-base pegs and numbered proportional layered disks with lift/hint highlight states.
- Prompt file: `assets/prompts/003-tower-of-hanoi.md` (optional catalog card illustration).
- Missing/corrupt image handling: Optional card thumbnail omitted until reviewed artwork exists; shared geometric SVG fallback renders cleanly.

## Acceptance tests
- Unit tests (`games/003-tower-of-hanoi/tests/rules.test.mjs`):
  - Initial state for `3..8` disks: all disks ordered on peg 0, `minMoves === 2^n - 1`.
  - Rejects moving from empty peg, same peg, larger disk onto smaller disk, out-of-bounds peg, and moves after win.
  - Known 7-move solution for `n = 3` solves the puzzle in exactly 7 moves and sets `status: 'won'`.
  - `solveOptimal(n)` and repeated `getOptimalNextMove` solve `n = 3..8` in exactly `2^n - 1` legal moves; `getOptimalNextMove` also recovers optimally from non-optimal intermediate states.
  - `undoMove` accurately restores previous peg stacks and move count.
- Browser E2E tests (`games/003-tower-of-hanoi/tests/game.spec.mjs`):
  - Open from homepage catalog and direct URL with zero console/network errors.
  - Play the 7-move optimal solution for 3 disks, verify illegal larger-on-smaller feedback message and non-mutation, undo, hint highlight, win status, personal best persistence, and restart.
  - Disk count change (e.g. 5 disks -> min moves 31).
  - Keyboard controls (`1`/`2`/`3` and Arrow keys), Hebrew RTL with `.ltr-board`, mobile 375x667 no overflow, blocked storage resilience.
- Exact test commands and results (2026-12-31):
  - `npm run sync-index`: synced `index.html` static catalog snapshot with 3 complete games.
  - `npm run validate`: PASSED (`3/120 complete, 0 in_progress, 0 blocked, 117 pending (registry: 3)`).
  - `npm test`: PASSED (`31/31` tests across 7 suites — 5 Game 003 rule/solver/undo tests across 3–8 disks + 26 prior tests).
  - `npm run test:e2e`: PASSED (`15/15` Chromium tests at root `/` and `15/15` at subpath `/Brain-Games`).
  - Known limitations: None for core gameplay; optional decorative card illustration (`assets/images/003-tower-of-hanoi/card.webp`) is pending in optional art backlog.

## Evidence and handoff
- Completed: Pure rules, `O(n)` optimal next-move solver, and undo engine (`rules.js`), bilingual strings (`i18n.js`), accessible three-peg UI with numbered proportional disks and keyboard shortcuts (`index.html`, `game.css`, `game.js`), unit & Playwright E2E tests, registry entry in `games.json`, synced `index.html` catalog snapshot, standalone prompt file (`assets/prompts/003-tower-of-hanoi.md`).
- Optional art backlog: `assets/prompts/003-tower-of-hanoi.md` (`card.webp`, low priority, not a release blocker).
- Next game: `004` (`river-crossing`).
