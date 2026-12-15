import { expect, test } from "@playwright/test"
import { dialog, login, openSection, registerClient, stamp, TEAM, toast } from "./helpers"

test("editar la ficha: consentimiento, etiqueta y una nota", async ({ page }) => {
  const s = stamp()
  await login(page, TEAM.reception)
  await registerClient(page, { lastName: `Ficha${s}`, phone: `786${s}` })
  // Se registró sin consentimiento de SMS ni de correo.
  await expect(page.getByText("Sin consentimiento")).toHaveCount(2)

  await page.getByRole("button", { name: "Editar" }).click()
  const form = dialog(page, "Editar ficha")
  await form.locator("label").filter({ hasText: "Acepta recibir SMS de la óptica" }).getByRole("switch").click()
  await form.getByLabel("Etiquetas (separadas por coma)").fill("Niño")
  await form.getByLabel("Dirección").fill("123 Calle Ocho")
  await form.getByRole("button", { name: "Guardar" }).click()
  await expect(toast(page, "Ficha actualizada")).toBeVisible()

  await expect(page.getByText(/Aceptó el .+ al editar la ficha/)).toBeVisible()
  await expect(page.getByText("Sin consentimiento")).toHaveCount(1)
  await expect(page.getByText("123 Calle Ocho")).toBeVisible()
  await expect(page.getByText("Niño", { exact: true })).toBeVisible()

  const note = page.locator("form").filter({ has: page.getByPlaceholder("Añadir una nota…") })
  await note.getByPlaceholder("Añadir una nota…").fill(`Prefiere que le llamen por la tarde ${s}`)
  await note.getByRole("button", { name: "Guardar" }).click()
  await expect(page.getByRole("listitem").filter({ hasText: `Prefiere que le llamen por la tarde ${s}` })).toBeVisible()
  await expect(page.getByRole("listitem").filter({ hasText: /Cambió .*consentimiento SMS/ })).toBeVisible()
})

test("el formulario valida los datos antes de registrar", async ({ page }) => {
  await login(page, TEAM.reception)
  await openSection(page, "Clientes")
  await page.getByRole("button", { name: "Nuevo cliente" }).click()
  const form = dialog(page, "Nuevo cliente")
  await form.getByLabel("Teléfono", { exact: true }).fill("12345")
  await form.getByLabel("Correo", { exact: true }).fill("malo@")
  await form.locator('button[type="submit"]').click()
  await expect(form.getByText("Escribe el nombre.")).toBeVisible()
  await expect(form.getByText("Escribe los apellidos.")).toBeVisible()
  await expect(form.getByText("Revisa el teléfono: deben ser 10 dígitos, con el código de área.")).toBeVisible()
  await expect(form.getByText("Revisa el correo: le falta algo, como la @ o el dominio.")).toBeVisible()
  await expect(form.getByLabel("Nombre *")).toBeFocused()
})

test("al registrar avisa si el cliente ya existe", async ({ page }) => {
  await login(page, TEAM.reception)
  await openSection(page, "Clientes")
  await page.getByRole("button", { name: "Nuevo cliente" }).click()
  const form = dialog(page, "Nuevo cliente")
  await form.getByLabel("Nombre *").fill("Maria")
  await form.getByLabel("Apellidos *").fill("Gonzalez")
  await form.getByLabel("Teléfono", { exact: true }).fill("305 555 0101")

  await expect(form.getByText("Puede que este cliente ya exista")).toBeVisible()
  await expect(form.getByText("María González")).toBeVisible()
  await expect(form.getByText(/coincide .*teléfono/)).toBeVisible()
  // Con un posible duplicado no se registra sin decir que es otra persona.
  await expect(form.getByRole("button", { name: "Es otra persona, registrar" })).toBeVisible()
  await expect(form.getByRole("button", { name: "Registrar", exact: true })).toHaveCount(0)

  await form.getByRole("link", { name: "Abrir su ficha" }).click()
  await expect(page.getByRole("heading", { name: "María González", level: 1 })).toBeVisible()
})

test("el dueño une dos fichas, vincula un familiar y elimina la ficha", async ({ page }) => {
  const s = stamp()
  await login(page, TEAM.owner)
  const relative = await registerClient(page, { lastName: `Familiar${s}` })
  const duplicate = await registerClient(page, { lastName: `Repetida${s}`, email: `repetida${s}@example.com` })
  const kept = await registerClient(page, { lastName: `Unida${s}`, phone: `786${s}` })

  // Unir: el correo de la ficha repetida pasa a la que queda.
  await page.getByRole("button", { name: "Unir duplicado" }).click()
  const picker = dialog(page, "¿Qué ficha duplicada unimos a esta?")
  await picker.getByRole("searchbox", { name: "Buscar cliente" }).fill(`Repetida${s}`)
  await picker.getByRole("button", { name: duplicate }).click()
  const confirm = page.getByRole("alertdialog")
  await expect(confirm.getByRole("heading", { name: `¿Unir la ficha de ${duplicate}?` })).toBeVisible()
  await confirm.getByRole("button", { name: "Unir fichas" }).click()
  await expect(toast(page, "Fichas unidas")).toBeVisible()
  await expect(page.getByRole("link", { name: `repetida${s}@example.com` })).toBeVisible()
  await expect(page.getByRole("listitem").filter({ hasText: `Se unió la ficha de ${duplicate}` })).toBeVisible()

  // Familia: se vincula y se quita.
  await page.getByRole("button", { name: "Añadir familiar" }).click()
  const family = dialog(page, "¿A quién de la familia de Prueba vinculamos?")
  await family.getByRole("searchbox", { name: "Buscar cliente" }).fill(`Familiar${s}`)
  await family.getByRole("button", { name: relative }).click()
  await expect(toast(page, "Familiar vinculado")).toBeVisible()
  await expect(page.getByRole("link", { name: relative })).toBeVisible()
  await page.getByRole("button", { name: `Quitar a ${relative} de la familia` }).click()
  await expect(page.getByText("Sin familiares vinculados.")).toBeVisible()

  // Eliminar: deja de salir en las búsquedas.
  await page.getByRole("button", { name: "Eliminar ficha" }).click()
  const remove = page.getByRole("alertdialog")
  await expect(remove.getByRole("heading", { name: `¿Eliminar la ficha de ${kept}?` })).toBeVisible()
  await remove.getByRole("button", { name: "Eliminar" }).click()
  await expect(page).toHaveURL(/\/clientes$/)
  await page.getByRole("searchbox", { name: "Buscar clientes" }).fill(`Unida${s}`)
  await expect(page.getByText(`No hay nadie con «Unida${s}».`)).toBeVisible()
  // La ficha unida tampoco: redirigía a la eliminada.
  await page.getByRole("searchbox", { name: "Buscar clientes" }).fill(`Repetida${s}`)
  await expect(page.getByText(`No hay nadie con «Repetida${s}».`)).toBeVisible()
})
