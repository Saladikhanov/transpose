import { mkdirSync, mkdtempSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { loadDataset, sourceHashOf } from './dataset.ts';

const PNG_SIGNATURE = '89504e470d0a1a0a';
const MAX_IMAGE_BYTES = 500 * 1024;

describe('the dataset', () => {
  const entries = loadDataset();

  it('has 20 screens with unique ids', () => {
    expect(entries).toHaveLength(20);
    expect(new Set(entries.map((entry) => entry.label.id)).size).toBe(20);
  });

  it.each(entries.map((entry) => [entry.label.id, entry] as const))('%s has a small PNG', (_id, entry) => {
    const bytes = readFileSync(entry.imagePath);
    expect(bytes.subarray(0, 8).toString('hex')).toBe(PNG_SIGNATURE);
    expect(statSync(entry.imagePath).size).toBeLessThan(MAX_IMAGE_BYTES);
  });

  it.each(entries.map((entry) => [entry.label.id, entry] as const))(
    '%s label is up to date with its HTML',
    (_id, entry) => {
      const hash = sourceHashOf(readFileSync(entry.htmlPath, 'utf8'));
      expect(entry.label.sourceHash, 'Run: pnpm --filter @transpose/evals dataset').toBe(hash);
    },
  );

  it('has at most one primary element on a screen', () => {
    for (const entry of entries) {
      const primary = entry.label.regions
        .flatMap((r) => r.elements)
        .filter((el) => el.emphasis === 'primary');
      expect(primary.length, entry.label.id).toBeLessThanOrEqual(1);
    }
  });

  it('covers the element kinds the plan needs', () => {
    const kinds = new Set(
      entries.flatMap((e) => e.label.regions.flatMap((r) => r.elements.map((el) => el.kind))),
    );
    for (const kind of [
      'heading',
      'text',
      'text-input',
      'checkbox',
      'radio',
      'switch',
      'select',
      'button',
      'link',
      'image',
      'avatar',
      'badge',
      'list-item',
    ]) {
      expect(kinds, kind).toContain(kind);
    }
  });
});

describe('loadDataset', () => {
  it('rejects a label whose id is not its folder name', () => {
    const root = mkdtempSync(join(tmpdir(), 'dataset-'));
    mkdirSync(join(root, 'one'));
    const label = {
      id: 'two',
      title: 'T',
      summary: 'S',
      viewport: { width: 1, height: 1 },
      sourceHash: 'a'.repeat(64),
      regions: [{ role: 'content', label: '', elements: [{ kind: 'text', text: 'x' }] }],
    };
    writeFileSync(join(root, 'one', 'label.json'), JSON.stringify(label));
    expect(() => loadDataset(root)).toThrow('does not match its folder');
  });

  it('rejects a label with an unknown element kind', () => {
    const root = mkdtempSync(join(tmpdir(), 'dataset-'));
    mkdirSync(join(root, 'one'));
    const label = {
      id: 'one',
      title: 'T',
      summary: 'S',
      viewport: { width: 1, height: 1 },
      sourceHash: 'a'.repeat(64),
      regions: [{ role: 'content', label: '', elements: [{ kind: 'table', text: 'x' }] }],
    };
    writeFileSync(join(root, 'one', 'label.json'), JSON.stringify(label));
    expect(() => loadDataset(root)).toThrow();
  });
});
