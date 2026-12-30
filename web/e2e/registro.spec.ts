import { expect, type Page, test } from "@playwright/test"
import { choose, column, dialog, enterKiosk, login, openClient, openSection, registerClient, stamp, TEAM, toast } from "./helpers"

/*
 * Modo registro: el cliente se registra solo en el iPad. La API limita el
 * quiosco a 30 registros por dispositivo cada 10 minutos: aquí hay cinco.
 */

/** Elige español y rellena las dos primeras pantallas hasta «Un par de cosas más». */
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

/** Las tres pantallas completas, con el SMS aceptado, hasta «Gracias». */
async function signUp(page: Page, data: { firstName: string; lastName: string; phone: string; email?: string }) {
  await fillForm(page, data)
  await page.getByRole("checkbox", { name: "Quiero avisos de la óptica por mensaje de texto" }).click()
  await expect(page.getByRole("checkbox", { name: "Quiero avisos de la óptica por mensaje de texto" })).toBeChecked()
  await page.getByRole("button", { name: "Terminar registro" }).click()
  await expect(page.getByRole("heading", { name: `Gracias, ${data.firstName}.` })).toBeVisible()
}

const someone = () => {
  const n = stamp()
  return { firstName: "Lucía", lastName: `Quiosco ${n}`, phone: `305${n}` }
}

test("recepción activa el modo registro y la app deja de ser alcanzable sin PIN", async ({ page }) => {
  await enterKiosk(page)
  expect(await page.evaluate(() => localStorage.getItem("optica.token"))).toBeNull()

  await page.goto("/clientes")
  await expect(page).toHaveURL(/\/registro$/)
  await page.goto("/")
  await expect(page).toHaveURL(/\/registro$/)
  await page.reload()
  await expect(page).toHaveURL(/\/registro$/)
  await expect(page.getByRole("button", { name: "Continuar en español" })).toBeVisible()
  expect(await page.evaluate(() => localStorage.getItem("optica.token"))).toBeNull()
})

test("un cliente se registra y recepción lo ve en Hoy", async ({ page }) => {
  const who = someone()
  const fullName = `${who.firstName} ${who.lastName}`
  await enterKiosk(page)
  await signUp(page, who)

  await page.getByRole("button", { name: "Personal" }).click()
  await expect(page).toHaveURL(/\/login$/)
  await expect(page.getByRole("button", { name: "Volver al registro" })).toBeVisible()
  await login(page, TEAM.reception)
  expect(await page.evaluate(() => localStorage.getItem("optica.kiosk"))).toBeNull()

  await expect(page.getByText("Se registraron hoy")).toBeVisible()
  const row = page.getByRole("link", { name: `${fullName}, nuevo` })
  await expect(row).toBeVisible()
  await expect(row).toContainText("Nuevo")
  // Registrarse es haber llegado: ya está en el tablero sin tocar «Llegó un cliente».
  await expect(column(page, "Recepción").getByText(fullName)).toBeVisible()

  await row.click()
  await expect(page.getByRole("heading", { name: fullName, level: 1 })).toBeVisible()
  await expect(page.getByText("Autorregistro · sin confirmar")).toBeVisible()
  await expect(page.getByText(/^Aceptó el .+ en el iPad de la tienda$/)).toBeVisible()
})

test("quien ya es cliente ve el mismo agradecimiento y no se duplica", async ({ page }) => {
  const who = someone()
  await enterKiosk(page)
  await signUp(page, who)
  // «Gracias» vuelve sola a la bienvenida a los 8 s; aquí se pasa a la siguiente persona sin esperar.
  await page.reload()
  await signUp(page, who)

  await page.getByRole("button", { name: "Personal" }).click()
  await login(page, TEAM.reception)
  await openSection(page, "Clientes")
  await page.getByRole("searchbox", { name: "Buscar clientes" }).fill(who.lastName)
  const fullName = `${who.firstName} ${who.lastName}`
  await expect(page.getByRole("link", { name: fullName })).toHaveCount(1)
  await openClient(page, fullName, who.lastName)
})

test("al unir un duplicado con otro teléfono, el número nuevo y su consentimiento quedan por confirmar", async ({ page }) => {
  const n = stamp()
  const lastName = `Unión ${n}`
  const email = `union${n}@example.com`
  await login(page, TEAM.reception)
  const old = await registerClient(page, { firstName: "Antigua", lastName, phone: `305${n}`, email })
  await page.getByRole("button", { name: "Menú de usuario" }).click()
  await page.getByRole("button", { name: "Modo registro" }).click()
  await expect(page).toHaveURL(/\/registro$/)

  // Mismo correo, otro nombre y otro teléfono: posible duplicado.
  await signUp(page, { firstName: "Nueva", lastName, phone: `786${n}`, email })

  await page.getByRole("button", { name: "Personal" }).click()
  await login(page, TEAM.reception)
  await openClient(page, `Nueva ${lastName}`, lastName)
  await expect(page.getByText(`Puede ser la misma persona que ${old}`)).toBeVisible()
  await page.getByRole("button", { name: "Unir fichas" }).click()
  await page.getByRole("alertdialog").getByRole("button", { name: "Unir fichas" }).click()

  // Queda la ficha antigua con su teléfono; el otro, con el consentimiento, espera confirmación.
  await expect(page.getByRole("heading", { name: old, level: 1 })).toBeVisible()
  const notice = page.getByRole("region", { name: "El cliente escribió datos distintos al registrarse" })
  await expect(notice).toBeVisible()
  await expect(notice.getByText(/^Teléfono: .+ → .+$/)).toBeVisible()
  await expect(notice.getByText("Aceptó recibir avisos de la óptica por mensaje de texto")).toBeVisible()
  await notice.getByRole("button", { name: "Aplicar cambios" }).click()
  await expect(toast(page, "Cambios aplicados")).toBeVisible()
  await expect(notice).toHaveCount(0)
})

test("avisos y promociones por SMS se aceptan por separado, con los enlaces legales a la vista", async ({ page }) => {
  // El dueño pone los enlaces de privacidad y términos en Ajustes.
  await login(page, TEAM.owner)
  await openSection(page, "Ajustes")
  await page.getByRole("tab", { name: "La óptica" }).click()
  const panel = page.getByRole("tabpanel")
  await panel.getByLabel("Enlace a la política de privacidad").fill("https://legal.example.com/privacidad")
  await panel.getByLabel("Enlace a los términos y condiciones").fill("https://legal.example.com/terminos")
  await panel.getByRole("button", { name: "Guardar" }).click()
  await expect(toast(page, "Guardado")).toBeVisible()

  await page.getByRole("button", { name: "Menú de usuario" }).click()
  await page.getByRole("button", { name: "Modo registro" }).click()
  await expect(page).toHaveURL(/\/registro$/)
  const who = someone()
  await fillForm(page, who)
  // Los enlaces se leen debajo de cada casilla de SMS; no son enlaces que saquen del registro.
  const terms = page.getByText("Términos: visionwize.com/terms-of-use", { exact: true })
  const privacy = page.getByText("Privacidad: visionwize.com/privacy-policy", { exact: true })
  await expect(terms).toHaveCount(2)
  await expect(privacy).toHaveCount(2)
  await settle(page)
  // Los de los avisos se ven al llegar, sin desplazar la pantalla, debajo de su texto.
  await expect(terms.first()).toBeInViewport({ ratio: 1 })
  await expect(privacy.first()).toBeInViewport({ ratio: 1 })
  await expect(page.getByRole("link")).toHaveCount(0)

  // Tres casillas sin marcar; el cliente acepta solo las promociones.
  const notices = page.getByRole("checkbox", { name: "Quiero avisos de la óptica por mensaje de texto" })
  const promos = page.getByRole("checkbox", { name: "Quiero promociones por mensaje de texto" })
  await expect(page.getByRole("checkbox")).toHaveCount(3)
  await expect(notices).not.toBeChecked()
  await expect(promos).not.toBeChecked()
  await expect(page.getByText(/^Acepto recibir mensajes de texto de .+ con promociones y novedades/)).toBeVisible()
  await promos.click()
  const sent = page.waitForRequest((r) => r.url().includes("/kiosk/registrations") && r.method() === "POST")
  await page.getByRole("button", { name: "Terminar registro" }).click()
  const body = (await sent).postDataJSON()
  expect(body).toMatchObject({ smsConsent: false, smsPromoConsent: true })
  expect(body.smsPromoConsentText).toMatch(/con promociones y novedades/)
  await expect(page.getByRole("heading", { name: `Gracias, ${who.firstName}.` })).toBeVisible()

  // En la ficha, cada permiso en su fila.
  await page.getByRole("button", { name: "Personal" }).click()
  await login(page, TEAM.reception)
  await openClient(page, `${who.firstName} ${who.lastName}`, who.lastName)
  const row = (label: string) => page.locator("div").filter({ hasText: new RegExp(`^${label}`) }).last()
  await expect(row("SMS · promociones")).toContainText("en el iPad de la tienda")
  await expect(row("SMS · avisos")).toContainText("Sin consentimiento")
  // En el formulario del equipo los enlaces sí se abren.
  await page.getByRole("button", { name: "Editar" }).click()
  await expect(dialog(page, "Editar ficha").getByRole("link", { name: "Política de privacidad" })).toHaveAttribute("href", "https://legal.example.com/privacidad")
})

test("si el texto legal cambió mientras tanto, se pide aceptar de nuevo", async ({ page }) => {
  await enterKiosk(page)
  await fillForm(page, someone())
  const sms = page.getByRole("checkbox", { name: "Quiero avisos de la óptica por mensaje de texto" })
  await sms.click()
  // La API contesta una vez que el texto que vio el cliente ya no es el vigente.
  const message = "El texto del consentimiento cambió. Revíselo y vuelva a aceptar."
  let sent: Record<string, unknown> = {}
  await page.route("**/kiosk/registrations", async (route) => {
    sent = route.request().postDataJSON()
    await route.fulfill({ status: 409, contentType: "application/json", body: JSON.stringify({ statusCode: 409, message, code: "consent_changed" }) })
  }, { times: 1 })
  const config = page.waitForRequest("**/kiosk/config")
  await page.getByRole("button", { name: "Terminar registro" }).click()
  await config
  expect(sent.smsConsentText).toMatch(/^Acepto recibir mensajes de texto/)
  await expect(page.getByRole("alert").filter({ hasText: message })).toBeVisible()
  await expect(page.getByRole("heading", { name: "Un par de cosas más", level: 1 })).toBeVisible()
  await expect(sms).not.toBeChecked()
})

test("la pantalla se vacía por inactividad", async ({ page }) => {
  await page.clock.install()
  await enterKiosk(page)
  await page.getByRole("button", { name: "Continuar en español" }).click()
  await page.getByLabel("Nombre", { exact: true }).fill("Lucía")

  await page.clock.runFor(60_000)
  const idle = page.getByRole("alertdialog", { name: "¿Sigue ahí?" })
  await expect(idle).toBeVisible()
  await expect(idle.getByRole("button", { name: "Seguir aquí" })).toBeVisible()

  await page.clock.runFor(15_000)
  await expect(idle).toHaveCount(0)
  await page.getByRole("button", { name: "Continuar en español" }).click()
  await expect(page.getByLabel("Nombre", { exact: true })).toHaveValue("")
})

test("sin dispositivo autorizado el registro no carga", async ({ browser }) => {
  const context = await browser.newContext({ storageState: undefined })
  await context.addInitScript(() => localStorage.setItem("optica.kiosk", "1"))
  const page = await context.newPage()
  await page.goto("/registro")
  await expect(page.getByRole("heading", { name: "Este iPad no está autorizado" })).toBeVisible()
  await expect(page.getByRole("button", { name: "Continuar en español" })).toHaveCount(0)
  await expect(page.getByRole("textbox")).toHaveCount(0)
  await context.close()
})

test("el registro se ve en claro aunque el dispositivo esté en oscuro, hasta que se elige el modo oscuro", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "dark" })
  await enterKiosk(page)
  const html = page.locator("html")
  await expect(html).not.toHaveClass(/dark/)
  const toggle = page.getByRole("button", { name: "Modo oscuro" })
  await expect(toggle).toHaveAttribute("aria-pressed", "false")
  await toggle.click()
  await expect(html).toHaveClass(/dark/)
  await expect(toggle).toHaveAttribute("aria-pressed", "true")
  // Es de este iPad, no del cliente: sigue en las pantallas, tras recargar, y no toca el tema de la app del equipo.
  await page.getByRole("button", { name: "Continuar en español" }).click()
  await expect(page.getByRole("heading", { name: "¿Cómo se llama?", level: 1 })).toBeVisible()
  await expect(html).toHaveClass(/dark/)
  await page.reload()
  await expect(page.getByRole("button", { name: "Continuar en español" })).toBeVisible()
  await expect(html).toHaveClass(/dark/)
  expect(await page.evaluate(() => localStorage.getItem("optica.theme"))).not.toBe("dark")
  await page.getByRole("button", { name: "Modo oscuro" }).click()
  await expect(html).not.toHaveClass(/dark/)
})

test("el teléfono toma formato al escribir y la fecha a medias no deja terminar", async ({ page }) => {
  let posts = 0
  await page.route("**/kiosk/registrations", async (route) => { posts += 1; await route.continue() })
  await enterKiosk(page)
  const who = someone()
  await fillForm(page, who)
  await page.getByRole("button", { name: "Atrás" }).click()
  await expect(page.getByLabel("Teléfono móvil")).toHaveValue(/^\(\d{3}\) \d{3}-\d{4}$/)
  await page.getByRole("button", { name: "Continuar" }).click()
  await page.getByRole("textbox", { name: "Día" }).fill("31")
  await page.getByRole("button", { name: "Terminar registro" }).click()
  await expect(page.getByText("Fecha no válida")).toBeVisible()
  // El mes y el año también llevan el error como descripción, no solo el día.
  await expect(page.getByRole("combobox", { name: "Mes" })).toHaveAccessibleDescription("Fecha no válida")
  await expect(page.getByRole("textbox", { name: "Año" })).toHaveAccessibleDescription("Fecha no válida")
  await expect(page.getByRole("heading", { name: "Un par de cosas más" })).toBeVisible()
  // Lo escrito sigue ahí y no salió nada.
  await expect(page.getByRole("textbox", { name: "Día" })).toHaveValue("31")
  expect(posts).toBe(0)
})

test("corregir un dígito del prefijo deja el cursor donde estaba y no pierde nada", async ({ page }) => {
  await enterKiosk(page)
  await page.getByRole("button", { name: "Continuar en español" }).click()
  await page.getByLabel("Nombre", { exact: true }).fill("Lucía")
  await page.getByLabel("Apellidos", { exact: true }).fill("Prueba")
  await page.getByRole("button", { name: "Continuar" }).click()
  const phone = page.getByLabel("Teléfono móvil")
  await phone.pressSequentially("3055550101")
  await expect(phone).toHaveValue("(305) 555-0101")
  // El cursor, detrás del último dígito del prefijo: «(305|) 555-0101».
  await phone.evaluate((el: HTMLInputElement) => el.setSelectionRange(4, 4))
  await phone.press("Backspace")
  expect(await phone.evaluate((el: HTMLInputElement) => el.selectionStart)).toBe(3)
  await phone.press("6")
  await expect(phone).toHaveValue("(306) 555-0101")
  // Al salir del campo, con su formato.
  await phone.blur()
  await expect(phone).toHaveValue("(306) 555-0101")
})

/** Espera a que acaben las entradas y salidas en curso (no las cuentas atrás ni lo que se repite). */
const settle = (page: Page) => page.evaluate(() => Promise.all(document.getAnimations()
  .filter((a) => Number(a.effect?.getComputedTiming().endTime) < 2_000)
  .map((a) => a.finished.catch(() => undefined))))

test("un doble toque en «Continuar» del contacto no se salta «Un par de cosas más»", async ({ page }) => {
  let posts = 0
  await page.route("**/kiosk/registrations", async (route) => { posts += 1; await route.continue() })
  await enterKiosk(page)
  await page.getByRole("button", { name: "Continuar en español" }).click()
  await page.getByLabel("Nombre", { exact: true }).fill("Lucía")
  await page.getByLabel("Apellidos", { exact: true }).fill(`Doble ${stamp()}`)
  await page.getByRole("button", { name: "Continuar" }).click()
  await expect(page.getByRole("heading", { name: "¿Cómo le avisamos?", level: 1 })).toBeVisible()
  await page.getByLabel("Teléfono móvil").fill(`305${stamp()}`)
  await page.getByRole("button", { name: "Continuar" }).dblclick()
  await expect(page.getByRole("heading", { name: "Un par de cosas más", level: 1 })).toBeVisible()
  await settle(page)
  await expect(page.getByRole("heading", { name: "Un par de cosas más", level: 1 })).toBeVisible()
  await expect(page.getByRole("checkbox", { name: "Quiero avisos de la óptica por mensaje de texto" })).toBeVisible()
  expect(posts).toBe(0)
  // Un toque, ya quieta la pantalla, sí cuenta.
  await page.getByRole("button", { name: "Atrás" }).click()
  await expect(page.getByRole("heading", { name: "¿Cómo le avisamos?", level: 1 })).toBeVisible()
})

test("un doble toque en «Continuar» del nombre no valida la pantalla siguiente", async ({ page }) => {
  await enterKiosk(page)
  await page.getByRole("button", { name: "Continuar en español" }).click()
  await page.getByLabel("Nombre", { exact: true }).fill("Lucía")
  await page.getByLabel("Apellidos", { exact: true }).fill("Prueba")
  await page.getByRole("button", { name: "Continuar" }).dblclick()
  await expect(page.getByRole("heading", { name: "¿Cómo le avisamos?", level: 1 })).toBeVisible()
  await settle(page)
  await expect(page.getByRole("heading", { name: "¿Cómo le avisamos?", level: 1 })).toBeVisible()
  await expect(page.getByText("Escriba un teléfono o un correo")).toHaveCount(0)
})

test("se puede escribir en el primer campo nada más entrar a la pantalla", async ({ page }) => {
  await enterKiosk(page)
  await page.getByRole("button", { name: "Continuar en español" }).click()
  // Sin esperar a que la pantalla termine de entrar.
  const first = page.getByLabel("Nombre", { exact: true })
  await first.focus()
  await page.keyboard.type("Lucía")
  await expect(first).toHaveValue("Lucía")
})

test("un doble toque en «Atrás» del contacto no empieza de nuevo", async ({ page }) => {
  await enterKiosk(page)
  await page.getByRole("button", { name: "Continuar en español" }).click()
  await page.getByLabel("Nombre", { exact: true }).fill("Lucía")
  await page.getByLabel("Apellidos", { exact: true }).fill("Prueba")
  await page.getByRole("button", { name: "Continuar" }).click()
  await expect(page.getByRole("heading", { name: "¿Cómo le avisamos?", level: 1 })).toBeVisible()
  await page.getByRole("button", { name: "Atrás" }).dblclick()
  await expect(page.getByRole("heading", { name: "¿Cómo se llama?", level: 1 })).toBeVisible()
  await settle(page)
  await expect(page.getByRole("heading", { name: "¿Cómo se llama?", level: 1 })).toBeVisible()
  await expect(page.getByLabel("Nombre", { exact: true })).toHaveValue("Lucía")
  await expect(page.getByLabel("Apellidos", { exact: true })).toHaveValue("Prueba")
})

test("la lista de meses sale con la letra y el tamaño del registro", async ({ page }) => {
  await enterKiosk(page)
  await fillForm(page, someone())
  await page.getByRole("combobox", { name: "Mes" }).click()
  const list = page.getByRole("listbox")
  await expect(list).toBeVisible()
  // Fuera de <main>, pero con los colores y el idioma del registro.
  expect(await list.evaluate((el) => [!!el.closest(".kiosk"), el.closest("[lang]")?.getAttribute("lang")])).toEqual([true, "es"])
  // La lista termina de abrirse (entra con escala) antes de medir.
  await settle(page)
  const option = list.getByRole("option", { name: "Enero" })
  expect(await option.evaluate((el) => parseFloat(getComputedStyle(el).fontSize))).toBeGreaterThanOrEqual(17)
  expect((await option.boundingBox())!.height).toBeGreaterThanOrEqual(56)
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
  // El título, que recibe el foco al volver, lleva el mensaje: así se lee en voz alta.
  await expect(page.getByRole("heading", { name: "¿Cómo le avisamos?" })).toHaveAccessibleDescription("Teléfono no válido")
})

test("al empezar en inglés el foco llega al título de la primera pantalla", async ({ page }) => {
  await enterKiosk(page)
  await page.getByRole("button", { name: "Continue in English" }).click()
  const title = page.getByRole("heading", { name: "What’s your name?", level: 1 })
  await expect(title).toBeVisible()
  await expect(title).toBeFocused()
  // Cambiar de idioma a mitad del registro tampoco remonta la pantalla: el foco no cae a <body>.
  await page.getByLabel("First name", { exact: true }).fill("Lucía")
  await page.getByRole("radio", { name: "Español" }).click()
  await expect(page.getByRole("heading", { name: "¿Cómo se llama?", level: 1 })).toBeVisible()
  await expect(page.getByRole("radio", { name: "Español" })).toBeFocused()
  await expect(page.getByLabel("Nombre", { exact: true })).toHaveValue("Lucía")
})

/** Simula un teclado en pantalla de `height` px mientras haya un campo de texto enfocado. */
const fakeKeyboard = (page: Page, height: number) => page.addInitScript((h) => {
  const vv = window.visualViewport!
  let open = false
  Object.defineProperty(vv, "height", { get: () => window.innerHeight - (open ? h : 0) })
  // Como el de verdad, solo avisa cuando abre o cierra: un `resize` de más mueve el menú de usuario del CRM entre pulsar y soltar.
  const set = (v: boolean) => { if (open === v) return; open = v; vv.dispatchEvent(new Event("resize")) }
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

test("con el teclado abierto, un campo de la última pantalla sube a lo que queda a la vista", async ({ page }) => {
  await fakeKeyboard(page, 400)
  await enterKiosk(page)
  await fillForm(page, someone())
  const year = page.getByRole("textbox", { name: "Año" })
  await year.click()
  const finish = page.getByRole("button", { name: "Terminar registro" })
  await expect.poll(async () => (await finish.boundingBox())!.y + (await finish.boundingBox())!.height).toBeLessThanOrEqual(420)
  await expect.poll(async () => (await year.boundingBox())!.y + (await year.boundingBox())!.height).toBeLessThan((await finish.boundingBox())!.y)
  expect((await year.boundingBox())!.y).toBeGreaterThanOrEqual(0)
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

test("si el envío falla en «Un par de cosas más», el mensaje aparece sin mover la tarjeta", async ({ page }) => {
  await page.route("**/kiosk/registrations", (route) => route.fulfill({ status: 500, contentType: "application/json", body: "{}" }))
  await enterKiosk(page)
  await fillForm(page, someone())
  const card = page.locator("section").filter({ has: page.getByRole("heading", { name: "Un par de cosas más", level: 1 }) })
  // La pantalla termina de entrar (stageIn) antes de medir.
  await page.evaluate(() => Promise.all(document.getAnimations().map((a) => a.finished)))
  const before = await card.boundingBox()
  await page.getByRole("button", { name: "Terminar registro" }).click()
  await expect(card.getByRole("alert").filter({ hasText: /\S/ })).toBeVisible()
  expect(await card.boundingBox()).toEqual(before)
})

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

test("con el contraste alto del sistema, el texto atenuado del registro se oscurece", async ({ page }) => {
  await enterKiosk(page)
  const color = () => page.evaluate(() => getComputedStyle([...document.querySelectorAll("main *")].find((e) => e.textContent === "Regístrese en un minuto")!).color)
  const normal = await color()
  await page.emulateMedia({ contrast: "more" })
  expect(await color()).not.toBe(normal)
})

test("con «reducir movimiento» los botones no encogen al pulsar", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" })
  await enterKiosk(page)
  const start = page.getByRole("button", { name: "Continuar en español" })
  await start.hover()
  await page.mouse.down()
  expect(await start.evaluate((el) => getComputedStyle(el).scale + getComputedStyle(el).transform)).not.toMatch(/0\.97/)
  await page.mouse.up()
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

test("la «Gracias» que sale sigue con su nombre y su idioma mientras se funde", async ({ page }) => {
  await page.clock.install()
  await enterKiosk(page)
  await page.getByRole("button", { name: "Continue in English" }).click()
  await page.getByLabel("First name", { exact: true }).fill("Lucía")
  await page.getByLabel("Last name", { exact: true }).fill("Prueba")
  await page.getByRole("button", { name: "Continue" }).click()
  await page.getByLabel("Mobile phone").fill("3055550101")
  await page.getByRole("button", { name: "Continue" }).click()
  await page.route("**/kiosk/registrations", (route) => route.fulfill({ status: 201, contentType: "application/json", body: JSON.stringify({ ok: true }) }))
  await page.getByRole("button", { name: "Finish sign-up" }).click()
  await expect(page.getByRole("heading", { name: "Thank you, Lucía." })).toBeVisible()
  // El nombre se enfoca 150 ms después del círculo.
  expect(await page.getByRole("heading", { name: "Thank you, Lucía." }).evaluate((h) => getComputedStyle(h).animationDelay)).toBe("0.15s")
  // A los 8 s vuelve sola a la bienvenida; con el reloj parado, la que sale se queda a la vista.
  await page.clock.runFor(8_000)
  await expect(page.getByRole("button", { name: "Continuar en español" })).toBeVisible()
  await expect(page.locator("[inert] h1")).toHaveText("Thank you, Lucía.")
})

/**
 * Nada visible de la pantalla se sale por los lados (`main` lo recortaría sin que
 * la página se desplace) y lo que se desplaza no tiene nada en horizontal. El aura
 * no cuenta: es adorno y sangra por los bordes a propósito.
 */
async function expectFits(page: Page) {
  await settle(page)
  const { outside, scroll } = await page.evaluate(() => {
    const main = document.querySelector("main")!
    const all = [...main.querySelectorAll("*")]
    const outside = all
      .filter((el) => !el.closest("[inert], .aura") && el.checkVisibility({ opacityProperty: true, visibilityProperty: true }))
      .filter((el) => {
        const r = el.getBoundingClientRect()
        return r.width > 0 && r.height > 0 && (r.left < -0.5 || r.right > innerWidth + 0.5)
      })
      .map((el) => el.outerHTML.slice(0, 120))
    const scroller = all.find((el) => getComputedStyle(el).overflowY === "auto")!
    return { outside, scroll: scroller.scrollWidth - scroller.clientWidth }
  })
  expect(outside).toEqual([])
  expect(scroll).toBe(0)
}

/** Una fecha entera, con el mes más largo, que se lee entera en su campo. */
async function expectMonthFits(page: Page) {
  await page.getByRole("textbox", { name: "Día" }).fill("15")
  await page.getByRole("textbox", { name: "Año" }).fill("1990")
  const month = page.getByRole("combobox", { name: "Mes" })
  await choose(month, "Septiembre")
  await expect(month).toHaveText("Septiembre")
  expect(await month.locator('[data-slot="select-value"]').evaluate((el) => el.scrollWidth - el.clientWidth)).toBe(0)
}

/** Las cinco pantallas, de la bienvenida a «Gracias», comprobando en cada una que nada se sale. */
async function walkFits(page: Page, { large = false } = {}) {
  await page.route("**/kiosk/registrations", (route) => route.fulfill({ status: 201, contentType: "application/json", body: JSON.stringify({ ok: true }) }))
  await enterKiosk(page)
  const overflow = () => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
  expect(await overflow()).toBe(0)
  if (large) await page.getByRole("button", { name: "Letra más grande" }).click()
  await expectFits(page)
  await page.getByRole("button", { name: "Continuar en español" }).click()
  await expect(page.getByRole("heading", { name: "¿Cómo se llama?" })).toBeVisible()
  expect(await overflow()).toBe(0)
  await expect(page.getByRole("button", { name: "Continuar" })).toBeInViewport()
  await expectFits(page)
  await page.getByLabel("Nombre", { exact: true }).fill("Lucía")
  await page.getByLabel("Apellidos", { exact: true }).fill("Prueba")
  await page.getByRole("button", { name: "Continuar" }).click()
  await expect(page.getByRole("heading", { name: "¿Cómo le avisamos?" })).toBeVisible()
  await expectFits(page)
  await page.getByLabel("Teléfono móvil").fill("3055550101")
  await page.getByRole("button", { name: "Continuar" }).click()
  await expect(page.getByRole("heading", { name: "Un par de cosas más" })).toBeVisible()
  await expectMonthFits(page)
  await expectFits(page)
  await page.getByRole("button", { name: "Terminar registro" }).click()
  await expect(page.getByRole("heading", { name: "Gracias, Lucía." })).toBeVisible()
  await expectFits(page)
}

for (const [width, height] of [[375, 812], [820, 1180], [1024, 768], [1180, 820], [1366, 1024], [1440, 900], [1920, 1080]] as const) {
  test(`el registro no desborda a ${width}×${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height })
    await walkFits(page)
  })
}

test("con «Aa» en un teléfono el mes se lee entero y nada se sale", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 })
  await walkFits(page, { large: true })
})

test("quien aceptó en inglés: el personal ve ese texto, rotulado como lo aceptado", async ({ page }) => {
  const s = stamp()
  await enterKiosk(page)
  await page.getByRole("button", { name: "Continue in English" }).click()
  await page.getByLabel("First name").fill("Mary")
  await page.getByLabel("Last name").fill(`Ingles${s}`)
  await page.getByRole("button", { name: "Continue", exact: true }).click()
  await page.getByLabel("Mobile phone").fill(`786${s}`)
  await settle(page)
  await page.getByRole("button", { name: "Continue", exact: true }).click()
  await settle(page)
  await page.getByRole("checkbox", { name: "I want text message notices from the shop" }).click()
  await page.getByRole("button", { name: "Finish sign-up" }).click()
  await expect(page.getByRole("heading", { name: "Thank you, Mary." })).toBeVisible()

  await login(page, TEAM.reception)
  await openClient(page, `Mary Ingles${s}`, `Ingles${s}`)
  await page.getByRole("button", { name: "Editar" }).click()
  const form = dialog(page, "Editar ficha")
  await expect(form.getByText(/^Texto que aceptó el cliente, en el idioma en que lo leyó: I agree to receive text messages/)).toBeVisible()
  // Lo que aún no aceptó se le enseña en el idioma de la app.
  await expect(form.getByText(/^Muéstraselo o léeselo: Acepto recibir mensajes de texto .+ con promociones/)).toBeVisible()
})
