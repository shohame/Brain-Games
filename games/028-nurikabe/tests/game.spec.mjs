import { test, expect } from '@playwright/test';

test.describe('Game 028: Nurikabe', () => {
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
    const card = page.locator('.game-card[data-game-id="028"]');
    await expect(card).toBeVisible();
    await card.locator('a.btn--primary').click();

    await expect(page.locator('#game-title')).toContainText(/Nurikabe|נוריקאבה/);
    await expect(page.locator('.nk-cell')).toHaveCount(25);

    await page.goto('./games/028-nurikabe/index.html');
    await expect(page.locator('.nk-cell')).toHaveCount(25);

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
    expect(failedResponses).toEqual([]);
  });

  test('toggles river and land tools, uses hint and undo, switches difficulty, and restarts', async ({ page }) => {
    await page.goto('./games/028-nurikabe/index.html');
    await page.locator('#difficulty-select').selectOption('easy');

    const firstBlank = page.locator('.nk-cell[data-clue="0"]').first();
    const r = await firstBlank.getAttribute('data-row');
    const c = await firstBlank.getAttribute('data-col');
    const cell = page.locator(`.nk-cell[data-row="${r}"][data-col="${c}"]`);

    // Shade river (mark = 1)
    await cell.click();
    await expect(cell).toHaveAttribute('data-mark', '1');

    // Undo restores unmarked (0)
    await page.locator('#undo-btn').click();
    await expect(cell).toHaveAttribute('data-mark', '0');

    // Land tool marks dot (mark = 2)
    await page.locator('#tool-land-btn').click();
    await cell.click();
    await expect(cell).toHaveAttribute('data-mark', '2');

    // Hint increments counter
    await page.locator('#hint-btn').click();
    await expect(page.locator('#hints-val')).toHaveText('1');

    // Restart clears marks and hints
    await page.locator('#restart-btn').click();
    await expect(page.locator('#hints-val')).toHaveText('0');
    await expect(cell).toHaveAttribute('data-mark', '0');

    // Switch difficulty to medium (6x6 -> 36 cells)
    await page.locator('#difficulty-select').selectOption('medium');
    await expect(page.locator('.nk-cell')).toHaveCount(36);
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
    await page.goto('./games/028-nurikabe/index.html');

    await page.locator('#lang-toggle').click();
    await expect(page.locator('html')).toHaveAttribute('lang', 'he');
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
    await expect(page.locator('#game-title')).toContainText('נוריקאבה');

    const boardDir = await page.locator('#nk-board').evaluate((el) => getComputedStyle(el).direction);
    expect(boardDir).toBe('ltr');

    const firstBlank = page.locator('.nk-cell[data-clue="0"]').first();
    const r = await firstBlank.getAttribute('data-row');
    const c = await firstBlank.getAttribute('data-col');
    const cell = page.locator(`.nk-cell[data-row="${r}"][data-col="${c}"]`);

    await cell.focus();
    await page.keyboard.press('Enter');
    await expect(cell).toHaveAttribute('data-mark', '1');
    await page.keyboard.press('d');
    await expect(cell).toHaveAttribute('data-mark', '2');

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
    );
    expect(overflow).toBe(false);
    await page.close();
  });
});
