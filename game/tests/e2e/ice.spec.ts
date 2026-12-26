import { expect, test } from '@playwright/test';
import { applyLetters } from '../../src/assist';
import { ICE_LEVELS } from '../../src/chapters';
import { parseLevel, step } from '../../src/index';
import { makeStep, parseTerrain } from '../../src/mechanics';

const ARROW: Record<string, string> = { u: 'ArrowUp', d: 'ArrowDown', l: 'ArrowLeft', r: 'ArrowRight' };

// Shortest prefix of level 1's solution whose last push slides a crate.
function firstSlide() {
  const level = ICE_LEVELS[0];
  const start = parseLevel(level.xsb);
  const iceStep = makeStep(parseTerrain(level.ice));
  for (let n = 1; n <= level.solution.length; n++) {
    const prefix = level.solution.slice(0, n);
    const withIce = applyLetters(start, prefix, iceStep);
    if (JSON.stringify(withIce.boxes) !== JSON.stringify(applyLetters(start, prefix, step).boxes)) return { prefix, withIce };
  }
  throw new Error('level 1 never slides a crate');
}

test.describe('Ice chapter', () => {
  test('is reachable from the chapter tabs and shows the lesson and ice', async ({ page }) => {
    await page.goto('/');
    await page.getByTestId('chapter-ice').click();
    await expect(page).toHaveURL(/chapter=ice&level=1/);
    await expect(page.getByTestId('lesson')).toContainText(ICE_LEVELS[0].lesson ?? '');
    await expect(page.locator('[data-testid="board"] .is-ice')).toHaveCount(parseTerrain(ICE_LEVELS[0].ice).ice.size);
  });

  test('a push slides the crate across the ice', async ({ page }) => {
    const { prefix, withIce } = firstSlide();
    await page.goto('/?chapter=ice&level=1');
    for (const letter of prefix) await page.keyboard.press(ARROW[letter.toLowerCase()]);
    for (const box of withIce.boxes) {
      await expect(page.getByTestId(`cell-${box.row}-${box.col}`)).toHaveAttribute('data-kind', /^box/);
    }
    await expect(page.getByTestId('move-count')).toHaveText(String(withIce.moves));
    await expect(page.getByTestId('push-count')).toHaveText(String(withIce.pushes));
  });

  for (const [i, level] of ICE_LEVELS.entries()) {
    test(`level ${i + 1} (${level.name}) is solved by its reference solution`, async ({ page }) => {
      await page.goto(`/?chapter=ice&level=${i + 1}`);
      for (const letter of level.solution) await page.keyboard.press(ARROW[letter.toLowerCase()]);
      await expect(page.getByTestId('win-message')).toContainText('Solved');
      if (i === ICE_LEVELS.length - 1) await expect(page.getByTestId('end-message')).toContainText('Ice chapter complete');
    });
  }

  test('next level keeps the chapter in the URL', async ({ page }) => {
    await page.goto('/?chapter=ice&level=1');
    for (const letter of ICE_LEVELS[0].solution) await page.keyboard.press(ARROW[letter.toLowerCase()]);
    await page.getByTestId('next-button').click();
    await expect(page).toHaveURL(/chapter=ice&level=2/);
  });
});
