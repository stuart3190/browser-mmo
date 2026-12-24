DROP INDEX "craft_jobs_one_active_uq";--> statement-breakpoint
ALTER TABLE "craft_jobs" ADD COLUMN "queue_slot" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "craft_jobs_active_slot_uq" ON "craft_jobs" USING btree ("character_id","queue_slot") WHERE "craft_jobs"."completed_at" is null;--> statement-breakpoint
ALTER TABLE "craft_jobs" ADD CONSTRAINT "craft_queue_slot_ck" CHECK ("craft_jobs"."queue_slot" between 0 and 2);