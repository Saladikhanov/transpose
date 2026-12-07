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
    { id: 4, type: 'step.started', step: 'map' },
    { id: 5, type: 'tool.called', name: 'getComponentDocs', input: 'Panel' },
    { id: 6, type: 'map.partial', screenId, tree: { component: 'Panel', props: { title: 'Sign in' } } },
    { id: 7, type: 'map.done', screenId, tree: { component: 'Panel', children: ['Hi'] }, fallback: false },
    { id: 8, type: 'step.started', step: 'edit' },
    {
      id: 9,
      type: 'patch.proposed',
      screenId,
      summary: 'Make the button secondary.',
      patch: [{ op: 'replace', path: '/children/0/props/variant', value: 'secondary' }],
    },
    { id: 10, type: 'step.started', step: 'links' },
    {
      id: 11,
      type: 'links.proposed',
      links: [
        {
          fromScreenId: screenId,
          pointer: '/children/0',
          toScreenId: screenId,
          reason: 'The button opens the next step.',
        },
      ],
      dropped: 1,
    },
    { id: 12, type: 'done' },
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
    const [parsed] = new SseParser().push('data: {"id":0,"type":"map.exploded"}\n\n');
    expect(parsed?.ok).toBe(false);
  });

  it('rejects a Map event with no tree, an unknown tool, an unknown step, a long tool input, an empty patch, a long summary, a link with a bad screen id or an empty pointer and a negative count of dropped links', () => {
    const messages = [
      `data: {"id":0,"type":"map.done","screenId":"${screenId}","fallback":false}\n\n`,
      `data: {"id":1,"type":"tool.called","name":"deleteEverything","input":"x"}\n\n`,
      'data: {"id":2,"type":"step.started","step":"export"}\n\n',
      `data: ${JSON.stringify({ id: 3, type: 'tool.called', name: 'searchComponents', input: 'x'.repeat(201) })}\n\n`,
      `data: ${JSON.stringify({ id: 4, type: 'patch.proposed', screenId, summary: 'x', patch: [] })}\n\n`,
      `data: ${JSON.stringify({ id: 5, type: 'patch.proposed', screenId, summary: 'x'.repeat(301), patch: [{ op: 'remove', path: '/a' }] })}\n\n`,
      `data: ${JSON.stringify({ id: 6, type: 'links.proposed', links: [{ fromScreenId: 'x', pointer: '', toScreenId: screenId, reason: 'r' }], dropped: 0 })}\n\n`,
      `data: ${JSON.stringify({ id: 7, type: 'links.proposed', links: [], dropped: -1 })}\n\n`,
      `data: ${JSON.stringify({ id: 8, type: 'links.proposed', links: [{ fromScreenId: screenId, pointer: '', toScreenId: screenId, reason: 'r' }], dropped: 0 })}\n\n`,
    ];
    const parsed = messages.flatMap((message) => new SseParser().push(message));
    expect(parsed.map((item) => item.ok)).toEqual([
      false,
      false,
      false,
      false,
      false,
      false,
      false,
      false,
      false,
    ]);
  });

  it('skips comments and retry lines', () => {
    const parser = new SseParser();
    expect(parser.push(': ping\n\nretry: 3000\n\n')).toEqual([]);
    expect(parser.push(toSse({ id: 9, type: 'done' }))).toEqual([
      { ok: true, event: { id: 9, type: 'done' } },
    ]);
  });

  it('handles CRLF split across chunks and a lone CR', () => {
    const parser = new SseParser();
    const parsed = [
      ...parser.push('data: {"id":0,"type":"done"}\r'),
      ...parser.push('\n\r\n'),
      ...parser.push('data: {"id":1,"type":"done"}\r\r'),
      ...parser.flush(),
    ];
    expect(parsed.map((item) => item.ok && item.event.id)).toEqual([0, 1]);
  });

  it('returns the last message on flush', () => {
    const parser = new SseParser();
    expect(parser.push('data: {"id":3,"type":"done"}')).toEqual([]);
    expect(parser.flush()).toEqual([{ ok: true, event: { id: 3, type: 'done' } }]);
  });
});

describe('semantic tree checks', () => {
  it('rejects a repeated id', () => {
    const repeated = structuredClone(tree);
    const region = repeated.regions[0];
    if (region !== undefined)
      region.elements = [...region.elements, { id: 'e1', kind: 'text', text: 'again' }];
    const result = semanticTreeSchema.safeParse(repeated);
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.message).toContain('"e1" is used more than once');
  });

  it('rejects two primary actions', () => {
    const two = structuredClone(tree);
    const region = two.regions[0];
    if (region !== undefined)
      region.elements = [...region.elements, { id: 'e4', kind: 'button', text: 'Also', emphasis: 'primary' }];
    expect(semanticTreeSchema.safeParse(two).success).toBe(false);
  });
});
