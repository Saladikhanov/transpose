import { randomUUID } from 'node:crypto';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { projects, screens, type Database } from '@transpose/db';
import type { SemanticTree } from '@transpose/events';
import { and, eq, lt } from 'drizzle-orm';
import { CONFIG, type Config } from '../config.ts';
import { DATABASE } from '../database.module.ts';
import type { ImageType } from './image-type.ts';

/** One uploaded screenshot, as the analyze step needs it. */
export interface StoredScreen {
  readonly id: string;
  readonly projectId: string;
  readonly mimeType: string;
  readonly data: Uint8Array;
}

/** Stores projects, screens and their files. Files live in `UPLOAD_DIR` and expire after 24 hours. */
@Injectable()
export class ProjectsService {
  constructor(
    @Inject(DATABASE) private readonly db: Database,
    @Inject(CONFIG) private readonly config: Config,
  ) {}

  /** Creates a project with one screen from an uploaded file that is already checked. */
  async createWithScreen(
    bytes: Uint8Array,
    type: ImageType,
  ): Promise<{ projectId: string; screenId: string }> {
    await mkdir(this.config.UPLOAD_DIR, { recursive: true });
    const fileName = `${randomUUID()}.${type.extension}`;
    await writeFile(join(this.config.UPLOAD_DIR, fileName), bytes);
    return this.db.transaction(async (tx) => {
      const [project] = await tx.insert(projects).values({}).returning({ id: projects.id });
      if (project === undefined) throw new Error('The project was not created.');
      const [screen] = await tx
        .insert(screens)
        .values({ projectId: project.id, position: 0, filePath: fileName, mimeType: type.mimeType })
        .returning({ id: screens.id });
      if (screen === undefined) throw new Error('The screen was not created.');
      return { projectId: project.id, screenId: screen.id };
    });
  }

  /** Reads a screen and its file. Throws 404 when it does not exist or belongs to another project. */
  async getScreen(projectId: string, screenId: string): Promise<StoredScreen> {
    const [row] = await this.db
      .select()
      .from(screens)
      .where(and(eq(screens.id, screenId), eq(screens.projectId, projectId)));
    if (row === undefined)
      throw new NotFoundException('Screen not found. Screens are deleted 24 hours after upload.');
    const data = await readFile(join(this.config.UPLOAD_DIR, row.filePath));
    return { id: row.id, projectId: row.projectId, mimeType: row.mimeType, data };
  }

  async saveSemanticTree(screenId: string, tree: SemanticTree): Promise<void> {
    await this.db.update(screens).set({ semanticTree: tree }).where(eq(screens.id, screenId));
  }

  /** Saves the tree the person approved in plan review. */
  async approvePlan(projectId: string, screenId: string, tree: SemanticTree): Promise<{ approvedAt: Date }> {
    const [row] = await this.db
      .update(screens)
      .set({ approvedTree: tree, approvedAt: new Date() })
      .where(and(eq(screens.id, screenId), eq(screens.projectId, projectId)))
      .returning({ approvedAt: screens.approvedAt });
    if (row?.approvedAt == null)
      throw new NotFoundException('Screen not found. Screens are deleted 24 hours after upload.');
    return { approvedAt: row.approvedAt };
  }

  /** Deletes screens (and their files) that expired before `now`, then projects with no screen left. */
  async deleteExpired(now: Date): Promise<number> {
    const expired = await this.db
      .delete(screens)
      .where(lt(screens.expiresAt, now))
      .returning({ filePath: screens.filePath, projectId: screens.projectId });
    await Promise.all(expired.map((row) => rm(join(this.config.UPLOAD_DIR, row.filePath), { force: true })));
    for (const projectId of new Set(expired.map((row) => row.projectId))) {
      const [left] = await this.db
        .select({ id: screens.id })
        .from(screens)
        .where(eq(screens.projectId, projectId))
        .limit(1);
      if (left === undefined) await this.db.delete(projects).where(eq(projects.id, projectId));
    }
    return expired.length;
  }
}
