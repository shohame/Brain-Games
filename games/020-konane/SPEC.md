# Game 020: Konane

## Identity
- ID: `020`
- Slug: `konane`
- Category: `Board strategy`
- Title (EN): `Konane`
- Title (HE): `קונאנה (Konane)`
- Description (EN): `Traditional Hawaiian jump strategy: remove two starting stones, then alternate straight orthogonal jumps until the opponent has no moves.`
- Description (HE): `משחק אסטרטגיה הוואי מסורתי: הסירו שתי אבני פתיחה ולאחר מכן דלגו בקווים ישרים מעל אבני היריב עד שאין ליריב מהלך.`
- Status: `complete`
- Variant and originality: Classic Hawaiian **Konane** on `6×6` (default), `8×8`, and `10×10` boards. Authentic two-step opening removal (Black removes a center or corner Black stone, White removes an orthogonally adjacent White stone), followed by strictly straight-line orthogonal single or multi-stone jumps (no 90° turns, no diagonal jumps, no non-capturing steps); normal-play win condition where the last player able to move wins (no draws).

## Rules and objective
- Setup: Even `N×N` board (`6×6`, `8×8`, or `10×10`) completely filled in checkerboard pattern: Black (`B`) on `(r + c) % 2 === 0` and White (`W`) on `(r + c) % 2 === 1`.
- Opening removals:
  1. **Black removes 1 stone**: Must choose one of the two central Black squares `(N/2 - 1, N/2 - 1)` / `(N/2, N/2)` or one of the two Black corners `(0, 0)` / `(N - 1, N - 1)`.
  2. **White removes 1 stone**: Must remove a White stone orthogonally adjacent to the empty square Black just opened.
- Jump phase (Black moves first):
  - On your turn, choose one of your stones and jump orthogonally (up, down, left, or right) over an adjacent opponent stone into an empty square immediately beyond (`r + 2*dr, c + 2*dc`), removing the jumped stone.
  - **Multi-stone straight jump**: In the same turn, the stone may optionally continue jumping additional opposing stones **in the exact same straight orthogonal direction** (stopping at any legal landing square along that ray; turning 90° mid-jump is forbidden).
  - Non-capturing step moves are not allowed.
- Win condition: The game cannot draw. The first player who has **zero legal jumps** at the start of their turn loses immediately.

## Engine
- File: `games/020-konane/rules.js` (pure ES module, zero DOM/timer/storage dependencies).
- Constants: `VALID_SIZES = [6, 8, 10]`, `VALID_MODES`, `VALID_DIFFICULTIES`.
- State schema:
  ```js
  {
    size: 6 | 8 | 10,
    board: (null | 'B' | 'W')[][],
    phase: 'remove_black' | 'remove_white' | 'play',
    firstRemoved: null | [number, number],
    currentPlayer: 'B' | 'W',
    status: 'playing' | 'won',
    winner: null | 'B' | 'W',
    lastAction: null | { type: 'remove' | 'jump', player: 'B'|'W', pos?: [number, number], from?: [number, number], to?: [number, number], captured?: [number, number][] },
    moveCount: number,
    mode: 'computer' | 'local-two-player',
    difficulty: 'easy' | 'medium' | 'hard',
    humanSymbol: 'B' | 'W',
  }
  ```
- Exported functions:
  - `createInitialState(options = {})`: full checkerboard `size × size`, `phase: 'remove_black'`, `B` starts.
  - `createCustomState(board, options = {})`: helper for deterministic testing of multi-stone straight jumps, 90°-turn rejection, and no-move victory.
  - `countStones(board)`: `{ B, W }`.
  - `getLegalActions(state)`: returns valid `{ type: 'remove', pos }` during opening phases, or all valid `{ type: 'jump', from, to, captured }` (including 1-, 2-, 3+ stone straight-ray landings) during `play`.
  - `applyAction(state, action)`: pure immutable transition returning `{ ok, state, action, reason }`.
  - `chooseAiAction(state, rng)`: mobility-focused alpha-beta negamax (`easy`: random; `medium`: depth 2; `hard`: depth 4).
- Timer/AI cancellation: Incrementing `sessionToken` and `clearTimeout` cancel pending AI moves on restart, mode/difficulty/size change, or pagehide.
- Persistence: `brain-games:v1:game:020` storing `{ version: 1, mode, difficulty, size, scores: { B, W } }` with safe fallback.

## Interface
- Page path: `games/020-konane/index.html`
- Controls: Mode selector (`Vs Computer` / `2 Players`), Difficulty selector (hidden in 2-player mode), Board size selector (`6×6` / `8×8` / `10×10`), Restart, Reset scores, collapsible rules panel.
- Board & Accessibility: Warm Hawaiian Koa carved wood grid inside `.ltr-board` with recessed dimples, smooth basalt (`B`) and white coral (`W`) pebbles with subtle carved ring distinction, opening-phase highlight pulses on eligible removal stones, landing-square highlights showing full straight-ray multi-jumps, stone & mobility counters, full keyboard arrow + Enter/Space navigation.
- Responsive breakpoints: Fits cleanly on desktop, 375×667 mobile, and 200% zoom with zero horizontal overflow.

## Artwork
- Functional fallback: Original Hawaiian Koa wood grid with carved dimples and basalt/coral tactile stones.
- Prompt file: `assets/prompts/020-konane.md` (optional catalog card illustration).
- Missing/corrupt image handling: Optional card thumbnail omitted until reviewed artwork exists; shared SVG card fallback active.

## Acceptance tests
- Unit tests (`games/020-konane/tests/rules.test.mjs`):
  - Full alternating checkerboard on 6×6, 8×8, 10×10; opening removal phase restricts Black to center/corner Black squares and White to orthogonally adjacent White squares.
  - Executes single and multi-stone straight orthogonal jumps, removes every jumped stone, and rejects diagonal jumps, 90° turns, and non-capturing steps without mutation.
  - Detects immediate win when the next player has zero legal jumps; AI chooses legal/winning jumps deterministically for fixed seed and finishes full playout cleanly.
- Browser E2E tests (`games/020-konane/tests/game.spec.mjs`):
  - Open from homepage catalog and direct URL with zero console/network errors.
  - Local 2-player two-step opening removal + first orthogonal jump updates stone counts, switches board size (`6×6` <-> `8×8`), and restarts cleanly.
  - Vs computer replies legally in both removal and jump phases and immediate restart cancels pending AI move.
  - Keyboard arrow/Enter play, Hebrew RTL with `.ltr-board`, mobile 375x667 no overflow, blocked storage resilience.
- Exact test commands and results:
  - `npm run sync-index`: Synced `index.html` static catalog snapshot with 20 complete games.
  - `npm run validate`: PASSED (`20/120 complete, 0 in_progress, 0 blocked, 100 pending`, registry: 20).
  - `npm test`: `111/111` passed across 24 suites (including 3 unit tests in `games/020-konane/tests/rules.test.mjs`).
  - `npm run test:e2e`: `82/82` passed at root (`/`) and `82/82` passed at subpath (`/Brain-Games`).

## Evidence and handoff
- Implemented complete Konane (6×6, 8×8, 10×10) engine with two-step opening removal, straight-line orthogonal single/multi-stone jumps, normal-play win condition, mobility alpha-beta AI, bilingual EN/HE UI, unit and Playwright E2E tests, catalog sync, and optional prompt file `assets/prompts/020-konane.md`.
- Completes the entire Board Strategy category (`001`–`020`). Next pending game: `021` (`sudoku`, Logic grids).
