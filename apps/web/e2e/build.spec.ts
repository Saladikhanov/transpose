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

test('the preview grows before the build is done, and the final tree replaces it', async ({ page }) => {
  await approvePlan(page);
  await page.getByRole('button', { name: 'Build screen' }).click();
  await expect(frame(page).getByRole('heading', { level: 1, name: 'Sign in' })).toBeVisible({
    timeout: 15_000,
  });
  await expect(page.getByText(BUILT)).toHaveCount(0);
  await expect(frame(page).getByRole('button', { name: 'Continue' })).toHaveCount(0);
  await expect(page.getByText(BUILT)).toBeVisible({ timeout: 20_000 });
  await expect(frame(page).getByRole('button', { name: 'Continue' })).toBeVisible();
});

test('Cancel stops Map, hides the unfinished preview, and Try again builds the screen', async ({ page }) => {
  await approvePlan(page);
  await page.getByRole('button', { name: 'Build screen' }).click();
  await expect(page.getByText(/Looking up \w+…/)).toBeVisible({ timeout: 15_000 });
  await expect(frame(page).getByRole('heading', { level: 1, name: 'Sign in' })).toBeVisible({
    timeout: 15_000,
  });
  await page.getByRole('button', { name: 'Cancel' }).click();
  await expect(page.getByText('Stopped. Nothing was saved.')).toBeVisible();
  await expect(page.locator('iframe[title^="Preview"]')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Try again' })).toBeFocused();

  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(page.getByText(BUILT)).toBeVisible({ timeout: 20_000 });
  await expect(frame(page).getByRole('heading', { level: 1, name: 'Sign in' })).toBeVisible();
});

const viewportWidth = (page: Page) =>
  page
    .locator('iframe[title^="Preview"]')
    .evaluate((element) => (element as HTMLIFrameElement).contentWindow?.innerWidth);

test('the width buttons give the frame a real screen width, scaled to fit the column', async ({ page }) => {
  await buildScreen(page);
  const column =
    (await page.locator('iframe[title^="Preview"]').locator('xpath=../..').boundingBox())?.width ?? 0;
  const shown = async () =>
    Math.round((await page.locator('iframe[title^="Preview"]').boundingBox())?.width ?? 0);
  await page.getByRole('button', { name: 'Phone' }).click();
  await expect(page.getByRole('button', { name: 'Phone' })).toHaveAttribute('aria-pressed', 'true');
  expect(await viewportWidth(page)).toBe(390);
  await page.getByRole('button', { name: 'Tablet' }).click();
  expect(await viewportWidth(page)).toBe(768);
  await page.getByRole('button', { name: 'Desktop' }).click();
  expect(await viewportWidth(page)).toBe(1280);
  expect(await shown()).toBeLessThanOrEqual(Math.round(column));
});

test('Start over while building does not leave a stopped state for the next screenshot', async ({ page }) => {
  await approvePlan(page);
  await page.getByRole('button', { name: 'Build screen' }).click();
  await expect(page.getByText(/Looking up \w+…/)).toBeVisible({ timeout: 15_000 });
  await page.getByRole('button', { name: 'Start over' }).click();
  await chooseScreenshot(page);
  await page.getByRole('button', { name: 'Approve plan' }).click({ timeout: 15_000 });
  await expect(page.getByRole('button', { name: 'Build screen' })).toBeVisible();
  await expect(page.getByText('Stopped. Nothing was saved.')).toHaveCount(0);
});

test('the preview page has a content security policy that blocks other addresses', async ({ request }) => {
  const response = await request.get('/preview');
  const policy = response.headers()['content-security-policy'] ?? '';
  expect(policy).toContain("img-src 'self' data: blob:");
  expect(policy).toContain("connect-src 'self'");
  expect(policy).toContain("frame-ancestors 'self'");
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

test('the built screen has no sideways scroll at 320 px, in the page and in the frame', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 });
  await buildScreen(page);
  const overflow = () => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  for (const name of ['Phone', 'Tablet', 'Desktop']) {
    await page.getByRole('button', { name }).click();
    expect(await overflow()).toBeLessThanOrEqual(0);
    const inside = await page.locator('iframe[title^="Preview"]').evaluate((element) => {
      const root = (element as HTMLIFrameElement).contentDocument?.documentElement;
      return root === undefined ? 0 : root.scrollWidth - root.clientWidth;
    });
    expect(inside).toBeLessThanOrEqual(0);
  }
});
