import { test, expect } from '@playwright/test';

function attachNetworkAndConsoleGuards(page, baseURL) {
  const consoleErrors = [];
  const pageErrors = [];
  const failedRequests = [];
  const externalRequests = [];
  const origin = new URL(baseURL).origin;

  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      consoleErrors.push(msg.text());
    }
  });
  page.on('pageerror', (err) => {
    pageErrors.push(String(err));
  });
  page.on('requestfailed', (req) => {
    failedRequests.push(`${req.url()} (${req.failure()?.errorText || 'failed'})`);
  });
  page.on('request', (req) => {
    const url = req.url();
    if (url.startsWith('http://') || url.startsWith('https://')) {
      if (new URL(url).origin !== origin) {
        externalRequests.push(url);
      }
    }
  });
  page.on('response', (res) => {
    if (res.status() >= 400 && !res.url().includes('/assets/images/')) {
      failedRequests.push(`${res.status()} ${res.url()}`);
    }
  });

  return { consoleErrors, pageErrors, failedRequests, externalRequests };
}

test.describe('Site shell and catalog', () => {
  test('loads cleanly without console errors or external requests', async ({ page, baseURL }) => {
    const guards = attachNetworkAndConsoleGuards(page, baseURL);

    await page.goto('./');
    await expect(page.locator('#hero-title')).toBeVisible();
    await expect(page.locator('#site-header')).toBeVisible();
    await expect(page.locator('#site-footer')).toBeVisible();

    const gamesRes = await page.request.get('./games.json');
    expect(gamesRes.ok()).toBeTruthy();
    const games = await gamesRes.json();

    if (games.length === 0) {
      await expect(page.locator('#catalog-empty')).toBeVisible();
      await expect(page.locator('#catalog-empty')).toContainText(/No games published yet|עדיין לא פורסמו משחקים/);
    } else {
      await expect(page.locator('.game-card')).toHaveCount(games.length);
    }

    expect(guards.consoleErrors).toEqual([]);
    expect(guards.pageErrors).toEqual([]);
    expect(guards.failedRequests).toEqual([]);
    expect(guards.externalRequests).toEqual([]);
  });

  test('switches between English (LTR) and Hebrew (RTL) and persists theme', async ({ page }) => {
    await page.goto('./');

    // Switch to Hebrew
    const langBtn = page.locator('#lang-toggle');
    const initialLang = await page.evaluate(() => document.documentElement.lang);
    if (initialLang === 'en') {
      await langBtn.click();
    }
    await expect(page.locator('html')).toHaveAttribute('lang', 'he');
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
    await expect(page.locator('#hero-title')).toContainText('משחקי חשיבה');

    // Switch theme to dark
    await page.locator('#theme-select').selectOption('dark');
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');

    // Reload and verify persistence
    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('lang', 'he');
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');

    // Switch back to English and high-contrast
    await page.locator('#lang-toggle').click();
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    await expect(page.locator('html')).toHaveAttribute('dir', 'ltr');
    await page.locator('#theme-select').selectOption('high-contrast');
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'high-contrast');
  });

  test('works cleanly on mobile viewport (375x667), reduced motion, and 200% zoom', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.setViewportSize({ width: 375, height: 667 });
    await page.goto('./');

    await expect(page.locator('#hero-title')).toBeVisible();
    await expect(page.locator('#search-input')).toBeVisible();

    const hasHorizontalOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
    );
    expect(hasHorizontalOverflow).toBe(false);

    // Simulate 200% zoom by halving viewport width to 640px (from 1280px)
    await page.setViewportSize({ width: 640, height: 400 });
    await expect(page.locator('#site-header')).toBeVisible();
    const zoomOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
    );
    expect(zoomOverflow).toBe(false);
  });

  test('handles malformed and blocked localStorage without breaking', async ({ context, page, baseURL }) => {
    const guards = attachNetworkAndConsoleGuards(page, baseURL);

    // First inject malformed JSON
    await page.addInitScript(() => {
      try {
        window.localStorage.setItem('brain-games:v1:settings', '{bad-json');
        window.localStorage.setItem('brain-games:v1:favorites', 'not-an-array');
      } catch {
        // ignore
      }
    });
    await page.goto('./');
    await expect(page.locator('#hero-title')).toBeVisible();
    await page.locator('#lang-toggle').click();
    await expect(page.locator('html')).toHaveAttribute('lang', 'he');

    // Now simulate blocked localStorage on a new page
    const blockedPage = await context.newPage();
    const blockedGuards = attachNetworkAndConsoleGuards(blockedPage, baseURL);
    await blockedPage.addInitScript(() => {
      Object.defineProperty(window, 'localStorage', {
        get() {
          throw new DOMException('Blocked', 'SecurityError');
        },
      });
    });
    await blockedPage.goto('./');
    await expect(blockedPage.locator('#hero-title')).toBeVisible();
    await blockedPage.locator('#theme-select').selectOption('dark');
    await expect(blockedPage.locator('html')).toHaveAttribute('data-theme', 'dark');

    expect(guards.pageErrors).toEqual([]);
    expect(blockedGuards.pageErrors).toEqual([]);
    await blockedPage.close();
  });
});
