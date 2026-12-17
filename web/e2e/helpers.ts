import { expect, type Locator, type Page } from "@playwright/test"

/** Equipo de la semilla de demostración (api/prisma/seed.ts). */
export const TEAM = {
  owner: { name: "Dueño", pin: "0000" },
  reception: { name: "Rosa Recepción", pin: "1111" },
  doctor: { name: "Dr. Marco Díaz", pin: "2222" },
  seller: { name: "Ana Vendedora", pin: "3333" },
} as const

export async function typePin(page: Page, pin: string) {
  for (const digit of pin) await page.getByRole("button", { name: digit, exact: true }).click()
}

/** Elige a la persona en el acceso y escribe su PIN. */
export async function chooseAndPin(page: Page, who: { name: string }, pin: string) {
  await page.goto("/login")
  await page.getByRole("button", { name: who.name }).click()
  await typePin(page, pin)
}

export async function login(page: Page, who: { name: string; pin: string }) {
  await chooseAndPin(page, who, who.pin)
  await expect(page.getByRole("heading", { name: "Hoy", level: 1 })).toBeVisible()
}

/** Columna del tablero de Hoy («Recepción», «Examen»…). */
export const column = (page: Page, title: string) =>
  page.locator("section").filter({ has: page.getByRole("heading", { name: title, level: 2 }) })

/** Falla si el navegador bloquea algo por la política de contenido. */
export function watchCsp(page: Page) {
  const blocked: string[] = []
  page.on("console", (m) => {
    if (m.type() === "error" && /content security policy/i.test(m.text())) blocked.push(m.text())
  })
  return blocked
}

let serial = 0
/** Siete dígitos que no se repiten: para nombres y teléfonos de prueba. */
export const stamp = () => String(Date.now() + serial++).slice(-7)

/** Diálogo abierto con ese título. */
export const dialog = (page: Page, title: string) =>
  page.getByRole("dialog").filter({ has: page.getByRole("heading", { name: title, exact: true }) })

/** Abre un desplegable y elige una opción; espera a que la lista termine de cerrarse. */
export async function choose(field: Locator, option: string | RegExp) {
  const list = field.page().getByRole("listbox")
  await field.click()
  await list.getByRole("option", { name: option, exact: true }).click()
  await expect(list).toHaveCount(0)
}

/** Abre el calendario de un campo de fecha y elige un día (yyyy-mm-dd), pasando de mes si hace falta. */
export async function pickDate(field: Locator, ymd: string) {
  const calendar = field.page().locator('[data-slot="calendar"]')
  const day = calendar.locator(`[data-date="${ymd}"]`)
  await field.click()
  await expect(calendar).toBeVisible()
  for (let i = 0; i < 12 && (await day.count()) === 0; i++) await calendar.getByRole("button", { name: "Mes siguiente" }).click()
  await day.click()
  await expect(calendar).toHaveCount(0)
}

/** Opción de la lista de horas para una hora de reloj: "16:30" → «4:30 p.m.». */
export function clockOption(hhmm: string) {
  const [h, m] = hhmm.split(":").map(Number)
  return new RegExp(`^${((h + 11) % 12) + 1}:${String(m).padStart(2, "0")} ${h < 12 ? "a" : "p"}\\.`)
}

/** Aviso breve que sale tras una acción. */
export const toast = (page: Page, text: string | RegExp) => page.getByText(text).first()

/** Va a una sección por la barra de navegación («Por llamar» lleva la cuenta detrás). */
export async function openSection(page: Page, name: string) {
  await page.getByRole("navigation", { name: "Secciones" }).getByRole("link", { name: new RegExp(`^${name}`) }).click()
  await expect(page.getByRole("heading", { name, level: 1 })).toBeVisible()
}

/** Cambia de persona desde el menú de usuario, como en la tienda. */
export async function switchUser(page: Page, who: { name: string; pin: string }) {
  await page.getByRole("button", { name: "Menú de usuario" }).click()
  await page.getByRole("button", { name: "Cambiar de usuario" }).click()
  await expect(page.getByRole("heading", { name: "¿Quién eres?" })).toBeVisible()
  await login(page, who)
}

/** Entra con esa persona y pasa el iPad a modo registro desde el menú de usuario. */
export async function enterKiosk(page: Page, who: { name: string; pin: string } = TEAM.reception) {
  await login(page, who)
  await page.getByRole("button", { name: "Menú de usuario" }).click()
  await page.getByRole("button", { name: "Modo registro" }).click()
  await expect(page).toHaveURL(/\/registro$/)
  await expect(page.getByRole("button", { name: "Continuar en español" })).toBeVisible()
}

/** Registra un cliente desde «Clientes» y deja abierta su ficha. Devuelve el nombre completo. */
export async function registerClient(page: Page, data: { firstName?: string; lastName: string; phone?: string; email?: string }) {
  const firstName = data.firstName ?? "Prueba"
  await openSection(page, "Clientes")
  await page.getByRole("button", { name: "Nuevo cliente" }).click()
  const form = dialog(page, "Nuevo cliente")
  await form.getByLabel("Nombre *").fill(firstName)
  await form.getByLabel("Apellidos *").fill(data.lastName)
  if (data.phone) await form.getByLabel("Teléfono", { exact: true }).fill(data.phone)
  if (data.email) await form.getByLabel("Correo", { exact: true }).fill(data.email)
  await form.locator('button[type="submit"]').click()
  const fullName = `${firstName} ${data.lastName}`
  await expect(page).toHaveURL(/\/clientes\/[\w-]+$/)
  await expect(page.getByRole("heading", { name: fullName, level: 1 })).toBeVisible()
  return fullName
}

/** Busca en «Clientes» y abre la ficha. */
export async function openClient(page: Page, fullName: string, query = fullName) {
  await openSection(page, "Clientes")
  await page.getByRole("searchbox", { name: "Buscar clientes" }).fill(query)
  await page.getByRole("link", { name: fullName }).click()
  await expect(page.getByRole("heading", { name: fullName, level: 1 })).toBeVisible()
}

/** Fecha (yyyy-mm-dd) y hora (HH:mm) en la zona de la tienda, la misma del navegador de pruebas. */
export function shopClock(offsetDays = 0) {
  const at = new Date(Date.now() + offsetDays * 86_400_000)
  const zone = { timeZone: "America/New_York" } as const
  return {
    date: new Intl.DateTimeFormat("en-CA", zone).format(at),
    time: new Intl.DateTimeFormat("en-GB", { ...zone, hour: "2-digit", minute: "2-digit", hour12: false }).format(at),
    weekday: new Intl.DateTimeFormat("en-US", { ...zone, weekday: "short" }).format(at),
  }
}
