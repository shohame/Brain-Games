import { test, expect } from '@playwright/test';

test.describe('Game 026: Hitori', () => {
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
    const card = page.locator('.game-card[data-game-id="026"]');
    await expect(card).toBeVisible();
    await card.locator('a.btn--primary').click();

    await expect(page.locator('#game-title')).toContainText(/Hitori|היטורי/);
    await expect(page.locator('.ht-cell')).toHaveCount(25);

    await page.goto('./games/026-hitori/index.html');
    await expect(page.locator('.ht-cell')).toHaveCount(25);

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
    expect(failedResponses).toEqual([]);
  });

  test('toggles shade and circle tools, flags adjacent blacks, uses hint & undo, switches difficulty, and restarts', async ({ page }) => {
    await page.goto('./games/026-hitori/index.html');
    await page.locator('#difficulty-select').selectOption('easy');

    const c00 = page.locator('.ht-cell[data-row="0"][data-col="0"]');
    const c01 = page.locator('.ht-cell[data-row="0"][data-col="1"]');

    // Shade two adjacent cells -> adjacency rule badge turns bad
    await c00.click();
    await c01.click();
    await expect(c00).toHaveAttribute('data-mark', '1');
    await expect(page.locator('#rule-adj')).toHaveClass(/ht-rule-badge--bad/);

    // Undo clears (0,1) -> adjacency rule badge turns ok
    await page.locator('#undo-btn').click();
    await expect(c01).toHaveAttribute('data-mark', '0');
    await expect(page.locator('#rule-adj')).toHaveClass(/ht-rule-badge--ok/);

    // Circle tool marks (0,1) as circled white (mark = 2)
    await page.locator('#tool-circle-btn').click();
    await c01.click();
    await expect(c01).toHaveAttribute('data-mark', '2');

    // Hint increments counter
    await page.locator('#hint-btn').click();
    await expect(page.locator('#hints-val')).toHaveText('1');

    // Restart clears all marks and hints
    await page.locator('#restart-btn').click();
    await expect(page.locator('#hints-val')).toHaveText('0');
    await expect(c00).toHaveAttribute('data-mark', '0');

    // Switch difficulty to medium (6x6 -> 36 cells)
    await page.locator('#difficulty-select').selectOption('medium');
    await expect(page.locator('.ht-cell')).toHaveCount(36);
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
    await page.goto('./games/026-hitori/index.html');

    await page.locator('#lang-toggle').click();
    await expect(page.locator('html')).toHaveAttribute('lang', 'he');
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
    await expect(page.locator('#game-title')).toContainText('היטורי');

    const boardDir = await page.locator('#ht-board').evaluate((el) => getComputedStyle(el).direction);
    expect(boardDir).toBe('ltr');

    await page.locator('.ht-cell[data-row="0"][data-col="0"]').focus();
    await page.keyboard.press('ArrowRight');
    const c01 = page.locator('.ht-cell[data-row="0"][data-col="1"]');
    await expect(c01).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(c01).toHaveAttribute('data-mark', '1');
    await page.keyboard.press('c');
    await expect(c01).toHaveAttribute('data-mark', '2');

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
    );
    expect(overflow).toBe(false);
    await page.close();
  });
});
