import manifestJson from '@transpose/manifest/manifest.json' with { type: 'json' };
import type { Manifest } from '@transpose/manifest';
import { describe, expect, it } from 'vitest';
import { MAP_TOOL_NAMES, mapTools, toolInputText } from './map-tools.ts';

const manifest = manifestJson as unknown as Manifest;
const signal = new AbortController().signal;

describe('mapTools', () => {
  it('has the two tools of the spec', () => {
    expect(Object.keys(mapTools(manifest))).toEqual([...MAP_TOOL_NAMES]);
  });

  it('searchComponents returns hits for a query and refuses an empty query', () => {
    const { searchComponents } = mapTools(manifest);
    const hits = searchComponents.execute({ query: 'form field' }, signal) as { name: string }[];
    expect(hits[0]?.name).toBe('FormField');
    expect(() => searchComponents.execute({ query: '' }, signal)).toThrow();
  });

  it('getComponentDocs returns the entry, and the real names for a wrong name', () => {
    const { getComponentDocs } = mapTools(manifest);
    expect(getComponentDocs.execute({ name: 'Panel' }, signal)).toMatchObject({ found: true });
    expect(getComponentDocs.execute({ name: 'Carousel' }, signal)).toMatchObject({
      found: false,
      message: expect.stringContaining('Button') as string,
    });
  });
});

describe('toolInputText', () => {
  it('shows the query or the name, cut to 200 characters', () => {
    expect(toolInputText({ query: 'date picker' })).toBe('date picker');
    expect(toolInputText({ name: 'Panel' })).toBe('Panel');
    expect(toolInputText({ name: 'x'.repeat(500) })).toHaveLength(200);
    expect(toolInputText(null)).toBe('');
  });
});
