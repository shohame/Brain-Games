# Development log

Append one entry per completed milestone or explicit WIP checkpoint. The actual commit history is authoritative for hashes, order and remote state. No entry implies a push or deployment unless verified separately. Never invent test results.

| Date (ISO) | Milestone | Action / result | Test evidence | Next action |
|---|---|---|---|---|
| 2026-12-30 | Specification v2.0 | Agent-agnostic seed prepared; no site implemented | Specification package validation only | Bootstrap on the intended repo |
| 2026-12-31 | Bootstrap | Implemented static bilingual site shell, shared CSS/JS/i18n/storage/RNG/artwork modules, empty registry, local server, validator, unit & Playwright E2E suites, CI and Pages workflows | `npm run validate` passed; `npm test` 14/14 passed; `npm run test:e2e` 4/4 passed (root) & 4/4 passed (`/Brain-Games`) | Implement game 001 (tic-tac-toe) |
| 2026-12-31 | Game 001 (`tic-tac-toe`) | Complete: pure engine with easy/medium/unbeatable minimax AI, bilingual EN/HE UI with RTL-safe board, keyboard nav, score persistence, prompt file (`games/001-tic-tac-toe/SPEC.md`) | `npm run validate` passed (1/120); `npm test` 20/20 passed; `npm run test:e2e` 8/8 passed (root) & 8/8 passed (`/Brain-Games`) | Implement game 002 (`connect-four`) |
| 2026-12-31 | Game 002 (`connect-four`) | Complete: pure 7x6 gravity engine with easy/medium/hard alpha-beta AI, bilingual EN/HE UI with patterned discs, keyboard/digit controls, score persistence (`games/002-connect-four/SPEC.md`) | `npm run validate` passed (2/120); `npm test` 25/25 passed; `npm run test:e2e` 12/12 passed (root) & 12/12 passed (`/Brain-Games`) | Implement game 003 (`tower-of-hanoi`) |
| 2026-12-31 | ADR-010 (`index.html` sync) | Added `npm run sync-index`, populated `index.html` with Games 001 & 002 static catalog cards, enforced `index.html` sync in `scripts/validate.mjs`, updated `AGENTS.md`, `PROJECT_SPEC.md`, `DEVELOPMENT_WORKFLOW.md`, `GAME_TEMPLATE.md`, `TESTING.md`, `DECISIONS.md` | `npm run validate` passed (2/120); `npm test` 26/26 passed; `npm run test:e2e` 12/12 passed (root) & 12/12 passed (`/Brain-Games`) | Implement game 003 (`tower-of-hanoi`) |
| 2026-12-31 | Game 003 (`tower-of-hanoi`) | Complete: pure 3-peg engine (3–8 disks), `O(n)` optimal next-move hint & undo, bilingual EN/HE UI with numbered proportional disks, synced `index.html` (`games/003-tower-of-hanoi/SPEC.md`) | `npm run validate` passed (3/120); `npm test` 31/31 passed; `npm run test:e2e` 15/15 passed (root) & 15/15 passed (`/Brain-Games`) | Implement game 004 (`river-crossing`) |

Use a concise row plus a link/path to the per-game SPEC for details. For a WIP checkpoint state clearly which tests were not run or failed. Do not overwrite history during migrations. Preserve existing records.
