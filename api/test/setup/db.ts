// Bases desechables de las pruebas de integración. Cada archivo de pruebas
// recibe la suya, copiada de una plantilla con las migraciones ya aplicadas:
// así los archivos no se pisan y pueden correr a la vez.
import 'dotenv/config';
import pg from 'pg';

const base = process.env.DATABASE_URL_TEST ?? process.env.DATABASE_URL;
if (!base) throw new Error('Falta DATABASE_URL_TEST (o DATABASE_URL) en api/.env');

/** Prefijo propio: nunca coincide con la base de desarrollo ni con las de los e2e. */
export const PREFIX = `${new URL(base).pathname.slice(1).replace(/_test$/, '')}_vt`;
export const TEMPLATE = `${PREFIX}_plantilla`;

export const urlFor = (name: string) => {
  const url = new URL(base);
  url.pathname = `/${name}`;
  return url.toString();
};

export async function admin<T>(run: (client: pg.Client) => Promise<T>): Promise<T> {
  const client = new pg.Client({ connectionString: urlFor('postgres') });
  await client.connect();
  try {
    return await run(client);
  } finally {
    await client.end();
  }
}

/** Borra todas las bases de pruebas que hayan quedado (también de ejecuciones interrumpidas). */
export async function dropAll() {
  await admin(async (client) => {
    const { rows } = await client.query<{ datname: string }>('SELECT datname FROM pg_database WHERE datname LIKE $1', [`${PREFIX}\\_%`]);
    for (const { datname } of rows) await client.query(`DROP DATABASE IF EXISTS "${datname}" WITH (FORCE)`);
  });
}
