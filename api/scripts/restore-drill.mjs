// Simulacro de restauración de la copia de seguridad.
//
// Sin argumentos: copia la base de DATABASE_URL con pg_dump, la restaura en una
// base desechable (<base>_restore), compara fila a fila el número de registros
// de cada tabla y comprueba que las migraciones están al día. Al terminar borra
// la base desechable (KEEP=true la conserva para mirarla).
//
// Con un archivo: `node scripts/restore-drill.mjs copia.dump` restaura esa copia
// (formato personalizado de pg_dump) y muestra cuántos registros tiene cada tabla.
//
// Necesita pg_dump y pg_restore de PostgreSQL 17 en el PATH.
import 'dotenv/config';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import pg from 'pg';

const source = process.env.DATABASE_URL;
if (!source) throw new Error('Falta DATABASE_URL en api/.env');
const given = process.argv[2];

const target = new URL(source);
const name = `${target.pathname.slice(1).replace(/_restore$/, '')}_restore`;
target.pathname = `/${name}`;
const admin = new URL(source);
admin.pathname = '/postgres';

/** pg necesita la URL sin parámetros que no entiende (p. ej. `schema`). */
const plain = (u) => {
  const x = new URL(u);
  x.searchParams.delete('schema');
  return x.toString();
};

async function query(url, text) {
  const client = new pg.Client({ connectionString: plain(url) });
  await client.connect();
  try {
    return (await client.query(text)).rows;
  } finally {
    await client.end();
  }
}

/** Registros por tabla del esquema public, en orden alfabético. */
async function counts(url) {
  const tables = await query(
    url,
    `SELECT tablename FROM pg_tables WHERE schemaname = 'public' ORDER BY tablename`,
  );
  const out = {};
  for (const { tablename } of tables) {
    const [{ n }] = await query(url, `SELECT count(*)::int AS n FROM "public"."${tablename}"`);
    out[tablename] = n;
  }
  return out;
}

const dir = mkdtempSync(join(tmpdir(), 'restore-drill-'));
const file = given ?? join(dir, 'copia.dump');
let code = 1;
try {
  const t0 = Date.now();
  if (!given) {
    execFileSync('pg_dump', ['--format=custom', '--no-owner', '--no-acl', `--file=${file}`, plain(source)], { stdio: 'inherit' });
    console.log(`Copia: ${(statSync(file).size / 1024).toFixed(0)} KB en ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  }

  await query(admin.toString(), `DROP DATABASE IF EXISTS "${name}" WITH (FORCE)`);
  await query(admin.toString(), `CREATE DATABASE "${name}"`);
  const t1 = Date.now();
  execFileSync('pg_restore', ['--no-owner', '--no-acl', '--exit-on-error', `--dbname=${plain(target.toString())}`, file], { stdio: 'inherit' });
  console.log(`Restaurada en «${name}» en ${((Date.now() - t1) / 1000).toFixed(1)} s`);

  // Las migraciones de la copia deben coincidir con las del código.
  execFileSync('npx', ['prisma', 'migrate', 'status'], {
    env: { ...process.env, DATABASE_URL: target.toString() },
    stdio: 'inherit',
  });

  const after = await counts(target.toString());
  if (given) {
    console.table(after);
    code = 0;
  } else {
    const before = await counts(source);
    const rows = Object.keys({ ...before, ...after }).map((t) => ({
      tabla: t,
      original: before[t] ?? '—',
      restaurada: after[t] ?? '—',
      ok: before[t] === after[t] ? 'sí' : 'NO',
    }));
    console.table(rows);
    const bad = rows.filter((r) => r.ok !== 'sí');
    if (bad.length) throw new Error(`No coinciden: ${bad.map((r) => r.tabla).join(', ')}`);
    const total = Object.values(after).reduce((a, b) => a + b, 0);
    console.log(`Restauración correcta: ${rows.length} tablas y ${total} registros iguales que el original.`);
    code = 0;
  }
} catch (e) {
  console.error(e instanceof Error ? e.message : e);
} finally {
  if (process.env.KEEP !== 'true') await query(admin.toString(), `DROP DATABASE IF EXISTS "${name}" WITH (FORCE)`).catch(() => {});
  rmSync(dir, { recursive: true, force: true });
}
process.exit(code);
