import { expect, test, type Page } from '@playwright/test';
import { chooseScreenshot, expectNoAxeViolations } from './helpers.ts';

const BUILT = 'Done. This is your screen in Acme DS.';

async function approvePlan(page: Page): Promise<void> {
  await chooseScreenshot(page);
  await page.getByRole('button', { name: 'Approve plan' }).click({ timeout: 15_000 });
  await expect(page.getByRole('heading', { level: 1, name: 'Plan approved' })).toBeVisible();
}

async function buildScreen(page: Page): Promise<void> {
  await approvePlan(page);
  await page.getByRole('button', { name: 'Build screen' }).click();
  await expect(page.getByText(BUILT)).toBeVisible({ timeout: 20_000 });
}

const frame = (page: Page) => page.frameLocator('iframe[title^="Preview"]');

test('Build screen shows the lookups, then the screen in the preview frame', async ({ page }) => {
  await approvePlan(page);
  await expect(page.getByText('Your plan is saved.')).toBeVisible();
  await page.getByRole('button', { name: 'Build screen' }).click();
  await expect(page.getByText(/Looking up \w+…/)).toBeVisible({ timeout: 15_000 });
  await expect(page.getByText(BUILT)).toBeVisible({ timeout: 20_000 });

  await expect(frame(page).getByRole('heading', { level: 1, name: 'Sign in' })).toBeVisible();
  await expect(frame(page).getByLabel('Email')).toBeVisible();
  await expect(frame(page).getByRole('checkbox', { name: 'Keep me signed in' })).toBeVisible();
  await expect(frame(page).getByRole('button', { name: 'Continue' })).toBeVisible();
  await expect(page.getByText(/problems?$/)).toHaveCount(0);
});

test('Cancel stops Map, and Try again builds the screen', async ({ page }) => {
  await approvePlan(page);
  await page.getByRole('button', { name: 'Build screen' }).click();
  await expect(page.getByText(/Looking up \w+…/)).toBeVisible({ timeout: 15_000 });
  await page.getByRole('button', { name: 'Cancel' }).click();
  await expect(page.getByText('Stopped. Nothing was saved.')).toBeVisible();

  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(page.getByText(BUILT)).toBeVisible({ timeout: 20_000 });
  await expect(frame(page).getByRole('heading', { level: 1, name: 'Sign in' })).toBeVisible();
});

test('the width buttons change the width of the preview frame', async ({ page }) => {
  await buildScreen(page);
  const box = async () => (await page.locator('iframe[title^="Preview"]').boundingBox())?.width ?? 0;
  const desktop = await box();
  await page.getByRole('button', { name: 'Phone' }).click();
  await expect(page.getByRole('button', { name: 'Phone' })).toHaveAttribute('aria-pressed', 'true');
  expect(Math.round(await box())).toBe(390);
  await page.getByRole('button', { name: 'Tablet' }).click();
  expect(Math.round(await box())).toBe(Math.min(768, Math.round(desktop)));
  await page.getByRole('button', { name: 'Desktop' }).click();
  expect(Math.round(await box())).toBe(Math.round(desktop));
});

for (const scheme of ['light', 'dark'] as const) {
  test(`the built screen and its frame have no accessibility violations in ${scheme} mode`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme: scheme });
    await buildScreen(page);
    await expect(frame(page).getByRole('heading', { level: 1, name: 'Sign in' })).toBeVisible();
    await expectNoAxeViolations(page);
  });
}

test('the preview page alone says what it waits for', async ({ page }) => {
  await page.goto('/preview');
  await expect(page.getByText('The screen appears here when the model starts to build it.')).toBeVisible();
  await expectNoAxeViolations(page);
});

test('the built screen has no sideways scroll at 320 px', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 });
  await buildScreen(page);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);
});
