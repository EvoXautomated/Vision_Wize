import { expect, test } from "@playwright/test"
import { choose, clockOption, dialog, login, openClient, openSection, pickDate, registerClient, shopClock, stamp, TEAM, toast } from "./helpers"

test("recepción agenda una cita, la confirma, la mueve y la cancela", async ({ page }) => {
  const s = stamp()
  await login(page, TEAM.reception)
  const fullName = await registerClient(page, { lastName: `Agenda${s}`, phone: `786${s}` })

  await openSection(page, "Agenda")
  // La cita es para mañana: si hoy es domingo, cae en la semana siguiente.
  if (shopClock().weekday === "Sun") await page.getByRole("button", { name: "Semana siguiente" }).click()
  await page.getByRole("button", { name: "Nueva cita" }).click()
  const fresh = dialog(page, "Agendar cita")
  await expect(fresh.getByRole("button", { name: "Agendar", exact: true })).toBeDisabled()
  await fresh.getByRole("button", { name: "Elegir cliente" }).click()
  const picker = dialog(page, "¿Para quién es la cita?")
  await picker.getByRole("searchbox", { name: "Buscar cliente" }).fill(`Agenda${s}`)
  await picker.getByRole("button", { name: fullName }).click()
  await pickDate(fresh.getByLabel("Día"), shopClock(1).date)
  await choose(fresh.getByLabel("Hora"), clockOption("16:30"))
  await fresh.getByLabel("Notas").fill("Primera vez")
  await fresh.getByRole("button", { name: "Agendar", exact: true }).click()
  await expect(toast(page, "Cita agendada. Se envió la confirmación.")).toBeVisible()

  const card = page.locator("main section").getByRole("button").filter({ hasText: fullName })
  await expect(card).toContainText("4:30")
  await expect(card).toContainText("Agendada")

  await card.click()
  await dialog(page, "Cita").getByRole("button", { name: "Marcar confirmada" }).click()
  await expect(card).toContainText("Confirmada")

  await card.click()
  await choose(dialog(page, "Cita").getByLabel("Hora"), clockOption("17:15"))
  await dialog(page, "Cita").getByRole("button", { name: "Guardar" }).click()
  await expect(toast(page, "Cita actualizada")).toBeVisible()
  await expect(card).toContainText("5:15")

  await card.click()
  await dialog(page, "Cita").getByRole("button", { name: "Cancelar cita" }).click()
  const confirm = page.getByRole("alertdialog")
  await expect(confirm.getByRole("heading", { name: "¿Cancelar esta cita?" })).toBeVisible()
  await confirm.getByRole("button", { name: "Cancelar cita" }).click()
  await expect(card).toHaveCount(0)

  // Cancelada: sale de la agenda, pero queda en la ficha.
  await openClient(page, fullName, `Agenda${s}`)
  await page.getByRole("tab", { name: "Citas (1)" }).click()
  await expect(page.getByRole("tabpanel").getByText("Cancelada", { exact: true })).toBeVisible()
})

test("una cita de hoy sale en «Hoy» y se puede marcar que no vino", async ({ page }) => {
  const s = stamp()
  await login(page, TEAM.reception)
  const fullName = await registerClient(page, { lastName: `Cita${s}`, phone: `786${s}` })

  // Desde la ficha el cliente ya viene elegido.
  await page.getByRole("button", { name: "Agendar", exact: true }).click()
  const fresh = dialog(page, "Agendar cita")
  await expect(fresh.getByText(fullName)).toBeVisible()
  // Para hoy ya viene puesto el siguiente cuarto de hora.
  await expect(fresh.getByLabel("Día")).toContainText(String(Number(shopClock().date.slice(-2))))
  await fresh.getByRole("button", { name: "Agendar", exact: true }).click()
  await expect(toast(page, "Cita agendada. Se envió la confirmación.")).toBeVisible()

  await openSection(page, "Hoy")
  const row = page.getByRole("listitem").filter({ hasText: fullName })
  await expect(row.getByRole("button", { name: "Llegó" })).toBeVisible()
  await row.getByRole("button", { name: "No vino" }).click()
  await expect(row.getByRole("button")).toHaveCount(0)
  await expect(row).toContainText("No vino")
})

test("la vendedora ve la agenda pero no puede agendar", async ({ page }) => {
  await login(page, TEAM.seller)
  await openSection(page, "Agenda")
  await expect(page.getByRole("button", { name: "Semana siguiente" })).toBeVisible()
  await expect(page.getByRole("button", { name: "Nueva cita" })).toHaveCount(0)
})
