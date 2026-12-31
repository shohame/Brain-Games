import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  isSafeRelativePath,
  parseCatalogMarkdown,
  parseProjectStatusMarkdown,
  validateRepository,
} from '../../scripts/validate.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..', '..');

describe('scripts/validate', () => {
  it('validates safe relative paths', () => {
    assert.equal(isSafeRelativePath('games/001-tic-tac-toe/index.html'), true);
    assert.equal(isSafeRelativePath('/games/001-tic-tac-toe/index.html'), false);
    assert.equal(isSafeRelativePath('../secret.txt'), false);
    assert.equal(isSafeRelativePath('C:\\windows\\system32'), false);
    assert.equal(isSafeRelativePath(''), false);
  });

  it('parses catalog rows and status fields', () => {
    const rows = parseCatalogMarkdown(`
| ID | Game | Slug | Category | Status | Rule intent |
|---|---|---|---|---|---|
| 001 | Tic Tac Toe | tic-tac-toe | Board strategy | pending | Three in a row |
`);
    assert.equal(rows.length, 1);
    assert.equal(rows[0].id, '001');
    assert.equal(rows[0].slug, 'tic-tac-toe');

    const status = parseProjectStatusMarkdown(`
- Catalog entries: 120
- Completed games: 0
- In-progress games: 0
- Blocked games: 0
- Pending games: 120
- Current game: none
`);
    assert.equal(status.catalogEntries, 120);
    assert.equal(status.pendingGames, 120);
    assert.equal(status.currentGame, 'none');
  });

  it('validates the live repository cleanly', async () => {
    const result = await validateRepository(ROOT_DIR);
    assert.equal(result.ok, true, `Validation errors: ${result.errors.join('; ')}`);
    assert.equal(result.summary.catalogTotal, 120);
  });
});
