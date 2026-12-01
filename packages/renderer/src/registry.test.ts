import builtManifest from '@transpose/manifest/manifest.json' with { type: 'json' };
import { describe, expect, it } from 'vitest';
import { registry } from './registry.ts';

describe('registry', () => {
  it('has exactly the components in the manifest', () => {
    expect(Object.keys(registry).sort()).toEqual(builtManifest.components.map((spec) => spec.name).sort());
  });
});
