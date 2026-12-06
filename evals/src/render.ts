import AxeBuilder from '@axe-core/playwright';
import type { Browser, Page } from '@playwright/test';
import type { AxeViolation, TargetBox } from './scorers/quality-score.ts';

/** The message that the preview page accepts (`PREVIEW_TREE` in `apps/web/src/lib/preview-messages.ts`). */
const PREVIEW_TREE_TYPE = 'transpose:preview-tree';

/** The text that the preview page shows before it gets a tree (`apps/web/src/components/preview-screen.tsx`). */
const PLACEHOLDER_TEXT = 'The screen appears here when the model starts to build it.';

/** The controls that a person taps or clicks. */
const TARGET_SELECTOR = [
  'a[href]',
  'button',
  'input:not([type="hidden"])',
  'select',
  'textarea',
  '[role="button"]',
  '[role="checkbox"]',
  '[role="radio"]',
  '[role="switch"]',
  '[role="tab"]',
  '[role="combobox"]',
].join(', ');

/** What the browser found in one rendered screen. */
export interface RenderedScreen {
  readonly png: Buffer;
  readonly violations: AxeViolation[];
  readonly targets: TargetBox[];
}

/** Measures every visible control of the page, in CSS pixels. */
export async function measureTargets(page: Page): Promise<TargetBox[]> {
  return page.evaluate((selector) => {
    return Array.from(document.querySelectorAll(selector)).flatMap((element) => {
      const box = element.getBoundingClientRect();
      if (box.width === 0 || box.height === 0) return [];
      const name =
        element.getAttribute('aria-label') ?? (element instanceof HTMLElement ? element.innerText : '');
      const label = name.replace(/\s+/g, ' ').trim() || element.tagName.toLowerCase();
      return [{ name: label.slice(0, 60), width: box.width, height: box.height }];
    });
  }, TARGET_SELECTOR);
}

/** Runs axe on the page and keeps the rule id and the impact of each violation. */
export async function runAxe(page: Page): Promise<AxeViolation[]> {
  const result = await new AxeBuilder({ page }).analyze();
  return result.violations.map((violation) => ({ id: violation.id, impact: violation.impact }));
}

/**
 * Draws a component tree with the real renderer: it opens `/preview` of the web app and sends the tree to it.
 * At the top level of a window, `window.parent` is the window itself, so the page accepts its own message.
 * Then it takes a full-page screenshot, runs axe and measures the controls.
 */
export async function renderTree(
  browser: Browser,
  webUrl: string,
  tree: unknown,
  viewport: { readonly width: number; readonly height: number },
): Promise<RenderedScreen> {
  const context = await browser.newContext({ viewport, deviceScaleFactor: 1, reducedMotion: 'reduce' });
  try {
    const page = await context.newPage();
    await page.goto(`${webUrl}/preview`, { waitUntil: 'networkidle' });
    let drawn = false;
    for (let attempt = 0; attempt < 3 && !drawn; attempt += 1) {
      await page.evaluate(
        ([type, value]) => {
          window.postMessage({ type, tree: value }, window.location.origin);
        },
        [PREVIEW_TREE_TYPE, tree] as const,
      );
      drawn = await page
        .waitForFunction((placeholder) => !document.body.innerText.includes(placeholder), PLACEHOLDER_TEXT, {
          timeout: 3000,
        })
        .then(() => true)
        .catch(() => false);
    }
    if (!drawn) throw new Error('The preview page did not draw the tree.');
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(250);
    const png = await page.screenshot({ fullPage: true });
    return { png, violations: await runAxe(page), targets: await measureTargets(page) };
  } finally {
    await context.close();
  }
}

/** The HTML that puts the original on the left and the rebuilt screen on the right, with a caption over each. */
export function compareHtml(original: Buffer, rebuilt: Buffer): string {
  const source = (image: Buffer): string => `data:image/png;base64,${image.toString('base64')}`;
  return `<!doctype html><meta charset="utf-8"><style>
    *{box-sizing:border-box;margin:0}
    body{display:flex;gap:32px;align-items:flex-start;padding:24px;background:#fff;font:600 18px system-ui,sans-serif;width:fit-content}
    figure{width:640px}
    figcaption{margin-bottom:8px;color:#111}
    img{display:block;width:100%;height:auto;border:2px solid #888}
  </style>
  <figure><figcaption>Original</figcaption><img src="${source(original)}"></figure>
  <figure><figcaption>Rebuilt</figcaption><img src="${source(rebuilt)}"></figure>`;
}

/** Makes one picture of the original and the rebuilt screen side by side, for the judge. */
export async function composeComparison(
  browser: Browser,
  original: Buffer,
  rebuilt: Buffer,
): Promise<Buffer> {
  const context = await browser.newContext({ viewport: { width: 1400, height: 900 } });
  try {
    const page = await context.newPage();
    await page.setContent(compareHtml(original, rebuilt));
    await page.waitForLoadState('load');
    return await page.screenshot({ fullPage: true });
  } finally {
    await context.close();
  }
}
