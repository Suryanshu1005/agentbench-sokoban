import { expect, test } from '@playwright/test';
import { LEVELS } from '../../contract/levels';

const ARROW: Record<string, string> = { u: 'ArrowUp', d: 'ArrowDown', l: 'ArrowLeft', r: 'ArrowRight' };

test.describe('Assist features', () => {
  test('hint shows the next solution move and offers a restart once off-track', async ({ page }) => {
    await page.goto('/?level=2');
    const status = page.getByTestId('assist-status');

    await page.keyboard.press('h');
    await expect(status).toContainText('push up');
    await expect(page.getByTestId('cell-2-2')).toHaveClass(/is-hint/);

    await page.keyboard.press('ArrowRight');
    await expect(status).toBeEmpty();
    await page.getByTestId('hint-button').click();
    await expect(status).toContainText('left the reference path');

    await status.getByRole('button', { name: 'Restart' }).click();
    await expect(page.getByTestId('move-count')).toHaveText('0');
    await page.keyboard.press('h');
    await expect(status).toContainText('push up');
  });

  test('watch replays the solution, can pause, and stop restores the game', async ({ page }) => {
    test.setTimeout(30_000);
    await page.goto('/?level=3');
    await page.keyboard.press('ArrowLeft');
    await expect(page.getByTestId('move-count')).toHaveText('1');

    await page.getByTestId('watch-button').click();
    await expect(page.getByTestId('move-count')).not.toHaveText('0');
    await page.getByTestId('replay-pause').click();
    const paused = await page.getByTestId('move-count').textContent();
    await page.waitForTimeout(700);
    await expect(page.getByTestId('move-count')).toHaveText(paused ?? '');

    await page.keyboard.press('ArrowLeft');
    await expect(page.getByTestId('move-count')).toHaveText(paused ?? '');

    await page.getByTestId('replay-pause').click();
    await expect(page.getByTestId('win-message')).toContainText('Reference solution', { timeout: 10_000 });
    await expect(page.getByTestId('move-count')).toHaveText(String(LEVELS[2].solution.length));

    await page.getByTestId('replay-stop').click();
    await expect(page.getByTestId('win-message')).toHaveCount(0);
    await expect(page.getByTestId('move-count')).toHaveText('1');
  });

  test('solving awards stars and saves the best run for the ghost', async ({ page }) => {
    await page.goto('/?level=2');
    await expect(page.getByTestId('best-run')).toHaveText('No best run yet');
    await expect(page.getByTestId('ghost-button')).toBeDisabled();

    for (const letter of LEVELS[1].solution) await page.keyboard.press(ARROW[letter.toLowerCase()]);
    await expect(page.getByTestId('win-stars')).toContainText('New best');
    await expect(page.getByTestId('win-stars').locator('.text-clay')).toHaveCount(3);

    await page.reload();
    await expect(page.getByTestId('best-run')).toContainText(`Best ${LEVELS[1].solution.length}`);
    const ghost = page.getByTestId('ghost-button');
    await expect(ghost).toBeEnabled();
    await ghost.click();
    await expect(ghost).toHaveAttribute('aria-pressed', 'true');

    await page.keyboard.press('ArrowUp');
    await expect(page.locator('.ghost-marker')).toHaveCount(1);
  });

  test('a tampered best run in storage is ignored', async ({ page }) => {
    await page.goto('/?level=2');
    await page.evaluate(() => localStorage.setItem('sokoban.best.v1.medium', JSON.stringify({ letters: 'U' })));
    await page.reload();
    await expect(page.getByTestId('best-run')).toHaveText('No best run yet');
  });

  test('warns when a crate is pushed into a non-goal corner', async ({ page }) => {
    await page.goto('/?level=4');
    const warning = page.getByRole('alert');
    await expect(warning).toBeHidden();

    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('ArrowLeft');
    await expect(warning).toContainText('stuck in a corner');
    await expect(page.getByTestId('cell-2-1')).toHaveClass(/is-stuck/);

    await warning.getByRole('button', { name: /Undo/ }).click();
    await expect(warning).toBeHidden();
  });
});
