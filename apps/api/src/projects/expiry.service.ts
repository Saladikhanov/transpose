import { Injectable, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { ProjectsService } from './projects.service.ts';

const HOUR_MS = 60 * 60 * 1000;

/** Deletes expired screenshots, and old files with no row, at start and every hour. */
@Injectable()
export class ExpiryService implements OnModuleInit, OnModuleDestroy {
  private timer: NodeJS.Timeout | undefined;

  constructor(private readonly projects: ProjectsService) {}

  onModuleInit(): void {
    const run = () => {
      const now = new Date();
      this.projects
        .deleteExpired(now)
        .then(() => this.projects.sweepOldFiles(now))
        .catch((error: unknown) => {
          console.error('Could not delete expired screenshots.', error);
        });
    };
    run();
    this.timer = setInterval(run, HOUR_MS);
    this.timer.unref();
  }

  onModuleDestroy(): void {
    clearInterval(this.timer);
  }
}
