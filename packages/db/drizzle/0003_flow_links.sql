CREATE TABLE "flow_links" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"project_id" uuid NOT NULL,
	"from_screen_id" uuid NOT NULL,
	"from_pointer" text NOT NULL,
	"to_screen_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "flow_links_from_screen_id_from_pointer_unique" UNIQUE("from_screen_id","from_pointer")
);
--> statement-breakpoint
ALTER TABLE "screens" ADD CONSTRAINT "screens_id_project_id_unique" UNIQUE("id","project_id");
--> statement-breakpoint
ALTER TABLE "flow_links" ADD CONSTRAINT "flow_links_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "flow_links" ADD CONSTRAINT "flow_links_from_screen_id_project_id_screens_id_project_id_fk" FOREIGN KEY ("from_screen_id","project_id") REFERENCES "public"."screens"("id","project_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "flow_links" ADD CONSTRAINT "flow_links_to_screen_id_project_id_screens_id_project_id_fk" FOREIGN KEY ("to_screen_id","project_id") REFERENCES "public"."screens"("id","project_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "flow_links_project_id_index" ON "flow_links" USING btree ("project_id");
