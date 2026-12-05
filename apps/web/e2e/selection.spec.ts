import { expect, test, type Page } from '@playwright/test';
import { chooseScreenshot, expectNoAxeViolations } from './helpers.ts';

const BUILT = 'Done. This is your screen in Acme DS.';

async function builtScreen(page: Page): Promise<void> {
  await chooseScreenshot(page);
  await page.getByRole('button', { name: 'Approve plan' }).click({ timeout: 15_000 });
  await page.getByRole('button', { name: 'Build screen' }).click();
  await expect(page.getByText(BUILT)).toBeVisible({ timeout: 20_000 });
}

const frame = (page: Page) => page.frameLocator('iframe[title^="Preview"]');

test('a click on an element in the preview selects it, and does not use it', async ({ page }) => {
  await builtScreen(page);
  await expect(page.getByText('Click an element in the preview, or choose one from the list.')).toBeVisible();

  await frame(page).getByRole('button', { name: 'Continue' }).click();
  await expect(page.getByText('Selected: Button “Continue”')).toBeVisible();

  await frame(page).getByText('Keep me signed in').click();
  await expect(page.getByText('Selected: Checkbox “Keep me signed in”')).toBeVisible();
  await expect(frame(page).getByRole('checkbox', { name: 'Keep me signed in' })).not.toBeChecked();

  await frame(page).getByRole('heading', { level: 1, name: 'Sign in' }).click();
  await expect(page.getByText('Selected: Heading “Sign in”')).toBeVisible();
});

test('an outline in the frame shows the selected element', async ({ page }) => {
  await builtScreen(page);
  await expect(frame(page).locator('[data-selection-outline]')).toHaveCount(0);
  await frame(page).getByRole('button', { name: 'Continue' }).click();
  const outline = frame(page).locator('[data-selection-outline]');
  await expect(outline).toBeVisible();
  const box = await outline.boundingBox();
  const button = await frame(page).getByRole('button', { name: 'Continue' }).boundingBox();
  expect(box).not.toBeNull();
  expect(button).not.toBeNull();
  expect(box?.x ?? 0).toBeLessThanOrEqual((button?.x ?? 0) + 1);
  expect((box?.x ?? 0) + (box?.width ?? 0)).toBeGreaterThanOrEqual(
    (button?.x ?? 0) + (button?.width ?? 0) - 1,
  );
  expect(box?.y ?? 0).toBeLessThanOrEqual((button?.y ?? 0) + 1);
  expect((box?.y ?? 0) + (box?.height ?? 0)).toBeGreaterThanOrEqual(
    (button?.y ?? 0) + (button?.height ?? 0) - 1,
  );
});

test('a click on an empty place of the screen selects the whole screen', async ({ page }) => {
  await builtScreen(page);
  await frame(page)
    .locator('main')
    .click({ position: { x: 4, y: 4 } });
  await expect(page.getByText('Selected: Centered')).toBeVisible();
});

test('the list selects an element with the keyboard, and Clear selection clears it', async ({ page }) => {
  await builtScreen(page);
  await page.getByText('Choose an element from a list').click();
  const row = page.getByRole('button', { name: 'Centered › Stack › FormField “Email”' });
  await row.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByText('Selected: FormField “Email”')).toBeVisible();
  await expect(row).toHaveAttribute('aria-pressed', 'true');
  await expect(frame(page).locator('[data-selection-outline]')).toBeVisible();

  await page.getByRole('button', { name: 'Clear selection' }).click();
  await expect(page.getByText('Click an element in the preview, or choose one from the list.')).toBeVisible();
  await expect(frame(page).locator('[data-selection-outline]')).toHaveCount(0);
  await expect(row).toHaveAttribute('aria-pressed', 'false');
});

test('with selecting off, the preview works as a screen', async ({ page }) => {
  await builtScreen(page);
  await frame(page).getByRole('button', { name: 'Continue' }).click();
  await page.getByRole('button', { name: 'Select element' }).click();
  await expect(page.getByRole('button', { name: 'Select element' })).toHaveAttribute('aria-pressed', 'false');
  await expect(page.getByText(/Selecting is off/)).toBeVisible();
  await expect(frame(page).locator('[data-selection-outline]')).toHaveCount(0);

  await frame(page).getByRole('checkbox', { name: 'Keep me signed in' }).check();
  await expect(frame(page).getByRole('checkbox', { name: 'Keep me signed in' })).toBeChecked();

  await page.getByRole('button', { name: 'Select element' }).click();
  await expect(page.getByText('Click an element in the preview, or choose one from the list.')).toBeVisible();
});

test('selecting works in the phone width, where the frame is scaled', async ({ page }) => {
  await page.setViewportSize({ width: 900, height: 900 });
  await builtScreen(page);
  await page.getByRole('button', { name: 'Phone' }).click();
  await frame(page).getByRole('button', { name: 'Continue' }).click();
  await expect(page.getByText('Selected: Button “Continue”')).toBeVisible();
});

test('nothing can be selected while the screen is still being built', async ({ page }) => {
  await chooseScreenshot(page);
  await page.getByRole('button', { name: 'Approve plan' }).click({ timeout: 15_000 });
  await page.getByRole('button', { name: 'Build screen' }).click();
  await expect(frame(page).getByRole('heading', { level: 1, name: 'Sign in' })).toBeVisible({
    timeout: 15_000,
  });
  await expect(page.getByRole('button', { name: 'Select element' })).toHaveCount(0);
  await expect(page.getByText(/Selected:/)).toHaveCount(0);
});

for (const scheme of ['light', 'dark'] as const) {
  test(`the preview with a selection has no accessibility violations in ${scheme} mode`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: scheme });
    await builtScreen(page);
    await page.getByText('Choose an element from a list').click();
    await frame(page).getByRole('button', { name: 'Continue' }).click();
    await expect(frame(page).locator('[data-selection-outline]')).toBeVisible();
    await expectNoAxeViolations(page);
  });
}
