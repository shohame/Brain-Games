import { test, expect } from '@playwright/test';

test.describe('Game 008: Gomoku', () => {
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
    const card = page.locator('.game-card[data-game-id="008"]');
    await expect(card).toBeVisible();
    await card.locator('a.btn--primary').click();

    await expect(page.locator('#game-title')).toContainText(/Gomoku|גומוקו/);
    await expect(page.locator('.gom-cell')).toHaveCount(225);

    await page.goto('./games/008-gomoku/index.html');
    await expect(page.locator('.gom-cell')).toHaveCount(225);

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
    expect(failedResponses).toEqual([]);
  });

  test('plays 5-in-a-row win in 2-player mode, rejects occupied cell, updates score, and restarts', async ({ page }) => {
    await page.goto('./games/008-gomoku/index.html');
    await page.locator('#mode-select').selectOption('local-two-player');
    await expect(page.locator('#difficulty-group')).toBeHidden();

    // Dark builds (7,5..9), Light plays (6,5..8)
    const moves = [
      [7, 5], [6, 5],
      [7, 6], [6, 6],
      [7, 7], [6, 7],
      [7, 8], [6, 8],
      [7, 9],
    ];
    for (const [r, c] of moves) {
      await page.locator(`[data-row="${r}"][data-col="${c}"]`).click();
    }

    await expect(page.locator('[data-row="7"][data-col="5"]')).toBeDisabled();
    await expect(page.locator('#game-status')).toHaveAttribute('data-game-status', 'won');
    await expect(page.locator('#score-b-val')).toHaveText('1');
    await expect(page.locator('.gom-stone--win')).toHaveCount(5);

    // Restart clears board
    await page.locator('#restart-btn').click();
    await expect(page.locator('.gom-cell[data-stone="B"]')).toHaveCount(0);
    await expect(page.locator('.gom-cell[data-stone="W"]')).toHaveCount(0);
  });

  test('vs computer makes legal AI move and immediate restart cancels pending AI move', async ({ page }) => {
    await page.goto('./games/008-gomoku/index.html');
    await page.locator('#mode-select').selectOption('computer');
    await page.locator('#difficulty-select').selectOption('medium');

    await page.locator('[data-row="7"][data-col="7"]').click();
    await expect(page.locator('[data-row="7"][data-col="7"]')).toHaveAttribute('data-stone', 'B');
    await expect(page.locator('.gom-cell[data-stone="W"]')).toHaveCount(1);

    // Restart, click center, immediately restart before AI timer fires
    await page.locator('#restart-btn').click();
    await page.locator('[data-row="7"][data-col="7"]').click();
    await page.locator('#restart-btn').click();

    await page.waitForTimeout(420);
    await expect(page.locator('.gom-cell[data-stone="B"]')).toHaveCount(0);
    await expect(page.locator('.gom-cell[data-stone="W"]')).toHaveCount(0);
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
    await page.goto('./games/008-gomoku/index.html');
    await page.locator('#mode-select').selectOption('local-two-player');

    await page.locator('#lang-toggle').click();
    await expect(page.locator('html')).toHaveAttribute('lang', 'he');
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
    await expect(page.locator('#game-title')).toContainText('גומוקו');

    const boardDir = await page.locator('#gom-board').evaluate((el) => getComputedStyle(el).direction);
    expect(boardDir).toBe('ltr');

    await page.locator('[data-row="7"][data-col="7"]').focus();
    await page.keyboard.press('ArrowRight');
    await expect(page.locator('[data-row="7"][data-col="8"]')).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.locator('[data-row="7"][data-col="8"]')).toHaveAttribute('data-stone', 'B');

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
    );
    expect(overflow).toBe(false);
    await page.close();
  });
});
