# Brain Games 100+ (AI Agent Agnostic)

A static bilingual arcade of 120 planned classic thinking games. The repository is the shared source of truth for sequential development across coding agents.

## Owner workflow

1. For a fresh repository, extract this package into the repository root, including the hidden `.github/` directory. Commit the specification to the intended branch and set up a writable Git remote/upstream (or explicitly authorize first push). For an existing repository use [the migration guide](docs/MIGRATION.md); never overwrite live progress with the blank seed documents.
2. Open the repository root in the coding agent of your choice, in a mode that can read/edit files, run tests and use Git. Use the same command on the first and every later session:

   `Continue the project.`

3. Let the agent implement games in order. It will bootstrap if needed, complete, test, document, commit and push each game before proceeding.
4. Stop the first agent before launching another. Prefer the same local checkout; on a different computer, clone or sync the verified project branch. Follow [handoff rules](docs/GIT_HANDOFF.md).
5. For a planned stop, say `Prepare a handoff and stop.` For a bounded run, say `Continue the project for the next 5 completed games, then stop.`

No special initialization prompt is required. If a tool does not discover repository instructions automatically, configure it to load AGENTS.md or use `Read AGENTS.md and continue the project.` once. A message is still necessary to initiate a run, and tool-specific authorizations or approvals may be necessary.

## Documentation

- [AGENTS.md](AGENTS.md): canonical agent policy.
- [PROJECT_SPEC](docs/PROJECT_SPEC.md): architecture, product requirements and stable interfaces.
- [GAME_CATALOG](docs/GAME_CATALOG.md): 120 planned titles, stable IDs, rule summaries and individual states.
- [PROJECT_STATUS](docs/PROJECT_STATUS.md): snapshot, current game and next action.
- [DEVELOPMENT_LOG](docs/DEVELOPMENT_LOG.md): chronological milestone records.
- [DEVELOPMENT_WORKFLOW](docs/DEVELOPMENT_WORKFLOW.md): execution loop and completion gates.
- [GIT_HANDOFF](docs/GIT_HANDOFF.md): safe sync, commits, push and interruptions.
- [GAME_TEMPLATE](docs/GAME_TEMPLATE.md), [TESTING](docs/TESTING.md), [ASSET_GUIDELINES](docs/ASSET_GUIDELINES.md): game contracts.
- [DECISIONS](docs/DECISIONS.md), [AGENT_COMPATIBILITY](docs/AGENT_COMPATIBILITY.md), [MIGRATION](docs/MIGRATION.md): cross-agent maintenance.

## Running the implemented project

The repository uses static HTML, CSS, and standard ES modules with no build step or backend required. Development tests and validation require Node.js `>= 20` (verified on Node `v22.13.1`, npm `11.0.0`, and `@playwright/test@1.52.0`).

```bash
# Install pinned dev dependencies
npm ci

# Install Chromium for browser E2E tests (one-time per machine)
npx playwright install chromium

# Start local static HTTP server (default: http://127.0.0.1:4173/)
npm run serve
# Optional subpath test (e.g. GitHub Pages project URL):
# node scripts/serve.mjs --host 127.0.0.1 --port 4173 --base-path /Brain-Games

# Validate registry, catalog/status consistency, paths, and static-only rules
npm run validate

# Run pure logic and shared utility unit tests (Node built-in test runner)
npm test

# Run Playwright browser E2E tests (automatically launches local server)
npm run test:e2e
```

GitHub Actions CI (`.github/workflows/ci.yml`) runs validation, unit tests, and E2E tests at both root and `/Brain-Games` subpath. GitHub Pages deployment (`.github/workflows/pages.yml`) is gated by tests; enable GitHub Pages with source **GitHub Actions** in repository settings to publish.

The project does not depend on Copilot, Antigravity or any other AI tool at runtime. Session length, tool availability, permissions and quota are controlled outside the project; a hard cutoff can interrupt the current game.
