CREATE SCHEMA "accounts";
--> statement-breakpoint
CREATE TYPE "accounts"."app_role" AS ENUM('attendee', 'organiser', 'venue_operator', 'admin');--> statement-breakpoint
CREATE TYPE "accounts"."user_status" AS ENUM('active', 'suspended', 'deleted');--> statement-breakpoint
CREATE TABLE "accounts"."user_roles" (
	"user_id" uuid NOT NULL,
	"role" "accounts"."app_role" NOT NULL,
	"granted_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "user_roles_user_id_role_pk" PRIMARY KEY("user_id","role")
);
--> statement-breakpoint
CREATE TABLE "accounts"."users" (
	"id" uuid PRIMARY KEY NOT NULL,
	"email" "citext" NOT NULL,
	"full_name" text NOT NULL,
	"avatar_url" text,
	"bio" text,
	"status" "accounts"."user_status" DEFAULT 'active' NOT NULL,
	"personalisation_enabled" boolean DEFAULT true NOT NULL,
	"deleted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "users_email_unique" UNIQUE("email"),
	CONSTRAINT "deleted_status_matches" CHECK (("accounts"."users"."status" = 'deleted') = ("accounts"."users"."deleted_at" IS NOT NULL))
);
--> statement-breakpoint
ALTER TABLE "accounts"."user_roles" ADD CONSTRAINT "user_roles_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "accounts"."users"("id") ON DELETE restrict ON UPDATE no action;