import type { Page } from '@playwright/test';
import type { Label } from './dataset.ts';

/** The label of a screen without the fields that come from the file: id and source hash. */
export type ExtractedLabel = Pick<Label, 'title' | 'summary' | 'regions'>;

/**
 * Reads the label from a page that follows the rules of `evals/README.md`:
 * `data-region` marks a region, `data-el` marks an element, and no visible text is outside an element.
 * It runs in the browser, so it uses only the page and no import.
 */
export async function extractLabel(page: Page): Promise<ExtractedLabel> {
  return page.evaluate(() => {
    const clean = (value: string | null | undefined): string => (value ?? '').replace(/\s+/g, ' ').trim();
    const textOf = (element: Element): string => {
      const explicit = element.getAttribute('data-text');
      if (explicit !== null) return clean(explicit);
      if (element instanceof HTMLInputElement) return clean(element.value || element.placeholder);
      if (element instanceof HTMLSelectElement) return clean(element.selectedOptions[0]?.textContent);
      return clean(element.textContent);
    };

    const regions = Array.from(document.querySelectorAll('[data-region]'));
    const elements = Array.from(document.querySelectorAll('[data-el]'));
    for (const element of elements) {
      if (element.parentElement?.closest('[data-el]'))
        throw new Error('An element is inside another element.');
      if (!element.closest('[data-region]'))
        throw new Error(`An element is outside every region: ${textOf(element)}`);
    }
    const loose = document.body.cloneNode(true) as HTMLElement;
    loose.querySelectorAll('[data-el], style, script').forEach((node) => {
      node.remove();
    });
    if (clean(loose.textContent) !== '')
      throw new Error(`Text outside an element: "${clean(loose.textContent)}"`);

    return {
      title: clean(document.title),
      summary: clean(document.querySelector('meta[name="description"]')?.getAttribute('content')),
      regions: regions.map((region) => ({
        role: region.getAttribute('data-region') as Label['regions'][number]['role'],
        label: clean(region.getAttribute('data-label')),
        elements: Array.from(region.querySelectorAll('[data-el]')).map((element) => {
          const label = clean(element.getAttribute('data-label'));
          return {
            kind: element.getAttribute('data-el') as Label['regions'][number]['elements'][number]['kind'],
            text: textOf(element),
            ...(label === '' ? {} : { label }),
          };
        }),
      })),
    };
  });
}
