import { defineConfig, devices } from "@playwright/test"

/*
 * Pruebas de navegador sobre el build de producción: la web llama a la API por
 * su puente /api/v1, igual que en Render, y con las mismas cabeceras.
 * La API arranca sobre una base desechable con los datos de demostración
 * (`npm --prefix api run test:e2e:serve`); hace falta el Postgres local.
 */
const WEB_PORT = 3012
const API_PORT = 4012

export default defineConfig({
  testDir: "e2e",
  // Una sola base compartida: las pruebas van en orden, de una en una.
  workers: 1,
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: `http://localhost:${WEB_PORT}`,
    // iPad en horizontal, en español.
    viewport: { width: 1180, height: 820 },
    locale: "es-US",
    timezoneId: "America/New_York",
    hasTouch: true,
    trace: "retain-on-failure",
  },
  projects: [
    { name: "setup", testMatch: /device\.setup\.ts/, use: { ...devices["Desktop Chrome"], viewport: { width: 1180, height: 820 } } },
    {
      name: "ipad",
      dependencies: ["setup"],
      use: { ...devices["Desktop Chrome"], viewport: { width: 1180, height: 820 }, storageState: "e2e/.auth/device.json" },
    },
  ],
  webServer: [
    {
      // Con node directamente (sin npm de por medio) la señal de parada llega y la base se borra.
      command: "node scripts/e2e.mjs --serve",
      cwd: "../api",
      url: `http://localhost:${API_PORT}/health`,
      env: { E2E_PORT: String(API_PORT) },
      timeout: 180_000,
      reuseExistingServer: false,
      gracefulShutdown: { signal: "SIGTERM", timeout: 10_000 },
      stdout: "pipe",
    },
    {
      command: `npx next build && npx next start -p ${WEB_PORT}`,
      url: `http://localhost:${WEB_PORT}/login`,
      env: { NEXT_PUBLIC_API_URL: "/api/v1", API_HOSTPORT: `localhost:${API_PORT}` },
      timeout: 240_000,
      reuseExistingServer: false,
    },
  ],
})
