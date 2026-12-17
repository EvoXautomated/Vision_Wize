# Pulido visual, entrega 1: base visual, movimiento y registro. Plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Que el registro del cliente en el iPad funcione sin fricción con el teclado abierto, se lea sin lentes y tenga una base visual y un movimiento con reglas que después heredará el CRM.

**Architecture:** Los valores (tipografía, radios, elevación, tiempos) viven como variables en `theme.css` y se exponen como utilidades de Tailwind; las recetas de movimiento, en `ui/motion.ts`. El registro pasa de dos pasos a tres pantallas cortas dentro de un escenario que mantiene montada la pantalla que sale mientras se anima. La lógica nueva (formato de teléfono, fecha en tres partes, validación por pantalla) son funciones puras en `lib/kiosk.ts`.

**Tech Stack:** Next.js 16 + React 19 + Tailwind 4 + Base UI (`web/`), TanStack Query, Vitest, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-16-pulido-visual-design.md` (elegidas la bienvenida 2, el aro de «lente», y el formulario de tres pantallas). El prototipo de referencia está en `web/src/app/laboratorio/`: es la guía de aspecto y comportamiento, no código que copiar tal cual.

## Global Constraints

- Sin dependencias nuevas.
- Solo `web/`. No cambia la API, ni los permisos, ni lo que se guarda del cliente (cláusula 10.4: sin graduación, diagnóstico ni seguro).
- Textos siempre en español de EE. UU. y en inglés, en `web/src/i18n/messages/kiosk.ts` (`dict.test` exige paridad): mayúscula solo inicial, «…» en vez de «...», trato de usted.
- `size="lg"`; desplegables con `SelectField`; composición en vez de props booleanas; React 19 (`use()`, sin `forwardRef`).
- iPad primero (1180×820) y sin desbordes en 375×812, 820×1180, 1024×768, 1366×1024, 1440×900 y 1920×1080.
- Solo se animan `opacity`, `transform`, `filter` (solo en el enfoque), colores, `stroke-dashoffset` y el ancho de la barra de progreso. Nunca la altura de un bloque. Nada dura más de 480 ms, salvo la línea de «Gracias» (8 s) y el saludo alterno.
- Lo que responde a la persona es una transición CSS, no una animación por fotogramas.
- Texto del registro: contraste 7:1 como mínimo y nada por debajo de 17 px.
- Al terminar cada tarea de pantallas, revisar los archivos tocados contra `.claude/skills/web-design-guidelines/references/command.md`.
- Las pruebas de navegador existentes siguen en verde; las que dependen de textos o controles que cambian se actualizan en la misma tarea.

## Review Focus

1. **Teléfono que no es de EE. UU.** («+52 55 1234 5678», 11 dígitos sin «1» delante): el formato automático no lo toca ni le quita dígitos. → Prueba en la tarea 2.
2. **Fecha a medias o imposible** (día sin año, 31 de febrero, fecha futura): no se envía, se señala en su pantalla y no se pierde lo escrito. → Pruebas en las tareas 2 y 4.
3. **Doble toque en «Terminar registro» durante los 300 ms en que aún no se ve «Guardando…»**: sale un solo envío. → Prueba en la tarea 4.
4. **La API rechaza el registro (400)**: el cliente vuelve a la pantalla donde está el dato malo y ve el mensaje. → Pruebas en las tareas 2 y 4.
5. **El cliente agranda la letra y se va sin terminar**: el siguiente cliente encuentra el tamaño normal y el idioma español. → Prueba en la tarea 6.

---

## Estructura de archivos

| Archivo | Responsabilidad |
|---|---|
| `web/src/styles/theme.css` | Variables: tiempos, curvas, sombra elevada, radios, gama P3, contraste alto, ámbito `.kiosk` |
| `web/src/app/globals.css` | Utilidades (`text-display`…), regla nueva de «reducir movimiento», fotogramas del enfoque y del trazo |
| `web/src/components/ui/motion.ts` | Recetas de movimiento con nombre |
| `web/src/app/providers.tsx` | Apariencia clara fija en `/registro` |
| `web/src/lib/kiosk.ts` (+ test) | Teléfono, fecha, validación por pantalla, a qué pantalla volver |
| `web/src/lib/use-presence.ts` (+ test) | Mantener montado lo que sale |
| `web/src/lib/use-keyboard-inset.ts` (+ test) | Alto que tapa el teclado |
| `web/src/lib/use-busy-label.ts` (+ test) | «Guardando…» sin parpadeo |
| `web/src/components/kiosk/kiosk-context.tsx`, `kiosk-flow.tsx` | Estado y acciones del flujo de tres pantallas |
| `web/src/components/kiosk/kiosk-steps.tsx` | Escenario: pantalla que entra y pantalla que sale |
| `web/src/components/kiosk/kiosk-name.tsx`, `kiosk-contact.tsx`, `kiosk-extras.tsx` | Las tres pantallas (sustituyen a `kiosk-details.tsx` y `kiosk-consent.tsx`) |
| `web/src/components/kiosk/birth-date-field.tsx` | Fecha en tres controles |
| `web/src/components/kiosk/kiosk-parts.tsx` | Tarjeta, campo, barra de progreso y barra de acciones acoplada |
| `web/src/components/kiosk/kiosk-welcome.tsx`, `kiosk-done.tsx`, `kiosk-status.tsx` | Bienvenida, «Gracias», pantallas de error |
| `web/src/components/brand-art.tsx` | Hueco de ilustración de la bienvenida (vacío) |
| `web/scripts/splash.mjs`, `web/public/splash/*` | Pantallas de arranque |
| `web/e2e/registro.spec.ts`, `web/e2e/helpers.ts` | Pruebas de navegador |

---

### Task 1: Base visual y movimiento

**Files:**
- Modify: `web/src/styles/theme.css`, `web/src/app/globals.css`, `web/src/app/providers.tsx`
- Create: `web/src/components/ui/motion.ts`
- Test: `web/e2e/registro.spec.ts`

**Interfaces:**
- Produces (variables en `:root`): `--dur-instant: 120ms`, `--dur-quick: 200ms`, `--dur-base: 320ms`, `--dur-slow: 480ms`; `--ease-enter: cubic-bezier(0.22, 1, 0.36, 1)`, `--ease-exit: cubic-bezier(0.4, 0, 1, 1)`, `--ease-move: cubic-bezier(0.45, 0, 0.25, 1)`. `--ease-out-soft` se conserva como alias de `--ease-enter`.
- Produces (utilidades, vía `@theme inline`):
  - `text-display`: `clamp(2.5rem, 5.4vw, 4rem)`, interlínea 1.05, peso 600, interletrado −0.022em.
  - `text-step`: `clamp(1.625rem, 2.8vw, 2rem)`, 1.15, 600, −0.018em.
  - `text-kiosk`: `1.25rem`, 1.45.
  - `rounded-tight` 8px, `rounded-control` 12px, `rounded-panel` 20px, `rounded-sheet` 28px.
  - `shadow-raised`: `0 1px 2px oklch(0.5 0.045 114 / 0.06), 0 18px 44px -18px oklch(0.5 0.045 114 / 0.2)`.
  - `duration-instant|quick|base|slow` y `ease-enter|exit|move`.
- Produces (`ui/motion.ts`, constantes de clases):

```ts
/** Respuesta al dedo: empieza al apoyar y se deshace al soltar o deslizar fuera. */
export const press: string        // transición de transform en --dur-instant; active:scale-[0.97]
/** El enfoque: de borroso (14px, opacidad 0.3) a nítido en --dur-slow. Solo bienvenida y «Gracias». */
export const focusIn: string      // clase `motion-focus-in`
/** Entra solo con opacidad en --dur-base: para lo que se va a tocar. */
export const fadeIn: string       // clase `motion-fade-in`
/** Pantalla que entra o sale del escenario, según `data-dir="forward" | "back"`. */
export const stageIn: string      // 24 px en horizontal, --dur-base, --ease-enter, retraso 60 ms
export const stageOut: string     // 16 px hacia el lado contrario, --dur-instant, --ease-exit
/** Trazo SVG que se dibuja (requiere pathLength={1}). */
export const draw: string         // clase `motion-draw`, --dur-slow, --ease-move
```

- `.kiosk` (clase de ámbito en `theme.css`): `--muted-foreground: oklch(0.4 0.025 113)`, para llegar a 7:1 sobre el fondo.
- `@media (prefers-contrast: more)`: `--muted-foreground: oklch(0.36 0.025 113)`, `--border: oklch(0.7 0.02 92)`, `--input: oklch(0.62 0.022 92)`.
- `@media (color-gamut: p3)`: `--brand-gold: oklch(0.647 0.105 78)`, `--brand-champagne: oklch(0.776 0.092 81)`. El oliva no cambia.
- `Providers`: `ThemeProvider` recibe `forcedTheme="light"` cuando `usePathname()` empieza por `/registro`.

Regla nueva de «reducir movimiento» en `globals.css`, que sustituye a la actual:

```css
@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after {
    animation-duration: 0.01ms !important;
    animation-iteration-count: 1 !important;
    transition-property: opacity, color, background-color, border-color, box-shadow, outline-color !important;
  }
  /* El enfoque y las pantallas del escenario pasan a ser un fundido corto. */
  .motion-focus-in, .motion-stage-in, .motion-stage-out {
    animation: motion-fade var(--dur-quick) both !important;
  }
  .motion-stage-out { animation-direction: reverse !important; }
}
```

Los estilos de «hover» de `ui/button` y de las casillas del registro pasan a ir dentro de `@media (hover: hover)` (variante `hover:` de Tailwind 4 ya lo hace; comprobar que ninguno usa `[&:hover]`).

- [ ] **Step 1: Prueba que falla** en `web/e2e/registro.spec.ts`:

```ts
test("el registro se ve en claro aunque el dispositivo esté en oscuro", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "dark" })
  await enterKiosk(page)
  await expect(page.locator("html")).not.toHaveClass(/dark/)
})
```

- [ ] **Step 2:** Run: `npm --prefix web run test:e2e -- registro.spec.ts -g "en claro"`. Expected: FAIL (`html` tiene la clase `dark`).
- [ ] **Step 3:** Añadir variables, utilidades, fotogramas (`motion-focus`, `motion-fade`, `motion-stage-*`, `motion-draw`), la regla de «reducir movimiento», `ui/motion.ts` y `forcedTheme`.
- [ ] **Step 4:** Run: el mismo comando, y `cd web && npx tsc --noEmit && npx eslint src && npm run test:e2e`. Expected: PASS; ninguna prueba existente cambia de resultado.
- [ ] **Step 5:** Commit: `Base visual: tiempos, curvas, tipografía, radios y elevación con nombre; el registro siempre en claro`.

---

### Task 2: Teléfono, fecha y validación por pantalla

**Files:**
- Modify: `web/src/lib/kiosk.ts`
- Test: `web/src/lib/kiosk.test.ts`

**Interfaces:**
- Produces:

```ts
/** Pantallas con campos, en orden. */
export type KioskFormStep = "name" | "contact" | "extras"

export interface KioskDraft {
  firstName: string; lastName: string; phone: string; email: string
  /** La fecha de nacimiento como la escribe el cliente; la API recibe aaaa-mm-dd. */
  birthDay: string; birthMonth: string; birthYear: string
  source: string
  smsConsent: boolean; emailConsent: boolean
  smsConsentText: string; emailConsentText: string
}
// EMPTY_DRAFT: birthDay, birthMonth y birthYear en "". Desaparece `birthDate`.

export type KioskError = "firstName" | "lastName" | "contact" | "phone" | "email" | "birthDate"
export type KioskErrors = Partial<Record<"firstName" | "lastName" | "phone" | "email" | "birthDate", KioskError>>

/** Da formato de EE. UU. mientras se escribe. Con «+» delante devuelve el texto tal cual; con más de 10 dígitos que no empiecen por 1, solo los dígitos. */
export function formatPhone(raw: string): string
/** "aaaa-mm-dd" si las tres partes forman una fecha real no posterior a `today` (aaaa-mm-dd); "" si las tres están vacías; null si está a medias o no existe. */
export function birthDateOf(d: Pick<KioskDraft, "birthDay" | "birthMonth" | "birthYear">, today: string): string | null
/** Errores de todo el registro. `today` en aaaa-mm-dd. */
export function kioskErrors(d: KioskDraft, today: string): KioskErrors
/** Solo los errores de los campos de esa pantalla: name → firstName, lastName; contact → phone, email; extras → birthDate. */
export function kioskStepErrors(step: KioskFormStep, d: KioskDraft, today: string): KioskErrors
/** Pantalla del primer error, en orden name → contact → extras; null si no hay errores. */
export function stepOfErrors(e: KioskErrors): KioskFormStep | null
/** `kioskBody(d, today)`: manda `birthDate` solo si `birthDateOf` da una fecha. */
export function kioskBody(d: KioskDraft, today: string): Record<string, unknown>
```

- `KioskFailure` no cambia. `sourceLabel`, `withConsent` y `withoutConsents` no cambian.

- [ ] **Step 1: Pruebas que fallan** (añadir a `kiosk.test.ts`; ajustar las existentes a la firma nueva con `today = "2026-12-16"`):

```ts
describe("formatPhone", () => {
  it.each([
    ["3", "3"], ["305", "305"], ["3055", "(305) 5"], ["305555", "(305) 555"],
    ["3055550101", "(305) 555-0101"], ["13055550101", "(305) 555-0101"],
    ["(305) 555-0101", "(305) 555-0101"],
  ])("%s → %s", (raw, out) => expect(formatPhone(raw)).toBe(out))
  it("no toca un número internacional", () => {
    expect(formatPhone("+52 55 1234 5678")).toBe("+52 55 1234 5678")
    expect(formatPhone("52551234567")).toBe("52551234567")
  })
  it("lo que devuelve sigue pasando la validación", () => {
    expect(kioskErrors({ ...OK, phone: formatPhone("3055550101") }, TODAY).phone).toBeUndefined()
  })
})

describe("birthDateOf", () => {
  const at = (birthDay: string, birthMonth: string, birthYear: string) => birthDateOf({ birthDay, birthMonth, birthYear }, "2026-12-16")
  it("vacía es válida y no se manda", () => expect(at("", "", "")).toBe(""))
  it("completa da aaaa-mm-dd", () => expect(at("5", "4", "1985")).toBe("1985-04-05"))
  it("a medias, imposible o futura no vale", () => {
    expect(at("5", "", "1985")).toBeNull()
    expect(at("31", "2", "1990")).toBeNull()
    expect(at("17", "12", "2026")).toBeNull()
    expect(at("5", "4", "85")).toBeNull()
  })
  it("hoy vale", () => expect(at("16", "12", "2026")).toBe("2026-12-16"))
})

describe("validación por pantalla", () => {
  it("cada pantalla solo ve sus campos", () => {
    const d = { ...EMPTY_DRAFT, birthDay: "31", birthMonth: "2", birthYear: "1990" }
    expect(Object.keys(kioskStepErrors("name", d, TODAY))).toEqual(["firstName", "lastName"])
    expect(Object.keys(kioskStepErrors("contact", d, TODAY))).toEqual(["phone"])
    expect(kioskStepErrors("extras", d, TODAY)).toEqual({ birthDate: "birthDate" })
  })
  it("stepOfErrors da la primera pantalla con error", () => {
    expect(stepOfErrors({ email: "email", birthDate: "birthDate" })).toBe("contact")
    expect(stepOfErrors({})).toBeNull()
  })
})

it("kioskBody manda la fecha solo si es completa", () => {
  expect(kioskBody({ ...OK, birthDay: "5", birthMonth: "4", birthYear: "1985" }, TODAY).birthDate).toBe("1985-04-05")
  expect(kioskBody(OK, TODAY)).not.toHaveProperty("birthDate")
})
```

- [ ] **Step 2:** Run: `cd web && npx vitest run src/lib/kiosk.test.ts`. Expected: FAIL (funciones inexistentes).
- [ ] **Step 3:** Implementar en `lib/kiosk.ts`. Los componentes que usan `birthDate`, `kioskErrors(d)` o `kioskBody(d)` dejarán de compilar: se arreglan en la tarea 4; aquí solo deben pasar las unitarias.
- [ ] **Step 4:** Run: el mismo comando. Expected: PASS.
- [ ] **Step 5:** Commit junto con la tarea 4 (el árbol no compila entre las dos).

---

### Task 3: Ganchos de presencia, teclado y «Guardando…»

**Files:**
- Create: `web/src/lib/use-presence.ts`, `web/src/lib/use-keyboard-inset.ts`, `web/src/lib/use-busy-label.ts`
- Test: `web/src/lib/use-presence.test.ts`, `use-keyboard-inset.test.ts`, `use-busy-label.test.ts`

**Interfaces:**
- Produces:

```ts
/** El valor anterior sigue «saliendo» durante `exitMs` después de cada cambio de `current`. */
export function usePresence<T>(current: T, exitMs: number): { leaving: T | null }

/** Alto en px que tapa el teclado en pantalla, leído de `visualViewport` (0 si está cerrado o tapa menos de 120 px). */
export function useKeyboardInset(): number

/** `true` solo si `busy` lleva más de 300 ms; una vez `true`, se mantiene al menos 500 ms aunque `busy` vuelva a false. */
export function useBusyLabel(busy: boolean): boolean
export const BUSY = { showAfterMs: 300, minMs: 500 }
```

- [ ] **Step 1: Pruebas que fallan** (Vitest con temporizadores falsos y `renderHook`, como `use-idle-reset.test.ts`):
  - `usePresence`: al montar `leaving` es null; al cambiar de "a" a "b", `leaving` es "a"; a los `exitMs`, null; si cambia de "b" a "c" antes de vencer, `leaving` pasa a "b" y el plazo empieza de nuevo.
  - `useKeyboardInset`: con `window.innerHeight = 820` y un `visualViewport` simulado de alto 420 y `offsetTop` 0 → 400 tras su evento `resize`; con alto 760 → 0; sin `visualViewport` → 0 y no lanza.
  - `useBusyLabel`: `busy` true durante 250 ms y luego false → nunca true; `busy` true 400 ms y luego false → true desde 300 ms hasta 800 ms; se limpia al desmontar.
- [ ] **Step 2:** Run: `cd web && npx vitest run src/lib/use-presence.test.ts src/lib/use-keyboard-inset.test.ts src/lib/use-busy-label.test.ts`. Expected: FAIL.
- [ ] **Step 3:** Implementar los tres. `usePresence` deriva el estado durante el render (sin leer refs en el render) y vence con un temporizador en un efecto.
- [ ] **Step 4:** Run: el mismo comando. Expected: PASS.
- [ ] **Step 5:** Commit: `Ganchos del registro: presencia al salir, hueco del teclado y «Guardando…» sin parpadeo`.

---

### Task 4: El registro en tres pantallas

**Files:**
- Modify: `web/src/components/kiosk/kiosk-context.tsx`, `kiosk-flow.tsx`, `kiosk-parts.tsx`, `web/src/app/registro/page.tsx`, `web/src/i18n/messages/kiosk.ts`, `web/e2e/registro.spec.ts`, `web/e2e/helpers.ts`
- Create: `web/src/components/kiosk/kiosk-steps.tsx`, `kiosk-name.tsx`, `kiosk-contact.tsx`, `kiosk-extras.tsx`, `birth-date-field.tsx`
- Delete: `web/src/components/kiosk/kiosk-details.tsx`, `kiosk-consent.tsx`

**Interfaces:**
- Consumes: todo lo de las tareas 1 a 3.
- Produces (`kiosk-context.tsx`):

```ts
export type KioskStep = "welcome" | KioskFormStep | "done"
export interface KioskState { /* lo actual */ dir: "forward" | "back"; large: boolean }
export interface KioskActions {
  setLocale: (l: Locale) => void
  /** Elige idioma y abre «name». */
  start: (l: Locale) => void
  update: <K extends keyof KioskDraft>(key: K, value: KioskDraft[K]) => void
  /** Valida la pantalla actual; con errores enfoca el primero; sin errores avanza, y en «extras» envía. */
  next: () => void
  /** Pantalla anterior; en «name» equivale a `reset`. */
  back: () => void
  toggleLarge: () => void
  reset: () => void
  retry: () => void
}
```

- `submit` deja de ser una acción pública: lo llama `next` en «extras».
- `today` es `localYmd()` de `@/lib/format`, leído en el momento de validar o enviar.
- Al entrar en «extras» se vuelve a pedir la configuración (el texto legal), como hoy al entrar en «Avisos y privacidad».
- Un 400 de la API lleva a `stepOfErrors(kioskErrors(draft, today)) ?? "contact"`, con el mensaje en esa pantalla.
- El control de inactividad está activo en «name», «contact» y «extras».
- `page.tsx` compone: `<KioskFlow.Header />`, `<KioskFlow.Steps />` (pinta bienvenida, las tres pantallas y «Gracias» por `id`, la saliente con `inert`), `<KioskFlow.Status />`, `<KioskFlow.IdleWarning />`, `<KioskFlow.Staff />`.

Textos (`es` / `en`); se eliminan `details.title`, `welcome.start` y el uso visible de `step`:

| Clave | Español | Inglés |
|---|---|---|
| `welcome.greeting` | Bienvenido | Welcome |
| `welcome.start` | Continuar en español | Continue in English |
| `name.title` | ¿Cómo se llama? | What’s your name? |
| `contact.title` | ¿Cómo le avisamos? | How can we reach you? |
| `extras.title` | Un par de cosas más | A couple more things |
| `details.day` / `month` / `year` | Día / Mes / Año | Day / Month / Year |
| `errors.birthDate` | Fecha no válida | Invalid date |
| `textSize` | Letra más grande | Larger text |

`step(n, of)` se conserva como nombre accesible de la barra de progreso. Los nombres de los meses salen de `Intl.DateTimeFormat(locale, { month: "long" })`, con la inicial en mayúscula.

Comportamiento de las piezas:

- **`KioskSteps`**: `usePresence(state.step, 140)`; envuelve la pantalla viva en `stageIn` y la saliente en `stageOut` con `inert` y posición absoluta; `data-dir` sale de `state.dir`. Al cambiar de pantalla, el foco va a su `<h1 tabIndex={-1}>`.
- **`kiosk-parts.tsx`**: `StepCard` (superficie `card`, `rounded-sheet`, `shadow-raised`; ancho `max-w-2xl`, y `max-w-4xl` en «extras»), `StepField` (etiqueta, nota «Opcional» a la derecha sin punto medio, control y hueco de error siempre reservado de `min-h-6`), `StepProgress` (una barra, `role="progressbar"`, `aria-label={t.step(n, 3)}`, se llena con `scaleX` en `--dur-base` y `--ease-move`), `StepActions` (ver tarea 5; en esta tarea, fila normal al pie de la tarjeta).
- **Campos**: 56 px de alto, `text-lg`; `enterKeyHint="next"` salvo el último de cada pantalla, que lleva `"done"`. Teléfono con `formatPhone` al escribir; marcador «(305) 555-0101» sin puntos suspensivos.
- **`BirthDateField`**: día (`inputMode="numeric"`, 2 cifras), mes (`SelectField`, con «Mes» como opción vacía) y año (4 cifras); cada uno con su `aria-label` y agrupados con `role="group"` y el nombre «Fecha de nacimiento».
- **«extras»**: fecha y «¿Cómo nos conoció?» arriba; debajo, las dos casillas con su texto legal y el aviso de privacidad, con el comportamiento actual (deshabilitadas sin su dato, texto legal guardado al marcar). El botón dice «Terminar registro» y, con `useBusyLabel(saving)`, «Guardando…».
- **Sin foco automático** al entrar en una pantalla.

- [ ] **Step 1: Pruebas que fallan.** En `web/e2e/helpers.ts`, `enterKiosk` espera el botón «Continuar en español». En `web/e2e/registro.spec.ts`, sustituir `fillDetails` y `signUp`:

```ts
async function fillForm(page: Page, data: { firstName: string; lastName: string; phone: string; email?: string }) {
  await page.getByRole("button", { name: "Continuar en español" }).click()
  await expect(page.getByRole("heading", { name: "¿Cómo se llama?", level: 1 })).toBeVisible()
  await expect(page.getByRole("progressbar", { name: "Paso 1 de 3" })).toBeVisible()
  await page.getByLabel("Nombre", { exact: true }).fill(data.firstName)
  await page.getByLabel("Apellidos", { exact: true }).fill(data.lastName)
  await page.getByRole("button", { name: "Continuar" }).click()
  await expect(page.getByRole("heading", { name: "¿Cómo le avisamos?", level: 1 })).toBeVisible()
  await page.getByLabel("Teléfono móvil").fill(data.phone)
  if (data.email) await page.getByLabel("Correo", { exact: true }).fill(data.email)
  await page.getByRole("button", { name: "Continuar" }).click()
  await expect(page.getByRole("heading", { name: "Un par de cosas más", level: 1 })).toBeVisible()
  await expect(page.getByRole("progressbar", { name: "Paso 3 de 3" })).toBeVisible()
}
```

  Actualizar con él las siete pruebas existentes y añadir:

```ts
test("el teléfono toma formato al escribir y la fecha a medias no deja terminar", async ({ page }) => {
  await enterKiosk(page)
  const who = someone()
  await fillForm(page, who)
  await page.getByRole("button", { name: "Atrás" }).click()
  await expect(page.getByLabel("Teléfono móvil")).toHaveValue(/^\(\d{3}\) \d{3}-\d{4}$/)
  await page.getByRole("button", { name: "Continuar" }).click()
  await page.getByRole("textbox", { name: "Día" }).fill("31")
  await page.getByRole("button", { name: "Terminar registro" }).click()
  await expect(page.getByText("Fecha no válida")).toBeVisible()
  await expect(page.getByRole("heading", { name: "Un par de cosas más" })).toBeVisible()
})

test("un doble toque en «Terminar registro» envía una sola vez", async ({ page }) => {
  let posts = 0
  await page.route("**/kiosk/registrations", async (route) => { posts += 1; await route.continue() })
  await enterKiosk(page)
  const who = someone()
  await fillForm(page, who)
  await page.getByRole("button", { name: "Terminar registro" }).dblclick()
  await expect(page.getByRole("heading", { name: `Gracias, ${who.firstName}.` })).toBeVisible()
  expect(posts).toBe(1)
})

test("si la API rechaza el registro, vuelve a la pantalla del contacto con el mensaje", async ({ page }) => {
  await page.route("**/kiosk/registrations", (route) => route.fulfill({ status: 400, contentType: "application/json", body: JSON.stringify({ message: "Teléfono no válido" }) }))
  await enterKiosk(page)
  await fillForm(page, someone())
  await page.getByRole("button", { name: "Terminar registro" }).click()
  await expect(page.getByRole("heading", { name: "¿Cómo le avisamos?" })).toBeVisible()
  await expect(page.getByRole("alert").filter({ hasText: "Teléfono no válido" })).toBeVisible()
})
```

- [ ] **Step 2:** Run: `npm --prefix web run test:e2e -- registro.spec.ts`. Expected: FAIL (no existe «Continuar en español»).
- [ ] **Step 3:** Implementar contexto, flujo, escenario, las tres pantallas, `BirthDateField`, las piezas y los textos en los dos idiomas. Borrar `kiosk-details.tsx` y `kiosk-consent.tsx`.
- [ ] **Step 4:** Run: `cd web && npx tsc --noEmit && npx eslint src e2e && npm test && npm run test:e2e`. Expected: PASS.
- [ ] **Step 5:** Comprobar en el navegador a 1180×820 y 375×812 el recorrido completo en español e inglés. Revisar contra `web-design-guidelines`.
- [ ] **Step 6:** Commit (incluye la tarea 2): `Registro en tres pantallas: nombre, contacto y lo opcional con los avisos; teléfono con formato y fecha en tres partes`.

---

### Task 5: El teclado no tapa nada

**Files:**
- Modify: `web/src/components/kiosk/kiosk-parts.tsx`, `kiosk-steps.tsx`, `kiosk-flow.tsx`, `web/src/app/registro/page.tsx`
- Test: `web/e2e/registro.spec.ts`

**Interfaces:**
- Consumes: `useKeyboardInset` (tarea 3).
- Produces: `StepActions` pasa a ser una barra fija al pie, con `bottom` igual al hueco del teclado; con el teclado abierto toma fondo translúcido (`bg-background/85`, `backdrop-blur-xl`) y una línea superior. El contenedor de la pantalla es el que se desplaza, con `padding-bottom` y `scroll-padding-bottom` iguales al hueco más el alto de la barra.

Comportamiento:
- Con el teclado abierto (`inset > 0`), la cabecera del registro se oculta (opacidad y alto a 0 en `--dur-quick`) y el título de la pantalla baja a `text-xl`.
- Al enfocar un campo de texto, tras 280 ms se llama a `scrollIntoView({ block: "center", behavior: "smooth" })`; con «reducir movimiento», `behavior: "auto"`.
- Intro en un campo de texto enfoca el siguiente campo de texto de la pantalla; en el último quita el foco (cierra el teclado) y no envía el formulario.
- `main` del registro ocupa `fixed inset-0` para que el teclado no desplace la página.

- [ ] **Step 1: Pruebas que fallan** en `registro.spec.ts`. `visualViewport` no cambia en Chromium de escritorio, así que se simula antes de cargar:

```ts
/** Simula un teclado en pantalla de `height` px mientras haya un campo de texto enfocado. */
const fakeKeyboard = (page: Page, height: number) => page.addInitScript((h) => {
  const vv = window.visualViewport!
  let open = false
  Object.defineProperty(vv, "height", { get: () => window.innerHeight - (open ? h : 0) })
  const set = (v: boolean) => { open = v; vv.dispatchEvent(new Event("resize")) }
  addEventListener("focusin", (e) => set(e.target instanceof HTMLInputElement && e.target.type !== "checkbox"))
  addEventListener("focusout", () => set(false))
}, height)

test("con el teclado abierto se ven el campo activo y el botón de avanzar", async ({ page }) => {
  await fakeKeyboard(page, 400)
  await enterKiosk(page)
  await page.getByRole("button", { name: "Continuar en español" }).click()
  const field = page.getByLabel("Apellidos", { exact: true })
  await field.click()
  const next = page.getByRole("button", { name: "Continuar" })
  await expect.poll(async () => (await next.boundingBox())!.y + (await next.boundingBox())!.height).toBeLessThanOrEqual(420)
  await expect.poll(async () => (await field.boundingBox())!.y + (await field.boundingBox())!.height).toBeLessThan((await next.boundingBox())!.y)
  expect((await field.boundingBox())!.y).toBeGreaterThanOrEqual(0)
})

test("Intro salta al campo siguiente y en el último cierra el teclado sin enviar", async ({ page }) => {
  await enterKiosk(page)
  await page.getByRole("button", { name: "Continuar en español" }).click()
  await page.getByLabel("Nombre", { exact: true }).fill("Lucía")
  await page.keyboard.press("Enter")
  await expect(page.getByLabel("Apellidos", { exact: true })).toBeFocused()
  await page.keyboard.press("Enter")
  await expect(page.getByLabel("Apellidos", { exact: true })).not.toBeFocused()
  await expect(page.getByRole("heading", { name: "¿Cómo se llama?" })).toBeVisible()
})
```

- [ ] **Step 2:** Run: `npm --prefix web run test:e2e -- registro.spec.ts -g "teclado|Intro"`. Expected: FAIL.
- [ ] **Step 3:** Implementar la barra acoplada, el desplazamiento al enfocar, el salto con Intro y la cabecera que se compacta.
- [ ] **Step 4:** Run: `cd web && npx tsc --noEmit && npx eslint src e2e && npm run test:e2e -- registro.spec.ts`. Expected: PASS.
- [ ] **Step 5:** Commit: `Registro: el campo activo y el botón de avanzar quedan a la vista con el teclado abierto`.

---

### Task 6: Bienvenida, «Gracias», letra grande y pantallas de error

**Files:**
- Modify: `web/src/components/kiosk/kiosk-welcome.tsx`, `kiosk-done.tsx`, `kiosk-flow.tsx` (cabecera, «¿Sigue ahí?»), `web/src/i18n/messages/kiosk.ts`
- Create: `web/src/components/kiosk/kiosk-status.tsx`, `web/src/components/brand-art.tsx`
- Test: `web/e2e/registro.spec.ts`

**Interfaces:**
- Consumes: `focusIn`, `fadeIn`, `draw`, `press` (tarea 1); `state.large`, `actions.toggleLarge`, `actions.start(l)` (tarea 4).
- Produces: `BrandArt.Welcome` (`brand-art.tsx`): capa decorativa `aria-hidden` en posición absoluta, proporción 4:3; a la derecha en horizontal, abajo y a media opacidad por debajo de `md`. Hoy no tiene arte y devuelve `null`.

Textos nuevos (`es` / `en`):

| Clave | Español | Inglés |
|---|---|---|
| `untrusted.title` | Este iPad no está autorizado | This iPad isn’t authorized |
| `untrusted.body` | Avise al personal para que lo autorice. | Please ask the staff to authorize it. |
| `offline.title` | No hay conexión | No connection |
| `offline.body` | Avise al personal. Lo que escribió no se ha enviado. | Please ask the staff. What you entered wasn’t sent. |

(`untrusted` y `offline` pasan de texto a objeto; `retry` se conserva.)

Comportamiento:

- **Bienvenida.** Centrada. Detrás, el aro: círculo de borde `brand-gold` al 60 %, alto `min(82%, 38rem)`, relleno de luz radial blanca interpolada `in oklch`, con un grano del 2 % encima (ruido SVG en `data:`, que la política de contenido ya permite) para que no haga bandas, y sombra interior clara; se asienta con escala 1.08 → 1 y opacidad en `--dur-slow`. Encima: saludo (`text-kiosk`, atenuado), nombre de la óptica (`text-display` con `focusIn`), frase, y dos botones del mismo tamaño (64 px de alto), «Continuar en español» (principal) y «Continue in English» (contorno), que entran con `fadeIn` y llaman a `start("es")` y `start("en")`. El saludo y la frase alternan español e inglés cada 6 s con un fundido de 700 ms; el texto oculto lleva `aria-hidden`.
- **Mientras carga** (`status === "loading"`): solo la marca centrada (`BrandWordmark`, ancho 14rem). El nombre no se pinta hasta tener la configuración.
- **Cabecera.** Marca a la izquierda. A la derecha, el cambio de idioma solo durante las tres pantallas, y el botón «Aa» (`aria-pressed`, `aria-label={t.textSize}`) en bienvenida y pantallas. `large` pone `font-size: 125%` en `<html>` y se quita al desmontar y en `reset`.
- **Gracias.** El círculo entra con `fadeIn`; la marca de verificación es un `<path pathLength={1}>` con `draw`; el nombre usa `focusIn` con 150 ms de retraso; debajo, una línea de 160 px que se vacía con `scaleX` 1 → 0 en 8 s lineal, y que con «reducir movimiento» se queda fija.
- **«¿Sigue ahí?».** El número va dentro de un anillo SVG cuyo trazo se vacía en los 15 s de gracia; la región `aria-live` anuncia el aviso una vez, no cada segundo.
- **Errores** (`kiosk-status.tsx`, sustituye al `Status` de `kiosk-flow.tsx`): pantalla completa con icono (trazo 1.75), título en `text-step`, cuerpo en `text-kiosk` y, en «sin conexión», el botón «Reintentar».

- [ ] **Step 1: Pruebas que fallan** en `registro.spec.ts`:

```ts
test("«Aa» agranda la letra y el siguiente cliente la encuentra normal", async ({ page }) => {
  await enterKiosk(page)
  const size = () => page.evaluate(() => getComputedStyle(document.documentElement).fontSize)
  expect(await size()).toBe("16px")
  await page.getByRole("button", { name: "Letra más grande" }).click()
  expect(await size()).toBe("20px")
  await page.getByRole("button", { name: "Continue in English" }).click()
  await expect(page.getByRole("heading", { name: "What’s your name?" })).toBeVisible()
  await page.getByRole("button", { name: "Start over" }).click()
  await expect(page.getByRole("button", { name: "Continuar en español" })).toBeVisible()
  expect(await size()).toBe("16px")
  await page.getByRole("button", { name: "Continuar en español" }).click()
  await expect(page.getByRole("heading", { name: "¿Cómo se llama?" })).toBeVisible()
})

test("con «reducir movimiento» el registro completo funciona", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" })
  await enterKiosk(page)
  const who = someone()
  await fillForm(page, who)
  await page.getByRole("button", { name: "Terminar registro" }).click()
  await expect(page.getByRole("heading", { name: `Gracias, ${who.firstName}.` })).toBeVisible()
})

test("el texto atenuado del registro llega a 7:1", async ({ page }) => {
  await enterKiosk(page)
  const ratio = await page.evaluate(() => {
    const rgb = (css: string) => {
      const c = document.createElement("canvas").getContext("2d")!
      c.fillStyle = css; c.fillRect(0, 0, 1, 1)
      return [...c.getImageData(0, 0, 1, 1).data].slice(0, 3).map((v) => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4 })
    }
    const lum = (css: string) => { const [r, g, b] = rgb(css); return 0.2126 * r + 0.7152 * g + 0.0722 * b }
    const el = [...document.querySelectorAll("main *")].find((e) => e.textContent === "Regístrese en un minuto")!
    const a = lum(getComputedStyle(el).color), b = lum(getComputedStyle(document.body).backgroundColor)
    return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)
  })
  expect(ratio).toBeGreaterThanOrEqual(7)
})
```

  Y actualizar `sin dispositivo autorizado el registro no carga` para esperar el título «Este iPad no está autorizado».

- [ ] **Step 2:** Run: `npm --prefix web run test:e2e -- registro.spec.ts`. Expected: FAIL en las tres nuevas y en la actualizada.
- [ ] **Step 3:** Implementar bienvenida, carga, cabecera con «Aa», «Gracias», el anillo de «¿Sigue ahí?», las pantallas de error, `BrandArt.Welcome` y la clase `kiosk` en el `main` del registro.
- [ ] **Step 4:** Run: `cd web && npx tsc --noEmit && npx eslint src e2e && npm test && npm run test:e2e`. Expected: PASS.
- [ ] **Step 5:** Comprobar en el navegador, a 1180×820, 820×1180 y 375×812: bienvenida en reposo durante 15 s, registro completo, «¿Sigue ahí?», y las dos pantallas de error. Revisar contra `web-design-guidelines`.
- [ ] **Step 6:** Commit: `Registro: bienvenida con el aro y el enfoque, idioma al empezar, letra grande y «Gracias» con cierre`.

---

### Task 7: Detalles de app instalada

**Files:**
- Create: `web/scripts/splash.mjs`, `web/public/splash/*.png`
- Modify: `web/src/app/layout.tsx`, `web/src/app/globals.css`, `web/package.json`

**Interfaces:**
- Produces: `npm --prefix web run splash` genera, con el Chromium de Playwright y sin dependencias nuevas, una imagen por tamaño (fondo `#f3f1e8` y `public/brand/logo.png` centrado a un tercio del ancho):

| iPad | Vertical (px) | Horizontal (px) |
|---|---|---|
| 9,7" y mini | 1536×2048 | 2048×1536 |
| 10,2" | 1620×2160 | 2160×1620 |
| 10,9" y Air | 1640×2360 | 2360×1640 |
| 11" | 1668×2388 | 2388×1668 |
| 12,9" | 2048×2732 | 2732×2048 |

- `layout.tsx`: `appleWebApp.startupImage` con las diez imágenes y su `media` (`device-width`, `device-height`, `-webkit-device-pixel-ratio: 2` y `orientation`).
- `globals.css`, bajo `.kiosk`: `-webkit-touch-callout: none`, `overscroll-behavior: none`, `user-select: none`, con `user-select: text` para `input` y `textarea`.

- [ ] **Step 1:** Escribir `splash.mjs` y el guion `splash` en `package.json`.
- [ ] **Step 2:** Run: `npm --prefix web run splash && ls web/public/splash | wc -l`. Expected: `10`, cada archivo por debajo de 150 KB.
- [ ] **Step 3:** Añadir `startupImage` y las reglas de `.kiosk`.
- [ ] **Step 4:** Run: `cd web && npx tsc --noEmit && npm run build && npm run test:e2e -- registro.spec.ts`. Expected: PASS; en el HTML de `/registro` hay diez `<link rel="apple-touch-startup-image">`.
- [ ] **Step 5:** Commit: `App instalada: pantalla de arranque en iPad y sin selección ni rebote en el registro`.

---

### Task 8: Quitar el prototipo y comprobación final

**Files:**
- Delete: `web/src/app/laboratorio/`
- Modify: `README.md` (sección «Modo registro»: tres pantallas, idioma al empezar, botón «Aa»)
- Test: `web/e2e/registro.spec.ts`

- [ ] **Step 1: Prueba que falla** en `registro.spec.ts`:

```ts
for (const [width, height] of [[375, 812], [820, 1180], [1024, 768], [1180, 820], [1366, 1024], [1440, 900], [1920, 1080]] as const) {
  test(`el registro no desborda a ${width}×${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height })
    await enterKiosk(page)
    const overflow = () => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
    expect(await overflow()).toBe(0)
    await page.getByRole("button", { name: "Continuar en español" }).click()
    await expect(page.getByRole("heading", { name: "¿Cómo se llama?" })).toBeVisible()
    expect(await overflow()).toBe(0)
    await expect(page.getByRole("button", { name: "Continuar" })).toBeInViewport()
  })
}
```

- [ ] **Step 2:** Run: `npm --prefix web run test:e2e -- registro.spec.ts -g "no desborda"`. Expected: PASS si las tareas anteriores están bien; si alguna falla, corregir la pantalla, no la prueba.
- [ ] **Step 3:** Borrar `web/src/app/laboratorio/` y actualizar el README.
- [ ] **Step 4: Comprobación completa.** Run: en `web/`, `npx tsc --noEmit && npx eslint src e2e playwright.config.ts vitest.config.mts && npm test && npm run build && npm run test:e2e`; en `api/`, `npx tsc --noEmit && npm run test:cov` (no debe cambiar nada). Expected: todo en verde.
- [ ] **Step 5:** Revisión en el iPad de la tienda con la tabla «Cómo sabremos que está logrado» del diseño. Anotar en la descripción del PR qué filas se comprobaron y cuáles quedan para la prueba con clientes.
- [ ] **Step 6:** Commit: `Registro: comprobado en siete tamaños de pantalla; se retira el prototipo`.
