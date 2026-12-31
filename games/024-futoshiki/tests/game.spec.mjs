import { test, expect } from '@playwright/test';

test.describe('Game 024: Futoshiki', () => {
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
    const card = page.locator('.game-card[data-game-id="024"]');
    await expect(card).toBeVisible();
    await card.locator('a.btn--primary').click();

    await expect(page.locator('#game-title')).toContainText(/Futoshiki|פוטושיקי/);
    await expect(page.locator('.ft-cell')).toHaveCount(16);
    expect(Number(await page.locator('#rem-val').textContent())).toBeGreaterThan(0);

    await page.goto('./games/024-futoshiki/index.html');
    await expect(page.locator('.ft-cell')).toHaveCount(16);

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
    expect(failedResponses).toEqual([]);
  });

  test('supports notes, hint, undo, numpad entry, difficulty switch, and restart', async ({ page }) => {
    await page.goto('./games/024-futoshiki/index.html');
    await page.locator('#difficulty-select').selectOption('easy');

    const initialRem = Number(await page.locator('#rem-val').textContent());
    const firstEmpty = page.locator('.ft-cell[data-given="false"][data-value="0"]').first();
    const row = await firstEmpty.getAttribute('data-row');
    const col = await firstEmpty.getAttribute('data-col');
    const cell = page.locator(`.ft-cell[data-row="${row}"][data-col="${col}"]`);

    await cell.click();
    await page.locator('#notes-btn').click();
    await page.locator('.ft-key[data-digit="2"]').click();
    await expect(cell).toHaveAttribute('data-notes', '2');

    await page.locator('#notes-btn').click();
    await page.locator('#hint-btn').click();
    await expect(page.locator('#hints-val')).toHaveText('1');
    await expect(page.locator('#rem-val')).toHaveText(String(initialRem - 1));

    await page.locator('#undo-btn').click();
    await expect(page.locator('#rem-val')).toHaveText(String(initialRem));

    // Switch to medium (5x5 -> 25 cells), enter digit, and restart
    await page.locator('#difficulty-select').selectOption('medium');
    await expect(page.locator('.ft-cell')).toHaveCount(25);
    const medRem = Number(await page.locator('#rem-val').textContent());
    await page.locator('.ft-cell[data-given="false"][data-value="0"]').first().click();
    await page.locator('.ft-key[data-digit="3"]').click();
    await expect(page.locator('#rem-val')).toHaveText(String(medRem - 1));

    await page.locator('#restart-btn').click();
    await expect(page.locator('#rem-val')).toHaveText(String(medRem));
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
    await page.goto('./games/024-futoshiki/index.html');

    await page.locator('#lang-toggle').click();
    await expect(page.locator('html')).toHaveAttribute('lang', 'he');
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
    await expect(page.locator('#game-title')).toContainText('פוטושיקי');

    const boardDir = await page.locator('#ft-board').evaluate((el) => getComputedStyle(el).direction);
    expect(boardDir).toBe('ltr');

    const firstEmpty = page.locator('.ft-cell[data-given="false"][data-value="0"]').first();
    const row = await firstEmpty.getAttribute('data-row');
    const col = await firstEmpty.getAttribute('data-col');
    const cell = page.locator(`.ft-cell[data-row="${row}"][data-col="${col}"]`);

    await cell.click();
    await page.keyboard.press('3');
    await expect(cell).toHaveAttribute('data-value', '3');
    await page.keyboard.press('Backspace');
    await expect(cell).toHaveAttribute('data-value', '0');

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
    );
    expect(overflow).toBe(false);
    await page.close();
  });
});
