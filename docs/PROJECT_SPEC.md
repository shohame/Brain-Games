# Project specification

## Purpose and scope
Deliver at least 100 genuinely playable classic thinking games, initially targeting 120 catalog entries with stable IDs. Related variants may be fun but must not inflate the distinct-game count; if a planned variant offers no materially different challenge, document that and propose a replacement using a new ID (never reuse an implemented ID). Do not recreate a named commercial game's assets, curated levels, exact UI or branding. Use original rules implementations and generic names.

Audience: casual players, families and educational settings. Reasoning, spatial puzzles, memory, strategy and mathematics. Static hosting such as GitHub Pages. No accounts, tracking, backend or required media service. No runtime AI/API dependencies.

## Planned repository layout
```text
AGENTS.md
README.md
CLAUDE.md
GEMINI.md
.github/copilot-instructions.md
.github/workflows/ci.yml
.github/workflows/pages.yml    # if Actions-based deployment is selected
docs/                         # all durable project decisions and progress
index.html                    # dynamic game catalog
games.json                    # runtime registry, complete games only
games/
  001-tic-tac-toe/
    index.html                # direct entry point
    game.css
    game.js                   # DOM/controller
    rules.js                  # pure rule engine
    i18n.js                   # game-local strings
    SPEC.md                   # full game contract and evidence
    tests/                    # pure rule and game-specific tests
shared/
  css/                        # tokens, layout, components, accessibility
  js/                         # site shell, settings, RNG, storage, game helpers
  i18n/                       # shared interface translations
assets/
  images/<id>-<slug>/         # optional reviewed media
  prompts/<id>-<slug>.md      # complete standalone image prompts
scripts/                      # local server and validation
tests/                        # shared browser/regression suites
package.json
package-lock.json
.gitignore
.nojekyll                    # only for branch-based static publishing if applicable
```
Use relative URLs that work at the project subpath as well as at a domain root. Use web-standard ES modules and native DOM/Canvas/SVG; no runtime build step. The application must operate without network resources after its own static files are served, not necessarily by opening file://. Avoid root-absolute paths and external fonts/CDNs. Any service worker must be an explicitly documented later feature.

## Modular game contract
Every game has its own HTML page, scoped styles and independent state. The page can be opened by direct link and uses the shared header, navigation, settings and design tokens. `games.json` is the canonical runtime registry, and `index.html` keeps a synced progressive-enhancement snapshot of completed games (updated via `npm run sync-index` and verified by `npm run validate`) so completed games are always visible and tryable right from `index.html` while `shared/js/catalog.js` enhances them with live search, filters, favorites, and localization. Prefer semantic DOM controls and accessible alternatives to drag/Canvas. Define logical coordinates independently of Hebrew text direction. Do not introduce cross-game mutable state. Shared helpers must have documented APIs and tests. Keep game-specific code in the game directory; do not duplicate shared components or refactor working games unnecessarily.

Game engine functions should be deterministic and independent of DOM, timers and storage: initialize state (with configuration/seed), list or validate actions, apply legal action and determine outcome. Specify each function's actual signature in SPEC.md, not a fake uniform interface for every mechanic. UI calls the engine; AI uses the same legal-action interface. Cancel outstanding timers/AI/animations on restart or navigation. Bound computation, use worker/chunking for costly algorithms where needed, and never freeze the UI. Generated puzzles must use a constructive or validated solvability method; promise uniqueness only if tested.

## Registry schema v1
`games.json` is a JSON array of complete records. Pending and interrupted games live in docs rather than the public registry. Every record contains:
```json
{
  "id": "001",
  "slug": "tic-tac-toe",
  "title": {"en": "Tic Tac Toe", "he": "איקס עיגול"},
  "description": {"en": "Align three symbols.", "he": "צרו רצף של שלושה סמלים."},
  "category": "Board strategy",
  "path": "games/001-tic-tac-toe/index.html",
  "status": "complete",
  "difficulty": ["easy", "medium", "hard"],
  "modes": ["local-two-player", "computer"],
  "thumbnail": "assets/images/001-tic-tac-toe/card.webp"
}
```
The example is a schema illustration, not an implemented entry. Omit optional thumbnail when unavailable; always provide functional, visually coherent card fallback. Require bilingual nonempty titles/descriptions, unique zero-padded IDs and slugs, known category, unique safe relative path matching directory, existing entry point and SPEC, at least one mode, and difficulty array (empty when not applicable). Allowed mode examples: solo, local-two-player, computer, local-multiplayer. Additional modes require a decision record. Preserve existing record IDs; test schema/path consistency against catalog and status. A completed entry is eligible for release; actual deployment success is separate.

## UX
Responsive home: searchable localized titles/descriptions, categories, favorites, theme selector, language switch. Consistent game shell: title, short localized rules, home, restart, status and terminal result; hint/undo, score/timer, difficulty or local multiplayer only where appropriate. Use real play modes, not decorative controls. Ensure keyboard and pointer/touch usability, clear focus, contrast, labels, reduced motion, high zoom and non-color-only meanings. Use `lang` and `dir` consistently; do not mirror game physics or board coordinate system by accident. Initial language based on browser language or user setting, with English fallback.

## Persistence
Use a shared safe storage wrapper; versioned keys `brain-games:v1:settings`, `brain-games:v1:favorites`, and `brain-games:v1:game:<id>`. Validate parsed JSON; ignore/migrate obsolete schemas as appropriate. Storage unavailable or malformed must not prevent play. No personal data or telemetry. Save settings, scores and progress where useful; do not silently reset another game's history.

## Bootstrap acceptance
Create actual site shell, empty registry, core shared modules, responsive bilingual layout, storage fallback, design tokens, development package/lockfile, server, validator, existing-regression suite, CI and deployment instructions. Pin dev dependencies with a compatible supported Node version and document exact setup. Provide commands on Windows/macOS/Linux without relying on shell-specific paths, and CI setup for Playwright. Confirm empty catalog is usable, project subpath works, static site has no required external resources, both languages and mobile layout work, validators and browser tests pass. Never create fake games to fill the homepage. Commit and push bootstrap separately. If deployment settings or remote permissions are unavailable, record the exact remaining setup.
