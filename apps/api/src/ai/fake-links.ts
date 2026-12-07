import type { FakeReply } from '@transpose/ai';

/**
 * What the fake model answers for links: the first button of screen 1 leads to screen 2.
 * A pointer that the screen does not have is dropped by the server, so the answer is safe for any flow.
 * It reads the pointer of the first control from the prompt. It is a stand-in so that tests and `AI_PROVIDER=fake` can show the flow.
 */
export function fakeLinksReply(prompt: string): FakeReply {
  const pointer = /^- (\/\S*): Button/m.exec(prompt)?.[1];
  const links =
    pointer === undefined
      ? []
      : [{ from: 1, pointer, to: 2, reason: 'The button continues to the next screen.' }];
  return { kind: 'object', partials: [], object: { links } };
}
