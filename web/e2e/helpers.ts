import { expect, type Page } from "@playwright/test"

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
