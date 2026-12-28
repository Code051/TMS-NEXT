-- Email/password authentication replaces the initial phone-only identity model.
-- This migration assumes the initial scaffold has not been populated with real users.
ALTER TABLE "users" DROP COLUMN "phone_e164";
ALTER TABLE "users" ADD COLUMN "email" varchar(254) NOT NULL;
ALTER TABLE "users" ADD COLUMN "password_hash" text NOT NULL;
ALTER TABLE "users" ALTER COLUMN "display_name" SET NOT NULL;
ALTER TABLE "users" ADD CONSTRAINT "users_email_unique" UNIQUE ("email");
--> statement-breakpoint
CREATE TABLE "sessions" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE cascade,
  "refresh_token_hash" varchar(128) NOT NULL,
  "expires_at" timestamp with time zone NOT NULL,
  "revoked_at" timestamp with time zone,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "sessions_refresh_token_hash_unique" UNIQUE ("refresh_token_hash")
);
--> statement-breakpoint
CREATE INDEX "sessions_user_id_idx" ON "sessions" USING btree ("user_id");
--> statement-breakpoint
CREATE INDEX "sessions_expiry_idx" ON "sessions" USING btree ("expires_at");
