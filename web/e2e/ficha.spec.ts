import { expect, test } from "@playwright/test"
import { choose, dialog, login, openSection, registerClient, stamp, TEAM, toast } from "./helpers"

test("editar la ficha: consentimiento, etiqueta y una nota", async ({ page }) => {
  const s = stamp()
  await login(page, TEAM.reception)
  await registerClient(page, { lastName: `Ficha${s}`, phone: `786${s}` })
  // Se registró sin consentimiento de SMS (ni avisos ni promociones) ni de correo.
  await expect(page.getByText("Sin consentimiento")).toHaveCount(3)

  await page.getByRole("button", { name: "Editar" }).click()
  const form = dialog(page, "Editar ficha")
  await form.locator("label").filter({ hasText: "Acepta recibir SMS de la óptica" }).getByRole("switch").click()
  await choose(form.getByRole("combobox", { name: "Idioma de sus mensajes" }), "English")
  await form.getByLabel("Etiquetas (separadas por coma)").fill("Niño")
  await form.getByLabel("Dirección").fill("123 Calle Ocho")
  await form.getByRole("button", { name: "Guardar" }).click()
  await expect(toast(page, "Ficha actualizada")).toBeVisible()

  await expect(page.getByText(/Aceptó el .+ al editar la ficha/)).toBeVisible()
  // El de promociones se pregunta aparte: sigue sin darse.
  await expect(page.getByText("Sin consentimiento")).toHaveCount(2)
  await expect(page.getByText("Idioma de los mensajes", { exact: true })).toBeVisible()
  await expect(page.getByText("English", { exact: true })).toBeVisible()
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

test("tocar fuera del formulario no lo cierra ni pierde lo escrito", async ({ page }) => {
  await login(page, TEAM.reception)
  await openSection(page, "Clientes")
  await page.getByRole("button", { name: "Nuevo cliente" }).click()
  const form = dialog(page, "Nuevo cliente")
  await form.getByLabel("Nombre *").fill("Lucía")

  // Un toque en el fondo, lejos del formulario.
  await page.mouse.click(12, 400)
  await expect(form).toBeVisible()
  await expect(form.getByLabel("Nombre *")).toHaveValue("Lucía")

  // Se cierra con su botón, que tiene tamaño de dedo y nombre en español.
  const close = form.getByRole("button", { name: "Cerrar", exact: true })
  await expect(close).toHaveCSS("width", "44px")
  await expect(close).toHaveCSS("height", "44px")
  await close.click()
  await page.getByRole("alertdialog").getByRole("button", { name: "Descartar" }).click()
  await expect(form).toHaveCount(0)
})

test("cerrar un formulario con cambios pregunta antes de descartarlos", async ({ page }) => {
  await login(page, TEAM.reception)
  await openSection(page, "Clientes")
  await page.getByRole("button", { name: "Nuevo cliente" }).click()
  const form = dialog(page, "Nuevo cliente")

  // Sin cambios, Escape cierra sin más.
  await page.keyboard.press("Escape")
  await expect(form).toHaveCount(0)

  await page.getByRole("button", { name: "Nuevo cliente" }).click()
  await form.getByLabel("Nombre *").fill("Lucía")
  const ask = page.getByRole("alertdialog").filter({ has: page.getByRole("heading", { name: "¿Descartar los cambios?" }) })
  // Escape, «Cancelar» y el botón de cerrar preguntan; «Seguir editando» conserva lo escrito.
  for (const close of [() => page.keyboard.press("Escape"), () => form.getByRole("button", { name: "Cancelar" }).click(), () => form.getByRole("button", { name: "Cerrar", exact: true }).click()]) {
    await close()
    await expect(ask).toBeVisible()
    await ask.getByRole("button", { name: "Seguir editando" }).click()
    await expect(ask).toHaveCount(0)
    await expect(form.getByLabel("Nombre *")).toHaveValue("Lucía")
  }
  await page.keyboard.press("Escape")
  await ask.getByRole("button", { name: "Descartar" }).click()
  await expect(form).toHaveCount(0)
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
  // La ficha abierta no sale en el buscador: nadie la une consigo misma.
  await picker.getByRole("searchbox", { name: "Buscar cliente" }).fill(`Unida${s}`)
  await expect(picker.getByText(`No hay nadie con «Unida${s}».`)).toBeVisible()
  await expect(picker.getByRole("button", { name: kept })).toHaveCount(0)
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
