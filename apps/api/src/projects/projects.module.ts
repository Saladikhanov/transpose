import { Module } from '@nestjs/common';
import { AnalyzeService } from './analyze.service.ts';
import { ExpiryService } from './expiry.service.ts';
import { ProjectsController } from './projects.controller.ts';
import { ProjectsService } from './projects.service.ts';

/** Projects, screens, upload, analyze and plan review. */
@Module({
  controllers: [ProjectsController],
  providers: [ProjectsService, AnalyzeService, ExpiryService],
})
export class ProjectsModule {}
