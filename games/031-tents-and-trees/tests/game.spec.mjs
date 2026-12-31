import { test, expect } from '@playwright/test';

test.describe('Game 031: Tents and Trees', () => {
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
    const card = page.locator('.game-card[data-game-id="031"]');
    await expect(card).toBeVisible();
    await card.locator('a.btn--primary').click();

    await expect(page.locator('#game-title')).toContainText(/Tents and Trees|אוהלים ועצים/);
    await expect(page.locator('.tt-cell')).toHaveCount(36);

    await page.goto('./games/031-tents-and-trees/index.html');
    await expect(page.locator('.tt-cell')).toHaveCount(36);

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
    expect(failedResponses).toEqual([]);
  });

  test('toggles tent and grass tools, uses hint and undo, switches difficulty, and restarts', async ({ page }) => {
    await page.goto('./games/031-tents-and-trees/index.html');
    await page.locator('#difficulty-select').selectOption('easy');

    const firstOpen = page.locator('.tt-cell[data-tree="false"]').first();
    const r = await firstOpen.getAttribute('data-row');
    const c = await firstOpen.getAttribute('data-col');
    const cell = page.locator(`.tt-cell[data-row="${r}"][data-col="${c}"]`);

    // Place tent (mark = 1)
    await cell.click();
    await expect(cell).toHaveAttribute('data-mark', '1');

    // Undo restores empty (0)
    await page.locator('#undo-btn').click();
    await expect(cell).toHaveAttribute('data-mark', '0');

    // Grass tool marks grass (2)
    await page.locator('#tool-grass-btn').click();
    await cell.click();
    await expect(cell).toHaveAttribute('data-mark', '2');

    // Hint increments counter
    await page.locator('#hint-btn').click();
    await expect(page.locator('#hints-val')).toHaveText('1');

    // Restart clears marks and hints
    await page.locator('#restart-btn').click();
    await expect(page.locator('#hints-val')).toHaveText('0');
    await expect(cell).toHaveAttribute('data-mark', '0');

    // Switch difficulty to medium (8x8 -> 64 cells)
    await page.locator('#difficulty-select').selectOption('medium');
    await expect(page.locator('.tt-cell')).toHaveCount(64);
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
    await page.goto('./games/031-tents-and-trees/index.html');

    await page.locator('#lang-toggle').click();
    await expect(page.locator('html')).toHaveAttribute('lang', 'he');
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
    await expect(page.locator('#game-title')).toContainText('אוהלים ועצים');

    const boardDir = await page.locator('#tt-board').evaluate((el) => getComputedStyle(el).direction);
    expect(boardDir).toBe('ltr');

    const firstOpen = page.locator('.tt-cell[data-tree="false"]').first();
    const r = await firstOpen.getAttribute('data-row');
    const c = await firstOpen.getAttribute('data-col');
    const cell = page.locator(`.tt-cell[data-row="${r}"][data-col="${c}"]`);

    await cell.focus();
    await page.keyboard.press('Enter');
    await expect(cell).toHaveAttribute('data-mark', '1');
    await page.keyboard.press('g');
    await expect(cell).toHaveAttribute('data-mark', '2');

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
    );
    expect(overflow).toBe(false);
    await page.close();
  });
});
