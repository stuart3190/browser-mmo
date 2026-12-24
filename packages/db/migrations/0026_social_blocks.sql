CREATE TABLE "social_blocks" (
	"owner" uuid NOT NULL,
	"target" uuid NOT NULL,
	"hero" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "social_blocks_owner_target_pk" PRIMARY KEY("owner","target"),
	CONSTRAINT "social_blocks_distinct_ck" CHECK ("social_blocks"."owner" <> "social_blocks"."target")
);
--> statement-breakpoint
ALTER TABLE "social_blocks" ADD CONSTRAINT "social_blocks_owner_accounts_id_fk" FOREIGN KEY ("owner") REFERENCES "public"."accounts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "social_blocks" ADD CONSTRAINT "social_blocks_target_accounts_id_fk" FOREIGN KEY ("target") REFERENCES "public"."accounts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "social_blocks" ADD CONSTRAINT "social_blocks_hero_characters_id_fk" FOREIGN KEY ("hero") REFERENCES "public"."characters"("id") ON DELETE no action ON UPDATE no action;