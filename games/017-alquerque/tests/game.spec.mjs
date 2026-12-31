import { test, expect } from '@playwright/test';

test.describe('Game 017: Alquerque', () => {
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
    const card = page.locator('.game-card[data-game-id="017"]');
    await expect(card).toBeVisible();
    await card.locator('a.btn--primary').click();

    await expect(page.locator('#game-title')).toContainText(/Alquerque|אלקרקי/);
    await expect(page.locator('.aq-node')).toHaveCount(25);
    await expect(page.locator('#stones-l-val')).toHaveText('12');
    await expect(page.locator('#stones-d-val')).toHaveText('12');

    await page.goto('./games/017-alquerque/index.html');
    await expect(page.locator('.aq-node')).toHaveCount(25);

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
    expect(failedResponses).toEqual([]);
  });

  test('plays step and mandatory jump capture in 2-player mode and restarts cleanly', async ({ page }) => {
    await page.goto('./games/017-alquerque/index.html');
    await page.locator('#mode-select').selectOption('local-two-player');
    await expect(page.locator('#difficulty-group')).toBeHidden();

    // Light moves (2,3) -> (2,2)
    await page.locator('.aq-node[data-row="2"][data-col="3"]').click();
    await expect(page.locator('.aq-node[data-row="2"][data-col="2"]')).toHaveAttribute('data-target', 'true');
    await page.locator('.aq-node[data-row="2"][data-col="2"]').click();
    await expect(page.locator('.aq-node[data-row="2"][data-col="2"]')).toHaveAttribute('data-piece', 'L');

    // Now Dark must capture! Select (2,1) and jump to (2,3), removing Light at (2,2)
    await expect(page.locator('#game-status')).toContainText(/Capture mandatory|חובה לדלג/);
    await page.locator('.aq-node[data-row="2"][data-col="1"]').click();
    await expect(page.locator('.aq-node[data-row="2"][data-col="3"]')).toHaveAttribute('data-target', 'true');
    await page.locator('.aq-node[data-row="2"][data-col="3"]').click();

    await expect(page.locator('#stones-l-val')).toHaveText('11');
    await expect(page.locator('.aq-node[data-row="2"][data-col="2"]')).toHaveAttribute('data-piece', '');

    // Restart resets 12v12 and empty center
    await page.locator('#restart-btn').click();
    await expect(page.locator('#stones-l-val')).toHaveText('12');
    await expect(page.locator('.aq-node[data-row="2"][data-col="2"]')).toHaveAttribute('data-piece', '');
  });

  test('vs computer replies legally and immediate restart cancels pending AI move', async ({ page }) => {
    await page.goto('./games/017-alquerque/index.html');
    await page.locator('#mode-select').selectOption('computer');
    await page.locator('#difficulty-select').selectOption('medium');

    // Light moves (2,3) -> (2,2); Dark AI MUST capture at least 1 Light stone
    await page.locator('.aq-node[data-row="2"][data-col="3"]').click();
    await page.locator('.aq-node[data-row="2"][data-col="2"]').click();

    await expect(async () => {
      const lCount = Number(await page.locator('#stones-l-val').textContent());
      expect(lCount).toBeLessThan(12);
    }).toPass();

    // Restart, move, immediately restart before AI timer fires
    await page.locator('#restart-btn').click();
    await page.locator('.aq-node[data-row="2"][data-col="3"]').click();
    await page.locator('.aq-node[data-row="2"][data-col="2"]').click();
    await page.locator('#restart-btn').click();

    await page.waitForTimeout(450);
    await expect(page.locator('#stones-l-val')).toHaveText('12');
    await expect(page.locator('#stones-d-val')).toHaveText('12');
    await expect(page.locator('.aq-node[data-row="2"][data-col="2"]')).toHaveAttribute('data-piece', '');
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
    await page.goto('./games/017-alquerque/index.html');
    await page.locator('#mode-select').selectOption('local-two-player');

    await page.locator('#lang-toggle').click();
    await expect(page.locator('html')).toHaveAttribute('lang', 'he');
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
    await expect(page.locator('#game-title')).toContainText('אלקרקי');

    const boardDir = await page.locator('#aq-board-wrap').evaluate((el) => getComputedStyle(el).direction);
    expect(boardDir).toBe('ltr');

    // Keyboard select (2,3), ArrowLeft to (2,2), Enter to step
    await page.locator('.aq-node[data-row="2"][data-col="3"]').focus();
    await page.keyboard.press('Enter');
    await page.keyboard.press('ArrowLeft');
    await expect(page.locator('.aq-node[data-row="2"][data-col="2"]')).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.locator('.aq-node[data-row="2"][data-col="2"]')).toHaveAttribute('data-piece', 'L');

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
    );
    expect(overflow).toBe(false);
    await page.close();
  });
});
