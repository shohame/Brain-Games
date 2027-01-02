import { test, expect } from '@playwright/test';

test.describe('Game 037: Fillomino', () => {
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
    const card = page.locator('.game-card[data-game-id="037"]');
    await expect(card).toBeVisible();
    await card.locator('a.btn--primary').click();

    await expect(page.locator('#game-title')).toContainText(/Fillomino|פילומינו/);
    await expect(page.locator('.fm-cell')).toHaveCount(25);

    await page.goto('./games/037-fillomino/index.html');
    await expect(page.locator('.fm-cell')).toHaveCount(25);

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
    expect(failedResponses).toEqual([]);
  });

  test('enters digits via keypad, uses hint and undo, switches difficulty, and restarts', async ({ page }) => {
    await page.goto('./games/037-fillomino/index.html');
    await page.locator('#difficulty-select').selectOption('easy');

    const firstOpen = page.locator('.fm-cell[data-given="false"]').first();
    const r = await firstOpen.getAttribute('data-row');
    const c = await firstOpen.getAttribute('data-col');
    const cell = page.locator(`.fm-cell[data-row="${r}"][data-col="${c}"]`);

    await cell.click();
    await page.locator('.fm-key[data-digit="3"]').click();
    await expect(cell).toHaveAttribute('data-value', '3');

    // Undo clears back to 0
    await page.locator('#undo-btn').click();
    await expect(cell).toHaveAttribute('data-value', '0');

    // Hint fills a cell and increments hint count
    await page.locator('#hint-btn').click();
    await expect(page.locator('#hints-val')).toHaveText('1');

    // Restart clears user entries and hints
    await page.locator('#restart-btn').click();
    await expect(page.locator('#hints-val')).toHaveText('0');
    await expect(cell).toHaveAttribute('data-value', '0');

    // Switch difficulty to medium (6x6 -> 36 cells)
    await page.locator('#difficulty-select').selectOption('medium');
    await expect(page.locator('.fm-cell')).toHaveCount(36);
  });

  test('supports keyboard digit input, Hebrew RTL with LTR board, mobile 375x667, and blocked storage', async ({ context }) => {
    const page = await context.newPage();
    await page.addInitScript(() => {
      Object.defineProperty(window, 'localStorage', {
        get() {
          throw new DOMException('Blocked', 'SecurityError');
        },
      });
    });

    await page.setViewportSize({ width: 375, height: 667 });
    await page.goto('./games/037-fillomino/index.html');

    await page.locator('#lang-toggle').click();
    await expect(page.locator('html')).toHaveAttribute('lang', 'he');
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
    await expect(page.locator('#game-title')).toContainText('פילומינו');

    const boardDir = await page.locator('#fm-board').evaluate((el) => getComputedStyle(el).direction);
    expect(boardDir).toBe('ltr');

    const firstOpen = page.locator('.fm-cell[data-given="false"]').first();
    const r = await firstOpen.getAttribute('data-row');
    const c = await firstOpen.getAttribute('data-col');
    const cell = page.locator(`.fm-cell[data-row="${r}"][data-col="${c}"]`);

    await cell.click();
    await page.keyboard.press('2');
    await expect(cell).toHaveAttribute('data-value', '2');
    await page.keyboard.press('Backspace');
    await expect(cell).toHaveAttribute('data-value', '0');

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
    );
    expect(overflow).toBe(false);
    await page.close();
  });
});
