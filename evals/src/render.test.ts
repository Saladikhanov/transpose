import { chromium, type Browser } from '@playwright/test';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { compareHtml, measureTargets, runAxe } from './render.ts';

/** A browser test is slow when the machine is busy, as it is when `pnpm check` runs every package at once. */
const BROWSER_TEST_MS = 30_000;

let browser: Browser;
beforeAll(async () => {
  browser = await chromium.launch();
}, BROWSER_TEST_MS);
afterAll(async () => {
  await browser.close();
});

async function pageWith(html: string) {
  const context = await browser.newContext({ viewport: { width: 400, height: 300 } });
  const page = await context.newPage();
  await page.setContent(html);
  return page;
}

describe('measureTargets', { timeout: BROWSER_TEST_MS }, () => {
  it('measures each visible control, and skips hidden ones', async () => {
    const page = await pageWith(`
      <button style="width:100px;height:48px">Save</button>
      <a href="#x" style="display:inline-block;width:30px;height:20px">Help</a>
      <input aria-label="Email" style="width:200px;height:44px">
      <button style="display:none">Hidden</button>
      <input type="hidden" value="x">`);
    const targets = await measureTargets(page);
    await page.close();
    expect(targets.map((target) => target.name)).toEqual(['Save', 'Help', 'Email']);
    expect(targets[1]).toMatchObject({ width: 30, height: 20 });
  });
});

describe('runAxe', { timeout: BROWSER_TEST_MS }, () => {
  it('finds a serious violation, and none on a clean page', async () => {
    const bad = await pageWith('<main><img src="data:image/gif;base64,R0lGODlhAQABAAAAACw="></main>');
    const clean = await pageWith('<html lang="en"><title>t</title><main><h1>Hello</h1></main></html>');
    const found = await runAxe(bad);
    const none = await runAxe(clean);
    await bad.close();
    await clean.close();
    expect(found.some((violation) => violation.id === 'image-alt')).toBe(true);
    expect(none.filter((violation) => violation.impact === 'serious')).toEqual([]);
  });
});

describe('compareHtml', () => {
  it('puts the original on the left and the rebuilt screen on the right, with captions', () => {
    const html = compareHtml(Buffer.from('one'), Buffer.from('two'));
    expect(html.indexOf('Original')).toBeLessThan(html.indexOf('Rebuilt'));
    expect(html).toContain(Buffer.from('one').toString('base64'));
    expect(html).toContain(Buffer.from('two').toString('base64'));
  });
});
