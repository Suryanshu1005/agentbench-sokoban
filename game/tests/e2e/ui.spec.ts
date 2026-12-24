import { test, expect } from '@playwright/test';
import { LEVELS } from '../../contract/levels';

function mapCharToArrowKey(char: string): string {
  switch (char.toLowerCase()) {
    case 'u':
      return 'ArrowUp';
    case 'd':
      return 'ArrowDown';
    case 'l':
      return 'ArrowLeft';
    case 'r':
      return 'ArrowRight';
    default:
      throw new Error(`Unexpected solution char: ${char}`);
  }
}

test.describe('Sokoban UI', () => {
  test('[AC-20] board renders one cell per square with correct data-kind matching level at load', async ({
    page,
  }) => {
    await page.goto('/');

    const board = page.getByTestId('board');
    await expect(board).toBeVisible();

    // Level 1: 3 rows, 5 cols
    // #####
    // #@$.#
    // #####
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 5; c++) {
        await expect(page.getByTestId(`cell-${r}-${c}`)).toBeVisible();
      }
    }

    // Row 0 walls
    for (let c = 0; c < 5; c++) {
      await expect(page.getByTestId(`cell-0-${c}`)).toHaveAttribute('data-kind', 'wall');
    }

    // Row 1
    await expect(page.getByTestId('cell-1-0')).toHaveAttribute('data-kind', 'wall');
    await expect(page.getByTestId('cell-1-1')).toHaveAttribute('data-kind', 'player');
    await expect(page.getByTestId('cell-1-2')).toHaveAttribute('data-kind', 'box');
    await expect(page.getByTestId('cell-1-3')).toHaveAttribute('data-kind', 'goal');
    await expect(page.getByTestId('cell-1-4')).toHaveAttribute('data-kind', 'wall');

    // Row 2 walls
    for (let c = 0; c < 5; c++) {
      await expect(page.getByTestId(`cell-2-${c}`)).toHaveAttribute('data-kind', 'wall');
    }

    // Check floor cell kind on Level 2
    await page.goto('/?level=2');
    await expect(page.getByTestId('cell-1-2')).toHaveAttribute('data-kind', 'floor');
  });

  test('[AC-21] arrow keys move the player', async ({ page }) => {
    await page.goto('/?level=2');

    // Level 2 player starts at (3, 2), box at (2, 2) with floor at (1, 2)
    await expect(page.getByTestId('cell-3-2')).toHaveAttribute('data-kind', 'player');

    // ArrowUp: push box to (1, 2), player moves to (2, 2)
    await page.keyboard.press('ArrowUp');
    await expect(page.getByTestId('cell-2-2')).toHaveAttribute('data-kind', 'player');
    await expect(page.getByTestId('cell-1-2')).toHaveAttribute('data-kind', 'box');

    // ArrowDown: move back to (3, 2)
    await page.keyboard.press('ArrowDown');
    await expect(page.getByTestId('cell-3-2')).toHaveAttribute('data-kind', 'player');

    // ArrowRight: push box at (3, 3) to (3, 4), player moves to (3, 3)
    await page.keyboard.press('ArrowRight');
    await expect(page.getByTestId('cell-3-3')).toHaveAttribute('data-kind', 'player');
    await expect(page.getByTestId('cell-3-4')).toHaveAttribute('data-kind', 'box');

    // ArrowLeft: move back to (3, 2)
    await page.keyboard.press('ArrowLeft');
    await expect(page.getByTestId('cell-3-2')).toHaveAttribute('data-kind', 'player');
  });

  test('[AC-22] w, a, s, d (lower and upper case) move the player', async ({ page }) => {
    await page.goto('/?level=2');

    // Test lowercase w, s, d, a
    await page.keyboard.press('w');
    await expect(page.getByTestId('cell-2-2')).toHaveAttribute('data-kind', 'player');

    await page.keyboard.press('s');
    await expect(page.getByTestId('cell-3-2')).toHaveAttribute('data-kind', 'player');

    await page.keyboard.press('d');
    await expect(page.getByTestId('cell-3-3')).toHaveAttribute('data-kind', 'player');

    await page.keyboard.press('a');
    await expect(page.getByTestId('cell-3-2')).toHaveAttribute('data-kind', 'player');

    // Test uppercase W, S, D, A
    await page.keyboard.press('W');
    await expect(page.getByTestId('cell-2-2')).toHaveAttribute('data-kind', 'player');

    await page.keyboard.press('S');
    await expect(page.getByTestId('cell-3-2')).toHaveAttribute('data-kind', 'player');

    await page.keyboard.press('D');
    await expect(page.getByTestId('cell-3-3')).toHaveAttribute('data-kind', 'player');

    await page.keyboard.press('A');
    await expect(page.getByTestId('cell-3-2')).toHaveAttribute('data-kind', 'player');
  });

  test('[AC-23] r and R reset the level and counters to initial values', async ({ page }) => {
    await page.goto('/?level=2');

    await page.keyboard.press('w');
    await expect(page.getByTestId('move-count')).toHaveText('1');
    await expect(page.getByTestId('push-count')).toHaveText('1');
    await expect(page.getByTestId('cell-2-2')).toHaveAttribute('data-kind', 'player');

    // Press lowercase 'r'
    await page.keyboard.press('r');
    await expect(page.getByTestId('move-count')).toHaveText('0');
    await expect(page.getByTestId('push-count')).toHaveText('0');
    await expect(page.getByTestId('cell-3-2')).toHaveAttribute('data-kind', 'player');

    // Make another move and test uppercase 'R'
    await page.keyboard.press('w');
    await expect(page.getByTestId('move-count')).toHaveText('1');
    await page.keyboard.press('R');
    await expect(page.getByTestId('move-count')).toHaveText('0');
    await expect(page.getByTestId('push-count')).toHaveText('0');
    await expect(page.getByTestId('cell-3-2')).toHaveAttribute('data-kind', 'player');
  });

  test('[AC-24] u and U undo the last move, including counters', async ({ page }) => {
    await page.goto('/');

    // Move right (push)
    await page.keyboard.press('ArrowRight');
    await expect(page.getByTestId('move-count')).toHaveText('1');
    await expect(page.getByTestId('push-count')).toHaveText('1');
    await expect(page.getByTestId('cell-1-2')).toHaveAttribute('data-kind', 'player');

    // Press lowercase 'u'
    await page.keyboard.press('u');
    await expect(page.getByTestId('move-count')).toHaveText('0');
    await expect(page.getByTestId('push-count')).toHaveText('0');
    await expect(page.getByTestId('cell-1-1')).toHaveAttribute('data-kind', 'player');
    await expect(page.getByTestId('cell-1-2')).toHaveAttribute('data-kind', 'box');

    // Move right again and test uppercase 'U'
    await page.keyboard.press('ArrowRight');
    await expect(page.getByTestId('move-count')).toHaveText('1');
    await page.keyboard.press('U');
    await expect(page.getByTestId('move-count')).toHaveText('0');
    await expect(page.getByTestId('push-count')).toHaveText('0');
    await expect(page.getByTestId('cell-1-1')).toHaveAttribute('data-kind', 'player');
  });

  test('[AC-25] move-count and push-count update on moves and pushes and do not change on blocked moves', async ({
    page,
  }) => {
    await page.goto('/?level=2');

    await expect(page.getByTestId('move-count')).toHaveText('0');
    await expect(page.getByTestId('push-count')).toHaveText('0');

    // Blocked move into wall on the left (col 1 is wall)
    await page.keyboard.press('ArrowLeft');
    await expect(page.getByTestId('move-count')).toHaveText('0');
    await expect(page.getByTestId('push-count')).toHaveText('0');

    // Push move up
    await page.keyboard.press('ArrowUp');
    await expect(page.getByTestId('move-count')).toHaveText('1');
    await expect(page.getByTestId('push-count')).toHaveText('1');

    // Plain walk down
    await page.keyboard.press('ArrowDown');
    await expect(page.getByTestId('move-count')).toHaveText('2');
    await expect(page.getByTestId('push-count')).toHaveText('1');

    // Blocked move into wall below (row 4 is wall)
    await page.keyboard.press('ArrowDown');
    await expect(page.getByTestId('move-count')).toHaveText('2');
    await expect(page.getByTestId('push-count')).toHaveText('1');
  });

  test('[AC-26] playing bundled solution level 1 shows win-message containing Solved, absent before', async ({
    page,
  }) => {
    await page.goto('/');

    await expect(page.getByTestId('win-message')).toHaveCount(0);

    const trivial = LEVELS[0];
    for (const char of trivial.solution) {
      await page.keyboard.press(mapCharToArrowKey(char));
    }

    const winMessage = page.getByTestId('win-message');
    await expect(winMessage).toBeVisible();
    await expect(winMessage).toContainText('Solved');
  });

  test('[AC-26] playing bundled solution level 2 shows win-message', async ({ page }) => {
    await page.goto('/?level=2');

    await expect(page.getByTestId('win-message')).toHaveCount(0);

    const medium = LEVELS[1];
    for (const char of medium.solution) {
      await page.keyboard.press(mapCharToArrowKey(char));
    }

    const winMessage = page.getByTestId('win-message');
    await expect(winMessage).toBeVisible();
    await expect(winMessage).toContainText('Solved');
  });

  test('[AC-27] ?level=N loads Nth bundled level, and invalid or missing N loads level 1', async ({
    page,
  }) => {
    // Missing param loads level 1 (trivial: 3 rows, 5 cols)
    await page.goto('/');
    await expect(page.getByTestId('cell-1-1')).toHaveAttribute('data-kind', 'player');
    await expect(page.getByTestId('cell-3-0')).toHaveCount(0);

    // ?level=1 loads level 1
    await page.goto('/?level=1');
    await expect(page.getByTestId('cell-1-1')).toHaveAttribute('data-kind', 'player');
    await expect(page.getByTestId('cell-3-0')).toHaveCount(0);

    // ?level=2 loads level 2 (medium: 5 rows, 7 cols)
    await page.goto('/?level=2');
    await expect(page.getByTestId('cell-4-6')).toBeVisible();

    // ?level=3 loads level 3 (three-boxes: 7 rows, 8 cols)
    await page.goto('/?level=3');
    await expect(page.getByTestId('cell-6-7')).toBeVisible();

    // Invalid parameters default to level 1
    await page.goto('/?level=0');
    await expect(page.getByTestId('cell-1-1')).toHaveAttribute('data-kind', 'player');
    await expect(page.getByTestId('cell-3-0')).toHaveCount(0);

    // Out of range level (greater than available levels)
    await page.goto('/?level=999');
    await expect(page.getByTestId('cell-1-1')).toHaveAttribute('data-kind', 'player');
    await expect(page.getByTestId('cell-3-0')).toHaveCount(0);

    await page.goto('/?level=abc');
    await expect(page.getByTestId('cell-1-1')).toHaveAttribute('data-kind', 'player');
    await expect(page.getByTestId('cell-3-0')).toHaveCount(0);

    await page.goto('/?level=-1');
    await expect(page.getByTestId('cell-1-1')).toHaveAttribute('data-kind', 'player');
    await expect(page.getByTestId('cell-3-0')).toHaveCount(0);
  });

  test('[AC-28] after winning, move keys do nothing, while u undoes and removes win-message', async ({
    page,
  }) => {
    await page.goto('/');

    // Win level 1
    await page.keyboard.press('ArrowRight');
    const winMessage = page.getByTestId('win-message');
    await expect(winMessage).toBeVisible();

    // Try move keys: arrow keys and wasd
    await page.keyboard.press('ArrowLeft');
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('ArrowUp');
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('w');
    await page.keyboard.press('a');
    await page.keyboard.press('s');
    await page.keyboard.press('d');

    // Counters must not have changed
    await expect(page.getByTestId('move-count')).toHaveText('1');
    await expect(page.getByTestId('push-count')).toHaveText('1');
    await expect(winMessage).toBeVisible();

    // Press u to undo win
    await page.keyboard.press('u');
    await expect(winMessage).toHaveCount(0);
    await expect(page.getByTestId('move-count')).toHaveText('0');
    await expect(page.getByTestId('push-count')).toHaveText('0');
    await expect(page.getByTestId('cell-1-1')).toHaveAttribute('data-kind', 'player');
    await expect(page.getByTestId('cell-1-2')).toHaveAttribute('data-kind', 'box');

    // Win again and test reset after win
    await page.keyboard.press('ArrowRight');
    await expect(winMessage).toBeVisible();
    await page.keyboard.press('r');
    await expect(winMessage).toHaveCount(0);
    await expect(page.getByTestId('move-count')).toHaveText('0');
    await expect(page.getByTestId('push-count')).toHaveText('0');
    await expect(page.getByTestId('cell-1-1')).toHaveAttribute('data-kind', 'player');
  });

  test('[AC-26] navigation controls support restart, previous, and next', async ({ page }) => {
    await page.goto('/');

    await expect(page.getByTestId('previous-button')).toBeDisabled();
    await expect(page.getByTestId('next-button')).toBeDisabled();

    await page.keyboard.press('ArrowRight');
    await expect(page.getByTestId('move-count')).toHaveText('1');
    await page.getByTestId('restart-button').click();
    await expect(page.getByTestId('move-count')).toHaveText('0');

    await page.keyboard.press('ArrowRight');
    await expect(page.getByTestId('next-button')).toBeEnabled();
    await page.getByTestId('next-button').click();
    await expect(page).toHaveURL(/level=2/);
    await expect(page.getByTestId('level-name')).toContainText('Level 2');
    await expect(page.getByTestId('previous-button')).toBeEnabled();

    await page.getByTestId('previous-button').click();
    await expect(page).toHaveURL(/level=1/);
  });

  test('[AC-26] completing the final level shows the end message', async ({ page }) => {
    const lastLevelIndex = LEVELS.length - 1;
    await page.goto(`/?level=${lastLevelIndex + 1}`);

    for (const char of LEVELS[lastLevelIndex].solution) {
      await page.keyboard.press(mapCharToArrowKey(char));
    }

    await expect(page.getByTestId('win-message')).toContainText('Solved');
    await expect(page.getByTestId('end-message')).toBeVisible();
    await expect(page.getByText('The End')).toBeVisible();
    await expect(page.getByTestId('next-button')).toBeDisabled();
  });

  test('[AC-29] player avatar appears after a move', async ({ page }) => {
    await page.goto('/?level=2');

    // Initial position
    await expect(page.getByTestId('cell-3-2')).toHaveAttribute('data-kind', 'player');

    // Move up to (2, 2)
    await page.keyboard.press('ArrowUp');
    await expect(page.getByTestId('cell-2-2')).toHaveAttribute('data-kind', 'player');

    // Move down back to (3, 2)
    await page.keyboard.press('ArrowDown');
    await expect(page.getByTestId('cell-3-2')).toHaveAttribute('data-kind', 'player');

    // Move right to (3, 3)
    await page.keyboard.press('ArrowRight');
    await expect(page.getByTestId('cell-3-3')).toHaveAttribute('data-kind', 'player');

    // Move left back to (3, 2)
    await page.keyboard.press('ArrowLeft');
    await expect(page.getByTestId('cell-3-2')).toHaveAttribute('data-kind', 'player');
  });
});
