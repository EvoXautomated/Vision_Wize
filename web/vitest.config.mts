import { defineConfig } from "vitest/config"

// Pruebas unitarias de lo que no necesita navegador: utilidades, textos y el
// puente hacia la API. Las pantallas se prueban con Playwright (`e2e/`).
export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    include: ["src/**/*.test.ts"],
    coverage: {
      provider: "v8",
      // Lo que tiene lógica fuera de React. Los textos de `i18n` se comprueban por su forma, no por líneas.
      include: ["src/lib/*.ts", "src/app/api/**/*.ts"],
      exclude: ["src/**/*.test.ts", "src/lib/types.ts"],
      reporter: ["text", "json-summary"],
      thresholds: { lines: 90, functions: 90, branches: 80 },
    },
  },
})
