import { test, expect } from '@playwright/test';

test.describe('Game 042: Eight Puzzle', () => {
  test('opens from homepage catalog and directly without console or network errors', async ({ page }) => {
    const consoleErrors = [];
    const pageErrors = [];
    const failedResponses = [];

    page.on('console', (m) => {
      if (m.type() === 'error') consoleErrors.push(m.text());
    });
    page.on('pageerror', (e) => pageErrors.push(String(e)));
    page.on('response', (res) => {
      if (res.status() >= 400 && !res.url().includes('/assets/images/')) {
        failedResponses.push(`${res.status()} ${res.url()}`);
      }
    });

    await page.goto('./');
    const card = page.locator('.game-card[data-game-id="042"]');
    await expect(card).toBeVisible();
    await card.locator('a.btn--primary').click();

    await expect(page.locator('#game-title')).toContainText(/Eight Puzzle|חידת ה-8/);
    await expect(page.locator('.ep-tile')).toHaveCount(8);
    await expect(page.locator('.ep-blank')).toHaveCount(1);

    await page.goto('./games/042-eight-puzzle/index.html');
    await expect(page.locator('.ep-tile')).toHaveCount(8);

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
    expect(failedResponses).toEqual([]);
  });

  test('displays optimal par, slides tiles, uses undo, optimal hint, restart, and switches difficulty', async ({ page }) => {
    await page.goto('./games/042-eight-puzzle/index.html');
    await page.locator('#difficulty-select').selectOption('easy');

    const easyPar = Number(await page.locator('#par-val').textContent());
    expect(easyPar).toBeGreaterThanOrEqual(6);
    expect(easyPar).toBeLessThanOrEqual(10);

    // Click a movable tile -> moves increments
    await page.locator('.ep-tile[data-movable="true"]').first().click();
    expect(Number(await page.locator('#moves-val').textContent())).toBeGreaterThanOrEqual(1);

    // Undo restores moves to 0
    await page.locator('#undo-btn').click();
    await expect(page.locator('#moves-val')).toHaveText('0');

    // Optimal hint slides a tile and increments hint count
    await page.locator('#hint-btn').click();
    await expect(page.locator('#hints-val')).toHaveText('1');
    await expect(page.locator('#moves-val')).toHaveText('1');

    // Restart resets moves and hints
    await page.locator('#restart-btn').click();
    await expect(page.locator('#moves-val')).toHaveText('0');
    await expect(page.locator('#hints-val')).toHaveText('0');

    // Switch difficulty to medium -> par in 12..17
    await page.locator('#difficulty-select').selectOption('medium');
    const medPar = Number(await page.locator('#par-val').textContent());
    expect(medPar).toBeGreaterThanOrEqual(12);
    expect(medPar).toBeLessThanOrEqual(17);
  });

  test('supports arrow-key sliding, Hebrew RTL with LTR board, mobile 375x667, and blocked storage', async ({ context }) => {
    const page = await context.newPage();
    await page.addInitScript(() => {
      Object.defineProperty(window, 'localStorage', {
        get() {
          throw new DOMException('Blocked', 'SecurityError');
        },
      });
    });

    await page.setViewportSize({ width: 375, height: 667 });
    await page.goto('./games/042-eight-puzzle/index.html');

    await page.locator('#lang-toggle').click();
    await expect(page.locator('html')).toHaveAttribute('lang', 'he');
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
    await expect(page.locator('#game-title')).toContainText('חידת ה-8');

    const boardDir = await page.locator('#ep-board').evaluate((el) => getComputedStyle(el).direction);
    expect(boardDir).toBe('ltr');

    for (const key of ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']) {
      await page.keyboard.press(key);
    }
    expect(Number(await page.locator('#moves-val').textContent())).toBeGreaterThanOrEqual(1);

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
    );
    expect(overflow).toBe(false);
    await page.close();
  });
});
