import { Global, Inject, Module, type OnApplicationShutdown } from '@nestjs/common';
import { createDatabase, type Database } from '@transpose/db';
import { CONFIG, type Config } from './config.ts';

/** The Nest injection token for the database client. */
export const DATABASE = Symbol('DATABASE');

const CLOSE = Symbol('CLOSE_DATABASE');

/** Provides one database client to the whole app and closes it on shutdown. */
@Global()
@Module({
  providers: [
    {
      provide: CLOSE,
      inject: [CONFIG],
      useFactory: (config: Config) => createDatabase(config.DATABASE_URL),
    },
    {
      provide: DATABASE,
      inject: [CLOSE],
      useFactory: (connection: { db: Database }) => connection.db,
    },
  ],
  exports: [DATABASE],
})
export class DatabaseModule implements OnApplicationShutdown {
  constructor(@Inject(CLOSE) private readonly connection: { close: () => Promise<void> }) {}

  async onApplicationShutdown(): Promise<void> {
    await this.connection.close();
  }
}
