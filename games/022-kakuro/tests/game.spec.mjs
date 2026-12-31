import { test, expect } from '@playwright/test';

test.describe('Game 022: Kakuro', () => {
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
    const card = page.locator('.game-card[data-game-id="022"]');
    await expect(card).toBeVisible();
    await card.locator('a.btn--primary').click();

    await expect(page.locator('#game-title')).toContainText(/Kakuro|קאקורו/);
    const cellCount = await page.locator('.kk-cell').count();
    expect(cellCount).toBeGreaterThan(5);
    await expect(page.locator('#kk-run-helper')).toContainText(/Across|מאוזן/);

    await page.goto('./games/022-kakuro/index.html');
    expect(await page.locator('.kk-cell').count()).toBeGreaterThan(5);

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
    expect(failedResponses).toEqual([]);
  });

  test('supports notes, hint, undo, numpad entry, difficulty switch, and restart', async ({ page }) => {
    await page.goto('./games/022-kakuro/index.html');
    await page.locator('#difficulty-select').selectOption('easy');

    const initialRem = Number(await page.locator('#rem-val').textContent());
    const firstCell = page.locator('.kk-cell').first();
    const row = await firstCell.getAttribute('data-row');
    const col = await firstCell.getAttribute('data-col');
    const cell = page.locator(`.kk-cell[data-row="${row}"][data-col="${col}"]`);

    await cell.click();
    await page.locator('#notes-btn').click();
    await page.locator('.kk-key[data-digit="4"]').click();
    await expect(cell).toHaveAttribute('data-notes', '4');

    await page.locator('#notes-btn').click();
    await page.locator('#hint-btn').click();
    await expect(page.locator('#hints-val')).toHaveText('1');
    await expect(page.locator('#rem-val')).toHaveText(String(initialRem - 1));

    await page.locator('#undo-btn').click();
    await expect(page.locator('#rem-val')).toHaveText(String(initialRem));

    // Switch difficulty to medium (6x6 -> more cells), then restart
    await page.locator('#difficulty-select').selectOption('medium');
    const medRem = Number(await page.locator('#rem-val').textContent());
    expect(medRem).toBeGreaterThan(initialRem);

    await page.locator('.kk-cell').first().click();
    await page.locator('.kk-key[data-digit="2"]').click();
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
    await page.goto('./games/022-kakuro/index.html');

    await page.locator('#lang-toggle').click();
    await expect(page.locator('html')).toHaveAttribute('lang', 'he');
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
    await expect(page.locator('#game-title')).toContainText('קאקורו');

    const boardDir = await page.locator('#kk-board').evaluate((el) => getComputedStyle(el).direction);
    expect(boardDir).toBe('ltr');

    const firstCell = page.locator('.kk-cell').first();
    const row = await firstCell.getAttribute('data-row');
    const col = await firstCell.getAttribute('data-col');
    const cell = page.locator(`.kk-cell[data-row="${row}"][data-col="${col}"]`);

    await cell.click();
    await page.keyboard.press('6');
    await expect(cell).toHaveAttribute('data-value', '6');
    await page.keyboard.press('Backspace');
    await expect(cell).toHaveAttribute('data-value', '0');

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
    );
    expect(overflow).toBe(false);
    await page.close();
  });
});
