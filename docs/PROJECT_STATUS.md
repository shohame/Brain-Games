# Project status

- Specification version: 2.0
- Phase: development
- Bootstrap: complete
- Catalog entries: 120
- Completed games: 15
- In-progress games: 0
- Blocked games: 0
- Pending games: 105
- Current game: none
- Next action: implement game 016 (fanorona) rules, AI, bilingual UI, and tests.
- Next game after bootstrap: 001 (tic-tac-toe) — complete; next pending: 016 (fanorona)
- Last test run: 2026-12-31 — `npm run validate` (passed, 15/120 complete), `npm test` (92/92 passed), `npm run test:e2e` (62/62 passed at root and 62/62 passed at `/Brain-Games`)
- Optional artwork backlog: `001-tic-tac-toe` through `015-kalah` (optional; not release blockers)
- Unresolved blockers: none
- Deployment: `.github/workflows/pages.yml` configured (gated on validation, unit, and E2E tests); repository Pages setting ("GitHub Actions" source) should be verified in GitHub repository settings.

## Current work
- ID: none
- Phase/steps completed: bootstrap and games 001–015 complete
- Files under work: none
- Remaining steps: select and implement game 016 (fanorona)
- Test evidence: 2026-12-31 game 015 gates passed (`validate`, `test` 92/92, `test:e2e` 62/62 root & subpath)
- Resume action: follow AGENTS.md and DEVELOPMENT_WORKFLOW.md starting at game 016 (fanorona)

## State definitions
Catalog status values: pending, in_progress, blocked, complete. Complete means implementation, documentation and acceptance tests passed in this tree, not necessarily pushed or deployed. At most one in-progress or blocked game at a time. Counts and next ID must match GAME_CATALOG.md, and complete IDs must match games.json once the registry exists. Mark blocked only for a concrete unresolved blocker and include a resolution action. No implicit skips.

## Update policy
Update the current work checkpoint after meaningful stages locally. Update counts, current game and next action within every completion commit, together with catalog and DEVELOPMENT_LOG. Keep this file short; historical evidence belongs in per-game SPEC and DEVELOPMENT_LOG. Use ISO dates on actual log entries. Do not record speculative remote success or the hash of the commit containing this file. Derive remote state from Git on start/resume. Optional polished artwork never blocks a game.
