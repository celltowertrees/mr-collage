import { test, expect } from '@playwright/test';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const FIXTURE = path.join(__dirname, 'fixtures', 'orange-square.png');

test.describe('Mobile layout and neutral zero-radius chrome', () => {
  test('docks contextual controls at the bottom on mobile and keeps popups inside the viewport', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/');
    await page.evaluate(() => localStorage.clear());
    await page.reload();

    // Primary bar stays compact at the top; no context bar until an object is selected.
    const primaryBox = await page.locator('.toolbar-primary').boundingBox();
    expect(primaryBox).not.toBeNull();
    expect(primaryBox!.y).toBeLessThanOrEqual(2);
    expect(primaryBox!.height).toBeLessThanOrEqual(56);
    await expect(page.locator('.toolbar-context')).toHaveCount(0);

    // Upload an image so the contextual inspector appears at the bottom edge.
    await page.locator('input[type="file"]').setInputFiles(FIXTURE);
    await expect(page.getByTitle('Bring to Front')).toBeVisible();

    const contextBox = await page.locator('.toolbar-context').boundingBox();
    expect(contextBox).not.toBeNull();
    expect(contextBox!.y + contextBox!.height).toBeGreaterThanOrEqual(840);
    expect(contextBox!.height).toBeLessThanOrEqual(60);

    // Touch targets are at least 36px tall on mobile.
    const btnBox = await page.getByTitle('Select (V)').boundingBox();
    expect(btnBox!.height).toBeGreaterThanOrEqual(36);

    // Opening Blend Mode from the bottom bar flips the popup upward inside the viewport.
    await page.getByTitle('Blend Mode').click();
    const menu = page.getByRole('menu');
    await expect(menu).toBeVisible();
    const menuBox = await menu.boundingBox();
    expect(menuBox).not.toBeNull();
    expect(menuBox!.x).toBeGreaterThanOrEqual(0);
    expect(menuBox!.x + menuBox!.width).toBeLessThanOrEqual(390);
    expect(menuBox!.y).toBeGreaterThanOrEqual(0);
    expect(menuBox!.y + menuBox!.height).toBeLessThanOrEqual(844);

    // Zero border radius on buttons and popups.
    const radii = await page.evaluate(() => {
      const btn = document.querySelector('.toolbar-btn')!;
      const popup = document.querySelector('[role="menu"]')!;
      return {
        btn: getComputedStyle(btn).borderRadius,
        popup: getComputedStyle(popup).borderRadius,
      };
    });
    expect(radii.btn).toBe('0px');
    expect(radii.popup).toBe('0px');
  });

  test('two-finger pinch zooms the canvas on touch devices', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/');
    await page.evaluate(() => localStorage.clear());
    await page.reload();

    await page.locator('input[type="file"]').setInputFiles(FIXTURE);
    await expect(page.getByTitle('Bring to Front')).toBeVisible();

    await page.evaluate(() => {
      const target = document.querySelector('.canvas-container')!;
      const makeTouch = (id: number, x: number, y: number) =>
        new Touch({ identifier: id, target, clientX: x, clientY: y, pageX: x, pageY: y });
      const fire = (type: string, pts: [number, number][]) => {
        const touches = pts.map(([x, y], i) => makeTouch(i + 1, x, y));
        target.dispatchEvent(
          new TouchEvent(type, {
            bubbles: true,
            cancelable: true,
            touches,
            targetTouches: touches,
            changedTouches: touches,
          })
        );
      };
      fire('touchstart', [[150, 400], [240, 400]]);
      fire('touchmove', [[100, 400], [290, 400]]);
      fire('touchend', []);
    });

    await expect
      .poll(async () => page.evaluate(() => JSON.parse(localStorage.getItem('mr-collage-state') ?? '{}').stageScale))
      .toBeGreaterThan(1.5);
  });
});
