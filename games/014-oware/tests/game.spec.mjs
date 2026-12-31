import { test, expect } from '@playwright/test';

test.describe('Game 014: Oware', () => {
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
    const card = page.locator('.game-card[data-game-id="014"]');
    await expect(card).toBeVisible();
    await card.locator('a.btn--primary').click();

    await expect(page.locator('#game-title')).toContainText(/Oware|אווארה/);
    await expect(page.locator('.ow-pit')).toHaveCount(12);
    await expect(page.locator('.ow-pit[data-pit="0"]')).toHaveAttribute('data-seeds', '4');
    await expect(page.locator('#store-s-val')).toHaveText('0');
    await expect(page.locator('#store-n-val')).toHaveText('0');

    await page.goto('./games/014-oware/index.html');
    await expect(page.locator('.ow-pit')).toHaveCount(12);

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
    expect(failedResponses).toEqual([]);
  });

  test('plays local two-player turns, updates pits and disables opponent pits, and restarts cleanly', async ({ page }) => {
    await page.goto('./games/014-oware/index.html');
    await page.locator('#mode-select').selectOption('local-two-player');
    await expect(page.locator('#difficulty-group')).toBeHidden();

    // South pits enabled, North pits disabled on South's turn
    await expect(page.locator('.ow-pit[data-pit="5"]')).toBeEnabled();
    await expect(page.locator('.ow-pit[data-pit="6"]')).toBeDisabled();

    // South sows pit 5 (4 seeds -> pits 6, 7, 8, 9 each become 5)
    await page.locator('.ow-pit[data-pit="5"]').click();
    await expect(page.locator('.ow-pit[data-pit="5"]')).toHaveAttribute('data-seeds', '0');
    await expect(page.locator('.ow-pit[data-pit="6"]')).toHaveAttribute('data-seeds', '5');
    await expect(page.locator('.ow-pit[data-pit="9"]')).toHaveAttribute('data-seeds', '5');

    // Now North's turn: North pits enabled, South pits disabled
    await expect(page.locator('.ow-pit[data-pit="6"]')).toBeEnabled();
    await expect(page.locator('.ow-pit[data-pit="0"]')).toBeDisabled();

    // North sows pit 11 (4 seeds -> pits 0, 1, 2, 3 each become 5)
    await page.locator('.ow-pit[data-pit="11"]').click();
    await expect(page.locator('.ow-pit[data-pit="11"]')).toHaveAttribute('data-seeds', '0');
    await expect(page.locator('.ow-pit[data-pit="0"]')).toHaveAttribute('data-seeds', '5');

    // Restart restores all 12 pits to 4 seeds
    await page.locator('#restart-btn').click();
    await expect(page.locator('.ow-pit[data-pit="5"]')).toHaveAttribute('data-seeds', '4');
    await expect(page.locator('.ow-pit[data-pit="11"]')).toHaveAttribute('data-seeds', '4');
  });

  test('vs computer replies legally and immediate restart cancels pending AI move', async ({ page }) => {
    await page.goto('./games/014-oware/index.html');
    await page.locator('#mode-select').selectOption('computer');
    await page.locator('#difficulty-select').selectOption('medium');

    await page.locator('.ow-pit[data-pit="4"]').click();
    await expect(page.locator('.ow-pit[data-pit="4"]')).toHaveAttribute('data-seeds', '0');

    // Wait for North AI to sow one of pits 6..11 (at least one North pit drops to 0)
    await expect(async () => {
      let emptyNorth = 0;
      for (let p = 6; p < 12; p += 1) {
        const seeds = await page.locator(`.ow-pit[data-pit="${p}"]`).getAttribute('data-seeds');
        if (seeds === '0') emptyNorth += 1;
      }
      expect(emptyNorth).toBeGreaterThan(0);
    }).toPass();

    // Restart, play, immediately restart before AI timer fires
    await page.locator('#restart-btn').click();
    await page.locator('.ow-pit[data-pit="4"]').click();
    await page.locator('#restart-btn').click();

    await page.waitForTimeout(450);
    for (let p = 0; p < 12; p += 1) {
      await expect(page.locator(`.ow-pit[data-pit="${p}"]`)).toHaveAttribute('data-seeds', '4');
    }
  });

  test('supports keyboard digits, Hebrew RTL with LTR board, mobile 375x667, and blocked storage', async ({ context }) => {
    const page = await context.newPage();
    await page.addInitScript(() => {
      Object.defineProperty(window, 'localStorage', {
        get() {
          throw new DOMException('Blocked', 'SecurityError');
        },
      });
    });

    await page.setViewportSize({ width: 375, height: 667 });
    await page.goto('./games/014-oware/index.html');
    await page.locator('#mode-select').selectOption('local-two-player');

    await page.locator('#lang-toggle').click();
    await expect(page.locator('html')).toHaveAttribute('lang', 'he');
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
    await expect(page.locator('#game-title')).toContainText('אווארה');

    const boardDir = await page.locator('#ow-board').evaluate((el) => getComputedStyle(el).direction);
    expect(boardDir).toBe('ltr');

    // Press key '1' to sow South pit 0
    await page.keyboard.press('1');
    await expect(page.locator('.ow-pit[data-pit="0"]')).toHaveAttribute('data-seeds', '0');
    await expect(page.locator('.ow-pit[data-pit="1"]')).toHaveAttribute('data-seeds', '5');

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
    );
    expect(overflow).toBe(false);
    await page.close();
  });
});
