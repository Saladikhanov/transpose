import AxeBuilder from '@axe-core/playwright';
import { expect, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const screenshot = fileURLToPath(new URL('fixtures/sign-in.png', import.meta.url));

/** Opens the app, chooses the fixture screenshot and starts. */
export async function chooseScreenshot(page: Page): Promise<void> {
  await page.goto('/');
  await page.getByLabel('Screenshots').setInputFiles(screenshot);
  await page.getByRole('button', { name: 'Start' }).click();
}

/** Opens the app (unless `reload` is false) and puts `names.length` copies of the fixture in the staging list, one for each name. It does not start. */
export async function stageScreenshots(page: Page, names: string[], reload = true): Promise<void> {
  if (reload) await page.goto('/');
  const buffer = readFileSync(screenshot);
  await page
    .getByLabel('Screenshots')
    .setInputFiles(names.map((name) => ({ name, mimeType: 'image/png', buffer })));
}

/** Checks the page, and the frames in it, for WCAG 2.1 AA violations. */
export async function expectNoAxeViolations(page: Page): Promise<void> {
  const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze();
  expect(results.violations.map((violation) => `${violation.id}: ${violation.help}`)).toEqual([]);
}
