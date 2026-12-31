import { test, expect } from '@playwright/test';

test.describe('Game 034: Star Battle', () => {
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
    const card = page.locator('.game-card[data-game-id="034"]');
    await expect(card).toBeVisible();
    await card.locator('a.btn--primary').click();

    await expect(page.locator('#game-title')).toContainText(/Star Battle|קרב כוכבים/);
    await expect(page.locator('.sb-cell')).toHaveCount(25);

    await page.goto('./games/034-star-battle/index.html');
    await expect(page.locator('.sb-cell')).toHaveCount(25);

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
    expect(failedResponses).toEqual([]);
  });

  test('toggles star and cross tools, uses hint and undo, switches difficulty, and restarts', async ({ page }) => {
    await page.goto('./games/034-star-battle/index.html');
    await page.locator('#difficulty-select').selectOption('easy');

    const cell = page.locator('.sb-cell[data-row="0"][data-col="0"]');

    // Place star (1)
    await cell.click();
    await expect(cell).toHaveAttribute('data-mark', '1');

    // Undo restores empty (0)
    await page.locator('#undo-btn').click();
    await expect(cell).toHaveAttribute('data-mark', '0');

    // Cross tool marks no-star (2)
    await page.locator('#tool-cross-btn').click();
    await cell.click();
    await expect(cell).toHaveAttribute('data-mark', '2');

    // Hint increments counter
    await page.locator('#hint-btn').click();
    await expect(page.locator('#hints-val')).toHaveText('1');

    // Restart clears board and hints
    await page.locator('#restart-btn').click();
    await expect(page.locator('#hints-val')).toHaveText('0');
    await expect(cell).toHaveAttribute('data-mark', '0');

    // Switch difficulty to hard (8x8 -> 64 cells, 2 stars per group)
    await page.locator('#difficulty-select').selectOption('hard');
    await expect(page.locator('.sb-cell')).toHaveCount(64);
  });

  test('supports keyboard input, Hebrew RTL with LTR board, mobile 375x667, and blocked storage', async ({ context }) => {
    const page = await context.newPage();
    await page.addInitScript(() => {
      Object.defineProperty(window, 'localStorage', {
        get() {
          throw new DOMException('Blocked', 'SecurityError');
        },
      });
    });

    await page.setViewportSize({ width: 375, height: 667 });
    await page.goto('./games/034-star-battle/index.html');

    await page.locator('#lang-toggle').click();
    await expect(page.locator('html')).toHaveAttribute('lang', 'he');
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
    await expect(page.locator('#game-title')).toContainText('קרב כוכבים');

    const boardDir = await page.locator('#sb-board').evaluate((el) => getComputedStyle(el).direction);
    expect(boardDir).toBe('ltr');

    const cell = page.locator('.sb-cell[data-row="0"][data-col="0"]');
    await cell.focus();
    await page.keyboard.press('Enter');
    await expect(cell).toHaveAttribute('data-mark', '1');
    await page.keyboard.press('x');
    await expect(cell).toHaveAttribute('data-mark', '2');

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
    );
    expect(overflow).toBe(false);
    await page.close();
  });
});
