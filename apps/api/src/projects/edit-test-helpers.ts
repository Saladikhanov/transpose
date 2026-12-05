import type { FakeReply } from '@transpose/ai';
import { screens } from '@transpose/db';
import { eq } from 'drizzle-orm';
import { FAKE_MAP_TREE } from '../ai/fake-map.ts';
import type { useApiTests } from './api-test-context.ts';

export const BUTTON = '/children/0/children/4';
export const FIELD = '/children/0/children/2';
export const ASK = { path: BUTTON, instruction: 'Make this button secondary' };

/** A fake model answer: a summary and a patch. */
export const answer = (patch: object[], summary = 'Change the button.'): FakeReply => ({
  kind: 'object',
  partials: [],
  object: { summary, patch },
});

/**
 * Helpers for the edit tests, on the API test context of one test file.
 * `builtScreen` uploads a screenshot and gives it the fake component tree, as if Map had built it.
 */
export function editHelpers(api: ReturnType<typeof useApiTests>) {
  const builtScreen = async () => {
    const ids = await api.upload();
    await api.seedTree(ids.screenId, FAKE_MAP_TREE);
    return ids;
  };
  const savedTree = async (screenId: string): Promise<unknown> => {
    const [row] = await api.db
      .select({ tree: screens.componentTree })
      .from(screens)
      .where(eq(screens.id, screenId));
    return row?.tree;
  };
  return { builtScreen, savedTree };
}
