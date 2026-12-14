// Restablece el PIN del dueño cuando lo ha olvidado (nadie más puede cambiarlo).
// Uso, desde la Shell de la API en Render o con DATABASE_URL apuntando a la base:
//   NEW_PIN=<4 dígitos> node scripts/reset-owner-pin.mjs
// Si hay más de un dueño activo, indicar cuál con OWNER_NAME="<nombre completo>".
// Desbloquea el PIN, cierra sus sesiones y deja constancia en el registro de cambios.
import 'dotenv/config';
import bcrypt from 'bcryptjs';
import pg from 'pg';

const pin = process.env.NEW_PIN ?? '';
if (!/^\d{4}$/.test(pin)) throw new Error('Indique NEW_PIN con 4 dígitos');
if (['0000', '1234'].includes(pin)) throw new Error('Elija un PIN que no sea 0000 ni 1234');
if (!process.env.DATABASE_URL) throw new Error('Falta DATABASE_URL');

const url = new URL(process.env.DATABASE_URL);
url.searchParams.delete('schema');
const db = new pg.Client({ connectionString: url.toString() });
await db.connect();
try {
  const { rows } = await db.query(
    `SELECT id, "fullName" FROM "User" WHERE role = 'owner' AND active AND "deletedAt" IS NULL
     AND ($1::text IS NULL OR "fullName" = $1) ORDER BY "createdAt"`,
    [process.env.OWNER_NAME ?? null],
  );
  if (!rows.length) throw new Error('No hay ningún dueño activo con ese nombre');
  if (rows.length > 1) {
    throw new Error(`Hay varios dueños: indique OWNER_NAME (${rows.map((r) => `«${r.fullName}»`).join(', ')})`);
  }
  const [owner] = rows;
  await db.query('BEGIN');
  await db.query(
    `UPDATE "User" SET "pinHash" = $2, "failedPinCount" = 0, "pinLockedUntil" = NULL, "updatedAt" = now() WHERE id = $1`,
    [owner.id, await bcrypt.hash(pin, 10)],
  );
  await db.query(`UPDATE "Session" SET "revokedAt" = now() WHERE "userId" = $1 AND "revokedAt" IS NULL`, [owner.id]);
  await db.query(
    `INSERT INTO "AuditLog" (id, entity, "entityId", action, changes) VALUES (gen_random_uuid(), 'user', $1, 'update', $2)`,
    [owner.id, JSON.stringify({ pin: 'restablecido desde la consola' })],
  );
  await db.query('COMMIT');
  console.log(`PIN de «${owner.fullName}» restablecido. Ya puede entrar con el nuevo.`);
} catch (e) {
  await db.query('ROLLBACK').catch(() => {});
  console.error(e instanceof Error ? e.message : e);
  process.exitCode = 1;
} finally {
  await db.end();
}
