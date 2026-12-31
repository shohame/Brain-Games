import { test, expect } from '@playwright/test';

test.describe('Game 021: Sudoku', () => {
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
    const card = page.locator('.game-card[data-game-id="021"]');
    await expect(card).toBeVisible();
    await card.locator('a.btn--primary').click();

    await expect(page.locator('#game-title')).toContainText(/Sudoku|סודוקו/);
    await expect(page.locator('.sd-cell')).toHaveCount(81);
    const rem = Number(await page.locator('#rem-val').textContent());
    expect(rem).toBeGreaterThan(20);

    await page.goto('./games/021-sudoku/index.html');
    await expect(page.locator('.sd-cell')).toHaveCount(81);

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
    expect(failedResponses).toEqual([]);
  });

  test('supports pencil notes, numpad entry, hint, undo, difficulty change, and restart', async ({ page }) => {
    await page.goto('./games/021-sudoku/index.html');
    await page.locator('#difficulty-select').selectOption('easy');

    const initialRem = Number(await page.locator('#rem-val').textContent());
    const firstEmpty = page.locator('.sd-cell[data-given="false"][data-value="0"]').first();
    await firstEmpty.click();

    // Toggle Notes mode ON and add candidate '5'
    await page.locator('#notes-btn').click();
    await expect(page.locator('#notes-btn')).toHaveAttribute('aria-pressed', 'true');
    await page.locator('.sd-key[data-digit="5"]').click();
    await expect(firstEmpty).toHaveAttribute('data-notes', '5');

    // Toggle Notes OFF and use Hint to fill the selected cell cleanly
    await page.locator('#notes-btn').click();
    await page.locator('#hint-btn').click();
    await expect(page.locator('#hints-val')).toHaveText('1');
    await expect(page.locator('#rem-val')).toHaveText(String(initialRem - 1));

    // Undo restores empty count
    await page.locator('#undo-btn').click();
    await expect(page.locator('#rem-val')).toHaveText(String(initialRem));

    // Enter digit 1 via numpad, then Restart clears edits and hints
    await firstEmpty.click();
    await page.locator('.sd-key[data-digit="1"]').click();
    await page.locator('#restart-btn').click();
    await expect(page.locator('#rem-val')).toHaveText(String(initialRem));
    await expect(page.locator('#hints-val')).toHaveText('0');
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
    await page.goto('./games/021-sudoku/index.html');

    await page.locator('#lang-toggle').click();
    await expect(page.locator('html')).toHaveAttribute('lang', 'he');
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
    await expect(page.locator('#game-title')).toContainText('סודוקו');

    const boardDir = await page.locator('#sd-board').evaluate((el) => getComputedStyle(el).direction);
    expect(boardDir).toBe('ltr');

    // Focus first empty cell by stable row/col and type digit '7', then Backspace to erase
    const firstEmpty = page.locator('.sd-cell[data-given="false"][data-value="0"]').first();
    const row = await firstEmpty.getAttribute('data-row');
    const col = await firstEmpty.getAttribute('data-col');
    const targetCell = page.locator(`.sd-cell[data-row="${row}"][data-col="${col}"]`);

    await targetCell.click();
    await page.keyboard.press('7');
    await expect(targetCell).toHaveAttribute('data-value', '7');
    await page.keyboard.press('Backspace');
    await expect(targetCell).toHaveAttribute('data-value', '0');

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
    );
    expect(overflow).toBe(false);
    await page.close();
  });
});
