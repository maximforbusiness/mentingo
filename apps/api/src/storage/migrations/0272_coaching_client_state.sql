CREATE TABLE IF NOT EXISTS "ai_mentor_client_states" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"created_at" timestamp(3) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
	"updated_at" timestamp(3) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
	"thread_id" uuid NOT NULL,
	"state" jsonb NOT NULL,
	"gate" varchar(32) NOT NULL,
	"affect" varchar(32) NOT NULL,
	"turn_index" integer DEFAULT 0 NOT NULL,
	"tenant_id" uuid DEFAULT current_setting('app.tenant_id', true)::uuid NOT NULL
);
--> statement-breakpoint
ALTER TABLE "ai_mentor_roleplay_configurations" ADD COLUMN "client_scenario" jsonb;--> statement-breakpoint
ALTER TABLE "ai_mentor_roleplay_configurations" ADD COLUMN "disclosure_policy" jsonb;--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "ai_mentor_client_states" ADD CONSTRAINT "ai_mentor_client_states_thread_id_ai_mentor_threads_id_fk" FOREIGN KEY ("thread_id") REFERENCES "public"."ai_mentor_threads"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "ai_mentor_client_states" ADD CONSTRAINT "ai_mentor_client_states_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "ai_mentor_client_states_tenant_id_idx" ON "ai_mentor_client_states" USING btree ("tenant_id");--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "ai_mentor_client_states_thread_unique_idx" ON "ai_mentor_client_states" USING btree ("thread_id");
--> statement-breakpoint
ALTER TABLE "ai_mentor_client_states" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY "ai_mentor_client_states_tenant_isolation" ON "ai_mentor_client_states"
USING ("tenant_id" = current_setting('app.tenant_id', true)::uuid)
WITH CHECK ("tenant_id" = current_setting('app.tenant_id', true)::uuid);
