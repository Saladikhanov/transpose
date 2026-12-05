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
  UploadedFile,
  UseFilters,
  UseInterceptors,
  type ArgumentsHost,
  type ExceptionFilter,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { semanticTreeSchema, toSse, type SemanticTree } from '@transpose/events';
import type { Response } from 'express';
import { z } from 'zod';
import { AnalyzeService } from './analyze.service.ts';
import type { EventDraft } from './event-draft.ts';
import { detectImageType, MAX_UPLOAD_BYTES } from './image-type.ts';
import { MapService } from './map.service.ts';
import { ProjectsService } from './projects.service.ts';
import { ZodBodyPipe } from './zod-body.pipe.ts';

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
  step: 'Analyze' | 'Map',
  screenId: string,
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
    console.error(`${step} stream failed for screen ${screenId}.`, error);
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
  ) {}

  /** Uploads one screenshot (form field `screenshot`) and creates a project with one screen. */
  @Post()
  @UseFilters(UploadTooLargeFilter)
  @UseInterceptors(FileInterceptor('screenshot', { limits: { fileSize: MAX_UPLOAD_BYTES, files: 1 } }))
  async create(
    @UploadedFile() file: Express.Multer.File | undefined,
  ): Promise<{ projectId: string; screenId: string }> {
    if (file === undefined)
      throw new BadRequestException('Send the screenshot in the form field "screenshot".');
    const type = detectImageType(file.buffer);
    if (type === undefined) throw new BadRequestException('The file is not a PNG, JPEG or WebP image.');
    return this.projects.createWithScreen(file.buffer, type);
  }

  /** Streams the analysis of one screen as Server-Sent Events. Closing the connection cancels the model call. */
  @Post(':projectId/screens/:screenId/analyze')
  async analyze(
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Param('screenId', ParseUUIDPipe) screenId: string,
    @Res() response: Response,
  ): Promise<void> {
    const screen = await this.projects.getScreen(projectId, screenId);
    await streamEvents(response, 'Analyze', screenId, (signal) => this.analyzer.analyze(screen, signal));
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
    await streamEvents(response, 'Map', screenId, (signal) => this.mapper.map(screenId, plan, signal));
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
