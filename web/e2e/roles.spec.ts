import { expect, test } from "@playwright/test"
import { column, login, openClient, openSection, switchUser, TEAM, toast } from "./helpers"

test("la vendedora solo ve a sus clientes", async ({ page }) => {
  await login(page, TEAM.seller)
  await openSection(page, "Clientes")
  await expect(page.getByRole("link", { name: "María González" })).toBeVisible()
  await expect(page.getByRole("link", { name: "Carmen Rodríguez" })).toBeVisible()
  // José y Luis son de la otra vendedora.
  await expect(page.getByRole("link", { name: "José Pérez" })).toHaveCount(0)
  await expect(page.getByRole("link", { name: "Luis Martínez" })).toHaveCount(0)
  await expect(page.getByRole("combobox", { name: "Vendedora" })).toHaveCount(0)
  await page.getByRole("searchbox", { name: "Buscar clientes" }).fill("3055550102")
  await expect(page.getByText("No hay nadie con «3055550102».")).toBeVisible()
})

test("el médico pone la fecha del examen pero no ve la montura; la vendedora sí", async ({ page }) => {
  const visit = () => column(page, "Recepción").getByRole("button", { name: /Carmen Rodríguez/ }).first()
  await login(page, TEAM.reception)
  await openClient(page, "Carmen Rodríguez", "Carmen")
  await page.getByRole("button", { name: "Llegó" }).click()
  await expect(toast(page, "Visita abierta: está en recepción")).toBeVisible()

  await switchUser(page, TEAM.doctor)
  await visit().click()
  const sheet = page.getByRole("dialog")
  await expect(sheet.getByLabel("Fecha del examen")).toBeEnabled()
  // Cláusula 10.4: solo la fecha.
  await expect(sheet.getByText("Solo la fecha. El sistema no guarda graduaciones ni diagnósticos.")).toBeVisible()
  await expect(sheet.getByLabel("Montura elegida o comprada")).toHaveCount(0)
  await expect(sheet.getByRole("button", { name: "Lentes listos" })).toBeDisabled()
  // Hay dos: el del pie y la X de la esquina.
  await sheet.getByRole("button", { name: "Cerrar" }).first().click()

  // Carmen es clienta de Ana: ella anota la montura, pero no la fecha del examen.
  await switchUser(page, TEAM.seller)
  await visit().click()
  await expect(sheet.getByLabel("Fecha del examen")).toHaveCount(0)
  await sheet.getByLabel("Montura elegida o comprada").fill("Ray-Ban RB5154 negro")
  await sheet.getByRole("button", { name: "Guardar" }).click()
  await expect(toast(page, "Visita guardada")).toBeVisible()

  // Se cancela para no dejarla en el tablero.
  await visit().click()
  await sheet.getByRole("button", { name: "Cancelada" }).click()
  await expect(toast(page, "Carmen Rodríguez: Cancelada")).toBeVisible()
})

test("el idioma y el tema se cambian desde el menú y se recuerdan en el dispositivo", async ({ page }) => {
  await login(page, TEAM.reception)
  await page.getByRole("button", { name: "Menú de usuario" }).click()
  await page.getByRole("radio", { name: "English" }).click()
  await expect(page.getByRole("navigation", { name: "Sections" }).getByRole("link", { name: "Clients" })).toBeVisible()
  await expect(page.getByRole("heading", { name: "Today", level: 1 })).toBeVisible()
  await page.getByRole("radio", { name: "Dark" }).click()
  await expect(page.locator("html")).toHaveClass(/dark/)

  await page.reload()
  await expect(page.getByRole("heading", { name: "Today", level: 1 })).toBeVisible()
  await expect(page.locator("html")).toHaveClass(/dark/)
  await expect(page.locator("html")).toHaveAttribute("lang", "en")

  await page.getByRole("button", { name: "User menu" }).click()
  await page.getByRole("radio", { name: "Español" }).click()
  await page.getByRole("radio", { name: "Claro" }).click()
  await expect(page.getByRole("heading", { name: "Hoy", level: 1 })).toBeVisible()
  await expect(page.locator("html")).not.toHaveClass(/dark/)
})
