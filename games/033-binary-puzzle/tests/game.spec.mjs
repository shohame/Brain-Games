import { test, expect } from '@playwright/test';

test.describe('Game 033: Binary Puzzle', () => {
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
    const card = page.locator('.game-card[data-game-id="033"]');
    await expect(card).toBeVisible();
    await card.locator('a.btn--primary').click();

    await expect(page.locator('#game-title')).toContainText(/Binary Puzzle|חידה בינארית/);
    await expect(page.locator('.bp-cell')).toHaveCount(36);

    await page.goto('./games/033-binary-puzzle/index.html');
    await expect(page.locator('.bp-cell')).toHaveCount(36);

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
    expect(failedResponses).toEqual([]);
  });

  test('cycles values, uses direct tools, hint, undo, switches difficulty, and restarts', async ({ page }) => {
    await page.goto('./games/033-binary-puzzle/index.html');
    await page.locator('#difficulty-select').selectOption('easy');

    const firstOpen = page.locator('.bp-cell[data-given="false"]').first();
    const r = await firstOpen.getAttribute('data-row');
    const c = await firstOpen.getAttribute('data-col');
    const cell = page.locator(`.bp-cell[data-row="${r}"][data-col="${c}"]`);

    // Cycle: -1 -> 0 -> 1
    await cell.click();
    await expect(cell).toHaveAttribute('data-value', '0');
    await cell.click();
    await expect(cell).toHaveAttribute('data-value', '1');

    // Undo restores 0
    await page.locator('#undo-btn').click();
    await expect(cell).toHaveAttribute('data-value', '0');

    // Tool Place 1 sets 1
    await page.locator('#tool-one-btn').click();
    await cell.click();
    await expect(cell).toHaveAttribute('data-value', '1');

    // Hint increments counter
    await page.locator('#hint-btn').click();
    await expect(page.locator('#hints-val')).toHaveText('1');

    // Restart clears edits and hints
    await page.locator('#restart-btn').click();
    await expect(page.locator('#hints-val')).toHaveText('0');
    await expect(cell).toHaveAttribute('data-value', '-1');

    // Switch difficulty to medium (8x8 -> 64 cells)
    await page.locator('#difficulty-select').selectOption('medium');
    await expect(page.locator('.bp-cell')).toHaveCount(64);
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
    await page.goto('./games/033-binary-puzzle/index.html');

    await page.locator('#lang-toggle').click();
    await expect(page.locator('html')).toHaveAttribute('lang', 'he');
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
    await expect(page.locator('#game-title')).toContainText('חידה בינארית');

    const boardDir = await page.locator('#bp-board').evaluate((el) => getComputedStyle(el).direction);
    expect(boardDir).toBe('ltr');

    const firstOpen = page.locator('.bp-cell[data-given="false"]').first();
    const r = await firstOpen.getAttribute('data-row');
    const c = await firstOpen.getAttribute('data-col');
    const cell = page.locator(`.bp-cell[data-row="${r}"][data-col="${c}"]`);

    await cell.focus();
    await page.keyboard.press('1');
    await expect(cell).toHaveAttribute('data-value', '1');
    await page.keyboard.press('0');
    await expect(cell).toHaveAttribute('data-value', '0');
    await page.keyboard.press('Backspace');
    await expect(cell).toHaveAttribute('data-value', '-1');

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
    );
    expect(overflow).toBe(false);
    await page.close();
  });
});
