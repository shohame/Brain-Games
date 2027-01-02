import { test, expect } from '@playwright/test';

test.describe('Game 041: Fifteen Puzzle', () => {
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
    const card = page.locator('.game-card[data-game-id="041"]');
    await expect(card).toBeVisible();
    await card.locator('a.btn--primary').click();

    await expect(page.locator('#game-title')).toContainText(/Fifteen Puzzle|חידת ה-15/);
    await expect(page.locator('.fp-tile')).toHaveCount(15);
    await expect(page.locator('.fp-blank')).toHaveCount(1);

    await page.goto('./games/041-fifteen-puzzle/index.html');
    await expect(page.locator('.fp-tile')).toHaveCount(15);

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
    expect(failedResponses).toEqual([]);
  });

  test('slides tiles, uses undo, hint, restart, and switches difficulty', async ({ page }) => {
    await page.goto('./games/041-fifteen-puzzle/index.html');
    await page.locator('#difficulty-select').selectOption('easy');

    // Click a movable tile -> moves increments
    const movable = page.locator('.fp-tile[data-movable="true"]').first();
    await movable.click();
    const movesAfterSlide = Number(await page.locator('#moves-val').textContent());
    expect(movesAfterSlide).toBeGreaterThanOrEqual(1);

    // Undo restores moves to 0
    await page.locator('#undo-btn').click();
    await expect(page.locator('#moves-val')).toHaveText('0');

    // Hint slides a tile and increments hint count
    await page.locator('#hint-btn').click();
    await expect(page.locator('#hints-val')).toHaveText('1');
    expect(Number(await page.locator('#moves-val').textContent())).toBeGreaterThanOrEqual(1);

    // Restart resets moves and hints
    await page.locator('#restart-btn').click();
    await expect(page.locator('#moves-val')).toHaveText('0');
    await expect(page.locator('#hints-val')).toHaveText('0');

    // Switch difficulty to hard -> still 15 tiles + 1 blank
    await page.locator('#difficulty-select').selectOption('hard');
    await expect(page.locator('.fp-tile')).toHaveCount(15);
    await expect(page.locator('#moves-val')).toHaveText('0');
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
    await page.goto('./games/041-fifteen-puzzle/index.html');

    await page.locator('#lang-toggle').click();
    await expect(page.locator('html')).toHaveAttribute('lang', 'he');
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
    await expect(page.locator('#game-title')).toContainText('חידת ה-15');

    const boardDir = await page.locator('#fp-board').evaluate((el) => getComputedStyle(el).direction);
    expect(boardDir).toBe('ltr');

    // Press all 4 arrows -> at least one direction is valid and increments moves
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
