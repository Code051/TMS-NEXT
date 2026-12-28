CREATE UNIQUE INDEX "devices_public_key_unique_idx" ON "devices" USING btree ("public_key") WHERE "public_key" IS NOT NULL;
