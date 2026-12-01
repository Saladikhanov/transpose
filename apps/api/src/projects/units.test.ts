import { describe, expect, it } from 'vitest';
import { FAKE_SCREEN, growingPartials } from '../ai/fake-screen.ts';
import { detectImageType } from './image-type.ts';
import { StreamedElements } from './streamed-elements.ts';

describe('detectImageType', () => {
  it.each([
    ['PNG', [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], 'image/png'],
    ['JPEG', [0xff, 0xd8, 0xff, 0xe0], 'image/jpeg'],
    ['WebP', [0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50], 'image/webp'],
  ])('reads %s from its first bytes', (_name, bytes, mimeType) => {
    expect(detectImageType(Uint8Array.from(bytes))?.mimeType).toBe(mimeType);
  });

  it.each([
    ['a PDF', [0x25, 0x50, 0x44, 0x46]],
    ['RIFF that is not WebP', [0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x41, 0x56, 0x45]],
    ['an empty file', []],
  ])('refuses %s', (_name, bytes) => {
    expect(detectImageType(Uint8Array.from(bytes))).toBeUndefined();
  });
});

describe('StreamedElements', () => {
  it('sends each region and element once, only when the next one has started', () => {
    const tracker = new StreamedElements();
    const sent = growingPartials(FAKE_SCREEN).flatMap((partial) => tracker.next(partial));
    const ids = sent.map((item) => (item.type === 'region' ? item.region.id : item.element.id));
    expect(ids).toEqual(['r1', 'e1', 'e2', 'r2', 'e3', 'e4']);
    const rest = tracker
      .next(FAKE_SCREEN, true)
      .map((item) => (item.type === 'region' ? item.region.id : item.element.id));
    expect(rest).toEqual(['e5']);
  });

  it('does not send an element whose text may still grow', () => {
    const tracker = new StreamedElements();
    const partial = {
      regions: [
        { id: 'r1', role: 'form', label: 'Form', elements: [{ id: 'e1', kind: 'button', text: 'Con' }] },
      ],
    };
    expect(tracker.next(partial).map((item) => item.type)).toEqual(['region']);
  });

  it('skips a region with a cut label or a partial kind', () => {
    const tracker = new StreamedElements();
    const partial = {
      regions: [
        { id: 'r1', role: 'for', label: 'Sign', elements: [] },
        {
          id: 'r2',
          role: 'form',
          label: 'Form',
          elements: [
            { id: 'e1', kind: 'butt', text: 'x' },
            { id: 'e2', kind: 'text', text: 'y' },
          ],
        },
      ],
    };
    expect(
      tracker.next(partial).map((item) => (item.type === 'region' ? item.region.id : item.element.id)),
    ).toEqual(['r2']);
  });

  it('sends a repeated id only once', () => {
    const tracker = new StreamedElements();
    const element = { id: 'e1', kind: 'text', text: 'Same' };
    const tree = { regions: [{ id: 'r1', role: 'content', label: 'A', elements: [element, element] }] };
    expect(tracker.next(tree, true).filter((item) => item.type === 'element')).toHaveLength(1);
  });

  it('works when the model writes keys in another order', () => {
    const tracker = new StreamedElements();
    const tree = {
      regions: [
        { elements: [{ text: 'Hi', kind: 'heading', id: 'e1' }], label: 'Top', role: 'header', id: 'r1' },
      ],
    };
    expect(tracker.next(tree, true).map((item) => item.type)).toEqual(['region', 'element']);
  });
});
