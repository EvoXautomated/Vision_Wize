import { readFile } from "node:fs/promises"
import { expect, test } from "@playwright/test"
import { login, openClient, openSection, stamp, TEAM, toast } from "./helpers"

test("el dueño importa un CSV con informe previo y exporta los clientes", async ({ page }) => {
  const s = stamp()
  const lastName = `Importada${s}`
  const csv = [
    "Nombre,Apellidos,Teléfono,Notas",
    `Prueba,${lastName},786${s},OD -2.50 OI -2.25`,
    "María,González,3055550101,",
    `,SinNombre${s},,`,
  ].join("\n")

  await login(page, TEAM.owner)
  await openSection(page, "Ajustes")
  await page.getByRole("tab", { name: "Importar y exportar" }).click()
  const panel = page.getByRole("tabpanel")
  await panel.locator('input[type="file"]').setInputFiles({ name: "clientes.csv", mimeType: "text/csv", buffer: Buffer.from(csv, "utf8") })

  // Informe previo: todavía no se guarda nada.
  await expect(panel.getByText("3 filas")).toBeVisible()
  await expect(panel.getByText("1 nuevos")).toBeVisible()
  await expect(panel.getByText("1 con errores")).toBeVisible()
  await expect(panel.getByRole("row").filter({ hasText: "Fila 3" })).toContainText("Ya existe (")
  await expect(panel.getByRole("row").filter({ hasText: `SinNombre${s}` })).toBeVisible()

  // Cláusula 10.4: con las notas activadas, la que parece una graduación se descarta.
  await panel.locator("label").filter({ hasText: "Importar también la columna «Notas»" }).getByRole("switch").click()
  await expect(panel.getByText("1 nota se descarta porque parecen graduaciones, diagnósticos o seguros.")).toBeVisible()

  await panel.getByRole("button", { name: "Importar 1 clientes nuevos" }).click()
  await expect(toast(page, "1 clientes importados")).toBeVisible()

  // Exportar: el CSV trae a la clienta recién importada.
  const [csvFile] = await Promise.all([page.waitForEvent("download"), panel.getByRole("button", { name: "Descargar en CSV" }).click()])
  expect(csvFile.suggestedFilename()).toMatch(/\.csv$/)
  expect(await readFile(await csvFile.path(), "utf8")).toContain(lastName)
  const [xlsx] = await Promise.all([page.waitForEvent("download"), panel.getByRole("button", { name: "Descargar en Excel" }).click()])
  expect(xlsx.suggestedFilename()).toMatch(/\.xlsx$/)
  expect((await readFile(await xlsx.path())).subarray(0, 2).toString()).toBe("PK")

  // La ficha existe, sin la graduación y sin permiso para marketing.
  await openClient(page, `Prueba ${lastName}`, lastName)
  await expect(page.getByText("2.50")).toHaveCount(0)
  await expect(page.getByText("Sin consentimiento")).toHaveCount(2)
})

test("recepción no puede exportar los clientes", async ({ page }) => {
  await login(page, TEAM.reception)
  await openSection(page, "Clientes")
  await expect(page.getByRole("button", { name: "Nuevo cliente" })).toBeVisible()
  await expect(page.getByRole("button", { name: "Exportar a Excel" })).toHaveCount(0)
})
