import { Controller, Get, Inject, ServiceUnavailableException } from '@nestjs/common';
import type { Database } from '@transpose/db';
import { sql } from 'drizzle-orm';
import { DATABASE } from '../database.module.ts';

/** Says whether the API and its database answer. */
@Controller('health')
export class HealthController {
  constructor(@Inject(DATABASE) private readonly db: Database) {}

  @Get()
  async check(): Promise<{ status: 'ok'; database: 'ok' }> {
    try {
      await this.db.execute(sql`select 1`);
    } catch {
      throw new ServiceUnavailableException({ status: 'error', database: 'unreachable' });
    }
    return { status: 'ok', database: 'ok' };
  }
}
