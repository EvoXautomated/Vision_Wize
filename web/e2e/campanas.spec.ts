import { expect, test } from "@playwright/test"
import { dialog, login, openSection, stamp, TEAM, toast } from "./helpers"

test("el dueño prepara una campaña por SMS, la prueba y la envía", async ({ page }) => {
  const name = `Campaña ${stamp()}`
  await login(page, TEAM.owner)
  await openSection(page, "Campañas")
  await page.getByRole("button", { name: "Nueva campaña" }).click()
  const editor = dialog(page, "Nueva campaña")
  const draft = editor.getByRole("button", { name: "Guardar borrador" })
  await editor.getByLabel("Nombre (solo para ti)").fill(name)

  // Por correo no se guarda sin asunto.
  await editor.getByRole("button", { name: "Correo", exact: true }).click()
  await expect(draft).toBeDisabled()
  await editor.getByLabel("Asunto").fill("Novedades")
  await expect(draft).toBeEnabled()
  await editor.getByRole("button", { name: "SMS", exact: true }).click()

  // Grupo: de las etiquetadas VIP solo María tiene permiso de SMS.
  await editor.getByRole("group", { name: "Con alguna de estas etiquetas" }).getByRole("button", { name: "VIP", exact: true }).click()
  const preview = editor.locator('p[aria-live="polite"]')
  await expect(preview).toContainText("1 cliente lo recibirá")
  await expect(preview).toContainText("María")

  await editor.getByLabel("Mensaje").fill("Hola {nombre}, le esperamos esta semana en la óptica.")
  await expect(editor.getByText("1 SMS", { exact: true })).toBeVisible()
  await expect(editor.getByText(/Se envía sin tildes/)).toBeVisible()

  await editor.getByLabel("Teléfono de prueba").fill("305 555 0000")
  await editor.getByRole("button", { name: "Enviar prueba" }).click()
  await expect(toast(page, "Prueba registrada (modo prueba: falta configurar el proveedor)")).toBeVisible()

  await dialog(page, "Editar campaña").getByRole("button", { name: "Enviar", exact: true }).click()
  const confirm = page.getByRole("alertdialog")
  await expect(confirm.getByRole("heading", { name: "¿Enviar a 1 cliente?" })).toBeVisible()
  await expect(confirm).toContainText("Es 1 SMS en total.")
  await confirm.getByRole("button", { name: "Enviar campaña" }).click()
  await expect(toast(page, "Enviando a 1 cliente")).toBeVisible()

  // Enviada: queda en la lista con sus resultados y ya no se edita.
  const item = page.getByRole("listitem").filter({ hasText: name })
  await expect(item).toContainText("Enviada")
  await expect(item).toContainText("etiqueta VIP")
  await expect(item).toContainText("Destinatarios")
  await item.getByRole("button").click()
  const sent = dialog(page, name)
  await expect(sent.getByText("Hola {nombre}, le esperamos esta semana en la óptica.")).toBeVisible()
  await expect(sent.getByRole("button", { name: "Enviar", exact: true })).toHaveCount(0)
})

test("un borrador de campaña se guarda y se borra", async ({ page }) => {
  const name = `Borrador ${stamp()}`
  await login(page, TEAM.owner)
  await openSection(page, "Campañas")
  await page.getByRole("button", { name: "Nueva campaña" }).click()
  const editor = dialog(page, "Nueva campaña")
  await editor.getByLabel("Nombre (solo para ti)").fill(name)
  await editor.getByRole("button", { name: "Guardar borrador" }).click()
  await expect(toast(page, "Borrador guardado")).toBeVisible()

  // El editor sigue abierto encima: la lista se busca sin pasar por el árbol de accesibilidad.
  const item = page.locator("main li").filter({ hasText: name })
  await expect(item).toContainText("Borrador")
  await expect(item).toContainText("Todos los clientes")
  await dialog(page, "Editar campaña").getByRole("button", { name: "Borrar" }).click()
  await expect(item).toHaveCount(0)
})
