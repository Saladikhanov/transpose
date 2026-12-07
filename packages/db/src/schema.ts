import { sql } from 'drizzle-orm';
import {
  boolean,
  foreignKey,
  index,
  integer,
  jsonb,
  numeric,
  pgEnum,
  pgTable,
  text,
  timestamp,
  unique,
  uuid,
} from 'drizzle-orm/pg-core';

/** How an AI call ended. */
export const aiCallStatus = pgEnum('ai_call_status', ['ok', 'error', 'timeout', 'cancelled']);

/** One upload session: a flow of 1–5 screenshots. */
export const projects = pgTable('projects', {
  id: uuid('id').primaryKey().defaultRandom(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

/** One screenshot in a project: the semantic tree from Analyze, the tree the person approved, and the component tree from Map. */
export const screens = pgTable(
  'screens',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    projectId: uuid('project_id')
      .notNull()
      .references(() => projects.id, { onDelete: 'cascade' }),
    position: integer('position').notNull(),
    filePath: text('file_path').notNull(),
    mimeType: text('mime_type').notNull(),
    semanticTree: jsonb('semantic_tree'),
    approvedTree: jsonb('approved_tree'),
    approvedAt: timestamp('approved_at', { withTimezone: true }),
    componentTree: jsonb('component_tree'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    expiresAt: timestamp('expires_at', { withTimezone: true })
      .notNull()
      .default(sql`now() + interval '24 hours'`),
  },
  (table) => [unique().on(table.id, table.projectId)],
);

/**
 * A link of a flow: a control of one screen leads to another screen. Both screens must belong to the project (a composite foreign key).
 * The control is a JSON Pointer into the component tree of `fromScreenId`. A link is not part of the tree (decision `flow-links-live-outside-the-tree`).
 */
export const flowLinks = pgTable(
  'flow_links',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    projectId: uuid('project_id')
      .notNull()
      .references(() => projects.id, { onDelete: 'cascade' }),
    fromScreenId: uuid('from_screen_id').notNull(),
    fromPointer: text('from_pointer').notNull(),
    toScreenId: uuid('to_screen_id').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    unique().on(table.fromScreenId, table.fromPointer),
    index().on(table.projectId),
    foreignKey({
      columns: [table.fromScreenId, table.projectId],
      foreignColumns: [screens.id, screens.projectId],
    }).onDelete('cascade'),
    foreignKey({
      columns: [table.toScreenId, table.projectId],
      foreignColumns: [screens.id, screens.projectId],
    }).onDelete('cascade'),
  ],
);

/** One row per model call (rule ai-layer 6). */
export const aiCalls = pgTable('ai_calls', {
  id: uuid('id').primaryKey().defaultRandom(),
  step: text('step').notNull(),
  screenId: uuid('screen_id').references(() => screens.id, { onDelete: 'set null' }),
  provider: text('provider').notNull(),
  model: text('model').notNull(),
  promptName: text('prompt_name').notNull(),
  promptVersion: text('prompt_version').notNull(),
  inputTokens: integer('input_tokens'),
  outputTokens: integer('output_tokens'),
  costUsd: numeric('cost_usd', { precision: 12, scale: 6 }),
  latencyMs: integer('latency_ms').notNull(),
  firstTokenMs: integer('first_token_ms'),
  status: aiCallStatus('status').notNull(),
  errorMessage: text('error_message'),
  repairs: integer('repairs').notNull().default(0),
  retries: integer('retries').notNull().default(0),
  toolCalls: integer('tool_calls').notNull().default(0),
  fallback: boolean('fallback').notNull().default(false),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});
