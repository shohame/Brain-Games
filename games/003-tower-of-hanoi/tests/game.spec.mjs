import { test, expect } from '@playwright/test';

test.describe('Game 003: Tower of Hanoi', () => {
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
    const card = page.locator('.game-card[data-game-id="003"]');
    await expect(card).toBeVisible();
    await card.locator('a.btn--primary').click();

    await expect(page.locator('#game-title')).toContainText(/Tower of Hanoi|מגדלי האנוי/);
    await expect(page.locator('.hanoi-peg')).toHaveCount(3);

    await page.goto('./games/003-tower-of-hanoi/index.html');
    await expect(page.locator('.hanoi-peg')).toHaveCount(3);

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
    expect(failedResponses).toEqual([]);
  });

  test('plays 3-disk optimal 7-move solution, rejects larger-on-smaller, supports undo/hint/best', async ({ page }) => {
    await page.goto('./games/003-tower-of-hanoi/index.html');
    await page.locator('#disks-select').selectOption('3');
    await expect(page.locator('#min-val')).toHaveText('7');
    await expect(page.locator('[data-peg="0"]')).toHaveAttribute('data-disk-count', '3');

    // Hint highlights optimal first move (0 -> 2)
    await page.locator('#hint-btn').click();
    await expect(page.locator('[data-peg="0"]')).toHaveClass(/hanoi-peg--hint-from/);
    await expect(page.locator('[data-peg="2"]')).toHaveClass(/hanoi-peg--hint-to/);

    // Move 1: 0 -> 2
    await page.locator('[data-peg="0"]').click();
    await page.locator('[data-peg="2"]').click();
    await expect(page.locator('#moves-val')).toHaveText('1');

    // Attempt illegal larger-on-smaller: disk 2 (peg 0) -> peg 2 (disk 1)
    await page.locator('[data-peg="0"]').click();
    await page.locator('[data-peg="2"]').click();
    await expect(page.locator('#moves-val')).toHaveText('1');
    await expect(page.locator('#game-status')).toHaveClass(/game-status--loss/);

    // Test Undo and redo Move 1
    await page.locator('#undo-btn').click();
    await expect(page.locator('#moves-val')).toHaveText('0');
    await expect(page.locator('[data-peg="0"]')).toHaveAttribute('data-disk-count', '3');

    // Play complete 7-move optimal solution
    const seq = [
      [0, 2],
      [0, 1],
      [2, 1],
      [0, 2],
      [1, 0],
      [1, 2],
      [0, 2],
    ];
    for (const [from, to] of seq) {
      await page.locator(`[data-peg="${from}"]`).click();
      await page.locator(`[data-peg="${to}"]`).click();
    }

    await expect(page.locator('#game-status')).toHaveAttribute('data-game-status', 'won');
    await expect(page.locator('#moves-val')).toHaveText('7');
    await expect(page.locator('#best-val')).toHaveText('7');
    await expect(page.locator('[data-peg="2"]')).toHaveAttribute('data-disk-count', '3');

    // Switching to 5 disks updates min moves to 31
    await page.locator('#disks-select').selectOption('5');
    await expect(page.locator('#min-val')).toHaveText('31');
    await expect(page.locator('#moves-val')).toHaveText('0');
  });

  test('supports keyboard controls, Hebrew RTL with LTR board, mobile 375x667, and blocked storage', async ({ context }) => {
    const page = await context.newPage();
    await page.addInitScript(() => {
      Object.defineProperty(window, 'localStorage', {
        get() {
          throw new DOMException('Blocked', 'SecurityError');
        },
      });
    });

    await page.setViewportSize({ width: 375, height: 667 });
    await page.goto('./games/003-tower-of-hanoi/index.html');
    await page.locator('#disks-select').selectOption('3');

    await page.locator('#lang-toggle').click();
    await expect(page.locator('html')).toHaveAttribute('lang', 'he');
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
    await expect(page.locator('#game-title')).toContainText('מגדלי האנוי');

    const stageDir = await page.locator('#hanoi-stage').evaluate((el) => getComputedStyle(el).direction);
    expect(stageDir).toBe('ltr');

    // Digit key controls: '1' then '3' moves top disk from Peg 1 to Peg 3
    await page.keyboard.press('1');
    await page.keyboard.press('3');
    await expect(page.locator('[data-peg="2"]')).toHaveAttribute('data-disk-count', '1');

    // 'z' undoes
    await page.keyboard.press('z');
    await expect(page.locator('[data-peg="2"]')).toHaveAttribute('data-disk-count', '0');

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
    );
    expect(overflow).toBe(false);
    await page.close();
  });
});
