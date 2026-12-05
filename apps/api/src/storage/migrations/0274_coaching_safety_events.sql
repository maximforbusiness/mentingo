CREATE TABLE IF NOT EXISTS "ai_mentor_safety_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"created_at" timestamp(3) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
	"updated_at" timestamp(3) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
	"thread_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"signal" varchar(32) NOT NULL,
	"source" varchar(16) NOT NULL,
	"matched_rule" varchar(160),
	"turn_index" integer DEFAULT 0 NOT NULL,
	"learner_excerpt" varchar(280) NOT NULL,
	"escalation_reply" text NOT NULL,
	"reviewed_at" timestamp (3) with time zone,
	"reviewed_by" uuid,
	"tenant_id" uuid DEFAULT current_setting('app.tenant_id', true)::uuid NOT NULL
);
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "ai_mentor_safety_events" ADD CONSTRAINT "ai_mentor_safety_events_thread_id_ai_mentor_threads_id_fk" FOREIGN KEY ("thread_id") REFERENCES "public"."ai_mentor_threads"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "ai_mentor_safety_events" ADD CONSTRAINT "ai_mentor_safety_events_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "ai_mentor_safety_events_tenant_id_idx" ON "ai_mentor_safety_events" USING btree ("tenant_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "ai_mentor_safety_events_thread_id_idx" ON "ai_mentor_safety_events" USING btree ("thread_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "ai_mentor_safety_events_created_at_idx" ON "ai_mentor_safety_events" USING btree ("created_at");
--> statement-breakpoint
ALTER TABLE "ai_mentor_safety_events" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY "ai_mentor_safety_events_tenant_isolation" ON "ai_mentor_safety_events"
USING ("tenant_id" = current_setting('app.tenant_id', true)::uuid)
WITH CHECK ("tenant_id" = current_setting('app.tenant_id', true)::uuid);
