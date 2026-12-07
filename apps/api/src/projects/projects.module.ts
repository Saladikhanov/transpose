import { Module } from '@nestjs/common';
import { AnalyzeService } from './analyze.service.ts';
import { EditService } from './edit.service.ts';
import { ExpiryService } from './expiry.service.ts';
import { LinksService } from './links.service.ts';
import { MapService } from './map.service.ts';
import { ProjectsController } from './projects.controller.ts';
import { ProjectsService } from './projects.service.ts';

/** Projects, screens, upload, analyze, plan review and map. */
@Module({
  controllers: [ProjectsController],
  providers: [ProjectsService, AnalyzeService, MapService, EditService, LinksService, ExpiryService],
})
export class ProjectsModule {}
