import { expect, test } from "@playwright/test"
import { choose, clockOption, dialog, login, openSection, pickDate, shopClock, stamp, TEAM, toast } from "./helpers"

test("los filtros de clientes se eligen en el desplegable y quedan en la dirección", async ({ page }) => {
  await login(page, TEAM.owner)
  await openSection(page, "Clientes")
  const tag = page.getByRole("combobox", { name: "Etiqueta" })
  const seller = page.getByRole("combobox", { name: "Vendedora" })
  const exam = page.getByRole("combobox", { name: "Revisión" })
  const maria = page.getByRole("link", { name: "María González" })
  const jose = page.getByRole("link", { name: "José Pérez" })

  await choose(tag, /^VIP \(\d+\)$/)
  await expect(page).toHaveURL(/etiqueta=VIP/)
  await expect(tag).toHaveText(/^VIP/)
  await expect(maria).toBeVisible()
  await expect(jose).toHaveCount(0)

  // La dirección lleva el filtro: al recargar, el desplegable sigue en VIP.
  await page.reload()
  await expect(tag).toHaveText(/^VIP \(\d+\)$/)
  await expect(maria).toBeVisible()

  // María es de Ana: con la otra vendedora no queda nadie con VIP.
  await choose(seller, "Luz Vendedora")
  await expect(page).toHaveURL(/vendedora=/)
  await expect(maria).toHaveCount(0)

  await choose(tag, "Todas las etiquetas")
  await expect(page).not.toHaveURL(/etiqueta=/)
  await expect(jose).toBeVisible()
  await expect(maria).toHaveCount(0)

  await choose(seller, "Todas las vendedoras")
  await choose(exam, "Revisión vencida")
  await expect(page).toHaveURL(/revision=overdue/)
  await expect(exam).toHaveText("Revisión vencida")
})

test("el desplegable se maneja con el teclado y se cierra sin cambiar nada con Escape o al tocar fuera", async ({ page }) => {
  await login(page, TEAM.owner)
  await openSection(page, "Clientes")
  const exam = page.getByRole("combobox", { name: "Revisión" })
  const list = page.getByRole("listbox")

  await exam.focus()
  await page.keyboard.press("Enter")
  await expect(list.getByRole("option", { name: "Cualquier revisión" })).toHaveAttribute("aria-selected", "true")
  await expect(exam).toHaveAttribute("aria-expanded", "true")
  await page.keyboard.press("ArrowDown")
  await page.keyboard.press("Enter")
  await expect(list).toHaveCount(0)
  await expect(exam).toHaveText("Revisión vencida")
  await expect(exam).toBeFocused()

  await page.keyboard.press("Enter")
  await expect(list.getByRole("option", { name: "Revisión vencida" })).toHaveAttribute("aria-selected", "true")
  await page.keyboard.press("ArrowDown")
  await page.keyboard.press("Escape")
  await expect(list).toHaveCount(0)
  await expect(exam).toHaveText("Revisión vencida")
  await expect(exam).toBeFocused()

  await exam.click()
  await expect(list).toBeVisible()
  await page.mouse.click(600, 700)
  await expect(list).toHaveCount(0)
  await expect(exam).toHaveText("Revisión vencida")
})

test("la vendedora y el aviso elegidos al registrar se guardan en la ficha", async ({ page }) => {
  const s = stamp()
  await login(page, TEAM.reception)
  await openSection(page, "Clientes")
  await page.getByRole("button", { name: "Nuevo cliente" }).click()
  const form = dialog(page, "Nuevo cliente")
  await form.getByLabel("Nombre *").fill("Prueba")
  await form.getByLabel("Apellidos *").fill(`Lista${s}`)
  await form.getByLabel("Teléfono", { exact: true }).fill(`786${s}`)
  await choose(form.getByLabel("Vendedora"), "Ana Vendedora")
  await choose(form.getByLabel("Prefiere que le avisemos por"), "Llamada")
  await form.locator('button[type="submit"]').click()
  await expect(page.getByRole("heading", { name: `Prueba Lista${s}`, level: 1 })).toBeVisible()

  await page.getByRole("button", { name: "Editar" }).click()
  const edit = dialog(page, "Editar ficha")
  await expect(edit.getByLabel("Vendedora")).toHaveText("Ana Vendedora")
  await expect(edit.getByLabel("Prefiere que le avisemos por")).toHaveText("Llamada")

  // Y se puede dejar otra vez sin asignar.
  await choose(edit.getByLabel("Vendedora"), "Sin asignar")
  await edit.getByRole("button", { name: "Guardar" }).click()
  await expect(toast(page, "Ficha actualizada")).toBeVisible()
  // La ficha se refresca tras guardar: ya no nombra a la vendedora.
  await expect(page.getByRole("main").getByText("Ana Vendedora")).toHaveCount(0)
  await page.getByRole("button", { name: "Editar" }).click()
  await expect(dialog(page, "Editar ficha").getByLabel("Vendedora")).toHaveText("Sin asignar")
})

test("la duración y el médico de una cita se eligen y se guardan", async ({ page }) => {
  const s = stamp()
  await login(page, TEAM.reception)
  await openSection(page, "Clientes")
  await page.getByRole("button", { name: "Nuevo cliente" }).click()
  const form = dialog(page, "Nuevo cliente")
  await form.getByLabel("Nombre *").fill("Prueba")
  await form.getByLabel("Apellidos *").fill(`Turno${s}`)
  await form.getByLabel("Teléfono", { exact: true }).fill(`786${s}`)
  await form.locator('button[type="submit"]').click()
  const fullName = `Prueba Turno${s}`
  await expect(page.getByRole("heading", { name: fullName, level: 1 })).toBeVisible()

  await page.getByRole("button", { name: "Agendar", exact: true }).click()
  const fresh = dialog(page, "Agendar cita")
  await pickDate(fresh.getByLabel("Día"), shopClock(1).date)
  await choose(fresh.getByLabel("Hora"), clockOption("08:15"))
  await choose(fresh.getByLabel("Duración"), "45 min")
  await choose(fresh.getByLabel("Médico"), "Dr. Marco Díaz")
  await fresh.getByRole("button", { name: "Agendar", exact: true }).click()
  await expect(toast(page, "Cita agendada. Se envió la confirmación.")).toBeVisible()

  await openSection(page, "Agenda")
  if (shopClock().weekday === "Sun") await page.getByRole("button", { name: "Semana siguiente" }).click()
  await page.locator("main section").getByRole("button").filter({ hasText: fullName }).click()
  const saved = dialog(page, "Cita")
  await expect(saved.getByLabel("Duración")).toHaveText("45 min")
  await expect(saved.getByLabel("Médico")).toHaveText("Dr. Marco Díaz")
})

test("el color de una etiqueta se elige al crearla y se cambia después", async ({ page }) => {
  const name = `Color${stamp()}`
  await login(page, TEAM.owner)
  await openSection(page, "Ajustes")
  await page.getByRole("tab", { name: "Etiquetas" }).click()
  const panel = page.getByRole("tabpanel")
  const row = panel.getByRole("listitem").filter({ hasText: name })
  const color = row.getByRole("combobox", { name: `Color de «${name}»` })

  await panel.getByPlaceholder("Nueva etiqueta").fill(name)
  await choose(panel.getByRole("combobox", { name: "Color de la etiqueta nueva" }), "violeta")
  await panel.getByRole("button", { name: "Añadir" }).click()
  await expect(color).toHaveText("violeta")

  await choose(color, "rosa")
  await page.reload()
  await page.getByRole("tab", { name: "Etiquetas" }).click()
  await expect(color).toHaveText("rosa")

  await row.getByRole("button", { name: "Eliminar" }).click()
  await page.getByRole("alertdialog").getByRole("button", { name: "Eliminar etiqueta" }).click()
  await expect(row).toHaveCount(0)
})

test("el grupo de una campaña se acota por vendedora y por tiempo sin venir", async ({ page }) => {
  const name = `Grupo ${stamp()}`
  await login(page, TEAM.owner)
  await openSection(page, "Campañas")
  await page.getByRole("button", { name: "Nueva campaña" }).click()
  const editor = dialog(page, "Nueva campaña")
  await editor.getByLabel("Nombre (solo para ti)").fill(name)
  await choose(editor.getByLabel("Vendedora"), "Ana Vendedora")
  await choose(editor.getByLabel("Que no vienen desde hace"), "12 meses")
  await editor.getByRole("button", { name: "Guardar borrador" }).click()
  await expect(toast(page, "Borrador guardado")).toBeVisible()

  const item = page.locator("main li").filter({ hasText: name })
  await expect(item).toContainText("de Ana Vendedora")
  await expect(item).toContainText("sin venir hace 12 meses")
  const saved = dialog(page, "Editar campaña")
  await expect(saved.getByLabel("Vendedora")).toHaveText("Ana Vendedora")
  await expect(saved.getByLabel("Que no vienen desde hace")).toHaveText("12 meses")
  await saved.getByRole("button", { name: "Borrar" }).click()
  await expect(item).toHaveCount(0)
})
