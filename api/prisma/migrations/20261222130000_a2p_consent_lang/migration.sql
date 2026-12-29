-- Registro A2P: el consentimiento de SMS se separa en avisos de la óptica (el que había)
-- y promociones (nuevo), y cada cliente tiene el idioma de sus mensajes.
ALTER TABLE "Client" ADD COLUMN     "smsPromoConsentAt" TIMESTAMP(3),
ADD COLUMN     "smsPromoConsentText" TEXT,
ADD COLUMN     "smsPromoConsentSource" "ConsentSource",
ADD COLUMN     "lang" TEXT NOT NULL DEFAULT 'es';

-- El texto que aceptaron quienes ya dieron su consentimiento incluía las promociones: vale para las dos.
UPDATE "Client"
SET "smsPromoConsentAt" = "smsConsentAt", "smsPromoConsentText" = "smsConsentText", "smsPromoConsentSource" = "smsConsentSource"
WHERE "smsConsentAt" IS NOT NULL;

-- Quien se registró en el iPad en inglés recibe sus mensajes en inglés.
UPDATE "Client" c SET "lang" = 'en'
FROM "SelfRegistration" r
WHERE r."clientId" = c."id" AND r."outcome" = 'created' AND r."lang" = 'en';
