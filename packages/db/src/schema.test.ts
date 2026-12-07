import { eq, sql } from 'drizzle-orm';
import { afterAll, describe, expect, it } from 'vitest';
import { createDatabase } from './client.ts';
import { aiCalls, flowLinks, projects, screens } from './schema.ts';

const url = process.env.DATABASE_URL;
if (url === undefined || url === '')
  throw new Error('DATABASE_URL is not set. Start Postgres with docker compose up -d db.');
const { db, close } = createDatabase(url);

afterAll(async () => {
  await close();
});

describe('database schema', () => {
  it('has the vector extension for week 5', async () => {
    const rows = await db.execute<{ extname: string }>(
      sql`select extname from pg_extension where extname = 'vector'`,
    );
    expect(rows.map((row) => row.extname)).toEqual(['vector']);
  });

  it('stores a screen that expires 24 hours after upload', async () => {
    const [project] = await db.insert(projects).values({}).returning();
    if (project === undefined) throw new Error('No project.');
    const [screen] = await db
      .insert(screens)
      .values({ projectId: project.id, position: 0, filePath: 'x.png', mimeType: 'image/png' })
      .returning();
    const hours =
      screen === undefined ? 0 : (screen.expiresAt.getTime() - screen.createdAt.getTime()) / 3_600_000;
    expect(hours).toBeCloseTo(24, 3);
    await db.delete(projects).where(eq(projects.id, project.id));
  });

  it('stores a link between two screens, refuses a second link from the same control, and refuses a screen of another project, and deletes links with the project', async () => {
    const [project] = await db.insert(projects).values({}).returning();
    if (project === undefined) throw new Error('No project.');
    const rows = await db
      .insert(screens)
      .values(
        [0, 1].map((position) => ({
          projectId: project.id,
          position,
          filePath: 'x.png',
          mimeType: 'image/png',
        })),
      )
      .returning();
    const [first, second] = rows;
    if (first === undefined || second === undefined) throw new Error('No screens.');
    const link = {
      projectId: project.id,
      fromScreenId: first.id,
      fromPointer: '/children/0',
      toScreenId: second.id,
    };
    await db.insert(flowLinks).values(link);
    await expect(db.insert(flowLinks).values(link)).rejects.toThrow();
    const [other] = await db.insert(projects).values({}).returning();
    if (other === undefined) throw new Error('No project.');
    await expect(
      db.insert(flowLinks).values({ ...link, projectId: other.id, fromPointer: '/other' }),
    ).rejects.toThrow();
    await db.delete(projects).where(eq(projects.id, other.id));
    await db.delete(projects).where(eq(projects.id, project.id));
    expect(await db.select().from(flowLinks).where(eq(flowLinks.projectId, project.id))).toEqual([]);
  });

  it('stores an ai_calls row with its status', async () => {
    const [row] = await db
      .insert(aiCalls)
      .values({
        step: 'analyze',
        provider: 'fake',
        model: 'fake-1',
        promptName: 'analyze',
        promptVersion: '1',
        latencyMs: 12,
        status: 'cancelled',
      })
      .returning();
    try {
      expect(row).toMatchObject({ status: 'cancelled', repairs: 0, retries: 0, fallback: false });
    } finally {
      if (row !== undefined) await db.delete(aiCalls).where(eq(aiCalls.id, row.id));
    }
  });
});
