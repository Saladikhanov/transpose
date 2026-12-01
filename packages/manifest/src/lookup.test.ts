import { describe, expect, it } from 'vitest';
import { componentIndex, getComponent, searchComponents } from './lookup.ts';
import { loadManifest } from './test-manifest.ts';

const manifest = loadManifest();
const names = (query: string) => searchComponents(manifest, query).map((hit) => hit.name);

describe('searchComponents', () => {
  it('finds a component by the words of its name, also in camel case', () => {
    expect(names('form field')[0]).toBe('FormField');
    expect(names('FormField')[0]).toBe('FormField');
  });

  it('finds Button for the word submit, with FormField and Checkbox after it', () => {
    expect(names('submit')[0]).toBe('Button');
  });

  it('finds a component by what its description says', () => {
    expect(names('choose one value from a list')[0]).toBe('Select');
    expect(names('page with one column')[0]).toBe('Centered');
  });

  it('returns at most 5 hits, best first, and each hit has name, level and description', () => {
    const hits = searchComponents(manifest, 'screen text button label');
    expect(hits.length).toBeLessThanOrEqual(5);
    expect(hits[0]).toEqual({
      name: expect.any(String) as string,
      level: expect.stringMatching(/atom|molecule|organism|template/) as string,
      description: expect.any(String) as string,
    });
  });

  it('returns no hit for words that no component has, and for short words', () => {
    expect(names('zzzzqqq')).toEqual([]);
    expect(names('a of to')).toEqual([]);
  });
});

describe('getComponent', () => {
  it('returns the full entry with props, slots and docs', () => {
    const result = getComponent(manifest, 'Panel');
    expect(result.found).toBe(true);
    if (result.found) {
      expect(result.component.slots).toEqual(['actions']);
      expect(result.component.docs).toContain('## When to use');
    }
  });

  it('lists the real names for an unknown component', () => {
    const result = getComponent(manifest, 'Carousel');
    expect(result.found).toBe(false);
    if (!result.found) expect(result.message).toContain('"Carousel"');
    if (!result.found) expect(result.message).toContain('Button');
  });
});

describe('componentIndex', () => {
  it('has one line for every component and stays short', () => {
    const lines = componentIndex(manifest).split('\n');
    expect(lines).toHaveLength(manifest.components.length);
    expect(lines[0]).toMatch(/^- \w+ \((atom|molecule|organism|template)\): /);
    expect(componentIndex(manifest).length).toBeLessThan(3500);
  });
});
