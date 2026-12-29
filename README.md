# Vision Wize · Sistema para la óptica

Sistema por fases para una óptica de una sola tienda: **CRM de clientes (Fase 1)**, inventario de monturas (Fase 2) y web con catálogo y reservas (Fase 3). Este repositorio contiene la Fase 1.

| Carpeta | Qué es | Stack |
|---|---|---|
| `api/` | API REST | NestJS 12 · Prisma 7 · PostgreSQL 17 |
| `web/` | App para el iPad (PWA) | Next.js 16 · React 19 · shadcn/ui · TanStack Query |

## Fase 1 · qué incluye

- **Equipo y permisos**: dueño, recepción, médico y vendedora. Cada persona entra con su PIN de 4 dígitos (bloqueo tras 5 intentos). Los permisos se comprueban en la API y el dueño puede ajustarlos desde *Ajustes → Permisos*. Solo se puede entrar desde un **dispositivo autorizado**: el primero se autoriza solo con el primer PIN correcto y los demás con un código de un solo uso que genera el dueño en Ajustes → Equipo. `DEVICE_TRUST=false` lo desactiva (desarrollo, o para recuperar el acceso si se pierde el único dispositivo).
- **Ficha de cliente**: datos de contacto, cumpleaños, preferencia de aviso, consentimiento de SMS y correo con fecha, vendedora, etiquetas, notas y un historial con todo lo ocurrido.
- **Sin duplicados**: búsqueda por nombre (sin acentos), teléfono, correo o etiqueta; aviso al registrar si ya existe, y unión de fichas sin perder historial (dueño y recepción).
- **Modo registro**: el cliente se registra solo en el iPad de la tienda (ver más abajo).
- **Visitas**: recepción → examen → venta → en laboratorio → lentes listos → entregado, con la pantalla *Hoy*. De cada examen se guarda **solo la fecha**: ni graduaciones ni diagnósticos.
- **Agenda**: citas por semana, con confirmación al agendar y recordatorio 24 h antes.
- **Seguimiento automático**: revisión anual (con segundo aviso), «lentes listos», bienvenida y cumpleaños. Si se corrige la fecha del examen, el aviso se recalcula. Las bajas se respetan siempre. Los clientes sin SMS ni correo con permiso pasan a la lista *Por llamar*.
- **Importación desde Excel/CSV** con un informe previo, y **exportación** a Excel (.xlsx) o CSV.
- **Campañas** por SMS o correo a un grupo de clientes (etiquetas, vendedora, cumpleaños del mes, sin venir desde hace N meses, revisión vencida). Incluyen vista previa de cuántos las recibirán, contador de SMS, envío de prueba, confirmación y resultados (enviados, entregados, en cola, fallidos y bajas). Solo reciben quienes dieron su consentimiento y no se dieron de baja.
- **Panel del dueño**: clientes, visitas, entregas, revisiones vencidas, citas, inasistencia, mensajes, vendedoras y etiquetas.
- **Nada se borra del todo**: borrado lógico y registro de cambios (`AuditLog`).

## Modo registro

Para que el cliente se registre solo, alguien del equipo abre el menú de usuario → *Modo registro*. Se cierra su sesión y el iPad queda en `/registro`: cualquier otra pantalla de la app lleva de vuelta ahí, también al recargar o reabrir la app.

El cliente empieza en la bienvenida y elige allí el idioma («Continuar en español» o «Continue in English»). Después ve tres pantallas cortas: *¿Cómo se llama?* (nombre y apellidos), *¿Cómo le avisamos?* (teléfono móvil o correo) y *Un par de cosas más* (si quiere, fecha de nacimiento y cómo nos conoció, y las casillas de SMS y correo, sin marcar, con su texto legal). Al terminar ve «Gracias» y, a los 8 segundos, vuelve la bienvenida en español y con la letra en su tamaño normal. El botón «Aa» de la cabecera agranda la letra. Si deja el iPad a medias, al minuto sale «¿Sigue ahí?» y, 15 segundos después, la pantalla se vacía. Nunca ve si ya era cliente ni datos de otra ficha, y no se piden graduaciones, diagnósticos ni seguros.

Su ficha entra al momento: en *Hoy* aparece bajo «Se registraron hoy» (nuevo, ya era cliente, cambios por confirmar o posible duplicado) y los avisos se resuelven desde la ficha. El quiosco solo funciona en un dispositivo autorizado y admite hasta 30 registros cada 10 minutos por iPad.

Para salir: *Personal* → elegir a la persona y escribir su PIN. Un PIN correcto quita el modo registro y entra en la app.

**Fijar el iPad con «Acceso guiado»**, para que el cliente no salga de la app: active *Ajustes → Accesibilidad → Acceso guiado* y ponga un código. Con la app abierta en el registro, un triple clic del botón superior (o del botón de inicio, en los iPad que lo tienen) empieza el acceso guiado; otro triple clic y el código lo terminan.

## Puesta en marcha (desarrollo)

Requisitos: Node 24 y Docker.

```bash
docker run -d --name optica-pg -e POSTGRES_USER=optica -e POSTGRES_PASSWORD=optica \
  -e POSTGRES_DB=optica -p 5434:5432 -v optica-pgdata:/var/lib/postgresql/data postgres:17

cd api && cp .env.example .env && npm install && npx prisma migrate deploy && npm run db:seed && npm run start:dev
cd web && cp .env.example .env.local && npm install && npm run dev   # http://localhost:3010
```

La semilla crea al dueño (PIN `0000`) y, con `SEED_DEMO=true`, un equipo de prueba: recepción `1111`, médico `2222` y vendedoras `3333` y `4444`. La documentación de la API está en http://localhost:4000/docs.

**Mensajes**: si no se configuran `RESEND_API_KEY`/`EMAIL_FROM` (correo) y `TWILIO_*` (SMS), los envíos quedan registrados en *modo prueba* y no salen. Para SMS en EE. UU. hace falta el registro A2P 10DLC.

En Twilio, con `PUBLIC_API_URL` en `https://…`, configura en el número (o en el Messaging Service):
- *A message comes in* → `POST {PUBLIC_API_URL}/v1/public/twilio/inbound`. Las respuestas STOP dan de baja al cliente en su ficha.
- El estado de entrega llega solo a `/v1/public/twilio/status`.

Los dos webhooks comprueban la firma `X-Twilio-Signature` con `TWILIO_AUTH_TOKEN`.

En Resend, un webhook a `POST {PUBLIC_API_URL}/v1/public/resend/webhook` (eventos `email.delivered`, `email.bounced` y `email.complained`) con su secreto en `RESEND_WEBHOOK_SECRET` marca los correos como entregados o fallidos y da de baja a quien los marca como spam.

La puesta en producción paso a paso está en [DESPLIEGUE.md](DESPLIEGUE.md); las copias de seguridad y cómo restaurarlas, en [COPIAS.md](COPIAS.md); los avisos y el monitor de producción, en la sección 7 de DESPLIEGUE.md; el manejo diario para el dueño, en [GUIA-ADMINISTRACION.md](GUIA-ADMINISTRACION.md).

Los SMS de marketing terminan con «Resp. STOP para darse de baja.», que no lleva tildes a propósito: una sola tilde hace que el SMS pase de 160 a 70 caracteres por tramo.

**Pruebas**. Las de integración, la de humo y las de navegador necesitan el Postgres de `docker-compose` en marcha; cada una crea y borra sus propias bases desechables.

```bash
npm --prefix api test             # unitarias de la API (sin base de datos)
npm --prefix api run test:int     # integración: la API entera por HTTP, una base por archivo (api/test)
npm --prefix api run test:cov     # las dos anteriores con cobertura (informe en api/coverage)
npm --prefix api run test:e2e     # prueba de humo: base `<base>_e2e`, migraciones, semilla y la API compilada
npm --prefix web test             # unitarias de la web (utilidades, textos y puente hacia la API)
npm --prefix web run test:e2e     # pruebas de navegador (Playwright) sobre el build de producción
```

La cobertura tiene un suelo en `api/vitest.config.ts` y `web/vitest.config.mts`: si baja, el CI falla.

**En producción** (`NODE_ENV=production`) la API no arranca sin `APP_SECRET` (32 caracteres o más), `PUBLIC_API_URL` con `https://` y `CORS_ORIGIN` con la dirección de la web; la semilla exige `SEED_OWNER_PIN`.

**Prueba de humo** (contra una base con la semilla recién cargada):

```bash
API_URL=http://localhost:4000/v1 APP_SECRET=<el de la API> node api/scripts/smoke.mjs
```
