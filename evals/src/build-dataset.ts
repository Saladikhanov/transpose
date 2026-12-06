import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from '@playwright/test';
import { DATASET_DIR, labelSchema, sourceHashOf } from './dataset.ts';
import { extractLabel } from './extract-label.ts';

/** Makes `screenshot.png` and `label.json` for each screen folder from its `screen.html`. Run `pnpm format` first, so the hash is of the final file. */
async function main(): Promise<void> {
  const ids = readdirSync(DATASET_DIR, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort();
  const browser = await chromium.launch();
  try {
    for (const id of ids) {
      const folder = join(DATASET_DIR, id);
      const html = readFileSync(join(folder, 'screen.html'), 'utf8');
      const viewport = /data-viewport="(\d+)x(\d+)"/.exec(html);
      if (viewport?.[1] === undefined || viewport[2] === undefined)
        throw new Error(`${id}: no data-viewport.`);
      const size = { width: Number(viewport[1]), height: Number(viewport[2]) };
      const context = await browser.newContext({
        viewport: size,
        deviceScaleFactor: 1,
        reducedMotion: 'reduce',
      });
      const page = await context.newPage();
      await page.setContent(html);
      const extracted = await extractLabel(page);
      const label = labelSchema.parse({ id, ...extracted, viewport: size, sourceHash: sourceHashOf(html) });
      await page.screenshot({ path: join(folder, 'screenshot.png'), fullPage: true });
      mkdirSync(folder, { recursive: true });
      writeFileSync(join(folder, 'label.json'), `${JSON.stringify(label, null, 2)}\n`);
      await context.close();
      const elementCount = label.regions.flatMap((region) => region.elements).length;
      console.log(`${id}: ${String(label.regions.length)} regions, ${String(elementCount)} elements`);
    }
  } finally {
    await browser.close();
  }
}

await main();
