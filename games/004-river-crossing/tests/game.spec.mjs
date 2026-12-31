import { test, expect } from '@playwright/test';

test.describe('Game 004: Wolf, Sheep, and Carrot', () => {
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
    const card = page.locator('.game-card[data-game-id="004"]');
    await expect(card).toBeVisible();
    await card.locator('a.btn--primary').click();

    await expect(page.locator('#game-title')).toContainText(/Wolf, Sheep, and Carrot|זאב, כבשה וגזר/);
    await expect(page.locator('#left-bank-items .rc-token')).toHaveCount(3);

    await page.goto('./games/004-river-crossing/index.html');
    await expect(page.locator('#left-bank-items .rc-token')).toHaveCount(3);

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
    expect(failedResponses).toEqual([]);
  });

  test('gives hazard feedback on unsafe trip, solves in 7 optimal trips, supports undo, hint, and restart', async ({ page }) => {
    await page.goto('./games/004-river-crossing/index.html');

    // Attempt unsafe crossing (farmer alone) -> rejected with hazard status
    await page.locator('#row-btn').click();
    await expect(page.locator('#trips-val')).toHaveText('0');
    await expect(page.locator('#game-status')).toHaveClass(/game-status--loss/);

    // Hint highlights Sheep first
    await page.locator('#hint-btn').click();
    await expect(page.locator('.rc-token[data-item="sheep"]')).toHaveClass(/rc-token--hint/);

    // Play first trip: F + Sheep ->
    await page.locator('.rc-token[data-item="sheep"]').click();
    await page.locator('#row-btn').click();
    await expect(page.locator('#trips-val')).toHaveText('1');

    // Undo restores trips to 0
    await page.locator('#undo-btn').click();
    await expect(page.locator('#trips-val')).toHaveText('0');
    await expect(page.locator('#left-bank-items .rc-token')).toHaveCount(3);

    // Play full 7-trip optimal solution: F+S ->, F <-, F+W ->, F+S <-, F+C ->, F <-, F+S ->
    const trips = ['sheep', null, 'wolf', 'sheep', 'carrot', null, 'sheep'];
    for (const passenger of trips) {
      if (passenger !== null) {
        await page.locator(`.rc-token[data-item="${passenger}"]`).click();
      }
      await page.locator('#row-btn').click();
    }

    await expect(page.locator('#game-status')).toHaveAttribute('data-game-status', 'won');
    await expect(page.locator('#trips-val')).toHaveText('7');
    await expect(page.locator('#best-val')).toHaveText('7');
    await expect(page.locator('#right-bank-items .rc-token')).toHaveCount(3);

    // Restart resets cleanly
    await page.locator('#restart-btn').click();
    await expect(page.locator('#trips-val')).toHaveText('0');
    await expect(page.locator('#left-bank-items .rc-token')).toHaveCount(3);
  });

  test('supports keyboard shortcuts, Hebrew RTL with LTR stage, mobile 375x667, and blocked storage', async ({ context }) => {
    const page = await context.newPage();
    await page.addInitScript(() => {
      Object.defineProperty(window, 'localStorage', {
        get() {
          throw new DOMException('Blocked', 'SecurityError');
        },
      });
    });

    await page.setViewportSize({ width: 375, height: 667 });
    await page.goto('./games/004-river-crossing/index.html');

    await page.locator('#lang-toggle').click();
    await expect(page.locator('html')).toHaveAttribute('lang', 'he');
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
    await expect(page.locator('#game-title')).toContainText('זאב, כבשה וגזר');

    const sceneDir = await page.locator('#rc-scene').evaluate((el) => getComputedStyle(el).direction);
    expect(sceneDir).toBe('ltr');

    // Keyboard: '2' boards sheep, 'c' crosses river
    await page.keyboard.press('2');
    await page.keyboard.press('c');
    await expect(page.locator('#trips-val')).toHaveText('1');
    await expect(page.locator('#right-bank-items .rc-token[data-item="sheep"]')).toBeVisible();

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
    );
    expect(overflow).toBe(false);
    await page.close();
  });
});
