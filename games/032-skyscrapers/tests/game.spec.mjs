import { test, expect } from '@playwright/test';

test.describe('Game 032: Skyscrapers', () => {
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
    const card = page.locator('.game-card[data-game-id="032"]');
    await expect(card).toBeVisible();
    await card.locator('a.btn--primary').click();

    await expect(page.locator('#game-title')).toContainText(/Skyscrapers|גורדי שחקים/);
    await expect(page.locator('.sk-cell')).toHaveCount(16);

    await page.goto('./games/032-skyscrapers/index.html');
    await expect(page.locator('.sk-cell')).toHaveCount(16);

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
    expect(failedResponses).toEqual([]);
  });

  test('supports notes, keypad entry, hint, undo, difficulty switch, and restart', async ({ page }) => {
    await page.goto('./games/032-skyscrapers/index.html');
    await page.locator('#difficulty-select').selectOption('easy');

    const cell = page.locator('.sk-cell[data-row="0"][data-col="0"]');
    await cell.click();

    // Notes entry
    await page.locator('#notes-btn').click();
    await page.locator('.sk-key[data-digit="2"]').click();
    await expect(cell).toHaveAttribute('data-notes', '2');

    // Switch off notes & place height 3
    await page.locator('#notes-btn').click();
    await page.locator('.sk-key[data-digit="3"]').click();
    await expect(cell).toHaveAttribute('data-value', '3');
    await expect(page.locator('#rem-val')).toHaveText('15');

    // Undo restores empty cell
    await page.locator('#undo-btn').click();
    await expect(cell).toHaveAttribute('data-value', '0');
    await expect(page.locator('#rem-val')).toHaveText('16');

    // Hint fills a cell and increments hint count
    await page.locator('#hint-btn').click();
    await expect(page.locator('#hints-val')).toHaveText('1');
    await expect(page.locator('#rem-val')).toHaveText('15');

    // Restart clears board and hints
    await page.locator('#restart-btn').click();
    await expect(page.locator('#hints-val')).toHaveText('0');
    await expect(page.locator('#rem-val')).toHaveText('16');

    // Switch difficulty to medium (5x5 -> 25 cells)
    await page.locator('#difficulty-select').selectOption('medium');
    await expect(page.locator('.sk-cell')).toHaveCount(25);
    await expect(page.locator('#rem-val')).toHaveText('25');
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
    await page.goto('./games/032-skyscrapers/index.html');

    await page.locator('#lang-toggle').click();
    await expect(page.locator('html')).toHaveAttribute('lang', 'he');
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
    await expect(page.locator('#game-title')).toContainText('גורדי שחקים');

    const boardDir = await page.locator('#sk-board').evaluate((el) => getComputedStyle(el).direction);
    expect(boardDir).toBe('ltr');

    const cell = page.locator('.sk-cell[data-row="0"][data-col="0"]');
    await cell.click();
    await page.keyboard.press('4');
    await expect(cell).toHaveAttribute('data-value', '4');
    await page.keyboard.press('Backspace');
    await expect(cell).toHaveAttribute('data-value', '0');

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
    );
    expect(overflow).toBe(false);
    await page.close();
  });
});
