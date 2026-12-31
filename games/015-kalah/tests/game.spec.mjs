import { test, expect } from '@playwright/test';

test.describe('Game 015: Kalah', () => {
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
    const card = page.locator('.game-card[data-game-id="015"]');
    await expect(card).toBeVisible();
    await card.locator('a.btn--primary').click();

    await expect(page.locator('#game-title')).toContainText(/Kalah|קלאה/);
    await expect(page.locator('.kl-pit')).toHaveCount(12);
    await expect(page.locator('.kl-pit[data-pit="0"]')).toHaveAttribute('data-seeds', '4');
    await expect(page.locator('#store-s-val')).toHaveText('0');
    await expect(page.locator('#store-n-val')).toHaveText('0');

    await page.goto('./games/015-kalah/index.html');
    await expect(page.locator('.kl-pit')).toHaveCount(12);

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
    expect(failedResponses).toEqual([]);
  });

  test('awards extra turn in 2-player mode, switches turn on normal sow, changes seeds/pit, and restarts', async ({ page }) => {
    await page.goto('./games/015-kalah/index.html');
    await page.locator('#mode-select').selectOption('local-two-player');
    await expect(page.locator('#difficulty-group')).toBeHidden();

    // South pit 2 (4 seeds) lands in South Kalah (index 6) -> extra turn for South!
    await page.locator('.kl-pit[data-pit="2"]').click();
    await expect(page.locator('#store-s-val')).toHaveText('1');
    await expect(page.locator('#game-status')).toContainText(/Extra turn|תור נוסף/);
    await expect(page.locator('.kl-pit[data-pit="0"]')).toBeEnabled();
    await expect(page.locator('.kl-pit[data-pit="7"]')).toBeDisabled();

    // South sows pit 5 (5 seeds -> 6, 7, 8, 9, 10) -> switches to North
    await page.locator('.kl-pit[data-pit="5"]').click();
    await expect(page.locator('#store-s-val')).toHaveText('2');
    await expect(page.locator('.kl-pit[data-pit="7"]')).toBeEnabled();
    await expect(page.locator('.kl-pit[data-pit="0"]')).toBeDisabled();

    // Switch seeds/pit to 6 (Tournament)
    await page.locator('#seeds-select').selectOption('6');
    await expect(page.locator('.kl-pit[data-pit="0"]')).toHaveAttribute('data-seeds', '6');
    await expect(page.locator('#store-s-val')).toHaveText('0');

    // Restart keeps selected 6 seeds/pit and resets cleanly
    await page.locator('.kl-pit[data-pit="0"]').click();
    await page.locator('#restart-btn').click();
    await expect(page.locator('.kl-pit[data-pit="0"]')).toHaveAttribute('data-seeds', '6');
    await expect(page.locator('#store-s-val')).toHaveText('0');
  });

  test('vs computer replies legally and immediate restart cancels pending AI move', async ({ page }) => {
    await page.goto('./games/015-kalah/index.html');
    await page.locator('#mode-select').selectOption('computer');
    await page.locator('#difficulty-select').selectOption('medium');
    await page.locator('#seeds-select').selectOption('4');

    // Pit 5 (4 seeds -> 6, 7, 8, 9) passes turn to North AI
    await page.locator('.kl-pit[data-pit="5"]').click();
    await expect(page.locator('#store-s-val')).toHaveText('1');

    // Wait for North AI to finish its turn (including any extra turn) and return control to South
    await expect(async () => {
      const s0Enabled = await page.locator('.kl-pit[data-pit="0"]').isEnabled();
      let emptyNorth = 0;
      for (let p = 7; p <= 12; p += 1) {
        const seeds = await page.locator(`.kl-pit[data-pit="${p}"]`).getAttribute('data-seeds');
        if (seeds === '0') emptyNorth += 1;
      }
      expect(s0Enabled && emptyNorth > 0).toBe(true);
    }).toPass();

    // Restart, pass turn, immediately restart before AI fires
    await page.locator('#restart-btn').click();
    await page.locator('.kl-pit[data-pit="5"]').click();
    await page.locator('#restart-btn').click();

    await page.waitForTimeout(450);
    await expect(page.locator('#store-s-val')).toHaveText('0');
    await expect(page.locator('#store-n-val')).toHaveText('0');
    await expect(page.locator('.kl-pit[data-pit="5"]')).toHaveAttribute('data-seeds', '4');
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
    await page.goto('./games/015-kalah/index.html');
    await page.locator('#mode-select').selectOption('local-two-player');

    await page.locator('#lang-toggle').click();
    await expect(page.locator('html')).toHaveAttribute('lang', 'he');
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
    await expect(page.locator('#game-title')).toContainText('קלאה');

    const boardDir = await page.locator('#kl-board').evaluate((el) => getComputedStyle(el).direction);
    expect(boardDir).toBe('ltr');

    // Press key '3' to sow South pit 2 (4 seeds -> lands in South Kalah for extra turn!)
    await page.keyboard.press('3');
    await expect(page.locator('.kl-pit[data-pit="2"]')).toHaveAttribute('data-seeds', '0');
    await expect(page.locator('#store-s-val')).toHaveText('1');

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
    );
    expect(overflow).toBe(false);
    await page.close();
  });
});
