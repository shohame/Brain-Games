# Project status

- Specification version: 2.0
- Phase: development
- Bootstrap: complete
- Catalog entries: 120
- Completed games: 23
- In-progress games: 0
- Blocked games: 0
- Pending games: 97
- Current game: none
- Next action: implement game 024 (futoshiki) rules, unique-solution inequality generator, bilingual UI, and tests.
- Next game after bootstrap: 001 (tic-tac-toe) — complete; next pending: 024 (futoshiki)
- Last test run: 2026-12-31 — `npm run validate` (passed, 23/120 complete), `npm test` (121/121 passed), `npm run test:e2e` (91/91 passed at root and 91/91 passed at `/Brain-Games`)
- Optional artwork backlog: `001-tic-tac-toe` through `023-arithmetic-grid` (optional; not release blockers)
- Unresolved blockers: none
- Deployment: `.github/workflows/pages.yml` configured (gated on validation, unit, and E2E tests); repository Pages setting ("GitHub Actions" source) should be verified in GitHub repository settings.

## Current work
- ID: none
- Phase/steps completed: bootstrap and games 001–023 complete
- Files under work: none
- Remaining steps: select and implement game 024 (futoshiki)
- Test evidence: 2026-12-31 game 023 gates passed (`validate`, `test` 121/121, `test:e2e` 91/91 root & subpath)
- Resume action: follow AGENTS.md and DEVELOPMENT_WORKFLOW.md starting at game 024 (futoshiki)

## State definitions
Catalog status values: pending, in_progress, blocked, complete. Complete means implementation, documentation and acceptance tests passed in this tree, not necessarily pushed or deployed. At most one in-progress or blocked game at a time. Counts and next ID must match GAME_CATALOG.md, and complete IDs must match games.json once the registry exists. Mark blocked only for a concrete unresolved blocker and include a resolution action. No implicit skips.

## Update policy
Update the current work checkpoint after meaningful stages locally. Update counts, current game and next action within every completion commit, together with catalog and DEVELOPMENT_LOG. Keep this file short; historical evidence belongs in per-game SPEC and DEVELOPMENT_LOG. Use ISO dates on actual log entries. Do not record speculative remote success or the hash of the commit containing this file. Derive remote state from Git on start/resume. Optional polished artwork never blocks a game.
