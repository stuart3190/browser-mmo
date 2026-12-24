CREATE TABLE "friendships" (
	"id" uuid PRIMARY KEY NOT NULL,
	"source" uuid NOT NULL,
	"target" uuid NOT NULL,
	"source_hero" uuid NOT NULL,
	"target_hero" uuid NOT NULL,
	"accepted" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "friendship_distinct_ck" CHECK ("friendships"."source" <> "friendships"."target")
);
--> statement-breakpoint
CREATE TABLE "guild_members" (
	"guild_id" uuid NOT NULL,
	"character_id" uuid NOT NULL,
	"joined_at" timestamp with time zone,
	CONSTRAINT "guild_members_guild_id_character_id_pk" PRIMARY KEY("guild_id","character_id")
);
--> statement-breakpoint
CREATE TABLE "guilds" (
	"id" uuid PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"leader" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "social_messages" (
	"id" uuid PRIMARY KEY NOT NULL,
	"author" uuid NOT NULL,
	"friendship_id" uuid,
	"guild_id" uuid,
	"body" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "message_channel_ck" CHECK (num_nonnulls("social_messages"."friendship_id","social_messages"."guild_id") = 1),
	CONSTRAINT "message_size_ck" CHECK (length("social_messages"."body") between 1 and 500)
);
--> statement-breakpoint
ALTER TABLE "friendships" ADD CONSTRAINT "friendships_source_accounts_id_fk" FOREIGN KEY ("source") REFERENCES "public"."accounts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "friendships" ADD CONSTRAINT "friendships_target_accounts_id_fk" FOREIGN KEY ("target") REFERENCES "public"."accounts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "friendships" ADD CONSTRAINT "friendships_source_hero_characters_id_fk" FOREIGN KEY ("source_hero") REFERENCES "public"."characters"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "friendships" ADD CONSTRAINT "friendships_target_hero_characters_id_fk" FOREIGN KEY ("target_hero") REFERENCES "public"."characters"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "guild_members" ADD CONSTRAINT "guild_members_guild_id_guilds_id_fk" FOREIGN KEY ("guild_id") REFERENCES "public"."guilds"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "guild_members" ADD CONSTRAINT "guild_members_character_id_characters_id_fk" FOREIGN KEY ("character_id") REFERENCES "public"."characters"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "guilds" ADD CONSTRAINT "guilds_leader_characters_id_fk" FOREIGN KEY ("leader") REFERENCES "public"."characters"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "social_messages" ADD CONSTRAINT "social_messages_author_characters_id_fk" FOREIGN KEY ("author") REFERENCES "public"."characters"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "social_messages" ADD CONSTRAINT "social_messages_friendship_id_friendships_id_fk" FOREIGN KEY ("friendship_id") REFERENCES "public"."friendships"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "social_messages" ADD CONSTRAINT "social_messages_guild_id_guilds_id_fk" FOREIGN KEY ("guild_id") REFERENCES "public"."guilds"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "friendship_pair_uq" ON "friendships" USING btree (least("source", "target"),greatest("source", "target"));--> statement-breakpoint
CREATE INDEX "friendship_source_idx" ON "friendships" USING btree ("source");--> statement-breakpoint
CREATE INDEX "friendship_target_idx" ON "friendships" USING btree ("target");--> statement-breakpoint
CREATE INDEX "guild_hero_idx" ON "guild_members" USING btree ("character_id");--> statement-breakpoint
CREATE UNIQUE INDEX "one_active_guild_uq" ON "guild_members" USING btree ("character_id") WHERE "guild_members"."joined_at" is not null;--> statement-breakpoint
CREATE UNIQUE INDEX "guild_name_uq" ON "guilds" USING btree (lower("name"));--> statement-breakpoint
CREATE INDEX "guild_messages_idx" ON "social_messages" USING btree ("guild_id","created_at","id");--> statement-breakpoint
CREATE INDEX "friend_messages_idx" ON "social_messages" USING btree ("friendship_id","created_at","id");