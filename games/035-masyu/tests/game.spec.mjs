import { test, expect } from '@playwright/test';

test.describe('Game 035: Masyu', () => {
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
    const card = page.locator('.game-card[data-game-id="035"]');
    await expect(card).toBeVisible();
    await card.locator('a.btn--primary').click();

    await expect(page.locator('#game-title')).toContainText(/Masyu|מאסיו/);
    // Easy 5x5 cell graph has 2 * 5 * 4 = 40 internal segments
    await expect(page.locator('.ms-edge-hit')).toHaveCount(40);

    await page.goto('./games/035-masyu/index.html');
    await expect(page.locator('.ms-edge-hit')).toHaveCount(40);

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
    expect(failedResponses).toEqual([]);
  });

  test('toggles line and cross tools, uses hint and undo, switches difficulty, and restarts', async ({ page }) => {
    await page.goto('./games/035-masyu/index.html');
    await page.locator('#difficulty-select').selectOption('easy');

    const edge = page.locator('.ms-edge-hit[data-type="h"][data-r="0"][data-c="0"]');
    await expect(edge).toHaveAttribute('data-val', '0');

    // Line tool draws LINE (1)
    await edge.dispatchEvent('click');
    await expect(edge).toHaveAttribute('data-val', '1');

    // Undo restores BLANK (0)
    await page.locator('#undo-btn').click();
    await expect(edge).toHaveAttribute('data-val', '0');

    // Cross tool marks CROSS (2)
    await page.locator('#tool-cross-btn').click();
    await edge.dispatchEvent('click');
    await expect(edge).toHaveAttribute('data-val', '2');

    // Hint increments counter
    await page.locator('#hint-btn').click();
    await expect(page.locator('#hints-val')).toHaveText('1');

    // Restart clears board and hints
    await page.locator('#restart-btn').click();
    await expect(page.locator('#hints-val')).toHaveText('0');
    await expect(edge).toHaveAttribute('data-val', '0');

    // Switch difficulty to medium (6x6 -> 2 * 6 * 5 = 60 segments)
    await page.locator('#difficulty-select').selectOption('medium');
    await expect(page.locator('.ms-edge-hit')).toHaveCount(60);
  });

  test('supports keyboard edge activation, Hebrew RTL with LTR board, mobile 375x667, and blocked storage', async ({ context }) => {
    const page = await context.newPage();
    await page.addInitScript(() => {
      Object.defineProperty(window, 'localStorage', {
        get() {
          throw new DOMException('Blocked', 'SecurityError');
        },
      });
    });

    await page.setViewportSize({ width: 375, height: 667 });
    await page.goto('./games/035-masyu/index.html');

    await page.locator('#lang-toggle').click();
    await expect(page.locator('html')).toHaveAttribute('lang', 'he');
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
    await expect(page.locator('#game-title')).toContainText('מאסיו');

    const boardDir = await page.locator('#ms-board-wrap').evaluate((el) => getComputedStyle(el).direction);
    expect(boardDir).toBe('ltr');

    const edge = page.locator('.ms-edge-hit[data-type="h"][data-r="0"][data-c="0"]');
    await edge.focus();
    await page.keyboard.press('Enter');
    await expect(edge).toHaveAttribute('data-val', '1');
    await page.keyboard.press('x');
    await expect(edge).toHaveAttribute('data-val', '2');

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
    );
    expect(overflow).toBe(false);
    await page.close();
  });
});
