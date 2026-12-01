import type { INestApplication } from '@nestjs/common';

/** App-wide settings. `main.ts` and the tests both call it, so tests run the same app as production. */
export function configureApp(app: INestApplication): INestApplication {
  app.setGlobalPrefix('api');
  app.enableShutdownHooks();
  return app;
}
