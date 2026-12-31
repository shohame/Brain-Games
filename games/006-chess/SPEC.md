# Game 006: Chess

## Identity
- ID: `006`
- Slug: `chess`
- Category: `Board strategy`
- Title (EN): `Chess`
- Title (HE): `שחמט`
- Description (EN): `Standard chess with full legal move validation, castling, en passant, promotion, checkmate, and draw rules.`
- Description (HE): `שחמט קלאסי עם אימות מהלכים מלא, הצרחה, הכאה דרך הילוכו, הכתרה, מט ותיקו.`
- Status: `complete`
- Variant and originality: Standard FIDE/international 8×8 chess with complete legal move verification (perft-tested), original inline SVG piece set, local two-player mode, and three AI difficulty levels (easy, medium, hard alpha-beta with piece-square evaluation).

## Rules and objective
- Setup: Standard 8×8 board (`a8`..`h1`) with 16 White pieces (`w`) on ranks 1–2 and 16 Black pieces (`b`) on ranks 7–8. White moves first.
- Legal movement:
  - Pawns move forward 1 square (or 2 squares from starting rank if both squares are clear), capture diagonally forward 1 square, support **en passant** capture on the immediately following ply, and **promote** to Queen, Rook, Bishop, or Knight on reaching the far rank.
  - Knights jump in an L-shape (`±2, ±1` / `±1, ±2`).
  - Bishops slide diagonally, Rooks slide orthogonally, Queens slide in all 8 directions, Kings move 1 square in any direction.
  - **Castling** (`O-O` and `O-O-O`): allowed only when neither the king nor the participating rook has moved (and rook remains uncaptured), intervening squares are empty, and the king is not in check and does not pass through or land on an attacked square.
  - **King safety**: no move may leave or place the moving player's own king in check (including pinned pieces and horizontal en passant pins).
- End conditions:
  - **Checkmate**: active player is in check and has zero legal moves; opponent wins.
  - **Stalemate**: active player is not in check and has zero legal moves; draw.
  - **Insufficient material**: K vs K, K+B vs K, K+N vs K, or K+B vs K+B on same-colored squares; draw.
  - **50-move rule**: 100 consecutive half-moves without a pawn move or capture; draw.
  - **Threefold repetition**: identical board, side-to-move, castling rights, and en-passant availability occurring 3 times; draw.

## Engine
- File: `games/006-chess/rules.js` (pure ES module, zero DOM/timer/storage dependencies).
- Constants: `BOARD_SIZE = 8`, `PROMOTION_TYPES = ['Q', 'R', 'B', 'N']`, `START_FEN`, `VALID_MODES`, `VALID_DIFFICULTIES`.
- State schema:
  ```js
  {
    board: Array<Array<null | { color: 'w' | 'b', type: 'P' | 'N' | 'B' | 'R' | 'Q' | 'K' }>>,
    turn: 'w' | 'b',
    castling: { wK: boolean, wQ: boolean, bK: boolean, bQ: boolean },
    enPassant: null | [number, number],
    halfmoveClock: number,
    fullmoveNumber: number,
    positionCounts: Record<string, number>,
    status: 'playing' | 'checkmate' | 'draw',
    winner: null | 'w' | 'b',
    drawReason: null | 'stalemate' | 'fifty_move' | 'repetition' | 'insufficient_material',
    inCheck: boolean,
    lastMove: null | { from: [number, number], to: [number, number], piece: object, captured: object | null, promotion: string | null, castling: string | null, enPassant: boolean, notation: string },
    history: Array<object>,
    mode: 'computer' | 'local-two-player',
    difficulty: 'easy' | 'medium' | 'hard',
    humanColor: 'w' | 'b',
  }
  ```
- Exported functions:
  - `createInitialState(options = {})`: initializes standard chess starting position.
  - `fromFen(fen, options = {})`: parses a FEN string into a validated state for deterministic testing.
  - `isSquareAttacked(board, row, col, byColor)`: determines whether `(row, col)` is attacked by `byColor`.
  - `isKingInCheck(board, color)`: locates `color`'s king and checks attacks.
  - `getLegalMoves(state)`: generates all strictly legal moves `{ from, to, promotion, castling, enPassant, captured }`.
  - `applyMove(state, from, to, promotion = null)`: validates against legal moves and returns `{ ok, state, move?, reason? }` purely without mutating input state.
  - `perft(state, depth)`: counts exact leaf nodes at `depth` for move-generator correctness verification.
  - `chooseAiMove(state, rng)`: returns a legal move or `null` when terminal.
    - `easy`: random legal move (slight bias toward captures).
    - `medium`: depth-2 alpha-beta negamax with MVV-LVA move ordering and material + piece-square tables.
    - `hard`: depth-3 alpha-beta negamax with MVV-LVA ordering, piece-square tables, castling bonus, and mate-distance preference (bounded well under 50 ms per move).
- Timer/AI cancellation: Incrementing `sessionToken` and `clearTimeout` cancel pending AI moves on restart, mode/difficulty change, or pagehide.
- Persistence: `brain-games:v1:game:006` storing `{ version: 1, mode, difficulty, scores: { w, b, draw } }` with safe fallback.

## Interface
- Page path: `games/006-chess/index.html`
- Controls: Mode selector (`Vs Computer` / `2 Players`), Difficulty selector (hidden in 2-player mode), Restart button, Reset scores button, collapsible rules panel, interactive accessible promotion chooser when a pawn reaches the last rank, move notation log.
- Board & Accessibility: 8×8 board inside `.ltr-board` with algebraic square labels (`a8`–`h1`), custom high-contrast SVG pieces for all 6 piece types in both White (ivory with dark outline) and Black (obsidian with bright outline), check highlight ring on checked king, legal destination indicators, and full keyboard arrow navigation (`ArrowUp`/`Down`/`Left`/`Right` + `Enter`/`Space`).
- Responsive breakpoints: Fits `min(100%, 496px)` cleanly on desktop, 375x667 mobile, and 200% zoom without horizontal overflow.

## Artwork
- Functional fallback: Original inline SVG Staunton-inspired minimalist silhouettes for King, Queen, Rook, Bishop, Knight, and Pawn in light and dark palettes.
- Prompt file: `assets/prompts/006-chess.md` (optional catalog card illustration).
- Missing/corrupt image handling: Optional card thumbnail omitted until reviewed artwork exists; shared SVG card fallback active.

## Acceptance tests
- Unit tests (`games/006-chess/tests/rules.test.mjs`):
  - Starting position perft: depth 1 = `20`, depth 2 = `400`, depth 3 = `8902` (exact standard chess counts).
  - Fool's Mate (`f3 e5 g4 Qh4#`) yields `status: 'checkmate'`, `winner: 'b'`, zero legal moves, rejects further moves.
  - Castling (kingside & queenside) works when clear/safe and is rejected when in check, passing through check, landing in check, or after king/rook moved or rook captured.
  - En passant capture works immediately after a double pawn push, expires on the next turn, and is rejected if it exposes own king horizontally.
  - Promotion supports `Q`, `R`, `B`, `N` and requires a valid promotion type; underpromotion to Knight works.
  - Draw conditions: stalemate, insufficient material (K vs K, K+B vs K, K+N vs K), 50-move rule (100 half-moves), and threefold repetition.
  - AI selects legal moves across all difficulties, finds forced mate-in-1 on medium/hard, deterministic with fixed seed.
- Browser E2E tests (`games/006-chess/tests/game.spec.mjs`):
  - Open from homepage catalog and direct URL with zero console/network errors.
  - Local 2-player Fool's Mate checkmate flow (`f2-f3`, `e7-e5`, `g2-g4`, `d8-h4`), verify checkmate banner, score increment, board lock, and restart.
  - Vs computer legal AI response and immediate restart canceling pending AI move.
  - Keyboard navigation, Hebrew RTL with `.ltr-board`, mobile 375x667 no overflow, blocked storage resilience.
- Exact test commands and results (2026-12-31):
  - `npm run sync-index`: synced `index.html` static catalog snapshot with 6 complete games.
  - `npm run validate`: PASSED (`6/120 complete, 0 in_progress, 0 blocked, 114 pending (registry: 6)`).
  - `npm test`: PASSED (`49/49` tests across 10 suites — 7 Game 006 tests including exact perft depths 1/2/3 = 20/400/8902, Fool's Mate, castling, en passant + horizontal pin, promotion/underpromotion, all 4 draw rules, AI mate-in-1 & determinism + 42 prior tests).
  - `npm run test:e2e`: PASSED (`26/26` Chromium tests at root `/` and `26/26` at subpath `/Brain-Games`).
  - Known limitations: None for core standard chess gameplay; optional decorative card illustration (`assets/images/006-chess/card.webp`) is pending in optional art backlog.

## Evidence and handoff
- Completed: Pure FIDE-standard chess rules engine, FEN parser, perft verifier, and depth-3 alpha-beta AI (`rules.js`), bilingual strings (`i18n.js`), responsive accessible 8×8 board with custom SVG pieces, interactive promotion chooser, and algebraic move history (`index.html`, `game.css`, `game.js`), unit & Playwright E2E tests, registry entry in `games.json`, synced `index.html` catalog snapshot, standalone prompt file (`assets/prompts/006-chess.md`).
- Optional art backlog: `assets/prompts/006-chess.md` (`card.webp`, low priority, not a release blocker).
- Next game: `007` (`reversi`).
