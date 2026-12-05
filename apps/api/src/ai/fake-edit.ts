import type { FakeReply } from '@transpose/ai';

const PHONE_FIELD = {
  component: 'FormField',
  props: { label: 'Phone' },
  children: [{ component: 'Input', props: { type: 'tel', name: 'phone' } }],
};

/**
 * What the fake model answers for a chat edit. It reads the selected path and the instruction from the prompt:
 * "remove" removes the element, "phone" adds a phone field after it, "secondary" sets `variant`, anything else sets `disabled`.
 * It is a stand-in so that tests and `AI_PROVIDER=fake` can show the flow; it knows nothing about the screen.
 */
export function fakeEditReply(prompt: string): FakeReply {
  const path = /selected element: (\S*) ?\(an empty path/.exec(prompt)?.[1] ?? '';
  const instruction = (prompt.split('The instruction:')[1] ?? '').trim().toLowerCase();
  const list = path.slice(0, path.lastIndexOf('/'));
  const next = Number(path.slice(path.lastIndexOf('/') + 1)) + 1;
  let summary = 'Disable the selected element.';
  let patch: object[] = [{ op: 'add', path: `${path}/props/disabled`, value: true }];
  if (instruction.includes('remove') || instruction.includes('delete')) {
    summary = 'Remove the selected element.';
    patch = [{ op: 'remove', path }];
  } else if (instruction.includes('phone')) {
    summary = 'Add a phone field after the selected element.';
    patch = [{ op: 'add', path: `${list}/${String(next)}`, value: PHONE_FIELD }];
  } else if (instruction.includes('secondary')) {
    summary = 'Make the selected button secondary.';
    patch = [{ op: 'add', path: `${path}/props/variant`, value: 'secondary' }];
  }
  return {
    kind: 'object',
    partials: [],
    object: { summary, patch },
    toolCalls: [{ name: 'getComponentDocs', input: { name: 'FormField' } }],
  };
}
