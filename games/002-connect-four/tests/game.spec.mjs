import { test, expect } from '@playwright/test';

test.describe('Game 002: Four in a Row', () => {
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
    const card = page.locator('.game-card[data-game-id="002"]');
    await expect(card).toBeVisible();
    await card.locator('a.btn--primary').click();

    await expect(page.locator('#game-title')).toContainText(/Four in a Row|ארבע בשורה/);
    await expect(page.locator('.c4-drop-btn')).toHaveCount(7);
    await expect(page.locator('.c4-cell')).toHaveCount(42);

    await page.goto('./games/002-connect-four/index.html');
    await expect(page.locator('.c4-cell')).toHaveCount(42);

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
    expect(failedResponses).toEqual([]);
  });

  test('supports gravity stacking, full column disabling, win detection, and restart', async ({ page }) => {
    await page.goto('./games/002-connect-four/index.html');
    await page.locator('#mode-select').selectOption('local-two-player');
    await expect(page.locator('#difficulty-group')).toBeHidden();

    // Fill column 0 completely (6 alternating discs -> no vertical 4)
    for (let i = 0; i < 6; i += 1) {
      await page.locator('.c4-drop-btn[data-col="0"]').click();
    }
    await expect(page.locator('.c4-cell[data-row="5"][data-col="0"]')).toHaveAttribute('data-mark', 'R');
    await expect(page.locator('.c4-cell[data-row="0"][data-col="0"]')).toHaveAttribute('data-mark', 'Y');
    await expect(page.locator('.c4-drop-btn[data-col="0"]')).toBeDisabled();

    // Restart and play horizontal win for Red (cols 1, 1, 2, 2, 3, 3, 4)
    await page.locator('#restart-btn').click();
    for (const col of [1, 1, 2, 2, 3, 3, 4]) {
      await page.locator(`.c4-drop-btn[data-col="${col}"]`).click();
    }
    await expect(page.locator('#game-status')).toHaveAttribute('data-game-status', 'won');
    await expect(page.locator('#score-r-val')).toHaveText('1');
    await expect(page.locator('.c4-cell--win')).toHaveCount(4);
    await expect(page.locator('.c4-drop-btn[data-col="5"]')).toBeDisabled();
  });

  test('vs computer makes legal AI move and restart cancels stale pending AI move', async ({ page }) => {
    await page.goto('./games/002-connect-four/index.html');
    await page.locator('#mode-select').selectOption('computer');
    await page.locator('#difficulty-select').selectOption('medium');

    await page.locator('.c4-drop-btn[data-col="3"]').click();
    await expect(page.locator('.c4-cell[data-row="5"][data-col="3"]')).toHaveAttribute('data-mark', 'R');
    await expect(page.locator('.c4-cell[data-mark="Y"]')).toHaveCount(1);

    // Trigger AI timer and immediately restart
    await page.locator('#restart-btn').click();
    await page.locator('.c4-drop-btn[data-col="2"]').click();
    await page.locator('#restart-btn').click();

    await page.waitForTimeout(450);
    await expect(page.locator('.c4-cell[data-mark="R"]')).toHaveCount(0);
    await expect(page.locator('.c4-cell[data-mark="Y"]')).toHaveCount(0);
  });

  test('supports keyboard controls, Hebrew RTL with LTR board, mobile viewport, and blocked storage', async ({ context }) => {
    const page = await context.newPage();
    await page.addInitScript(() => {
      Object.defineProperty(window, 'localStorage', {
        get() {
          throw new DOMException('Blocked', 'SecurityError');
        },
      });
    });

    await page.setViewportSize({ width: 375, height: 667 });
    await page.goto('./games/002-connect-four/index.html');
    await page.locator('#mode-select').selectOption('local-two-player');

    await page.locator('#lang-toggle').click();
    await expect(page.locator('html')).toHaveAttribute('lang', 'he');
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
    await expect(page.locator('#game-title')).toContainText('ארבע בשורה');

    const boardDir = await page.locator('.c4-board-wrap').evaluate((el) => getComputedStyle(el).direction);
    expect(boardDir).toBe('ltr');

    // Keyboard column navigation + Enter
    await page.locator('.c4-drop-btn[data-col="0"]').focus();
    await page.keyboard.press('ArrowRight');
    await expect(page.locator('.c4-drop-btn[data-col="1"]')).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.locator('.c4-cell[data-row="5"][data-col="1"]')).toHaveAttribute('data-mark', 'R');

    // Digit key drop
    await page.keyboard.press('4');
    await expect(page.locator('.c4-cell[data-row="5"][data-col="3"]')).toHaveAttribute('data-mark', 'Y');

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
    );
    expect(overflow).toBe(false);
    await page.close();
  });
});
