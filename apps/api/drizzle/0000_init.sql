CREATE TYPE "public"."decor_type_role" AS ENUM('normal', 'special');--> statement-breakpoint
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
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"image_url" text,
	"sort_order" integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE "decor_types" (
	"id" text PRIMARY KEY NOT NULL,
	"category_id" text NOT NULL,
	"name" text,
	"role" "decor_type_role" DEFAULT 'normal' NOT NULL,
	"base_decor_type_id" text,
	"sort_order" integer NOT NULL,
	CONSTRAINT "decor_types_base_only_for_special" CHECK (role = 'special' OR base_decor_type_id IS NULL)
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
CREATE TABLE "user_progress" (
	"user_id" uuid NOT NULL,
	"variant_id" text NOT NULL,
	"pot_count" integer DEFAULT 0 NOT NULL,
	"sprout_count" integer DEFAULT 0 NOT NULL,
	"decor_count" integer DEFAULT 0 NOT NULL,
	"rev" bigint DEFAULT 0 NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "user_progress_user_id_variant_id_pk" PRIMARY KEY("user_id","variant_id"),
	CONSTRAINT "user_progress_pot_count_nonneg" CHECK (pot_count >= 0),
	CONSTRAINT "user_progress_sprout_count_nonneg" CHECK (sprout_count >= 0),
	CONSTRAINT "user_progress_decor_count_nonneg" CHECK (decor_count >= 0)
);
--> statement-breakpoint
CREATE TABLE "user_unlocks" (
	"user_id" uuid NOT NULL,
	"category_id" text NOT NULL,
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
CREATE TABLE "variants" (
	"id" text PRIMARY KEY NOT NULL,
	"decor_type_id" text NOT NULL,
	"name" text,
	"color_id" smallint NOT NULL,
	"image_url" text,
	"sort_order" integer NOT NULL
);
--> statement-breakpoint
ALTER TABLE "applied_ops" ADD CONSTRAINT "applied_ops_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "decor_types" ADD CONSTRAINT "decor_types_category_id_categories_id_fk" FOREIGN KEY ("category_id") REFERENCES "public"."categories"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "decor_types" ADD CONSTRAINT "decor_types_base_decor_type_id_decor_types_id_fk" FOREIGN KEY ("base_decor_type_id") REFERENCES "public"."decor_types"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_progress" ADD CONSTRAINT "user_progress_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_progress" ADD CONSTRAINT "user_progress_variant_id_variants_id_fk" FOREIGN KEY ("variant_id") REFERENCES "public"."variants"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_unlocks" ADD CONSTRAINT "user_unlocks_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_unlocks" ADD CONSTRAINT "user_unlocks_category_id_categories_id_fk" FOREIGN KEY ("category_id") REFERENCES "public"."categories"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "variants" ADD CONSTRAINT "variants_decor_type_id_decor_types_id_fk" FOREIGN KEY ("decor_type_id") REFERENCES "public"."decor_types"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "variants" ADD CONSTRAINT "variants_color_id_pikmin_colors_id_fk" FOREIGN KEY ("color_id") REFERENCES "public"."pikmin_colors"("id") ON DELETE no action ON UPDATE no action;