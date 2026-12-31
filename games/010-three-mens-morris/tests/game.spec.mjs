import { test, expect } from '@playwright/test';

test.describe('Game 010: Three Mens Morris', () => {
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
    const card = page.locator('.game-card[data-game-id="010"]');
    await expect(card).toBeVisible();
    await card.locator('a.btn--primary').click();

    await expect(page.locator('#game-title')).toContainText(/Three Men's Morris|שלושה אבנים/);
    await expect(page.locator('.tmm-node')).toHaveCount(9);

    await page.goto('./games/010-three-mens-morris/index.html');
    await expect(page.locator('.tmm-node')).toHaveCount(9);

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
    expect(failedResponses).toEqual([]);
  });

  test('plays placing then sliding win in 2-player mode, updates score, and restarts', async ({ page }) => {
    await page.goto('./games/010-three-mens-morris/index.html');
    await page.locator('#mode-select').selectOption('local-two-player');
    await expect(page.locator('#difficulty-group')).toBeHidden();

    // Place 6 stones without winning: B(0,1,8), W(2,3,7)
    for (const node of [0, 2, 1, 3, 8, 7]) {
      await page.locator(`[data-node="${node}"]`).click();
    }

    // Sliding phase: select B at 1, slide to center 4 -> diagonal win [0,4,8]
    await page.locator('[data-node="1"]').click();
    await expect(page.locator('[data-node="4"]')).toHaveAttribute('data-legal-dest', 'true');
    await page.locator('[data-node="4"]').click();

    await expect(page.locator('#game-status')).toHaveAttribute('data-game-status', 'won');
    await expect(page.locator('#score-b-val')).toHaveText('1');
    await expect(page.locator('.tmm-node--win')).toHaveCount(3);

    // Restart clears board
    await page.locator('#restart-btn').click();
    await expect(page.locator('.tmm-node[data-stone="B"]')).toHaveCount(0);
    await expect(page.locator('.tmm-node[data-stone="W"]')).toHaveCount(0);
  });

  test('vs computer makes legal AI move and immediate restart cancels pending AI move', async ({ page }) => {
    await page.goto('./games/010-three-mens-morris/index.html');
    await page.locator('#mode-select').selectOption('computer');
    await page.locator('#difficulty-select').selectOption('medium');

    await page.locator('[data-node="4"]').click();
    await expect(page.locator('[data-node="4"]')).toHaveAttribute('data-stone', 'B');
    await expect(page.locator('.tmm-node[data-stone="W"]')).toHaveCount(1);

    // Restart, click center, immediately restart before AI timer fires
    await page.locator('#restart-btn').click();
    await page.locator('[data-node="4"]').click();
    await page.locator('#restart-btn').click();

    await page.waitForTimeout(450);
    await expect(page.locator('.tmm-node[data-stone="B"]')).toHaveCount(0);
    await expect(page.locator('.tmm-node[data-stone="W"]')).toHaveCount(0);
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
    await page.goto('./games/010-three-mens-morris/index.html');
    await page.locator('#mode-select').selectOption('local-two-player');

    await page.locator('#lang-toggle').click();
    await expect(page.locator('html')).toHaveAttribute('lang', 'he');
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
    await expect(page.locator('#game-title')).toContainText('שלושה אבנים');

    const boardDir = await page.locator('#tmm-board').evaluate((el) => getComputedStyle(el).direction);
    expect(boardDir).toBe('ltr');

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
