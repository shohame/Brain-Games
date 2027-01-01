import { test, expect } from '@playwright/test';

test.describe('Game 036: Shikaku', () => {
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
    const card = page.locator('.game-card[data-game-id="036"]');
    await expect(card).toBeVisible();
    await card.locator('a.btn--primary').click();

    await expect(page.locator('#game-title')).toContainText(/Shikaku|שיקאקו/);
    await expect(page.locator('.sh-cell')).toHaveCount(25);

    await page.goto('./games/036-shikaku/index.html');
    await expect(page.locator('.sh-cell')).toHaveCount(25);

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
    expect(failedResponses).toEqual([]);
  });

  test('draws via two corners, erases, uses hint and undo, switches difficulty, and restarts', async ({ page }) => {
    await page.goto('./games/036-shikaku/index.html');
    await page.locator('#difficulty-select').selectOption('easy');

    const a = page.locator('.sh-cell[data-row="0"][data-col="0"]');
    const b = page.locator('.sh-cell[data-row="1"][data-col="1"]');

    // Two-corner click draws a 2x2 rectangle
    await a.click();
    await b.click();
    await expect(a).not.toHaveAttribute('data-rect', '-1');
    await expect(b).not.toHaveAttribute('data-rect', '-1');
    await expect(page.locator('#covered-badge')).toContainText('4/25');

    // Undo removes it
    await page.locator('#undo-btn').click();
    await expect(a).toHaveAttribute('data-rect', '-1');

    // Redraw, then erase with the Erase tool
    await a.click();
    await b.click();
    await expect(a).not.toHaveAttribute('data-rect', '-1');
    await page.locator('#tool-erase-btn').click();
    await a.click();
    await expect(a).toHaveAttribute('data-rect', '-1');

    // Hint places a solution rectangle
    await page.locator('#hint-btn').click();
    await expect(page.locator('#hints-val')).toHaveText('1');

    // Restart clears everything
    await page.locator('#restart-btn').click();
    await expect(page.locator('#hints-val')).toHaveText('0');
    await expect(page.locator('#covered-badge')).toContainText('0/25');

    // Switch difficulty to medium (7x7 -> 49 cells)
    await page.locator('#difficulty-select').selectOption('medium');
    await expect(page.locator('.sh-cell')).toHaveCount(49);
  });

  test('supports keyboard corner selection, Hebrew RTL with LTR board, mobile 375x667, and blocked storage', async ({ context }) => {
    const page = await context.newPage();
    await page.addInitScript(() => {
      Object.defineProperty(window, 'localStorage', {
        get() {
          throw new DOMException('Blocked', 'SecurityError');
        },
      });
    });

    await page.setViewportSize({ width: 375, height: 667 });
    await page.goto('./games/036-shikaku/index.html');

    await page.locator('#lang-toggle').click();
    await expect(page.locator('html')).toHaveAttribute('lang', 'he');
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
    await expect(page.locator('#game-title')).toContainText('שיקאקו');

    const boardDir = await page.locator('#sh-board').evaluate((el) => getComputedStyle(el).direction);
    expect(boardDir).toBe('ltr');

    const a = page.locator('.sh-cell[data-row="0"][data-col="0"]');
    await a.focus();
    await page.keyboard.press('Enter');
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('Enter');
    await expect(a).not.toHaveAttribute('data-rect', '-1');
    await expect(page.locator('.sh-cell[data-row="0"][data-col="1"]')).not.toHaveAttribute('data-rect', '-1');

    await page.keyboard.press('Backspace');
    await expect(a).toHaveAttribute('data-rect', '-1');

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
    );
    expect(overflow).toBe(false);
    await page.close();
  });
});
