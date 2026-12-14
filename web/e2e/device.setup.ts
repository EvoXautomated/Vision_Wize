import { expect, test as setup } from "@playwright/test"
import { login, TEAM } from "./helpers"

/*
 * En una instalación nueva, el primer PIN correcto autoriza el dispositivo.
 * Se guarda solo esa autorización (sin la sesión), para que cada prueba entre
 * con la persona que le toca.
 */
setup("el primer acceso del dueño autoriza el dispositivo", async ({ page }) => {
  await login(page, TEAM.owner)
  expect(await page.evaluate(() => localStorage.getItem("optica.device"))).toBeTruthy()
  await page.evaluate(() => localStorage.removeItem("optica.token"))
  await page.context().storageState({ path: "e2e/.auth/device.json" })
})
