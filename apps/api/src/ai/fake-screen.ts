import type { FakeReply } from '@transpose/ai';
import type { SemanticTree } from '@transpose/events';

/** The canned screen the fake provider returns. It is a sign-in form, not a model result. */
export const FAKE_SCREEN: SemanticTree = {
  screen: {
    title: 'Sign in (fake provider)',
    summary: 'A canned answer from AI_PROVIDER=fake. No model read the screenshot.',
  },
  regions: [
    {
      id: 'r1',
      role: 'header',
      label: 'Title',
      elements: [
        { id: 'e1', kind: 'heading', text: 'Sign in' },
        { id: 'e2', kind: 'text', text: 'Use the email you signed up with.' },
      ],
    },
    {
      id: 'r2',
      role: 'form',
      label: 'Sign-in form',
      elements: [
        { id: 'e3', kind: 'text-input', label: 'Email', text: 'name@company.com' },
        { id: 'e4', kind: 'checkbox', text: 'Keep me signed in' },
        { id: 'e5', kind: 'button', text: 'Continue', emphasis: 'primary' },
      ],
    },
  ],
};

/** The partial objects a streaming model would send for `tree`: one more element each time. */
export function growingPartials(tree: SemanticTree): SemanticTree[] {
  return tree.regions.flatMap((region, regionIndex) =>
    region.elements.map((_, elementIndex) => ({
      screen: tree.screen,
      regions: [
        ...tree.regions.slice(0, regionIndex),
        { ...region, elements: region.elements.slice(0, elementIndex + 1) },
      ],
    })),
  );
}

/** The fake model's script for the API: always the canned screen. */
export const fakeScreenScript = (): FakeReply => ({
  kind: 'object',
  partials: growingPartials(FAKE_SCREEN),
  object: FAKE_SCREEN,
});
