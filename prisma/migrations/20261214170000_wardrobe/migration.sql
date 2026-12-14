ALTER TYPE "PluginActionType" ADD VALUE 'SKIN_UPDATE';
ALTER TABLE "global_settings" ADD COLUMN "wardrobeEnabled" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "users" ADD COLUMN "wardrobeSuspended" BOOLEAN NOT NULL DEFAULT false;
CREATE TABLE "wardrobe_skins" (
  "id" TEXT PRIMARY KEY, "sheetId" TEXT NOT NULL REFERENCES "character_sheets"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "name" TEXT NOT NULL, "model" TEXT NOT NULL, "hash" TEXT NOT NULL, "url" TEXT NOT NULL,
  "value" TEXT NOT NULL, "signature" TEXT NOT NULL, "active" BOOLEAN NOT NULL DEFAULT false,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX "wardrobe_skins_sheetId_hash_key" ON "wardrobe_skins"("sheetId","hash");
CREATE INDEX "wardrobe_skins_hash_idx" ON "wardrobe_skins"("hash");
CREATE UNIQUE INDEX "wardrobe_one_active" ON "wardrobe_skins"("sheetId") WHERE "active";
CREATE TABLE "wardrobe_events" (
  "id" TEXT PRIMARY KEY, "userId" TEXT NOT NULL REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "sheetId" TEXT, "source" TEXT NOT NULL, "action" TEXT NOT NULL, "name" TEXT, "actorId" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "wardrobe_events_userId_createdAt_idx" ON "wardrobe_events"("userId","createdAt");
