# Autorregistro de clientes: plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Que el cliente se registre solo en el iPad de la tienda (modo registro), su ficha entre al sistema al momento y el equipo solo intervenga en cambios de contacto y posibles duplicados.

**Architecture:** Un módulo `kiosk` en la API con dos rutas públicas protegidas por el token de dispositivo autorizado; una función pura decide si el registro es nuevo, la misma persona o un posible duplicado, y cada envío queda en la tabla `SelfRegistration`. En la web, `/registro` vive fuera del grupo `(app)`; una marca en `localStorage` mantiene el iPad en modo registro hasta que alguien entra con su PIN.

**Tech Stack:** NestJS 11 + Prisma + PostgreSQL (`api/`), Next.js + React 19 + shadcn/ui + TanStack Query (`web/`), Vitest, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-16-autorregistro-clientes-design.md`

## Global Constraints

- El quiosco nunca devuelve ni muestra datos de una ficha existente, ni revela si el cliente ya existía: `POST /kiosk/registrations` responde siempre `201 { "ok": true }` con datos válidos.
- No se pide ni se guarda graduación, diagnóstico ni seguro médico (contrato, cláusula 10.4).
- Todo consentimiento se guarda con fecha, texto exacto mostrado y origen `kiosk`. Una casilla sin marcar no retira un consentimiento previo.
- Interfaz en español de EE. UU. y en inglés (`web/src/i18n/messages/*`, ambos idiomas siempre): mayúscula solo inicial, «…» en vez de «...», trato de usted al cliente.
- Objetivos táctiles `size="lg"`; desplegables con `SelectField`, nunca `<select>` nativo; fechas con `DateField`.
- React 19: `use()` y sin `forwardRef`; composición en vez de props booleanas (`.claude/skills/composition-patterns`).
- Los mensajes de error de la API se escriben en español y se añade su traducción en `api/src/common/error-i18n.ts`.
- Toda ruta nueva de la API lleva su prueba en `api/test/`. El suelo de cobertura de `vitest.config` no se baja.
- Sin dependencias nuevas.
- Antes de dar por terminada una tarea de `web/`, revisar los archivos tocados contra `.claude/skills/web-design-guidelines/references/command.md`.

## Review Focus

1. **Dos envíos casi simultáneos de la misma persona** (doble toque en «Terminar registro»): debe quedar una sola ficha. → Prueba en la tarea 3.
2. **Nombre con tildes, mayúsculas o espacios distintos** («maria  gonzalez» frente a «María González»): debe reconocerse como la misma persona. → Pruebas en las tareas 2 y 3.
3. **Teléfono con formato libre** («(305) 555-0101», «+1 305 555 0101», 7 dígitos): los dos primeros coinciden con `13055550101`; el tercero da 400 sin crear nada. → Prueba en la tarea 3.
4. **Recargar o reabrir la app en modo registro**: sigue en `/registro`, sin pasar por la app ni por una sesión anterior. → Prueba en la tarea 8.
5. **Aplicar un cambio de teléfono que entretanto ya es de otro cliente**: 409 y el aviso sigue abierto. → Prueba en la tarea 4.

---

## Estructura de archivos

| Archivo | Responsabilidad |
|---|---|
| `api/prisma/schema.prisma` + migración `20261216120000_self_registration` | Datos nuevos |
| `api/src/kiosk/match.ts` (+ `match.spec.ts`) | Función pura de coincidencia |
| `api/src/kiosk/kiosk.dto.ts` | DTO del registro |
| `api/src/kiosk/kiosk.service.ts` | Config, alta/coincidencia, límite |
| `api/src/kiosk/kiosk.controller.ts` | `GET /kiosk/config`, `POST /kiosk/registrations` |
| `api/src/kiosk/registrations.service.ts` | Listado del día y resolución de avisos |
| `api/src/kiosk/registrations.controller.ts` | `POST /self-registrations/:id/{apply,dismiss,distinct}` |
| `api/src/kiosk/kiosk.module.ts` | Módulo |
| `api/test/kiosk.test.ts` | Integración de todo lo anterior |
| `web/src/lib/kiosk.ts` | Marca de modo registro y tipos |
| `web/src/lib/use-idle-reset.ts` (+ test) | Temporizador de inactividad |
| `web/src/app/registro/page.tsx` | Pantallas del cliente |
| `web/src/components/kiosk/*` | Pasos del formulario (bienvenida, datos, avisos, gracias) |
| `web/src/components/registration-notice.tsx` | Avisos en la ficha |
| `web/src/i18n/messages/kiosk.ts` | Textos del quiosco |
| `web/e2e/registro.spec.ts` | Pruebas de navegador |

---

### Task 1: Datos

**Files:**
- Modify: `api/prisma/schema.prisma`
- Create: `api/prisma/migrations/20261216120000_self_registration/migration.sql` (con `npx prisma migrate dev --name self_registration`, renombrando la carpeta a ese sello)

**Interfaces:**
- Produces (Prisma): `ConsentSource.kiosk`; `Client.selfRegisteredAt: DateTime?`, `Client.confirmedAt: DateTime?`, `Client.registrations: SelfRegistration[]`; enums `RegistrationOutcome { created, matched, possible_duplicate }` y `RegistrationResolution { applied, dismissed, merged, family, distinct }`; modelo:

```prisma
/// Cada envío del modo registro (autorregistro del cliente en el iPad).
model SelfRegistration {
  id            String                  @id @default(uuid())
  clientId      String
  client        Client                  @relation(fields: [clientId], references: [id])
  deviceId      String?
  lang          String                  @default("es")
  outcome       RegistrationOutcome
  duplicateOfId String? // ficha candidata, en possible_duplicate
  pending       Json                    @default("{}") // PendingChanges
  needsReview   Boolean                 @default(false) // aviso abierto
  resolvedAt    DateTime?
  resolvedById  String?
  resolution    RegistrationResolution?
  createdAt     DateTime                @default(now())

  @@index([clientId, createdAt])
  @@index([deviceId, createdAt])
  @@index([needsReview])
  @@index([createdAt])
}
```

- [x] **Step 1:** Editar el esquema como arriba (comentario de `kiosk`: «en el iPad de la tienda, por el propio cliente»).
- [x] **Step 2:** Generar la migración y el cliente. Run: `cd api && npx prisma migrate dev --name self_registration && npx tsc --noEmit`. Expected: migración creada, sin errores de tipos.
- [x] **Step 3:** Run: `npm test`. Expected: PASS (nada usa aún lo nuevo).
- [x] **Step 4:** Commit: `Autorregistro: tabla de registros y marca de ficha sin confirmar`.

---

### Task 2: Función de coincidencia

**Files:**
- Create: `api/src/kiosk/match.ts`
- Test: `api/src/kiosk/match.spec.ts`

**Interfaces:**
- Produces:

```ts
export interface KioskIdentity { searchKey: string; phone: string | null; email: string | null; birthDate: string | null } // ya normalizados; birthDate aaaa-mm-dd
export interface Candidate extends KioskIdentity { id: string }
export type Match =
  | { kind: 'new' }
  | { kind: 'same'; id: string }
  | { kind: 'possible_duplicate'; id: string };
/** `candidates`: fichas vivas que comparten nombre, teléfono o correo, de la más reciente a la más antigua. */
export function classify(input: KioskIdentity, candidates: Candidate[]): Match;
```

Regla: «fuerte» = mismo `searchKey` **y** (mismo teléfono, o mismo correo, o misma fecha de nacimiento), comparando solo valores no nulos. Exactamente una fuerte → `same`. Ninguna candidata → `new`. Cualquier otro caso → `possible_duplicate` con la candidata más parecida: primero las fuertes, luego mismo teléfono, luego mismo correo, luego mismo nombre; a igualdad, la primera de la lista.

- [x] **Step 1: Pruebas que fallan** (`describe('classify')`), con `input = { searchKey: 'maria gonzalez', phone: '13055550101', email: 'maria@example.com', birthDate: '1985-04-12' }`:
  - `sin candidatas → new`
  - `mismo nombre y teléfono → same`
  - `mismo nombre y correo → same`
  - `mismo nombre y fecha de nacimiento, sin teléfono ni correo en común → same`
  - `mismo teléfono, otro nombre → possible_duplicate` con ese id
  - `mismo nombre, ningún otro dato en común → possible_duplicate`
  - `mismo nombre, candidata sin teléfono, correo ni fecha → possible_duplicate` (nulos no cuentan como coincidencia)
  - `dos fuertes → possible_duplicate` con la primera
  - `una con mismo correo y otra con mismo teléfono, ambas con otro nombre → possible_duplicate` con la del teléfono
- [x] **Step 2:** Run: `cd api && npx vitest run src/kiosk/match.spec.ts`. Expected: FAIL (módulo inexistente).
- [x] **Step 3:** Implementar `classify`.
- [x] **Step 4:** Run: el mismo comando. Expected: PASS (9 pruebas).
- [x] **Step 5:** Commit: `Autorregistro: regla de coincidencia con fichas existentes`.

---

### Task 3: Rutas del quiosco

**Files:**
- Create: `api/src/kiosk/kiosk.dto.ts`, `kiosk.service.ts`, `kiosk.controller.ts`, `kiosk.module.ts`
- Modify: `api/src/app.module.ts` (añadir `KioskModule`), `api/src/auth/devices.service.ts`, `api/src/auth/auth.module.ts` (exportar `DevicesService` si no lo está), `api/src/settings/settings.service.ts`, `api/src/common/error-i18n.ts`, `api/test/setup/api.ts`
- Test: `api/test/kiosk.test.ts`

**Interfaces:**
- Consumes: `classify` (tarea 2); `consentData`, `searchKeyOf`, `ClientsService.consentTexts(lang)` de `clients.service.ts`; `normalizePhone`, `normalizeEmail`, `toDate`, `ymd`; `AuditService.log`.
- Produces:

```ts
// devices.service.ts — puerta del quiosco: exige un dispositivo autorizado.
// Con DEVICE_TRUST=false devuelve null. Sin token válido, o si aún no hay ninguno
// autorizado (bootstrap), lanza el mismo ForbiddenException que gate() (code DEVICE_NOT_TRUSTED).
async require(token: string | undefined): Promise<string | null>;

// settings.service.ts — DEFAULT_SETTINGS gana:
kiosk: { sources: ['Recomendación', 'Redes sociales', 'Google', 'Pasaba por aquí', 'Otro'] as string[] }

// kiosk.dto.ts
export class KioskRegistrationDto {
  firstName: string;   // 1–80
  lastName: string;    // 1–80
  phone?: string;      // ≤30
  email?: string;      // IsEmail, ≤200
  birthDate?: string;  // aaaa-mm-dd
  source?: string;     // ≤120
  smsConsent?: boolean;
  emailConsent?: boolean;
}

// kiosk.service.ts
export interface PendingChanges {
  phone?: string;
  email?: string;
  smsConsent?: { at: string; text: string };
  emailConsent?: { at: string; text: string };
  resubscribe?: true;
}
export const KIOSK_LIMIT = { max: 30, windowMinutes: 10 };
config(deviceToken: string | undefined, lang: Lang): Promise<{ shop: string; consent: { sms: string; email: string }; sources: string[] }>;
register(dto: KioskRegistrationDto, deviceToken: string | undefined, lang: Lang): Promise<{ ok: true }>;
```

- Rutas: `@Public() @Get('kiosk/config')`, `@Public() @Post('kiosk/registrations')` (201). Ambas leen `x-device-token` y el idioma como hace `ClientsController`.
- `api/test/setup/api.ts`: añadir a `Api` `kiosk(method: Method, path: string, deviceToken?: string): request.Test` (petición sin sesión con `X-Device-Token`, por defecto `api.device()`).

Comportamiento de `register` (dentro de una transacción):
1. `require(deviceToken)`; contar `SelfRegistration` de ese `deviceId` en los últimos 10 minutos; con 30 o más → `HttpException` 429 «Demasiados registros seguidos. Avise al personal.».
2. Validar: teléfono normalizado de 11 a 15 dígitos o 400 «Teléfono no válido»; sin teléfono ni correo → 400 «Escriba un teléfono o un correo»; `smsConsent` sin teléfono o `emailConsent` sin correo → 400 «Falta el dato para ese aviso».
3. Tomar `pg_advisory_xact_lock(hashtext(searchKey))` para que dos envíos simultáneos del mismo nombre se procesen en serie.
4. Buscar candidatas vivas (`deletedAt: null, mergedIntoId: null`) por `searchKey`, teléfono o correo, `orderBy updatedAt desc`, y llamar a `classify`.
5. Según el resultado:
   - `new` → crear `Client` (`selfRegisteredAt: now`, `contactPref`: `sms` si hay teléfono, si no `email`; consentimientos con `consentData(..., ConsentSource.kiosk)`), `SelfRegistration { outcome: 'created' }`, auditoría `create`.
   - `possible_duplicate` → igual, con `outcome: 'possible_duplicate'`, `duplicateOfId`, `needsReview: true`.
   - `same` → no crear ficha. Rellenar `phone`, `email`, `birthDate`, `source` solo si la ficha los tiene vacíos. Teléfono o correo distinto al de la ficha → a `pending`. Consentimiento marcado que la ficha no tiene: si el canal coincide con el de la ficha (o se acaba de rellenar) → aplicarlo con `consentData`; si el canal va en `pending` → `pending.smsConsent` / `pending.emailConsent` con `{ at, text }`. Si la ficha tiene `unsubscribedAt` y marcó alguna casilla → no aplicar consentimiento, `pending.resubscribe = true`. `SelfRegistration { outcome: 'matched', pending, needsReview: claves de pending > 0 }`. Auditoría `update` solo si cambió algo.
6. **Baja por canal (en los tres casos):** si alguna ficha viva con ese mismo teléfono tiene `unsubscribedAt`, no se guarda el consentimiento de SMS y el registro lleva `pending.resubscribe = true` y `needsReview: true`; lo mismo con el correo.
7. Toda auditoría del quiosco: `actorId: null`, y en `changes` `via: 'kiosk'` y `deviceId`.

- [x] **Step 1: Pruebas que fallan** en `api/test/kiosk.test.ts` (arnés `startApi`, `api.kiosk`). `const body = { firstName: 'María', lastName: 'González', phone: '(305) 555-0101', email: 'maria@example.com', birthDate: '1985-04-12', smsConsent: true }`:
  - `config da el nombre, los textos y las opciones sin datos de clientes`: 200, `consent.sms` empieza por «Acepto recibir mensajes de texto de Mi Óptica», `sources` con 5 elementos; con `accept-language: en`, «I agree to receive text messages».
  - `sin dispositivo autorizado no hay config ni registro`: sin cabecera y con token inventado → 403 con `code: 'device_not_trusted'` en ambas rutas.
  - `un cliente nuevo crea su ficha sin confirmar`: 201 `{ ok: true }` exacto; la ficha tiene `phone: '13055550101'`, `smsConsentSource: 'kiosk'`, `smsConsentText` con el texto, `emailConsentAt: null`, `selfRegisteredAt` no nulo, `confirmedAt: null`, `sellerId: null`; registro `outcome: 'created'`, `needsReview: false`; auditoría `create` con `actorId: null` y `changes.via: 'kiosk'`.
  - `el texto de consentimiento se guarda en el idioma del cliente`: con `accept-language: en`, `smsConsentText` empieza por «I agree».
  - `la misma persona no crea otra ficha`: repetir `body` como `{ firstName: 'maria', lastName: ' gonzalez ', phone: '+1 305 555 0101' }` → 201 `{ ok: true }`; sigue habiendo 1 ficha; registro `matched`, `needsReview: false`.
  - `rellena los datos que la ficha no tenía`: ficha creada por recepción solo con nombre y teléfono; el registro añade correo y fecha de nacimiento y marca `emailConsent` → la ficha gana `email`, `birthDate` y `emailConsentSource: 'kiosk'`; `needsReview: false`.
  - `un teléfono distinto queda pendiente con su consentimiento`: ficha con nombre, correo y teléfono A sin consentimiento de SMS; registro con mismo nombre y correo, teléfono B y `smsConsent: true` → la ficha conserva A y `smsConsentAt: null`; `pending` = `{ phone: B normalizado, smsConsent: { at, text } }`; `needsReview: true`.
  - `dejar una casilla sin marcar no retira el consentimiento`: ficha con SMS aceptado; registro idéntico con `smsConsent: false` → `smsConsentAt` no cambia.
  - `no revierte una baja`: ficha con `unsubscribedAt`; registro con `smsConsent: true` → `unsubscribedAt` sigue, `smsConsentAt` no cambia, `pending.resubscribe === true`.
  - `un teléfono dado de baja no recibe consentimiento aunque sea otra persona`: ficha «Ana Ruiz» con teléfono A y `unsubscribedAt`; registro «Luis Ruiz» con teléfono A y `smsConsent: true` → la ficha nueva tiene `smsConsentAt: null` y el registro `pending.resubscribe === true`.
  - `mismo teléfono y otro nombre crea ficha con aviso de duplicado`: 2 fichas; registro `possible_duplicate`, `duplicateOfId` = la primera, `needsReview: true`.
  - `la respuesta es idéntica en los tres casos`: estado y cuerpo iguales para nuevo, misma persona y duplicado.
  - `valida lo que escribe el cliente`: sin teléfono ni correo → 400; teléfono `555-0101` → 400; `smsConsent: true` sin teléfono → 400; sin apellido → 400; en todos, `client.count()` no cambia.
  - `dos envíos a la vez dejan una sola ficha`: `Promise.all` de dos POST iguales con un nombre nuevo → 201 ambos, 1 ficha, registros `created` y `matched`.
  - `corta tras 30 registros en 10 minutos`: insertar 30 `SelfRegistration` del dispositivo con `prisma` → el siguiente POST da 429 y no crea ficha.
- [x] **Step 2:** Run: `cd api && npx vitest run test/kiosk.test.ts`. Expected: FAIL (404 en las rutas).
- [x] **Step 3:** Implementar `DevicesService.require`, el ajuste `kiosk.sources`, DTO, servicio, controlador y módulo; registrar el módulo; añadir a `error-i18n.ts` las traducciones: «Too many sign-ups in a row. Please ask the staff.», «Enter a phone number or an email», «That notice needs the matching contact detail».
- [x] **Step 4:** Run: `npx vitest run test/kiosk.test.ts && npx tsc --noEmit`. Expected: PASS.
- [x] **Step 5:** Commit: `Autorregistro: rutas del quiosco con alta, coincidencia y límite`.

---

### Task 4: El equipo ve y resuelve los registros

**Files:**
- Create: `api/src/kiosk/registrations.service.ts`, `api/src/kiosk/registrations.controller.ts`
- Modify: `api/src/kiosk/kiosk.module.ts`, `api/src/clients/clients.service.ts`, `clients.controller.ts`, `clients.dto.ts`, `api/src/visits/visits.service.ts`, `api/src/today/today.controller.ts`, `today.module.ts`, `api/src/common/permissions.ts`, `api/src/common/error-i18n.ts`
- Test: `api/test/kiosk.test.ts` (ampliar), `api/test/clients.test.ts` y `settings.test.ts` (ajustar lo que dependa del permiso por defecto)

**Interfaces:**
- Consumes: `PendingChanges`, modelo `SelfRegistration`.
- Produces:

```ts
// registrations.service.ts
export interface RegistrationJson {
  id: string;
  createdAt: Date;
  outcome: 'created' | 'matched' | 'possible_duplicate';
  needsReview: boolean;
  pending: { phone?: string; email?: string; smsConsent?: boolean; emailConsent?: boolean; resubscribe?: boolean };
  duplicateOf: { id: string; fullName: string } | null; // null si quien mira no puede ver esa ficha
}
today(user: AuthUser): Promise<(RegistrationJson & { client: { id: string; fullName: string } })[]>; // del día de la tienda, visibles para el usuario, por hora
openFor(clientId: string): Promise<RegistrationJson | null>; // aviso abierto más reciente
apply(id: string, force: boolean, user: AuthUser, lang: Lang): Promise<void>;
dismiss(id: string, user: AuthUser): Promise<void>;
distinct(id: string, user: AuthUser): Promise<void>;
```

- `toClientJson` gana `selfRegistered: boolean` (`!!selfRegisteredAt && !confirmedAt`). `GET /clients/:id` añade `registration: RegistrationJson | null`.
- `ListClientsQuery` gana `review?: string`; con `review=1` filtra `registrations: { some: { needsReview: true } }`.
- `GET /today` añade `registrations`.
- Rutas nuevas, todas `@Can('clients.write')`, 204: `POST /self-registrations/:id/apply` (cuerpo opcional `{ force?: boolean }`), `/dismiss`, `/distinct`.
- `DEFAULT_PERMISSIONS['clients.merge'] = [Role.reception]`.

Comportamiento:
- **Confirmación:** `ClientsService.update` pone `confirmedAt = now` si la ficha tiene `selfRegisteredAt` y `confirmedAt` vacío. `VisitsService.create` hace lo mismo sobre el cliente.
- **`apply`:** el registro debe estar abierto y su ficha visible para el usuario (404 si no). Llama a `ClientsService.update` con `phone`/`email` de `pending` y el `force` recibido (así hereda el 409 «Ese teléfono o correo ya es de otro cliente», con sus `duplicates`, y su salida con `force`); después, por cada canal que cambia: si `pending` trae su consentimiento, lo guarda con `at` y `text` originales y origen `kiosk` (sustituyendo al que hubiera); si no lo trae y la ficha tenía consentimiento para el dato anterior, lo retira (fecha, texto y origen a nulo) y lo anota en la auditoría. `resubscribe` no cambia nada en la ficha: aplicar solo cierra el aviso (el personal gestiona la baja en la ficha). Cierra con `resolution: 'applied'`, `needsReview: false`.
- **`dismiss`:** solo para `matched`; cierra con `dismissed` sin tocar la ficha. **`distinct`:** solo para `possible_duplicate`; cierra con `distinct`. Fuera de su caso → 400 «Este aviso no admite esa acción».
- **Unir fichas (`ClientsService.merge`):** dentro de su transacción, pasar los `SelfRegistration` de la ficha absorbida a la que queda y cerrar con `merged` los abiertos `possible_duplicate` de cualquiera de las dos cuyo `duplicateOfId`/`clientId` sea la otra.
- **Vincular como familia (`linkFamily`):** cerrar con `family` los `possible_duplicate` abiertos entre esas dos fichas.
- **Asignación:** en `VisitsService.create`, si la ficha tiene `selfRegisteredAt`, no tiene `sellerId` y la visita queda con vendedora, poner esa vendedora también en la ficha.
- **Visibilidad:** `visibleWhere` para quien no tiene `clients.readAll` pasa a `{ ...base, OR: [{ sellerId: user.id }, { sellerId: null, selfRegisteredAt: { not: null } }] }`. Revisar `duplicates()` (su `canSee` asume `'sellerId' in visible`): extraer `canSeeClient(c, user, readAll)` con la misma regla.
- Auditoría: `apply`, `dismiss` y `distinct` anotan en `client` con `action: 'registration'` y `{ resolution }`; añadir su texto a la línea de tiempo de la ficha («Se aplicaron los cambios del autorregistro», «Se descartaron los cambios del autorregistro», «Se marcó como persona distinta»).

- [x] **Step 1: Pruebas que fallan** (ampliar `api/test/kiosk.test.ts`):
  - `Hoy lista los registros del día con su caso`: tras un alta nueva y un duplicado, `GET /today` de recepción trae 2 en `registrations` con `outcome`, `needsReview` y `client.fullName`.
  - `la ficha dice que está sin confirmar hasta que el equipo la toca`: `selfRegistered: true`; tras `PATCH` de recepción → `false`. Otra ficha: tras `POST /visits` → `false`.
  - `aplicar los cambios cambia el teléfono y guarda el consentimiento con su fecha original`: tras `apply`, `phone` = B, `smsConsentSource: 'kiosk'`, `smsConsentAt` = `pending.smsConsent.at`, `registration: null`, auditoría `registration` con `actorId` de recepción.
  - `aplicar un teléfono que ya es de otro cliente da 409 y deja el aviso abierto`; repetido con `{ force: true }` → 204, teléfono cambiado y aviso cerrado.
  - `aplicar un teléfono nuevo sin consentimiento retira el que había para el anterior`: ficha con SMS aceptado y teléfono A; registro con teléfono B sin marcar la casilla; tras `apply`, `phone` = B y `smsConsentAt`, `smsConsentText`, `smsConsentSource` nulos.
  - `descartar pierde el consentimiento que viajaba con el cambio`: tras `dismiss`, `smsConsentAt` sigue nulo.
  - `cuando ana abre la visita de un autorregistrado sin vendedora, la ficha pasa a ser suya`: `seller.id` = ana y `luz` recibe 404.
  - `descartar cierra el aviso sin tocar la ficha`.
  - `son personas distintas cierra el aviso de duplicado`; `dismiss` sobre un duplicado → 400.
  - `unir las fichas cierra el aviso y mueve los registros`: recepción (permiso por defecto) une; la ficha que queda tiene los registros y ninguno abierto.
  - `vincular como familia cierra el aviso`.
  - `review=1 lista solo las fichas con aviso abierto`.
  - `una vendedora ve en Hoy y en la ficha al cliente recién registrado sin vendedora`: `ana` ve el registro y `GET /clients/:id` da 200; un cliente sin vendedora creado por recepción sigue dando 404 a `ana`.
  - `doctor no puede resolver avisos`: 403 en `apply`.
- [x] **Step 2:** Run: `cd api && npx vitest run test/kiosk.test.ts`. Expected: FAIL.
- [x] **Step 3:** Implementar lo descrito; traducciones nuevas en `error-i18n.ts` («This notice doesn’t allow that action»).
- [x] **Step 4:** Run: `npx tsc --noEmit && npm run test:cov`. Expected: PASS, cobertura sobre el suelo. Ajustar las pruebas existentes que afirmaban que recepción no puede unir fichas.
- [x] **Step 5:** Run la prueba de humo: `node scripts/smoke.mjs` contra una base nueva. Expected: termina sin errores.
- [x] **Step 6:** Commit: `Autorregistro: el equipo ve los registros de hoy y resuelve los avisos`.

---

### Task 5: Modo registro en la web (entrar, quedarse, salir)

**Files:**
- Create: `web/src/lib/kiosk.ts`, `web/src/app/registro/page.tsx` (por ahora solo el marco con el botón «Personal»)
- Modify: `web/src/components/app-shell.tsx`, `web/src/app/login/page.tsx`, `web/src/lib/session.tsx`, `web/src/i18n/messages/shell.ts`, `web/src/i18n/messages/kiosk.ts` (crear) y `web/src/i18n/dict.ts`
- Test: `web/src/lib/kiosk.test.ts`

**Interfaces:**
- Produces:

```ts
// web/src/lib/kiosk.ts
export const kioskStore: { get(): boolean; set(): void; clear(): void }; // localStorage "optica.kiosk" = "1"
```

- `SessionValue` gana `enterKiosk(): Promise<void>`: hace `logout()` y `kioskStore.set()`. `login()` llama a `kioskStore.clear()` al tener éxito.
- Textos: `t.shell.kioskMode` = «Modo registro» / “Sign-up mode”; `t.shell.kioskHint` = «Cierra su sesión y deja el iPad listo para que el cliente se registre.»; `t.kiosk.staff` = «Personal» / “Staff”; `t.kiosk.backToSignup` = «Volver al registro» / “Back to sign-up”.

Comportamiento:
- Menú de la persona (`app-shell.tsx`, junto a «Cerrar sesión»): botón `size="lg"` «Modo registro» → `enterKiosk()` y `router.replace("/registro")`.
- `AppShell`: si `kioskStore.get()` → `router.replace("/registro")` antes que cualquier otra cosa y no pinta nada.
- `/login`: si `kioskStore.get()` muestra además el botón «Volver al registro» (→ `/registro`). Entrar con PIN limpia la marca.
- `/registro`: si `kioskStore.get()` es falso y no hay sesión → `/login`; si es falso y hay sesión → `/`. El botón «Personal» lleva a `/login`.

- [x] **Step 1: Prueba que falla** `web/src/lib/kiosk.test.ts`: `set()` → `get()` true y `localStorage["optica.kiosk"] === "1"`; `clear()` → false.
- [x] **Step 2:** Run: `cd web && npx vitest run src/lib/kiosk.test.ts`. Expected: FAIL.
- [x] **Step 3:** Implementar almacén, sesión, redirecciones, botón del menú y marco de `/registro`. Añadir `kiosk` al diccionario en los dos idiomas (`dict.test` exige paridad).
- [x] **Step 4:** Run: `npm test && npx tsc --noEmit && npx eslint src`. Expected: PASS.
- [x] **Step 5:** Commit: `Modo registro: el iPad queda en la pantalla de registro hasta que alguien entra con su PIN`.

---

### Task 6: Pantallas del cliente

**Files:**
- Create: `web/src/components/kiosk/kiosk-flow.tsx` (proveedor de estado y pasos como compound components: `KioskFlow`, `KioskFlow.Welcome`, `.Details`, `.Consent`, `.Done`), `web/src/lib/use-idle-reset.ts`
- Modify: `web/src/app/registro/page.tsx`, `web/src/i18n/messages/kiosk.ts`, `web/src/lib/types.ts`
- Test: `web/src/lib/use-idle-reset.test.ts`

**Interfaces:**
- Consumes: `GET /kiosk/config` → `KioskConfig { shop: string; consent: { sms: string; email: string }; sources: string[] }`; `POST /kiosk/registrations`; `api()`, `FormField`, `SelectField`, `DateField`, `Checkbox`, `Button`.
- Produces:

```ts
// web/src/lib/use-idle-reset.ts
export const IDLE = { warnAfterMs: 60_000, graceMs: 15_000, doneMs: 8_000 };
/** Cuenta inactividad (pointerdown, keydown, input). Tras warnAfterMs pone `warning` y, sin actividad en graceMs, llama a onReset. */
export function useIdleReset(active: boolean, onReset: () => void): { warning: boolean; secondsLeft: number; stay: () => void };
```

Pantallas (copias exactas en español; el inglés, equivalente, en el mismo archivo):
- **Bienvenida:** título `{shop}`; «Regístrese en un minuto»; selector «Español | English»; botón «Comenzar».
- **Sus datos** («Paso 1 de 2»): «Nombre», «Apellidos», «Teléfono móvil», «Correo», «Fecha de nacimiento», «¿Cómo nos conoció?» (`SelectField` con `sources`). Errores: «Escriba su nombre», «Escriba sus apellidos», «Escriba un teléfono o un correo», «Teléfono no válido», «Correo no válido». Botones «Empezar de nuevo» y «Continuar».
- **Avisos y privacidad** («Paso 2 de 2»): casillas sin marcar «Quiero recibir mensajes de texto» y «Quiero recibir correos», cada una con su texto legal de `config.consent` siempre visible; deshabilitadas si falta el teléfono o el correo, con la ayuda «Escriba un teléfono en el paso anterior» / «Escriba un correo en el paso anterior». Aviso de privacidad: «Usamos sus datos para atenderle y, solo si lo acepta, para enviarle avisos. No los vendemos ni los compartimos con terceros. Puede pedir que los corrijamos o eliminemos en cualquier momento.» Botones «Atrás» y «Terminar registro» (deshabilitado mientras envía: «Guardando…»).
- **Gracias:** «Gracias, {nombre}.» / «Ya está registrado. En un momento le atendemos.» Vuelve a la bienvenida a los 8 s.
- **Inactividad:** diálogo «¿Sigue ahí?» / «La pantalla se borrará en {n} segundos.» / botón «Seguir aquí».
- **Errores de envío:** 429 → mensaje de la API; resto → «No se pudo guardar. Inténtelo de nuevo o avise al personal.» El formulario conserva lo escrito.

Reglas:
- El idioma del quiosco es estado local del flujo (no cambia el idioma de la app del equipo): se pasa a `api()` como idioma de la petición y vuelve a español al reiniciar. Si `api()` no admite idioma por llamada, añadirle un cuarto parámetro opcional `{ locale?: Locale }`.
- Reiniciar = vaciar todo el estado del flujo y volver a la bienvenida. Ocurre al terminar, con «Empezar de nuevo» y por inactividad.
- Campos: `autoComplete="off"`, `autoCorrect="off"`, `spellCheck={false}`; teléfono `inputMode="tel"`; correo `inputMode="email"` y `autoCapitalize="none"`; nombre y apellidos `autoCapitalize="words"`.
- Diseño para 1180×820 sin desplazamiento en cada paso; dos columnas de campos; todos los controles `size="lg"`.

- [x] **Step 1: Prueba que falla** `use-idle-reset.test.ts` con temporizadores falsos: sin actividad 60 s → `warning` true y `secondsLeft` 15; 15 s más → `onReset` llamado una vez; actividad antes de 60 s reinicia la cuenta; `stay()` quita el aviso; con `active: false` nunca avisa.
- [x] **Step 2:** Run: `cd web && npx vitest run src/lib/use-idle-reset.test.ts`. Expected: FAIL.
- [x] **Step 3:** Implementar el hook, el flujo y los textos en ambos idiomas.
- [x] **Step 4:** Run: `npm test && npx tsc --noEmit && npx eslint src`. Expected: PASS.
- [x] **Step 5:** Comprobar en el navegador a 1180×820 (API y web en marcha): alta completa en español y en inglés, validaciones, «Empezar de nuevo», aviso de inactividad. Revisar los archivos contra `web-design-guidelines`.
- [x] **Step 6:** Commit: `Modo registro: el cliente se registra solo en tres pantallas`.

---

### Task 7: Lo que ve el equipo en la web

**Files:**
- Create: `web/src/components/registration-notice.tsx`
- Modify: `web/src/app/(app)/page.tsx`, `web/src/app/(app)/clientes/[id]/page.tsx`, `web/src/app/(app)/clientes/page.tsx`, `web/src/components/badges.tsx`, `web/src/lib/types.ts`, `web/src/i18n/messages/today.ts`, `clients.ts`

**Interfaces:**
- Consumes: `Today.registrations`, `Client.selfRegistered`, `Client.registration: Registration | null` (tipo espejo de `RegistrationJson`), rutas `apply` / `dismiss` / `distinct`, y las ya existentes `POST /clients/:id/merge` y `POST /clients/:id/family`.
- Produces: `<RegistrationNotice client={client} />` con dos variantes compuestas, `RegistrationNotice.Changes` y `RegistrationNotice.Duplicate`.

Textos:
- «Hoy»: sección «Se registraron hoy»; etiquetas «Nuevo», «Ya era cliente», «Cambios por confirmar», «Posible duplicado»; vacío: no se pinta la sección.
- Ficha: etiqueta «Autorregistro · sin confirmar».
- Aviso de cambios: «El cliente escribió datos distintos al registrarse»; filas «Teléfono: {actual} → {nuevo}», «Correo: {actual} → {nuevo}», «Aceptó recibir mensajes de texto», «Aceptó recibir correos», «Quiere volver a recibir mensajes»; si cambia el teléfono (o el correo) sin consentimiento nuevo y la ficha tenía uno: «Al aplicar se retira el consentimiento de SMS: era para el número anterior» (o «… de correo: era para el correo anterior»); botones «Aplicar cambios» y «Descartar». Si aplicar da 409: «Ese teléfono o correo ya es de otro cliente» con el botón «Aplicar de todos modos» (`force: true`).
- Aviso de duplicado: «Puede ser la misma persona que {nombre}»; botones «Unir fichas» (solo con `can("clients.merge")`), «Vincular como familia» y «Son personas distintas».
- «Clientes»: filtro «Por revisar» (`review=1`) junto a los filtros existentes.

Tras cada acción, invalidar `["today"]`, `["client", id]` y la lista de clientes. «Unir fichas» conserva la ficha antigua (`POST /clients/{duplicateOf.id}/merge` con `sourceId` = la nueva) y navega a ella.

- [x] **Step 1:** Añadir tipos y textos (ambos idiomas).
- [x] **Step 2:** Implementar la sección de «Hoy», la etiqueta, los avisos y el filtro.
- [x] **Step 3:** Run: `cd web && npm test && npx tsc --noEmit && npx eslint src`. Expected: PASS.
- [x] **Step 4:** Comprobar en el navegador a 1180×820 y en vertical: los cuatro casos en «Hoy», aplicar, descartar, unir, familia. Revisar contra `web-design-guidelines`.
- [x] **Step 5:** Commit: `El equipo ve quién se registró hoy y resuelve cambios y duplicados desde la ficha`.

---

### Task 8: Pruebas de navegador, documentación y comprobación final

**Files:**
- Create: `web/e2e/registro.spec.ts`
- Modify: `web/e2e/helpers.ts` (si hace falta un ayudante `enterKiosk(page)`), `README.md`

- [x] **Step 1: Pruebas** en `web/e2e/registro.spec.ts`:
  - `recepción activa el modo registro y la app deja de ser alcanzable sin PIN`: tras activar, `goto("/clientes")` y `goto("/")` acaban en `/registro`; recargar sigue en `/registro`; `localStorage["optica.token"]` es nulo.
  - `un cliente se registra y recepción lo ve en Hoy`: completar los dos pasos con un nombre único (`stamp()`), ver «Gracias», pulsar «Personal», entrar con el PIN de recepción, y en «Hoy» aparece bajo «Se registraron hoy» con «Nuevo»; su ficha muestra «Autorregistro · sin confirmar» y el consentimiento de SMS con origen del quiosco.
  - `quien ya es cliente ve el mismo agradecimiento y no se duplica`: registrar dos veces los mismos datos; la búsqueda en «Clientes» da una sola ficha.
  - `la pantalla se vacía por inactividad`: con `page.clock`, escribir un nombre, avanzar 60 s → «¿Sigue ahí?»; 15 s más → bienvenida y, al pulsar «Comenzar», el campo «Nombre» está vacío.
  - `sin dispositivo autorizado el registro no carga`: contexto sin `storageState` con la marca de modo registro puesta → `/registro` muestra el error de dispositivo y ningún formulario.
- [x] **Step 2:** Run: `npm --prefix web run test:e2e -- registro.spec.ts`. Expected: PASS.
- [x] **Step 3:** README: sección «Modo registro» (cómo se activa y se sale, qué ve el cliente) y cómo fijar el iPad con «Acceso guiado» (Ajustes → Accesibilidad → Acceso guiado; triple clic del botón superior para empezar y terminar). Actualizar la tabla de permisos (`clients.merge` incluye a recepción).
- [x] **Step 4: Comprobación completa.** Run: en `api/`, `npx tsc --noEmit && npm run test:cov && node scripts/smoke.mjs`; en `web/`, `npx tsc --noEmit && npx eslint src && npm test && npm run build && npm run test:e2e`. Expected: todo en verde.
- [x] **Step 5:** Commit: `Modo registro: pruebas de navegador y guía para fijar el iPad`.
