import { test, expect } from '@playwright/test';

test.describe('Game 039: Yajilin', () => {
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
    const card = page.locator('.game-card[data-game-id="039"]');
    await expect(card).toBeVisible();
    await card.locator('a.btn--primary').click();

    await expect(page.locator('#game-title')).toContainText(/Yajilin|יאג'ילין/);
    await expect(page.locator('.yj-cell-rect')).toHaveCount(25);

    await page.goto('./games/039-yajilin/index.html');
    await expect(page.locator('.yj-cell-rect')).toHaveCount(25);

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
    expect(failedResponses).toEqual([]);
  });

  test('shades cells, draws and crosses loop edges, uses hint and undo, switches difficulty, and restarts', async ({ page }) => {
    await page.goto('./games/039-yajilin/index.html');
    await page.locator('#difficulty-select').selectOption('easy');

    // Draw a loop edge
    const firstEdge = page.locator('.yj-edge-hit').first();
    const type = await firstEdge.getAttribute('data-type');
    const er = await firstEdge.getAttribute('data-r');
    const ec = await firstEdge.getAttribute('data-c');
    const edge = page.locator(`.yj-edge-hit[data-type="${type}"][data-r="${er}"][data-c="${ec}"]`);

    await edge.dispatchEvent('click');
    await expect(edge).toHaveAttribute('data-val', '1');

    // Undo restores blank (0)
    await page.locator('#undo-btn').click();
    await expect(edge).toHaveAttribute('data-val', '0');

    // Cross tool marks CROSS (2)
    await page.locator('#tool-cross-btn').click();
    await edge.dispatchEvent('click');
    await expect(edge).toHaveAttribute('data-val', '2');

    // Shade tool shades an open cell
    await page.locator('#tool-shade-btn').click();
    const firstCell = page.locator('.yj-cell-hit').first();
    const cr = await firstCell.getAttribute('data-r');
    const cc = await firstCell.getAttribute('data-c');
    const cell = page.locator(`.yj-cell-hit[data-r="${cr}"][data-c="${cc}"]`);
    await cell.dispatchEvent('click');
    await expect(cell).toHaveAttribute('data-shaded', 'true');

    // Hint increments counter
    await page.locator('#hint-btn').click();
    await expect(page.locator('#hints-val')).toHaveText('1');

    // Restart clears all marks and hints
    await page.locator('#restart-btn').click();
    await expect(page.locator('#hints-val')).toHaveText('0');
    await expect(cell).toHaveAttribute('data-shaded', 'false');

    // Switch difficulty to medium (6x6 -> 36 cells)
    await page.locator('#difficulty-select').selectOption('medium');
    await expect(page.locator('.yj-cell-rect')).toHaveCount(36);
  });

  test('supports keyboard activation, Hebrew RTL with LTR board, mobile 375x667, and blocked storage', async ({ context }) => {
    const page = await context.newPage();
    await page.addInitScript(() => {
      Object.defineProperty(window, 'localStorage', {
        get() {
          throw new DOMException('Blocked', 'SecurityError');
        },
      });
    });

    await page.setViewportSize({ width: 375, height: 667 });
    await page.goto('./games/039-yajilin/index.html');

    await page.locator('#lang-toggle').click();
    await expect(page.locator('html')).toHaveAttribute('lang', 'he');
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
    await expect(page.locator('#game-title')).toContainText("יאג'ילין");

    const boardDir = await page.locator('#yj-board-wrap').evaluate((el) => getComputedStyle(el).direction);
    expect(boardDir).toBe('ltr');

    const firstEdge = page.locator('.yj-edge-hit').first();
    const type = await firstEdge.getAttribute('data-type');
    const er = await firstEdge.getAttribute('data-r');
    const ec = await firstEdge.getAttribute('data-c');
    const edge = page.locator(`.yj-edge-hit[data-type="${type}"][data-r="${er}"][data-c="${ec}"]`);

    await edge.focus();
    await page.keyboard.press('Enter');
    await expect(edge).toHaveAttribute('data-val', '1');
    await page.keyboard.press('x');
    await expect(edge).toHaveAttribute('data-val', '2');

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
    );
    expect(overflow).toBe(false);
    await page.close();
  });
});
