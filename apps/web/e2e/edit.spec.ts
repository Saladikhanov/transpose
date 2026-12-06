import { expect, test, type Page } from '@playwright/test';
import { chooseScreenshot, expectNoAxeViolations } from './helpers.ts';

const BUILT = 'Done. This is your screen in Acme DS.';
const YELLOW = 'rgb(255, 211, 105)';

async function builtScreen(page: Page): Promise<void> {
  await chooseScreenshot(page);
  await page.getByRole('button', { name: 'Approve plan' }).click({ timeout: 15_000 });
  await page.getByRole('button', { name: 'Build screen' }).click();
  await expect(page.getByText(BUILT)).toBeVisible({ timeout: 20_000 });
}

const frame = (page: Page) => page.frameLocator('iframe[title^="Preview"]');

async function ask(page: Page, instruction: string): Promise<void> {
  await page.getByLabel('What should change?').fill(instruction);
  await page.getByRole('button', { name: 'Ask for a change' }).click();
}

const saves = (page: Page) => {
  const bodies: { tree: unknown }[] = [];
  page.on('response', (response) => {
    const request = response.request();
    if (
      request.method() === 'PUT' &&
      request.url().endsWith('/component-tree') &&
      response.status() === 200
    ) {
      bodies.push(request.postDataJSON() as { tree: unknown });
    }
  });
  return bodies;
};

const names = (tree: unknown): string[] => {
  const node = tree as { component?: string; children?: unknown[] };
  return [
    node.component ?? '',
    ...(node.children ?? []).flatMap((child) => (typeof child === 'string' ? [] : names(child))),
  ];
};

test('a proposed change shows before and after, and nothing changes until Apply', async ({ page }) => {
  const saved = saves(page);
  await builtScreen(page);
  const button = frame(page).getByRole('button', { name: 'Continue' });
  await expect(button).toHaveCSS('background-color', YELLOW);
  await button.click();
  await expect(page.getByText('Selected: Button “Continue”')).toBeVisible();

  await ask(page, 'Make this button secondary');
  await expect(page.getByRole('button', { name: 'Apply change' })).toBeVisible({ timeout: 15_000 });
  await expect(page.getByText('Make the selected button secondary.')).toBeVisible();
  await expect(
    page.getByText('Change Stack › Button › props.variant: "primary" → "secondary"'),
  ).toBeVisible();
  await expect(page.getByText('The screen changes only when you apply it.')).toBeVisible();
  await expect(frame(page).getByRole('button', { name: 'Continue' })).toHaveCSS('background-color', YELLOW);
  expect(saved).toHaveLength(0);
});

test('Discard closes the card and changes nothing', async ({ page }) => {
  const saved = saves(page);
  await builtScreen(page);
  await frame(page).getByRole('button', { name: 'Continue' }).click();
  await ask(page, 'Make this button secondary');
  await page.getByRole('button', { name: 'Discard' }).click({ timeout: 15_000 });
  await expect(page.getByRole('button', { name: 'Apply change' })).toHaveCount(0);
  await expect(page.getByLabel('What should change?')).toBeFocused();
  await expect(frame(page).getByRole('button', { name: 'Continue' })).toHaveCSS('background-color', YELLOW);
  expect(saved).toHaveLength(0);
});

test('Apply changes the preview and saves the tree, and Undo puts it back', async ({ page }) => {
  const saved = saves(page);
  await builtScreen(page);
  await frame(page).getByRole('button', { name: 'Continue' }).click();
  await ask(page, 'Make this button secondary');
  await page.getByRole('button', { name: 'Apply change' }).click({ timeout: 15_000 });
  await expect(page.getByText('Change applied.')).toBeVisible();
  await expect(page.locator('div[tabindex="-1"]').filter({ hasText: 'Change applied.' })).toBeFocused();
  await expect(frame(page).getByRole('button', { name: 'Continue' })).not.toHaveCSS(
    'background-color',
    YELLOW,
  );
  expect(saved).toHaveLength(1);
  await expect(page.getByRole('button', { name: 'Apply change' })).toHaveCount(0);

  await page.getByRole('button', { name: 'Undo last change' }).click();
  await expect(page.getByText('Change undone.')).toBeVisible();
  await expect(page.locator('div[tabindex="-1"]').filter({ hasText: 'Change undone.' })).toBeFocused();
  await expect(frame(page).getByRole('button', { name: 'Continue' })).toHaveCSS('background-color', YELLOW);
  expect(saved).toHaveLength(2);
  expect(JSON.stringify(saved[1]?.tree)).toContain('"variant":"primary"');
  expect(JSON.stringify(saved[0]?.tree)).toContain('"variant":"secondary"');
  await expect(page.getByRole('button', { name: 'Undo last change' })).toBeDisabled();
});

test('a removed element goes from the preview and from the saved tree, and Undo brings it back', async ({
  page,
}) => {
  const saved = saves(page);
  await builtScreen(page);
  await frame(page).getByText('Keep me signed in').click();
  await ask(page, 'Remove this checkbox');
  await expect(page.getByText('Remove Checkbox "Keep me signed in" from Centered › Stack')).toBeVisible({
    timeout: 15_000,
  });
  await page.getByRole('button', { name: 'Apply change' }).click();
  await expect(frame(page).getByRole('checkbox')).toHaveCount(0);
  expect(names(saved[0]?.tree)).not.toContain('Checkbox');

  await page.getByRole('button', { name: 'Undo last change' }).click();
  await expect(frame(page).getByRole('checkbox', { name: 'Keep me signed in' })).toBeVisible();
  expect(names(saved[1]?.tree)).toContain('Checkbox');
});

test('a new element is added next to the selected one, chosen from the list', async ({ page }) => {
  await builtScreen(page);
  await page.getByRole('button', { name: 'Choose an element from a list' }).click();
  await page.getByRole('button', { name: 'FormField “Email” in Stack, Centered' }).click();
  await ask(page, 'Add a phone field below');
  await expect(page.getByText(/Add FormField "Phone" to Centered › Stack, at position 4/)).toBeVisible({
    timeout: 15_000,
  });
  await page.getByRole('button', { name: 'Apply change' }).click();
  await expect(frame(page).getByLabel('Phone')).toBeVisible();
});

test('when the model cannot make a valid change, the page says so and the screen stays', async ({ page }) => {
  const saved = saves(page);
  await builtScreen(page);
  await frame(page).getByRole('heading', { level: 1, name: 'Sign in' }).click();
  await ask(page, 'Do something');
  await expect(page.getByText(/could not make a valid change/)).toBeVisible({ timeout: 20_000 });
  await expect(page.getByRole('button', { name: 'Try again' })).toBeFocused();
  await expect(page.getByRole('button', { name: 'Apply change' })).toHaveCount(0);
  expect(saved).toHaveLength(0);
});

test('Cancel stops the question, and nothing changes', async ({ page }) => {
  await builtScreen(page);
  await frame(page).getByRole('button', { name: 'Continue' }).click();
  await ask(page, 'Make this button secondary');
  await page.getByRole('button', { name: 'Cancel' }).click();
  await expect(page.getByText('Stopped. Nothing was changed.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Apply change' })).toHaveCount(0);
});

test('choosing another element drops a change that was not applied', async ({ page }) => {
  await builtScreen(page);
  await frame(page).getByRole('button', { name: 'Continue' }).click();
  await ask(page, 'Make this button secondary');
  await expect(page.getByRole('button', { name: 'Apply change' })).toBeVisible({ timeout: 15_000 });
  await frame(page).getByRole('heading', { level: 1, name: 'Sign in' }).click();
  await expect(page.getByText('Selected: Heading “Sign in”')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Apply change' })).toHaveCount(0);
});

for (const scheme of ['light', 'dark'] as const) {
  test(`the proposed change card has no accessibility violations in ${scheme} mode`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: scheme });
    await builtScreen(page);
    await frame(page).getByRole('button', { name: 'Continue' }).click();
    await ask(page, 'Make this button secondary');
    await expect(page.getByRole('button', { name: 'Apply change' })).toBeVisible({ timeout: 15_000 });
    await expectNoAxeViolations(page);
  });
}

test('the edit form and the card have no sideways scroll at 320 px', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 800 });
  await builtScreen(page);
  await page.getByRole('button', { name: 'Choose an element from a list' }).click();
  await page.getByRole('button', { name: 'Button “Continue” in Stack, Centered' }).click();
  await ask(page, 'Make this button secondary');
  await expect(page.getByRole('button', { name: 'Apply change' })).toBeVisible({ timeout: 15_000 });
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth),
  ).toBeLessThanOrEqual(0);
});

test('when the server does not save an applied change, the screen stays as it was and the card stays', async ({
  page,
}) => {
  await builtScreen(page);
  await frame(page).getByRole('button', { name: 'Continue' }).click();
  await ask(page, 'Make this button secondary');
  await expect(page.getByRole('button', { name: 'Apply change' })).toBeVisible({ timeout: 15_000 });
  await page.route('**/component-tree', (route) =>
    route.fulfill({
      status: 400,
      json: { statusCode: 400, message: 'The tree does not match the design system.' },
    }),
  );
  await page.getByRole('button', { name: 'Apply change' }).click();
  await expect(page.getByText('The tree does not match the design system.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Apply change' })).toBeVisible();
  await expect(frame(page).getByRole('button', { name: 'Continue' })).toHaveCSS('background-color', YELLOW);
  await expect(page.getByText('Change applied.')).toHaveCount(0);
});

test('when the server refuses an Undo, the screen and the saved screen stay the same', async ({ page }) => {
  const saved = saves(page);
  await builtScreen(page);
  await frame(page).getByRole('button', { name: 'Continue' }).click();
  await ask(page, 'Make this button secondary');
  await page.getByRole('button', { name: 'Apply change' }).click({ timeout: 15_000 });
  await expect(page.getByText('Change applied.')).toBeVisible();
  await page.route('**/component-tree', (route) =>
    route.fulfill({
      status: 400,
      json: { statusCode: 400, message: 'The tree does not match the design system.' },
    }),
  );
  await page.getByRole('button', { name: 'Undo last change' }).click();
  await expect(page.getByText(/Undo stops here/)).toBeVisible();
  await expect(page.getByText('Change undone.')).toHaveCount(0);
  await expect(frame(page).getByRole('button', { name: 'Continue' })).not.toHaveCSS(
    'background-color',
    YELLOW,
  );
  expect(saved).toHaveLength(1);
});

test('a long unbroken summary from the model wraps, with no sideways scroll at 320 px', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 800 });
  await builtScreen(page);
  await page.route('**/api/projects/*/screens/*/edit', async (route) => {
    const screenId = /screens\/([^/]+)\/edit/.exec(route.request().url())?.[1] ?? '';
    const events = [
      { type: 'step.started', step: 'edit' },
      { type: 'screen.started', screenId },
      {
        type: 'patch.proposed',
        screenId,
        summary: 'A'.repeat(280),
        patch: [{ op: 'add', path: '/children/0/children/4/props/aria-label', value: 'B'.repeat(200) }],
      },
      { type: 'done' },
    ];
    const body = events
      .map(
        (event, id) =>
          `id: ${String(id)}\nevent: ${event.type}\ndata: ${JSON.stringify({ ...event, id })}\n\n`,
      )
      .join('');
    await route.fulfill({ status: 200, headers: { 'content-type': 'text/event-stream' }, body });
  });
  await page.getByRole('button', { name: 'Choose an element from a list' }).click();
  await page.getByRole('button', { name: 'Button “Continue” in Stack, Centered' }).click();
  await ask(page, 'Anything');
  await expect(page.getByRole('button', { name: 'Apply change' })).toBeVisible({ timeout: 15_000 });
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth),
  ).toBeLessThanOrEqual(0);
});
