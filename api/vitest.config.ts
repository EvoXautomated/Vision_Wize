import { defineConfig } from 'vitest/config';

export default defineConfig({
  // Resolves the path aliases declared in tsconfig.json, including the ones
  // added by `nest g library`. Requires Vite 8, which ships this option.
  resolve: { tsconfigPaths: true },
  test: {
    globals: true,
    root: './',
    coverage: {
      provider: 'v8',
      include: ['src/**/*.ts'],
      // El cliente de Prisma es código generado; main.ts solo arranca el servidor.
      exclude: ['src/generated/**', 'src/**/*.spec.ts', 'src/main.ts'],
      reporter: ['text', 'html', 'json-summary'],
      // Suelo para que la cobertura no retroceda (hoy está por encima del 94 % de líneas).
      thresholds: { lines: 90, statements: 90, functions: 90, branches: 80 },
    },
    projects: [
      {
        extends: true,
        // Unitarias: funciones y servicios con dobles, sin base de datos.
        test: { name: 'unit', include: ['src/**/*.spec.ts'] },
      },
      {
        extends: true,
        // Integración: la API entera por HTTP sobre un Postgres desechable.
        test: {
          name: 'integration',
          include: ['test/**/*.test.ts'],
          globalSetup: ['test/setup/global-setup.ts'],
          setupFiles: ['test/setup/env.ts'],
          testTimeout: 20_000,
          hookTimeout: 60_000,
        },
      },
    ],
  },
});
