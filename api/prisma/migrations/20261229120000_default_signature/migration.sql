-- La firma de fábrica era «Mi Óptica» y tapaba el nombre real de la óptica en los mensajes y en el
-- consentimiento. Vacía, se usa el nombre de la óptica; una firma puesta por el dueño no se toca.
UPDATE "Setting" SET "value" = jsonb_set("value", '{signature}', '""')
WHERE "key" = 'messages' AND "value"->>'signature' = 'Mi Óptica';
