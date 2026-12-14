ALTER TABLE "global_settings" ADD COLUMN "wardrobeLimit" INTEGER NOT NULL DEFAULT 10 CHECK ("wardrobeLimit" > 0);
