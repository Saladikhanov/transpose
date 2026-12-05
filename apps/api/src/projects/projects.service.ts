import { randomUUID } from 'node:crypto';
import { mkdir, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { ConflictException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { projects, screens, type Database } from '@transpose/db';
import { semanticTreeSchema, type SemanticTree } from '@transpose/events';
import { and, eq, lt } from 'drizzle-orm';
import { CONFIG, type Config } from '../config.ts';
import { DATABASE } from '../database.module.ts';
import type { ImageType } from './image-type.ts';

const GONE = 'Screen not found. Screens are deleted 24 hours after upload.';

const isMissingFile = (error: unknown) =>
  typeof error === 'object' && error !== null && 'code' in error && error.code === 'ENOENT';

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
    const filePath = join(this.config.UPLOAD_DIR, fileName);
    await writeFile(filePath, bytes);
    try {
      return await this.insertProjectWithScreen(fileName, type);
    } catch (error) {
      await rm(filePath, { force: true });
      throw error;
    }
  }

  private insertProjectWithScreen(
    fileName: string,
    type: ImageType,
  ): Promise<{ projectId: string; screenId: string }> {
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
    if (row === undefined) throw new NotFoundException(GONE);
    let data: Buffer;
    try {
      data = await readFile(join(this.config.UPLOAD_DIR, row.filePath));
    } catch (error) {
      if (isMissingFile(error)) throw new NotFoundException(GONE);
      throw error;
    }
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
    if (row?.approvedAt == null) throw new NotFoundException(GONE);
    return { approvedAt: row.approvedAt };
  }

  /** Reads the plan that the person approved. Throws 404 when the screen is gone, and 409 when no plan is approved yet. */
  async getApprovedPlan(projectId: string, screenId: string): Promise<SemanticTree> {
    const [row] = await this.db
      .select({ approvedTree: screens.approvedTree })
      .from(screens)
      .where(and(eq(screens.id, screenId), eq(screens.projectId, projectId)));
    if (row === undefined) throw new NotFoundException(GONE);
    if (row.approvedTree === null)
      throw new ConflictException('Approve the plan before you build the screen.');
    return semanticTreeSchema.parse(row.approvedTree);
  }

  /**
   * Reads the component tree that Map built. Throws 404 when the screen is gone, and 409 when Map has not built a tree yet.
   * The tree can be invalid when Map ended with `fallback`.
   */
  async getComponentTree(projectId: string, screenId: string): Promise<unknown> {
    const [row] = await this.db
      .select({ componentTree: screens.componentTree })
      .from(screens)
      .where(and(eq(screens.id, screenId), eq(screens.projectId, projectId)));
    if (row === undefined) throw new NotFoundException(GONE);
    if (row.componentTree === null) throw new ConflictException('Build the screen before you change it.');
    return row.componentTree;
  }

  /** Saves the component tree from Map. It can be invalid when Map ended with `fallback`. */
  async saveComponentTree(screenId: string, tree: unknown): Promise<void> {
    await this.db.update(screens).set({ componentTree: tree }).where(eq(screens.id, screenId));
  }

  /**
   * Deletes upload files older than 25 hours that no screen row points to,
   * for example when a delete failed half way. The 1 hour margin keeps files of screens that are still valid.
   */
  async sweepOldFiles(now: Date): Promise<number> {
    const names = await readdir(this.config.UPLOAD_DIR).catch(() => [] as string[]);
    const limit = now.getTime() - 25 * 60 * 60 * 1000;
    let removed = 0;
    for (const name of names) {
      const path = join(this.config.UPLOAD_DIR, name);
      const info = await stat(path).catch(() => undefined);
      if (info?.isFile() !== true || info.mtimeMs >= limit) continue;
      const [row] = await this.db
        .select({ id: screens.id })
        .from(screens)
        .where(eq(screens.filePath, name))
        .limit(1);
      if (row !== undefined) continue;
      await rm(path, { force: true });
      removed += 1;
    }
    return removed;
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
