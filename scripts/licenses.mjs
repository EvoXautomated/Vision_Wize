// Genera LICENCIAS.md: las dependencias de terceros que se instalan en
// producción (api/ y web/, sin las de desarrollo) y la licencia de cada una.
// Uso: node scripts/licenses.mjs  (después de `npm install` en api/ y web/)
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const root = new URL('..', import.meta.url).pathname;

/** Paquetes de producción de una carpeta, recorriendo el árbol de `npm ls`. */
function prodPackages(dir) {
  const out = execFileSync('npm', ['ls', '--omit=dev', '--all', '--json', '--long'], {
    cwd: join(root, dir),
    maxBuffer: 64 * 1024 * 1024,
    stdio: ['ignore', 'pipe', 'ignore'],
  });
  const found = new Map();
  const walk = (deps = {}) => {
    for (const [name, d] of Object.entries(deps)) {
      if (!d.version || found.has(`${name}@${d.version}`)) continue;
      found.set(`${name}@${d.version}`, { name, version: d.version, path: d.path });
      walk(d.dependencies);
    }
  };
  walk(JSON.parse(out).dependencies);
  return [...found.values()];
}

const licenseFileRe = /^(licen[cs]e|copying|notice)/i;

function info(dir, p) {
  const path = p.path ?? join(root, dir, 'node_modules', p.name);
  const pkg = existsSync(join(path, 'package.json')) ? JSON.parse(readFileSync(join(path, 'package.json'), 'utf8')) : {};
  let license = pkg.license ?? (Array.isArray(pkg.licenses) ? pkg.licenses.map((l) => l.type ?? l).join(' OR ') : undefined);
  if (typeof license === 'object') license = license.type;
  const hasFile = existsSync(path) && readdirSync(path).some((f) => licenseFileRe.test(f));
  const repo = typeof pkg.repository === 'string' ? pkg.repository : pkg.repository?.url;
  const home = (pkg.homepage ?? repo ?? '').replace(/^git\+/, '').replace(/\.git$/, '').replace(/^git:\/\//, 'https://');
  return { ...p, license: license ?? 'Sin indicar', hasFile, home };
}

const all = new Map();
for (const dir of ['api', 'web']) {
  for (const p of prodPackages(dir)) {
    const key = `${p.name}@${p.version}`;
    const prev = all.get(key);
    if (prev) prev.parts.add(dir);
    else all.set(key, { ...info(dir, p), parts: new Set([dir]) });
  }
}
const list = [...all.values()].sort((a, b) => a.name.localeCompare(b.name) || a.version.localeCompare(b.version));

const byLicense = new Map();
for (const p of list) byLicense.set(p.license, (byLicense.get(p.license) ?? 0) + 1);
const summary = [...byLicense.entries()].sort((a, b) => b[1] - a[1]);

const PERMISSIVE = /^(\(?)(MIT|ISC|BSD-2-Clause|BSD-3-Clause|0BSD|Apache-2\.0|BlueOak-1\.0\.0|CC0-1\.0|CC-BY-4\.0|Unlicense|Python-2\.0|PSF-2\.0|MIT-0)/;
const review = list.filter((p) => !PERMISSIVE.test(p.license));

/** Por qué una licencia «para revisar» no impide usar el paquete. */
const NOTES = {
  '@img/sharp-libvips': 'biblioteca de imágenes que Next.js carga como binario aparte (enlace dinámico), sin modificarla. La LGPL lo permite en software cerrado si se conserva su aviso de licencia (va dentro del paquete) y se puede sustituir la biblioteca por otra versión, cosa que el enlace dinámico ya permite.',
};
const note = (name) => Object.entries(NOTES).find(([k]) => name.startsWith(k))?.[1];

const md = [
  '# Licencias de terceros',
  '',
  `Dependencias de código abierto que se instalan en producción en la API (\`api/\`) y la web (\`web/\`). Generado con \`node scripts/licenses.mjs\` el ${new Date().toISOString().slice(0, 10)}; vuelva a generarlo al cambiar dependencias.`,
  '',
  'Los paquetes con binarios nativos (`@img/sharp-*`, `@next/swc-*`…) dependen del sistema: aquí figuran los del ordenador donde se generó la lista; en el servidor se instalan los equivalentes para Linux, con la misma licencia.',
  '',
  'El código propio del proyecto no se publica con licencia abierta (`UNLICENSED`); su titularidad es la que fija el contrato. Las herramientas de desarrollo (compiladores, pruebas, linters) no se distribuyen y no figuran aquí.',
  '',
  '## Resumen',
  '',
  `${list.length} paquetes.`,
  '',
  '| Licencia | Paquetes |',
  '|---|---|',
  ...summary.map(([l, n]) => `| ${l} | ${n} |`),
  '',
  '## Para revisar',
  '',
  review.length
    ? 'Licencias que no son de las permisivas habituales (MIT, ISC, BSD, Apache-2.0 y similares):'
    : 'Ninguna: todas son licencias permisivas (MIT, ISC, BSD, Apache-2.0 y similares).',
  '',
  ...review.map((p) => `- \`${p.name}\` ${p.version}: ${p.license}${note(p.name) ? `. Es la ${note(p.name)}` : ''}`),
  ...(review.length ? [''] : []),
  '## Lista completa',
  '',
  '| Paquete | Versión | Licencia | Dónde | Proyecto |',
  '|---|---|---|---|---|',
  ...list.map((p) => `| \`${p.name}\` | ${p.version} | ${p.license} | ${[...p.parts].join(', ')} | ${p.home} |`),
  '',
];
writeFileSync(join(root, 'LICENCIAS.md'), md.join('\n'));
console.log(`LICENCIAS.md: ${list.length} paquetes, ${review.length} para revisar`);
for (const [l, n] of summary) console.log(`  ${l}: ${n}`);
if (review.length) console.log('Para revisar:', review.map((p) => `${p.name}@${p.version} (${p.license})`).join(', '));
