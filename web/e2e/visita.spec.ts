import { expect, test } from "@playwright/test"
import { choose, column, login, openSection, registerClient, stamp, TEAM, toast, watchCsp } from "./helpers"

test("una visita completa: llegada, examen, venta, laboratorio, lentes listos y entrega", async ({ page }) => {
  const blocked = watchCsp(page)
  const stamp = Date.now().toString().slice(-7)
  const fullName = `Prueba Navegador${stamp}`
  await login(page, TEAM.owner)

  // Llega alguien que no está registrado.
  await page.getByRole("button", { name: "Llegó un cliente" }).click()
  await page.getByRole("button", { name: "Registrar cliente nuevo" }).click()
  const form = page.getByRole("dialog").filter({ has: page.getByRole("heading", { name: "Nuevo cliente" }) })
  await form.getByLabel("Nombre *").fill("Prueba")
  await form.getByLabel("Apellidos *").fill(`Navegador${stamp}`)
  await form.getByLabel("Teléfono").fill(`786${stamp}`)
  await form.locator('button[type="submit"]').click()

  // Recorre el tablero columna a columna.
  const card = (title: string) => column(page, title).locator('[data-slot="card"]').filter({ hasText: fullName })
  await expect(card("Recepción")).toBeVisible()
  for (const [from, to] of [["Recepción", "Examen"], ["Examen", "Venta"], ["Venta", "En laboratorio"], ["En laboratorio", "Lentes listos"]]) {
    await card(from).getByRole("button", { name: to }).click()
    await expect(card(to)).toBeVisible()
    await expect(card(from)).toHaveCount(0)
  }
  await card("Lentes listos").getByRole("button", { name: "Entregado" }).click()
  await expect(card("Lentes listos")).toHaveCount(0)

  // Entregada: sale del tablero y queda en la ficha del cliente.
  const delivered = page.getByRole("link", { name: fullName })
  await expect(delivered).toBeVisible()
  await delivered.click()
  await expect(page).toHaveURL(/\/clientes\/[\w-]+$/)
  await expect(page.getByRole("heading", { name: fullName })).toBeVisible()
  await expect(page.getByText(`(786) ${stamp.slice(0, 3)}-${stamp.slice(3)}`).first()).toBeVisible()

  expect(blocked).toEqual([])
})

test("con una visita en curso, la ficha dice por dónde va en lugar de «Llegó»", async ({ page }) => {
  const s = stamp()
  await login(page, TEAM.reception)
  await registerClient(page, { lastName: `Encurso${s}`, phone: `786${s}` })

  await page.getByRole("button", { name: "Llegó", exact: true }).click()
  await expect(toast(page, "Visita abierta: está en recepción")).toBeVisible()
  // Ya no se puede abrir otra: el botón pasa a mostrar el paso y abre la visita.
  const inShop = page.getByRole("button", { name: "En la tienda · Recepción" })
  await expect(inShop).toBeVisible()
  await expect(page.getByRole("button", { name: "Llegó", exact: true })).toHaveCount(0)
  await inShop.click()
  await expect(page.getByRole("dialog")).toBeVisible()
})

test("la vendedora, la nota y la montura de la visita quedan en la ficha", async ({ page }) => {
  const s = stamp()
  await login(page, TEAM.owner)
  const fullName = await registerClient(page, { lastName: `Detalle${s}`, phone: `786${s}` })
  await page.getByRole("button", { name: "Llegó", exact: true }).click()
  await page.getByRole("button", { name: "En la tienda · Recepción" }).click()

  // Se escribe y, sin tocar «Guardar», se pasa a examen: lo escrito se guarda igual.
  const visit = page.getByRole("dialog")
  await choose(visit.getByRole("combobox", { name: "Vendedora" }), "Ana Vendedora")
  await visit.getByLabel("Montura elegida o comprada").fill(`Ray-Ban ${s}`)
  await visit.getByLabel("Notas de la visita").fill(`Quiere progresivos ${s}`)
  await visit.getByRole("button", { name: "Examen", exact: true }).click()
  await expect(visit).toHaveCount(0)

  await expect(page.getByRole("button", { name: "En la tienda · Examen" })).toBeVisible()
  // La ficha no tenía vendedora: pasa a ser de la de la visita.
  const contact = page.locator('[data-slot="card"]').filter({ has: page.getByText("Contacto", { exact: true }) })
  await expect(contact.getByText("Ana Vendedora")).toBeVisible()
  const frames = page.locator('[data-slot="card"]').filter({ has: page.getByText("Monturas", { exact: true }) })
  await expect(frames.getByText(`Ray-Ban ${s}`)).toBeVisible()
  await expect(page.getByRole("tabpanel").getByText(`Quiere progresivos ${s}`)).toBeVisible()

  // En «Hoy», recién movida: «hace un momento», nunca «en 0 segundos».
  await openSection(page, "Hoy")
  const card = column(page, "Examen").locator('[data-slot="card"]').filter({ hasText: fullName })
  await expect(card.getByText("hace un momento · Ana Vendedora")).toBeVisible()
})

test("buscar un cliente y abrir su ficha", async ({ page }) => {
  await login(page, TEAM.seller)
  await page.getByRole("navigation", { name: "Secciones" }).getByRole("link", { name: "Clientes" }).click()
  await page.getByPlaceholder("Buscar por nombre, teléfono, correo o etiqueta…").fill("Carmen")
  await page.getByRole("link", { name: "Carmen Rodríguez" }).click()
  await expect(page.getByRole("heading", { name: "Carmen Rodríguez" })).toBeVisible()
  await expect(page.getByText("(305) 555-0103").first()).toBeVisible()
})

test("el dueño recorre todas las secciones sin errores", async ({ page }) => {
  const blocked = watchCsp(page)
  const crashes: string[] = []
  page.on("pageerror", (e) => crashes.push(e.message))
  await login(page, TEAM.owner)
  const nav = page.getByRole("navigation", { name: "Secciones" })
  for (const [link, heading] of [["Clientes", "Clientes"], ["Agenda", "Agenda"], ["Campañas", "Campañas"], ["Panel", "Panel"], ["Ajustes", "Ajustes"]]) {
    await nav.getByRole("link", { name: link }).click()
    await expect(page.getByRole("heading", { name: heading, level: 1 })).toBeVisible()
    await expect(page.getByText("Algo salió mal en esta pantalla")).toHaveCount(0)
  }
  expect(crashes).toEqual([])
  expect(blocked).toEqual([])
})
