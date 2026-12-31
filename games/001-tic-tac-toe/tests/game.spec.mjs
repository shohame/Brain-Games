import { test, expect } from '@playwright/test';

test.describe('Game 001: Tic Tac Toe', () => {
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
    const card = page.locator('.game-card[data-game-id="001"]');
    await expect(card).toBeVisible();
    await card.locator('a.btn--primary').click();

    await expect(page.locator('#game-title')).toContainText(/Tic Tac Toe|איקס עיגול/);
    await expect(page.locator('.ttt-cell')).toHaveCount(9);

    // Direct URL check
    await page.goto('./games/001-tic-tac-toe/index.html');
    await expect(page.locator('.ttt-cell')).toHaveCount(9);

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
    expect(failedResponses).toEqual([]);
  });

  test('supports local 2-player win, occupied square rejection, draw, and restart', async ({ page }) => {
    await page.goto('./games/001-tic-tac-toe/index.html');
    await page.locator('#mode-select').selectOption('local-two-player');
    await expect(page.locator('#difficulty-group')).toBeHidden();

    // X wins top row: 0, 3, 1, 4, 2
    await page.locator('[data-index="0"]').click();
    await expect(page.locator('[data-index="0"]')).toHaveAttribute('data-mark', 'X');
    await expect(page.locator('[data-index="0"]')).toBeDisabled();

    await page.locator('[data-index="3"]').click();
    await page.locator('[data-index="1"]').click();
    await page.locator('[data-index="4"]').click();
    await page.locator('[data-index="2"]').click();

    await expect(page.locator('#game-status')).toHaveAttribute('data-game-status', 'won');
    await expect(page.locator('#score-x-val')).toHaveText('1');
    await expect(page.locator('[data-index="5"]')).toBeDisabled();

    // Restart and play a draw: 0, 1, 2, 4, 3, 5, 7, 6, 8
    await page.locator('#restart-btn').click();
    await expect(page.locator('#game-status')).toHaveAttribute('data-game-status', 'playing');
    for (const idx of [0, 1, 2, 4, 3, 5, 7, 6, 8]) {
      await page.locator(`[data-index="${idx}"]`).click();
    }
    await expect(page.locator('#game-status')).toHaveAttribute('data-game-status', 'draw');
    await expect(page.locator('#score-draw-val')).toHaveText('1');
  });

  test('vs computer makes legal AI move and restart cancels stale pending AI move', async ({ page }) => {
    await page.goto('./games/001-tic-tac-toe/index.html');
    await page.locator('#mode-select').selectOption('computer');
    await page.locator('#difficulty-select').selectOption('hard');

    // Play a move and wait for AI reply
    await page.locator('[data-index="4"]').click();
    await expect(page.locator('[data-index="4"]')).toHaveAttribute('data-mark', 'X');
    await expect(page.locator('.ttt-cell[data-mark="O"]')).toHaveCount(1);

    // Restart immediately after clicking a cell so pending AI timer must be cancelled
    await page.locator('#restart-btn').click();
    await page.locator('[data-index="0"]').click();
    await page.locator('#restart-btn').click();

    // Wait past AI delay and confirm board stays completely empty (no stale O placed)
    await page.waitForTimeout(400);
    await expect(page.locator('.ttt-cell[data-mark="X"]')).toHaveCount(0);
    await expect(page.locator('.ttt-cell[data-mark="O"]')).toHaveCount(0);
  });

  test('supports keyboard navigation, Hebrew RTL with LTR board, mobile layout, and blocked storage', async ({ context }) => {
    const page = await context.newPage();
    await page.addInitScript(() => {
      Object.defineProperty(window, 'localStorage', {
        get() {
          throw new DOMException('Blocked', 'SecurityError');
        },
      });
    });

    await page.setViewportSize({ width: 375, height: 667 });
    await page.goto('./games/001-tic-tac-toe/index.html');
    await page.locator('#mode-select').selectOption('local-two-player');

    // Switch to Hebrew
    await page.locator('#lang-toggle').click();
    await expect(page.locator('html')).toHaveAttribute('lang', 'he');
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
    await expect(page.locator('#game-title')).toContainText('איקס עיגול');

    // Board keeps LTR coordinate system
    const boardDir = await page.locator('#ttt-board').evaluate((el) => getComputedStyle(el).direction);
    expect(boardDir).toBe('ltr');

    // Keyboard arrow navigation + Enter
    await page.locator('[data-index="0"]').focus();
    await page.keyboard.press('ArrowRight');
    await expect(page.locator('[data-index="1"]')).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.locator('[data-index="1"]')).toHaveAttribute('data-mark', 'X');

    // No horizontal overflow on mobile
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
    );
    expect(overflow).toBe(false);
    await page.close();
  });
});
