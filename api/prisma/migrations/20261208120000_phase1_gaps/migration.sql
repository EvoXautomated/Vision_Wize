-- Fase 1, lo que faltaba del contrato: texto y origen del consentimiento,
-- reseña en Google, resumen semanal al dueño y familias vinculadas.
-- Los consentimientos anteriores quedan sin texto ni origen (no se guardaban).

-- CreateEnum
CREATE TYPE "ConsentSource" AS ENUM ('checkin', 'edit', 'import', 'web');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "MessageKind" ADD VALUE 'review';
ALTER TYPE "MessageKind" ADD VALUE 'weekly_summary';

-- AlterTable
ALTER TABLE "Client" ADD COLUMN     "emailConsentSource" "ConsentSource",
ADD COLUMN     "emailConsentText" TEXT,
ADD COLUMN     "familyId" TEXT,
ADD COLUMN     "smsConsentSource" "ConsentSource",
ADD COLUMN     "smsConsentText" TEXT;

-- CreateTable
CREATE TABLE "Family" (
    "id" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Family_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Client_familyId_idx" ON "Client"("familyId");

-- AddForeignKey
ALTER TABLE "Client" ADD CONSTRAINT "Client_familyId_fkey" FOREIGN KEY ("familyId") REFERENCES "Family"("id") ON DELETE SET NULL ON UPDATE CASCADE;

