# Project status

- Specification version: 2.0
- Phase: development
- Bootstrap: complete
- Catalog entries: 120
- Completed games: 2
- In-progress games: 0
- Blocked games: 0
- Pending games: 118
- Current game: none
- Next action: implement game 003 (tower-of-hanoi).
- Next game after bootstrap: 001 (tic-tac-toe) — complete; next pending: 003 (tower-of-hanoi)
- Last test run: 2026-12-31 — `npm run validate` (passed, 2/120 complete), `npm test` (25/25 passed), `npm run test:e2e` (12/12 passed at root and 12/12 passed at `/Brain-Games`)
- Optional artwork backlog: `001-tic-tac-toe` (`card.webp`), `002-connect-four` (`card.webp`) — optional; not release blockers
- Unresolved blockers: none
- Deployment: `.github/workflows/pages.yml` configured (gated on validation, unit, and E2E tests); repository Pages setting ("GitHub Actions" source) should be verified in GitHub repository settings.

## Current work
- ID: none
- Phase/steps completed: bootstrap, game 001 (tic-tac-toe), and game 002 (connect-four) complete
- Files under work: none
- Remaining steps: select and implement game 003 (tower-of-hanoi)
- Test evidence: 2026-12-31 game 002 gates passed (`validate`, `test` 25/25, `test:e2e` 12/12 root & subpath)
- Resume action: follow AGENTS.md and DEVELOPMENT_WORKFLOW.md starting at game 003 (tower-of-hanoi)

## State definitions
Catalog status values: pending, in_progress, blocked, complete. Complete means implementation, documentation and acceptance tests passed in this tree, not necessarily pushed or deployed. At most one in-progress or blocked game at a time. Counts and next ID must match GAME_CATALOG.md, and complete IDs must match games.json once the registry exists. Mark blocked only for a concrete unresolved blocker and include a resolution action. No implicit skips.

## Update policy
Update the current work checkpoint after meaningful stages locally. Update counts, current game and next action within every completion commit, together with catalog and DEVELOPMENT_LOG. Keep this file short; historical evidence belongs in per-game SPEC and DEVELOPMENT_LOG. Use ISO dates on actual log entries. Do not record speculative remote success or the hash of the commit containing this file. Derive remote state from Git on start/resume. Optional polished artwork never blocks a game.
