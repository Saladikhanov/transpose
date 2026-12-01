import { Global, Module } from '@nestjs/common';
import { selectProvider, type AiSetup, type TraceSink } from '@transpose/ai';
import type { Database } from '@transpose/db';
import { DATABASE } from '../database.module.ts';
import { fakeScreenScript } from './fake-screen.ts';
import { PostgresTraceSink } from './postgres-trace-sink.ts';

/** The Nest injection token for the AI provider and models. Tests replace it. */
export const AI_SETUP = Symbol('AI_SETUP');
/** The Nest injection token for the trace sink. */
export const TRACE_SINK = Symbol('TRACE_SINK');

/** Provides the AI provider from the environment and the Postgres trace sink. */
@Global()
@Module({
  providers: [
    { provide: AI_SETUP, useFactory: (): AiSetup => selectProvider(process.env, fakeScreenScript) },
    {
      provide: TRACE_SINK,
      inject: [DATABASE],
      useFactory: (db: Database): TraceSink => new PostgresTraceSink(db),
    },
  ],
  exports: [AI_SETUP, TRACE_SINK],
})
export class AiModule {}
