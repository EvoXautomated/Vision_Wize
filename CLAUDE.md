# Vision Wize · CRM de la óptica

Monorepo: `api/` (NestJS + Prisma + PostgreSQL) y `web/` (Next.js + shadcn/ui, PWA para iPad). Ver README.md.

## Skills que hay que usar

- **Diseño e interfaz**: `.claude/skills/web-design-guidelines`. Al crear o cambiar pantallas de `web/`, revisar los archivos tocados contra `references/command.md` antes de dar el trabajo por terminado.
- **Arquitectura de componentes React**: `.claude/skills/composition-patterns`. Al crear o refactorizar componentes de `web/` seguir sus reglas: composición en vez de props booleanas, compound components, estado en providers y React 19 (`use()` y sin `forwardRef`).

### Adaptaciones al proyecto (prevalecen sobre las guías)

- La interfaz está en **español de EE. UU.**: mayúscula solo al inicio de títulos y botones (no Title Case), comillas «» o “”, y «…» en lugar de «...».
- Público: una tienda con iPad. Los objetivos táctiles son grandes (`size="lg"`), los desplegables son `SelectField` (`web/src/components/select-field.tsx`, sobre `ui/select`; no `<select>` nativo) y se escribe en segunda persona de usted en los textos al cliente.
- Las graduaciones, los diagnósticos y los seguros médicos nunca se guardan (contrato, cláusula 10.4).
- Los SMS salen en GSM-7, sin tildes (`toGsm`): cuidar la longitud de los textos.

## Comprobaciones

- API: `npx tsc --noEmit`, `npm run test:cov` (unitarias `src/**/*.spec.ts` + integración `test/*.test.ts`, que arranca la API entera sobre un Postgres desechable; `npm test` son solo las unitarias) y la prueba de humo `scripts/smoke.mjs` contra una base nueva.
- Web: `npx tsc --noEmit`, `npx eslint src`, `npm test` (unitarias de `src/lib`, textos y puente de API) y `npm run build`. Probar en el navegador a 1180×820 (iPad horizontal).
- Al añadir o cambiar una ruta de la API, añadir su prueba en `api/test/` (arnés en `api/test/setup/api.ts`). La cobertura tiene un suelo en `vitest.config`: no bajarlo.
- Pruebas de navegador: `npm --prefix web run test:e2e` (Playwright sobre el build de producción; arranca la API con una base desechable, necesita el Postgres local).
- El CI (`.github/workflows/ci.yml`) ejecuta todo lo anterior en cada subida.
