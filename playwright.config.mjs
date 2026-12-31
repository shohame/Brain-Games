import { defineConfig } from '@playwright/test';

const PORT = Number(process.env.E2E_PORT || 4177);
const HOST = process.env.E2E_HOST || '127.0.0.1';
const BASE_PATH = process.env.E2E_BASE_PATH || '/';
const normalizedPrefix = BASE_PATH === '/' ? '' : BASE_PATH.replace(/\/$/, '');

export default defineConfig({
  testDir: '.',
  testMatch: ['tests/e2e/**/*.spec.mjs', 'games/*/tests/**/*.spec.mjs'],
  timeout: 30_000,
  expect: {
    timeout: 5_000,
  },
  fullyParallel: true,
  retries: process.env.CI ? 1 : 0,
  reporter: [['list']],
  use: {
    baseURL: `http://${HOST}:${PORT}${normalizedPrefix}/`,
    headless: true,
    viewport: { width: 1280, height: 800 },
    trace: 'retain-on-failure',
  },
  webServer: {
    command: `node scripts/serve.mjs --host ${HOST} --port ${PORT} --base-path ${BASE_PATH}`,
    url: `http://${HOST}:${PORT}${normalizedPrefix}/`,
    reuseExistingServer: !process.env.CI,
    timeout: 15_000,
  },
  projects: [
    {
      name: 'chromium',
      use: { browserName: 'chromium' },
    },
  ],
});
