import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');

const START_MARKER = '<!-- GAMES_CATALOG_START -->';
const END_MARKER = '<!-- GAMES_CATALOG_END -->';

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function renderStaticGameCards(games) {
  const complete = games.filter((g) => g && g.status === 'complete');
  if (complete.length === 0) {
    return '';
  }

  return complete
    .map((game) => {
      const titleEn = escapeHtml(game.title?.en || game.slug);
      const titleHe = escapeHtml(game.title?.he || '');
      const descEn = escapeHtml(game.description?.en || '');
      const category = escapeHtml(game.category || '');
      const href = escapeHtml(`./${game.path}`);
      const id = escapeHtml(game.id);
      return [
        `        <article class="game-card" data-game-id="${id}">`,
        `          <div class="game-card__body">`,
        `            <div class="game-card__badges">`,
        `              <span class="badge">${category}</span>`,
        `              <span class="badge">#${id}</span>`,
        `            </div>`,
        `            <h2 class="game-card__title">${titleEn}${titleHe ? ` · ${titleHe}` : ''}</h2>`,
        `            <p class="game-card__desc">${descEn}</p>`,
        `            <div class="game-card__footer">`,
        `              <a class="btn btn--primary" href="${href}">Play</a>`,
        `            </div>`,
        `          </div>`,
        `        </article>`,
      ].join('\n');
    })
    .join('\n');
}

export async function syncIndexHtml(rootDir = ROOT_DIR) {
  const registryPath = path.join(rootDir, 'games.json');
  const indexPath = path.join(rootDir, 'index.html');

  const registry = JSON.parse(await fs.readFile(registryPath, 'utf8'));
  const complete = Array.isArray(registry)
    ? registry.filter((g) => g && g.status === 'complete')
    : [];

  let html = await fs.readFile(indexPath, 'utf8');
  const startIdx = html.indexOf(START_MARKER);
  const endIdx = html.indexOf(END_MARKER);
  if (startIdx === -1 || endIdx === -1 || endIdx < startIdx) {
    throw new Error(`Missing ${START_MARKER} / ${END_MARKER} markers in index.html`);
  }

  const cardsHtml = renderStaticGameCards(complete);
  const replacement = cardsHtml
    ? `${START_MARKER}\n${cardsHtml}\n        ${END_MARKER}`
    : `${START_MARKER}\n        ${END_MARKER}`;

  html = html.slice(0, startIdx) + replacement + html.slice(endIdx + END_MARKER.length);

  // Keep initial hidden attributes aligned with whether games exist
  if (complete.length > 0) {
    html = html.replace(
      /(<section\s+id="games-grid"[^>]*?)\s+hidden(\s*>)/,
      '$1$2',
    );
    html = html.replace(
      /(<section\s+id="catalog-empty"[^>]*?)(?!\s+hidden)(\s*>)/,
      (match, before, after) => (before.includes('hidden') ? match : `${before}\n        hidden${after}`),
    );
  } else {
    html = html.replace(
      /(<section\s+id="games-grid"[^>]*?)(?!\s+hidden)(\s*>)/,
      (match, before, after) => (before.includes('hidden') ? match : `${before}\n        hidden${after}`),
    );
    html = html.replace(
      /(<section\s+id="catalog-empty"[^>]*?)\s+hidden(\s*>)/,
      '$1$2',
    );
  }

  await fs.writeFile(indexPath, html, 'utf8');
  return complete.length;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const count = await syncIndexHtml(ROOT_DIR);
  console.log(`Synced index.html static catalog snapshot with ${count} complete game(s).`);
}
