import { expect, test } from "@playwright/test"
import { chooseAndPin, login, TEAM } from "./helpers"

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
