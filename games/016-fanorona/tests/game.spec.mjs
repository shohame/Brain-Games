import { test, expect } from '@playwright/test';

test.describe('Game 016: Fanorona', () => {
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
    const card = page.locator('.game-card[data-game-id="016"]');
    await expect(card).toBeVisible();
    await card.locator('a.btn--primary').click();

    await expect(page.locator('#game-title')).toContainText(/Fanorona|פנורונה/);
    await expect(page.locator('.fn-node')).toHaveCount(25);
    await expect(page.locator('#stones-w-val')).toHaveText('12');
    await expect(page.locator('#stones-b-val')).toHaveText('12');

    await page.goto('./games/016-fanorona/index.html');
    await expect(page.locator('.fn-node')).toHaveCount(25);

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
    expect(failedResponses).toEqual([]);
  });

  test('plays approach/withdrawal choice in 2-player mode, switches 5x5 to 9x5, and restarts', async ({ page }) => {
    await page.goto('./games/016-fanorona/index.html');
    await page.locator('#mode-select').selectOption('local-two-player');
    await expect(page.locator('#difficulty-group')).toBeHidden();

    // Select White stone at (2,1) and click empty center (2,2) -> triggers Approach vs Withdrawal choice bar!
    await page.locator('.fn-node[data-row="2"][data-col="1"]').click();
    await expect(page.locator('.fn-node[data-row="2"][data-col="2"]')).toHaveAttribute('data-target', 'true');
    await page.locator('.fn-node[data-row="2"][data-col="2"]').click();
    await expect(page.locator('#fn-choice-bar')).toBeVisible();

    // Choose Approach -> captures Black at (2,3) -> Black drops to 11 stones
    await page.locator('#fn-approach-btn').click();
    await expect(page.locator('#fn-choice-bar')).toBeHidden();
    await expect(page.locator('#stones-b-val')).toHaveText('11');
    await expect(page.locator('.fn-node[data-row="2"][data-col="3"]')).toHaveAttribute('data-piece', '');

    // Switch board variant to 9x5 Tsivy (45 intersections, 22v22)
    await page.locator('#variant-select').selectOption('tsivy');
    await expect(page.locator('.fn-node')).toHaveCount(45);
    await expect(page.locator('#stones-w-val')).toHaveText('22');
    await expect(page.locator('#stones-b-val')).toHaveText('22');

    // Switch back to 5x5 Dimy and restart
    await page.locator('#variant-select').selectOption('dimy');
    await page.locator('#restart-btn').click();
    await expect(page.locator('.fn-node')).toHaveCount(25);
    await expect(page.locator('#stones-b-val')).toHaveText('12');
  });

  test('vs computer replies legally and immediate restart cancels pending AI move', async ({ page }) => {
    await page.goto('./games/016-fanorona/index.html');
    await page.locator('#mode-select').selectOption('computer');
    await page.locator('#difficulty-select').selectOption('medium');
    await page.locator('#variant-select').selectOption('dimy');

    // White captures by approach (3,2) -> (2,2), removing 2 Black stones (12 -> 10)
    await page.locator('.fn-node[data-row="3"][data-col="2"]').click();
    await page.locator('.fn-node[data-row="2"][data-col="2"]').click();
    await expect(page.locator('#stones-b-val')).toHaveText('10');

    // Wait for Black AI to complete its reply (White stones decrease or turn returns to White)
    await expect(async () => {
      const wCount = Number(await page.locator('#stones-w-val').textContent());
      expect(wCount).toBeLessThan(12);
    }).toPass();

    // Restart, play, immediately restart before AI timer fires
    await page.locator('#restart-btn').click();
    await page.locator('.fn-node[data-row="3"][data-col="2"]').click();
    await page.locator('.fn-node[data-row="2"][data-col="2"]').click();
    await page.locator('#restart-btn').click();

    await page.waitForTimeout(450);
    await expect(page.locator('#stones-w-val')).toHaveText('12');
    await expect(page.locator('#stones-b-val')).toHaveText('12');
    await expect(page.locator('.fn-node[data-row="2"][data-col="2"]')).toHaveAttribute('data-piece', '');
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
    await page.goto('./games/016-fanorona/index.html');
    await page.locator('#mode-select').selectOption('local-two-player');

    await page.locator('#lang-toggle').click();
    await expect(page.locator('html')).toHaveAttribute('lang', 'he');
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
    await expect(page.locator('#game-title')).toContainText('פנורונה');

    const boardDir = await page.locator('#fn-board-wrap').evaluate((el) => getComputedStyle(el).direction);
    expect(boardDir).toBe('ltr');

    // Keyboard select (3,2), ArrowUp to (2,2), Enter to capture 2 Black stones
    await page.locator('.fn-node[data-row="3"][data-col="2"]').focus();
    await page.keyboard.press('Enter');
    await page.keyboard.press('ArrowUp');
    await expect(page.locator('.fn-node[data-row="2"][data-col="2"]')).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.locator('#stones-b-val')).toHaveText('10');

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
    );
    expect(overflow).toBe(false);
    await page.close();
  });
});
