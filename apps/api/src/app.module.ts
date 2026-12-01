import { Module, type DynamicModule } from '@nestjs/common';
import { CONFIG, type Config } from './config.ts';
import { AiModule } from './ai/ai.module.ts';
import { DatabaseModule } from './database.module.ts';
import { HealthController } from './health/health.controller.ts';
import { ProjectsModule } from './projects/projects.module.ts';

/** The root module. `config` comes from {@link loadConfig}, so tests can pass their own. */
@Module({})
export class AppModule {
  static register(config: Config): DynamicModule {
    return {
      module: AppModule,
      global: true,
      imports: [DatabaseModule, AiModule, ProjectsModule],
      controllers: [HealthController],
      providers: [{ provide: CONFIG, useValue: config }],
      exports: [CONFIG],
    };
  }
}
