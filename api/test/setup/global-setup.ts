import { execFileSync } from 'node:child_process';
import { admin, dropAll, TEMPLATE, urlFor } from './db.js';

/** Antes de todas las pruebas: una plantilla con el esquema al día. Al acabar se borra todo. */
export default async function setup() {
  await dropAll();
  await admin((client) => client.query(`CREATE DATABASE "${TEMPLATE}"`));
  execFileSync('npx', ['prisma', 'migrate', 'deploy'], {
    env: { ...process.env, DATABASE_URL: urlFor(TEMPLATE) },
    stdio: ['ignore', 'ignore', 'inherit'],
  });
  return dropAll;
}
