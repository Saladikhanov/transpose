import AxeBuilder from '@axe-core/playwright';
import { expect, type Page } from '@playwright/test';
import { fileURLToPath } from 'node:url';

const screenshot = fileURLToPath(new URL('fixtures/sign-in.png', import.meta.url));

/** Opens the app and chooses the fixture screenshot. */
export async function chooseScreenshot(page: Page): Promise<void> {
  await page.goto('/');
  await page.getByLabel('Screenshot').setInputFiles(screenshot);
}

/** Checks the page, and the frames in it, for WCAG 2.1 AA violations. */
export async function expectNoAxeViolations(page: Page): Promise<void> {
  const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze();
  expect(results.violations.map((violation) => `${violation.id}: ${violation.help}`)).toEqual([]);
}
