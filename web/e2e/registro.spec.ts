import { expect, type Page, test } from "@playwright/test"
import { enterKiosk, login, openClient, openSection, stamp, TEAM } from "./helpers"

/*
 * Modo registro: el cliente se registra solo en el iPad. La API limita el
 * quiosco a 30 registros por dispositivo cada 10 minutos: aquí hay tres.
 */

/** Rellena «Sus datos» y pasa a «Avisos y privacidad». */
async function fillDetails(page: Page, data: { firstName: string; lastName: string; phone: string }) {
  await page.getByRole("button", { name: "Comenzar" }).click()
  await expect(page.getByRole("heading", { name: "Sus datos", level: 1 })).toBeVisible()
  await expect(page.getByText("Paso 1 de 2")).toBeVisible()
  await page.getByLabel("Nombre", { exact: true }).fill(data.firstName)
  await page.getByLabel("Apellidos", { exact: true }).fill(data.lastName)
  await page.getByLabel("Teléfono móvil").fill(data.phone)
  await page.getByRole("button", { name: "Continuar" }).click()
  await expect(page.getByRole("heading", { name: "Avisos y privacidad", level: 1 })).toBeVisible()
  await expect(page.getByText("Paso 2 de 2")).toBeVisible()
}

/** Los dos pasos completos, con el SMS aceptado, hasta «Gracias». */
async function signUp(page: Page, data: { firstName: string; lastName: string; phone: string }) {
  await fillDetails(page, data)
  await page.getByRole("checkbox", { name: "Quiero recibir mensajes de texto" }).click()
  await expect(page.getByRole("checkbox", { name: "Quiero recibir mensajes de texto" })).toBeChecked()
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
  await expect(page.getByRole("button", { name: "Comenzar" })).toBeVisible()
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

test("la pantalla se vacía por inactividad", async ({ page }) => {
  await page.clock.install()
  await enterKiosk(page)
  await page.getByRole("button", { name: "Comenzar" }).click()
  await page.getByLabel("Nombre", { exact: true }).fill("Lucía")

  await page.clock.runFor(60_000)
  const idle = page.getByRole("alertdialog", { name: "¿Sigue ahí?" })
  await expect(idle).toBeVisible()
  await expect(idle.getByRole("button", { name: "Seguir aquí" })).toBeVisible()

  await page.clock.runFor(15_000)
  await expect(idle).toHaveCount(0)
  await page.getByRole("button", { name: "Comenzar" }).click()
  await expect(page.getByLabel("Nombre", { exact: true })).toHaveValue("")
})

test("sin dispositivo autorizado el registro no carga", async ({ browser }) => {
  const context = await browser.newContext({ storageState: undefined })
  await context.addInitScript(() => localStorage.setItem("optica.kiosk", "1"))
  const page = await context.newPage()
  await page.goto("/registro")
  await expect(page.getByRole("alert").filter({ hasText: "Este iPad no está autorizado. Avise al personal." })).toBeVisible()
  await expect(page.getByRole("button", { name: "Comenzar" })).toHaveCount(0)
  await expect(page.getByRole("textbox")).toHaveCount(0)
  await context.close()
})
