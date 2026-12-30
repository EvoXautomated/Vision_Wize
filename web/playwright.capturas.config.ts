import { defineConfig, devices } from "@playwright/test"
import base from "./playwright.config"

/*
 * Capturas del registro en inglés para la campaña A2P de Twilio, sobre la app
 * real con datos ficticios. Dejan en docs/twilio/sms-consent la página lista
 * para subir a la web de la óptica:
 *
 *   PRIVACY_URL=https://… TERMS_URL=https://… npx playwright test -c playwright.capturas.config.ts
 */
const ipad = { ...devices["Desktop Chrome"], viewport: { width: 1180, height: 820 }, deviceScaleFactor: 2 }

export default defineConfig({
  ...base,
  testDir: ".",
  projects: [
    { name: "setup", testMatch: /e2e\/device\.setup\.ts/, use: ipad },
    { name: "capturas", testMatch: /capturas\/.*\.capturas\.ts/, dependencies: ["setup"], use: { ...ipad, storageState: "e2e/.auth/device.json" } },
  ],
})
