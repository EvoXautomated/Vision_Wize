-- CreateEnum
CREATE TYPE "RegistrationOutcome" AS ENUM ('created', 'matched', 'possible_duplicate');

-- CreateEnum
CREATE TYPE "RegistrationResolution" AS ENUM ('applied', 'dismissed', 'merged', 'family', 'distinct');

-- AlterEnum
ALTER TYPE "ConsentSource" ADD VALUE 'kiosk';

-- AlterTable
ALTER TABLE "Client" ADD COLUMN     "confirmedAt" TIMESTAMP(3),
ADD COLUMN     "selfRegisteredAt" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "SelfRegistration" (
    "id" TEXT NOT NULL,
    "clientId" TEXT NOT NULL,
    "deviceId" TEXT,
    "lang" TEXT NOT NULL DEFAULT 'es',
    "outcome" "RegistrationOutcome" NOT NULL,
    "duplicateOfId" TEXT,
    "pending" JSONB NOT NULL DEFAULT '{}',
    "needsReview" BOOLEAN NOT NULL DEFAULT false,
    "resolvedAt" TIMESTAMP(3),
    "resolvedById" TEXT,
    "resolution" "RegistrationResolution",
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SelfRegistration_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "SelfRegistration_clientId_createdAt_idx" ON "SelfRegistration"("clientId", "createdAt");

-- CreateIndex
CREATE INDEX "SelfRegistration_deviceId_createdAt_idx" ON "SelfRegistration"("deviceId", "createdAt");

-- CreateIndex
CREATE INDEX "SelfRegistration_needsReview_idx" ON "SelfRegistration"("needsReview");

-- CreateIndex
CREATE INDEX "SelfRegistration_createdAt_idx" ON "SelfRegistration"("createdAt");

-- AddForeignKey
ALTER TABLE "SelfRegistration" ADD CONSTRAINT "SelfRegistration_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "Client"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

