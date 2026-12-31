import { test, expect } from '@playwright/test';

test.describe('Game 011: Hex', () => {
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
    const card = page.locator('.game-card[data-game-id="011"]');
    await expect(card).toBeVisible();
    await card.locator('a.btn--primary').click();

    await expect(page.locator('#game-title')).toContainText(/Hex|הקס/);
    await expect(page.locator('.hex-cell')).toHaveCount(81); // 9x9 default

    await page.goto('./games/011-hex/index.html');
    await expect(page.locator('.hex-cell')).toHaveCount(81);

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
    expect(failedResponses).toEqual([]);
  });

  test('plays 7x7 Top-to-Bottom Red win in 2-player mode, updates score, switches size, and restarts', async ({ page }) => {
    await page.goto('./games/011-hex/index.html');
    await page.locator('#size-select').selectOption('7');
    await page.locator('#mode-select').selectOption('local-two-player');
    await expect(page.locator('#difficulty-group')).toBeHidden();
    await expect(page.locator('.hex-cell')).toHaveCount(49);

    for (let r = 0; r < 7; r += 1) {
      await page.locator(`[data-row="${r}"][data-col="3"]`).click();
      if (r < 6) {
        await page.locator(`[data-row="${r}"][data-col="0"]`).click();
      }
    }

    await expect(page.locator('#game-status')).toHaveAttribute('data-game-status', 'won');
    await expect(page.locator('#score-r-val')).toHaveText('1');
    await expect(page.locator('.hex-cell--win')).toHaveCount(7);
    await expect(page.locator('[data-row="6"][data-col="6"]')).toBeDisabled();

    // Restart clears stones
    await page.locator('#restart-btn').click();
    await expect(page.locator('.hex-cell[data-stone="R"]')).toHaveCount(0);
    await expect(page.locator('.hex-cell[data-stone="B"]')).toHaveCount(0);
  });

  test('vs computer makes legal AI move and immediate restart cancels pending AI move', async ({ page }) => {
    await page.goto('./games/011-hex/index.html');
    await page.locator('#size-select').selectOption('7');
    await page.locator('#mode-select').selectOption('computer');
    await page.locator('#difficulty-select').selectOption('medium');

    await page.locator('[data-row="3"][data-col="3"]').click();
    await expect(page.locator('[data-row="3"][data-col="3"]')).toHaveAttribute('data-stone', 'R');
    await expect(page.locator('.hex-cell[data-stone="B"]')).toHaveCount(1);

    // Restart, click center, immediately restart before AI timer fires
    await page.locator('#restart-btn').click();
    await page.locator('[data-row="3"][data-col="3"]').click();
    await page.locator('#restart-btn').click();

    await page.waitForTimeout(420);
    await expect(page.locator('.hex-cell[data-stone="R"]')).toHaveCount(0);
    await expect(page.locator('.hex-cell[data-stone="B"]')).toHaveCount(0);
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
    await page.goto('./games/011-hex/index.html');
    await page.locator('#size-select').selectOption('7');
    await page.locator('#mode-select').selectOption('local-two-player');

    await page.locator('#lang-toggle').click();
    await expect(page.locator('html')).toHaveAttribute('lang', 'he');
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
    await expect(page.locator('#game-title')).toContainText('הקס');

    const boardDir = await page.locator('.hex-board-shell').evaluate((el) => getComputedStyle(el).direction);
    expect(boardDir).toBe('ltr');

    await page.locator('[data-row="3"][data-col="3"]').focus();
    await page.keyboard.press('ArrowRight');
    await expect(page.locator('[data-row="3"][data-col="4"]')).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.locator('[data-row="3"][data-col="4"]')).toHaveAttribute('data-stone', 'R');

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
    );
    expect(overflow).toBe(false);
    await page.close();
  });
});
