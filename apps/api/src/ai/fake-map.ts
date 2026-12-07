import type { FakeReply, FakeScript } from '@transpose/ai';
import { fakeEditReply } from './fake-edit.ts';
import { fakeLinksReply } from './fake-links.ts';
import { fakeScreenScript } from './fake-screen.ts';

/** The canned component tree the fake provider returns for Map. It builds the canned sign-in plan. */
export const FAKE_MAP_TREE = {
  component: 'Centered',
  props: { width: 'md' },
  children: [
    {
      component: 'Stack',
      props: { gap: '6' },
      children: [
        { component: 'Heading', props: { level: 1 }, children: ['Sign in'] },
        { component: 'Text', props: { tone: 'muted' }, children: ['Use the email you signed up with.'] },
        {
          component: 'FormField',
          props: { label: 'Email' },
          children: [{ component: 'Input', props: { type: 'email', name: 'email' } }],
        },
        { component: 'Checkbox', props: { label: 'Keep me signed in' } },
        { component: 'Button', props: { variant: 'primary' }, children: ['Continue'] },
      ],
    },
  ],
};

/**
 * The partial trees a streaming model would send for the canned tree: one more child each time,
 * and the next child half written, so the API has something to cut off.
 */
export function growingTreePartials(): unknown[] {
  const stack = FAKE_MAP_TREE.children[0];
  if (stack === undefined) return [];
  return stack.children.map((_, index) => ({
    ...FAKE_MAP_TREE,
    children: [
      {
        ...stack,
        children: [...stack.children.slice(0, index), { component: stack.children[index]?.component }],
      },
    ],
  }));
}

/** What the fake model answers for Map: it looks up three components, then writes the canned tree. */
export const fakeMapReply = (): FakeReply => ({
  kind: 'object',
  partials: growingTreePartials(),
  object: FAKE_MAP_TREE,
  toolCalls: [
    { name: 'getComponentDocs', input: { name: 'Centered' } },
    { name: 'getComponentDocs', input: { name: 'FormField' } },
    { name: 'searchComponents', input: { query: 'checkbox' } },
  ],
});

/** The script of the fake provider in the API: Map gets the canned tree, Edit a canned patch, Links a canned link, every other step the canned screen. */
export const fakeScript: FakeScript = (request) => {
  if (request.step === 'map') return fakeMapReply();
  if (request.step === 'edit') return fakeEditReply(request.prompt);
  if (request.step === 'links') return fakeLinksReply(request.prompt);
  return fakeScreenScript();
};
