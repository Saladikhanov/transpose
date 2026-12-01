import { existsSync } from 'node:fs';
import { rm, utimes, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { screens } from '@transpose/db';
import { eq } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import { fakeScreenScript } from '../ai/fake-screen.ts';
import { CONFIG, type Config } from '../config.ts';
import { useApiTests } from './api-test-context.ts';
import { ProjectsService } from './projects.service.ts';
import { eventsOf, fakeAi, PNG } from './test-helpers.ts';

const api = useApiTests();

describe('analyze edge cases', () => {
  it('repairs text that is not JSON, such as an answer cut at the token limit', async () => {
    await api.start({
      ai: fakeAi([{ kind: 'object', partials: [], object: '{"screen":{"title":"Sign' }, fakeScreenScript()]),
    });
    const ids = await api.upload();
    const events = eventsOf(await api.analyze(ids).expect(200));
    expect(events.map((event) => event.type)).toContain('repair.attempt');
    expect(events.at(-1)).toMatchObject({ type: 'done' });
    expect((await api.rowsFor(ids.screenId)).map((row) => [row.promptName, row.promptVersion])).toEqual([
      ['analyze', 'analyze@1,analyze-request@1'],
      ['analyze-repair', 'analyze@1,analyze-repair@1'],
    ]);
  });

  it('sends a retryable timeout error when the model does not answer in time', async () => {
    await api.start({ env: { AI_TIMEOUT_MS: '1000' }, ai: fakeAi([{ kind: 'hang' }]) });
    const ids = await api.upload();
    const events = eventsOf(await api.analyze(ids).expect(200));
    expect(events.at(-1)).toMatchObject({
      type: 'error',
      retryable: true,
      message: 'The model did not answer in time. Try again.',
    });
    expect(await api.rowsFor(ids.screenId)).toMatchObject([{ status: 'timeout' }]);
  });

  it('answers 404, not 500, when the screen row exists but its file is gone', async () => {
    const app = await api.start({ ai: fakeAi([fakeScreenScript()]) });
    const ids = await api.upload();
    const [row] = await api.db.select().from(screens).where(eq(screens.id, ids.screenId));
    await rm(join(app.get<Config>(CONFIG).UPLOAD_DIR, row?.filePath ?? 'missing'));
    await api.analyze(ids).expect(404);
  });

  it('removes old files that no row points to, and keeps the others', async () => {
    const app = await api.start({ ai: fakeAi([fakeScreenScript()]) });
    const ids = await api.upload();
    const dir = app.get<Config>(CONFIG).UPLOAD_DIR;
    const orphan = join(dir, 'orphan.png');
    await writeFile(orphan, PNG);
    const old = new Date(Date.now() - 26 * 60 * 60 * 1000);
    await utimes(orphan, old, old);
    const [row] = await api.db.select().from(screens).where(eq(screens.id, ids.screenId));
    const kept = join(dir, row?.filePath ?? 'missing');
    await utimes(kept, old, old);
    expect(await app.get(ProjectsService).sweepOldFiles(new Date())).toBe(1);
    expect(existsSync(orphan)).toBe(false);
    expect(existsSync(kept)).toBe(true);
  });
});
