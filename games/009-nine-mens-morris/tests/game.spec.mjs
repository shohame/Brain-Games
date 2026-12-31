import { test, expect } from '@playwright/test';

test.describe('Game 009: Nine Mens Morris', () => {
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
    const card = page.locator('.game-card[data-game-id="009"]');
    await expect(card).toBeVisible();
    await card.locator('a.btn--primary').click();

    await expect(page.locator('#game-title')).toContainText(/Nine Men's Morris|טחנה/);
    await expect(page.locator('.nmm-node')).toHaveCount(24);

    await page.goto('./games/009-nine-mens-morris/index.html');
    await expect(page.locator('.nmm-node')).toHaveCount(24);

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
    expect(failedResponses).toEqual([]);
  });

  test('forms a mill in 2-player mode, removes opponent stone, updates counts, and restarts', async ({ page }) => {
    await page.goto('./games/009-nine-mens-morris/index.html');
    await page.locator('#mode-select').selectOption('local-two-player');
    await expect(page.locator('#difficulty-group')).toBeHidden();

    // B: 0, W: 8, B: 1, W: 10, B: 2 (mill [0,1,2]!)
    for (const node of [0, 8, 1, 10, 2]) {
      await page.locator(`[data-node="${node}"]`).click();
    }

    await expect(page.locator('#game-status')).toHaveAttribute('data-pending-capture', 'true');
    await expect(page.locator('[data-node="8"]')).toHaveAttribute('data-removable', 'true');

    // Remove W stone at 8
    await page.locator('[data-node="8"]').click();
    await expect(page.locator('[data-node="8"]')).toHaveAttribute('data-stone', '');
    await expect(page.locator('#game-status')).toHaveAttribute('data-pending-capture', 'false');
    await expect(page.locator('#hand-w')).toContainText('1'); // 1 on board

    // Restart clears all stones
    await page.locator('#restart-btn').click();
    await expect(page.locator('.nmm-node[data-stone="B"]')).toHaveCount(0);
    await expect(page.locator('.nmm-node[data-stone="W"]')).toHaveCount(0);
  });

  test('vs computer replies legally and immediate restart cancels pending AI move', async ({ page }) => {
    await page.goto('./games/009-nine-mens-morris/index.html');
    await page.locator('#mode-select').selectOption('computer');
    await page.locator('#difficulty-select').selectOption('medium');

    await page.locator('[data-node="9"]').click();
    await expect(page.locator('[data-node="9"]')).toHaveAttribute('data-stone', 'B');
    await expect(page.locator('.nmm-node[data-stone="W"]')).toHaveCount(1);

    // Restart, place stone, immediately restart before AI fires
    await page.locator('#restart-btn').click();
    await page.locator('[data-node="9"]').click();
    await page.locator('#restart-btn').click();

    await page.waitForTimeout(450);
    await expect(page.locator('.nmm-node[data-stone="B"]')).toHaveCount(0);
    await expect(page.locator('.nmm-node[data-stone="W"]')).toHaveCount(0);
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
    await page.goto('./games/009-nine-mens-morris/index.html');
    await page.locator('#mode-select').selectOption('local-two-player');

    await page.locator('#lang-toggle').click();
    await expect(page.locator('html')).toHaveAttribute('lang', 'he');
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
    await expect(page.locator('#game-title')).toContainText('טחנה');

    const boardDir = await page.locator('#nmm-board').evaluate((el) => getComputedStyle(el).direction);
    expect(boardDir).toBe('ltr');

    // Keyboard navigate from node 0 -> ArrowRight -> node 1 -> Enter
    await page.locator('[data-node="0"]').focus();
    await page.keyboard.press('ArrowRight');
    await expect(page.locator('[data-node="1"]')).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.locator('[data-node="1"]')).toHaveAttribute('data-stone', 'B');

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
    );
    expect(overflow).toBe(false);
    await page.close();
  });
});
