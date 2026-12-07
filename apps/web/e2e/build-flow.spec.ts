import { expect, test, type Page } from '@playwright/test';
import { expectNoAxeViolations, stageScreenshots } from './helpers.ts';

const BUILT = 'Done. This is your screen in Acme DS.';
const strip = (page: Page) => page.getByRole('navigation', { name: 'Screens of the flow' });
const tab = (page: Page, number: number) =>
  strip(page).getByRole('button', { name: new RegExp(`^Screen ${String(number)},`) });

async function startFlow(page: Page, count: number): Promise<void> {
  await stageScreenshots(page, ['one.png', 'two.png', 'three.png'].slice(0, count));
  await page.getByRole('button', { name: 'Start' }).click();
}

async function approve(page: Page, number: number): Promise<void> {
  await tab(page, number).click();
  await page.getByRole('button', { name: 'Approve plan' }).click({ timeout: 20_000 });
  await expect(page.getByRole('heading', { level: 1, name: 'Plan approved' })).toBeVisible();
}

for (const scheme of ['light', 'dark'] as const) {
  test.describe(`${scheme} mode`, () => {
    test.use({ colorScheme: scheme });

    test('a built flow has no accessibility violations', async ({ page }) => {
      await startFlow(page, 2);
      await approve(page, 1);
      await approve(page, 2);
      await page.getByRole('button', { name: 'Build 2 approved screens' }).click();
      await expect(tab(page, 1)).toHaveAccessibleName('Screen 1, Built', { timeout: 30_000 });
      await expect(page.getByText(BUILT).filter({ visible: true })).toBeVisible();
      await expectNoAxeViolations(page);
    });
  });
}

test('one Build click builds every approved screen, one after another, and skips a screen that is not approved', async ({
  page,
}) => {
  const requests: string[] = [];
  page.on('request', (request) => {
    if (request.url().endsWith('/map')) requests.push(request.url());
  });
  await startFlow(page, 3);
  await approve(page, 1);
  await approve(page, 2);
  await expect(page.getByRole('button', { name: 'Build 2 approved screens' })).toBeVisible();

  await page.getByRole('button', { name: 'Build 2 approved screens' }).click();
  await expect(tab(page, 1)).toHaveAccessibleName('Screen 1, Building…');
  await expect(tab(page, 2)).toHaveAccessibleName('Screen 2, Waiting to build');
  await expect(tab(page, 1)).toHaveAccessibleName('Screen 1, Built', { timeout: 30_000 });
  await expect(tab(page, 2)).toHaveAccessibleName('Screen 2, Built', { timeout: 30_000 });
  expect(requests).toHaveLength(2);
  await expect(tab(page, 3)).toHaveAccessibleName('Screen 3, Ready to review');

  await tab(page, 2).click();
  await expect(page.getByText(BUILT).filter({ visible: true })).toBeVisible();
  await expect(
    page.frameLocator('iframe[title^="Preview"]:visible').getByRole('heading', { name: 'Sign in' }),
  ).toBeVisible();

  await approve(page, 3);
  await expect(page.getByRole('button', { name: 'Build 1 approved screen' })).toBeVisible();
});

test('Cancel stops one screen, and the next one is still built', async ({ page }) => {
  await startFlow(page, 2);
  await approve(page, 1);
  await approve(page, 2);
  await page.getByRole('button', { name: 'Build 2 approved screens' }).click();
  await tab(page, 1).click();
  await page.getByRole('button', { name: 'Cancel' }).click();
  await expect(tab(page, 1)).toHaveAccessibleName('Screen 1, Build stopped');
  await expect(tab(page, 2)).toHaveAccessibleName('Screen 2, Built', { timeout: 30_000 });

  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(tab(page, 1)).toHaveAccessibleName('Screen 1, Built', { timeout: 30_000 });
});

test('a screen that waits to be built can be cancelled', async ({ page }) => {
  await startFlow(page, 2);
  await approve(page, 1);
  await approve(page, 2);
  await page.getByRole('button', { name: 'Build 2 approved screens' }).click();
  await tab(page, 2).click();
  await expect(page.getByText('This screen is built after the one before it.')).toBeVisible();
  await page.getByRole('button', { name: 'Cancel' }).click();
  await expect(tab(page, 2)).toHaveAccessibleName('Screen 2, Build stopped');
  await expect(tab(page, 1)).toHaveAccessibleName('Screen 1, Built', { timeout: 30_000 });
});

test('Start over during a Build leaves no stopped state for the next flow', async ({ page }) => {
  await startFlow(page, 1);
  await page.getByRole('button', { name: 'Approve plan' }).click({ timeout: 20_000 });
  await page.getByRole('button', { name: 'Build screen' }).click();
  await expect(page.getByText(/Looking up|Starting/)).toBeVisible({ timeout: 15_000 });
  await page.getByRole('button', { name: 'Start over' }).click();

  await stageScreenshots(page, ['again.png'], false);
  await page.getByRole('button', { name: 'Start' }).click();
  await page.getByRole('button', { name: 'Approve plan' }).click({ timeout: 20_000 });
  await expect(page.getByRole('button', { name: 'Build screen' })).toBeVisible();
  await expect(page.getByText('Stopped. Nothing was saved.')).toHaveCount(0);
});

test('a Map failure shows Try again and does not stop the next screen', async ({ page }) => {
  let failed = false;
  await page.route('**/map', async (route) => {
    if (failed) return route.continue();
    failed = true;
    return route.fulfill({
      status: 502,
      contentType: 'application/json',
      body: JSON.stringify({ message: 'The model is busy. Try again in a minute.' }),
    });
  });
  await startFlow(page, 2);
  await approve(page, 1);
  await approve(page, 2);
  await page.getByRole('button', { name: 'Build 2 approved screens' }).click();
  await expect(tab(page, 1)).toHaveAccessibleName('Screen 1, Build failed', { timeout: 20_000 });
  await expect(tab(page, 2)).toHaveAccessibleName('Screen 2, Built', { timeout: 30_000 });
  await tab(page, 1).click();
  await expect(page.getByText('The model is busy. Try again in a minute.')).toBeVisible();
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(tab(page, 1)).toHaveAccessibleName('Screen 1, Built', { timeout: 30_000 });
});

test('an Analyze failure shows Try again on that screen and the next screen is read', async ({ page }) => {
  let failed = false;
  await page.route('**/analyze', async (route) => {
    if (failed) return route.continue();
    failed = true;
    return route.fulfill({
      status: 502,
      contentType: 'application/json',
      body: JSON.stringify({ message: 'The model is busy. Try again in a minute.' }),
    });
  });
  await startFlow(page, 2);
  await expect(tab(page, 1)).toHaveAccessibleName('Screen 1, Failed', { timeout: 20_000 });
  await expect(tab(page, 2)).toHaveAccessibleName('Screen 2, Ready to review', { timeout: 20_000 });
  await tab(page, 1).click();
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(tab(page, 1)).toHaveAccessibleName('Screen 1, Ready to review', { timeout: 20_000 });
});

test('chat edits work on the second screen of a flow', async ({ page }) => {
  await startFlow(page, 2);
  await approve(page, 1);
  await approve(page, 2);
  await page.getByRole('button', { name: 'Build 2 approved screens' }).click();
  await expect(tab(page, 2)).toHaveAccessibleName('Screen 2, Built', { timeout: 40_000 });
  await tab(page, 2).click();
  const frame = page.frameLocator('iframe[title^="Preview"]:visible');
  await frame.getByRole('button', { name: 'Continue' }).click();
  await page.getByLabel('What should change?').filter({ visible: true }).fill('Make this button secondary');
  await page.getByRole('button', { name: 'Ask for a change' }).filter({ visible: true }).click();
  await page.getByRole('button', { name: 'Apply change' }).click({ timeout: 15_000 });
  await expect(page.getByText('Change applied.').filter({ visible: true })).toBeVisible();
  await tab(page, 1).click();
  await expect(page.getByText('Change applied.').filter({ visible: true })).toHaveCount(0);
});
