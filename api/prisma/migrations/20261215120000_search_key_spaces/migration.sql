-- Recalcula la clave de búsqueda con un solo espacio entre palabras, igual que `searchKeyOf`:
-- las fichas guardadas con espacios dobles no coincidían en el aviso de duplicado por nombre.
CREATE EXTENSION IF NOT EXISTS unaccent;
UPDATE "Client"
SET "searchKey" = regexp_replace(btrim(lower(unaccent("firstName" || ' ' || "lastName"))), '\s+', ' ', 'g')
WHERE "searchKey" <> regexp_replace(btrim(lower(unaccent("firstName" || ' ' || "lastName"))), '\s+', ' ', 'g');
