import { test, expect } from '@playwright/test';

test.describe('Game 043: Sokoban', () => {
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
    const card = page.locator('.game-card[data-game-id="043"]');
    await expect(card).toBeVisible();
    await card.locator('a.btn--primary').click();

    await expect(page.locator('#game-title')).toContainText(/Sokoban|סוקובן/);
    await expect(page.locator('.skn-cell[data-player="true"]')).toHaveCount(1);
    await expect(page.locator('.skn-cell[data-crate="true"]')).toHaveCount(2);

    await page.goto('./games/043-sokoban/index.html');
    await expect(page.locator('.skn-cell[data-player="true"]')).toHaveCount(1);

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
    expect(failedResponses).toEqual([]);
  });

  test('moves via D-pad, uses hint and undo, switches level and difficulty, and restarts', async ({ page }) => {
    await page.goto('./games/043-sokoban/index.html');
    await page.locator('#difficulty-select').selectOption('easy');
    await page.locator('#level-select').selectOption('0');

    // Move left via D-pad (pushes crate in easy-1 onto goal!)
    await page.locator('#skn-dpad [data-dir="L"]').click();
    await expect(page.locator('#moves-val')).toHaveText('1');
    await expect(page.locator('#pushes-val')).toHaveText('1');

    // Undo restores moves & pushes to 0
    await page.locator('#undo-btn').click();
    await expect(page.locator('#moves-val')).toHaveText('0');
    await expect(page.locator('#pushes-val')).toHaveText('0');

    // Hint makes an exact optimal step
    await page.locator('#hint-btn').click();
    await expect(page.locator('#moves-val')).toHaveText('1');

    // Restart resets level
    await page.locator('#restart-btn').click();
    await expect(page.locator('#moves-val')).toHaveText('0');

    // Switch difficulty to medium (3 crates)
    await page.locator('#difficulty-select').selectOption('medium');
    await expect(page.locator('.skn-cell[data-crate="true"]')).toHaveCount(3);
  });

  test('supports keyboard Arrow/WASD movement, Hebrew RTL with LTR board, mobile 375x667, and blocked storage', async ({ context }) => {
    const page = await context.newPage();
    await page.addInitScript(() => {
      Object.defineProperty(window, 'localStorage', {
        get() {
          throw new DOMException('Blocked', 'SecurityError');
        },
      });
    });

    await page.setViewportSize({ width: 375, height: 667 });
    await page.goto('./games/043-sokoban/index.html');

    await page.locator('#lang-toggle').click();
    await expect(page.locator('html')).toHaveAttribute('lang', 'he');
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
    await expect(page.locator('#game-title')).toContainText('סוקובן');

    const boardDir = await page.locator('#skn-board').evaluate((el) => getComputedStyle(el).direction);
    expect(boardDir).toBe('ltr');

    await page.keyboard.press('ArrowLeft');
    await expect(page.locator('#moves-val')).toHaveText('1');
    await page.keyboard.press('z');
    await expect(page.locator('#moves-val')).toHaveText('0');

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
    );
    expect(overflow).toBe(false);
    await page.close();
  });
});
