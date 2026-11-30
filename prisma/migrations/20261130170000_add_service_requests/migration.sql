-- AlterEnum
ALTER TYPE "ConversationType" ADD VALUE 'SERVICE';

-- CreateEnum
CREATE TYPE "ServiceType" AS ENUM ('MATERIAL_ORDER', 'BUILD_PRINT', 'CUSTOM_TRAME');

-- CreateEnum
CREATE TYPE "ServiceRequestStatus" AS ENUM ('PENDING', 'IN_PROGRESS', 'DONE', 'REFUSED', 'CANCELLED');

-- CreateTable
CREATE TABLE "service_requests" (
    "id" TEXT NOT NULL,
    "playerId" TEXT NOT NULL,
    "type" "ServiceType" NOT NULL,
    "status" "ServiceRequestStatus" NOT NULL DEFAULT 'PENDING',
    "title" VARCHAR(120) NOT NULL,
    "details" JSONB NOT NULL,
    "conversationId" TEXT NOT NULL,
    "handledById" TEXT,
    "lastMessageAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "closedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "service_requests_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "service_requests_conversationId_key" ON "service_requests"("conversationId");

-- CreateIndex
CREATE INDEX "service_requests_status_lastMessageAt_idx" ON "service_requests"("status", "lastMessageAt");

-- CreateIndex
CREATE INDEX "service_requests_type_status_idx" ON "service_requests"("type", "status");

-- CreateIndex
CREATE INDEX "service_requests_playerId_idx" ON "service_requests"("playerId");

-- AddForeignKey
ALTER TABLE "service_requests" ADD CONSTRAINT "service_requests_playerId_fkey" FOREIGN KEY ("playerId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "service_requests" ADD CONSTRAINT "service_requests_handledById_fkey" FOREIGN KEY ("handledById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "service_requests" ADD CONSTRAINT "service_requests_conversationId_fkey" FOREIGN KEY ("conversationId") REFERENCES "conversations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
