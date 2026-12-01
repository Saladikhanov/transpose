import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { fileURLToPath } from 'node:url';

const screenshot = fileURLToPath(new URL('fixtures/sign-in.png', import.meta.url));

async function chooseScreenshot(page: Page): Promise<void> {
  await page.goto('/');
  await page.getByLabel('Screenshot').setInputFiles(screenshot);
}

async function expectNoAxeViolations(page: Page): Promise<void> {
  const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze();
  expect(results.violations.map((violation) => `${violation.id}: ${violation.help}`)).toEqual([]);
}

for (const scheme of ['light', 'dark'] as const) {
  test.describe(`${scheme} mode`, () => {
    test.use({ colorScheme: scheme });

    test('the upload page has no accessibility violations', async ({ page }) => {
      await page.goto('/');
      await expect(page.getByRole('heading', { level: 1 })).toHaveText(
        'Rebuild a screen in your design system',
      );
      await expectNoAxeViolations(page);
    });

    test('the plan review page has no accessibility violations', async ({ page }) => {
      await chooseScreenshot(page);
      await expect(page.getByRole('button', { name: 'Approve plan' })).toBeVisible({ timeout: 15_000 });
      await expectNoAxeViolations(page);
    });
  });
}

test('streams the plan, lets the person edit it, and saves it', async ({ page }) => {
  await chooseScreenshot(page);
  await expect(page.getByText('Sign in (fake provider)')).toBeVisible({ timeout: 15_000 });
  await expect(page.getByRole('button', { name: 'Approve plan' })).toBeVisible();
  await expect(page.getByRole('heading', { level: 2, name: 'Sign-in form' })).toBeVisible();

  await page.getByRole('button', { name: 'Edit: Continue' }).click();
  const dialog = page.getByRole('dialog', { name: 'Edit element' });
  await dialog.getByLabel('Text on the screen').fill('Sign in');
  await dialog.getByRole('combobox', { name: 'Kind' }).click();
  await page.getByRole('option', { name: 'link' }).click();
  await dialog.getByRole('button', { name: 'Save changes' }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByRole('button', { name: 'Edit: Sign in' }).first()).toBeVisible();

  await page.getByRole('button', { name: 'Move up: Keep me signed in' }).click();
  const names = page.getByRole('list').filter({ hasText: 'Keep me signed in' }).getByRole('listitem');
  await expect(names.first()).toContainText('Keep me signed in');

  await page.getByRole('button', { name: 'Edit: name@company.com' }).click();
  await page.getByRole('button', { name: 'Delete element' }).click();
  await expect(page.getByRole('button', { name: 'Edit: name@company.com' })).toHaveCount(0);

  await page.getByRole('button', { name: 'Add element to Title' }).click();
  await page.getByLabel('Text on the screen').fill('Welcome back');
  await page.getByRole('button', { name: 'Add element', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Edit: Welcome back' })).toBeVisible();

  const saved = page.waitForRequest(
    (request) => request.method() === 'PUT' && request.url().endsWith('/plan'),
  );
  await page.getByRole('button', { name: 'Approve plan' }).click();
  const body = (await saved).postDataJSON() as {
    tree: { regions: { elements: { text: string; kind: string }[] }[] };
  };
  const elements = body.tree.regions.map((region) => region.elements.map((e) => `${e.kind}:${e.text}`));
  expect(elements).toEqual([
    ['heading:Sign in', 'text:Use the email you signed up with.', 'text:Welcome back'],
    ['checkbox:Keep me signed in', 'link:Sign in'],
  ]);
  await expect(page.getByRole('heading', { level: 1, name: 'Plan approved' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Edit: Welcome back' })).toHaveCount(0);
});

test('Cancel stops the stream, and Try again finishes it', async ({ page }) => {
  await chooseScreenshot(page);
  await expect(page.getByText(/Found [1-9]\d* elements so far/)).toBeVisible({ timeout: 15_000 });
  await page.getByRole('button', { name: 'Cancel' }).click();
  await expect(page.getByText('Stopped. Nothing was saved.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Approve plan' })).toHaveCount(0);

  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(page.getByRole('button', { name: 'Approve plan' })).toBeVisible({ timeout: 15_000 });
});

test('a file that is not an image is refused before it is sent', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('Screenshot').setInputFiles({
    name: 'notes.txt',
    mimeType: 'text/plain',
    buffer: Buffer.from('not an image'),
  });
  await expect(page.getByText('Choose a PNG, JPEG or WebP image.')).toBeVisible();
});

test('a dialog and a narrow screen have no accessibility violations or sideways scroll', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 });
  await chooseScreenshot(page);
  await expect(page.getByRole('button', { name: 'Approve plan' })).toBeVisible({ timeout: 15_000 });
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);

  await page.getByRole('button', { name: 'Edit: Continue' }).click();
  await expect(page.getByRole('dialog', { name: 'Edit element' })).toBeVisible();
  await expectNoAxeViolations(page);
});
