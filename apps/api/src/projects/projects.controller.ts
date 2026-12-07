import {
  BadRequestException,
  Body,
  Catch,
  Controller,
  HttpCode,
  Param,
  ParseUUIDPipe,
  PayloadTooLargeException,
  Post,
  Put,
  Res,
  UploadedFiles,
  UseFilters,
  UseInterceptors,
  type ArgumentsHost,
  type ExceptionFilter,
} from '@nestjs/common';
import { FilesInterceptor } from '@nestjs/platform-express';
import { semanticTreeSchema, toSse, type SemanticTree } from '@transpose/events';
import { flowLinkSchema, parsePointer, validateTree, valueAtPointer } from '@transpose/manifest';
import { MANIFEST } from '../ai/manifest.ts';
import type { Response } from 'express';
import { z } from 'zod';
import { AnalyzeService } from './analyze.service.ts';
import type { EventDraft } from './event-draft.ts';
import { detectImageType, MAX_SCREENSHOTS, MAX_UPLOAD_BYTES } from './image-type.ts';
import { EditService } from './edit.service.ts';
import { savedLinkIssues } from './links-check.ts';
import { LinksService } from './links.service.ts';
import { MapService } from './map.service.ts';
import { ProjectsService } from './projects.service.ts';
import { ZodBodyPipe } from './zod-body.pipe.ts';

const editBody = z.strictObject({
  path: z.string().max(500),
  instruction: z.string().trim().min(1).max(500),
});

const linksBody = z.strictObject({ links: z.array(flowLinkSchema).max(100) });

const TOO_LARGE = 'The screenshot is larger than 5 MB.';
const HEARTBEAT_MS = 15_000;

/** Returns 400, as the plan asks, when an upload is over the size limit. */
@Catch(PayloadTooLargeException)
class UploadTooLargeFilter implements ExceptionFilter {
  catch(_exception: PayloadTooLargeException, host: ArgumentsHost): void {
    host.switchToHttp().getResponse<Response>().status(400).json({ statusCode: 400, message: TOO_LARGE });
  }
}

/**
 * Writes the events of one step to the response as Server-Sent Events, with a heartbeat.
 * Closing the connection aborts the signal that `events` gets, so the model call stops.
 */
async function streamEvents(
  response: Response,
  step: 'Analyze' | 'Map' | 'Edit' | 'Links',
  subjectId: string,
  events: (signal: AbortSignal) => AsyncGenerator<EventDraft>,
): Promise<void> {
  const cancel = new AbortController();
  response.on('close', () => {
    if (!response.writableEnded) cancel.abort();
  });
  response.status(200).set({
    'Content-Type': 'text/event-stream; charset=utf-8',
    'Cache-Control': 'no-cache, no-transform',
    Connection: 'keep-alive',
    'X-Accel-Buffering': 'no',
  });
  response.flushHeaders();
  const heartbeat = setInterval(() => response.write(': ping\n\n'), HEARTBEAT_MS);
  let id = 0;
  try {
    for await (const event of events(cancel.signal)) {
      if (cancel.signal.aborted) break;
      response.write(toSse({ ...event, id }));
      id += 1;
    }
  } catch (error) {
    console.error(`${step} stream failed for ${subjectId}.`, error);
    if (!response.writableEnded) {
      response.write(
        toSse({
          id,
          type: 'error',
          message: 'Something went wrong on our side. Try again.',
          retryable: true,
        }),
      );
    }
  } finally {
    clearInterval(heartbeat);
    if (!response.writableEnded) response.end();
  }
}

/** Upload, analyze, plan review and map (plans 004 and 005). */
@Controller('projects')
export class ProjectsController {
  constructor(
    private readonly projects: ProjectsService,
    private readonly analyzer: AnalyzeService,
    private readonly mapper: MapService,
    private readonly editor: EditService,
    private readonly linker: LinksService,
  ) {}

  /**
   * Uploads 1 to 5 screenshots (form field `screenshot`, once for each file, in the order of the flow) and creates a project with one screen for each.
   * Answers 400, and keeps nothing, when a file is not an image or the request has no file or more than 5.
   */
  @Post()
  @UseFilters(UploadTooLargeFilter)
  @UseInterceptors(
    FilesInterceptor('screenshot', MAX_SCREENSHOTS + 1, {
      limits: { fileSize: MAX_UPLOAD_BYTES, files: MAX_SCREENSHOTS + 1 },
    }),
  )
  async create(
    @UploadedFiles() files: Express.Multer.File[] | undefined,
  ): Promise<{ projectId: string; screens: { screenId: string; position: number }[] }> {
    if (files === undefined || files.length === 0)
      throw new BadRequestException('Send the screenshots in the form field "screenshot".');
    if (files.length > MAX_SCREENSHOTS)
      throw new BadRequestException(`Send 1 to ${String(MAX_SCREENSHOTS)} screenshots.`);
    const checked = files.map((file, index) => {
      const type = detectImageType(file.buffer);
      if (type === undefined) {
        throw new BadRequestException(
          `The file ${String(index + 1)} (${file.originalname}) is not a PNG, JPEG or WebP image.`,
        );
      }
      return { bytes: file.buffer, type };
    });
    return this.projects.createWithScreens(checked);
  }

  /** Streams the analysis of one screen as Server-Sent Events. Closing the connection cancels the model call. */
  @Post(':projectId/screens/:screenId/analyze')
  async analyze(
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Param('screenId', ParseUUIDPipe) screenId: string,
    @Res() response: Response,
  ): Promise<void> {
    const screen = await this.projects.getScreen(projectId, screenId);
    await streamEvents(response, 'Analyze', `screen ${screenId}`, (signal) =>
      this.analyzer.analyze(screen, signal),
    );
  }

  /**
   * Streams Map for one screen as Server-Sent Events, from the plan that the person approved.
   * Answers 409 when no plan is approved. Closing the connection cancels the model call.
   */
  @Post(':projectId/screens/:screenId/map')
  async map(
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Param('screenId', ParseUUIDPipe) screenId: string,
    @Res() response: Response,
  ): Promise<void> {
    const plan = await this.projects.getApprovedPlan(projectId, screenId);
    await streamEvents(response, 'Map', `screen ${screenId}`, (signal) =>
      this.mapper.map(screenId, plan, signal),
    );
  }

  /**
   * Streams a proposed patch for one selected element of the built screen as Server-Sent Events.
   * Answers 409 when Map has not built a tree, and 400 when `path` is not a component node of it.
   * The patch is only a proposal: this request changes nothing. Closing the connection cancels the model call.
   */
  @Post(':projectId/screens/:screenId/edit')
  async edit(
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Param('screenId', ParseUUIDPipe) screenId: string,
    @Body(new ZodBodyPipe(editBody)) body: z.infer<typeof editBody>,
    @Res() response: Response,
  ): Promise<void> {
    const tree = await this.projects.getComponentTree(projectId, screenId);
    const node =
      body.path === '' || parsePointer(body.path) !== undefined ? valueAtPointer(tree, body.path) : undefined;
    if (typeof node !== 'object' || node === null || !('component' in node)) {
      throw new BadRequestException('The selected element is not in the screen.');
    }
    await streamEvents(response, 'Edit', `screen ${screenId}`, (signal) =>
      this.editor.edit(screenId, tree, body.path, body.instruction, signal),
    );
  }

  /**
   * Streams proposed links for the built screens of a project as Server-Sent Events. Answers 409 when fewer than 2
   * screens are built. The links are only a proposal: this request saves nothing. Closing the connection cancels the call.
   */
  @Post(':projectId/links')
  async proposeLinks(
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Res() response: Response,
  ): Promise<void> {
    const flow = await this.projects.getBuiltScreens(projectId);
    await streamEvents(response, 'Links', `project ${projectId}`, (signal) =>
      this.linker.propose(flow, signal),
    );
  }

  /**
   * Saves the links that the person confirmed, in place of the earlier ones. The server checks each link against the
   * screens as they are now, and answers 400 with one line for each link that cannot be saved.
   */
  @Put(':projectId/links')
  @HttpCode(200)
  async saveLinks(
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Body(new ZodBodyPipe(linksBody)) body: z.infer<typeof linksBody>,
  ): Promise<{ saved: number }> {
    const flow = await this.projects.getBuiltScreens(projectId);
    const issues = savedLinkIssues(body.links, flow);
    if (issues.length > 0) throw new BadRequestException({ message: 'Some links cannot be saved.', issues });
    await this.projects.replaceLinks(projectId, body.links);
    return { saved: body.links.length };
  }

  /**
   * Saves a component tree that the person applied or undid. The tree must be valid for the manifest, so a change
   * that Apply sends cannot leave a broken screen. Answers 409 when Map has not built a tree yet.
   */
  @Put(':projectId/screens/:screenId/component-tree')
  @HttpCode(200)
  async saveTree(
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Param('screenId', ParseUUIDPipe) screenId: string,
    @Body(new ZodBodyPipe(z.strictObject({ tree: z.json() }))) body: { tree: unknown },
  ): Promise<{ saved: true }> {
    await this.projects.getComponentTree(projectId, screenId);
    const result = validateTree(body.tree, MANIFEST);
    if (!result.ok) {
      throw new BadRequestException({
        message: 'The tree does not match the design system.',
        issues: [
          ...result.errors.slice(0, 30).map((error) => `${error.path}: ${error.message}`),
          ...(result.errors.length > 30 ? [`and ${String(result.errors.length - 30)} more problems.`] : []),
        ],
      });
    }
    await this.projects.saveComponentTree(screenId, body.tree);
    return { saved: true };
  }

  /** Saves the tree the person approved. Map (week 3) starts only from an approved tree. */
  @Put(':projectId/screens/:screenId/plan')
  @HttpCode(200)
  async approve(
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Param('screenId', ParseUUIDPipe) screenId: string,
    @Body(new ZodBodyPipe(z.strictObject({ tree: semanticTreeSchema }))) body: { tree: SemanticTree },
  ): Promise<{ approvedAt: string }> {
    const { approvedAt } = await this.projects.approvePlan(projectId, screenId, body.tree);
    return { approvedAt: approvedAt.toISOString() };
  }
}
