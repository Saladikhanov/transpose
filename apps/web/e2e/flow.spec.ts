import { expect, test, type Page } from '@playwright/test';
import { expectNoAxeViolations, stageScreenshots } from './helpers.ts';

const NAMES = ['one.png', 'two.png', 'three.png'];
const strip = (page: Page) => page.getByRole('navigation', { name: 'Screens of the flow' });

for (const scheme of ['light', 'dark'] as const) {
  test.describe(`${scheme} mode`, () => {
    test.use({ colorScheme: scheme });

    test('the staging list and the strip have no accessibility violations', async ({ page }) => {
      await stageScreenshots(page, NAMES);
      await expect(page.getByRole('button', { name: 'Remove: two.png' })).toBeVisible();
      await expectNoAxeViolations(page);
      await page.getByRole('button', { name: 'Start' }).click();
      await expect(strip(page).getByRole('button', { name: /Screen 3/ })).toBeVisible();
      await expect(page.getByRole('button', { name: 'Approve plan' })).toBeVisible({ timeout: 15_000 });
      await expectNoAxeViolations(page);
    });
  });
}

test('the person orders and removes screenshots, then Start reads each screen in order', async ({ page }) => {
  await stageScreenshots(page, NAMES);
  const items = page.getByRole('listitem').filter({ hasText: '.png' });
  await expect(items).toHaveCount(3);
  await page.getByRole('button', { name: 'Move up: three.png' }).click();
  await expect(items.nth(1)).toContainText('2. three.png');
  await page.getByRole('button', { name: 'Remove: one.png' }).click();
  await expect(items).toHaveCount(2);
  await expect(items.first()).toContainText('1. three.png');

  await page.getByRole('button', { name: 'Start' }).click();
  await expect(page.getByAltText('Screenshot: three.png')).toBeVisible();
  await expect(page.getByAltText('Screenshot: two.png')).toBeHidden();
  await expect(strip(page).getByRole('button')).toHaveCount(2);
  await expect(page.getByRole('button', { name: 'Approve plan' })).toBeVisible({ timeout: 15_000 });
  await expect(strip(page).getByRole('button', { name: /Screen 2, (Waiting|Reading…)/ })).toBeVisible();
  await strip(page)
    .getByRole('button', { name: /Screen 2/ })
    .click();
  await expect(strip(page).getByRole('button', { name: 'Screen 2, Ready to review' })).toBeVisible({
    timeout: 15_000,
  });
  await expect(page.getByRole('button', { name: 'Approve plan' })).toBeVisible();
});

test('a stopped screen does not stop the next one, and Try again reads it alone', async ({ page }) => {
  await stageScreenshots(page, ['one.png', 'two.png']);
  await page.getByRole('button', { name: 'Start' }).click();
  await expect(page.getByText(/Found [1-9]\d* elements so far/)).toBeVisible({ timeout: 15_000 });
  await page.getByRole('button', { name: 'Cancel' }).click();
  await expect(page.getByText('Stopped. Nothing was saved.')).toBeVisible();
  await expect(strip(page).getByRole('button', { name: 'Screen 1, Stopped' })).toBeVisible();
  await expect(strip(page).getByRole('button', { name: 'Screen 2, Ready to review' })).toBeVisible({
    timeout: 15_000,
  });

  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(page.getByRole('button', { name: 'Approve plan' })).toBeVisible({ timeout: 15_000 });
  await expect(strip(page).getByRole('button', { name: 'Screen 1, Ready to review' })).toBeVisible();
});

test('Try again on a screen that was stopped while it waited reads it once, after the others', async ({
  page,
}) => {
  const requests: string[] = [];
  page.on('request', (request) => {
    if (request.url().endsWith('/analyze')) requests.push(request.url());
  });
  await stageScreenshots(page, ['one.png', 'two.png', 'three.png']);
  await page.getByRole('button', { name: 'Start' }).click();
  await strip(page)
    .getByRole('button', { name: /Screen 3/ })
    .click();
  await expect(strip(page).getByRole('button', { name: /Screen 3/ })).toBeFocused();
  await page.getByRole('button', { name: 'Cancel' }).click();
  await expect(strip(page).getByRole('button', { name: 'Screen 3, Stopped' })).toBeVisible();
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(strip(page).getByRole('button', { name: 'Screen 3, Ready to review' })).toBeVisible({
    timeout: 20_000,
  });
  await expect(strip(page).getByRole('button', { name: 'Screen 1, Ready to review' })).toBeVisible();
  await expect(strip(page).getByRole('button', { name: 'Screen 2, Ready to review' })).toBeVisible();
  expect(requests).toHaveLength(3);
});

test('after Remove, the focus stays in the list', async ({ page }) => {
  await stageScreenshots(page, ['one.png', 'two.png', 'three.png']);
  await page.getByRole('button', { name: 'Remove: two.png' }).click();
  await expect(page.getByRole('button', { name: 'Remove: three.png' })).toBeFocused();
});

test('a long file name and a narrow screen cause no sideways scroll', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 });
  await stageScreenshots(page, [`${'a'.repeat(120)}.png`, 'two.png']);
  await expect(page.getByRole('button', { name: 'Start' })).toBeVisible();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);
});

test('more than 5 files: the extra file is left out and the person is told', async ({ page }) => {
  await stageScreenshots(page, ['1.png', '2.png', '3.png', '4.png', '5.png', '6.png']);
  await expect(page.getByRole('listitem').filter({ hasText: '.png' })).toHaveCount(5);
  await expect(page.getByText('A flow has at most 5 screenshots. 6.png was not added.')).toBeVisible();
});

test('Start over clears the flow and shows the first page again', async ({ page }) => {
  await stageScreenshots(page, ['one.png', 'two.png']);
  await page.getByRole('button', { name: 'Start' }).click();
  await expect(page.getByRole('button', { name: 'Approve plan' })).toBeVisible({ timeout: 15_000 });
  await page.getByRole('button', { name: 'Start over' }).first().click();
  await expect(
    page.getByRole('heading', { level: 1, name: 'Rebuild a flow in your design system' }),
  ).toBeVisible();
  await expect(page.getByRole('button', { name: 'Start' })).toHaveCount(0);
});
