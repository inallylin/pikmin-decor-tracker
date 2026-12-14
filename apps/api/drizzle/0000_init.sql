CREATE TYPE "public"."subcategory_role" AS ENUM('normal', 'special');--> statement-breakpoint
CREATE TYPE "public"."unlock_source" AS ENUM('auto', 'manual');--> statement-breakpoint
CREATE TABLE "applied_ops" (
	"user_id" uuid NOT NULL,
	"op_id" uuid NOT NULL,
	"applied_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "applied_ops_user_id_op_id_pk" PRIMARY KEY("user_id","op_id")
);
--> statement-breakpoint
CREATE TABLE "catalog_meta" (
	"id" boolean PRIMARY KEY DEFAULT true NOT NULL,
	"version" integer NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "catalog_meta_singleton" CHECK (id)
);
--> statement-breakpoint
CREATE TABLE "categories" (
	"id" serial PRIMARY KEY NOT NULL,
	"slug" text NOT NULL,
	"name" text NOT NULL,
	"sort_order" integer NOT NULL,
	CONSTRAINT "categories_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
CREATE TABLE "pikmin_colors" (
	"id" smallint PRIMARY KEY NOT NULL,
	"code" text NOT NULL,
	"name" text NOT NULL,
	"sort_order" smallint NOT NULL,
	CONSTRAINT "pikmin_colors_code_unique" UNIQUE("code")
);
--> statement-breakpoint
CREATE TABLE "sessions" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" uuid NOT NULL,
	"expires_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "subcategories" (
	"id" serial PRIMARY KEY NOT NULL,
	"category_id" integer NOT NULL,
	"slug" text NOT NULL,
	"name" text,
	"role" "subcategory_role" DEFAULT 'normal' NOT NULL,
	"base_subcategory_id" integer,
	"sort_order" integer NOT NULL,
	CONSTRAINT "subcategories_category_id_slug_unique" UNIQUE("category_id","slug"),
	CONSTRAINT "subcategories_base_only_for_special" CHECK (role = 'special' OR base_subcategory_id IS NULL)
);
--> statement-breakpoint
CREATE TABLE "subcategory_colors" (
	"subcategory_id" integer NOT NULL,
	"color_id" smallint NOT NULL,
	CONSTRAINT "subcategory_colors_subcategory_id_color_id_pk" PRIMARY KEY("subcategory_id","color_id")
);
--> statement-breakpoint
CREATE TABLE "user_progress" (
	"user_id" uuid NOT NULL,
	"subcategory_id" integer NOT NULL,
	"color_id" smallint NOT NULL,
	"pot_count" integer DEFAULT 0 NOT NULL,
	"sprout_count" integer DEFAULT 0 NOT NULL,
	"decor_count" integer DEFAULT 0 NOT NULL,
	"rev" bigint DEFAULT 0 NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "user_progress_user_id_subcategory_id_color_id_pk" PRIMARY KEY("user_id","subcategory_id","color_id"),
	CONSTRAINT "user_progress_pot_count_nonneg" CHECK (pot_count >= 0),
	CONSTRAINT "user_progress_sprout_count_nonneg" CHECK (sprout_count >= 0),
	CONSTRAINT "user_progress_decor_count_nonneg" CHECK (decor_count >= 0)
);
--> statement-breakpoint
CREATE TABLE "user_unlocks" (
	"user_id" uuid NOT NULL,
	"category_id" integer NOT NULL,
	"source" "unlock_source" NOT NULL,
	"unlocked_at" timestamp with time zone DEFAULT now() NOT NULL,
	"revoked" boolean DEFAULT false NOT NULL,
	"rev" bigint DEFAULT 0 NOT NULL,
	CONSTRAINT "user_unlocks_user_id_category_id_pk" PRIMARY KEY("user_id","category_id")
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"google_sub" text NOT NULL,
	"email" text,
	"display_name" text,
	"progress_rev" bigint DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "users_google_sub_unique" UNIQUE("google_sub")
);
--> statement-breakpoint
ALTER TABLE "applied_ops" ADD CONSTRAINT "applied_ops_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "subcategories" ADD CONSTRAINT "subcategories_category_id_categories_id_fk" FOREIGN KEY ("category_id") REFERENCES "public"."categories"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "subcategories" ADD CONSTRAINT "subcategories_base_subcategory_id_subcategories_id_fk" FOREIGN KEY ("base_subcategory_id") REFERENCES "public"."subcategories"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "subcategory_colors" ADD CONSTRAINT "subcategory_colors_subcategory_id_subcategories_id_fk" FOREIGN KEY ("subcategory_id") REFERENCES "public"."subcategories"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "subcategory_colors" ADD CONSTRAINT "subcategory_colors_color_id_pikmin_colors_id_fk" FOREIGN KEY ("color_id") REFERENCES "public"."pikmin_colors"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_progress" ADD CONSTRAINT "user_progress_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_progress" ADD CONSTRAINT "user_progress_subcategory_color_fk" FOREIGN KEY ("subcategory_id","color_id") REFERENCES "public"."subcategory_colors"("subcategory_id","color_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_unlocks" ADD CONSTRAINT "user_unlocks_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_unlocks" ADD CONSTRAINT "user_unlocks_category_id_categories_id_fk" FOREIGN KEY ("category_id") REFERENCES "public"."categories"("id") ON DELETE no action ON UPDATE no action;