import fs from 'node:fs/promises';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');

async function collectTestFiles(dir, results = []) {
  let entries;
  try {
    entries = await fs.readdir(dir, { withFileTypes: true });
  } catch {
    return results;
  }
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      await collectTestFiles(full, results);
    } else if (entry.isFile() && entry.name.endsWith('.test.mjs')) {
      results.push(full);
    }
  }
  return results;
}

async function main() {
  const testFiles = [];
  await collectTestFiles(path.join(ROOT_DIR, 'tests', 'shared'), testFiles);

  const gamesDir = path.join(ROOT_DIR, 'games');
  let gameEntries = [];
  try {
    gameEntries = await fs.readdir(gamesDir, { withFileTypes: true });
  } catch {
    gameEntries = [];
  }
  for (const entry of gameEntries) {
    if (entry.isDirectory()) {
      await collectTestFiles(path.join(gamesDir, entry.name, 'tests'), testFiles);
    }
  }

  testFiles.sort();

  if (testFiles.length === 0) {
    console.error('No unit test files (*.test.mjs) found.');
    process.exit(1);
  }

  const child = spawn(process.execPath, ['--test', ...testFiles], {
    cwd: ROOT_DIR,
    stdio: 'inherit',
  });

  child.on('exit', (code) => {
    process.exit(code ?? 1);
  });
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
