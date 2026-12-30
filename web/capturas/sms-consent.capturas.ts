import { mkdirSync, writeFileSync } from "node:fs"
import path from "node:path"
import { expect, type Page, test } from "@playwright/test"
import { login, openSection, TEAM, toast } from "../e2e/helpers"

const BRAND = "Visionwize Optical"
const OUT = path.resolve(process.cwd(), "../docs/twilio/sms-consent")
const PRIVACY = process.env.PRIVACY_URL ?? ""
const TERMS = process.env.TERMS_URL ?? ""

const settle = (page: Page) => page.evaluate(() => Promise.all(document.getAnimations()
  .filter((a) => Number(a.effect?.getComputedTiming().endTime) < 2_000)
  .map((a) => a.finished.catch(() => undefined))))

const escape = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;")

test("capturas del consentimiento por SMS", async ({ page }) => {
  mkdirSync(OUT, { recursive: true })
  const shot = async (name: string) => {
    await settle(page)
    await page.screenshot({ path: path.join(OUT, name), fullPage: true })
  }

  await login(page, TEAM.owner)
  await openSection(page, "Ajustes")
  await page.getByRole("tab", { name: "La óptica" }).click()
  const panel = page.getByRole("tabpanel")
  await panel.getByLabel("Nombre de la óptica").fill(BRAND)
  await panel.getByLabel("Enlace a la política de privacidad").fill(PRIVACY)
  await panel.getByLabel("Enlace a los términos y condiciones").fill(TERMS)
  await panel.getByRole("button", { name: "Guardar" }).click()
  await expect(toast(page, "Guardado")).toBeVisible()

  await page.getByRole("button", { name: "Menú de usuario" }).click()
  await page.getByRole("button", { name: "Modo registro" }).click()
  await expect(page).toHaveURL(/\/registro$/)
  // Recargar quita el aviso «Guardado» de Ajustes, que saldría en las capturas.
  await page.reload()
  await page.getByRole("button", { name: "Continue in English" }).click()
  await page.getByLabel("First name").fill("Jane")
  await page.getByLabel("Last name").fill("Sample")
  await page.getByRole("button", { name: "Continue", exact: true }).click()
  await page.getByLabel("Mobile phone").fill("3055550142")
  await page.getByLabel("Email", { exact: true }).fill("jane@example.com")
  await shot("1-phone-number.png")

  await page.getByRole("button", { name: "Continue", exact: true }).click()
  await expect(page.getByRole("heading", { name: "A couple more things" })).toBeVisible()
  const boxes = page.getByRole("checkbox")
  await expect(boxes).toHaveCount(3)
  for (const box of await boxes.all()) await expect(box).not.toBeChecked()
  const sms = page.getByRole("checkbox", { name: "I want text message notices from the shop" })
  const consent = (await page.getByText(/^I agree to receive text messages from .+ appointments/).textContent())!
  // Más alta que el iPad: en la tienda se desplaza, aquí se ve entera de una vez.
  await page.setViewportSize({ width: 1180, height: 1180 })
  await shot("2-consent-unchecked.png")
  await sms.click()
  await expect(sms).toBeChecked()
  await shot("3-consent-checked.png")

  const legal = [[PRIVACY, "Privacy policy"], [TERMS, "Terms and conditions"]]
    .filter(([url]) => url).map(([url, label]) => `<a href="${escape(url)}">${label}</a>`).join(" · ")
  const step = (n: number, title: string, text: string, file: string, alt: string) =>
    `<section>\n<h2>${n}. ${title}</h2>\n<p>${text}</p>\n<a href="${file}"><img src="${file}" alt="${alt}"></a>\n</section>`
  writeFileSync(path.join(OUT, "index.html"), `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>SMS consent | ${BRAND}</title>
<style>
body { margin: 0; background: #f7f4ee; color: #000; font: 17px/1.6 system-ui, sans-serif; }
main { max-width: 860px; margin: 0 auto; padding: 48px 20px 64px; }
h1 { font-size: 32px; line-height: 1.2; } h2 { font-size: 21px; margin: 48px 0 0; }
blockquote { margin: 24px 0; padding: 20px 24px; background: #fff; border: 1px solid #e5d6ba; border-radius: 12px; }
img { display: block; width: 100%; height: auto; border: 1px solid #e5d6ba; border-radius: 12px; }
a { color: inherit; }
</style>
</head>
<body>
<main>
<h1>How customers agree to receive text messages from ${BRAND}</h1>
<p>Customers sign up in person, on an iPad at our store. Text messages are optional: the boxes start unchecked, and consent is not required to sign up or to buy anything. This is the text customers agree to:</p>
<blockquote>${escape(consent)}</blockquote>
${legal ? `<p>${legal}</p>\n` : ""}${step(1, "The customer enters their mobile number", "The screenshots use sample details.", "1-phone-number.png", "Sign-up screen with the mobile phone field")}
${step(2, "The customer reads each option", "Every box is unchecked. Promotional texts have their own separate box.", "2-consent-unchecked.png", "Consent screen with three unchecked boxes and their full text")}
${step(3, "The customer checks the box to agree", "We only text customers who agree. They can reply STOP at any time to opt out, or HELP for help.", "3-consent-checked.png", "Consent screen with the text message box checked")}
</main>
</body>
</html>
`)
})
