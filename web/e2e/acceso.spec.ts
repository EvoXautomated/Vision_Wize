import { expect, test } from "@playwright/test"
import { chooseAndPin, login, openSection, TEAM } from "./helpers"

test("un dispositivo sin autorizar no ve al equipo y pide un código", async ({ browser }) => {
  const context = await browser.newContext({ storageState: undefined })
  const page = await context.newPage()
  await page.goto("/login")
  await expect(page.getByRole("heading", { name: "Autoriza este dispositivo" })).toBeVisible()
  await expect(page.getByRole("button", { name: TEAM.owner.name })).toHaveCount(0)
  await context.close()
})

test("sin sesión, la app manda al acceso", async ({ page }) => {
  await page.goto("/clientes")
  await expect(page).toHaveURL(/\/login$/)
  await expect(page.getByRole("heading", { name: "¿Quién eres?" })).toBeVisible()
})

test("un PIN incorrecto no deja entrar", async ({ page }) => {
  await chooseAndPin(page, TEAM.doctor, "9999")
  await expect(page.getByRole("alert").filter({ hasText: /\S/ })).toBeVisible()
  await expect(page).toHaveURL(/\/login$/)
})

test("recepción no ve el panel ni los ajustes", async ({ page }) => {
  await login(page, TEAM.reception)
  const nav = page.getByRole("navigation", { name: "Secciones" })
  await expect(nav.getByRole("link", { name: "Clientes" })).toBeVisible()
  await expect(nav.getByRole("link", { name: "Ajustes" })).toHaveCount(0)
  await expect(nav.getByRole("link", { name: "Panel" })).toHaveCount(0)
})

test("la web envía las cabeceras de seguridad", async ({ request }) => {
  const headers = (await request.get("/login")).headers()
  expect(headers["content-security-policy"]).toContain("default-src 'self'")
  expect(headers["x-frame-options"]).toBe("DENY")
  expect(headers["x-content-type-options"]).toBe("nosniff")
  expect(headers["strict-transport-security"]).toContain("max-age=")
  expect(headers["x-powered-by"]).toBeUndefined()
})

test("el aviso de PIN débil va bajo la cabecera, no tapa el contenido y se cierra", async ({ page }) => {
  await login(page, TEAM.owner)
  const notice = page.getByRole("status").filter({ hasText: "Tu PIN es muy fácil de adivinar" })
  await expect(notice).toBeVisible()
  // La franja acaba donde empieza el contenido: lo empuja en vez de flotar encima.
  const bar = (await notice.boundingBox())!
  const main = (await page.getByRole("main").boundingBox())!
  expect(bar.y + bar.height).toBeLessThanOrEqual(main.y + 1)

  // Sigue ahí al cambiar de sección, hasta que se cierra.
  await openSection(page, "Clientes")
  await expect(notice).toBeVisible()
  await notice.getByRole("button", { name: "Cerrar" }).click()
  await expect(notice).toHaveCount(0)
})
