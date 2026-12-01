import { describe, expect, it } from 'vitest';
import { semanticTreeSchema, type SemanticTree } from './semantic-tree.ts';
import { SseParser, toSse } from './sse.ts';
import type { StreamEvent } from './events.ts';

const tree: SemanticTree = {
  screen: { title: 'Sign in', summary: 'A form to sign in with email.' },
  regions: [
    {
      id: 'r1',
      role: 'form',
      label: 'Sign-in form',
      elements: [
        { id: 'e1', kind: 'heading', text: 'Sign in' },
        { id: 'e2', kind: 'text-input', label: 'Email', text: 'name@company.com' },
        { id: 'e3', kind: 'button', text: 'Continue', emphasis: 'primary' },
      ],
    },
  ],
};

const screenId = '0b8f5c1e-6a4e-4f0b-9f3a-2d6c7e8f9a01';

describe('semanticTreeSchema', () => {
  it('accepts the plan example', () => {
    expect(semanticTreeSchema.safeParse(tree).success).toBe(true);
  });

  it('rejects an invented element kind', () => {
    const invented = structuredClone(tree) as unknown as { regions: { elements: { kind: string }[] }[] };
    const first = invented.regions[0]?.elements[0];
    if (first !== undefined) first.kind = 'carousel';
    expect(semanticTreeSchema.safeParse(invented).success).toBe(false);
  });

  it('rejects extra keys and a screen with no regions', () => {
    expect(semanticTreeSchema.safeParse({ ...tree, component: 'Panel' }).success).toBe(false);
    expect(semanticTreeSchema.safeParse({ ...tree, regions: [] }).success).toBe(false);
  });
});

describe('SSE', () => {
  const events: StreamEvent[] = [
    { id: 0, type: 'step.started', step: 'analyze' },
    { id: 1, type: 'region.found', screenId, region: { id: 'r1', role: 'form', label: 'Sign-in form' } },
    {
      id: 2,
      type: 'element.found',
      screenId,
      regionId: 'r1',
      element: { id: 'e1', kind: 'heading', text: 'Sign in' },
    },
    { id: 3, type: 'screen.done', screenId, tree },
    { id: 4, type: 'done' },
  ];

  it('reads back every event it writes', () => {
    const parser = new SseParser();
    const parsed = parser.push(events.map(toSse).join(''));
    expect(parsed).toEqual(events.map((event) => ({ ok: true, event })));
  });

  it('keeps a message that is split across chunks', () => {
    const text = events.map(toSse).join('');
    const parser = new SseParser();
    const parsed = Array.from({ length: text.length }, (_, index) => text.slice(index, index + 1)).flatMap(
      (piece) => parser.push(piece),
    );
    expect(parsed.map((item) => (item.ok ? item.event.type : 'error'))).toEqual(
      events.map((event) => event.type),
    );
  });

  it('reports a message with an unknown event type', () => {
    const [parsed] = new SseParser().push('data: {"id":0,"type":"map.done"}\n\n');
    expect(parsed?.ok).toBe(false);
  });
});
