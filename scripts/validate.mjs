import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');

export const KNOWN_CATEGORIES = new Set([
  'Board strategy',
  'Logic grids',
  'Spatial puzzles',
  'Math and deduction',
  'Cards and memory',
  'Additional classics',
]);

export const ALLOWED_MODES = new Set([
  'solo',
  'local-two-player',
  'computer',
  'local-multiplayer',
]);

export const ALLOWED_CATALOG_STATUSES = new Set([
  'pending',
  'in_progress',
  'blocked',
  'complete',
]);

export function isSafeRelativePath(relPath) {
  if (typeof relPath !== 'string' || relPath.length === 0) return false;
  if (relPath.startsWith('/') || relPath.startsWith('\\') || /^[a-zA-Z]:/.test(relPath)) return false;
  if (relPath.includes('..') || relPath.includes('\\')) return false;
  return true;
}

export function parseCatalogMarkdown(markdown) {
  const entries = [];
  const lines = markdown.split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed.startsWith('|')) continue;
    const cells = trimmed.split('|').slice(1, -1).map((c) => c.trim());
    if (cells.length < 6) continue;
    if (!/^\d{3,}$/.test(cells[0])) continue;
    entries.push({
      id: cells[0],
      game: cells[1],
      slug: cells[2],
      category: cells[3],
      status: cells[4],
      ruleIntent: cells[5],
    });
  }
  return entries;
}

export function parseProjectStatusMarkdown(markdown) {
  const getField = (label) => {
    const regex = new RegExp(`^-\\s*${label}:\\s*(.+)$`, 'im');
    const match = markdown.match(regex);
    return match ? match[1].trim() : null;
  };
  return {
    catalogEntries: Number(getField('Catalog entries')),
    completedGames: Number(getField('Completed games')),
    inProgressGames: Number(getField('In-progress games')),
    blockedGames: Number(getField('Blocked games')),
    pendingGames: Number(getField('Pending games')),
    currentGame: getField('Current game'),
    bootstrap: getField('Bootstrap'),
  };
}

async function fileExists(fullPath) {
  try {
    await fs.access(fullPath);
    return true;
  } catch {
    return false;
  }
}

async function collectFiles(dir, extensions, results = []) {
  let entries;
  try {
    entries = await fs.readdir(dir, { withFileTypes: true });
  } catch {
    return results;
  }
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      await collectFiles(full, extensions, results);
    } else if (entry.isFile() && extensions.includes(path.extname(entry.name).toLowerCase())) {
      results.push(full);
    }
  }
  return results;
}

export async function validateRepository(rootDir = ROOT_DIR) {
  const errors = [];
  const warnings = [];

  // 1. Check core files exist
  const requiredCoreFiles = [
    'index.html',
    'games.json',
    'docs/GAME_CATALOG.md',
    'docs/PROJECT_STATUS.md',
    'docs/DEVELOPMENT_LOG.md',
    'shared/css/tokens.css',
    'shared/css/base.css',
    'shared/js/storage.js',
    'shared/js/i18n.js',
  ];
  for (const rel of requiredCoreFiles) {
    if (!(await fileExists(path.join(rootDir, rel)))) {
      errors.push(`Missing required file: ${rel}`);
    }
  }

  // 2. Parse catalog
  let catalogEntries = [];
  const catalogById = new Map();
  const catalogSlugs = new Set();
  try {
    const catalogRaw = await fs.readFile(path.join(rootDir, 'docs/GAME_CATALOG.md'), 'utf8');
    catalogEntries = parseCatalogMarkdown(catalogRaw);
    if (catalogEntries.length === 0) {
      errors.push('docs/GAME_CATALOG.md contains no parsed game rows.');
    }
    let activeNonPendingCount = 0;
    for (const entry of catalogEntries) {
      if (catalogById.has(entry.id)) {
        errors.push(`Duplicate ID in GAME_CATALOG.md: ${entry.id}`);
      }
      catalogById.set(entry.id, entry);
      if (catalogSlugs.has(entry.slug)) {
        errors.push(`Duplicate slug in GAME_CATALOG.md: ${entry.slug}`);
      }
      catalogSlugs.add(entry.slug);
      if (!KNOWN_CATEGORIES.has(entry.category)) {
        errors.push(`Unknown category in GAME_CATALOG.md for ${entry.id}: ${entry.category}`);
      }
      if (!ALLOWED_CATALOG_STATUSES.has(entry.status)) {
        errors.push(`Invalid status in GAME_CATALOG.md for ${entry.id}: ${entry.status}`);
      }
      if (entry.status === 'in_progress' || entry.status === 'blocked') {
        activeNonPendingCount += 1;
      }
    }
    if (activeNonPendingCount > 1) {
      errors.push(`At most one in_progress or blocked game is allowed; found ${activeNonPendingCount}.`);
    }
  } catch (err) {
    errors.push(`Failed reading docs/GAME_CATALOG.md: ${err.message}`);
  }

  // 3. Parse games.json
  let registry = [];
  const registryIds = new Set();
  const registrySlugs = new Set();
  const registryPaths = new Set();
  try {
    const raw = await fs.readFile(path.join(rootDir, 'games.json'), 'utf8');
    registry = JSON.parse(raw);
    if (!Array.isArray(registry)) {
      errors.push('games.json must be a JSON array.');
      registry = [];
    }
  } catch (err) {
    errors.push(`Failed parsing games.json: ${err.message}`);
  }

  for (let i = 0; i < registry.length; i += 1) {
    const rec = registry[i];
    const prefix = `games.json[${i}] (${rec?.id || 'unknown'})`;
    if (!rec || typeof rec !== 'object') {
      errors.push(`${prefix}: record must be an object.`);
      continue;
    }
    if (typeof rec.id !== 'string' || !/^\d{3,}$/.test(rec.id)) {
      errors.push(`${prefix}: id must be a zero-padded numeric string (e.g., "001").`);
    } else if (registryIds.has(rec.id)) {
      errors.push(`${prefix}: duplicate id ${rec.id}.`);
    } else {
      registryIds.add(rec.id);
    }

    if (typeof rec.slug !== 'string' || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(rec.slug)) {
      errors.push(`${prefix}: invalid slug "${rec.slug}".`);
    } else if (registrySlugs.has(rec.slug)) {
      errors.push(`${prefix}: duplicate slug "${rec.slug}".`);
    } else {
      registrySlugs.add(rec.slug);
    }

    for (const field of ['title', 'description']) {
      if (
        !rec[field] ||
        typeof rec[field].en !== 'string' ||
        rec[field].en.trim().length === 0 ||
        typeof rec[field].he !== 'string' ||
        rec[field].he.trim().length === 0
      ) {
        errors.push(`${prefix}: ${field} must have non-empty "en" and "he" strings.`);
      }
    }

    if (!KNOWN_CATEGORIES.has(rec.category)) {
      errors.push(`${prefix}: unknown category "${rec.category}".`);
    }

    if (rec.status !== 'complete') {
      errors.push(`${prefix}: only "complete" games may appear in games.json (got "${rec.status}").`);
    }

    const expectedPath = `games/${rec.id}-${rec.slug}/index.html`;
    if (!isSafeRelativePath(rec.path) || rec.path !== expectedPath) {
      errors.push(`${prefix}: path must be "${expectedPath}", got "${rec.path}".`);
    } else if (registryPaths.has(rec.path)) {
      errors.push(`${prefix}: duplicate path "${rec.path}".`);
    } else {
      registryPaths.add(rec.path);
    }

    if (!Array.isArray(rec.modes) || rec.modes.length === 0) {
      errors.push(`${prefix}: modes must be a non-empty array.`);
    } else {
      for (const mode of rec.modes) {
        if (!ALLOWED_MODES.has(mode)) {
          errors.push(`${prefix}: disallowed mode "${mode}".`);
        }
      }
    }

    if (!Array.isArray(rec.difficulty)) {
      errors.push(`${prefix}: difficulty must be an array.`);
    }

    if (rec.thumbnail !== undefined) {
      if (!isSafeRelativePath(rec.thumbnail)) {
        errors.push(`${prefix}: thumbnail must be a safe relative path.`);
      } else if (!(await fileExists(path.join(rootDir, rec.thumbnail)))) {
        errors.push(`${prefix}: thumbnail file does not exist: ${rec.thumbnail}`);
      }
    }

    // Required game files
    const gameDirRel = `games/${rec.id}-${rec.slug}`;
    for (const reqFile of ['index.html', 'SPEC.md', 'rules.js', 'game.js', 'i18n.js']) {
      if (!(await fileExists(path.join(rootDir, gameDirRel, reqFile)))) {
        errors.push(`${prefix}: missing required game file ${gameDirRel}/${reqFile}`);
      }
    }
    const testsDir = path.join(rootDir, gameDirRel, 'tests');
    const unitTests = await collectFiles(testsDir, ['.mjs']);
    if (!unitTests.some((f) => f.endsWith('.test.mjs'))) {
      errors.push(`${prefix}: missing unit test (*.test.mjs) in ${gameDirRel}/tests/`);
    }

    // Catalog cross-check
    const cat = catalogById.get(rec.id);
    if (!cat) {
      errors.push(`${prefix}: id ${rec.id} not found in docs/GAME_CATALOG.md.`);
    } else {
      if (cat.slug !== rec.slug) {
        errors.push(`${prefix}: slug mismatch with GAME_CATALOG.md (${rec.slug} vs ${cat.slug}).`);
      }
      if (cat.category !== rec.category) {
        errors.push(`${prefix}: category mismatch with GAME_CATALOG.md (${rec.category} vs ${cat.category}).`);
      }
      if (cat.status !== 'complete') {
        errors.push(`${prefix}: catalog status is "${cat.status}", expected "complete".`);
      }
    }
  }

  // Ensure every complete catalog entry is in games.json
  const catalogCounts = {
    total: catalogEntries.length,
    complete: 0,
    in_progress: 0,
    blocked: 0,
    pending: 0,
  };
  for (const cat of catalogEntries) {
    if (cat.status in catalogCounts) catalogCounts[cat.status] += 1;
    if (cat.status === 'complete' && !registryIds.has(cat.id)) {
      errors.push(`GAME_CATALOG.md marks ${cat.id} (${cat.slug}) complete, but it is missing from games.json.`);
    }
  }

  // 4. Cross-check PROJECT_STATUS.md
  try {
    const statusRaw = await fs.readFile(path.join(rootDir, 'docs/PROJECT_STATUS.md'), 'utf8');
    const status = parseProjectStatusMarkdown(statusRaw);
    if (status.catalogEntries !== catalogCounts.total) {
      errors.push(`PROJECT_STATUS.md Catalog entries (${status.catalogEntries}) != GAME_CATALOG.md (${catalogCounts.total}).`);
    }
    if (status.completedGames !== catalogCounts.complete) {
      errors.push(`PROJECT_STATUS.md Completed games (${status.completedGames}) != GAME_CATALOG.md (${catalogCounts.complete}).`);
    }
    if (status.inProgressGames !== catalogCounts.in_progress) {
      errors.push(`PROJECT_STATUS.md In-progress games (${status.inProgressGames}) != GAME_CATALOG.md (${catalogCounts.in_progress}).`);
    }
    if (status.blockedGames !== catalogCounts.blocked) {
      errors.push(`PROJECT_STATUS.md Blocked games (${status.blockedGames}) != GAME_CATALOG.md (${catalogCounts.blocked}).`);
    }
    if (status.pendingGames !== catalogCounts.pending) {
      errors.push(`PROJECT_STATUS.md Pending games (${status.pendingGames}) != GAME_CATALOG.md (${catalogCounts.pending}).`);
    }
    if (registry.length !== catalogCounts.complete) {
      errors.push(`games.json count (${registry.length}) != complete catalog count (${catalogCounts.complete}).`);
    }
  } catch (err) {
    errors.push(`Failed reading docs/PROJECT_STATUS.md: ${err.message}`);
  }

  // 4b. Verify index.html static catalog snapshot includes every complete game in games.json
  try {
    const indexHtml = await fs.readFile(path.join(rootDir, 'index.html'), 'utf8');
    const startMarker = '<!-- GAMES_CATALOG_START -->';
    const endMarker = '<!-- GAMES_CATALOG_END -->';
    const sIdx = indexHtml.indexOf(startMarker);
    const eIdx = indexHtml.indexOf(endMarker);
    if (sIdx === -1 || eIdx === -1 || eIdx < sIdx) {
      errors.push('index.html is missing GAMES_CATALOG_START / GAMES_CATALOG_END markers.');
    } else {
      const catalogSlice = indexHtml.slice(sIdx, eIdx);
      for (const rec of registry) {
        const expectedHref = `href="./${rec.path}"`;
        if (!catalogSlice.includes(expectedHref)) {
          errors.push(
            `index.html static catalog is missing link ${expectedHref} for game ${rec.id} (${rec.slug}). Run "npm run sync-index".`,
          );
        }
      }
      // Ensure no stale/incomplete game links remain in index.html static snapshot
      const hrefMatches = [...catalogSlice.matchAll(/href="\.\/(games\/[^"]+)"/g)].map((m) => m[1]);
      for (const foundPath of hrefMatches) {
        if (!registryPaths.has(foundPath)) {
          errors.push(
            `index.html static catalog contains link to "${foundPath}" which is not a complete game in games.json. Run "npm run sync-index".`,
          );
        }
      }
    }
  } catch (err) {
    errors.push(`Failed reading index.html: ${err.message}`);
  }

  // 5. Check static assets have no external CDNs/fonts or root-absolute paths
  const filesToScan = [];
  if (await fileExists(path.join(rootDir, 'index.html'))) {
    filesToScan.push(path.join(rootDir, 'index.html'));
  }
  await collectFiles(path.join(rootDir, 'shared'), ['.html', '.css', '.js'], filesToScan);
  await collectFiles(path.join(rootDir, 'games'), ['.html', '.css', '.js'], filesToScan);

  const externalResourcePattern = /(?:src|href)\s*=\s*["']https?:\/\/|@import\s+url\(\s*["']?https?:\/\//i;
  const rootAbsolutePattern = /(?:src|href)\s*=\s*["']\/(?!\/)/i;

  for (const filePath of filesToScan) {
    const content = await fs.readFile(filePath, 'utf8');
    const rel = path.relative(rootDir, filePath).replace(/\\/g, '/');
    if (externalResourcePattern.test(content)) {
      errors.push(`External network resource reference found in ${rel}`);
    }
    if (rootAbsolutePattern.test(content)) {
      errors.push(`Root-absolute path reference found in ${rel} (use relative paths for subpath hosting)`);
    }
  }

  return {
    ok: errors.length === 0,
    errors,
    warnings,
    summary: {
      catalogTotal: catalogCounts.total,
      complete: catalogCounts.complete,
      inProgress: catalogCounts.in_progress,
      blocked: catalogCounts.blocked,
      pending: catalogCounts.pending,
      registryCount: registry.length,
    },
  };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const result = await validateRepository(ROOT_DIR);
  if (result.warnings.length > 0) {
    for (const w of result.warnings) console.warn(`WARN: ${w}`);
  }
  if (!result.ok) {
    console.error('Validation FAILED:');
    for (const err of result.errors) console.error(`  - ${err}`);
    process.exit(1);
  }
  console.log(
    `Validation PASSED: ${result.summary.complete}/${result.summary.catalogTotal} complete, ` +
      `${result.summary.inProgress} in_progress, ${result.summary.blocked} blocked, ` +
      `${result.summary.pending} pending (registry: ${result.summary.registryCount}).`,
  );
}
