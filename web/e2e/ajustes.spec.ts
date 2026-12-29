import { expect, test, type Locator } from "@playwright/test"
import { choose, dialog, login, openSection, stamp, switchUser, TEAM, toast } from "./helpers"

test("el dueño da de alta a una persona, que entra con su PIN, y luego la da de baja", async ({ page }) => {
  const person = { name: `Temporal ${stamp()}`, pin: "5731" }
  await login(page, TEAM.owner)
  await openSection(page, "Ajustes")
  await page.getByRole("button", { name: "Añadir persona" }).click()
  const add = dialog(page, "Añadir persona")
  await add.getByLabel("Nombre", { exact: true }).fill(person.name)
  await choose(add.getByLabel("Rol"), "Recepción")
  await expect(add.getByRole("button", { name: "Añadir" })).toBeDisabled()
  await add.getByLabel("PIN de 4 dígitos").fill(person.pin)
  await add.getByRole("button", { name: "Añadir" }).click()
  await expect(toast(page, "Persona añadida")).toBeVisible()

  // Entra con su PIN y ve lo que ve recepción.
  await switchUser(page, person)
  const nav = page.getByRole("navigation", { name: "Secciones" })
  await expect(nav.getByRole("link", { name: "Agenda" })).toBeVisible()
  await expect(nav.getByRole("link", { name: "Ajustes" })).toHaveCount(0)

  await switchUser(page, TEAM.owner)
  await openSection(page, "Ajustes")
  await page.getByRole("listitem").filter({ hasText: person.name }).getByRole("button", { name: "Editar" }).click()
  await dialog(page, "Editar persona").getByRole("button", { name: "Dar de baja" }).click()
  const confirm = page.getByRole("alertdialog")
  await expect(confirm.getByRole("heading", { name: `¿Dar de baja a ${person.name}?` })).toBeVisible()
  await confirm.getByRole("button", { name: "Dar de baja" }).click()
  await expect(toast(page, "Persona dada de baja")).toBeVisible()

  // Ya no aparece en la pantalla de entrada.
  await page.getByRole("button", { name: "Menú de usuario" }).click()
  await page.getByRole("button", { name: "Cambiar de usuario" }).click()
  await expect(page.getByRole("button", { name: TEAM.owner.name })).toBeVisible()
  await expect(page.getByRole("button", { name: person.name })).toHaveCount(0)
})

/** Deja el interruptor como se pide y espera a que se guarde. */
async function setSwitch(toggle: Locator, on: boolean) {
  if ((await toggle.getAttribute("aria-checked")) !== String(on)) await toggle.click()
  await expect(toggle).toHaveAttribute("aria-checked", String(on))
  await expect(toggle).toBeEnabled()
}

test("cambiar un permiso cambia lo que puede hacer el rol", async ({ page }) => {
  // Tercera columna de la tabla: la vendedora.
  const sellerCanBook = () =>
    page.getByRole("row").filter({ hasText: "Agendar, mover y cancelar citas" }).getByRole("switch").nth(2)
  const openPermissions = async () => {
    await openSection(page, "Ajustes")
    await page.getByRole("tab", { name: "Permisos" }).click()
  }
  await login(page, TEAM.owner)
  await openPermissions()
  await setSwitch(sellerCanBook(), true)
  try {
    await switchUser(page, TEAM.seller)
    await openSection(page, "Agenda")
    await expect(page.getByRole("button", { name: "Nueva cita" })).toBeVisible()
  } finally {
    // Las demás pruebas cuentan con los permisos de fábrica.
    await switchUser(page, TEAM.owner)
    await openPermissions()
    await setSwitch(sellerCanBook(), false)
  }
  await switchUser(page, TEAM.seller)
  await openSection(page, "Agenda")
  await expect(page.getByRole("button", { name: "Nueva cita" })).toHaveCount(0)
})

test("el dueño crea una etiqueta y la elimina", async ({ page }) => {
  const name = `Etiqueta${stamp()}`
  await login(page, TEAM.owner)
  await openSection(page, "Ajustes")
  await page.getByRole("tab", { name: "Etiquetas" }).click()
  const panel = page.getByRole("tabpanel")
  await panel.getByPlaceholder("Nueva etiqueta").fill(name)
  await panel.getByRole("button", { name: "Añadir" }).click()
  const row = panel.getByRole("listitem").filter({ hasText: name })
  await expect(row).toContainText("0 clientes")

  await row.getByRole("button", { name: "Eliminar" }).click()
  const confirm = page.getByRole("alertdialog")
  await expect(confirm).toContainText("No la tiene ningún cliente.")
  await confirm.getByRole("button", { name: "Eliminar etiqueta" }).click()
  await expect(toast(page, "Etiqueta eliminada")).toBeVisible()
  await expect(row).toHaveCount(0)
})

test("los datos de la óptica se guardan", async ({ page }) => {
  await login(page, TEAM.owner)
  await openSection(page, "Ajustes")
  await page.getByRole("tab", { name: "La óptica" }).click()
  const panel = page.getByRole("tabpanel")
  await panel.getByLabel("Nombre de la óptica").fill("Vision Wize")
  await panel.getByLabel("Teléfono").fill("305 555 0000")
  await panel.getByRole("button", { name: "Guardar" }).click()
  await expect(toast(page, "Guardado")).toBeVisible()
  await page.reload()
  await page.getByRole("tab", { name: "La óptica" }).click()
  await expect(page.getByRole("tabpanel").getByLabel("Nombre de la óptica")).toHaveValue("Vision Wize")
})

test("los textos automáticos se editan en español y en inglés", async ({ page }) => {
  await login(page, TEAM.owner)
  await openSection(page, "Ajustes")
  await page.getByRole("tab", { name: "Mensajes" }).click()
  const panel = page.getByRole("tabpanel")
  const ready = panel.getByRole("textbox", { name: "Lentes listos" })
  await expect(ready).toHaveValue(/^Hola \{nombre\}/)
  await panel.getByRole("radiogroup", { name: "Idioma de los textos" }).getByRole("radio", { name: "English" }).click()
  await expect(ready).toHaveValue(/^Hi \{nombre\}, your glasses are ready/)
  await ready.fill("Hi {nombre}, your glasses are waiting at {optica}.")
  await panel.getByRole("button", { name: "Guardar" }).click()
  await expect(toast(page, "Guardado")).toBeVisible()
  await page.reload()
  await page.getByRole("tab", { name: "Mensajes" }).click()
  // El español no cambió; el inglés quedó guardado.
  await expect(page.getByRole("tabpanel").getByRole("textbox", { name: "Lentes listos" })).toHaveValue(/^Hola \{nombre\}/)
  await page.getByRole("tabpanel").getByRole("radiogroup", { name: "Idioma de los textos" }).getByRole("radio", { name: "English" }).click()
  await expect(page.getByRole("tabpanel").getByRole("textbox", { name: "Lentes listos" })).toHaveValue("Hi {nombre}, your glasses are waiting at {optica}.")
})

test("un segundo dispositivo se autoriza con un código y deja de entrar al quitarlo", async ({ page, browser }) => {
  const deviceName = `iPad de prueba ${stamp()}`
  await login(page, TEAM.owner)
  await openSection(page, "Ajustes")
  await page.getByRole("button", { name: "Autorizar otro dispositivo" }).click()
  const code = (await page.locator('b[translate="no"]').innerText()).replace(/\D/g, "")
  expect(code).toMatch(/^\d{8}$/)

  const context = await browser.newContext({ storageState: undefined })
  const other = await context.newPage()
  await other.goto("/login")
  await expect(other.getByRole("heading", { name: "Autoriza este dispositivo" })).toBeVisible()
  await other.getByRole("button", { name: "Autorizar dispositivo" }).click()
  await expect(other.getByText("Escribe los 8 dígitos del código y un nombre para el dispositivo.")).toBeVisible()
  await other.getByLabel("Código de 8 dígitos").fill(code)
  await other.getByLabel("Nombre de este dispositivo").fill(deviceName)
  await other.getByRole("button", { name: "Autorizar dispositivo" }).click()
  await expect(other.getByRole("heading", { name: "¿Quién eres?" })).toBeVisible()
  await expect(other.getByRole("button", { name: TEAM.owner.name })).toBeVisible()

  await page.reload()
  const row = page.getByRole("listitem").filter({ hasText: deviceName })
  await row.getByRole("button", { name: "Quitar" }).click()
  await page.getByRole("alertdialog").getByRole("button", { name: "Quitar dispositivo" }).click()
  await expect(toast(page, "Dispositivo quitado")).toBeVisible()
  await expect(row).toHaveCount(0)
  await expect(page.getByRole("listitem").filter({ hasText: "Este dispositivo" })).toBeVisible()

  await other.reload()
  await expect(other.getByRole("heading", { name: "Autoriza este dispositivo" })).toBeVisible()
  await context.close()
})

test("quien no tiene SMS ni correo con permiso pasa a «Por llamar» y la llamada se registra", async ({ page }) => {
  await login(page, TEAM.owner)
  await openSection(page, "Ajustes")
  await page.getByRole("tab", { name: "Mensajes" }).click()
  await page.getByRole("button", { name: "Revisar y enviar ahora" }).click()
  await expect(toast(page, /\d+ avisos nuevos, \d+ enviados/)).toBeVisible()

  // José tiene la revisión vencida y no dio permiso de SMS ni tiene correo.
  await switchUser(page, TEAM.reception)
  await openSection(page, "Por llamar")
  const call = page.getByRole("listitem").filter({ hasText: "José Pérez" })
  await expect(call).toContainText("Recordatorio de revisión")
  await expect(call).toContainText("Qué decirle:")
  await expect(call.getByText("(305) 555-0102")).toBeVisible()
  await call.getByRole("button", { name: "Le dejé mensaje" }).click()
  await expect(toast(page, "Llamada registrada")).toBeVisible()
  await expect(call).toHaveCount(0)
})
