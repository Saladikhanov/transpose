ALTER TABLE "ai_calls" ADD COLUMN "tool_calls" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "screens" ADD COLUMN "component_tree" jsonb;