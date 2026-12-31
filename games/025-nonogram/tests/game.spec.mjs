import { test, expect } from '@playwright/test';

test.describe('Game 025: Nonogram', () => {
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
    const card = page.locator('.game-card[data-game-id="025"]');
    await expect(card).toBeVisible();
    await card.locator('a.btn--primary').click();

    await expect(page.locator('#game-title')).toContainText(/Nonogram|נונוגרם/);
    await expect(page.locator('.ng-cell')).toHaveCount(25);
    await expect(page.locator('.ng-row-clue')).toHaveCount(5);
    await expect(page.locator('.ng-col-clue')).toHaveCount(5);

    await page.goto('./games/025-nonogram/index.html');
    await expect(page.locator('.ng-cell')).toHaveCount(25);

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
    expect(failedResponses).toEqual([]);
  });

  test('toggles fill and cross tools, uses hint and undo, switches difficulty, and restarts', async ({ page }) => {
    await page.goto('./games/025-nonogram/index.html');
    await page.locator('#difficulty-select').selectOption('easy');

    const c00 = page.locator('.ng-cell[data-row="0"][data-col="0"]');
    await c00.click();
    await expect(c00).toHaveAttribute('data-cell-state', '1');

    // Switch to Cross tool and mark (0,1)
    await page.locator('#tool-cross-btn').click();
    const c01 = page.locator('.ng-cell[data-row="0"][data-col="1"]');
    await c01.click();
    await expect(c01).toHaveAttribute('data-cell-state', '2');

    // Undo clears (0,1)
    await page.locator('#undo-btn').click();
    await expect(c01).toHaveAttribute('data-cell-state', '0');

    // Hint increments hint counter
    await page.locator('#hint-btn').click();
    await expect(page.locator('#hints-val')).toHaveText('1');

    // Restart clears all shaded cells and hints
    await page.locator('#restart-btn').click();
    await expect(page.locator('#hints-val')).toHaveText('0');
    await expect(c00).toHaveAttribute('data-cell-state', '0');

    // Switch difficulty to medium (7x7 -> 49 cells)
    await page.locator('#difficulty-select').selectOption('medium');
    await expect(page.locator('.ng-cell')).toHaveCount(49);
  });

  test('supports keyboard navigation, Hebrew RTL with LTR board, mobile 375x667, and blocked storage', async ({ context }) => {
    const page = await context.newPage();
    await page.addInitScript(() => {
      Object.defineProperty(window, 'localStorage', {
        get() {
          throw new DOMException('Blocked', 'SecurityError');
        },
      });
    });

    await page.setViewportSize({ width: 375, height: 667 });
    await page.goto('./games/025-nonogram/index.html');

    await page.locator('#lang-toggle').click();
    await expect(page.locator('html')).toHaveAttribute('lang', 'he');
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
    await expect(page.locator('#game-title')).toContainText('נונוגרם');

    const boardDir = await page.locator('#ng-board-wrap').evaluate((el) => getComputedStyle(el).direction);
    expect(boardDir).toBe('ltr');

    // Focus (0,0), ArrowRight to (0,1), Enter fills, X crosses
    await page.locator('.ng-cell[data-row="0"][data-col="0"]').focus();
    await page.keyboard.press('ArrowRight');
    const c01 = page.locator('.ng-cell[data-row="0"][data-col="1"]');
    await expect(c01).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(c01).toHaveAttribute('data-cell-state', '1');
    await page.keyboard.press('x');
    await expect(c01).toHaveAttribute('data-cell-state', '2');

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
    );
    expect(overflow).toBe(false);
    await page.close();
  });
});
