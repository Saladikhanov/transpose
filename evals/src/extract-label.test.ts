import { chromium, type Browser } from '@playwright/test';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { extractLabel } from './extract-label.ts';

let browser: Browser;

beforeAll(async () => {
  browser = await chromium.launch();
});

afterAll(async () => {
  await browser.close();
});

async function extract(body: string): ReturnType<typeof extractLabel> {
  const page = await browser.newPage();
  try {
    await page.setContent(
      `<!doctype html><title>T</title><meta name="description" content="S"><body>${body}</body>`,
    );
    return await extractLabel(page);
  } finally {
    await page.close();
  }
}

describe('extractLabel', () => {
  it('reads regions, elements, text, label and emphasis', async () => {
    const label = await extract(
      `<section data-region="form"><span data-el="text">Email</span><input data-el="text-input" data-label="Email" placeholder="you@example.com"><button data-el="button" data-emphasis="primary">Go</button></section>`,
    );
    expect(label.regions).toEqual([
      {
        role: 'form',
        label: '',
        elements: [
          { kind: 'text', text: 'Email' },
          { kind: 'text-input', text: 'you@example.com', label: 'Email' },
          { kind: 'button', text: 'Go', emphasis: 'primary' },
        ],
      },
    ]);
  });

  it('collapses spaces and uses an empty data-text', async () => {
    const label = await extract(
      `<section data-region="content"><p data-el="text">  one   two </p><i data-el="icon" data-text="">x</i></section>`,
    );
    expect(label.regions[0]?.elements.map((element) => element.text)).toEqual(['one two', '']);
  });

  it('reads text as the screenshot shows it, with the effect of CSS', async () => {
    const label = await extract(
      `<section data-region="content"><p data-el="heading" style="text-transform:uppercase">Messages</p></section>`,
    );
    expect(label.regions[0]?.elements[0]?.text).toBe('MESSAGES');
  });

  it.each([
    [
      'text outside an element',
      `<section data-region="content"><p>Loose</p><b data-el="text">a</b></section>`,
      'Text outside',
    ],
    [
      'a field outside an element',
      `<section data-region="content"><input placeholder="Hidden"><b data-el="text">a</b></section>`,
      'A field with text',
    ],
    ['an element outside a region', `<b data-el="text">a</b>`, 'outside every region'],
    [
      'an element inside an element',
      `<section data-region="content"><div data-el="list-item"><b data-el="text">a</b></div></section>`,
      'inside another element',
    ],
    [
      'a region inside a region',
      `<section data-region="content"><div data-region="list"><b data-el="text">a</b></div></section>`,
      'inside another region',
    ],
    [
      'a data-text that is not the visible text',
      `<section data-region="content"><b data-el="text" data-text="other">a</b></section>`,
      'is not the visible text',
    ],
    [
      'a label that is not visible',
      `<section data-region="form"><input data-el="text-input" data-label="Email" placeholder="x"></section>`,
      'is not visible on the page',
    ],
    [
      'an element with no size',
      `<section data-region="content"><b data-el="text" style="display:none">a</b></section>`,
      'not visible',
    ],
  ])('throws for %s', async (_name, body, message) => {
    await expect(extract(body)).rejects.toThrow(message);
  });
});
