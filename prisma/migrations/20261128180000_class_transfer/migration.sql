CREATE TABLE "class_transfers" (
    "id" TEXT NOT NULL,
    "sheetId" TEXT NOT NULL,
    "actorId" TEXT NOT NULL,
    "fromClass" "CharacterClass" NOT NULL,
    "toClass" "CharacterClass" NOT NULL,
    "discordId" TEXT,
    "completedSteps" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "error" TEXT,
    "dmUncertain" BOOLEAN NOT NULL DEFAULT false,
    "leaseUntil" TIMESTAMP(3),
    "finishedAt" TIMESTAMP(3),
    "supersededAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "class_transfers_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "class_transfers_sheetId_fkey" FOREIGN KEY ("sheetId") REFERENCES "character_sheets"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "class_transfers_sheetId_createdAt_idx" ON "class_transfers"("sheetId", "createdAt");
